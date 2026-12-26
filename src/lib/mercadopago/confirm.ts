import { adminDb } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";
import { getOrderStatus } from "./client";

// Confirma a reserva ligada a uma order PIX do MercadoPago, se já estiver paga.
// Consulta a order (fonte da verdade) e, se aprovada, marca a reserva como
// confirmada e avisa o admin. Idempotente: só age em reserva pix ainda
// "reserved", então polling/webhook repetidos não reprocessam nem notificam de
// novo. Usado tanto pelo polling (rota de status) quanto pelo webhook.
export async function confirmReservationFromOrder(
  orderId: string,
): Promise<{ paid: boolean }> {
  const status = await getOrderStatus(orderId);
  if (!status.paid) return { paid: false };

  // external_reference = "businessId_reservationId". O reservationId (docId do
  // Firestore) é alfanumérico, então o split pelo ÚLTIMO "_" é seguro.
  const ext = status.externalReference;
  const i = ext.lastIndexOf("_");
  const businessId = i >= 0 ? ext.slice(0, i) : "";
  const reservationId = i >= 0 ? ext.slice(i + 1) : "";
  if (!businessId || !reservationId) return { paid: true };

  const ref = adminDb.doc(`businesses/${businessId}/reservations/${reservationId}`);
  const snap = await ref.get();
  if (!snap.exists) return { paid: true };
  const reservation = snap.data()!;

  if (reservation.payment !== "pix" || reservation.status !== "reserved") {
    return { paid: true }; // já processada
  }

  await ref.update({
    status: "confirmed",
    mercadoPagoOrderId: orderId,
    mercadoPagoPaidAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;

  // Notifica o admin (Telegram) — best-effort, não bloqueia a confirmação.
  try {
    await fetch(`${appUrl}/api/notify/reservation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerName: reservation.customerName,
        customerId: reservation.customerId,
        businessId,
        date: reservation.date,
        startTime: reservation.startTime,
        endTime: reservation.endTime,
        location: reservation.location,
        payment: "pix",
      }),
    });
  } catch (e) {
    console.error("[mercadopago/confirm] notify (telegram) falhou:", e);
  }

  // E-mail de confirmação pro aluno (pixConfirmed) — o mesmo que o fluxo
  // antigo mandava quando o pagamento era confirmado.
  if (reservation.customerEmail) {
    try {
      await fetch(`${appUrl}/api/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "reservation",
          toEmail: reservation.customerEmail,
          toName: reservation.customerName,
          date: reservation.date,
          startTime: reservation.startTime,
          endTime: reservation.endTime,
          location: reservation.location,
          payment: "pix",
          pixConfirmed: true,
        }),
      });
    } catch (e) {
      console.error("[mercadopago/confirm] e-mail de confirmação falhou:", e);
    }
  }

  return { paid: true };
}
