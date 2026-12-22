import { describe, expect, it } from "vitest";
import {
  CardCheckoutRequest,
  cardFeeCents,
  cardInstallmentPlan,
  DEFAULT_INSTALLMENT_FEES,
  InstallmentFeeTable,
  installmentOption,
  MAX_INSTALLMENTS,
  MIN_INSTALLMENT_CENTS,
  orderTotalCents,
  parseInstallmentFees,
} from "../src/gifts.ts";

const flat = (percent: number) =>
  Object.fromEntries(Object.keys(DEFAULT_INSTALLMENT_FEES).map((k) => [k, percent]));

describe("cardInstallmentPlan", () => {
  it("à vista não tem acréscimo e aparece mesmo para valores pequenos", () => {
    expect(installmentOption(300, 1, DEFAULT_INSTALLMENT_FEES)).toEqual({
      count: 1,
      percent: 0,
      surchargeCents: 0,
      totalCents: 300,
      installmentCents: 300,
      lastInstallmentCents: 300,
    });
    expect(cardInstallmentPlan(300, DEFAULT_INSTALLMENT_FEES).map((o) => o.count)).toEqual([1]);
  });

  it("aplica o percentual da tabela sobre o valor à vista", () => {
    expect(installmentOption(10000, 3, { ...DEFAULT_INSTALLMENT_FEES, "3": 5 })).toEqual({
      count: 3,
      percent: 5,
      surchargeCents: 500,
      totalCents: 10500,
      installmentCents: 3500,
      lastInstallmentCents: 3500,
    });
  });

  it("juros arredondados para cima; parcela para baixo e a diferença na última", () => {
    // 10001 × 5% = 500,05 → 501; total 10502 = 3500 + 3500 + 3502.
    const o = installmentOption(10001, 3, { "3": 5 })!;
    expect(o).toMatchObject({ surchargeCents: 501, totalCents: 10502 });
    expect(o.installmentCents).toBe(3500);
    expect(o.lastInstallmentCents).toBe(3502);
  });

  it("taxa do cartão coberta entra na base e os juros vêm por cima", () => {
    const base = 10000 + cardFeeCents(10000, 4.98); // 10498
    const o = installmentOption(base, 3, { "3": 5 })!;
    // 10498 × 5% = 524,9 → 525; total 11023 = 3674 + 3674 + 3675.
    expect(o).toMatchObject({
      surchargeCents: 525,
      totalCents: 11023,
      installmentCents: 3674,
      lastInstallmentCents: 3675,
    });
  });

  it("esconde as opções com parcela abaixo de R$ 5,00", () => {
    // R$ 20,00: 4x = 2130 / 4 = 532; 5x = 2160 / 5 = 432 (abaixo do mínimo).
    const plan = cardInstallmentPlan(2000, DEFAULT_INSTALLMENT_FEES);
    expect(plan.map((o) => o.count)).toEqual([1, 2, 3, 4]);
    expect(installmentOption(2000, 5, DEFAULT_INSTALLMENT_FEES)).toBeNull();
    expect(plan.every((o) => o.installmentCents >= MIN_INSTALLMENT_CENTS)).toBe(true);
    // Exatamente R$ 5,00 por parcela ainda vale.
    expect(installmentOption(1000, 2, flat(0))?.installmentCents).toBe(500);
  });

  it("vai até 12x e recusa número de parcelas fora de 1 a 12", () => {
    expect(cardInstallmentPlan(100000, DEFAULT_INSTALLMENT_FEES)).toHaveLength(MAX_INSTALLMENTS);
    expect(installmentOption(100000, 0, DEFAULT_INSTALLMENT_FEES)).toBeNull();
    expect(installmentOption(100000, 13, DEFAULT_INSTALLMENT_FEES)).toBeNull();
    expect(installmentOption(100000, 2.5, DEFAULT_INSTALLMENT_FEES)).toBeNull();
  });

  it("tabela sem a chave usa a padrão; percentual zero não cobra juros", () => {
    expect(installmentOption(10000, 2, {})!.percent).toBe(DEFAULT_INSTALLMENT_FEES["2"]);
    expect(installmentOption(10000, 2, null)!.percent).toBe(DEFAULT_INSTALLMENT_FEES["2"]);
    expect(installmentOption(10000, 6, flat(0))).toMatchObject({
      surchargeCents: 0,
      totalCents: 10000,
      installmentCents: 1666,
      lastInstallmentCents: 1670,
    });
  });

  it("a soma das parcelas é sempre o total exato", () => {
    for (const base of [1000, 1234, 9999, 10498, 33333, 123457, 1000000]) {
      for (const o of cardInstallmentPlan(base, DEFAULT_INSTALLMENT_FEES)) {
        expect(o.installmentCents * (o.count - 1) + o.lastInstallmentCents).toBe(o.totalCents);
        expect(o.lastInstallmentCents - o.installmentCents).toBeGreaterThanOrEqual(0);
        expect(o.lastInstallmentCents - o.installmentCents).toBeLessThan(o.count);
        expect(o.totalCents).toBe(base + o.surchargeCents);
      }
    }
  });

  it("os juros padrão crescem com o número de parcelas", () => {
    const values = Object.values(DEFAULT_INSTALLMENT_FEES);
    expect(values).toHaveLength(11);
    expect(values.every((v, i) => i === 0 || v > values[i - 1]!)).toBe(true);
  });
});

describe("tabela de juros", () => {
  it("o schema exige as 11 faixas e explica o erro em pt-BR", () => {
    expect(InstallmentFeeTable.safeParse(DEFAULT_INSTALLMENT_FEES).success).toBe(true);
    expect(InstallmentFeeTable.safeParse({ "2": 3 }).success).toBe(false);
    const negative = InstallmentFeeTable.safeParse({ ...DEFAULT_INSTALLMENT_FEES, "4": -1 });
    expect(negative.error?.issues[0]?.message).toBe(
      "Juros do parcelamento: não pode ser negativo.",
    );
    expect(InstallmentFeeTable.safeParse({ ...DEFAULT_INSTALLMENT_FEES, "4": "3" }).success).toBe(
      false,
    );
  });

  it("parseInstallmentFees completa o que falta com a tabela padrão", () => {
    expect(parseInstallmentFees(null)).toEqual(DEFAULT_INSTALLMENT_FEES);
    const parsed = parseInstallmentFees({ "2": 1.5, "3": "x", "4": -2, "12": 30 });
    expect(parsed).toMatchObject({
      "2": 1.5,
      "3": DEFAULT_INSTALLMENT_FEES["3"],
      "4": DEFAULT_INSTALLMENT_FEES["4"],
      "12": 30,
    });
  });
});

describe("contratos do cartão", () => {
  it("card-checkout: à vista por padrão e no máximo 12 parcelas", () => {
    expect(CardCheckoutRequest.parse({})).toEqual({ coverFee: false, installments: 1 });
    expect(CardCheckoutRequest.parse({ coverFee: true, installments: 12 }).installments).toBe(12);
    expect(CardCheckoutRequest.safeParse({ installments: 13 }).error?.issues[0]?.message).toBe(
      "Parcele em até 12 vezes.",
    );
    expect(CardCheckoutRequest.safeParse({ installments: 0 }).success).toBe(false);
  });

  it("total do pedido = presente + taxa + juros", () => {
    expect(orderTotalCents({ amountCents: 10000, feeCents: 498, interestCents: 525 })).toBe(11023);
  });
});
