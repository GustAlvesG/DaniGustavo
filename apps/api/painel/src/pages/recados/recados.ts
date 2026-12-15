/*
 * Lógica pura da tela de Recados: segmentos, filtros, ordem, vizinhos do modal e textos de data.
 * Sem React, para testar no vitest (recados.test.ts).
 */
import type { AdminMessage, MessageState } from "@casamento/shared";
import { diasCorridos } from "../../lib/datas.ts";
import { aplicar, type Filtros, type GrupoFiltro, type Predicados } from "../../lib/filtros.ts";
import { casaBusca } from "../../lib/texto.ts";
import { ordenar, type Ordem } from "../../lib/ordenar.ts";
import type { Tom } from "../../ui/Chip.tsx";

export type Segmento = MessageState | "todos";
export type ChaveOrdem = "data" | "autor";

export const ROTULO_ESTADO: Record<MessageState, string> = {
  pendente: "Aguardando",
  aprovado: "No mural",
  oculto: "Oculto",
};

export const TOM_ESTADO: Record<MessageState, Tom> = {
  pendente: "aviso",
  aprovado: "ok",
  oculto: "neutro",
};

export const GRUPOS_FILTRO: readonly GrupoFiltro[] = [
  {
    id: "origem",
    titulo: "Origem",
    opcoes: [
      { valor: "mural", rotulo: "Mural" },
      { valor: "presente", rotulo: "Com presente" },
    ],
    pilulaComTitulo: true,
  },
  {
    id: "periodo",
    titulo: "Período",
    escolha: "um",
    opcoes: [
      { valor: "7", rotulo: "Últimos 7 dias" },
      { valor: "14", rotulo: "Últimos 14 dias" },
    ],
    pilulaComTitulo: true,
  },
];

export const PREDICADOS = (agora: Date): Predicados<AdminMessage> => ({
  origem: (m, v) => (v === "presente" ? m.orderPublicId !== null : m.orderPublicId === null),
  // Dias do calendário (fuso de Brasília): "últimos 7 dias" = de hoje até 7 dias atrás.
  periodo: (m, v) => -diasCorridos(m.createdAt, agora) <= Number(v),
});

/** Marcar as duas origens é o mesmo que não filtrar (como no protótipo). */
export function normalizarFiltros(f: Filtros): Filtros {
  if (f.origem?.length === 2) {
    const resto: Record<string, readonly string[]> = { ...f };
    delete resto.origem;
    return resto;
  }
  return f;
}

export interface Consulta {
  seg: Segmento;
  busca: string;
  filtros: Filtros;
  ordem: Ordem<ChaveOrdem>;
}

export function contarPorEstado(msgs: readonly AdminMessage[]): Record<Segmento, number> {
  const c: Record<Segmento, number> = { pendente: 0, aprovado: 0, oculto: 0, todos: msgs.length };
  for (const m of msgs) c[m.estado]++;
  return c;
}

/** Aplica busca (autor, texto, presente), filtros e ordem, sem o segmento. */
export function filtrarSemSegmento(
  msgs: readonly AdminMessage[],
  q: Pick<Consulta, "busca" | "filtros">,
  agora: Date,
): AdminMessage[] {
  const porBusca = msgs.filter((m) => casaBusca([m.author, m.body, m.giftTitle], q.busca));
  return aplicar(porBusca, normalizarFiltros(q.filtros), PREDICADOS(agora));
}

export function listar(msgs: readonly AdminMessage[], q: Consulta, agora: Date): AdminMessage[] {
  const base = filtrarSemSegmento(msgs, q, agora).filter(
    (m) => q.seg === "todos" || m.estado === q.seg,
  );
  return q.ordem.chave === "autor"
    ? ordenar(
        base,
        (m) => m.author,
        q.ordem.dir,
        (m) => m.createdAt,
      )
    : ordenar(base, (m) => new Date(m.createdAt), q.ordem.dir);
}

/** Depois de agir no recado `id` com o modal aberto: quem abre em seguida (null = fechar). */
export function proximoAposAgir(ids: readonly number[], id: number, segmento: Segmento) {
  if (segmento === "todos") return id; // continua na lista: o recado fica
  const i = ids.indexOf(id);
  if (i < 0) return null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}

export function tempoRelativo(iso: string, agora: Date): string {
  const min = Math.floor((agora.getTime() - new Date(iso).getTime()) / 60_000);
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} minutos`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? "há 1 hora" : `há ${h} horas`;
  const d = Math.floor(h / 24);
  if (d === 1) return "ontem";
  if (d < 14) return `há ${d} dias`;
  const sem = Math.floor(d / 7);
  return sem < 9 ? `há ${sem} semanas` : `há ${Math.floor(d / 30)} meses`;
}

/** "15 de dezembro de 2026, às 06h31" (fuso de Brasília). */
export function dataCompleta(iso: string): string {
  const d = new Date(iso);
  const dia = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  const hora = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(d)
    .replace(":", "h");
  return `${dia}, às ${hora}`;
}

export function textoAcao(estado: MessageState, n: number): string {
  if (estado === "aprovado")
    return n === 1
      ? "Recado aprovado. Já está no mural."
      : `${n} recados aprovados. Já estão no mural.`;
  if (estado === "oculto")
    return n === 1
      ? "Recado oculto. Não aparece no mural."
      : `${n} recados ocultos. Não aparecem no mural.`;
  return n === 1
    ? "Recado tirado do mural. Voltou para a fila de aprovação."
    : `${n} recados voltaram para a fila de aprovação.`;
}
