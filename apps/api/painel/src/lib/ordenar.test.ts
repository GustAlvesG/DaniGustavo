import { describe, expect, it } from "vitest";
import { alternarOrdem, ariaSort, comparar, ordenar } from "./ordenar.ts";

describe("comparar", () => {
  it("texto na ordem do português, números dentro do texto", () => {
    expect(comparar("Álvaro", "Bruno")).toBeLessThan(0);
    expect(comparar("Mesa 10", "Mesa 9")).toBeGreaterThan(0);
    expect(comparar("júlia", "Julia")).toBe(0);
  });
  it("datas e números", () => {
    expect(comparar(new Date("2026-01-02"), new Date("2026-01-01"))).toBe(1);
    expect(comparar(2, 10)).toBe(-1);
  });
  it("vazio vai para o fim", () => {
    expect(comparar(null, "a")).toBe(1);
    expect(comparar("", null)).toBe(0);
  });
});

describe("ordenar", () => {
  const itens = [
    { nome: "Carlos", data: "2026-12-10" },
    { nome: "Ana", data: null },
    { nome: "Érica", data: "2026-12-12" },
    { nome: "bruno", data: "2026-12-10" },
  ];

  it("crescente e decrescente", () => {
    expect(ordenar(itens, (i) => i.nome).map((i) => i.nome)).toEqual([
      "Ana",
      "bruno",
      "Carlos",
      "Érica",
    ]);
    expect(ordenar(itens, (i) => i.nome, "desc").map((i) => i.nome)).toEqual([
      "Érica",
      "Carlos",
      "bruno",
      "Ana",
    ]);
  });

  it("vazios no fim nas duas direções, com desempate", () => {
    const asc = ordenar(
      itens,
      (i) => i.data,
      "asc",
      (i) => i.nome,
    ).map((i) => i.nome);
    expect(asc).toEqual(["bruno", "Carlos", "Érica", "Ana"]);
    const desc = ordenar(
      itens,
      (i) => i.data,
      "desc",
      (i) => i.nome,
    ).map((i) => i.nome);
    expect(desc).toEqual(["Érica", "bruno", "Carlos", "Ana"]);
  });

  it("não muda a lista original", () => {
    const copia = [...itens];
    ordenar(itens, (i) => i.nome, "desc");
    expect(itens).toEqual(copia);
  });
});

describe("cabeçalho", () => {
  it("alternarOrdem inverte na mesma coluna e começa na direção padrão em outra", () => {
    expect(alternarOrdem({ chave: "nome", dir: "asc" }, "nome")).toEqual({
      chave: "nome",
      dir: "desc",
    });
    expect(alternarOrdem({ chave: "nome", dir: "asc" }, "data", "desc")).toEqual({
      chave: "data",
      dir: "desc",
    });
  });
  it("ariaSort", () => {
    expect(ariaSort({ chave: "nome", dir: "asc" }, "nome")).toBe("ascending");
    expect(ariaSort({ chave: "nome", dir: "desc" }, "nome")).toBe("descending");
    expect(ariaSort({ chave: "nome", dir: "desc" }, "data")).toBe("none");
    expect(ariaSort(null, "data")).toBe("none");
  });
});
