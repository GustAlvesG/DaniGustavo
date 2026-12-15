import type { AdminOrder, OrderStatus, PaymentMethod } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import { casaPedido, codigoCurto, indicadores, semanas } from "./pedidos.ts";

type P = Pick<AdminOrder, "status" | "method" | "totalCents" | "paidAt">;
const p = (
  status: OrderStatus,
  method: PaymentMethod,
  totalCents: number,
  paidAt: string | null = null,
): P => ({
  status,
  method,
  totalCents,
  paidAt,
});

describe("codigoCurto", () => {
  it("usa os 4 últimos caracteres do publicId", () => {
    expect(codigoCurto("01JFZ8Y3QK7K2M")).toBe("PD-7K2M");
    expect(codigoCurto("01jfz8y3qk7k2m")).toBe("PD-7K2M");
  });
});

describe("casaPedido", () => {
  const pedido = {
    publicId: "01JFZ8Y3QK7K2M",
    buyerName: "Marina Toledo",
    buyerEmail: "marina@exemplo.com",
    gift: { id: 1, title: "Jantar em Lisboa" },
    message: "Que a primeira noite seja inesquecível!",
  };
  it("acha por nome, presente, recado e código curto", () => {
    expect(casaPedido(pedido, "marina")).toBe(true);
    expect(casaPedido(pedido, "lisboa")).toBe(true);
    expect(casaPedido(pedido, "inesquecivel")).toBe(true);
    expect(casaPedido(pedido, "pd-7k2m")).toBe(true);
    expect(casaPedido(pedido, "01JFZ8")).toBe(true);
    expect(casaPedido(pedido, "panelas")).toBe(false);
  });
});

describe("indicadores", () => {
  it("bruto, taxa do cartão, líquido, aguardando, reembolsados e ticket médio", () => {
    const i = indicadores(
      [
        p("paid", "pix", 45_000),
        p("paid", "card", 89_000),
        p("pending", "pix", 32_000),
        p("refunded", "card", 45_000),
        p("expired", "pix", 15_000),
      ],
      4.98,
    );
    expect(i.recebidoCents).toBe(134_000);
    // 4,98% de R$ 890,00 = R$ 44,322 → arredonda para cima (cardFeeCents).
    expect(i.taxasCents).toBe(4_433);
    expect(i.liquidoCents).toBe(134_000 - 4_433);
    expect(i.pagos).toBe(2);
    expect(i.aguardando).toBe(1);
    expect(i.aguardandoCents).toBe(32_000);
    expect(i.reembolsados).toBe(1);
    expect(i.reembolsadosCents).toBe(45_000);
    expect(i.ticketMedioCents).toBe(67_000);
  });

  it("sem pagos o ticket médio é zero", () => {
    expect(indicadores([], 4.98).ticketMedioCents).toBe(0);
  });
});

describe("semanas", () => {
  // 15/12/2026, 12h em Brasília.
  const hoje = new Date("2026-12-15T15:00:00.000Z");

  it("8 semanas terminando hoje, só pagos, pelo dia do pagamento em Brasília", () => {
    const s = semanas(
      [
        p("paid", "pix", 10_000, "2026-12-15T11:00:00.000Z"),
        // 14/12 às 23h em Brasília (já 15/12 em UTC): mesma última semana.
        p("paid", "pix", 5_000, "2026-12-15T02:00:00.000Z"),
        // 08/12: penúltima semana (02/12 a 08/12).
        p("paid", "card", 20_000, "2026-12-08T15:00:00.000Z"),
        // Antes da janela: fica de fora.
        p("paid", "pix", 99_000, "2026-10-01T15:00:00.000Z"),
        p("pending", "pix", 7_000, null),
      ],
      hoje,
    );
    expect(s).toHaveLength(8);
    expect(s[7]).toEqual({ inicio: "2026-12-09", fim: "2026-12-15", totalCents: 15_000 });
    expect(s[6]).toEqual({ inicio: "2026-12-02", fim: "2026-12-08", totalCents: 20_000 });
    expect(s[0]!.inicio).toBe("2026-10-21");
    expect(s.reduce((t, w) => t + w.totalCents, 0)).toBe(35_000);
  });
});
