/*
 * Estado dos lembretes (GET /reminders) em módulo, para o Início (chip "Lembretes automáticos
 * ligados") e o modal de lembretes enxergarem o mesmo dado: salvar no modal atualiza o chip.
 */
import type { ReminderStatus } from "@casamento/shared";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api, errorMessage } from "../api.ts";

interface Estado {
  status: ReminderStatus | null;
  error: string | null;
  loading: boolean;
}

let estado: Estado = { status: null, error: null, loading: false };
let velho = true;
const ouvintes = new Set<() => void>();

function mudar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  for (const f of ouvintes) f();
}

export async function carregarLembretes(): Promise<void> {
  mudar({ loading: true });
  try {
    const status = await api<ReminderStatus>("/reminders");
    velho = false;
    mudar({ status, error: null, loading: false });
  } catch (err) {
    velho = false;
    mudar({ error: errorMessage(err), loading: false });
  }
}

/** Troca o status em cache (resposta de PUT /reminders ou de POST /reminders/send). */
export function definirLembretes(status: ReminderStatus) {
  velho = false;
  mudar({ status, error: null });
}

export function useLembretes(ativo = true) {
  const assinar = useCallback((f: () => void) => {
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  const e = useSyncExternalStore(
    assinar,
    () => estado,
    () => estado,
  );
  useEffect(() => {
    if (ativo && velho && !estado.loading) void carregarLembretes();
  }, [ativo]);
  return { ...e, recarregar: carregarLembretes };
}

/** Pede busca nova na próxima vez que alguém usar (ex.: depois de importar convidados). */
export function invalidarLembretes() {
  velho = true;
}
