/*
 * Ícones SVG de traço 1.6 (os mesmos do protótipo). Decorativos por padrão (aria-hidden);
 * quem precisa de nome acessível põe o aria-label no botão, não no ícone.
 */

const PATHS = {
  inicio: ["M3 11l9-7 9 7", "M5 10v10h14V10", "M10 20v-6h4v6"],
  convites: [
    "M3 7l9 6 9-6",
    "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  ],
  presentes: [
    "M4 8h16a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z",
    "M5 12v8h14v-8",
    "M12 8v12",
    "M12 8c-2-4-6-4-6-1.5S9 8 12 8c3 0 6-.5 6-1.5S14 4 12 8z",
  ],
  pedidos: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6M9 12h6M9 16h3"],
  recados: ["M4 5h16v11H9l-5 4z"],
  configuracoes: [
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
    "M12 2v3M12 19v3M4.9 4.9L7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1",
  ],
  menu: ["M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v6H4zM14 15h6v6h-6z"],
  conta: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"],
  sair: ["M9 4H5v16h4", "M16 8l4 4-4 4", "M20 12H10"],
  buscar: ["M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z", "M16 16l4.5 4.5"],
  fechar: ["M6 6l12 12M18 6L6 18"],
  mais: ["M12 5v14M5 12h14"],
  filtros: ["M4 6h16M7 12h10M10 18h4"],
  ordenar: ["M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4"],
  "seta-cima": ["M12 19V5M6 11l6-6 6 6"],
  "seta-baixo": ["M12 5v14M6 13l6 6 6-6"],
  "seta-direita": ["M5 12h14M13 6l6 6-6 6"],
  "seta-esquerda": ["M19 12H5M11 6l-6 6 6 6"],
  "chevron-esquerda": ["M15 6l-6 6 6 6"],
  "chevron-direita": ["M9 6l6 6-6 6"],
  "chevron-baixo": ["M6 9l6 6 6-6"],
  check: ["M5 12l5 5 9-10"],
  editar: ["M4 20h4L19 9l-4-4L4 16z"],
  excluir: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"],
  link: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1",
    "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  copiar: ["M9 9h11v11H9z", "M5 15H4V4h11v1"],
  whatsapp: ["M4 20l1.3-3.8A8 8 0 1 1 8.2 19z", "M9 9.5c.3 2 1.6 3.4 3.6 4l1-1 1.9.8"],
  qr: ["M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z", "M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2"],
  imprimir: ["M7 9V3h10v6", "M7 14h10v7H7z", "M5 9h14a2 2 0 0 1 2 2v5h-4M7 16H3v-5a2 2 0 0 1 2-2"],
  baixar: ["M12 4v12M7 11l5 5 5-5M4 20h16"],
  enviar: ["M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"],
  email: ["M3 7l9 6 9-6", "M3 5h18v14H3z"],
  sino: ["M6 16V11a6 6 0 0 1 12 0v5l2 2H4z", "M10 20a2 2 0 0 0 4 0"],
  lista: ["M9 6h11M9 12h11M9 18h11", "M4 6h.01M4 12h.01M4 18h.01"],
  olho: ["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"],
  "olho-fechado": [
    "M3 3l18 18",
    "M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.5M6.5 7.5C3.8 9.3 2 12 2 12s4 7 10 7c1.6 0 3-.4 4.3-1",
  ],
  relogio: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 7v5l3 2"],
  calendario: ["M4 6h16v14H4z", "M4 10h16M8 3v4M16 3v4"],
  dinheiro: ["M3 7h18v10H3z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"],
  reembolso: ["M4 12a8 8 0 1 0 3-6.2", "M4 4v4h4"],
  atualizar: ["M20 12a8 8 0 1 1-2.3-5.7", "M20 4v4h-4"],
  pessoas: [
    "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
    "M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5",
    "M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14.8c1.8.7 3 2.4 3.5 5.2",
  ],
  importar: ["M12 4v11M7 10l5 5 5-5", "M4 15v5h16v-5"],
  "mais-acoes": [],
  info: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 11v5M12 8h.01"],
  alerta: ["M12 3l10 18H2z", "M12 10v4M12 17h.01"],
  foto: ["M4 6h16v13H4z", "M4 16l5-5 4 4 2-2 5 5", "M15.5 9.5h.01"],
  arrastar: ["M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"],
  coracao: ["M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"],
  cadeado: ["M6 11h12v9H6z", "M8 11V8a4 4 0 0 1 8 0v3"],
} as const;

export type IconName = keyof typeof PATHS;

type Size = 14 | 16 | 18 | 20 | 40;

export function Icon({
  name,
  size = 18,
  className,
  title,
}: {
  name: IconName;
  size?: Size;
  className?: string;
  /** Só quando o ícone sozinho carrega significado (raro): vira role="img" com nome. */
  title?: string;
}) {
  const cls = `ico${size === 18 ? "" : ` ico--${size}`}${className ? ` ${className}` : ""}`;
  const a11y = title
    ? ({ role: "img", "aria-label": title } as const)
    : ({ "aria-hidden": true } as const);
  if (name === "mais-acoes") {
    // Três pontos cheios (menu da linha).
    return (
      <svg
        className={cls}
        viewBox="0 0 24 24"
        {...a11y}
        style={{ fill: "currentColor", stroke: "none" }}
      >
        <circle cx="5" cy="12" r="1.6" />
        <circle cx="12" cy="12" r="1.6" />
        <circle cx="19" cy="12" r="1.6" />
      </svg>
    );
  }
  return (
    <svg className={cls} viewBox="0 0 24 24" {...a11y} focusable="false">
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
