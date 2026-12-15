/*
 * Prévia da importação agrupada por convite (como no protótipo): situação de cada convite da
 * planilha e a observação (erros ou avisos com o número da linha).
 */
import type { ImportRowPreview } from "@casamento/shared";

export type SituacaoLinha = "ok" | "aviso" | "existe" | "erro";

export interface ConviteDaPlanilha {
  convite: string;
  pessoas: number;
  situacao: SituacaoLinha;
  obs: string;
}

/** Agrupa as linhas da planilha por convite (como a prévia do protótipo). */
export function agruparPorConvite(rows: readonly ImportRowPreview[]): ConviteDaPlanilha[] {
  const grupos = new Map<string, ImportRowPreview[]>();
  for (const r of rows) {
    const k = r.invitation.trim() || `Linha ${r.line}`;
    grupos.set(k, [...(grupos.get(k) ?? []), r]);
  }
  return [...grupos].map(([convite, linhas]) => {
    const erros = linhas.flatMap((l) => l.errors.map((e) => `Linha ${l.line}: ${e}`));
    const avisos = linhas.flatMap((l) => l.warnings.map((w) => `Linha ${l.line}: ${w}`));
    const situacao: SituacaoLinha = erros.length
      ? "erro"
      : linhas.some((l) => l.duplicate)
        ? "existe"
        : avisos.length
          ? "aviso"
          : "ok";
    const obs =
      situacao === "erro"
        ? erros.join(" ")
        : situacao === "existe"
          ? "Já está na lista; fica de fora."
          : avisos.join(" ");
    return { convite, pessoas: linhas.length, situacao, obs };
  });
}
