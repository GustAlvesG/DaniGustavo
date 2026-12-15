import { describe, expect, it } from "vitest";
import {
  alternar,
  aplicar,
  contarAtivos,
  contarPorOpcao,
  marcado,
  mostrando,
  pilulas,
  remover,
  type GrupoFiltro,
  type Predicados,
} from "./filtros.ts";

type Item = { nome: string; lado: "dani" | "gustavo" | null; criancas: number };

const itens: Item[] = [
  { nome: "A", lado: "dani", criancas: 0 },
  { nome: "B", lado: "gustavo", criancas: 2 },
  { nome: "C", lado: null, criancas: 1 },
  { nome: "D", lado: "dani", criancas: 1 },
];

const grupos: GrupoFiltro[] = [
  {
    id: "lado",
    titulo: "Lado",
    pilulaComTitulo: true,
    opcoes: [
      { valor: "dani", rotulo: "Dani" },
      { valor: "gustavo", rotulo: "Gustavo" },
      { valor: "sem", rotulo: "Sem lado" },
    ],
  },
  { id: "extras", titulo: "Extras", opcoes: [{ valor: "criancas", rotulo: "Com crianças" }] },
  {
    id: "envio",
    titulo: "Envio",
    escolha: "um",
    opcoes: [
      { valor: "enviado", rotulo: "Enviado" },
      { valor: "nao", rotulo: "Não enviado" },
    ],
  },
];

const predicados: Predicados<Item> = {
  lado: (i, v) => (v === "sem" ? i.lado === null : i.lado === v),
  extras: (i) => i.criancas > 0,
};

describe("filtros", () => {
  it("alternar liga e desliga; grupo vazio some", () => {
    let f = alternar({}, "lado", "dani");
    expect(f).toEqual({ lado: ["dani"] });
    f = alternar(f, "lado", "sem");
    expect(f).toEqual({ lado: ["dani", "sem"] });
    f = alternar(f, "lado", "dani");
    f = alternar(f, "lado", "sem");
    expect(f).toEqual({});
  });

  it("escolha única troca a opção anterior", () => {
    let f = alternar({}, grupos[2]!, "enviado");
    f = alternar(f, grupos[2]!, "nao");
    expect(f).toEqual({ envio: ["nao"] });
  });

  it("ou dentro do grupo, e entre grupos", () => {
    const f = { lado: ["dani", "sem"], extras: ["criancas"] };
    expect(aplicar(itens, f, predicados).map((i) => i.nome)).toEqual(["C", "D"]);
    expect(aplicar(itens, {}, predicados)).toHaveLength(4);
  });

  it("grupo sem predicado é ignorado", () => {
    expect(aplicar(itens, { envio: ["nao"] }, predicados)).toHaveLength(4);
  });

  it("conta ativos e por opção", () => {
    expect(contarAtivos({ lado: ["dani", "sem"], extras: ["criancas"] })).toBe(3);
    expect(contarPorOpcao(itens, grupos[0]!, predicados)).toEqual({ dani: 2, gustavo: 1, sem: 1 });
  });

  it("pílulas na ordem dos grupos, com título quando pedido", () => {
    const f = { extras: ["criancas"], lado: ["gustavo"] };
    expect(pilulas(grupos, f).map((p) => p.rotulo)).toEqual(["Lado: Gustavo", "Com crianças"]);
  });

  it("remover e marcado", () => {
    const f = remover({ lado: ["dani"] }, "lado", "dani");
    expect(marcado(f, "lado", "dani")).toBe(false);
    expect(f).toEqual({});
  });

  it("mostrando", () => {
    expect(mostrando(7, 18)).toBe("Mostrando 7 de 18");
    expect(mostrando(3, 62, "pessoas")).toBe("Mostrando 3 de 62 pessoas");
  });
});
