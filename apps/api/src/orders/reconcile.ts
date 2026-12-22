import { and, eq, giftOrders, gt, messages, or, sql } from "@casamento/db";
import { orderTotalCents, type ReconcileResult } from "@casamento/shared";
import { PaymentProviderError, type ChargeSnapshot } from "../payments/index.ts";
import { applyCharge, type OrderDeps, type OrderRow } from "./service.ts";

/** Quantos dias para trás a conciliação revisa pedidos já resolvidos. */
export const RECONCILE_DAYS = 3;

/**
 * Conciliação (PROMPT §6): consulta no provedor os pedidos pendentes e os recentes e corrige
 * divergências pelo mesmo caminho do webhook (`applyCharge`). Pega, por exemplo, um Pix pago
 * cujo webhook se perdeu ou um reembolso feito direto no painel do provedor.
 */
export async function reconcileOrders(deps: OrderDeps): Promise<ReconcileResult> {
  const since = new Date(deps.now().getTime() - RECONCILE_DAYS * 24 * 60 * 60_000);
  const rows = await deps.db
    .select()
    .from(giftOrders)
    .where(
      and(
        sql`${giftOrders.providerOrderId} IS NOT NULL`,
        or(eq(giftOrders.status, "pending"), gt(giftOrders.updatedAt, since)),
      ),
    );
  const result: ReconcileResult = { checked: 0, changed: [], errors: 0 };
  for (const order of rows) {
    let charge: ChargeSnapshot;
    try {
      charge = await deps.provider.getCharge(order.providerOrderId!);
    } catch (err) {
      // 404: cobrança que o provedor não conhece mais (no simulado, a API reiniciou).
      if (!(err instanceof PaymentProviderError && err.status === 404)) {
        result.errors++;
        console.warn(`[conciliação] Falha ao consultar o pedido ${order.publicId}.`);
      }
      continue;
    }
    result.checked++;
    const { changedTo } = await applyCharge(deps, charge);
    if (changedTo)
      result.changed.push({ publicId: order.publicId, from: order.status, to: changedTo });
  }
  return result;
}

export type RefundOutcome =
  { ok: true; order: OrderRow | null } | { ok: false; status: 404 | 409 | 502; message: string };

/**
 * Reembolso pelo painel: pede ao provedor e aplica o resultado (pedido `refunded`, cotas
 * devolvidas). Grava quando foi e o motivo (`note`). O recado que veio com o presente sai do
 * mural e fica oculto (não volta para a fila de pendentes).
 */
export async function refundOrder(
  deps: OrderDeps,
  publicId: string,
  note: string | null = null,
): Promise<RefundOutcome> {
  const [order] = await deps.db.select().from(giftOrders).where(eq(giftOrders.publicId, publicId));
  if (!order) return { ok: false, status: 404, message: "Pedido não encontrado." };
  if (order.status !== "paid" || !order.providerOrderId) {
    return {
      ok: false,
      status: 409,
      message: "Só pedidos pagos podem ser reembolsados.",
    };
  }
  let charge: ChargeSnapshot;
  try {
    charge = await deps.provider.refund(order.providerOrderId);
  } catch (err) {
    if (
      deps.provider.name === "simulado" &&
      err instanceof PaymentProviderError &&
      err.status === 404
    ) {
      // Simulado: a cobrança ficou só na memória de uma execução anterior da API.
      charge = simulatedRefund(order);
    } else {
      console.error(`[pedidos] Reembolso do pedido ${publicId} falhou no provedor.`, err);
      return {
        ok: false,
        status: 502,
        message:
          "O provedor de pagamento não confirmou o reembolso. Tente de novo em alguns minutos ou faça pelo painel do provedor.",
      };
    }
  }
  if (charge.status !== "refunded") {
    return {
      ok: false,
      status: 502,
      message: `O provedor respondeu "${charge.statusDetail ?? charge.status}" em vez de reembolsado. Confira no painel do provedor.`,
    };
  }
  await applyCharge(deps, { ...charge, externalReference: order.publicId });
  const moment = deps.now();
  await deps.db
    .update(giftOrders)
    .set({ refundedAt: moment, refundNote: note })
    .where(eq(giftOrders.id, order.id));
  await deps.db
    .update(messages)
    .set({ approved: false, hiddenAt: moment })
    .where(eq(messages.giftOrderId, order.id));
  const [fresh] = await deps.db.select().from(giftOrders).where(eq(giftOrders.id, order.id));
  return { ok: true, order: fresh ?? null };
}

function simulatedRefund(order: OrderRow): ChargeSnapshot {
  return {
    providerOrderId: order.providerOrderId!,
    externalReference: order.publicId,
    status: "refunded",
    statusDetail: "refunded",
    method: order.method,
    paymentId: null,
    amountCents: orderTotalCents(order),
    pix: null,
    raw: { simulado: true },
  };
}
