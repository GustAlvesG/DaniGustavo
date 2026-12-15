import type { ReactNode } from "react";

/** Tons da SPEC: ok (verde), aviso (âmbar), erro (vinho), info (azul), neutro (cinza). */
export type Tom = "ok" | "aviso" | "erro" | "info" | "neutro";

/** Etiqueta de situação: 12px, pílula, bolinha da cor do texto antes. */
export function Chip({
  tom = "neutro",
  children,
  semBolinha,
  className,
  title,
}: {
  tom?: Tom;
  children: ReactNode;
  semBolinha?: boolean;
  className?: string;
  title?: string;
}) {
  const cls = [
    "chip",
    tom === "neutro" ? "" : `chip--${tom}`,
    semBolinha ? "chip--sem-bolinha" : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} title={title}>
      {children}
    </span>
  );
}

/** Marcador pequeno ao lado de um nome ("criança", "acompanhante"). */
export function Marca({ children, neutra }: { children: ReactNode; neutra?: boolean }) {
  return <span className={`marca${neutra ? " marca--neutra" : ""}`}>{children}</span>;
}
