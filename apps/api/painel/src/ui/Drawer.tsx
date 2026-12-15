/*
 * Gaveta de detalhes: <dialog> modal preso à direita (min(560px, 100%); tela toda no celular).
 * Cabeçalho com título Cormorant + linha de chips, abas internas opcionais, corpo com rolagem
 * própria e rodapé fixo com ações + Anterior/Próximo. Editar acontece dentro dela.
 *
 * A gaveta não mexe no hash: a tela abre com abrirItem(tela, id) e fecha com fecharItem(tela)
 * (router.ts), e passa `open={rota.item !== null}`.
 */
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { Icon } from "./Icon.tsx";
import { BotaoFechar, useDialogo } from "./Modal.tsx";

export interface Aba<T extends string = string> {
  id: T;
  label: string;
}

export function Drawer<T extends string = string>({
  open,
  onClose,
  title,
  subtitle,
  tabs,
  tab,
  onTabChange,
  footer,
  children,
  onPrev,
  onNext,
  position,
  label,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Linha abaixo do título: chip de situação, lado, código... */
  subtitle?: ReactNode;
  tabs?: readonly Aba<T>[];
  tab?: T;
  onTabChange?: (tab: T) => void;
  /** Ações do rodapé, à esquerda (ex.: "Excluir convite"). */
  footer?: ReactNode;
  children: ReactNode;
  /** Anterior/Próximo na lista filtrada; sem a função o botão fica desligado. */
  onPrev?: (() => void) | null;
  onNext?: (() => void) | null;
  /** "3 de 18". */
  position?: string;
  /** Nome acessível quando o título não é texto simples. */
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const abasId = useId();
  const handlers = useDialogo(ref, open, onClose);
  const temNav = onPrev !== undefined || onNext !== undefined;
  const temAbas = Boolean(tabs?.length && tab !== undefined && onTabChange);

  function teclaAbas(e: KeyboardEvent<HTMLDivElement>) {
    if (!tabs || !onTabChange || tab === undefined) return;
    const i = tabs.findIndex((t) => t.id === tab);
    let j = -1;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j < 0) return;
    e.preventDefault();
    onTabChange(tabs[j]!.id);
    document.getElementById(`${abasId}-${tabs[j]!.id}`)?.focus();
  }

  return (
    <dialog
      ref={ref}
      className={`gaveta${temAbas ? "" : " gaveta--sem-abas"}`}
      aria-labelledby={label ? undefined : tituloId}
      aria-label={label}
      {...handlers}
    >
      {open && (
        <>
          <div className="gaveta__cab">
            <div className="gaveta__titulos">
              <h2 className="titulo-modal" id={tituloId}>
                {title}
              </h2>
              {subtitle && <div className="gaveta__sub">{subtitle}</div>}
            </div>
            <BotaoFechar onClick={onClose} />
          </div>
          {temAbas && (
            <div className="abas" role="tablist" aria-labelledby={tituloId} onKeyDown={teclaAbas}>
              {tabs!.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  className="abas__aba"
                  id={`${abasId}-${t.id}`}
                  aria-selected={t.id === tab}
                  aria-controls={`${abasId}-painel`}
                  tabIndex={t.id === tab ? 0 : -1}
                  onClick={() => onTabChange!(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <div
            className="gaveta__corpo"
            id={`${abasId}-painel`}
            role={temAbas ? "tabpanel" : undefined}
            aria-labelledby={temAbas ? `${abasId}-${tab}` : undefined}
          >
            {children}
          </div>
          {(footer || temNav) && (
            <div className="gaveta__rodape">
              {footer}
              {temNav && (
                <>
                  <span className="gaveta__pos">{position}</span>
                  <button
                    type="button"
                    className="btn"
                    onClick={onPrev ?? undefined}
                    disabled={!onPrev}
                  >
                    <Icon name="chevron-esquerda" size={16} />
                    Anterior
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={onNext ?? undefined}
                    disabled={!onNext}
                  >
                    Próximo
                    <Icon name="chevron-direita" size={16} />
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
