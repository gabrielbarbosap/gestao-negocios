import { MercadoPagoConfig, Preference, Order } from "mercadopago";

const client = new MercadoPagoConfig({
  accessToken: process.env.MERCADOPAGO_ACCESS_TOKEN!,
  options: { timeout: 5000 },
});

export const mpPreference = new Preference(client);
export const mpOrder = new Order(client);

export interface CreatePreferenceInput {
  title: string;
  quantity: number;
  unitPrice: number;
  payerEmail: string;
  externalReference: string;
  installments?: number;
}

export async function createPaymentPreference(input: CreatePreferenceInput) {
  const preference = await mpPreference.create({
    body: {
      items: [
        {
          id: input.externalReference,
          title: input.title,
          quantity: input.quantity,
          unit_price: input.unitPrice,
          currency_id: "BRL",
        },
      ],
      payer: {
        email: input.payerEmail,
      },
      payment_methods: {
        installments: input.installments ?? 1,
        excluded_payment_types: [],
      },
      external_reference: input.externalReference,
      back_urls: {
        success: `${process.env.NEXT_PUBLIC_APP_URL}/pagamento/sucesso`,
        failure: `${process.env.NEXT_PUBLIC_APP_URL}/pagamento/falha`,
        pending: `${process.env.NEXT_PUBLIC_APP_URL}/pagamento/pendente`,
      },
      auto_return: "approved",
      notification_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/mercadopago`,
    },
  });
  return preference;
}

// ─── PIX nativo (API de Orders) ───────────────────────────────────────────
// Cria uma ORDER com pagamento PIX e devolve o QR Code / copia-e-cola pra
// exibir DENTRO do app (sem redirect). A API de Orders exige só o e-mail do
// pagador — CPF NÃO é obrigatório. A confirmação é feita consultando a order
// (getOrderStatus) — nunca confie numa notificação sem conferir o status.
export interface CreatePixInput {
  amountInReais: number;      // ex.: 100 → R$ 100,00 (reais, NÃO centavos)
  description: string;
  externalReference: string;  // "businessId|reservationId"
  idempotencyKey: string;     // evita cobrança duplicada em retries
  payer: {
    email: string;
    firstName?: string;
    lastName?: string;
  };
}

export interface PixResult {
  orderId: string;
  status: string;             // "action_required" enquanto aguarda o pagamento
  qrCode: string;             // copia-e-cola
  qrCodeBase64: string;       // imagem do QR em base64 (sem o prefixo data:)
  ticketUrl?: string;
}

// total_amount / amount da API de Orders são STRINGS com 2 casas ("100.00").
function toAmountString(reais: number): string {
  return reais.toFixed(2);
}

export async function createPixOrder(input: CreatePixInput): Promise<PixResult> {
  const amount = toAmountString(input.amountInReais);
  const order = await mpOrder.create({
    body: {
      type: "online",
      processing_mode: "automatic",
      total_amount: amount,
      external_reference: input.externalReference,
      description: input.description,
      payer: {
        email: input.payer.email,
        first_name: input.payer.firstName,
        last_name: input.payer.lastName,
      },
      transactions: {
        payments: [
          {
            amount,
            payment_method: { id: "pix", type: "bank_transfer" },
          },
        ],
      },
    },
    requestOptions: { idempotencyKey: input.idempotencyKey },
  });

  const pm = order.transactions?.payments?.[0]?.payment_method;
  return {
    orderId: String(order.id ?? ""),
    status: order.status ?? "action_required",
    qrCode: pm?.qr_code ?? "",
    qrCodeBase64: pm?.qr_code_base64 ?? "",
    ticketUrl: pm?.ticket_url,
  };
}

export interface OrderStatusResult {
  paid: boolean;
  orderStatus: string;
  externalReference: string;  // "businessId|reservationId"
}

// Consulta a order e diz se já foi paga. "Pago" = order.status "processed"
// ou algum payment da order com status "approved".
export async function getOrderStatus(orderId: string): Promise<OrderStatusResult> {
  const order = await mpOrder.get({ id: orderId });
  const payments = order.transactions?.payments ?? [];
  const paid =
    order.status === "processed" ||
    payments.some((p) => p.status === "approved");
  return {
    paid,
    orderStatus: order.status ?? "unknown",
    externalReference: order.external_reference ?? "",
  };
}
