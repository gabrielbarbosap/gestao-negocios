import { NextRequest, NextResponse } from "next/server";
import { confirmReservationFromOrder } from "@/lib/mercadopago/confirm";

// Consulta o status de uma order PIX e, se já estiver paga, confirma a reserva
// (no servidor, via admin). O app do aluno chama isso em intervalos enquanto o
// QR está na tela — assim a confirmação não depende de webhook.
export async function POST(req: NextRequest) {
  try {
    const { orderId } = await req.json();
    if (!orderId) {
      return NextResponse.json({ error: "orderId ausente." }, { status: 400 });
    }

    const { paid } = await confirmReservationFromOrder(String(orderId));
    return NextResponse.json({ paid });
  } catch (error) {
    console.error("[mercadopago/pix/status]", error);
    return NextResponse.json({ error: "Falha ao consultar o status." }, { status: 500 });
  }
}
