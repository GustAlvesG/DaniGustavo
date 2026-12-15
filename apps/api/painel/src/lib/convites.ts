/*
 * Regras de exibição dos convites (puras, testadas em convites.test.ts).
 * Situação do convite, como no protótipo:
 *   Pendente  = ninguém respondeu (ou convite sem convidados);
 *   Não vão   = todos recusaram;
 *   Parcial   = ainda há pendentes, mas alguém já respondeu;
 *   Confirmado = todos responderam e pelo menos um vai.
 */
import type { AdminGuest, AdminInvitation, AgeRange, RsvpStatus } from "@casamento/shared";
import { casaBusca } from "./texto.ts";

export type Convidado = AdminGuest;
export type Convite = AdminInvitation;

export type Situacao = "confirmado" | "parcial" | "pendente" | "naovao";
export type Tom = "ok" | "aviso" | "erro" | "info" | "neutro";

export const SITUACOES: readonly Situacao[] = ["confirmado", "parcial", "pendente", "naovao"];

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  confirmado: "Confirmado",
  parcial: "Parcial",
  pendente: "Pendente",
  naovao: "Não vão",
};

export const TOM_SITUACAO: Record<Situacao, Tom> = {
  confirmado: "ok",
  parcial: "aviso",
  pendente: "neutro",
  naovao: "erro",
};

export const ROTULO_RESPOSTA: Record<RsvpStatus, string> = {
  confirmed: "Vai",
  declined: "Não vai",
  pending: "Sem resposta",
};

export const TOM_RESPOSTA: Record<RsvpStatus, Tom> = {
  confirmed: "ok",
  declined: "erro",
  pending: "neutro",
};

export const ROTULO_IDADE: Record<AgeRange, string> = {
  "0-2": "0 a 2 anos",
  "3-7": "3 a 7 anos",
  "8-12": "8 a 12 anos",
};

export const ROTULO_LADO = { dani: "Dani", gustavo: "Gustavo" } as const;

export function rotuloLado(side: Convite["side"]): string {
  return side ? ROTULO_LADO[side] : "Sem lado";
}

export interface Contagem {
  total: number;
  confirmados: number;
  recusados: number;
  pendentes: number;
  /** Só entre os confirmados. */
  adultosConfirmados: number;
  criancasConfirmadas: number;
}

export function contagem(guests: readonly Pick<AdminGuest, "rsvpStatus" | "isChild">[]): Contagem {
  const c: Contagem = {
    total: guests.length,
    confirmados: 0,
    recusados: 0,
    pendentes: 0,
    adultosConfirmados: 0,
    criancasConfirmadas: 0,
  };
  for (const g of guests) {
    if (g.rsvpStatus === "confirmed") {
      c.confirmados++;
      if (g.isChild) c.criancasConfirmadas++;
      else c.adultosConfirmados++;
    } else if (g.rsvpStatus === "declined") c.recusados++;
    else c.pendentes++;
  }
  return c;
}

export function situacao(guests: readonly Pick<AdminGuest, "rsvpStatus" | "isChild">[]): Situacao {
  const c = contagem(guests);
  if (!c.total || c.pendentes === c.total) return "pendente";
  if (c.recusados === c.total) return "naovao";
  if (c.pendentes) return "parcial";
  return "confirmado";
}

/** Data (ISO) da resposta mais recente entre os convidados, ou null. */
export function ultimaResposta(guests: readonly Pick<AdminGuest, "respondedAt">[]): string | null {
  let ultima: string | null = null;
  for (const g of guests) {
    if (g.respondedAt && (!ultima || Date.parse(g.respondedAt) > Date.parse(ultima)))
      ultima = g.respondedAt;
  }
  return ultima;
}

/** "Helena · 3 a 7 anos · acompanhante". */
export function descreverConvidado(g: Convidado): string {
  const partes: string[] = [];
  if (g.isChild) partes.push(g.ageRange ? `Criança, ${ROTULO_IDADE[g.ageRange]}` : "Criança");
  else partes.push("Adulto");
  if (g.isPlusOne) partes.push("acompanhante");
  return partes.join(" · ");
}

/** Busca por nome do convite, nomes dos convidados, telefones e e-mails. */
export function casaConvite(c: Convite, busca: string): boolean {
  return casaBusca(
    [
      c.label,
      c.contactEmail,
      c.contactPhone,
      ...c.guests.flatMap((g) => [g.name, g.email, g.phone, g.dietaryNotes]),
    ],
    busca,
  );
}

export interface Totais extends Contagem {
  convites: number;
  porSituacao: Record<Situacao, number>;
  enviados: number;
}

export function totais(convites: readonly Convite[]): Totais {
  const todos = convites.flatMap((c) => c.guests);
  const porSituacao: Record<Situacao, number> = {
    confirmado: 0,
    parcial: 0,
    pendente: 0,
    naovao: 0,
  };
  for (const c of convites) porSituacao[situacao(c.guests)]++;
  return {
    ...contagem(todos),
    convites: convites.length,
    porSituacao,
    enviados: convites.filter((c) => c.sentAt).length,
  };
}
