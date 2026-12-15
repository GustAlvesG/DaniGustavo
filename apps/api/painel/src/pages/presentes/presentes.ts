/*
 * Regras da tela Presentes (puras, testadas em presentes.test.ts): faixas de preço,
 * disponibilidade, filtros, ordenação, indicadores, reordenação manual e validação do formulário.
 * Dinheiro sempre em centavos.
 */
import {
  AdminGiftInput,
  type AdminGift,
  type AdminOrder,
  type GiftCategory,
} from "@casamento/shared";
import { parseBRL, centsToInput } from "../../format.ts";
import { aplicar, type GrupoFiltro, type Filtros, type Predicados } from "../../lib/filtros.ts";
import { ordenar, type Direcao, type Ordem } from "../../lib/ordenar.ts";
import { casaBusca } from "../../lib/texto.ts";

export type ChaveOrdem = "ordem" | "preco" | "vendidos" | "arrecadado" | "nome";

export const OPCOES_ORDEM: readonly { value: ChaveOrdem; label: string; dir: Direcao }[] = [
  { value: "ordem", label: "Ordem no site", dir: "asc" },
  { value: "preco", label: "Preço", dir: "asc" },
  { value: "vendidos", label: "Mais vendidos", dir: "desc" },
  { value: "arrecadado", label: "Mais arrecadado", dir: "desc" },
  { value: "nome", label: "Nome", dir: "asc" },
];

export const GRUPOS_FILTRO: readonly GrupoFiltro[] = [
  {
    id: "vis",
    titulo: "Visibilidade",
    opcoes: [
      { valor: "site", rotulo: "No site" },
      { valor: "oculto", rotulo: "Oculto" },
    ],
  },
  {
    id: "disp",
    titulo: "Disponibilidade",
    opcoes: [
      { valor: "livres", rotulo: "Com cotas livres" },
      { valor: "esgotado", rotulo: "Esgotado" },
      { valor: "reservas", rotulo: "Com reservas pendentes" },
    ],
    pilulaComTitulo: true,
  },
  {
    id: "faixa",
    titulo: "Faixa de preço",
    opcoes: [
      { valor: "ate200", rotulo: "Até R$ 200" },
      { valor: "200a500", rotulo: "R$ 200 a R$ 500" },
      { valor: "acima500", rotulo: "Acima de R$ 500" },
    ],
    pilulaComTitulo: true,
  },
];

export const cotasLivres = (g: AdminGift) =>
  Math.max(0, g.quotaTotal - g.quotaPaid - g.quotaReserved);

/** Esgotado: todas as cotas pagas (valor livre nunca esgota). */
export const esgotado = (g: AdminGift) => !g.openAmount && g.quotaPaid >= g.quotaTotal;

export function faixaDe(g: AdminGift): "ate200" | "200a500" | "acima500" {
  if (g.priceCents <= 20_000) return "ate200";
  if (g.priceCents <= 50_000) return "200a500";
  return "acima500";
}

export const PREDICADOS: Predicados<AdminGift> = {
  vis: (g, v) => (v === "site" ? g.active : !g.active),
  disp: (g, v) =>
    v === "livres"
      ? g.openAmount || cotasLivres(g) > 0
      : v === "esgotado"
        ? esgotado(g)
        : g.quotaReserved > 0,
  faixa: (g, v) => faixaDe(g) === v,
};

export interface Consulta {
  busca: string;
  /** "todas" ou o slug da categoria. */
  categoria: string;
  filtros: Filtros;
}

/** Aplica busca + filtros (+ categoria, salvo `ignorarCategoria`, usado nas contagens dos chips). */
export function filtrarPresentes(
  gifts: readonly AdminGift[],
  q: Consulta,
  ignorarCategoria = false,
): AdminGift[] {
  const porCampos = gifts.filter(
    (g) =>
      casaBusca([g.title, g.description], q.busca) &&
      (ignorarCategoria || q.categoria === "todas" || g.category === q.categoria),
  );
  return aplicar(porCampos, q.filtros, PREDICADOS);
}

/** Arrecadado por presente: soma dos pedidos pagos (centavos do presente, sem a taxa). */
export function arrecadadoPorPresente(orders: readonly AdminOrder[]): Map<number, number> {
  const mapa = new Map<number, number>();
  for (const o of orders) {
    if (o.status !== "paid") continue;
    mapa.set(o.gift.id, (mapa.get(o.gift.id) ?? 0) + o.amountCents);
  }
  return mapa;
}

export function ordenarPresentes(
  gifts: readonly AdminGift[],
  ordem: Ordem<ChaveOrdem>,
  arrecadado: ReadonlyMap<number, number>,
): AdminGift[] {
  const valor = (g: AdminGift) => {
    switch (ordem.chave) {
      case "ordem":
        return g.sort;
      case "preco":
        return g.priceCents;
      case "vendidos":
        return g.quotaPaid;
      case "arrecadado":
        return arrecadado.get(g.id) ?? 0;
      case "nome":
        return g.title;
    }
  };
  return ordenar(gifts, valor, ordem.dir, (g) => g.sort);
}

export interface Indicadores {
  total: number;
  noSite: number;
  arrecadadoCents: number;
  cotasPagas: number;
  cotasTotal: number;
  esgotados: number;
}

/** Cotas vendidas só contam presentes com cotas (valor livre fica de fora). */
export function indicadoresPresentes(
  gifts: readonly AdminGift[],
  arrecadado: ReadonlyMap<number, number>,
): Indicadores {
  const comCotas = gifts.filter((g) => !g.openAmount);
  let arrecadadoCents = 0;
  for (const v of arrecadado.values()) arrecadadoCents += v;
  return {
    total: gifts.length,
    noSite: gifts.filter((g) => g.active).length,
    arrecadadoCents,
    cotasPagas: comCotas.reduce((a, g) => a + g.quotaPaid, 0),
    cotasTotal: comCotas.reduce((a, g) => a + g.quotaTotal, 0),
    esgotados: gifts.filter(esgotado).length,
  };
}

/* ------------------------------------------------------------------------ */
/* Ordem manual                                                              */
/* ------------------------------------------------------------------------ */

/** Ids na ordem atual do site (sort, depois id). */
export const idsNaOrdem = (gifts: readonly AdminGift[]): number[] =>
  [...gifts].sort((a, b) => a.sort - b.sort || a.id - b.id).map((g) => g.id);

/** Troca dois presentes de lugar (as setas). */
export function trocarIds(ids: readonly number[], a: number, b: number): number[] {
  const i = ids.indexOf(a);
  const j = ids.indexOf(b);
  if (i < 0 || j < 0 || i === j) return [...ids];
  const saida = [...ids];
  saida[i] = b;
  saida[j] = a;
  return saida;
}

/** Arrastar: tira `origem` e a põe no lugar de `destino` (como o protótipo). */
export function moverIds(ids: readonly number[], origem: number, destino: number): number[] {
  if (origem === destino || !ids.includes(origem) || !ids.includes(destino)) return [...ids];
  const saida = ids.filter((id) => id !== origem);
  saida.splice(saida.indexOf(destino), 0, origem);
  return saida;
}

/** Aplica a nova ordem localmente com a mesma regra do servidor: sort = (posição + 1) * 10. */
export function aplicarOrdem(gifts: readonly AdminGift[], ids: readonly number[]): AdminGift[] {
  const pos = new Map(ids.map((id, i) => [id, (i + 1) * 10]));
  return gifts.map((g) => ({ ...g, sort: pos.get(g.id) ?? g.sort }));
}

/* ------------------------------------------------------------------------ */
/* Formulário                                                                */
/* ------------------------------------------------------------------------ */

export interface FormPresente {
  title: string;
  description: string;
  category: string;
  openAmount: boolean;
  price: string;
  quotaTotal: string;
  active: boolean;
  image: string | null;
}

export const DESCRICAO_MAX = 280;

export function formDoPresente(
  g: AdminGift | null,
  categorias: readonly GiftCategory[],
): FormPresente {
  if (!g) {
    return {
      title: "",
      description: "",
      category: categorias.find((c) => c.slug !== "livre")?.slug ?? categorias[0]?.slug ?? "",
      openAmount: false,
      price: "",
      quotaTotal: "1",
      active: true,
      image: null,
    };
  }
  return {
    title: g.title,
    description: g.description ?? "",
    category: g.category,
    openAmount: g.openAmount,
    price: centsToInput(g.priceCents),
    quotaTotal: String(g.quotaTotal),
    active: g.active,
    image: g.image,
  };
}

export type ErrosForm = Partial<Record<"title" | "price" | "quotaTotal" | "category", string>>;

/** Valida na ordem do formulário. `vendidas` = cotas pagas + reservadas do presente editado. */
export function validarForm(
  f: FormPresente,
  vendidas: number,
): { erros: ErrosForm; payload: AdminGiftInput | null } {
  const erros: ErrosForm = {};
  if (f.title.trim().length < 2) erros.title = "Dê um nome ao presente.";
  const centavos = parseBRL(f.price);
  if (centavos === null || centavos < 100 || centavos > 10_000_000) {
    erros.price = "Use um valor entre R$ 1,00 e R$ 100.000,00.";
  }
  const total = Number(f.quotaTotal);
  if (!Number.isInteger(total) || total < 1 || total > 1000) {
    erros.quotaTotal = "Use de 1 a 1.000 cotas.";
  } else if (total < vendidas) {
    erros.quotaTotal = `Já há ${vendidas} ${vendidas === 1 ? "cota paga ou reservada" : "cotas pagas ou reservadas"}; o total não pode ser menor.`;
  }
  if (!f.category) erros.category = "Escolha uma categoria.";
  if (Object.keys(erros).length) return { erros, payload: null };
  const payload: AdminGiftInput = {
    title: f.title.trim(),
    description: f.description.trim(),
    category: f.category,
    priceCents: centavos!,
    quotaTotal: total,
    openAmount: f.openAmount,
    active: f.active,
    image: f.image,
  };
  const check = AdminGiftInput.safeParse(payload);
  if (!check.success) {
    return {
      erros: { title: check.error.issues[0]?.message ?? "Confira o formulário." },
      payload: null,
    };
  }
  return { erros, payload };
}

/** Texto do preço na prévia/lista: "R$ 450,00 a cota", "Sugestão R$ 100,00". */
export function textoPreco(
  g: Pick<AdminGift, "priceCents" | "openAmount" | "quotaTotal">,
  formatar: (c: number) => string,
): string {
  if (g.openAmount) return `Valor livre · sugestão ${formatar(g.priceCents)}`;
  return `${formatar(g.priceCents)}${g.quotaTotal > 1 ? " a cota" : ""}`;
}

/** "2 pagas · 1 reservada · 1 livre" / "3 contribuições recebidas". */
export function legendaCotas(g: AdminGift): string {
  const n = (v: number, um: string, varios: string) => `${v} ${v === 1 ? um : varios}`;
  if (g.openAmount) return n(g.quotaPaid, "contribuição recebida", "contribuições recebidas");
  const livres = cotasLivres(g);
  const partes = [n(g.quotaPaid, "paga", "pagas")];
  if (g.quotaReserved) partes.push(n(g.quotaReserved, "reservada", "reservadas"));
  partes.push(livres ? n(livres, "livre", "livres") : "nenhuma livre");
  return partes.join(" · ");
}
