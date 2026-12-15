/*
 * QR codes para impressão (modal 820px): escolher quais convites, ver a prévia da primeira folha
 * e imprimir (ou "Salvar como PDF"). A impressão usa uma cópia das folhas fora do <dialog>
 * (portal no <body>) e o @media print de convites.css esconde todo o resto da página.
 * Cartão no visual do convite: monograma, nomes, data, nome do convite, QR do link e o link.
 */
import { qrSvg, type AdminInvitation } from "@casamento/shared";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useDados } from "../data.ts";
import { formatDate } from "../format.ts";
import { linkCurto } from "../pages/convites/logica.ts";
import { Carregando, ErroCarga, Icon, Modal } from "../ui/index.ts";
import "../pages/convites/convites.css";

/** Cartões por folha A4 na impressão (2 colunas × 4 linhas). */
const POR_FOLHA = 8;

type Escopo = "ids" | "filtrados" | "todos" | "nao-enviados";

interface Casal {
  nomes: string;
  monograma: string;
  data: string | null;
}

const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);

function QrCartao({ inv, casal }: { inv: Pick<AdminInvitation, "label" | "link">; casal: Casal }) {
  const svg = useMemo(
    () => qrSvg(inv.link, { dark: "#14213d", margin: 2, title: `QR do convite ${inv.label}` }),
    [inv.link, inv.label],
  );
  return (
    <article className="cv-cartao">
      <div className="cv-cartao__texto">
        <span className="cv-cartao__mono" aria-hidden="true">
          {casal.monograma}
        </span>
        <p className="cv-cartao__nomes">{casal.nomes}</p>
        {casal.data && <p className="cv-cartao__data">{casal.data}</p>}
        <p className="cv-cartao__convite">{inv.label}</p>
        <p className="cv-cartao__cta">Aponte a câmera do celular para confirmar a presença</p>
        <p className="cv-cartao__link">{linkCurto(inv.link)}</p>
      </div>
      <div className="cv-cartao__qr" dangerouslySetInnerHTML={{ __html: svg }} />
    </article>
  );
}

/** Miniatura do cartão na prévia (só QR e nome). */
function Miniatura({ inv }: { inv: AdminInvitation }) {
  const svg = useMemo(() => qrSvg(inv.link, { dark: "#14213d", margin: 1 }), [inv.link]);
  return (
    <div className="cv-mini">
      <div className="cv-mini__qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="cv-mini__nome">{inv.label}</div>
    </div>
  );
}

export function QrModal({
  open,
  onClose,
  ids,
  filtrados,
  rotuloIds = "Selecionados",
}: {
  open: boolean;
  onClose: () => void;
  /** Convites já escolhidos (seleção em lote, importados agora); vazio = escolher na hora. */
  ids: readonly number[];
  /** Ids da lista filtrada da tela de Convites (opção "Os da lista filtrada"). */
  filtrados?: readonly number[];
  /** Nome da opção dos `ids` ("Selecionados", "Importados agora", "Este convite"). */
  rotuloIds?: string;
}) {
  const convites = useDados("invitations", open);
  const config = useDados("settings", open);
  const [escopo, setEscopo] = useState<Escopo>("todos");

  useEffect(() => {
    if (open) setEscopo(ids.length ? "ids" : "todos");
  }, [open, ids.length]);

  const todos = convites.data?.invitations ?? [];
  const v = config.data?.values;
  const data = texto(v?.["wedding.datetime"]);
  const casal: Casal = {
    nomes: texto(v?.["couple.names"]) ?? "Dani & Gustavo",
    monograma: texto(v?.["couple.monogram"]) ?? "D&G",
    data: data ? formatDate(data) : null,
  };

  const opcoes: { value: Escopo; label: string; lista: AdminInvitation[] }[] = [
    { value: "todos", label: "Todos os convites", lista: todos },
  ];
  if (filtrados && filtrados.length !== todos.length) {
    const s = new Set(filtrados);
    opcoes.push({
      value: "filtrados",
      label: "Os da lista filtrada",
      lista: todos.filter((c) => s.has(c.id)),
    });
  }
  opcoes.push({
    value: "nao-enviados",
    label: "Ainda não enviados",
    lista: todos.filter((c) => !c.sentAt),
  });
  if (ids.length) {
    const s = new Set(ids);
    opcoes.push({ value: "ids", label: rotuloIds, lista: todos.filter((c) => s.has(c.id)) });
  }
  const lista = (opcoes.find((o) => o.value === escopo) ?? opcoes[0]!).lista;
  const n = lista.length;
  const folhas: AdminInvitation[][] = [];
  for (let i = 0; i < n; i += POR_FOLHA) folhas.push(lista.slice(i, i + POR_FOLHA));

  const carregando = (convites.loading && !convites.data) || (config.loading && !config.data);

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        size="gg"
        title="QR codes para impressão"
        description="Cartões com o QR de cada convite, prontos para recortar."
        footer={
          <>
            <button type="button" className="btn btn--fantasma" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--primario"
              disabled={!n || carregando}
              onClick={() => window.print()}
            >
              <Icon name="imprimir" />
              Imprimir
            </button>
          </>
        }
      >
        {convites.error && !convites.data ? (
          <ErroCarga message={convites.error} onRetry={convites.recarregar} />
        ) : carregando ? (
          <Carregando />
        ) : (
          <div className="cv-qr">
            <fieldset className="cv-qr__escopo">
              <legend className="rotulo">Quais convites</legend>
              {opcoes.map((o) => (
                <label key={o.value} className="marcar cv-qr__opcao">
                  <input
                    type="radio"
                    name="qr-escopo"
                    className="chk"
                    checked={escopo === o.value}
                    onChange={() => setEscopo(o.value)}
                  />
                  {o.label} <span className="sutil">({o.lista.length})</span>
                </label>
              ))}
              <p className="sutil-p">
                {n
                  ? `Prévia da folha 1 de ${folhas.length}. São ${POR_FOLHA} cartões por folha A4, ${n} ${n === 1 ? "convite" : "convites"} no total.`
                  : "Nenhum convite neste grupo."}
              </p>
              <p className="sutil-p">
                Na janela de impressão, escolha <strong>Salvar como PDF</strong> ou a impressora,
                papel A4 e escala 100%. Imprimir não marca o convite como enviado.
              </p>
            </fieldset>
            <div className="cv-qr__mesa">
              <div className="cv-qr__folha" aria-label="Prévia da folha A4" role="img">
                {(folhas[0] ?? []).map((c) => (
                  <Miniatura key={c.id} inv={c} />
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
      {open &&
        n > 0 &&
        createPortal(
          <div className="cv-impressao" aria-hidden="true">
            {folhas.map((folha, i) => (
              <section key={i} className="cv-folha">
                {folha.map((c) => (
                  <QrCartao key={c.id} inv={c} casal={casal} />
                ))}
              </section>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
