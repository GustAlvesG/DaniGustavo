/*
 * Busca global (Ctrl/Cmd+K): campo grande e resultados agrupados (Convites, Convidados, Presentes,
 * Pedidos) filtrando os dados em cache enquanto digita, mais "Ações rápidas". Setas andam pelos
 * resultados, Enter abre, Esc fecha (padrão combobox + listbox).
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useDados } from "../data.ts";
import { formatBRL } from "../format.ts";
import { ROTULO_SITUACAO, situacao } from "../lib/convites.ts";
import { casaPedido, codigoCurto, ROTULO_STATUS } from "../lib/pedidos.ts";
import { casaBusca, contar } from "../lib/texto.ts";
import { caminhoDe, navegar } from "../router.ts";
import { Icon } from "../ui/Icon.tsx";
import { useDialogo } from "../ui/Modal.tsx";

export interface AcaoRapida {
  id: string;
  label: string;
  executar: () => void;
}

interface Opcao {
  id: string;
  titulo: string;
  sub?: string;
  acao?: boolean;
  escolher: () => void;
}

interface Grupo {
  titulo: string;
  opcoes: Opcao[];
}

const POR_GRUPO = 5;

export function CommandPalette({
  open,
  onClose,
  acoes,
}: {
  open: boolean;
  onClose: () => void;
  acoes: readonly AcaoRapida[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const handlers = useDialogo(ref, open, onClose);
  return (
    <dialog ref={ref} className="paleta" aria-label="Buscar em tudo" {...handlers}>
      {open && <Conteudo onClose={onClose} acoes={acoes} />}
    </dialog>
  );
}

function Conteudo({ onClose, acoes }: { onClose: () => void; acoes: readonly AcaoRapida[] }) {
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const listaId = useId();
  const campo = useRef<HTMLInputElement>(null);
  const convites = useDados("invitations");
  const presentes = useDados("gifts");
  const pedidos = useDados("orders");

  useEffect(() => {
    campo.current?.focus();
  }, []);

  const grupos = useMemo<Grupo[]>(() => {
    const q = busca.trim();
    const ir = (caminho: string) => () => {
      onClose();
      navegar(caminho);
    };
    const saida: Grupo[] = [];
    if (q) {
      const invs = convites.data?.invitations ?? [];
      saida.push({
        titulo: "Convites",
        opcoes: invs
          .filter((c) => casaBusca([c.label, c.contactEmail, c.contactPhone], q))
          .slice(0, POR_GRUPO)
          .map((c) => ({
            id: `convite-${c.id}`,
            titulo: c.label,
            sub: `${contar(c.guests.length, "pessoa", "pessoas")} · ${ROTULO_SITUACAO[situacao(c.guests)]}`,
            escolher: ir(caminhoDe("convites", c.id)),
          })),
      });
      saida.push({
        titulo: "Convidados",
        opcoes: invs
          .flatMap((c) => c.guests.map((g) => ({ c, g })))
          .filter(({ g }) => casaBusca([g.name, g.email, g.phone], q))
          .slice(0, POR_GRUPO)
          .map(({ c, g }) => ({
            id: `convidado-${g.id}`,
            titulo: g.name,
            sub: c.label,
            escolher: ir(caminhoDe("convites", c.id)),
          })),
      });
      saida.push({
        titulo: "Presentes",
        opcoes: (presentes.data?.gifts ?? [])
          .filter((g) => casaBusca([g.title, g.description], q))
          .slice(0, POR_GRUPO)
          .map((g) => ({
            id: `presente-${g.id}`,
            titulo: g.title,
            sub: g.openAmount ? "Valor livre" : formatBRL(g.priceCents),
            escolher: ir(caminhoDe("presentes", g.id)),
          })),
      });
      saida.push({
        titulo: "Pedidos",
        opcoes: (pedidos.data?.orders ?? [])
          .filter((p) => casaPedido(p, q))
          .slice(0, POR_GRUPO)
          .map((p) => ({
            id: `pedido-${p.publicId}`,
            titulo: `${codigoCurto(p.publicId)} · ${p.buyerName}`,
            sub: `${formatBRL(p.totalCents)} · ${ROTULO_STATUS[p.status]}`,
            escolher: ir(caminhoDe("pedidos", p.publicId)),
          })),
      });
    }
    saida.push({
      titulo: "Ações rápidas",
      opcoes: acoes
        .filter((a) => casaBusca([a.label], q))
        .map((a) => ({
          id: `acao-${a.id}`,
          titulo: a.label,
          acao: true,
          escolher: () => {
            onClose();
            a.executar();
          },
        })),
    });
    return saida.filter((g) => g.opcoes.length);
  }, [busca, convites.data, presentes.data, pedidos.data, acoes, onClose]);

  const opcoes = grupos.flatMap((g) => g.opcoes);
  const indice = Math.min(ativo, Math.max(opcoes.length - 1, 0));
  const atual = opcoes[indice];
  const carregando =
    Boolean(busca.trim()) && (convites.loading || presentes.loading || pedidos.loading);

  useEffect(() => {
    if (atual)
      document.getElementById(`${listaId}-${atual.id}`)?.scrollIntoView({ block: "nearest" });
  }, [atual, listaId]);

  function tecla(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opcoes.length) return;
      const passo = e.key === "ArrowDown" ? 1 : -1;
      setAtivo((indice + passo + opcoes.length) % opcoes.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      atual?.escolher();
    }
  }

  return (
    <>
      <div className="paleta__cab">
        <Icon name="buscar" size={20} />
        <input
          ref={campo}
          className="paleta__campo"
          type="search"
          role="combobox"
          aria-label="Buscar convites, convidados, presentes e pedidos"
          aria-expanded={opcoes.length > 0}
          aria-controls={listaId}
          aria-activedescendant={atual ? `${listaId}-${atual.id}` : undefined}
          aria-autocomplete="list"
          placeholder="Buscar convites, convidados, presentes, pedidos..."
          autoComplete="off"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setAtivo(0);
          }}
          onKeyDown={tecla}
        />
        {busca && (
          <button
            type="button"
            className="btn btn--fantasma btn--icone btn--pequeno"
            aria-label="Limpar busca"
            onClick={() => {
              setBusca("");
              campo.current?.focus();
            }}
          >
            <Icon name="fechar" size={16} />
          </button>
        )}
        <kbd>Esc</kbd>
      </div>
      <div className="paleta__lista" id={listaId} role="listbox" aria-label="Resultados">
        {grupos.map((g) => (
          <div key={g.titulo} className="paleta__grupo" role="group" aria-label={g.titulo}>
            <div className="rotulo" aria-hidden="true">
              {g.titulo}
            </div>
            {g.opcoes.map((o) => {
              const i = opcoes.indexOf(o);
              return (
                <div
                  key={o.id}
                  id={`${listaId}-${o.id}`}
                  role="option"
                  aria-selected={i === indice}
                  className="paleta__opcao"
                  onMouseMove={() => i !== indice && setAtivo(i)}
                  onClick={o.escolher}
                >
                  <span className="paleta__titulo">
                    {o.acao && <Icon name="seta-direita" />}
                    {o.titulo}
                  </span>
                  {o.sub && <span className="paleta__sub">{o.sub}</span>}
                </div>
              );
            })}
          </div>
        ))}
        {busca.trim() && !opcoes.length && (
          <p className="paleta__vazio" role="status">
            {carregando
              ? "Buscando…"
              : `Nada encontrado para “${busca.trim()}”. Tente outro nome ou um código de pedido.`}
          </p>
        )}
      </div>
    </>
  );
}
