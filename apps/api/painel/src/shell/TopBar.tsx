/*
 * Barra superior de cada tela: trilha ("Painel / Convites"), título em Cormorant, frase opcional;
 * à direita "Buscar em tudo  Ctrl K" e a ação principal da tela.
 *
 *   <TopBar titulo="Convites" acoes={<button className="btn btn--primario">Novo convite</button>} />
 */
import type { ReactNode } from "react";
import { Icon } from "../ui/Icon.tsx";
import { useCasca } from "./contexto.ts";

const ehMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const ATALHO_BUSCA = ehMac ? "⌘ K" : "Ctrl K";

export function TopBar({
  titulo,
  trilha,
  subtitulo,
  acoes,
}: {
  titulo?: ReactNode;
  /** Pedaços depois de "Painel" (padrão: o título). Ex.: ["Convites"]. */
  trilha?: readonly ReactNode[];
  subtitulo?: ReactNode;
  /** Ação principal (e secundárias) da tela. */
  acoes?: ReactNode;
}) {
  const { abrirBusca } = useCasca();
  const pedacos = trilha ?? (titulo ? [titulo] : []);
  return (
    <header className="topo">
      <div className="topo__textos">
        <div className="topo__trilha">
          <span className="topo__mono" aria-hidden="true">
            D &amp; G
          </span>
          <a href="#/">Painel</a>
          {pedacos.map((p, i) => (
            <span key={i}> / {p}</span>
          ))}
        </div>
        {titulo && <h1 className="titulo-pagina">{titulo}</h1>}
        {subtitulo && <div className="topo__sub">{subtitulo}</div>}
      </div>
      <div className="topo__acoes">
        <button
          type="button"
          className="btn topo__buscar"
          onClick={abrirBusca}
          aria-label="Buscar em tudo"
          aria-keyshortcuts={ehMac ? "Meta+K" : "Control+K"}
        >
          <Icon name="buscar" />
          <span className="topo__buscar-texto">Buscar em tudo</span>
          <kbd>{ATALHO_BUSCA}</kbd>
        </button>
        {acoes}
      </div>
    </header>
  );
}
