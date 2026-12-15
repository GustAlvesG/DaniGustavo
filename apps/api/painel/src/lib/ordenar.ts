/*
 * Ordenação das listas no cliente. Textos pela ordem do português (acentos no lugar certo,
 * "10" depois de "9"); vazios sempre no fim, qualquer que seja a direção.
 */

export type Direcao = "asc" | "desc";

export interface Ordem<K extends string = string> {
  chave: K;
  dir: Direcao;
}

export type ValorOrdem = string | number | boolean | Date | null | undefined;

const colador = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

const vazio = (v: ValorOrdem) => v === null || v === undefined || v === "";

/** Compara dois valores (crescente). Vazios vão para o fim. */
export function comparar(a: ValorOrdem, b: ValorOrdem): number {
  const va = vazio(a);
  const vb = vazio(b);
  if (va || vb) return va === vb ? 0 : va ? 1 : -1;
  if (typeof a === "string" && typeof b === "string") return colador.compare(a, b);
  const na = a instanceof Date ? a.getTime() : Number(a);
  const nb = b instanceof Date ? b.getTime() : Number(b);
  return na === nb ? 0 : na < nb ? -1 : 1;
}

/**
 * Devolve uma cópia ordenada. `valor` diz o que comparar em cada item; o desempate opcional
 * mantém uma ordem estável e previsível (ex.: pelo nome).
 */
export function ordenar<T>(
  itens: readonly T[],
  valor: (item: T) => ValorOrdem,
  dir: Direcao = "asc",
  desempate?: (item: T) => ValorOrdem,
): T[] {
  const sinal = dir === "asc" ? 1 : -1;
  return itens
    .map((item, i) => ({ item, i, v: valor(item) }))
    .sort((x, y) => {
      const xv = vazio(x.v);
      const yv = vazio(y.v);
      // Vazio no fim mesmo em ordem decrescente.
      if (xv || yv) {
        if (xv !== yv) return xv ? 1 : -1;
      } else {
        const c = comparar(x.v, y.v) * sinal;
        if (c) return c;
      }
      if (desempate) {
        const d = comparar(desempate(x.item), desempate(y.item));
        if (d) return d;
      }
      return x.i - y.i;
    })
    .map((x) => x.item);
}

/**
 * Clique no cabeçalho: mesma coluna inverte a direção; coluna nova começa na direção
 * padrão dela (datas e números costumam começar do maior).
 */
export function alternarOrdem<K extends string>(
  atual: Ordem<K>,
  chave: K,
  dirInicial: Direcao = "asc",
): Ordem<K> {
  if (atual.chave === chave) return { chave, dir: atual.dir === "asc" ? "desc" : "asc" };
  return { chave, dir: dirInicial };
}

/** Valor de aria-sort para o cabeçalho da coluna. */
export function ariaSort<K extends string>(
  atual: Ordem<K> | null | undefined,
  chave: K,
): "ascending" | "descending" | "none" {
  if (!atual || atual.chave !== chave) return "none";
  return atual.dir === "asc" ? "ascending" : "descending";
}
