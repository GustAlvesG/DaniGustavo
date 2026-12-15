/* Atividade recente (GET /activity): abas Tudo/Respostas/Presentes/Recados e modal de detalhe. */
import type { ActivityType, AdminActivity } from "@casamento/shared";
import { useMemo, useState } from "react";
import { formatDateTime } from "../../format.ts";
import { hrefDe } from "../../router.ts";
import { Chip, EmptyState, Icon, Modal, type IconName, type Tom } from "../../ui/index.ts";
import {
  ABAS_ATIVIDADE,
  ROTULO_ATIVIDADE,
  quandoRelativo,
  type FiltroAtividade,
} from "./calculos.ts";

const ICONE: Record<ActivityType, IconName> = {
  resposta: "pessoas",
  pedido: "presentes",
  recado: "recados",
};
const TOM: Record<ActivityType, Tom> = { resposta: "info", pedido: "ok", recado: "neutro" };

function destino(a: AdminActivity): { href: string; rotulo: string } {
  switch (a.ref.tipo) {
    case "convite":
      return { href: hrefDe("convites", a.ref.id), rotulo: "Abrir convite" };
    case "pedido":
      return { href: hrefDe("pedidos", a.ref.publicId), rotulo: "Ver pedido" };
    case "recado":
      return { href: hrefDe("recados", a.ref.id), rotulo: "Ver recado" };
  }
}

export function Atividade({ itens }: { itens: readonly AdminActivity[] }) {
  const [filtro, setFiltro] = useState<FiltroAtividade>("tudo");
  const [aberta, setAberta] = useState<AdminActivity | null>(null);
  const [modal, setModal] = useState(false);

  const contagens = useMemo(
    () =>
      Object.fromEntries(
        ABAS_ATIVIDADE.map((a) => [
          a.valor,
          itens.filter((i) => a.valor === "tudo" || i.tipo === a.valor).length,
        ]),
      ) as Record<FiltroAtividade, number>,
    [itens],
  );
  const visiveis = itens.filter((i) => filtro === "tudo" || i.tipo === filtro);
  const alvo = aberta ? destino(aberta) : null;

  return (
    <section className="in-cartao" aria-labelledby="in-t-ativ">
      <h2 className="titulo-modal" id="in-t-ativ">
        Atividade recente
      </h2>
      <div className="in-abas" role="tablist" aria-label="Filtrar atividade">
        {ABAS_ATIVIDADE.map((a) => (
          <button
            key={a.valor}
            type="button"
            role="tab"
            className="in-aba"
            aria-selected={filtro === a.valor}
            onClick={() => setFiltro(a.valor)}
          >
            {a.rotulo} <span>{contagens[a.valor]}</span>
          </button>
        ))}
      </div>
      {visiveis.length === 0 ? (
        <EmptyState solto title="Ninguém por aqui ainda." text="As novidades aparecem aqui." />
      ) : (
        <ul className="in-ativ">
          {visiveis.map((a, i) => (
            <li key={`${a.tipo}-${a.quando}-${i}`}>
              <button
                type="button"
                className="in-ativ__item"
                onClick={() => {
                  setAberta(a);
                  setModal(true);
                }}
              >
                <span className={`in-ativ__ico in-tom--${TOM[a.tipo]}`} aria-hidden="true">
                  <Icon name={ICONE[a.tipo]} size={16} />
                </span>
                <span className="in-ativ__txt">
                  <span className="in-ativ__titulo">{a.titulo}</span>
                  <span className="in-ativ__quando">{quandoRelativo(a.quando)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={modal && aberta !== null}
        onClose={() => setModal(false)}
        title={aberta?.titulo ?? ""}
        description={aberta ? formatDateTime(aberta.quando) : undefined}
        size="p"
        footer={
          <>
            <button type="button" className="btn btn--fantasma" onClick={() => setModal(false)}>
              Fechar
            </button>
            {alvo && (
              <a className="btn btn--primario" href={alvo.href} onClick={() => setModal(false)}>
                {alvo.rotulo}
                <Icon name="seta-direita" size={16} />
              </a>
            )}
          </>
        }
      >
        {aberta && (
          <>
            <div>
              <Chip tom={TOM[aberta.tipo]}>{ROTULO_ATIVIDADE[aberta.tipo]}</Chip>
            </div>
            {aberta.linhas.length > 0 && (
              <ul className="in-detalhe-linhas">
                {aberta.linhas.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </>
        )}
      </Modal>
    </section>
  );
}
