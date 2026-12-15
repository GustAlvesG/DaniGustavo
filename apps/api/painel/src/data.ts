/*
 * Cache dos dados do painel, em módulo (um por aba do navegador). Cada chave busca uma rota de
 * /api/admin uma vez e é compartilhada por todas as telas, gavetas, menu e busca global.
 * `useSyncExternalStore` é o jeito oficial do React de ler um estado de fora dele (aqui, este
 * módulo) e re-renderizar quem usa quando ele muda.
 *
 * Depois de salvar algo: `invalidar("invitations", "dashboard")` busca de novo o que está em uso
 * (quem não está em tela só fica marcado como velho e busca quando alguém pedir).
 */
import { useCallback, useEffect, useSyncExternalStore } from "react";
import type {
  AdminActivity,
  AdminGift,
  AdminInvitation,
  AdminMessage,
  AdminOrdersResponse,
  AdminSettingsResponse,
  DashboardData,
  GiftCategory,
} from "@casamento/shared";
import { api, errorMessage } from "./api.ts";

export interface Dados {
  invitations: { invitations: AdminInvitation[]; total: number };
  gifts: { gifts: AdminGift[]; categories: GiftCategory[] };
  orders: AdminOrdersResponse;
  messages: { messages: AdminMessage[] };
  dashboard: DashboardData;
  settings: AdminSettingsResponse;
  activity: { activity: AdminActivity[] };
}

export type Chave = keyof Dados;

const ROTA: Record<Chave, string> = {
  invitations: "/invitations",
  gifts: "/gifts",
  orders: "/orders",
  messages: "/messages",
  dashboard: "/dashboard",
  settings: "/settings",
  activity: "/activity?limit=40",
};

export interface Estado<T> {
  data: T | null;
  /** Mensagem pt-BR do último erro (os dados antigos continuam em `data`). */
  error: string | null;
  /** Buscando agora (primeira vez ou de novo). */
  loading: boolean;
  /** Quando os dados chegaram (ms), ou null. */
  updatedAt: number | null;
}

interface Entrada {
  estado: Estado<unknown>;
  velho: boolean;
  pedido: Promise<unknown> | null;
  ouvintes: Set<() => void>;
  /** Conta as buscas: resposta de uma busca antiga não sobrescreve a mais nova. */
  geracao: number;
}

const INICIAL: Estado<unknown> = { data: null, error: null, loading: false, updatedAt: null };
const cache = new Map<Chave, Entrada>();

function entrada(chave: Chave): Entrada {
  let e = cache.get(chave);
  if (!e) {
    e = { estado: INICIAL, velho: true, pedido: null, ouvintes: new Set(), geracao: 0 };
    cache.set(chave, e);
  }
  return e;
}

function mudar(chave: Chave, parcial: Partial<Estado<unknown>>) {
  const e = entrada(chave);
  e.estado = { ...e.estado, ...parcial };
  for (const f of e.ouvintes) f();
}

/** Busca (ou reaproveita a busca em andamento) e devolve os dados. */
export function carregar<K extends Chave>(chave: K): Promise<Dados[K]> {
  const e = entrada(chave);
  if (e.pedido) return e.pedido as Promise<Dados[K]>;
  const geracao = ++e.geracao;
  mudar(chave, { loading: true });
  const pedido = api<Dados[K]>(ROTA[chave])
    .then((data) => {
      if (geracao === e.geracao) {
        e.velho = false;
        mudar(chave, { data, error: null, loading: false, updatedAt: Date.now() });
      }
      return data;
    })
    .catch((err: unknown) => {
      if (geracao === e.geracao) {
        // Não tenta de novo sozinho (evita repetir sem fim); "Tentar de novo" chama recarregar.
        e.velho = false;
        mudar(chave, { error: errorMessage(err), loading: false });
      }
      throw err;
    })
    .finally(() => {
      if (e.pedido === pedido) e.pedido = null;
    });
  e.pedido = pedido;
  return pedido;
}

/** Marca como velho e busca de novo o que está em uso. */
export function invalidar(...chaves: Chave[]) {
  for (const chave of chaves) {
    const e = entrada(chave);
    e.velho = true;
    e.pedido = null;
    e.geracao++;
    if (e.ouvintes.size) carregar(chave).catch(() => {});
  }
}

/** Invalida tudo (ex.: depois de sair do painel). */
export function limparTudo() {
  for (const [chave, e] of cache) {
    e.geracao++;
    e.pedido = null;
    e.velho = true;
    mudar(chave, INICIAL);
  }
}

/**
 * Atualização otimista: troca os dados em cache na hora (ex.: aprovar recado) e devolve uma
 * função que desfaz. Depois de salvar, chame `invalidar` para confirmar com o servidor.
 */
export function definir<K extends Chave>(
  chave: K,
  atualizar: (atual: Dados[K]) => Dados[K],
): () => void {
  const e = entrada(chave);
  const antes = e.estado.data as Dados[K] | null;
  if (antes === null) return () => {};
  mudar(chave, { data: atualizar(antes) });
  return () => mudar(chave, { data: antes });
}

/** Lê o que está em cache agora (sem buscar). */
export const ler = <K extends Chave>(chave: K) => entrada(chave).estado as Estado<Dados[K]>;

/**
 * Dados de uma chave; busca na primeira vez e quando estiverem velhos. `recarregar` força a busca.
 * Passe `ativo = false` para só assinar sem buscar (ex.: busca global fechada).
 */
export function useDados<K extends Chave>(
  chave: K,
  ativo = true,
): Estado<Dados[K]> & { recarregar: () => void } {
  const assinar = useCallback(
    (aviso: () => void) => {
      const e = entrada(chave);
      e.ouvintes.add(aviso);
      return () => {
        e.ouvintes.delete(aviso);
      };
    },
    [chave],
  );
  const foto = useCallback(() => entrada(chave).estado as Estado<Dados[K]>, [chave]);
  const estado = useSyncExternalStore(assinar, foto, foto);

  useEffect(() => {
    if (!ativo) return;
    const e = entrada(chave);
    if (e.velho && !e.pedido) carregar(chave).catch(() => {});
  }, [chave, ativo, estado]);

  const recarregar = useCallback(() => invalidar(chave), [chave]);
  return { ...estado, recarregar };
}
