/*
 * Contas da tela Início (puras, testadas em calculos.test.ts): divisão por lado, quem ainda não
 * respondeu, "há 2 horas" e a leitura dos dias dos lembretes.
 */
import type { ActivityType, AdminInvitation } from "@casamento/shared";
import { diasCorridos } from "../../lib/datas.ts";
import { situacao } from "../../lib/convites.ts";

export type ChaveLado = "dani" | "gustavo" | "sem";

/** Confirmados por lado do convite (quem não tem lado entra em "sem"). */
export function confirmadosPorLado(
  convites: readonly AdminInvitation[],
): Record<ChaveLado, number> {
  const r: Record<ChaveLado, number> = { dani: 0, gustavo: 0, sem: 0 };
  for (const c of convites) {
    const n = c.guests.filter((g) => g.rsvpStatus === "confirmed").length;
    r[c.side ?? "sem"] += n;
  }
  return r;
}

export interface SemResposta {
  /** Pessoas dos convites em que ninguém respondeu. */
  pessoas: number;
  convites: number;
  comEmail: number;
  /** Convites sem e-mail (não recebem lembrete): vale lembrar pelo WhatsApp. */
  semEmail: { id: number; label: string; pessoas: number; telefone: string | null }[];
}

export function semResposta(convites: readonly AdminInvitation[]): SemResposta {
  const r: SemResposta = { pessoas: 0, convites: 0, comEmail: 0, semEmail: [] };
  for (const c of convites) {
    if (situacao(c.guests) !== "pendente") continue;
    r.convites++;
    r.pessoas += c.guests.length;
    const temEmail = c.contactEmail !== null && c.contactEmail.trim() !== "";
    if (temEmail) r.comEmail++;
    else
      r.semEmail.push({
        id: c.id,
        label: c.label,
        pessoas: c.guests.length,
        telefone: c.contactPhone,
      });
  }
  return r;
}

/** "agora há pouco", "há 2 horas", "ontem", "há 3 dias", "12/12/2026". */
export function quandoRelativo(iso: string, agora: Date = new Date()): string {
  const ms = agora.getTime() - Date.parse(iso);
  const min = Math.floor(ms / 60_000);
  if (min < 2) return "agora há pouco";
  if (min < 60) return `há ${min} minutos`;
  const h = Math.floor(min / 60);
  const dias = -diasCorridos(iso, agora);
  if (dias <= 0) return h === 1 ? "há 1 hora" : `há ${h} horas`;
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));
}

/** "Terça-feira, 15 de dezembro de 2026". */
export function dataPorExtenso(d: Date): string {
  const t = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "Bom dia", "Boa tarde" ou "Boa noite" (hora de Brasília). */
export function saudacao(d: Date): string {
  const h = Number(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "numeric",
      hourCycle: "h23",
    }).format(d),
  );
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** "14, 3" → [14, 3]. Erro em pt-BR quando algo não serve. */
export function lerDias(texto: string): { dias: number[]; erro: string } {
  const partes = texto.split(/[,\s;]+/).filter(Boolean);
  if (partes.length === 0)
    return { dias: [], erro: "Informe ao menos um número de dias, como 14, 3." };
  const dias = partes.map(Number);
  if (dias.some((n) => !Number.isInteger(n)))
    return { dias: [], erro: "Use só números inteiros separados por vírgula, como 14, 3." };
  if (dias.some((n) => n < 1 || n > 120))
    return { dias: [], erro: "Cada valor deve ficar entre 1 e 120 dias." };
  if (dias.length > 6) return { dias: [], erro: "Use no máximo 6 datas de lembrete." };
  return { dias: [...new Set(dias)].sort((a, b) => b - a), erro: "" };
}

export type FiltroAtividade = "tudo" | ActivityType;

export const ABAS_ATIVIDADE: { valor: FiltroAtividade; rotulo: string }[] = [
  { valor: "tudo", rotulo: "Tudo" },
  { valor: "resposta", rotulo: "Respostas" },
  { valor: "pedido", rotulo: "Presentes" },
  { valor: "recado", rotulo: "Recados" },
];

export const ROTULO_ATIVIDADE: Record<ActivityType, string> = {
  resposta: "Resposta",
  pedido: "Presente",
  recado: "Recado",
};
