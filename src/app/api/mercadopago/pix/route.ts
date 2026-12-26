import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createPixOrder } from "@/lib/mercadopago/client";
import { adminDb } from "@/lib/firebase/admin";
import { PIX_AMOUNT } from "@/constants/payment";

// Conta de teste: para este e-mail o Pix sai por R$ 1,00 (validar o fluxo
// ponta-a-ponta sem pagar o valor cheio). Definido no servidor.
const TEST_EMAIL = "semvolta1212@gmail.com";
const TEST_AMOUNT_IN_REAIS = 1;

// Gera um PIX (API de Orders do MercadoPago) para uma reserva já existente e
// devolve o QR Code / copia-e-cola pra exibir dentro do app. A reserva é lida
// no servidor (admin) pra garantir e-mail e valor. A API de Orders NÃO exige
// CPF — só o e-mail do pagador.
export async function POST(req: NextRequest) {
  try {
    const { businessId, reservationId } = await req.json();

    if (!businessId || !reservationId) {
      return NextResponse.json({ error: "Dados obrigatórios ausentes." }, { status: 400 });
    }

    // Lê a reserva (fonte da verdade do e-mail e de que é pix pendente).
    const ref = adminDb.doc(`businesses/${businessId}/reservations/${reservationId}`);
    const snap = await ref.get();
    if (!snap.exists) {
      return NextResponse.json({ error: "Reserva não encontrada." }, { status: 404 });
    }
    const reservation = snap.data()!;
    if (reservation.payment !== "pix" || reservation.status !== "reserved") {
      return NextResponse.json({ error: "Esta reserva não está aguardando pagamento PIX." }, { status: 409 });
    }

    const customerEmail: string = (reservation.customerEmail || "").trim();
    // A API de Orders exige um e-mail; se a reserva não tiver, usamos um
    // placeholder (o pagamento PIX não depende do e-mail ser real).
    const email = customerEmail || `${reservationId}@no-email.partiu.life`;
    const fullName: string = reservation.customerName || "Aluno";
    const [firstName, ...rest] = fullName.trim().split(/\s+/);
    const lastName = rest.join(" ") || firstName;

    const amount = customerEmail.toLowerCase() === TEST_EMAIL
      ? TEST_AMOUNT_IN_REAIS
      : PIX_AMOUNT;

    const pix = await createPixOrder({
      amountInReais: amount,
      description: `Aula de surf — ${reservation.date}`,
      // Separador "_": a API de Orders rejeita "|" no external_reference.
      // reservationId (docId do Firestore) é alfanumérico, então o split pelo
      // último "_" é seguro mesmo que o businessId tivesse um "_".
      externalReference: `${businessId}_${reservationId}`,
      idempotencyKey: randomUUID(),
      payer: { email, firstName, lastName },
    });

    if (!pix.qrCode) {
      console.error("[mercadopago/pix] sem qr_code na resposta", pix);
      return NextResponse.json({ error: "Não foi possível gerar o PIX. Tente novamente." }, { status: 502 });
    }

    // Guarda o orderId na reserva pra consulta de status e reconciliação.
    await ref.update({ mercadoPagoOrderId: pix.orderId });

    return NextResponse.json({
      orderId: pix.orderId,
      qrCode: pix.qrCode,
      qrCodeBase64: pix.qrCodeBase64,
      ticketUrl: pix.ticketUrl,
    });
  } catch (error) {
    console.error("[mercadopago/pix]", error);
    return NextResponse.json({ error: "Falha ao gerar o pagamento PIX." }, { status: 500 });
  }
}
