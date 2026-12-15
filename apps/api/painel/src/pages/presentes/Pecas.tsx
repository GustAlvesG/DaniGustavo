/* Peças pequenas da tela Presentes: miniatura (foto ou inicial) e barra de cotas. */
import type { AdminGift } from "@casamento/shared";
import { Icon, type IconName } from "../../ui/index.ts";
import { legendaCotas } from "./presentes.ts";

/** Ícone suave por categoria (só serve de enfeite quando o presente não tem foto). */
export function iconeDaCategoria(slug: string): IconName {
  if (slug.includes("casa")) return "inicio";
  if (slug.includes("lua") || slug.includes("livre")) return "coracao";
  if (slug.includes("exper")) return "calendario";
  return "presentes";
}

/** Foto do presente ou, sem foto, bloco azul claro com o ícone da categoria e a inicial. */
export function Miniatura({
  image,
  titulo,
  categoria,
  tamanho,
}: {
  image: string | null;
  titulo: string;
  categoria: string;
  tamanho: "grande" | "pequena" | "previa";
}) {
  const inicial = (titulo.trim().charAt(0) || "P").toLocaleUpperCase("pt-BR");
  return (
    <span className={`pr-mini pr-mini--${tamanho}`} aria-hidden="true">
      {image ? (
        <img src={image} alt="" loading="lazy" />
      ) : (
        <>
          <Icon name={iconeDaCategoria(categoria)} size={tamanho === "pequena" ? 18 : 20} />
          {tamanho !== "pequena" && <span className="pr-mini__inicial">{inicial}</span>}
        </>
      )}
    </span>
  );
}

/** Barra de cotas: pagas em marinho, reservadas em serenity. Valor livre não tem barra. */
export function BarraCotas({ gift, fina }: { gift: AdminGift; fina?: boolean }) {
  if (gift.openAmount || gift.quotaTotal <= 0) return null;
  const pc = (n: number) => `${Math.min(100, (n / gift.quotaTotal) * 100).toFixed(1)}%`;
  return (
    <span
      className={`pr-barra${fina ? " pr-barra--fina" : ""}`}
      role="img"
      aria-label={legendaCotas(gift)}
    >
      <span className="pr-barra__pagas" style={{ width: pc(gift.quotaPaid) }} />
      <span className="pr-barra__reservadas" style={{ width: pc(gift.quotaReserved) }} />
    </span>
  );
}
