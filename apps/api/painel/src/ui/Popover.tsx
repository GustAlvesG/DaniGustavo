/*
 * Popover ancorado num botão (filtros, ordenar, menu "⋯" da linha). Abre abaixo do botão (ou
 * acima, se não couber), fecha com Esc (devolvendo o foco ao botão), clique fora ou Tab para fora.
 * Com role="menu", as setas andam pelos itens (MenuItem).
 *
 * Fica em position: fixed, calculado pelo botão e preso à janela: não é cortado por caixas que
 * rolam de lado (tabelas) nem sai da tela no celular.
 */
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Icon, type IconName } from "./Icon.tsx";

export function Popover({
  button,
  buttonClassName = "btn",
  ariaLabel,
  label,
  role = "dialog",
  align = "direita",
  width,
  folgado,
  open: openProp,
  onOpenChange,
  children,
}: {
  /** Conteúdo do botão (ícone + texto). */
  button: ReactNode;
  buttonClassName?: string;
  /** Nome do botão quando ele só tem ícone. */
  ariaLabel?: string;
  /** Nome do painel (aria-label). */
  label: string;
  role?: "dialog" | "menu";
  /** Lado do botão onde o painel se alinha. */
  align?: "direita" | "esquerda";
  /** Largura do painel (CSS), ex.: "min(360px, calc(100vw - 32px))". */
  width?: string;
  /** Padding maior (14px 16px), para formulários de filtro. */
  folgado?: boolean;
  /** Controle externo (opcional). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Conteúdo ou função que recebe `fechar`. */
  children: ReactNode | ((fechar: () => void) => ReactNode);
}) {
  const [openLocal, setOpenLocal] = useState(false);
  const open = openProp ?? openLocal;
  const ancora = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const painel = useRef<HTMLDivElement>(null);
  const id = useId();

  const mudar = useCallback(
    (v: boolean) => {
      if (openProp === undefined) setOpenLocal(v);
      onOpenChange?.(v);
    },
    [openProp, onOpenChange],
  );
  const fechar = useCallback(
    (devolverFoco = true) => {
      mudar(false);
      if (devolverFoco) botao.current?.focus();
    },
    [mudar],
  );

  // Ao abrir: foco no primeiro item (menu) ou no primeiro controle (diálogo).
  useEffect(() => {
    if (!open) return;
    const p = painel.current;
    const alvo = p?.querySelector<HTMLElement>(
      role === "menu"
        ? '[role^="menuitem"]:not([disabled])'
        : 'input, select, textarea, button:not([disabled]), [tabindex="0"]',
    );
    alvo?.focus();
  }, [open, role]);

  // Posição: alinhado ao lado pedido do botão, dentro da janela (margem de 8px).
  useLayoutEffect(() => {
    if (!open) return;
    const posicionar = () => {
      const p = painel.current;
      const b = botao.current;
      if (!p || !b) return;
      // Dentro de um <dialog> com transform, o "fixed" é relativo a ele: mede a origem real.
      p.style.left = "0px";
      p.style.top = "0px";
      const origem = p.getBoundingClientRect();
      const r = b.getBoundingClientRect();
      const larg = p.offsetWidth;
      const alt = p.offsetHeight;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const m = 8;
      const x = Math.max(m, Math.min(align === "direita" ? r.right - larg : r.left, vw - larg - m));
      let y = r.bottom + 6;
      if (y + alt > vh - m && r.top - 6 - alt >= m) y = r.top - 6 - alt;
      p.style.left = `${x - origem.left}px`;
      p.style.top = `${y - origem.top}px`;
    };
    posicionar();
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", posicionar, true);
    const obs = new ResizeObserver(posicionar);
    if (painel.current) obs.observe(painel.current);
    return () => {
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", posicionar, true);
      obs.disconnect();
    };
  }, [open, align]);

  // Clique fora fecha (sem roubar o foco de onde a pessoa clicou).
  useEffect(() => {
    if (!open) return;
    const fora = (e: PointerEvent) => {
      if (!ancora.current?.contains(e.target as Node)) fechar(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [open, fechar]);

  function tecla(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      // Não deixa o Esc fechar também a gaveta/modal por baixo.
      e.preventDefault();
      e.stopPropagation();
      fechar();
      return;
    }
    if (role !== "menu") return;
    const itens = Array.from(
      painel.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? [],
    );
    const i = itens.indexOf(document.activeElement as HTMLElement);
    let j = -1;
    if (e.key === "ArrowDown") j = (i + 1) % itens.length;
    else if (e.key === "ArrowUp") j = (i - 1 + itens.length) % itens.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = itens.length - 1;
    else if (e.key === "Tab") fechar(false);
    if (j >= 0 && itens[j]) {
      e.preventDefault();
      itens[j].focus();
    }
  }

  return (
    <div
      className="pop-ancora"
      ref={ancora}
      onBlur={(e) => {
        // Tab para fora do popover fecha. (Clique no texto de uma opção leva o foco ao próprio
        // painel, que tem tabIndex=-1, e não fecha.)
        if (open && !ancora.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget)
          fechar(false);
      }}
    >
      <button
        ref={botao}
        type="button"
        className={buttonClassName}
        aria-label={ariaLabel}
        aria-haspopup={role === "menu" ? "menu" : "dialog"}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => mudar(!open)}
      >
        {button}
      </button>
      {open && (
        <div
          ref={painel}
          id={id}
          className={`pop pop--${align}${folgado ? " pop--folgado" : ""}`}
          role={role}
          aria-label={label}
          tabIndex={-1}
          style={width ? { width } : undefined}
          onKeyDown={tecla}
        >
          {typeof children === "function" ? children(() => fechar()) : children}
        </div>
      )}
    </div>
  );
}

/** Item de menu (role=menuitem); `perigo` em vinho; `checked` vira menuitemradio com ✓. */
export function MenuItem({
  children,
  onClick,
  icon,
  perigo,
  checked,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  icon?: IconName;
  perigo?: boolean;
  /** Definido (true/false) = item de escolha única. */
  checked?: boolean;
  disabled?: boolean;
}) {
  const radio = checked !== undefined;
  return (
    <button
      type="button"
      role={radio ? "menuitemradio" : "menuitem"}
      aria-checked={radio ? checked : undefined}
      className={`menu__item${perigo ? " menu__item--perigo" : ""}`}
      onClick={onClick}
      disabled={disabled}
      tabIndex={-1}
    >
      {icon && <Icon name={icon} />}
      <span style={{ flex: 1 }}>{children}</span>
      {checked && (
        <span className="menu__marca">
          <Icon name="check" size={14} />
        </span>
      )}
    </button>
  );
}

export function MenuSeparador() {
  return <hr className="menu__sep" role="separator" />;
}
