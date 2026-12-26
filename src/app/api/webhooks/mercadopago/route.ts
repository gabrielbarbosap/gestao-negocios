import { NextRequest, NextResponse } from "next/server";
import { confirmReservationFromOrder } from "@/lib/mercadopago/confirm";

// Webhook do MercadoPago (API de Orders) — reforço da confirmação por polling.
// A notificação traz o id do recurso (a order) por querystring
// (?topic=order&id=...) ou no corpo ({ type:"order", data:{ id } }). Nunca
// confiamos só na notificação: confirmReservationFromOrder consulta a order e
// só confirma se estiver paga. É idempotente.
export async function POST(req: NextRequest) {
  try {
    const url = new URL(req.url);
    let id =
      url.searchParams.get("data.id") || url.searchParams.get("id") || "";

    try {
      const body = await req.json();
      id = id || body?.data?.id || body?.id || "";
    } catch {
      // corpo vazio/não-JSON — usamos a querystring
    }

    if (!id) {
      return NextResponse.json({ ok: true, message: "no id" });
    }

    try {
      await confirmReservationFromOrder(String(id));
    } catch (e) {
      // id que não é de order (ex.: outro tópico) — ignora sem falhar.
      console.error("[mercadopago/webhook] confirm falhou:", e);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[mercadopago/webhook]", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
