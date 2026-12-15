/*
 * Avisos (toast) no canto inferior direito: marinho, ✓, texto, ação opcional ("Desfazer",
 * "Copiar link") e ×. Somem sozinhos (~6 s; erro 8 s; parados enquanto o mouse está em cima).
 *
 * A região usa popover="manual" para ficar na camada do topo, por cima de modais e gavetas
 * (um <dialog> aberto com showModal cobre qualquer z-index). Cada aviso novo a traz para frente.
 * Com um diálogo modal aberto, o resto da página fica inerte (não recebe clique): por isso a
 * região é renderizada DENTRO do diálogo do topo (portal), e a ação ("Desfazer") continua
 * clicável com gaveta ou modal aberto.
 *
 *   const toast = useToast();
 *   toast("Link copiado.");
 *   toast("Recado ocultado.", { acao: { rotulo: "Desfazer", onClick: desfazer } });
 *   toast("Não foi possível salvar.", { tipo: "erro" });
 *   toast("Salvo.", "ok")   // assinatura antiga do ui.tsx (kind "ok" | "error") continua valendo
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon.tsx";

export interface OpcoesToast {
  tipo?: "ok" | "erro";
  acao?: { rotulo: string; onClick: () => void };
  /** Em ms. Padrão 6000 (erro 8000). */
  duracao?: number;
}

type Legado = "ok" | "error";
export type ToastFn = (mensagem: string, opcoes?: OpcoesToast | Legado) => void;

interface Aviso {
  id: number;
  mensagem: string;
  tipo: "ok" | "erro";
  acao?: OpcoesToast["acao"];
  duracao: number;
}

const Contexto = createContext<ToastFn>(() => {});

export const useToast = () => useContext(Contexto);

/**
 * Onde a região de avisos deve morar: o último <dialog> modal aberto (pilha na ordem em que
 * abriram) ou o <body>. Acompanha aberturas e fechamentos por MutationObserver.
 */
function useAlvoDosAvisos(): HTMLElement {
  const [alvo, setAlvo] = useState<HTMLElement>(() => document.body);
  useEffect(() => {
    const pilha: HTMLDialogElement[] = [];
    const ehModal = (d: HTMLDialogElement) => {
      try {
        return d.isConnected && d.open && d.matches(":modal");
      } catch {
        return d.isConnected && d.open;
      }
    };
    const atualizar = () => {
      for (let i = pilha.length - 1; i >= 0; i--) if (!ehModal(pilha[i]!)) pilha.splice(i, 1);
      for (const d of document.querySelectorAll<HTMLDialogElement>("dialog[open]"))
        if (!pilha.includes(d) && ehModal(d)) pilha.push(d);
      setAlvo(pilha.at(-1) ?? document.body);
    };
    atualizar();
    const obs = new MutationObserver(atualizar);
    obs.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => obs.disconnect();
  }, []);
  return alvo;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const proximo = useRef(0);
  const regiao = useRef<HTMLDivElement>(null);

  const tirar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), []);

  const mostrar = useCallback<ToastFn>((mensagem, opcoes) => {
    const o: OpcoesToast =
      opcoes === "error" ? { tipo: "erro" } : opcoes === "ok" || opcoes === undefined ? {} : opcoes;
    const tipo = o.tipo ?? "ok";
    const id = ++proximo.current;
    // Até 3 na tela; o mais antigo sai.
    setAvisos((a) => [
      ...a.slice(-2),
      { id, mensagem, tipo, acao: o.acao, duracao: o.duracao ?? (tipo === "erro" ? 8000 : 6000) },
    ]);
  }, []);

  const alvo = useAlvoDosAvisos();

  // Traz a região para a frente a cada aviso novo (fica acima do último diálogo aberto) e
  // quando ela muda de diálogo.
  const ultimo = avisos.at(-1)?.id;
  useEffect(() => {
    const r = regiao.current;
    if (!r || typeof r.showPopover !== "function") return;
    try {
      if (r.matches(":popover-open")) r.hidePopover();
      if (ultimo !== undefined) r.showPopover();
    } catch {
      // Navegador sem popover: a região fica como position:fixed comum.
    }
  }, [ultimo, alvo]);

  return (
    <Contexto.Provider value={mostrar}>
      {children}
      {createPortal(
        <div ref={regiao} className="avisos" popover="manual" role="region" aria-label="Avisos">
          <div role="status" aria-live="polite" style={{ display: "contents" }}>
            {avisos.map((a) => (
              <ItemAviso key={a.id} aviso={a} tirar={tirar} />
            ))}
          </div>
        </div>,
        alvo,
      )}
    </Contexto.Provider>
  );
}

function ItemAviso({ aviso, tirar }: { aviso: Aviso; tirar: (id: number) => void }) {
  const [parado, setParado] = useState(false);
  const onFechar = () => tirar(aviso.id);
  useEffect(() => {
    if (parado) return;
    const t = setTimeout(() => tirar(aviso.id), aviso.duracao);
    return () => clearTimeout(t);
  }, [parado, aviso.id, aviso.duracao, tirar]);

  return (
    <div
      className={`aviso${aviso.tipo === "erro" ? " aviso--erro" : ""}`}
      onMouseEnter={() => setParado(true)}
      onMouseLeave={() => setParado(false)}
      onFocus={() => setParado(true)}
      onBlur={() => setParado(false)}
    >
      <span className="aviso__icone">
        <Icon name={aviso.tipo === "erro" ? "alerta" : "check"} />
      </span>
      <span className="aviso__texto">{aviso.mensagem}</span>
      {aviso.acao && (
        <button
          type="button"
          className="aviso__acao"
          onClick={() => {
            aviso.acao!.onClick();
            onFechar();
          }}
        >
          {aviso.acao.rotulo}
        </button>
      )}
      <button type="button" className="aviso__fechar" aria-label="Fechar aviso" onClick={onFechar}>
        <Icon name="fechar" size={16} />
      </button>
    </div>
  );
}
