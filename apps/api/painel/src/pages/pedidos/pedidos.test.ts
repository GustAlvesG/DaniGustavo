import { describe, expect, it } from "vitest";
import type { AdminOrder, AdminOrderDetail } from "@casamento/shared";
import {
  FILTROS_PEDIDO_VAZIOS,
  contarFiltros,
  linhaTempo,
  ordenarPedidos,
  passaFiltros,
  pedidosCsv,
  pilulasDe,
  totalFiltrado,
} from "./pedidos.ts";

const base: AdminOrder = {
  publicId: "01HZZZZZZZZZZZZZZZZZZZ7K2M",
  status: "paid",
  statusDetail: null,
  method: "pix",
  provider: "asaas",
  providerOrderId: null,
  gift: { id: 1, title: "Jantar em Lisboa" },
  quantity: 2,
  amountCents: 90000,
  feeCents: 0,
  interestCents: 0,
  installments: 1,
  totalCents: 90000,
  buyerName: "Marina Toledo",
  buyerEmail: "marina@exemplo.com",
  message: null,
  showOnWall: true,
  createdAt: "2026-12-10T15:00:00.000Z",
  expiresAt: "2026-12-10T15:30:00.000Z",
  paidAt: "2026-12-10T15:05:00.000Z",
};
const hoje = new Date("2026-12-15T15:00:00.000Z");
const com = (p: Partial<AdminOrder>): AdminOrder => ({ ...base, ...p });

describe("filtros", () => {
  it("forma, valor e recado", () => {
    const f = { ...FILTROS_PEDIDO_VAZIOS, card: true };
    expect(passaFiltros(base, f, hoje)).toBe(false);
    expect(passaFiltros(com({ method: "card" }), f, hoje)).toBe(true);
    expect(passaFiltros(base, { ...FILTROS_PEDIDO_VAZIOS, min: "1000" }, hoje)).toBe(false);
    expect(passaFiltros(base, { ...FILTROS_PEDIDO_VAZIOS, max: "900,00" }, hoje)).toBe(true);
    expect(passaFiltros(base, { ...FILTROS_PEDIDO_VAZIOS, recado: true }, hoje)).toBe(false);
  });
  it("período", () => {
    expect(passaFiltros(base, { ...FILTROS_PEDIDO_VAZIOS, periodo: "7" }, hoje)).toBe(true);
    const velho = com({ createdAt: "2026-11-01T15:00:00.000Z" });
    expect(passaFiltros(velho, { ...FILTROS_PEDIDO_VAZIOS, periodo: "30" }, hoje)).toBe(false);
    const datas = { ...FILTROS_PEDIDO_VAZIOS, periodo: "datas" as const, de: "2026-12-11" };
    expect(passaFiltros(base, datas, hoje)).toBe(false);
  });
  it("conta e descreve", () => {
    const f = { ...FILTROS_PEDIDO_VAZIOS, pix: true, card: true, min: "10", recado: true };
    expect(contarFiltros(f)).toBe(3);
    expect(pilulasDe(f).map((p) => p.rotulo.replace(/\u00a0/g, " "))).toEqual([
      "Forma: Pix ou cartão",
      "Valor: a partir de R$ 10,00",
      "Com recado",
    ]);
  });
});

describe("ordem e totais", () => {
  const lista = [
    com({ publicId: "a", totalCents: 100, buyerName: "Zélia" }),
    com({ publicId: "b", totalCents: 300, buyerName: "Ana", status: "pending" }),
  ];
  it("ordena por total e nome", () => {
    expect(ordenarPedidos(lista, { chave: "total", dir: "desc" })[0]!.publicId).toBe("b");
    expect(ordenarPedidos(lista, { chave: "nome", dir: "asc" })[0]!.buyerName).toBe("Ana");
  });
  it("soma o filtrado e só o pago", () => {
    expect(totalFiltrado(lista)).toEqual({ quantidade: 2, totalCents: 400, pagoCents: 100 });
  });
});

describe("linha do tempo e planilha", () => {
  const det: AdminOrderDetail = {
    ...base,
    status: "refunded",
    payments: [],
    canRefund: false,
    refundedAt: "2026-12-12T12:00:00.000Z",
    refundNote: "Pagou em dobro",
    recado: null,
  };
  it("inclui o reembolso com o motivo", () => {
    const passos = linhaTempo(det, hoje);
    expect(passos.at(-1)).toMatchObject({
      titulo: "Reembolsado",
      detalhe: "Motivo: Pagou em dobro",
    });
    expect(passos.map((p) => p.titulo)).toContain("Pago no Pix");
  });
  it("gera CSV com aspas escapadas", () => {
    const csv = pedidosCsv([com({ message: 'Com "carinho"' })]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Com ""carinho"""');
    expect(csv).toContain('"900,00"');
  });
});
