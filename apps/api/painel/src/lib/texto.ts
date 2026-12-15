/*
 * Busca sem acento e sem diferença de maiúsculas: "Família Júlia" casa com "familia julia".
 * Funções puras, testadas em texto.test.ts.
 */

/** Tira acentos, passa para minúsculas e junta espaços repetidos. */
export function normalizar(texto: string | null | undefined): string {
  if (!texto) return "";
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Palavras da busca já normalizadas ("  Júlia  Ferraz " → ["julia", "ferraz"]). */
export function termos(busca: string): string[] {
  const n = normalizar(busca);
  return n ? n.split(" ") : [];
}

/**
 * Todos os termos da busca aparecem em algum dos campos (cada termo pode estar num campo
 * diferente). Busca vazia casa com tudo.
 */
export function casaBusca(
  campos: readonly (string | number | null | undefined)[],
  busca: string,
): boolean {
  const ts = termos(busca);
  if (!ts.length) return true;
  const alvo = normalizar(campos.filter((c) => c !== null && c !== undefined).join(" "));
  return ts.every((t) => alvo.includes(t));
}

/** Só os dígitos (telefone, CPF): "(24) 99999-0000" → "24999990000". */
export const soDigitos = (texto: string | null | undefined) => (texto ?? "").replace(/\D/g, "");

/** "1 convite" / "3 convites". */
export const contar = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Primeira letra para o avatar ("gustavo" → "G"). */
export const inicial = (nome: string | null | undefined) =>
  (nome ?? "").trim().charAt(0).toLocaleUpperCase("pt-BR") || "?";

/** "Gustavo Delgado" → "Gustavo". */
export const primeiroNome = (nome: string | null | undefined) =>
  (nome ?? "").trim().split(/\s+/)[0] ?? "";
