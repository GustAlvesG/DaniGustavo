import { eq, giftOrders, gifts, inArray, payments, webhookEvents } from "@casamento/db";
import { GiftsResponse, OrderView, isValidCpf } from "@casamento/shared";
import { afterAll, describe, expect, it } from "vitest";
import { parseEnv } from "../src/env.ts";
import { refundOrder } from "../src/orders/reconcile.ts";
import { expirePendingOrders } from "../src/orders/service.ts";
import {
  createAsaasProvider,
  createPaymentProvider,
  mapAsaasPlanStatus,
  mapAsaasStatus,
  type AsaasInstallment,
  type AsaasPayment,
  type WebhookRequest,
} from "../src/payments/index.ts";
import { TEST_WEB_KEY, testApp } from "./helpers.ts";

// Respostas gravadas no formato da documentação do Asaas (API v3, docs.asaas.com).

const KEY = "$aact_hmlg_000000000000000000000000000000000000000000000000000000000000chave-teste";
const TOKEN = "token-do-webhook-de-teste-com-32-caracteres-ou-mais";
const CPF = "52998224725"; // CPF válido de exemplo (dígitos verificadores certos)
const QR_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function mockFetch(responder: (call: Call) => { status?: number; body?: unknown }) {
  const calls: Call[] = [];
  const fn = (input: string | URL | Request, init: RequestInit = {}) => {
    const call: Call = {
      url: String(input),
      method: init.method ?? "GET",
      headers: (init.headers ?? {}) as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    calls.push(call);
    const { status = 200, body } = responder(call);
    return Promise.resolve(
      new Response(body === undefined ? "" : JSON.stringify(body), { status }),
    );
  };
  return { fetch: fn as typeof fetch, calls };
}

const payment = (over: Partial<AsaasPayment> & { id: string }): AsaasPayment => ({
  object: "payment",
  customer: "cus_000005219613",
  status: "PENDING",
  billingType: "PIX",
  value: 100,
  externalReference: "PUB1",
  invoiceUrl: `https://sandbox.asaas.com/i/${over.id.replace("pay_", "")}`,
  deleted: false,
  ...over,
});

const provider = (f: typeof fetch) =>
  createAsaasProvider({
    apiKey: KEY,
    environment: "sandbox",
    webhookToken: TOKEN,
    fetch: f,
    now: () => new Date("2026-11-17T15:00:00Z"),
  });

const hookReq = (headers: Record<string, string>, body: unknown): WebhookRequest => ({
  header: (n) => headers[n.toLowerCase()],
  query: () => undefined,
  body,
});

describe("Asaas: cobranças", () => {
  it("Pix: reaproveita o cliente pelo CPF, cria a cobrança e lê o QR", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/customers?")) return { body: { data: [{ id: "cus_1" }] } };
      if (method === "POST" && url.endsWith("/payments")) return { body: payment({ id: "pay_1" }) };
      if (url.endsWith("/payments/pay_1/pixQrCode")) {
        return {
          body: {
            encodedImage: QR_PNG,
            payload: "00020101021226820014br.gov.bcb.pix2560pix.asaas.com/qr/teste",
            expirationDate: "2027-11-18 23:59:59",
          },
        };
      }
      return { status: 404, body: { errors: [{ code: "not_found" }] } };
    });
    const charge = await provider(m.fetch).createPix({
      publicId: "PUB1",
      amountCents: 10000,
      description: "Presente: Cafeteira",
      payerEmail: "ana@exemplo.com",
      payerName: "Ana Teste",
      payerCpf: CPF,
      expiresInMinutes: 30,
    });

    expect(m.calls.map((c) => `${c.method} ${c.url.split("?")[0]}`)).toEqual([
      "GET https://api-sandbox.asaas.com/v3/customers",
      "POST https://api-sandbox.asaas.com/v3/payments",
      "GET https://api-sandbox.asaas.com/v3/payments/pay_1/pixQrCode",
    ]);
    expect(m.calls[0]!.headers.access_token).toBe(KEY);
    expect(m.calls[0]!.headers["user-agent"]).toMatch(/sandbox/);
    expect(m.calls[1]!.body).toEqual({
      customer: "cus_1",
      billingType: "PIX",
      value: 100,
      dueDate: "2026-11-18",
      description: "Presente: Cafeteira",
      externalReference: "PUB1",
    });
    expect(charge).toMatchObject({
      providerOrderId: "pay_1",
      externalReference: "PUB1",
      status: "pending",
      method: "pix",
      amountCents: 10000,
      pix: { code: expect.stringContaining("br.gov.bcb.pix") as string, qrImageBase64: QR_PNG },
    });
  });

  it("Pix: cria o cliente quando o CPF é novo, sem notificações do Asaas", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/customers?")) return { body: { data: [] } };
      if (method === "POST" && url.endsWith("/customers")) return { body: { id: "cus_novo" } };
      if (method === "POST") return { body: payment({ id: "pay_2" }) };
      return { body: { encodedImage: QR_PNG, payload: "000201" } };
    });
    await provider(m.fetch).createPix({
      publicId: "PUB2",
      amountCents: 5000,
      description: "x",
      payerEmail: "ana@exemplo.com",
      payerName: "Ana Teste",
      payerCpf: CPF,
      expiresInMinutes: 30,
    });
    expect(m.calls[1]!.body).toEqual({
      name: "Ana Teste",
      cpfCnpj: CPF,
      email: "ana@exemplo.com",
      notificationDisabled: true,
    });
    expect((m.calls[2]!.body as { customer: string }).customer).toBe("cus_novo");
  });

  it("Pix sem CPF falha antes de chamar o Asaas", async () => {
    const m = mockFetch(() => ({ body: {} }));
    await expect(
      provider(m.fetch).createPix({
        publicId: "P",
        amountCents: 100,
        description: "x",
        payerEmail: "a@exemplo.com",
        payerName: "A",
        expiresInMinutes: 30,
      }),
    ).rejects.toMatchObject({ name: "PaymentProviderError", status: 422 });
    expect(m.calls).toHaveLength(0);
  });

  it("sem QR (ex.: conta sem chave Pix) apaga a cobrança e avisa", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/customers?")) return { body: { data: [{ id: "cus_1" }] } };
      if (method === "POST") return { body: payment({ id: "pay_3" }) };
      if (method === "DELETE") return { body: { deleted: true, id: "pay_3" } };
      return { status: 400, body: { errors: [{ code: "invalid_action", description: "x" }] } };
    });
    await expect(
      provider(m.fetch).createPix({
        publicId: "P3",
        amountCents: 100,
        description: "x",
        payerEmail: "a@exemplo.com",
        payerName: "A",
        payerCpf: CPF,
        expiresInMinutes: 30,
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(m.calls.at(-1)).toMatchObject({ method: "DELETE" });
  });

  it("erro do Asaas não leva o CPF na mensagem (a busca de cliente vai na URL)", async () => {
    const m = mockFetch(() => ({
      status: 401,
      body: { errors: [{ code: "invalid_access_token", description: "chave inválida" }] },
    }));
    const err = (await provider(m.fetch)
      .createPix({
        publicId: "P",
        amountCents: 100,
        description: "x",
        payerEmail: "a@exemplo.com",
        payerName: "A",
        payerCpf: CPF,
        expiresInMinutes: 30,
      })
      .catch((e: unknown) => e)) as Error & { details: unknown };
    expect(err.message).not.toContain(CPF);
    expect(JSON.stringify(err.details)).not.toContain(CPF);
    expect(err.details).toEqual([{ code: "invalid_access_token", description: "chave inválida" }]);
  });

  it("cartão: cobrança CREDIT_CARD com o cliente do Pix e link da fatura", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?externalReference=")) {
        return { body: { object: "list", hasMore: false, data: [payment({ id: "pay_pix" })] } };
      }
      if (method === "POST") {
        return {
          body: payment({ id: "pay_card", billingType: "CREDIT_CARD", value: 104.98 }),
        };
      }
      return { status: 404 };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10498,
      description: "Presente: Cafeteira",
      installments: 1,
      baseChargeId: "pay_pix",
      successUrl: "https://danigustavo.com.br/presentes/obrigado/PUB1",
    });
    expect(m.calls[1]!.body).toEqual({
      customer: "cus_000005219613",
      billingType: "CREDIT_CARD",
      value: 104.98,
      dueDate: "2026-11-18",
      description: "Presente: Cafeteira",
      externalReference: "PUB1",
      callback: {
        successUrl: "https://danigustavo.com.br/presentes/obrigado/PUB1",
        autoRedirect: true,
      },
    });
    expect(charge).toMatchObject({
      providerOrderId: "pay_card",
      method: "card",
      checkoutUrl: "https://sandbox.asaas.com/i/card",
    });
  });

  it("cartão: successUrl recusada (domínio não cadastrado) cria sem redirecionamento", async () => {
    let posts = 0;
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?")) return { body: { data: [] } };
      if (url.endsWith("/payments/pay_pix")) return { body: payment({ id: "pay_pix" }) };
      if (method === "POST" && ++posts === 1) {
        return { status: 400, body: { errors: [{ code: "invalid_callback" }] } };
      }
      return { body: payment({ id: "pay_c2", billingType: "CREDIT_CARD" }) };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10000,
      description: "x",
      installments: 1,
      baseChargeId: "pay_pix",
      successUrl: "https://outro-dominio.com/obrigado",
    });
    expect(posts).toBe(2);
    expect(m.calls.at(-1)!.body).not.toHaveProperty("callback");
    expect(charge.checkoutUrl).toBe("https://sandbox.asaas.com/i/c2");
  });

  it("cartão: reaproveita a fatura aberta do mesmo valor e apaga a de outro valor", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?")) {
        return {
          body: {
            data: [
              payment({ id: "pay_pix" }),
              payment({ id: "pay_old", billingType: "CREDIT_CARD", value: 104.98 }),
              payment({ id: "pay_same", billingType: "CREDIT_CARD", value: 100 }),
            ],
          },
        };
      }
      if (method === "DELETE") return { body: { deleted: true } };
      return { status: 500 };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10000,
      description: "x",
      installments: 1,
      baseChargeId: "pay_pix",
      successUrl: null,
    });
    expect(charge.providerOrderId).toBe("pay_same");
    expect(m.calls.filter((c) => c.method === "POST")).toHaveLength(0);
    expect(m.calls.find((c) => c.method === "DELETE")?.url).toMatch(/pay_old$/);
  });

  it("estorno é POST /payments/{id}/refund e cancelar é DELETE", async () => {
    const m = mockFetch(({ method }) =>
      method === "DELETE"
        ? { body: { deleted: true, id: "pay_9" } }
        : { body: payment({ id: "pay_9", status: "REFUNDED" }) },
    );
    const p = provider(m.fetch);
    expect((await p.refund("pay_9")).status).toBe("refunded");
    expect(m.calls[0]).toMatchObject({
      method: "POST",
      url: "https://api-sandbox.asaas.com/v3/payments/pay_9/refund",
      body: {},
    });
    await p.cancel("pay_9");
    expect(m.calls[1]).toMatchObject({
      method: "DELETE",
      url: "https://api-sandbox.asaas.com/v3/payments/pay_9",
    });
  });

  it("cobrança inexistente vira PaymentProviderError 404", async () => {
    const m = mockFetch(() => ({ status: 404, body: { errors: [] } }));
    await expect(provider(m.fetch).getCharge("pay_x")).rejects.toMatchObject({ status: 404 });
  });

  it("traduz os status da cobrança", () => {
    expect(mapAsaasStatus({ status: "PENDING" })).toBe("pending");
    expect(mapAsaasStatus({ status: "AWAITING_RISK_ANALYSIS" })).toBe("pending");
    expect(mapAsaasStatus({ status: "CONFIRMED" })).toBe("approved");
    expect(mapAsaasStatus({ status: "RECEIVED" })).toBe("approved");
    expect(mapAsaasStatus({ status: "REFUNDED" })).toBe("refunded");
    expect(mapAsaasStatus({ status: "REFUND_IN_PROGRESS" })).toBe("refunded");
    expect(mapAsaasStatus({ status: "OVERDUE" })).toBe("expired");
    expect(mapAsaasStatus({ status: "PENDING", deleted: true })).toBe("cancelled");
    expect(mapAsaasStatus({ status: "CHARGEBACK_REQUESTED" })).toBe("approved");
  });
});

describe("Asaas: cartão parcelado", () => {
  const PLAN = "2765d086-c7c5-5cca-898a-4262d212587c";
  const OTHER = "9a1f5b2e-1111-4c3d-8e9f-000000000002";
  const part = (n: number, over: Partial<AsaasPayment> = {}) =>
    payment({
      id: `pay_p${n}`,
      billingType: "CREDIT_CARD",
      value: n === 3 ? 35.01 : 35,
      installment: PLAN,
      installmentNumber: n,
      ...over,
    });
  const plan = (over: Partial<AsaasInstallment> = {}): AsaasInstallment => ({
    object: "installment",
    id: PLAN,
    value: 105.01,
    paymentValue: 35,
    installmentCount: 3,
    billingType: "CREDIT_CARD",
    customer: "cus_000005219613",
    deleted: false,
    refunds: null,
    ...over,
  });

  it("cria o parcelamento com installmentCount + totalValue, sem value", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?externalReference=")) {
        return { body: { data: [payment({ id: "pay_pix" })] } };
      }
      if (method === "POST") return { body: part(1) };
      return { status: 404 };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10501,
      installments: 3,
      description: "Presente: Cafeteira",
      baseChargeId: "pay_pix",
      successUrl: null,
    });
    expect(m.calls[1]).toMatchObject({ method: "POST" });
    expect(m.calls[1]!.body).toEqual({
      customer: "cus_000005219613",
      billingType: "CREDIT_CARD",
      installmentCount: 3,
      totalValue: 105.01,
      dueDate: "2026-11-18",
      description: "Presente: Cafeteira",
      externalReference: "PUB1",
    });
    // A resposta é a 1ª parcela; o pedido passa a conhecer o parcelamento inteiro.
    expect(charge).toMatchObject({
      providerOrderId: PLAN,
      amountCents: 10501,
      installments: 3,
      method: "card",
      status: "pending",
      checkoutUrl: "https://sandbox.asaas.com/i/p1",
    });
  });

  it("reaproveita o parcelamento aberto igual e apaga o de outras parcelas e o à vista", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?externalReference=")) {
        return {
          body: {
            data: [
              payment({ id: "pay_pix" }),
              payment({ id: "pay_avista", billingType: "CREDIT_CARD", value: 105.01 }),
              part(1),
              part(2),
              part(3),
              payment({
                id: "pay_q1",
                billingType: "CREDIT_CARD",
                value: 52.5,
                installment: OTHER,
                installmentNumber: 1,
              }),
            ],
          },
        };
      }
      if (url.endsWith(`/installments/${PLAN}`)) return { body: plan() };
      if (url.includes(`/installments/${PLAN}/payments`)) {
        return { body: { data: [part(1), part(2), part(3)] } };
      }
      if (url.endsWith(`/installments/${OTHER}`) && method === "GET") {
        return { body: plan({ id: OTHER, value: 105, installmentCount: 2 }) };
      }
      if (url.includes(`/installments/${OTHER}/payments`)) {
        return { body: { data: [payment({ id: "pay_q1", billingType: "CREDIT_CARD" })] } };
      }
      if (method === "DELETE") return { body: { deleted: true } };
      return { status: 500 };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10501,
      installments: 3,
      description: "x",
      baseChargeId: "pay_pix",
      successUrl: null,
    });
    expect(charge).toMatchObject({ providerOrderId: PLAN, installments: 3 });
    expect(charge.checkoutUrl).toBe("https://sandbox.asaas.com/i/p1");
    expect(m.calls.filter((c) => c.method === "POST")).toHaveLength(0);
    expect(m.calls.filter((c) => c.method === "DELETE").map((c) => c.url)).toEqual([
      "https://api-sandbox.asaas.com/v3/payments/pay_avista",
      `https://api-sandbox.asaas.com/v3/installments/${OTHER}`,
    ]);
  });

  it("à vista não reaproveita um parcelamento com o mesmo total", async () => {
    const m = mockFetch(({ url, method }) => {
      if (url.includes("/payments?externalReference=")) return { body: { data: [part(1)] } };
      if (url.endsWith(`/installments/${PLAN}`)) return { body: plan() };
      if (url.includes(`/installments/${PLAN}/payments`)) return { body: { data: [part(1)] } };
      if (method === "DELETE") return { body: { deleted: true } };
      if (method === "POST") {
        return { body: payment({ id: "pay_1x", billingType: "CREDIT_CARD", value: 105.01 }) };
      }
      return { status: 404 };
    });
    const charge = await provider(m.fetch).createCardCheckout!({
      publicId: "PUB1",
      amountCents: 10501,
      installments: 1,
      description: "x",
      baseChargeId: null,
      successUrl: null,
    });
    expect(m.calls.find((c) => c.method === "DELETE")?.url).toMatch(/\/installments\//);
    expect(m.calls.find((c) => c.method === "POST")?.body).toMatchObject({ value: 105.01 });
    expect(m.calls.find((c) => c.method === "POST")?.body).not.toHaveProperty("installmentCount");
    expect(charge.providerOrderId).toBe("pay_1x");
  });

  it("consulta de uma parcela responde pelo parcelamento inteiro", async () => {
    const parts = [part(1, { status: "CONFIRMED" }), part(2, { status: "CONFIRMED" }), part(3)];
    const m = mockFetch(({ url }) => {
      if (url.endsWith("/payments/pay_p2")) return { body: part(2, { status: "CONFIRMED" }) };
      if (url.endsWith(`/installments/${PLAN}`)) return { body: plan() };
      if (url.includes(`/installments/${PLAN}/payments`)) return { body: { data: parts } };
      return { status: 404 };
    });
    const charge = await provider(m.fetch).getCharge("pay_p2");
    expect(charge).toMatchObject({
      providerOrderId: PLAN,
      paymentId: PLAN,
      externalReference: "PUB1",
      status: "approved",
      statusDetail: "confirmed",
      amountCents: 10501,
      installments: 3,
    });
    expect(
      m.calls.some((c) => c.url.includes("/installments/") && c.url.includes("limit=100")),
    ).toBe(true);
  });

  it("estorno é POST /installments/{id}/refund sem corpo; cancelar é DELETE /installments/{id}", async () => {
    let refunded = false;
    const m = mockFetch(({ url, method }) => {
      if (method === "POST") {
        refunded = true;
        return { body: plan() };
      }
      if (method === "DELETE") return { body: { deleted: true, id: PLAN } };
      if (url.endsWith(`/installments/${PLAN}`)) return { body: plan() };
      // Logo depois do pedido, as parcelas ainda podem aparecer confirmadas.
      const status = refunded ? "CONFIRMED" : "CONFIRMED";
      return { body: { data: [part(1, { status }), part(2, { status }), part(3, { status })] } };
    });
    const p = provider(m.fetch);
    const charge = await p.refund(PLAN);
    expect(m.calls[0]).toMatchObject({
      method: "POST",
      url: `https://api-sandbox.asaas.com/v3/installments/${PLAN}/refund`,
      body: undefined,
    });
    expect(m.calls[0]!.headers).not.toHaveProperty("content-type");
    expect(charge).toMatchObject({ status: "refunded", statusDetail: "refund_requested" });
    await p.cancel(PLAN);
    expect(m.calls.at(-1)).toMatchObject({
      method: "DELETE",
      url: `https://api-sandbox.asaas.com/v3/installments/${PLAN}`,
    });
  });

  it("status agregado das parcelas", () => {
    const st = (...statuses: string[]) =>
      mapAsaasPlanStatus(
        {},
        statuses.map((status, i) => ({ status, installmentNumber: i + 1 })),
      );
    expect(st("PENDING", "PENDING", "PENDING")).toBe("pending");
    expect(st("CONFIRMED", "CONFIRMED", "CONFIRMED")).toBe("approved");
    expect(st("RECEIVED", "CONFIRMED", "CONFIRMED")).toBe("approved");
    expect(st("PENDING", "CONFIRMED", "PENDING")).toBe("approved");
    expect(st("REFUNDED", "REFUNDED", "REFUND_REQUESTED")).toBe("refunded");
    expect(st("REFUNDED", "CONFIRMED")).toBe("approved");
    expect(st("OVERDUE", "PENDING")).toBe("expired");
    expect(mapAsaasPlanStatus({ deleted: true }, [{ status: "PENDING" }])).toBe("cancelled");
    expect(mapAsaasPlanStatus({}, [{ status: "PENDING", deleted: true }])).toBe("cancelled");
  });
});

describe("Asaas: webhook", () => {
  const p = provider(mockFetch(() => ({ body: {} })).fetch);
  const body = { id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: "pay_1" } };

  it("confere o token do header asaas-access-token", () => {
    expect(p.verifyWebhook(hookReq({ "asaas-access-token": TOKEN }, body))).toBe(true);
    expect(p.verifyWebhook(hookReq({ "asaas-access-token": `${TOKEN}x` }, body))).toBe(false);
    expect(p.verifyWebhook(hookReq({}, body))).toBe(false);
    const empty = createAsaasProvider({ apiKey: KEY, environment: "sandbox", webhookToken: "" });
    expect(empty.verifyWebhook(hookReq({ "asaas-access-token": "" }, body))).toBe(false);
  });

  it("lê o id do evento e da cobrança; ignora eventos que não mudam o pedido", () => {
    expect(p.parseWebhook(hookReq({}, body))).toEqual({
      eventId: "evt_1",
      providerOrderId: "pay_1",
      type: "PAYMENT_RECEIVED",
    });
    expect(p.parseWebhook(hookReq({}, { ...body, event: "PAYMENT_CREATED" }))).toBeNull();
    expect(p.parseWebhook(hookReq({}, { ...body, event: "CHECKOUT_PAID" }))).toBeNull();
    expect(p.parseWebhook(hookReq({}, { event: "PAYMENT_RECEIVED" }))).toBeNull();
  });

  it("aviso de uma parcela aponta para o parcelamento", () => {
    const parcela = {
      id: "evt_2",
      event: "PAYMENT_CONFIRMED",
      payment: {
        id: "pay_p2",
        installment: "2765d086-c7c5-5cca-898a-4262d212587c",
        installmentNumber: null,
      },
    };
    expect(p.parseWebhook(hookReq({}, parcela))).toEqual({
      eventId: "evt_2",
      providerOrderId: "2765d086-c7c5-5cca-898a-4262d212587c",
      type: "PAYMENT_CONFIRMED",
    });
  });
});

describe("Asaas: configuração no .env", () => {
  const base = {
    DATABASE_URL: "mysql://root:@127.0.0.1:3306/casamento",
    API_URL: "http://localhost:3333",
    WEB_KEY: "x".repeat(32),
    BETTER_AUTH_SECRET: "y".repeat(32),
    BETTER_AUTH_URL: "http://localhost:3333",
  };

  it("sem PAYMENT_PROVIDER usa o simulado, mesmo com a chave no .env", () => {
    expect(createPaymentProvider(parseEnv(base)).name).toBe("simulado");
    expect(createPaymentProvider(parseEnv({ ...base, ASAAS_API_KEY: KEY })).name).toBe("simulado");
  });

  it("PAYMENT_PROVIDER=asaas exige a chave; o token do webhook só é obrigatório em produção", () => {
    expect(() => parseEnv({ ...base, PAYMENT_PROVIDER: "asaas" })).toThrow(/ASAAS_API_KEY/);
    const asaas = { ...base, PAYMENT_PROVIDER: "asaas", ASAAS_API_KEY: KEY };
    expect(parseEnv(asaas).ASAAS_WEBHOOK_TOKEN).toBeUndefined();
    expect(() => parseEnv({ ...asaas, NODE_ENV: "production" })).toThrow(
      /ASAAS_WEBHOOK_TOKEN: é obrigatória em produção/,
    );
    expect(() => parseEnv({ ...asaas, ASAAS_WEBHOOK_TOKEN: "curto" })).toThrow(
      /ASAAS_WEBHOOK_TOKEN: fora do padrão/,
    );
    const env = parseEnv({
      ...base,
      PAYMENT_PROVIDER: "asaas",
      ASAAS_API_KEY: KEY,
      ASAAS_WEBHOOK_TOKEN: TOKEN,
    });
    expect(env.ASAAS_ENV).toBe("sandbox");
    const p = createPaymentProvider(env);
    expect(p.name).toBe("asaas");
    expect(p.requiresCpf).toBe(true);
  });

  it("deduz o ambiente pelo prefixo e falha se ASAAS_ENV divergir (sem mostrar a chave)", () => {
    const prod = KEY.replace("$aact_hmlg_", "$aact_prod_");
    expect(parseEnv({ ...base, ASAAS_API_KEY: prod }).ASAAS_ENV).toBe("producao");
    let message = "";
    try {
      parseEnv({ ...base, ASAAS_API_KEY: prod, ASAAS_ENV: "sandbox" });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/ASAAS_ENV: diz sandbox, mas a ASAAS_API_KEY é de producao/);
    expect(message).not.toContain(prod);
    expect(() => parseEnv({ ...base, ASAAS_API_KEY: "chave-sem-prefixo" })).toThrow(/ASAAS_ENV/);
    expect(parseEnv({ ...base, ASAAS_API_KEY: "outra", ASAAS_ENV: "producao" }).ASAAS_ENV).toBe(
      "producao",
    );
    expect(() => parseEnv({ ...base, PAYMENT_PROVIDER: "mercadopago" })).toThrow(
      /use simulado ou asaas/,
    );
  });

  it("valida o CPF pelos dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("123")).toBe(false);
  });
});

describe("Asaas de ponta a ponta na API (fetch mockado)", () => {
  // Estado do "Asaas": cobranças por id; o teste muda o status como o banco faria.
  const remote = new Map<string, AsaasPayment>();
  const plans = new Map<string, AsaasInstallment>();
  let seq = 0;
  const m = mockFetch(({ url, method, body }) => {
    const path = url.replace("https://api-sandbox.asaas.com/v3", "");
    if (path.startsWith("/customers?")) return { body: { data: [{ id: "cus_e2e" }] } };
    if (
      method === "POST" &&
      path === "/payments" &&
      (body as { installmentCount?: number }).installmentCount
    ) {
      // Parcelado: uma cobrança por parcela, a diferença do arredondamento na última.
      const b = body as { externalReference: string; installmentCount: number; totalValue: number };
      const planId = `0e2e0000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
      const totalCents = Math.round(b.totalValue * 100);
      const each = Math.floor(totalCents / b.installmentCount);
      plans.set(planId, {
        object: "installment",
        id: planId,
        value: b.totalValue,
        installmentCount: b.installmentCount,
        billingType: "CREDIT_CARD",
        customer: "cus_e2e",
        deleted: false,
      });
      let first: AsaasPayment | undefined;
      for (let i = 1; i <= b.installmentCount; i++) {
        const cents = i === b.installmentCount ? totalCents - each * (i - 1) : each;
        const p = payment({
          id: `pay_e2e${Date.now()}${++seq}`,
          externalReference: b.externalReference,
          billingType: "CREDIT_CARD",
          value: cents / 100,
          installment: planId,
          installmentNumber: i,
        });
        remote.set(p.id, p);
        first ??= p;
      }
      return { body: first };
    }
    const inst = /^\/installments\/([^/?]+)(\/payments|\/refund)?/.exec(path);
    if (inst) {
      const plan = plans.get(inst[1]!);
      if (!plan) return { status: 404, body: { errors: [{ code: "not_found" }] } };
      const parts = [...remote.values()].filter((p) => p.installment === plan.id);
      if (inst[2] === "/payments") return { body: { data: parts } };
      if (inst[2] === "/refund" && method === "POST") {
        for (const p of parts) p.status = "REFUNDED";
        return { body: plan };
      }
      if (method === "DELETE") {
        plan.deleted = true;
        for (const p of parts) p.deleted = true;
        return { body: { deleted: true, id: plan.id } };
      }
      return { body: plan };
    }
    if (method === "POST" && path === "/payments") {
      const b = body as { externalReference: string; billingType: string; value: number };
      const id = `pay_e2e${Date.now()}${++seq}`;
      const p = payment({
        id,
        externalReference: b.externalReference,
        billingType: b.billingType,
        value: b.value,
      });
      remote.set(id, p);
      return { body: p };
    }
    if (path.startsWith("/payments?externalReference=")) {
      const ref = decodeURIComponent(path.split("=")[1]!.split("&")[0]!);
      return {
        body: {
          data: [...remote.values()].filter((p) => p.externalReference === ref && !p.deleted),
        },
      };
    }
    const qr = /^\/payments\/([^/]+)\/pixQrCode$/.exec(path);
    if (qr) return { body: { encodedImage: QR_PNG, payload: `000201-${qr[1]}` } };
    const one = /^\/payments\/([^/?]+)$/.exec(path);
    const found = one ? remote.get(one[1]!) : undefined;
    if (found && method === "DELETE") {
      found.deleted = true;
      return { body: { deleted: true, id: found.id } };
    }
    if (found) return { body: found };
    return { status: 404, body: { errors: [{ code: "not_found" }] } };
  });
  let clock = new Date();
  const asaas = createAsaasProvider({
    apiKey: KEY,
    environment: "sandbox",
    webhookToken: TOKEN,
    fetch: m.fetch,
  });
  const { app, db, env } = testApp({ provider: asaas, now: () => clock });
  const giftIds: number[] = [];
  const events: string[] = [];

  afterAll(async () => {
    if (giftIds.length) {
      const orders = await db.select().from(giftOrders).where(inArray(giftOrders.giftId, giftIds));
      const ids = orders.map((o) => o.id);
      if (ids.length) {
        await db.delete(payments).where(inArray(payments.orderId, ids));
        await db.delete(giftOrders).where(inArray(giftOrders.id, ids));
      }
      if (events.length)
        await db.delete(webhookEvents).where(inArray(webhookEvents.eventId, events));
      await db.delete(gifts).where(inArray(gifts.id, giftIds));
    }
    await db.$client.end();
  });

  const write = (ip: string) => ({
    "content-type": "application/json",
    "x-web-key": TEST_WEB_KEY,
    "x-client-ip": ip,
  });

  async function newOrder(ip: string, extra: Record<string, unknown> = { buyerCpf: CPF }) {
    const slug = `teste-asaas-${Date.now().toString(36)}-${++seq}`;
    const [res] = await db.insert(gifts).values({
      slug,
      title: "Presente Asaas",
      priceCents: 10000,
      quotaTotal: 1,
      category: "casa",
      tileDesign: "flor",
      sort: 9999,
    });
    giftIds.push(res.insertId);
    const created = await app.request("/api/orders", {
      method: "POST",
      headers: write(ip),
      body: JSON.stringify({
        giftSlug: slug,
        buyerName: "Ana",
        buyerEmail: "ana@exemplo.com",
        ...extra,
      }),
    });
    return { created, giftId: res.insertId };
  }

  const getOrder = async (publicId: string) =>
    OrderView.parse(await (await app.request(`/api/orders/${publicId}`)).json());

  const deps = () => ({
    env,
    db,
    provider: asaas,
    mailer: { send: () => Promise.resolve() },
    now: () => clock,
  });

  /** Aviso no formato do Asaas, com o corpo do payment escolhido pelo teste. */
  const notify = (event: string, paymentBody: Record<string, unknown>) => {
    const eventId = `evt_parc_${Date.now()}_${++seq}`;
    events.push(eventId);
    return app.request("/api/webhooks/payments", {
      method: "POST",
      headers: { "content-type": "application/json", "asaas-access-token": TOKEN },
      body: JSON.stringify({ id: eventId, event, payment: paymentBody }),
    });
  };

  const checkout = (publicId: string, ip: string, body: Record<string, unknown>) =>
    app.request(`/api/orders/${publicId}/card-checkout`, {
      method: "POST",
      headers: write(ip),
      body: JSON.stringify(body),
    });

  const partsOf = (publicId: string) =>
    [...remote.values()]
      .filter((p) => p.externalReference === publicId && p.installment)
      .sort((a, b) => (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0));

  const hook = (eventId: string, paymentId: string, token = TOKEN) => {
    events.push(eventId);
    return app.request("/api/webhooks/payments", {
      method: "POST",
      headers: { "content-type": "application/json", "asaas-access-token": token },
      body: JSON.stringify({ id: eventId, event: "PAYMENT_RECEIVED", payment: { id: paymentId } }),
    });
  };

  it("a lista avisa que o CPF é obrigatório e o pedido sem CPF é recusado", async () => {
    const list = GiftsResponse.parse(await (await app.request("/api/gifts")).json());
    expect(list.requiresCpf).toBe(true);
    const { created } = await newOrder("10.78.0.1", {});
    expect(created.status).toBe(422);
    const bad = await newOrder("10.78.0.2", { buyerCpf: "123.456.789-00" });
    expect(bad.created.status).toBe(422);
    expect(await bad.created.text()).toContain("CPF inválido");
  });

  it("Pix → webhook com token → pago; token errado → 401; evento repetido não processa de novo", async () => {
    const { created } = await newOrder("10.78.0.3");
    expect(created.status).toBe(201);
    const order = OrderView.parse(await created.json());
    expect(order).toMatchObject({ provider: "asaas", card: { checkout: "hosted" } });
    expect(order.pix?.qrImageBase64).toBe(QR_PNG);

    const [row] = await db.select().from(giftOrders).where(eq(giftOrders.publicId, order.publicId));
    expect(JSON.stringify(row)).not.toContain(CPF); // o CPF não fica no banco
    const payId = row!.providerOrderId!;

    const eventId = `evt_teste_${Date.now()}`;
    expect((await hook(eventId, payId, "token-errado")).status).toBe(401);
    expect((await getOrder(order.publicId)).status).toBe("pending");
    remote.get(payId)!.status = "RECEIVED";

    const gets = () => m.calls.filter((c) => c.method === "GET" && c.url.endsWith(payId)).length;
    expect((await hook(eventId, payId)).status).toBe(200);
    expect((await getOrder(order.publicId)).status).toBe("paid");
    const before = gets();
    const again = await hook(eventId, payId);
    expect(await again.json()).toMatchObject({ duplicate: true });
    expect(gets()).toBe(before); // o repetido nem consulta o Asaas
    const pays = await db.select().from(payments).where(eq(payments.orderId, row!.id));
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ gateway: "asaas", gatewayId: payId, method: "pix" });
  });

  it("cartão na fatura: link, taxa, pago sem webhook (consulta ao abrir) e Pix apagado", async () => {
    const { created } = await newOrder("10.78.0.4");
    const order = OrderView.parse(await created.json());
    const res = await app.request(`/api/orders/${order.publicId}/card-checkout`, {
      method: "POST",
      headers: write("10.78.0.4"),
      body: JSON.stringify({ coverFee: true }),
    });
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    expect(url).toMatch(/^https:\/\/sandbox\.asaas\.com\/i\//);
    const card = [...remote.values()].find(
      (p) => p.externalReference === order.publicId && p.billingType === "CREDIT_CARD",
    )!;
    expect(card.value).toBe(104.98);

    card.status = "CONFIRMED"; // pagou na fatura; o webhook ainda não chegou
    clock = new Date(clock.getTime() + 20_000);
    const paid = await getOrder(order.publicId);
    expect(paid).toMatchObject({ status: "paid", method: "card", feeCents: 498 });
    const pix = [...remote.values()].find(
      (p) => p.externalReference === order.publicId && p.billingType === "PIX",
    )!;
    expect(pix.deleted).toBe(true);
  });

  it("expiração confere o Asaas e apaga as cobranças abertas", async () => {
    const { created, giftId } = await newOrder("10.78.0.5");
    const order = OrderView.parse(await created.json());
    clock = new Date(clock.getTime() + 31 * 60_000);
    await expirePendingOrders({
      env,
      db,
      provider: asaas,
      mailer: { send: () => Promise.resolve() },
      now: () => clock,
    });
    expect((await getOrder(order.publicId)).status).toBe("expired");
    const pix = [...remote.values()].find((p) => p.externalReference === order.publicId)!;
    expect(pix.deleted).toBe(true);
    const [g] = await db.select().from(gifts).where(eq(gifts.id, giftId));
    expect(g!.quotaSold).toBe(0);
  });
  it("cartão em 3x: aviso de uma parcela do meio paga o pedido inteiro uma vez; estorno pelo parcelamento", async () => {
    const { created } = await newOrder("10.78.0.6");
    const order = OrderView.parse(await created.json());
    const res = await checkout(order.publicId, "10.78.0.6", { coverFee: true, installments: 3 });
    expect(res.status).toBe(200);
    const post = m.calls.filter((c) => c.method === "POST" && c.url.endsWith("/payments")).at(-1)!;
    // 10000 + taxa 498 = 10498; juros de 3x (5%) = 525; total 11023 calculado na API.
    expect(post.body).toMatchObject({
      billingType: "CREDIT_CARD",
      installmentCount: 3,
      totalValue: 110.23,
    });
    expect(post.body).not.toHaveProperty("value");
    const parts = partsOf(order.publicId);
    expect(parts.map((p) => p.value)).toEqual([36.74, 36.74, 36.75]);
    const planId = parts[0]!.installment!;
    expect(await getOrder(order.publicId)).toMatchObject({
      status: "pending",
      installments: 3,
      feeCents: 498,
      interestCents: 525,
      totalCents: 11023,
    });

    for (const p of parts) p.status = "CONFIRMED";
    const first = await notify("PAYMENT_CONFIRMED", {
      id: parts[1]!.id,
      installment: planId,
      installmentNumber: null,
      externalReference: order.publicId,
    });
    expect(await first.json()).toMatchObject({ changedTo: "paid" });
    // Outras parcelas confirmadas/recebidas depois não mudam nada.
    parts[0]!.status = "RECEIVED";
    const later = await notify("PAYMENT_RECEIVED", { id: parts[0]!.id, installment: planId });
    expect(await later.json()).toMatchObject({ changedTo: null });

    expect(await getOrder(order.publicId)).toMatchObject({
      status: "paid",
      method: "card",
      installments: 3,
      totalCents: 11023,
    });
    const [row] = await db.select().from(giftOrders).where(eq(giftOrders.publicId, order.publicId));
    expect(row!.providerOrderId).toBe(planId);
    const pays = await db.select().from(payments).where(eq(payments.orderId, row!.id));
    expect(pays).toHaveLength(1);
    expect(pays[0]).toMatchObject({ gatewayId: planId, method: "card", grossCents: 11023 });
    const pix = [...remote.values()].find(
      (p) => p.externalReference === order.publicId && p.billingType === "PIX",
    )!;
    expect(pix.deleted).toBe(true);

    const refunded = await refundOrder(deps(), order.publicId);
    expect(refunded.ok).toBe(true);
    expect(
      m.calls.some((c) => c.method === "POST" && c.url.endsWith(`/installments/${planId}/refund`)),
    ).toBe(true);
    expect((await getOrder(order.publicId)).status).toBe("refunded");
  });

  it("trocar as parcelas apaga o parcelamento anterior; pagar no Pix zera taxa e juros", async () => {
    const { created } = await newOrder("10.78.0.7");
    const order = OrderView.parse(await created.json());
    expect((await checkout(order.publicId, "10.78.0.7", { installments: 3 })).status).toBe(200);
    const planA = partsOf(order.publicId)[0]!.installment!;
    expect((await checkout(order.publicId, "10.78.0.7", { installments: 2 })).status).toBe(200);
    expect(plans.get(planA)!.deleted).toBe(true);
    const planB = partsOf(order.publicId).find((p) => !p.deleted)!.installment!;
    expect(planB).not.toBe(planA);
    const posts = m.calls.filter((c) => c.method === "POST").length;
    expect((await checkout(order.publicId, "10.78.0.7", { installments: 2 })).status).toBe(200);
    expect(m.calls.filter((c) => c.method === "POST").length).toBe(posts); // reaproveitou
    expect(await getOrder(order.publicId)).toMatchObject({ installments: 2, interestCents: 350 });

    // Parcela abaixo de R$ 5,00: recusado antes de falar com o Asaas.
    const tooMany = await checkout(order.publicId, "10.78.0.7", { installments: 13 });
    expect(tooMany.status).toBe(422);

    const pix = [...remote.values()].find(
      (p) => p.externalReference === order.publicId && p.billingType === "PIX",
    )!;
    pix.status = "RECEIVED";
    const paid = await notify("PAYMENT_RECEIVED", { id: pix.id });
    expect(await paid.json()).toMatchObject({ changedTo: "paid" });
    expect(await getOrder(order.publicId)).toMatchObject({
      status: "paid",
      method: "pix",
      installments: 1,
      interestCents: 0,
      feeCents: 0,
      totalCents: 10000,
    });
    expect(plans.get(planB)!.deleted).toBe(true); // ninguém paga o cartão depois
  });

  it("expiração apaga o parcelamento aberto", async () => {
    const { created } = await newOrder("10.78.0.8");
    const order = OrderView.parse(await created.json());
    expect((await checkout(order.publicId, "10.78.0.8", { installments: 4 })).status).toBe(200);
    const planId = partsOf(order.publicId)[0]!.installment!;
    clock = new Date(clock.getTime() + 31 * 60_000);
    await expirePendingOrders(deps());
    expect((await getOrder(order.publicId)).status).toBe("expired");
    expect(plans.get(planId)!.deleted).toBe(true);
    expect(
      m.calls.some((c) => c.method === "DELETE" && c.url.endsWith(`/installments/${planId}`)),
    ).toBe(true);
  });
});
