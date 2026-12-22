import {
  fromAmount,
  parsePaymentEvent,
  PaymentProviderError,
  toAmount,
  verifyWebhookToken,
  type CardCheckoutInput,
  type ChargeSnapshot,
  type PaymentProvider,
  type PixChargeInput,
  type ProviderStatus,
  type WebhookRequest,
} from "./provider.ts";

/*
 * Asaas, API v3 (docs.asaas.com), com `fetch` direto: são poucas chamadas REST e assim os
 * testes trocam o `fetch` por respostas gravadas. Autenticação pelo header `access_token`.
 *
 * - Pix: cliente (o Asaas exige CPF) → cobrança `billingType: PIX` → `/pixQrCode` (imagem em
 *   base64 + copia e cola). O QR do Asaas vale muito além dos nossos 30 minutos, então a API
 *   apaga a cobrança quando o pedido expira.
 * - Cartão: cobrança `billingType: CREDIT_CARD` e a pessoa paga na fatura hospedada do Asaas
 *   (`invoiceUrl`). O número do cartão nunca passa pelo nosso servidor. Parcelado (2x a 12x):
 *   a mesma chamada com `installmentCount` + `totalValue` (sem `value`); o Asaas cria um
 *   parcelamento (id UUID) com uma cobrança por parcela. Para nós a cobrança do pedido é o
 *   parcelamento inteiro: status, cancelamento (`DELETE /installments/{id}`) e estorno
 *   (`POST /installments/{id}/refund`) vão nele, nunca numa parcela solta.
 * - Webhook: o Asaas manda o token cadastrado no header `asaas-access-token`; o status vem
 *   sempre de um GET na cobrança, nunca do corpo do aviso.
 *
 * O CPF só atravessa esta camada a caminho do Asaas: não é gravado nem logado.
 */

export type AsaasEnvironment = "sandbox" | "producao";

export const ASAAS_URLS: Record<AsaasEnvironment, string> = {
  sandbox: "https://api-sandbox.asaas.com/v3",
  producao: "https://api.asaas.com/v3",
};

/** Ambiente pelo prefixo da chave ($aact_hmlg_ = sandbox, $aact_prod_ = produção). */
export function asaasEnvFromKey(key: string): AsaasEnvironment | null {
  if (key.startsWith("$aact_hmlg_")) return "sandbox";
  if (key.startsWith("$aact_prod_")) return "producao";
  return null;
}

export interface AsaasOptions {
  apiKey: string;
  environment: AsaasEnvironment;
  webhookToken: string;
  /** Sobrescreve a URL base (testes). */
  apiUrl?: string;
  fetch?: typeof fetch;
  /** Relógio (testes): define o vencimento das cobranças. */
  now?: () => Date;
}

/** Partes da cobrança (payment) do Asaas que usamos. */
export interface AsaasPayment {
  object?: string;
  id: string;
  customer?: string;
  status: string;
  billingType?: string;
  value?: number;
  externalReference?: string | null;
  invoiceUrl?: string | null;
  deleted?: boolean;
  /** Id do parcelamento, quando a cobrança é uma parcela. */
  installment?: string | null;
  /** Número da parcela (o webhook pode mandar null). */
  installmentNumber?: number | null;
}

/** Parcelamento (installment) do Asaas: `value` é o total; cada parcela é um payment. */
export interface AsaasInstallment {
  object?: string;
  id: string;
  value?: number;
  paymentValue?: number;
  installmentCount?: number;
  billingType?: string;
  customer?: string;
  externalReference?: string | null;
  deleted?: boolean;
  refunds?: unknown[] | null;
}

/** Ids de cobrança do Asaas começam com pay_; os de parcelamento são UUID. */
export const isAsaasPlanId = (id: string) => !id.startsWith("pay_");

interface AsaasList<T> {
  object?: "list";
  hasMore?: boolean;
  data: T[];
}

/**
 * Status da cobrança → nosso vocabulário. Confirmada/recebida = pago (no cartão o dinheiro
 * cai 30 dias depois, mas a compra está aprovada). Estorno pedido ou em andamento já conta
 * como devolvido. Chargeback não desfaz o presente sozinho (os noivos decidem no painel).
 */
export function mapAsaasStatus(payment: Pick<AsaasPayment, "status" | "deleted">): ProviderStatus {
  if (payment.deleted) return "cancelled";
  switch (payment.status) {
    case "CONFIRMED":
    case "RECEIVED":
    case "RECEIVED_IN_CASH":
    case "DUNNING_RECEIVED":
    case "CHARGEBACK_REQUESTED":
    case "CHARGEBACK_DISPUTE":
    case "AWAITING_CHARGEBACK_REVERSAL":
      return "approved";
    case "REFUNDED":
    case "REFUND_REQUESTED":
    case "REFUND_IN_PROGRESS":
      return "refunded";
    case "OVERDUE":
      return "expired";
    default:
      return "pending"; // PENDING, AWAITING_RISK_ANALYSIS, DUNNING_REQUESTED
  }
}

/**
 * Status do parcelamento inteiro a partir das parcelas (o Asaas não tem status agregado).
 * Todas estornadas → devolvido; alguma confirmada → pago (as outras vão sendo recebidas mês
 * a mês e não mudam nada); senão vale a primeira parcela (pendente, vencida…).
 */
export function mapAsaasPlanStatus(
  plan: Pick<AsaasInstallment, "deleted">,
  payments: Pick<AsaasPayment, "status" | "deleted" | "installmentNumber">[],
): ProviderStatus {
  const live = payments.filter((p) => !p.deleted);
  if (plan.deleted || live.length === 0) return "cancelled";
  const statuses = live.map(mapAsaasStatus);
  if (statuses.every((st) => st === "refunded")) return "refunded";
  if (statuses.includes("approved")) return "approved";
  if (statuses.includes("refunded")) return "refunded";
  return mapAsaasStatus(firstInstallment(live)!);
}

function firstInstallment<T extends Pick<AsaasPayment, "installmentNumber">>(list: T[]) {
  return [...list].sort((a, b) => (a.installmentNumber ?? 99) - (b.installmentNumber ?? 99))[0];
}

/** Foto do parcelamento: id do parcelamento, total, status agregado e link da 1ª parcela. */
export function snapshotFromPlan(
  plan: AsaasInstallment,
  payments: AsaasPayment[],
  externalReference = "",
): ChargeSnapshot {
  const status = mapAsaasPlanStatus(plan, payments);
  const live = payments.filter((p) => !p.deleted);
  const first = firstInstallment(live.length ? live : payments);
  const representative =
    status === "approved"
      ? live.find((p) => mapAsaasStatus(p) === "approved")
      : status === "refunded"
        ? live.find((p) => mapAsaasStatus(p) === "refunded")
        : first;
  const total =
    plan.value !== undefined
      ? fromAmount(plan.value)
      : live.reduce((sum, p) => sum + fromAmount(p.value), 0);
  return {
    providerOrderId: plan.id,
    externalReference:
      plan.externalReference ??
      payments.find((p) => p.externalReference)?.externalReference ??
      externalReference,
    status,
    statusDetail: (plan.deleted || !representative ? "DELETED" : representative.status)
      .toLowerCase()
      .slice(0, 64),
    method: "card",
    paymentId: plan.id,
    amountCents: total,
    installments: plan.installmentCount ?? payments.length,
    pix: null,
    checkoutUrl: first?.invoiceUrl ?? null,
    raw: {
      installment: plan,
      payments: payments.map((p) => ({
        id: p.id,
        status: p.status,
        value: p.value,
        installmentNumber: p.installmentNumber ?? null,
        deleted: p.deleted ?? false,
      })),
    },
  };
}

export function snapshotFromPayment(
  payment: AsaasPayment,
  pix: ChargeSnapshot["pix"] = null,
): ChargeSnapshot {
  const status = mapAsaasStatus(payment);
  const isCard = payment.billingType === "CREDIT_CARD" || payment.billingType === "DEBIT_CARD";
  return {
    providerOrderId: payment.id,
    externalReference: payment.externalReference ?? "",
    status,
    statusDetail: (payment.deleted ? "DELETED" : payment.status).toLowerCase().slice(0, 64),
    method: isCard ? "card" : "pix",
    paymentId: payment.id,
    amountCents: fromAmount(payment.value),
    pix: status === "pending" ? pix : null,
    checkoutUrl: payment.invoiceUrl ?? null,
    raw: payment,
  };
}

/** Data (AAAA-MM-DD) de amanhã em São Paulo: vencimento que não vira "atrasada" à meia-noite. */
export function dueDate(now: Date): string {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(tomorrow);
}

/** Só os códigos e descrições do erro do Asaas (nada do corpo que enviamos). */
function errorDetails(json: unknown): unknown {
  const errors = (json as { errors?: { code?: unknown; description?: unknown }[] } | undefined)
    ?.errors;
  return Array.isArray(errors)
    ? errors.map((e) => ({ code: e.code, description: e.description }))
    : undefined;
}

export function createAsaasProvider(opts: AsaasOptions): PaymentProvider {
  const base = (opts.apiUrl ?? ASAAS_URLS[opts.environment]).replace(/\/+$/, "");
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? (() => new Date());
  // O Asaas exige User-Agent em contas novas (nome da aplicação e ambiente).
  const userAgent = `casamento-dani-gustavo/1.0 (Node.js; ${opts.environment})`;

  async function call<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown) {
    const headers: Record<string, string> = {
      access_token: opts.apiKey,
      accept: "application/json",
      "user-agent": userAgent,
    };
    if (body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      throw new PaymentProviderError("O Asaas não respondeu.", 0, String(err));
    }
    const text = await res.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    if (!res.ok) {
      // Caminho sem o query string: ele pode levar o CPF (busca de cliente).
      throw new PaymentProviderError(
        `O Asaas respondeu ${res.status} em ${method} ${path.split("?")[0]}.`,
        res.status,
        errorDetails(json),
      );
    }
    return json as T;
  }

  async function findOrCreateCustomer(input: PixChargeInput): Promise<string> {
    const cpf = (input.payerCpf ?? "").replace(/\D/g, "");
    if (cpf.length !== 11) {
      throw new PaymentProviderError("O Asaas exige o CPF de quem paga.", 422);
    }
    const found = await call<AsaasList<{ id: string }>>("GET", `/customers?cpfCnpj=${cpf}&limit=1`);
    if (found.data[0]?.id) return found.data[0].id;
    const created = await call<{ id: string }>("POST", "/customers", {
      name: input.payerName,
      cpfCnpj: cpf,
      email: input.payerEmail,
      // O comprovante é nosso: o Asaas não manda e-mails de cobrança ao convidado.
      notificationDisabled: true,
    });
    return created.id;
  }

  const getPayment = (id: string) =>
    call<AsaasPayment>("GET", `/payments/${encodeURIComponent(id)}`);

  async function listPayments(externalReference: string) {
    const list = await call<AsaasList<AsaasPayment>>(
      "GET",
      `/payments?externalReference=${encodeURIComponent(externalReference)}&limit=100`,
    );
    return list.data;
  }

  async function deletePayment(id: string) {
    await call("DELETE", `/payments/${encodeURIComponent(id)}`);
  }

  /** Cancela um parcelamento sem pagamento (o Asaas apaga todas as parcelas). */
  async function deletePlan(id: string) {
    await call("DELETE", `/installments/${encodeURIComponent(id)}`);
  }

  async function getPlan(id: string, externalReference?: string) {
    const path = `/installments/${encodeURIComponent(id)}`;
    const [plan, list] = await Promise.all([
      call<AsaasInstallment>("GET", path),
      call<AsaasList<AsaasPayment>>("GET", `${path}/payments?limit=100`),
    ]);
    return snapshotFromPlan(plan, list.data, externalReference);
  }

  /** Cobranças do pedido, com as parcelas agrupadas no parcelamento. */
  async function chargesFrom(
    list: AsaasPayment[],
    externalReference: string,
  ): Promise<ChargeSnapshot[]> {
    const out: ChargeSnapshot[] = [];
    const plans = new Set<string>();
    for (const p of list) {
      if (!p.installment) {
        out.push(snapshotFromPayment(p));
        continue;
      }
      if (plans.has(p.installment)) continue;
      plans.add(p.installment);
      try {
        out.push(await getPlan(p.installment, externalReference));
      } catch (err) {
        // Parcelamento que o Asaas não acha mais (apagado): não há o que pagar nele.
        if (!(err instanceof PaymentProviderError && err.status === 404)) throw err;
      }
    }
    return out;
  }

  const chargesOf = async (externalReference: string) =>
    chargesFrom(await listPayments(externalReference), externalReference);

  return {
    name: "asaas",
    publicKey: null,
    requiresCpf: true,

    async createPix(input) {
      const customer = await findOrCreateCustomer(input);
      const payment = await call<AsaasPayment>("POST", "/payments", {
        customer,
        billingType: "PIX",
        value: toAmount(input.amountCents),
        dueDate: dueDate(now()),
        description: input.description.slice(0, 500),
        externalReference: input.publicId,
      });
      let qr: { encodedImage?: string; payload?: string };
      try {
        qr = await call("GET", `/payments/${encodeURIComponent(payment.id)}/pixQrCode`);
      } catch (err) {
        // Sem QR (ex.: conta sem chave Pix): não deixa uma cobrança órfã no Asaas.
        await deletePayment(payment.id).catch(() => undefined);
        throw err;
      }
      if (!qr.payload) {
        await deletePayment(payment.id).catch(() => undefined);
        throw new PaymentProviderError("O Asaas não devolveu o código Pix.", 502);
      }
      return snapshotFromPayment(payment, {
        code: qr.payload,
        qrImageBase64: qr.encodedImage ?? null,
        ticketUrl: payment.invoiceUrl ?? null,
      });
    },

    createCard() {
      return Promise.reject(
        new PaymentProviderError(
          "No Asaas o cartão é pago na fatura hospedada (createCardCheckout).",
          400,
        ),
      );
    },

    async createCardCheckout(input: CardCheckoutInput) {
      const count = Math.max(1, Math.trunc(input.installments || 1));
      // Reaproveita a fatura de cartão aberta com o mesmo total e as mesmas parcelas (clique
      // duplo, voltar da fatura); apaga as outras (a pessoa mudou "cobrir a taxa" ou as
      // parcelas). Parcelado se apaga pelo parcelamento, nunca parcela por parcela.
      const list = await listPayments(input.publicId);
      let customer = list.find((p) => p.customer)?.customer;
      let reuse: ChargeSnapshot | null = null;
      for (const charge of await chargesFrom(list, input.publicId)) {
        if (charge.method !== "card" || charge.status !== "pending") continue;
        const same =
          (charge.installments ?? 1) === count &&
          charge.amountCents === input.amountCents &&
          !!charge.checkoutUrl;
        if (same && !reuse) {
          reuse = charge;
          continue;
        }
        const id = charge.providerOrderId;
        await (isAsaasPlanId(id) ? deletePlan(id) : deletePayment(id)).catch(() => undefined);
      }
      if (reuse) return { ...reuse, checkoutUrl: reuse.checkoutUrl! };
      if (!customer && input.baseChargeId) {
        customer = (await getPayment(input.baseChargeId)).customer;
      }
      if (!customer) {
        throw new PaymentProviderError("Pedido sem cliente no Asaas para cobrar no cartão.", 409);
      }
      const body: Record<string, unknown> = {
        customer,
        billingType: "CREDIT_CARD",
        // Parcelado: só installmentCount + totalValue (mandar value junto é erro no Asaas);
        // a diferença do arredondamento fica na última parcela.
        ...(count >= 2
          ? { installmentCount: count, totalValue: toAmount(input.amountCents) }
          : { value: toAmount(input.amountCents) }),
        dueDate: dueDate(now()),
        description: input.description.slice(0, 500),
        externalReference: input.publicId,
      };
      let payment: AsaasPayment;
      if (input.successUrl) {
        try {
          payment = await call<AsaasPayment>("POST", "/payments", {
            ...body,
            callback: { successUrl: input.successUrl, autoRedirect: true },
          });
        } catch (err) {
          // O Asaas só aceita successUrl do domínio cadastrado na conta: sem ele, a pessoa
          // volta pelo link da fatura e o webhook confirma do mesmo jeito.
          if (!(err instanceof PaymentProviderError && err.status === 400)) throw err;
          payment = await call<AsaasPayment>("POST", "/payments", body);
        }
      } else {
        payment = await call<AsaasPayment>("POST", "/payments", body);
      }
      if (!payment.invoiceUrl) {
        throw new PaymentProviderError("O Asaas não devolveu o link da fatura.", 502);
      }
      if (count >= 2 && payment.installment) {
        // A resposta é a 1ª parcela; o pedido passa a apontar para o parcelamento.
        return {
          ...snapshotFromPayment(payment),
          providerOrderId: payment.installment,
          paymentId: payment.installment,
          amountCents: input.amountCents,
          installments: count,
          checkoutUrl: payment.invoiceUrl,
        };
      }
      return { ...snapshotFromPayment(payment), checkoutUrl: payment.invoiceUrl };
    },

    listCharges: chargesOf,

    async getCharge(id) {
      if (isAsaasPlanId(id)) return getPlan(id);
      const payment = await getPayment(id);
      // Parcela avulsa (ex.: um aviso antigo): responde pelo parcelamento inteiro.
      if (payment.installment) {
        return getPlan(payment.installment, payment.externalReference ?? undefined);
      }
      return snapshotFromPayment(payment);
    },

    async refund(id) {
      if (isAsaasPlanId(id)) {
        // Sem corpo = estorno integral de todas as parcelas. O Asaas aceitou (2xx): conta
        // como devolvido mesmo que alguma parcela ainda apareça "em estorno".
        await call("POST", `/installments/${encodeURIComponent(id)}/refund`);
        const snap = await getPlan(id);
        return snap.status === "refunded"
          ? snap
          : { ...snap, status: "refunded", statusDetail: "refund_requested" };
      }
      // Corpo vazio = estorno integral.
      return snapshotFromPayment(
        await call<AsaasPayment>("POST", `/payments/${encodeURIComponent(id)}/refund`, {}),
      );
    },

    async cancel(id) {
      await (isAsaasPlanId(id) ? deletePlan(id) : deletePayment(id));
    },

    verifyWebhook(req: WebhookRequest) {
      return verifyWebhookToken(opts.webhookToken, req);
    },

    parseWebhook: parsePaymentEvent,
  };
}
