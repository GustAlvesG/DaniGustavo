import type { AdminGift, AdminOrder } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import {
  aplicarOrdem,
  arrecadadoPorPresente,
  filtrarPresentes,
  formDoPresente,
  idsNaOrdem,
  indicadoresPresentes,
  legendaCotas,
  moverIds,
  ordenarPresentes,
  trocarIds,
  validarForm,
} from "./presentes.ts";

function gift(id: number, p: Partial<AdminGift> = {}): AdminGift {
  return {
    id,
    slug: `p-${id}`,
    title: `Presente ${id}`,
    description: null,
    category: "casa",
    priceCents: 10_000,
    quotaTotal: 1,
    quotaPaid: 0,
    quotaReserved: 0,
    openAmount: false,
    active: true,
    image: null,
    sort: id * 10,
    hasOrders: false,
    ...p,
  };
}

const lista = [
  gift(1, {
    title: "Jantar em Lisboa",
    category: "lua",
    priceCents: 45_000,
    quotaTotal: 4,
    quotaPaid: 2,
    quotaReserved: 1,
  }),
  gift(2, { title: "Cafeteira", priceCents: 38_000, active: false }),
  gift(3, { title: "Jogo de panelas", priceCents: 89_000, quotaPaid: 1 }),
  gift(4, {
    title: "Contribuição livre",
    category: "livre",
    openAmount: true,
    quotaTotal: 999,
    quotaPaid: 4,
  }),
];

function pedido(giftId: number, status: AdminOrder["status"], amountCents: number): AdminOrder {
  return { gift: { id: giftId, title: "x" }, status, amountCents } as AdminOrder;
}

describe("filtrarPresentes", () => {
  const base = { busca: "", categoria: "todas", filtros: {} };
  it("busca sem acento e maiúscula", () => {
    expect(filtrarPresentes(lista, { ...base, busca: "contribuicao" }).map((g) => g.id)).toEqual([
      4,
    ]);
  });
  it("categoria e visibilidade", () => {
    expect(filtrarPresentes(lista, { ...base, categoria: "casa" }).map((g) => g.id)).toEqual([
      2, 3,
    ]);
    expect(
      filtrarPresentes(lista, { ...base, filtros: { vis: ["oculto"] } }).map((g) => g.id),
    ).toEqual([2]);
  });
  it("disponibilidade e faixa de preço", () => {
    expect(
      filtrarPresentes(lista, { ...base, filtros: { disp: ["esgotado"] } }).map((g) => g.id),
    ).toEqual([3]);
    expect(
      filtrarPresentes(lista, { ...base, filtros: { disp: ["reservas"] } }).map((g) => g.id),
    ).toEqual([1]);
    expect(
      filtrarPresentes(lista, { ...base, filtros: { faixa: ["acima500"] } }).map((g) => g.id),
    ).toEqual([3]);
    expect(
      filtrarPresentes(lista, { ...base, filtros: { faixa: ["200a500"] } }).map((g) => g.id),
    ).toEqual([1, 2]);
  });
  it("ignora a categoria nas contagens dos chips", () => {
    expect(filtrarPresentes(lista, { ...base, categoria: "lua" }, true)).toHaveLength(4);
  });
});

describe("ordenação e indicadores", () => {
  const arrec = arrecadadoPorPresente([
    pedido(1, "paid", 90_000),
    pedido(1, "pending", 45_000),
    pedido(3, "paid", 89_000),
  ]);
  it("soma só pedidos pagos", () => {
    expect(arrec.get(1)).toBe(90_000);
    expect(arrec.get(2)).toBeUndefined();
  });
  it("ordena por mais arrecadado e por nome", () => {
    expect(
      ordenarPresentes(lista, { chave: "arrecadado", dir: "desc" }, arrec).map((g) => g.id),
    ).toEqual([1, 3, 2, 4]);
    expect(ordenarPresentes(lista, { chave: "nome", dir: "asc" }, arrec).map((g) => g.id)).toEqual([
      2, 4, 1, 3,
    ]);
  });
  it("indicadores ignoram valor livre nas cotas", () => {
    const i = indicadoresPresentes(lista, arrec);
    expect(i).toMatchObject({
      total: 4,
      noSite: 3,
      arrecadadoCents: 179_000,
      cotasPagas: 3,
      cotasTotal: 6,
      esgotados: 1,
    });
  });
});

describe("ordem manual", () => {
  it("troca, move e reaplica o sort do servidor", () => {
    const ids = idsNaOrdem(lista);
    expect(ids).toEqual([1, 2, 3, 4]);
    expect(trocarIds(ids, 1, 2)).toEqual([2, 1, 3, 4]);
    expect(moverIds(ids, 4, 1)).toEqual([4, 1, 2, 3]);
    expect(moverIds(ids, 1, 1)).toEqual(ids);
    expect(aplicarOrdem(lista, [4, 1, 2, 3]).map((g) => g.sort)).toEqual([20, 30, 40, 10]);
  });
});

describe("formulário", () => {
  const cats = [{ slug: "casa", label: "Casa" }];
  it("novo presente começa válido nos padrões", () => {
    const f = formDoPresente(null, cats);
    expect(f).toMatchObject({ category: "casa", quotaTotal: "1", active: true });
  });
  it("valida nome, preço e cotas mínimas", () => {
    const f = { ...formDoPresente(null, cats), title: "", price: "0,50", quotaTotal: "2" };
    const r = validarForm(f, 3);
    expect(r.payload).toBeNull();
    expect(Object.keys(r.erros).sort()).toEqual(["price", "quotaTotal", "title"]);
  });
  it("monta o payload em centavos", () => {
    const f = { ...formDoPresente(null, cats), title: " Cafeteira ", price: "1.380,50" };
    expect(validarForm(f, 0).payload).toMatchObject({
      title: "Cafeteira",
      priceCents: 138_050,
      quotaTotal: 1,
    });
  });
});

describe("legendaCotas", () => {
  it("descreve cotas e contribuições", () => {
    expect(legendaCotas(lista[0]!)).toBe("2 pagas · 1 reservada · 1 livre");
    expect(legendaCotas(lista[2]!)).toBe("1 paga · nenhuma livre");
    expect(legendaCotas(lista[3]!)).toBe("4 contribuições recebidas");
  });
});
