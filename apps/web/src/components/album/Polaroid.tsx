import type { Foto } from "@/content/home";
import { cx } from "@/lib/cx";
import { FotoImg } from "./FotoImg";

export type PolaroidProps = {
  foto: Foto;
  sizes: string;
  /** Linha pequena em caixa alta (ex.: o ano). */
  sobre?: string;
  /**
   * "retrato": recorte 4:5 (padrão). "natural": a foto inteira, na
   * proporção do arquivo (álbum e galeria).
   */
  formato?: "retrato" | "natural";
  /** Inclinação (r1 a r6) e revelação (assenta, assenta-d...). */
  className?: string;
  as?: "figure" | "div";
};

/** Foto colada no álbum: moldura branca de polaroid, fita washi e, se quiser, uma linha com o ano. */
export function Polaroid({
  foto,
  sizes,
  sobre,
  formato = "retrato",
  className,
  as: Tag = "figure",
}: PolaroidProps) {
  const Sobre = Tag === "figure" ? "figcaption" : "div";
  return (
    <Tag className={cx("polaroid", className)}>
      {formato === "retrato" ? (
        <div className="polaroid-foto">
          <FotoImg foto={foto} sizes={sizes} fill />
        </div>
      ) : (
        <FotoImg foto={foto} sizes={sizes} className="bg-[#e8e4da]" />
      )}
      {sobre ? (
        <Sobre className="legenda">
          <b>{sobre}</b>
        </Sobre>
      ) : null}
    </Tag>
  );
}
