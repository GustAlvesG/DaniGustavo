import type { SiteContent } from "@casamento/shared";
import { Cabecalho, FotoImg } from "@/components/album";
import { home } from "@/content/home";
import { cx } from "@/lib/cx";
import styles from "./home.module.css";

/** Traje: foto no arco e, ao lado, a indicação do traje. */
export function Traje({ site, pagina }: { site: SiteContent; pagina?: number }) {
  const { traje } = home;
  return (
    <section className={cx(styles.sec, "surface-areia")} id="traje" aria-labelledby="traje-titulo">
      <div className={cx(styles.wrap, styles.trajeGrid)}>
        <figure className="arco r3 assenta">
          <div className={styles.arcoFoto}>
            <FotoImg foto={traje.foto} sizes="(max-width: 860px) 330px, 430px" fill />
          </div>
        </figure>
        <div>
          <Cabecalho
            id="traje-titulo"
            alinhamento="esquerda"
            fios="um"
            pagina={pagina}
            rotulo={traje.rotulo}
            titulo={traje.titulo}
            lead={traje.lead ?? site.dressCode.text}
          />
        </div>
      </div>
    </section>
  );
}
