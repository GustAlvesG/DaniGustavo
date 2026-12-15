/*
 * Modal com <dialog> nativo: showModal() prende o foco dentro, deixa o resto da página inerte e
 * fecha com Esc sozinho. Clique no véu fecha (dá para desligar). Ao fechar, o foco volta para
 * quem abriu (o navegador faz isso).
 */
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { Icon } from "./Icon.tsx";

/**
 * Liga um <dialog> ao `open` do React. Devolve os handlers de fechar (Esc e clique no véu) que
 * ignoram eventos vindos de um diálogo filho (eles sobem pela árvore do React). Não use
 * <form method="dialog">: quem fecha é sempre o estado do React.
 */
export function useDialogo(
  ref: RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void,
  opcoes: { fecharNoVeu?: boolean } = {},
) {
  const { fecharNoVeu = true } = opcoes;
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // O autoFocus do React roda antes do showModal; marque o campo com data-autofocus.
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && d.open) d.close();
  }, [open, ref]);

  // Fecha se o componente sumir com o diálogo aberto (o <dialog> some junto, mas o foco não volta).
  useEffect(() => {
    const d = ref.current;
    return () => {
      if (d?.open) d.close();
    };
  }, [ref]);

  // Clique no véu: o alvo é o próprio <dialog> (o conteúdo fica num filho que o preenche).
  const inicioNoVeu = useRef(false);
  return {
    onCancel: (e: React.SyntheticEvent<HTMLDialogElement>) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      onCloseRef.current();
    },
    onPointerDown: (e: React.PointerEvent<HTMLDialogElement>) => {
      inicioNoVeu.current = e.target === e.currentTarget;
    },
    onClick: (e: React.MouseEvent<HTMLDialogElement>) => {
      // Só fecha se o clique começou e terminou no véu (arrastar seleção de texto não fecha).
      if (fecharNoVeu && inicioNoVeu.current && e.target === e.currentTarget) onCloseRef.current();
      inicioNoVeu.current = false;
    },
  };
}

export type TamanhoModal = "p" | "m" | "g" | "gg";

export function BotaoFechar({
  onClick,
  label = "Fechar",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      className="btn btn--fantasma btn--icone"
      aria-label={label}
      onClick={onClick}
    >
      <Icon name="fechar" />
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "m",
  footer,
  children,
  alert,
  fecharNoVeu = true,
  ocultarFechar,
  className,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Frase curta abaixo do título. */
  description?: ReactNode;
  /** p = 440px (confirmação), m = 640px (padrão), g = 720px, gg = 820px. */
  size?: TamanhoModal;
  /** Botões do rodapé (Cancelar à esquerda do principal). */
  footer?: ReactNode;
  children?: ReactNode;
  /** role="alertdialog" (confirmação destrutiva). */
  alert?: boolean;
  fecharNoVeu?: boolean;
  ocultarFechar?: boolean;
  className?: string;
  /** Se passado, corpo + rodapé viram um <form> (Enter envia; o botão principal usa type="submit"). */
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const descId = useId();
  const handlers = useDialogo(ref, open, onClose, { fecharNoVeu });

  const miolo = (
    <>
      {children !== undefined && <div className="janela__corpo">{children}</div>}
      {footer && <div className="janela__rodape">{footer}</div>}
    </>
  );

  return (
    <dialog
      ref={ref}
      className={`janela janela--${size}${className ? ` ${className}` : ""}`}
      role={alert ? "alertdialog" : undefined}
      aria-labelledby={tituloId}
      aria-describedby={description ? descId : undefined}
      {...handlers}
    >
      {open && (
        <>
          <div className="janela__cab">
            <div className="janela__titulos">
              <h2 className="titulo-modal" id={tituloId}>
                {title}
              </h2>
              {description && (
                <div className="janela__desc" id={descId}>
                  {description}
                </div>
              )}
            </div>
            {!ocultarFechar && <BotaoFechar onClick={onClose} />}
          </div>
          {onSubmit ? (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                onSubmit(e);
              }}
            >
              {miolo}
            </form>
          ) : (
            miolo
          )}
        </>
      )}
    </dialog>
  );
}

/**
 * Confirmação (modal pequeno). Destrutiva: `danger` deixa o botão vinho e o texto explica a
 * consequência ("O link deixa de funcionar. Não dá para desfazer.").
 */
export function ConfirmModal({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancelar",
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal
      open={open}
      onClose={busy ? () => {} : onCancel}
      title={title}
      description={children}
      size="p"
      alert
      ocultarFechar
      footer={
        <>
          <button type="button" className="btn btn--fantasma" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${danger ? "btn--perigo" : "btn--primario"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Aguarde…" : confirmLabel}
          </button>
        </>
      }
    />
  );
}
