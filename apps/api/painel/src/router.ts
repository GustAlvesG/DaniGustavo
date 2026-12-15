/*
 * Rotas por hash (#/convites/12). O servidor só entrega o index.html; o hash diz a tela e,
 * quando há, o item aberto na gaveta. Abrir/fechar gaveta troca o hash sem rolar a página.
 *
 *   #/                         Início
 *   #/convites[/:id]           Convites (id abre a gaveta)
 *   #/presentes[/:id]          Presentes
 *   #/pedidos[/:publicId]      Pedidos
 *   #/recados[/:id]            Recados
 *   #/configuracoes[/:secao]   Configurações
 *
 * Hashes antigos (#/convites/novo, /:id/editar, /importar, /qr?ids=, /listas/:tipo, #/lembretes,
 * #/conta) viram a tela nova + um modal (redirecionarLegado).
 */
import { useSyncExternalStore } from "react";

export type Tela = "inicio" | "convites" | "presentes" | "pedidos" | "recados" | "configuracoes";

export const TELAS: readonly Tela[] = [
  "inicio",
  "convites",
  "presentes",
  "pedidos",
  "recados",
  "configuracoes",
];

export const ROTULO_TELA: Record<Tela, string> = {
  inicio: "Início",
  convites: "Convites",
  presentes: "Presentes",
  pedidos: "Pedidos",
  recados: "Recados",
  configuracoes: "Configurações",
};

export type TipoLista = "buffet" | "cerimonial" | "portaria";

/** Modais que qualquer tela (ou a busca global) pode abrir. */
export type ModalGlobal =
  | { tipo: "convite-novo" }
  | { tipo: "convite-editar"; id: number }
  | { tipo: "importar" }
  | { tipo: "qr"; ids: number[] }
  | { tipo: "listas"; lista: TipoLista }
  | { tipo: "lembretes" }
  | { tipo: "conta" };

export interface Rota {
  /** null = hash desconhecido (página não encontrada). */
  tela: Tela | null;
  /** Segundo pedaço do caminho: id do convite/presente/recado, publicId do pedido ou seção. */
  item: string | null;
  /** Parte depois do "?" ("ids=1,2"). */
  busca: URLSearchParams;
  /** Caminho cru, sem "#" ("/convites/12?x=1"). */
  caminho: string;
}

const SEGMENTO: Record<string, Tela> = {
  "": "inicio",
  convites: "convites",
  presentes: "presentes",
  pedidos: "pedidos",
  recados: "recados",
  configuracoes: "configuracoes",
};

/** "#/convites/12?x=1" (ou "/convites/12") → Rota. */
export function lerRota(hash: string): Rota {
  const caminho = hash.replace(/^#/, "") || "/";
  const [rota = "", query = ""] = caminho.split("?");
  const partes = rota.split("/").filter(Boolean).map(decodeURIComponent);
  const [secao = "", item = null, ...resto] = partes;
  const tela = SEGMENTO[secao] ?? null;
  const valida = tela !== null && resto.length === 0 && !(tela === "inicio" && item !== null);
  return {
    tela: valida ? tela : null,
    item: valida ? item : null,
    busca: new URLSearchParams(query),
    caminho,
  };
}

/** Caminho (sem "#") de uma tela, com item opcional: hrefDe("convites", 12) → "/convites/12". */
export function caminhoDe(tela: Tela, item?: string | number | null): string {
  const base = tela === "inicio" ? "/" : `/${tela}`;
  return item === null || item === undefined || item === ""
    ? base
    : `${base}/${encodeURIComponent(String(item))}`;
}

/** Para `<a href>`: "#/convites/12". */
export const hrefDe = (tela: Tela, item?: string | number | null) => `#${caminhoDe(tela, item)}`;

const TIPOS_LISTA: readonly TipoLista[] = ["buffet", "cerimonial", "portaria"];

/**
 * Hash antigo → caminho novo + modal a abrir. null quando o hash já é do formato novo.
 * Ex.: "/convites/12/editar" → { caminho: "/convites/12", modal: { tipo: "convite-editar", id: 12 } }.
 */
export function redirecionarLegado(hash: string): { caminho: string; modal: ModalGlobal } | null {
  const caminho = hash.replace(/^#/, "") || "/";
  const [rota = "", query = ""] = caminho.split("?");
  const p = rota.split("/").filter(Boolean);
  if (p[0] === "lembretes" && p.length === 1) return { caminho: "/", modal: { tipo: "lembretes" } };
  if (p[0] === "conta" && p.length === 1) return { caminho: "/", modal: { tipo: "conta" } };
  if (p[0] !== "convites") return null;
  if (p[1] === "novo" && p.length === 2)
    return { caminho: "/convites", modal: { tipo: "convite-novo" } };
  if (p[1] === "importar" && p.length === 2)
    return { caminho: "/convites", modal: { tipo: "importar" } };
  if (p[1] === "qr" && p.length === 2) {
    const ids = (new URLSearchParams(query).get("ids") ?? "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    return { caminho: "/convites", modal: { tipo: "qr", ids } };
  }
  if (p[1] === "listas" && p.length <= 3) {
    const lista = TIPOS_LISTA.find((t) => t === p[2]) ?? "buffet";
    return { caminho: "/convites", modal: { tipo: "listas", lista } };
  }
  if (p[1] && /^\d+$/.test(p[1]) && p[2] === "editar" && p.length === 3) {
    return { caminho: `/convites/${p[1]}`, modal: { tipo: "convite-editar", id: Number(p[1]) } };
  }
  return null;
}

/* ------------------------------------------------------------------------ */
/* Estado do hash para o React                                               */
/* ------------------------------------------------------------------------ */

const EVENTO = "painel:rota";

function assinar(aviso: () => void) {
  window.addEventListener("hashchange", aviso);
  window.addEventListener(EVENTO, aviso);
  return () => {
    window.removeEventListener("hashchange", aviso);
    window.removeEventListener(EVENTO, aviso);
  };
}

const lerHash = () => window.location.hash;

let ultimoHash: string | null = null;
let ultimaRota: Rota = lerRota("");
function rotaAtual(): Rota {
  const h = lerHash();
  if (h !== ultimoHash) {
    ultimoHash = h;
    ultimaRota = lerRota(h);
  }
  return ultimaRota;
}

/** Rota atual; re-renderiza quando o hash muda. Não rola a página (quem decide é a casca). */
export function useRota(): Rota {
  return useSyncExternalStore(assinar, rotaAtual, rotaAtual);
}

/**
 * Vai para um caminho ("/convites/12"). `substituir` troca a entrada do histórico em vez de
 * empilhar (bom para Anterior/Próximo da gaveta, que não devem encher o botão Voltar).
 */
export function navegar(caminho: string, opcoes: { substituir?: boolean } = {}) {
  const alvo = `#${caminho.startsWith("/") ? caminho : `/${caminho}`}`;
  if (alvo === window.location.hash) return;
  if (opcoes.substituir) {
    // replaceState não dispara hashchange: avisamos na mão.
    history.replaceState(history.state, "", alvo);
    window.dispatchEvent(new Event(EVENTO));
  } else {
    window.location.hash = alvo;
  }
}

/** Abre o item na gaveta da tela atual. */
export const abrirItem = (tela: Tela, item: string | number, opcoes?: { substituir?: boolean }) =>
  navegar(caminhoDe(tela, item), opcoes);

/** Fecha a gaveta: volta para a lista da tela, sem rolar. */
export const fecharItem = (tela: Tela) => navegar(caminhoDe(tela));

/**
 * Chave que, quando muda, leva a página ao topo: só a troca de tela (abrir/fechar gaveta mantém
 * a posição da lista).
 */
export const chaveDeRolagem = (rota: Rota) => rota.tela ?? rota.caminho;
