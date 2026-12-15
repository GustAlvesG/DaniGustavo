/*
 * Listas para buffet, cerimonial e portaria (modal 820px, abas), com baixar planilha e imprimir.
 * Portaria sem dados de saúde; buffet já traz a restrição alimentar (vem pronta do backend).
 * Endpoints: GET /invitations/lists/:tipo e /invitations/lists/:tipo.csv.
 */
import type { GuestList } from "@casamento/shared";
import { useEffect, useState } from "react";
import { api, errorMessage } from "../api.ts";
import { formatDateTime } from "../format.ts";
import type { TipoLista } from "../router.ts";
import { Carregando, EmptyState, ErroCarga, Icon, Modal } from "../ui/index.ts";
import "../pages/inicio/inicio.css";

const ABAS: { valor: TipoLista; rotulo: string; desc: string }[] = [
  {
    valor: "buffet",
    rotulo: "Buffet",
    desc: "Pessoas confirmadas com idade e restrições alimentares.",
  },
  {
    valor: "cerimonial",
    rotulo: "Cerimonial",
    desc: "Convites confirmados com lado e quantidade de pessoas.",
  },
  {
    valor: "portaria",
    rotulo: "Portaria",
    desc: "Nomes em ordem alfabética para conferir na entrada. Sem dados de saúde.",
  },
];

const PREVIA = 10;

interface Carga {
  lista: GuestList | null;
  erro: string | null;
}

function Tabela({ lista, linhas }: { lista: GuestList; linhas: string[][] }) {
  const chegou = lista.columns.indexOf("Chegou");
  return (
    <table className="tabela">
      <thead>
        <tr>
          {lista.columns.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {linhas.map((row, i) => (
          <tr key={i}>
            {row.map((cel, j) =>
              j === chegou ? (
                <td key={j} className="in-chegou">
                  <span className="in-caixinha" role="img" aria-label="Chegou?" />
                </td>
              ) : (
                <td key={j} className={j === 0 ? "in-forte" : undefined}>
                  {cel}
                </td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ListasModal({
  open,
  onClose,
  lista: tipo,
  onListaChange,
}: {
  open: boolean;
  onClose: () => void;
  lista: TipoLista;
  onListaChange?: (lista: TipoLista) => void;
}) {
  const [cargas, setCargas] = useState<Partial<Record<TipoLista, Carga>>>({});
  const [ativa, setAtiva] = useState<TipoLista>(tipo);
  const aba = onListaChange ? tipo : ativa;
  const escolher = (t: TipoLista) => (onListaChange ? onListaChange(t) : setAtiva(t));

  useEffect(() => {
    setAtiva(tipo);
  }, [tipo]);

  // Busca de novo toda vez que o modal abre (a lista muda quando chegam respostas).
  useEffect(() => {
    if (!open) return;
    setCargas({});
  }, [open]);

  const carga = cargas[aba];
  useEffect(() => {
    if (!open || carga) return;
    let vivo = true;
    api<{ list: GuestList }>(`/invitations/lists/${aba}`)
      .then((r) => vivo && setCargas((c) => ({ ...c, [aba]: { lista: r.list, erro: null } })))
      .catch(
        (e: unknown) =>
          vivo && setCargas((c) => ({ ...c, [aba]: { lista: null, erro: errorMessage(e) } })),
      );
    return () => {
      vivo = false;
    };
  }, [open, aba, carga]);

  const lista = carga?.lista ?? null;
  const info = ABAS.find((a) => a.valor === aba) ?? ABAS[0]!;

  function imprimir() {
    const raiz = document.documentElement;
    const fim = () => {
      raiz.classList.remove("imprimindo-lista");
      window.removeEventListener("afterprint", fim);
    };
    raiz.classList.add("imprimindo-lista");
    window.addEventListener("afterprint", fim);
    window.print();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Listas para fornecedores"
      description={info.desc}
      size="gg"
      className="in-listas"
      footer={
        <>
          <button type="button" className="btn btn--fantasma" onClick={onClose}>
            Fechar
          </button>
          <a
            className="btn"
            href={`/api/admin/invitations/lists/${aba}.csv`}
            download
            aria-label={`Baixar planilha ${info.rotulo.toLowerCase()} (CSV)`}
          >
            <Icon name="baixar" />
            Baixar planilha (CSV)
          </a>
          <button type="button" className="btn btn--primario" onClick={imprimir} disabled={!lista}>
            <Icon name="imprimir" />
            Imprimir
          </button>
        </>
      }
    >
      <div className="abas in-listas__abas" role="tablist" aria-label="Escolher lista">
        {ABAS.map((a) => (
          <button
            key={a.valor}
            type="button"
            role="tab"
            className="abas__aba"
            aria-selected={a.valor === aba}
            onClick={() => escolher(a.valor)}
          >
            {a.rotulo}
          </button>
        ))}
      </div>

      {carga?.erro && (
        <ErroCarga
          message={carga.erro}
          onRetry={() => setCargas((c) => ({ ...c, [aba]: undefined }))}
        />
      )}
      {!carga && <Carregando label="Montando a lista…" />}
      {lista?.warning && (
        <p className="caixa caixa--aviso" role="status">
          {lista.warning}
        </p>
      )}
      {lista &&
        (lista.rows.length === 0 ? (
          <EmptyState
            solto
            icon="lista"
            title="Ninguém confirmou ainda."
            text="Quando as respostas chegarem, a lista aparece aqui."
          />
        ) : (
          <>
            <div className="tabela-caixa in-previa">
              <Tabela lista={lista} linhas={lista.rows.slice(0, PREVIA)} />
            </div>
            <p className="sutil-p in-previa">
              {lista.rows.length > PREVIA
                ? `Prévia com ${PREVIA} de ${lista.rows.length} linhas. A planilha e a impressão trazem a lista completa.`
                : `${lista.rows.length === 1 ? "1 linha" : `${lista.rows.length} linhas`}. A planilha e a impressão trazem a mesma lista.`}
            </p>
            <section className="in-folha" aria-hidden="true">
              <h2 className="titulo-secao">{lista.title}</h2>
              <p>
                {lista.note} Gerada em {formatDateTime(lista.generatedAt)}.
              </p>
              <ul className="in-folha__resumo">
                {lista.summary.map((s) => (
                  <li key={s.label}>
                    <strong>{s.value}</strong> {s.label}
                  </li>
                ))}
              </ul>
              <Tabela lista={lista} linhas={lista.rows} />
            </section>
          </>
        ))}
    </Modal>
  );
}
