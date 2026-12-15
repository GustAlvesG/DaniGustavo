/*
 * Regras da tela de Convites (puras, testadas em logica.test.ts): filtros, busca com destaque,
 * visão por pessoa, ordenação, histórico, corpo do PUT e link do WhatsApp.
 * Situação do convite, contagens e rótulos vêm de lib/convites.ts.
 */
import type {
  AdminGuest,
  AdminInvitation,
  AdminInvitationInput,
  AdminRsvpLog,
  RsvpStatus,
} from "@casamento/shared";
import { situacao, ultimaResposta, type Situacao } from "../../lib/convites.ts";
import { diaLocal, numeroDia } from "../../lib/datas.ts";
import type { Filtros, GrupoFiltro } from "../../lib/filtros.ts";
import { ordenar, type Direcao, type Ordem, type ValorOrdem } from "../../lib/ordenar.ts";
import { casaBusca, soDigitos, termos } from "../../lib/texto.ts";

type Convite = AdminInvitation;
type Convidado = AdminGuest;

/* ------------------------------------------------------------------------ */
/* Filtros                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Grupos do popover "Filtros". Em Lado e Envio vale qualquer opção marcada; em Composição e
 * Contato o convite precisa ter TODAS as marcadas (como no protótipo).
 */
export const GRUPOS: readonly GrupoFiltro[] = [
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
  {
    id: "envio",
    titulo: "Envio",
    pilulaComTitulo: true,
    opcoes: [
      { valor: "sim", rotulo: "Enviado" },
      { valor: "nao", rotulo: "Não enviado" },
    ],
  },
  {
    id: "comp",
    titulo: "Composição",
    opcoes: [
      { valor: "crianca", rotulo: "Com crianças" },
      { valor: "acomp", rotulo: "Com acompanhante" },
      { valor: "dieta", rotulo: "Com restrição alimentar" },
    ],
  },
  {
    id: "contato",
    titulo: "Contato",
    opcoes: [
      { valor: "semEmail", rotulo: "Sem e-mail" },
      { valor: "semWhats", rotulo: "Sem WhatsApp" },
    ],
  },
];

const temEmail = (c: Convite) => Boolean(c.contactEmail || c.guests.some((g) => g.email));

const PREDICADOS: Record<string, (c: Convite, valor: string) => boolean> = {
  lado: (c, v) => (v === "sem" ? !c.side : c.side === v),
  envio: (c, v) => (v === "sim" ? Boolean(c.sentAt) : !c.sentAt),
  comp: (c, v) =>
    v === "crianca"
      ? c.guests.some((g) => g.isChild)
      : v === "acomp"
        ? c.allowPlusOne || c.guests.some((g) => g.isPlusOne)
        : c.guests.some((g) => Boolean(g.dietaryNotes?.trim())),
  contato: (c, v) => (v === "semEmail" ? !temEmail(c) : !c.contactPhone),
};

/** Grupos em que o convite precisa casar com todas as opções marcadas. */
const TODAS = new Set(["comp", "contato"]);

export function passaFiltros(c: Convite, filtros: Filtros): boolean {
  return Object.entries(filtros).every(([grupo, valores]) => {
    const p = PREDICADOS[grupo];
    if (!p || !valores.length) return true;
    return TODAS.has(grupo) ? valores.every((v) => p(c, v)) : valores.some((v) => p(c, v));
  });
}

/** Quantos convites cada opção pega (o número ao lado da opção no popover). */
export function contagemFiltros(convites: readonly Convite[]) {
  const saida: Record<string, Record<string, number>> = {};
  for (const g of GRUPOS) {
    saida[g.id] = {};
    for (const o of g.opcoes)
      saida[g.id]![o.valor] = convites.filter((c) => PREDICADOS[g.id]!(c, o.valor)).length;
  }
  return saida;
}

/* ------------------------------------------------------------------------ */
/* Busca                                                                     */
/* ------------------------------------------------------------------------ */

export interface ResultadoBusca {
  casa: boolean;
  /** Convidados cujo nome casou (destacados na lista). */
  hits: ReadonlySet<number>;
  /** "Encontrado pelo contato: (24) 99812-3301" quando só o telefone/e-mail casou. */
  motivo: string;
}

const SEM_BUSCA: ResultadoBusca = { casa: true, hits: new Set(), motivo: "" };

/** Telefones e e-mails do convite (do contato e dos convidados), sem repetir. */
function contatos(c: Convite): string[] {
  const todos = [c.contactPhone, c.contactEmail, ...c.guests.flatMap((g) => [g.phone, g.email])];
  return [...new Set(todos.filter((x): x is string => Boolean(x)))];
}

function casaContato(contato: string, busca: string): boolean {
  const digitos = soDigitos(busca);
  // Telefone: "99812" acha "(24) 99812-3301" (só quando a busca é número).
  if (digitos.length >= 3 && digitos.length === busca.replace(/[\s()+-]/g, "").length) {
    if (soDigitos(contato).includes(digitos)) return true;
  }
  return casaBusca([contato], busca);
}

/** Busca por nome do convite, nome de convidado, telefone ou e-mail. */
export function buscarConvite(c: Convite, busca: string): ResultadoBusca {
  if (!termos(busca).length) return SEM_BUSCA;
  const hits = new Set(c.guests.filter((g) => casaBusca([g.name], busca)).map((g) => g.id));
  if (casaBusca([c.label], busca) || hits.size) return { casa: true, hits, motivo: "" };
  const contato = contatos(c).find((x) => casaContato(x, busca));
  if (contato) return { casa: true, hits, motivo: `Encontrado pelo contato: ${contato}` };
  // Termos espalhados ("albuquerque helena"): casa com o conjunto, sem destaque.
  if (casaBusca([c.label, ...c.guests.map((g) => g.name)], busca))
    return { casa: true, hits, motivo: "" };
  return { casa: false, hits, motivo: "" };
}

/* ------------------------------------------------------------------------ */
/* Segmentado de situação                                                    */
/* ------------------------------------------------------------------------ */

export type Segmento = "todos" | Situacao;

export const SEGMENTOS: readonly { value: Segmento; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "confirmado", label: "Confirmados" },
  { value: "parcial", label: "Parciais" },
  { value: "pendente", label: "Pendentes" },
  { value: "naovao", label: "Não vão" },
];

const SITUACAO_PESSOA: Record<RsvpStatus, Situacao> = {
  confirmed: "confirmado",
  pending: "pendente",
  declined: "naovao",
};

export const noSegmentoConvite = (c: Convite, s: Segmento) =>
  s === "todos" || situacao(c.guests) === s;

/** Por pessoa, "Parciais" = quem está num convite parcial; o resto pela resposta da pessoa. */
export function noSegmentoPessoa(p: Pessoa, s: Segmento): boolean {
  if (s === "todos") return true;
  if (s === "parcial") return situacao(p.convite.guests) === "parcial";
  return SITUACAO_PESSOA[p.convidado.rsvpStatus] === s;
}

/* ------------------------------------------------------------------------ */
/* Visão por pessoa                                                          */
/* ------------------------------------------------------------------------ */

export interface Pessoa {
  convidado: Convidado;
  convite: Convite;
  /** O nome da pessoa casou com a busca. */
  hit: boolean;
}

/** Pessoas dos convites já filtrados; com busca, só quem casou (ou o convite inteiro casou). */
export function pessoasDe(convites: readonly Convite[], busca: string): Pessoa[] {
  const saida: Pessoa[] = [];
  const comBusca = termos(busca).length > 0;
  for (const c of convites) {
    const r = buscarConvite(c, busca);
    if (!r.casa) continue;
    // Convite achado pelo nome, pelo contato ou por termos espalhados: entram todos.
    const todos = !comBusca || r.hits.size === 0 || casaBusca([c.label], busca);
    for (const g of c.guests) {
      const hit = r.hits.has(g.id);
      if (todos || hit) saida.push({ convidado: g, convite: c, hit: comBusca && hit });
    }
  }
  return saida;
}

/* ------------------------------------------------------------------------ */
/* Ordenação                                                                 */
/* ------------------------------------------------------------------------ */

export type ChaveConvite = "nome" | "resposta" | "pessoas" | "pendentes" | "envio";
export type ChavePessoa = "nome" | "convite" | "resposta" | "idade" | "restricao" | "respondido";

export const ORDENS_CONVITE: readonly { value: ChaveConvite; label: string; dir: Direcao }[] = [
  { value: "nome", label: "Nome A–Z", dir: "asc" },
  { value: "resposta", label: "Última resposta", dir: "desc" },
  { value: "pessoas", label: "Mais pessoas", dir: "desc" },
  { value: "pendentes", label: "Pendentes primeiro", dir: "asc" },
  { value: "envio", label: "Data de envio", dir: "desc" },
];

/** Direção inicial ao clicar no cabeçalho de cada coluna. */
export const DIR_INICIAL_CONVITE: Record<ChaveConvite, Direcao> = {
  nome: "asc",
  resposta: "desc",
  pessoas: "desc",
  pendentes: "asc",
  envio: "desc",
};

const RANK: Record<Situacao, number> = { pendente: 0, parcial: 1, confirmado: 2, naovao: 3 };

function valorConvite(c: Convite, chave: ChaveConvite): ValorOrdem {
  switch (chave) {
    case "nome":
      return c.label;
    case "resposta": {
      const u = ultimaResposta(c.guests);
      return u ? Date.parse(u) : null;
    }
    case "pessoas":
      return c.guests.length;
    case "pendentes": {
      // Situação primeiro; dentro dela, quem tem mais pendentes vem antes.
      const pend = c.guests.filter((g) => g.rsvpStatus === "pending").length;
      return RANK[situacao(c.guests)] * 1000 - pend;
    }
    case "envio":
      return c.sentAt ? Date.parse(c.sentAt) : null;
  }
}

export function ordenarConvites(lista: readonly Convite[], ordem: Ordem<ChaveConvite>): Convite[] {
  return ordenar(
    lista,
    (c) => valorConvite(c, ordem.chave),
    ordem.dir,
    (c) => c.label,
  );
}

const ORDEM_RESPOSTA: Record<RsvpStatus, number> = { confirmed: 0, pending: 1, declined: 2 };
const ORDEM_IDADE = { "0-2": 1, "3-7": 2, "8-12": 3 } as const;

function valorPessoa(p: Pessoa, chave: ChavePessoa): ValorOrdem {
  const g = p.convidado;
  switch (chave) {
    case "nome":
      return g.name;
    case "convite":
      return p.convite.label;
    case "resposta":
      return ORDEM_RESPOSTA[g.rsvpStatus];
    case "idade":
      return g.isChild ? (g.ageRange ? ORDEM_IDADE[g.ageRange] : 4) : 0;
    case "restricao":
      return g.dietaryNotes?.trim() || null;
    case "respondido":
      return g.respondedAt ? Date.parse(g.respondedAt) : null;
  }
}

export function ordenarPessoas(lista: readonly Pessoa[], ordem: Ordem<ChavePessoa>): Pessoa[] {
  return ordenar(
    lista,
    (p) => valorPessoa(p, ordem.chave),
    ordem.dir,
    (p) => p.convidado.name,
  );
}

/** Convites na ordem em que aparecem na lista de pessoas (Anterior/Próximo da gaveta). */
export function convitesDaOrdem(pessoas: readonly Pessoa[]): number[] {
  return [...new Set(pessoas.map((p) => p.convite.id))];
}

/* ------------------------------------------------------------------------ */
/* Datas                                                                     */
/* ------------------------------------------------------------------------ */

/** "agora há pouco", "há 3 horas", "ontem", "há 5 dias" (fuso de Brasília). */
export function relativo(iso: string, agora: Date = new Date()): string {
  const quando = new Date(iso);
  const dias = numeroDia(diaLocal(agora)) - numeroDia(diaLocal(quando));
  if (dias <= 0) {
    const h = Math.floor((agora.getTime() - quando.getTime()) / 3_600_000);
    return h < 1 ? "agora há pouco" : `há ${h} ${h === 1 ? "hora" : "horas"}`;
  }
  return dias === 1 ? "ontem" : `há ${dias} dias`;
}

const fmtDia = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
});
const fmtDataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: false,
});

/** "02/12". */
export const diaMes = (iso: string) => fmtDia.format(new Date(iso));

/** "02/12/2026 às 9h40". */
export function dataHora(iso: string): string {
  const partes = Object.fromEntries(
    fmtDataHora.formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${partes.day}/${partes.month}/${partes.year} às ${Number(partes.hour) % 24}h${partes.minute}`;
}

/* ------------------------------------------------------------------------ */
/* Histórico                                                                 */
/* ------------------------------------------------------------------------ */

export interface EventoHistorico {
  quando: string;
  titulo: string;
  linhas: string[];
  /** De onde veio: o site (convidado) ou o painel (vocês). */
  origem: "site" | "painel";
}

/**
 * Linha do tempo do convite, mais recente primeiro: criação, envio e os registros do servidor
 * (respostas pelo site, respostas marcadas por vocês e links novos, com o autor).
 */
export function historico(c: Convite, registros: readonly AdminRsvpLog[]): EventoHistorico[] {
  const ev: EventoHistorico[] = [
    {
      quando: c.createdAt,
      titulo: "Convite criado",
      linhas: [`Máximo de ${c.maxGuests} ${c.maxGuests === 1 ? "pessoa" : "pessoas"}.`],
      origem: "painel",
    },
  ];
  if (c.sentAt)
    ev.push({
      quando: c.sentAt,
      titulo: "Link enviado",
      linhas: ["Marcado como enviado no painel."],
      origem: "painel",
    });
  for (const r of registros) {
    const titulo =
      r.tipo === "novo-link"
        ? r.por
          ? `Novo link gerado por ${r.por}`
          : "Novo link gerado"
        : r.origem === "site"
          ? "Resposta pelo site"
          : r.por
            ? `Resposta marcada por ${r.por}`
            : "Resposta marcada por vocês";
    const linhas =
      r.tipo === "novo-link" && !r.lines.length ? ["O link anterior parou de funcionar."] : r.lines;
    ev.push({ quando: r.createdAt, titulo, linhas, origem: r.origem });
  }
  return ev.sort((a, b) => Date.parse(b.quando) - Date.parse(a.quando));
}

/* ------------------------------------------------------------------------ */
/* Escrita                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Corpo completo do PUT /invitations/:id a partir do convite em cache, com mudanças por convidado.
 * Manda todos os campos de cada convidado (resposta, contato e restrição): o que faltar o
 * servidor grava como vazio/pendente.
 */
export function paraEntrada(
  c: Convite,
  mudancas: Readonly<Record<number, Partial<Pick<Convidado, "rsvpStatus" | "dietaryNotes">>>> = {},
): AdminInvitationInput {
  return {
    label: c.label,
    side: c.side,
    maxGuests: c.maxGuests,
    allowPlusOne: c.allowPlusOne,
    contactEmail: c.contactEmail,
    contactPhone: c.contactPhone,
    guests: c.guests.map((g) => {
      const m = mudancas[g.id] ?? {};
      return {
        id: g.id,
        name: g.name,
        isChild: g.isChild,
        ageRange: g.isChild ? g.ageRange : null,
        rsvpStatus: m.rsvpStatus ?? g.rsvpStatus,
        phone: g.phone,
        email: g.email,
        dietaryNotes: (m.dietaryNotes !== undefined ? m.dietaryNotes : g.dietaryNotes) || null,
      };
    }),
  };
}

/** Aplica no cache local a mesma mudança do PUT (para a tela responder na hora). */
export function aplicarMudancas(
  c: Convite,
  mudancas: Readonly<Record<number, Partial<Pick<Convidado, "rsvpStatus" | "dietaryNotes">>>>,
  agora: string,
): Convite {
  return {
    ...c,
    guests: c.guests.map((g) => {
      const m = mudancas[g.id];
      if (!m) return g;
      const novo = { ...g, ...m };
      if (m.rsvpStatus && m.rsvpStatus !== g.rsvpStatus)
        novo.respondedAt = m.rsvpStatus === "pending" ? null : agora;
      if (m.dietaryNotes !== undefined) novo.dietaryNotes = m.dietaryNotes?.trim() || null;
      return novo;
    }),
  };
}

/* ------------------------------------------------------------------------ */
/* Link                                                                      */
/* ------------------------------------------------------------------------ */

/** Link do WhatsApp com a mensagem pronta (para o telefone do convite, se houver). */
export function whatsappLink(inv: Pick<Convite, "label" | "link" | "contactPhone">): string {
  const text =
    `Olá, ${inv.label}! Com muita alegria convidamos vocês para o nosso casamento. ` +
    `Confirme a presença pelo link: ${inv.link}\n\nCom carinho, Dani & Gustavo`;
  let phone = soDigitos(inv.contactPhone);
  if (phone.length === 10 || phone.length === 11) phone = `55${phone}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Link sem "https://" e sem "www.", para caber no cartão do QR. */
export const linkCurto = (link: string) => link.replace(/^https?:\/\/(www\.)?/, "");

/** Primeiro nome ("Helena Albuquerque" → "Helena"). */
export const primeiro = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;
