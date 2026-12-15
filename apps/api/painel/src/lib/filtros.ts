/*
 * Filtros das listas: cada grupo tem opções; dentro do grupo vale "ou", entre grupos vale "e".
 * O estado é um objeto simples { grupo: [valores] } (fácil de copiar para o rascunho do popover).
 */

export type Filtros = Readonly<Record<string, readonly string[]>>;

export interface OpcaoFiltro {
  valor: string;
  rotulo: string;
}

export interface GrupoFiltro {
  id: string;
  titulo: string;
  /** "um" = rádio (no máximo uma opção); padrão "varios" = caixas de seleção. */
  escolha?: "um" | "varios";
  opcoes: readonly OpcaoFiltro[];
  /** Pílula mostra "Título: opção" (ex.: "Lado: Dani") em vez de só a opção. */
  pilulaComTitulo?: boolean;
}

/** Predicado de cada grupo: o item passa se casar com pelo menos um dos valores marcados. */
export type Predicados<T> = Readonly<Record<string, (item: T, valor: string) => boolean>>;

export const FILTROS_VAZIOS: Filtros = {};

export function marcado(filtros: Filtros, grupo: string, valor: string): boolean {
  return filtros[grupo]?.includes(valor) ?? false;
}

/** Liga/desliga uma opção. Em grupo de escolha única, marcar troca a anterior. */
export function alternar(filtros: Filtros, grupo: GrupoFiltro | string, valor: string): Filtros {
  const id = typeof grupo === "string" ? grupo : grupo.id;
  const unico = typeof grupo !== "string" && grupo.escolha === "um";
  const atual = filtros[id] ?? [];
  const proximo = atual.includes(valor)
    ? atual.filter((v) => v !== valor)
    : unico
      ? [valor]
      : [...atual, valor];
  return limparVazios({ ...filtros, [id]: proximo });
}

export function remover(filtros: Filtros, grupo: string, valor: string): Filtros {
  return limparVazios({ ...filtros, [grupo]: (filtros[grupo] ?? []).filter((v) => v !== valor) });
}

function limparVazios(filtros: Record<string, readonly string[]>): Filtros {
  const saida: Record<string, readonly string[]> = {};
  for (const [k, v] of Object.entries(filtros)) if (v.length) saida[k] = v;
  return saida;
}

/** Quantas opções estão marcadas (o número no botão "Filtros"). */
export function contarAtivos(filtros: Filtros): number {
  return Object.values(filtros).reduce((n, v) => n + v.length, 0);
}

export function aplicar<T>(itens: readonly T[], filtros: Filtros, predicados: Predicados<T>): T[] {
  const ativos = Object.entries(filtros).filter(([g, v]) => v.length && predicados[g]);
  if (!ativos.length) return [...itens];
  return itens.filter((item) => ativos.every(([g, vs]) => vs.some((v) => predicados[g]!(item, v))));
}

/** Quantos itens cada opção de um grupo pegaria (o "3" ao lado da opção). */
export function contarPorOpcao<T>(
  itens: readonly T[],
  grupo: GrupoFiltro,
  predicados: Predicados<T>,
): Record<string, number> {
  const p = predicados[grupo.id];
  const saida: Record<string, number> = {};
  for (const o of grupo.opcoes) saida[o.valor] = p ? itens.filter((i) => p(i, o.valor)).length : 0;
  return saida;
}

export interface Pilula {
  grupo: string;
  valor: string;
  rotulo: string;
}

/** Pílulas dos filtros ativos, na ordem dos grupos e das opções. */
export function pilulas(grupos: readonly GrupoFiltro[], filtros: Filtros): Pilula[] {
  const saida: Pilula[] = [];
  for (const g of grupos) {
    for (const o of g.opcoes) {
      if (!marcado(filtros, g.id, o.valor)) continue;
      saida.push({
        grupo: g.id,
        valor: o.valor,
        rotulo: g.pilulaComTitulo ? `${g.titulo}: ${o.rotulo}` : o.rotulo,
      });
    }
  }
  return saida;
}

/** "Mostrando 7 de 18" (ou "Mostrando 7 de 18 pessoas"). */
export function mostrando(visiveis: number, total: number, unidade?: string): string {
  return `Mostrando ${visiveis} de ${total}${unidade ? ` ${unidade}` : ""}`;
}
