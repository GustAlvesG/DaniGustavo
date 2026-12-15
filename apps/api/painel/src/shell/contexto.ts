import { createContext, useContext } from "react";
import type { ModalGlobal } from "../router.ts";

export interface Usuario {
  name: string;
  email: string;
}

/** O que a casca oferece às telas: busca global, conta e modais globais. */
export interface ContextoCasca {
  usuario: Usuario;
  abrirBusca: () => void;
  abrirConta: () => void;
  /** Abre um modal global (novo convite, lembretes, listas...). Ver App.tsx. */
  abrirModal: (m: ModalGlobal) => void;
  sair: () => Promise<void>;
}

export const Casca = createContext<ContextoCasca | null>(null);

export function useCasca(): ContextoCasca {
  const c = useContext(Casca);
  if (!c) throw new Error("useCasca fora da <Shell>.");
  return c;
}
