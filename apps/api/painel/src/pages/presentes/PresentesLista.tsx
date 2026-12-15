/* Lista de presentes em grade (cartões) e em tabela, com ordem manual (setas e arrastar). */
import type { AdminGift } from "@casamento/shared";
import type { DragEvent } from "react";
import { formatBRL } from "../../format.ts";
import { alternarOrdem, type Ordem } from "../../lib/ordenar.ts";
import { Chip, DataTable, Icon, MenuItem, Popover, RowTitle, type Coluna } from "../../ui/index.ts";
import { BarraCotas, Miniatura } from "./Pecas.tsx";
import { esgotado, legendaCotas, textoPreco, type ChaveOrdem } from "./presentes.ts";

export interface PropsLista {
  itens: readonly AdminGift[];
  rotuloCategoria: (slug: string) => string;
  /** null enquanto os pedidos não chegaram. */
  arrecadado: ReadonlyMap<number, number> | null;
  selecionados: ReadonlySet<number>;
  onSelecionar: (s: Set<number>) => void;
  /** Ordem "no site" crescente: setas e arrastar valem. */
  manual: boolean;
  ordem: Ordem<ChaveOrdem>;
  onOrdenar: (o: Ordem<ChaveOrdem>) => void;
  onAbrir: (g: AdminGift) => void;
  onAlternarVis: (g: AdminGift) => void;
  onDuplicar: (g: AdminGift) => void;
  onExcluir: (g: AdminGift) => void;
  onTrocar: (g: AdminGift, delta: -1 | 1) => void;
  arrastando: number | null;
  onArrastar: (id: number | null) => void;
  onSoltar: (destino: number) => void;
}

const dinheiro = (arr: PropsLista["arrecadado"], g: AdminGift) =>
  arr ? formatBRL(arr.get(g.id) ?? 0) : "—";

function Setas({ g, i, total, p }: { g: AdminGift; i: number; total: number; p: PropsLista }) {
  return (
    <>
      <button
        type="button"
        className="btn btn--fantasma btn--icone btn--pequeno"
        aria-label={`Subir ${g.title} na ordem`}
        disabled={i === 0}
        onClick={() => p.onTrocar(g, -1)}
      >
        <Icon name="seta-cima" size={16} />
      </button>
      <button
        type="button"
        className="btn btn--fantasma btn--icone btn--pequeno"
        aria-label={`Descer ${g.title} na ordem`}
        disabled={i === total - 1}
        onClick={() => p.onTrocar(g, 1)}
      >
        <Icon name="seta-baixo" size={16} />
      </button>
    </>
  );
}

function Alca({ g, p }: { g: AdminGift; p: PropsLista }) {
  return (
    <span
      className="pr-alca"
      draggable
      title="Arraste para mudar a ordem"
      onClick={(e) => e.stopPropagation()}
      onDragStart={(e: DragEvent) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(g.id));
        p.onArrastar(g.id);
      }}
      onDragEnd={() => p.onArrastar(null)}
    >
      <Icon name="arrastar" size={16} />
    </span>
  );
}

function ChipsSituacao({ g }: { g: AdminGift }) {
  return (
    <span className="pr-chips">
      <Chip tom={g.active ? "ok" : "neutro"}>{g.active ? "No site" : "Oculto"}</Chip>
      {esgotado(g) && <Chip tom="info">Esgotado</Chip>}
    </span>
  );
}

/* ------------------------------------------------------------------------ */
/* Grade                                                                     */
/* ------------------------------------------------------------------------ */

export function PresentesGrade(p: PropsLista) {
  function marcar(g: AdminGift, marcado: boolean) {
    const s = new Set(p.selecionados);
    if (marcado) s.add(g.id);
    else s.delete(g.id);
    p.onSelecionar(s);
  }
  return (
    <ul className="pr-grade" aria-label="Presentes">
      {p.itens.map((g, i) => {
        const marcado = p.selecionados.has(g.id);
        return (
          <li
            key={g.id}
            className={`pr-card${marcado ? " pr-card--marcado" : ""}${p.arrastando === g.id ? " pr-card--arrastando" : ""}`}
            draggable={p.manual}
            onDragStart={(e) => {
              if (!p.manual) return;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(g.id));
              p.onArrastar(g.id);
            }}
            onDragEnd={() => p.onArrastar(null)}
            onDragOver={(e) => {
              if (p.manual && p.arrastando !== null) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!p.manual) return;
              e.preventDefault();
              p.onSoltar(g.id);
            }}
          >
            <label className="pr-card__sel">
              <input
                type="checkbox"
                className="chk"
                aria-label={`Selecionar ${g.title}`}
                checked={marcado}
                onChange={(e) => marcar(g, e.target.checked)}
              />
            </label>
            <button
              type="button"
              className="pr-card__abrir"
              aria-label={`Editar ${g.title}`}
              onClick={() => p.onAbrir(g)}
            >
              <Miniatura image={g.image} titulo={g.title} categoria={g.category} tamanho="grande" />
              <span className="pr-card__texto">
                <ChipsSituacao g={g} />
                <span className="rotulo pr-card__cat">{p.rotuloCategoria(g.category)}</span>
                <span className="pr-card__titulo">{g.title}</span>
                <span className="num">{textoPreco(g, formatBRL)}</span>
                <BarraCotas gift={g} />
                <span className="sutil-p">{legendaCotas(g)}</span>
                <span className="pr-card__arrec">
                  <span className="sutil-p">Arrecadado</span>
                  <strong className="num">{dinheiro(p.arrecadado, g)}</strong>
                </span>
              </span>
            </button>
            <div className="pr-card__acoes">
              {p.manual && (
                <>
                  <Setas g={g} i={i} total={p.itens.length} p={p} />
                </>
              )}
              <span style={{ flex: 1 }} />
              <button
                type="button"
                className="btn btn--fantasma btn--icone btn--pequeno"
                aria-label={`Editar ${g.title}`}
                title="Editar"
                onClick={() => p.onAbrir(g)}
              >
                <Icon name="editar" />
              </button>
              <button
                type="button"
                className="btn btn--fantasma btn--icone btn--pequeno"
                aria-label={g.active ? `Ocultar ${g.title} do site` : `Mostrar ${g.title} no site`}
                title={g.active ? "Ocultar do site" : "Mostrar no site"}
                onClick={() => p.onAlternarVis(g)}
              >
                <Icon name={g.active ? "olho-fechado" : "olho"} />
              </button>
              <Popover
                role="menu"
                label={`Mais ações para ${g.title}`}
                ariaLabel={`Mais ações para ${g.title}`}
                buttonClassName="btn btn--fantasma btn--icone btn--pequeno"
                width="240px"
                button={<Icon name="mais-acoes" />}
              >
                {(fechar) => (
                  <>
                    <MenuItem
                      icon="copiar"
                      onClick={() => {
                        fechar();
                        p.onDuplicar(g);
                      }}
                    >
                      Duplicar
                    </MenuItem>
                    <MenuItem
                      icon="excluir"
                      perigo
                      disabled={g.hasOrders}
                      onClick={() => {
                        fechar();
                        p.onExcluir(g);
                      }}
                    >
                      Excluir
                    </MenuItem>
                    {g.hasOrders && (
                      <span className="pr-menu__nota">Tem pedidos: dá só para ocultar.</span>
                    )}
                  </>
                )}
              </Popover>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------------ */
/* Tabela                                                                    */
/* ------------------------------------------------------------------------ */

type ColunaId = ChaveOrdem | "alca" | "foto" | "categoria" | "site" | "acoes";

export function PresentesTabela(p: PropsLista) {
  const colunas: Coluna<AdminGift, ColunaId>[] = [
    {
      id: "alca",
      titulo: "Ordem",
      largura: "112px",
      celula: (g) =>
        p.manual ? (
          <span className="pr-ordem">
            <Alca g={g} p={p} />
            <Setas g={g} i={p.itens.indexOf(g)} total={p.itens.length} p={p} />
          </span>
        ) : null,
    },
    {
      id: "foto",
      titulo: <span className="so-leitor">Foto</span>,
      largura: "56px",
      celula: (g) => (
        <Miniatura image={g.image} titulo={g.title} categoria={g.category} tamanho="pequena" />
      ),
    },
    {
      id: "nome",
      titulo: "Presente",
      ordenavel: true,
      celula: (g) => (
        <>
          <RowTitle>{g.title}</RowTitle>
          <span className="pr-tab__desc">{curto(g.description)}</span>
        </>
      ),
    },
    { id: "categoria", titulo: "Categoria", celula: (g) => p.rotuloCategoria(g.category) },
    {
      id: "preco",
      titulo: "Preço",
      ordenavel: true,
      numerica: true,
      celula: (g) => (
        <span className="num">
          {g.openAmount ? `Livre · ${formatBRL(g.priceCents)}` : formatBRL(g.priceCents)}
        </span>
      ),
    },
    {
      id: "vendidos",
      titulo: "Cotas",
      ordenavel: true,
      celula: (g) => (
        <>
          <span className="num pr-cotas">
            {g.openAmount
              ? `${g.quotaPaid} ${g.quotaPaid === 1 ? "contribuição" : "contribuições"}`
              : `${g.quotaPaid} pagas / ${g.quotaReserved} res. / ${g.quotaTotal}`}
          </span>
          <BarraCotas gift={g} fina />
        </>
      ),
    },
    {
      id: "arrecadado",
      titulo: "Arrecadado",
      ordenavel: true,
      numerica: true,
      celula: (g) => <span className="num">{dinheiro(p.arrecadado, g)}</span>,
    },
    { id: "site", titulo: "Site", celula: (g) => <ChipsSituacao g={g} /> },
    {
      id: "acoes",
      titulo: "Ações",
      largura: "124px",
      celula: (g) => (
        <span className="pr-ordem">
          <button
            type="button"
            className="btn btn--fantasma btn--icone btn--pequeno"
            aria-label={g.active ? `Ocultar ${g.title} do site` : `Mostrar ${g.title} no site`}
            title={g.active ? "Ocultar do site" : "Mostrar no site"}
            onClick={() => p.onAlternarVis(g)}
          >
            <Icon name={g.active ? "olho-fechado" : "olho"} />
          </button>
          <button
            type="button"
            className="btn btn--fantasma btn--icone btn--pequeno"
            aria-label={`Duplicar ${g.title}`}
            title="Duplicar"
            onClick={() => p.onDuplicar(g)}
          >
            <Icon name="copiar" />
          </button>
          <button
            type="button"
            className="btn btn--fantasma btn--icone btn--pequeno"
            aria-label={`Excluir ${g.title}`}
            title={g.hasOrders ? "Tem pedidos: dá só para ocultar." : "Excluir presente"}
            disabled={g.hasOrders}
            onClick={() => p.onExcluir(g)}
          >
            <Icon name="excluir" />
          </button>
        </span>
      ),
    },
  ];

  /** Arrastar na tabela: a linha de destino sai da posição no <tbody>. */
  function linhaDe(alvo: EventTarget): AdminGift | null {
    const tr = (alvo as HTMLElement).closest("tbody tr");
    if (!tr?.parentElement) return null;
    const i = Array.prototype.indexOf.call(tr.parentElement.children, tr) as number;
    return p.itens[i] ?? null;
  }

  return (
    <div
      onDragOver={(e) => {
        if (p.manual && p.arrastando !== null) e.preventDefault();
      }}
      onDrop={(e) => {
        const g = linhaDe(e.target);
        if (!p.manual || !g) return;
        e.preventDefault();
        p.onSoltar(g.id);
      }}
    >
      <DataTable
        itens={p.itens}
        colunas={colunas}
        chave={(g) => g.id}
        label="Presentes"
        ordem={p.ordem}
        onOrdenar={(c) => {
          const o = c as ChaveOrdem;
          p.onOrdenar(
            alternarOrdem(p.ordem, o, o === "vendidos" || o === "arrecadado" ? "desc" : "asc"),
          );
        }}
        selecao={{
          selecionados: p.selecionados,
          onChange: p.onSelecionar,
          rotulo: (id) => p.itens.find((g) => g.id === id)?.title ?? "presente",
        }}
        onAbrir={p.onAbrir}
        minWidth={1040}
      />
    </div>
  );
}

function curto(texto: string | null): string {
  const t = texto ?? "";
  return t.length > 60 ? `${t.slice(0, 58)}…` : t;
}
