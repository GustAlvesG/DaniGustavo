/*
 * Tabela das listas: cabeçalhos clicáveis ordenam (aria-sort + seta), seleção por linha com
 * "selecionar todos" (com estado intermediário), linha clicável abre a gaveta.
 *
 * Teclado: a linha não recebe foco; ponha um <RowTitle> (botão) na coluna principal; o clique
 * dele sobe até a linha e abre a gaveta. Outros botões, links e campos da linha NÃO abrem.
 */
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { ariaSort, type Ordem } from "../lib/ordenar.ts";
import { Icon } from "./Icon.tsx";

export interface Coluna<T, K extends string = string> {
  id: K;
  titulo: ReactNode;
  celula: (item: T) => ReactNode;
  /** Cabeçalho vira botão que ordena por `id`. */
  ordenavel?: boolean;
  /** Largura do <th> (CSS), ex.: "27%" ou "120px". */
  largura?: string;
  /** Números e dinheiro alinhados à direita, com algarismos de mesma largura. */
  numerica?: boolean;
  className?: string;
}

export interface Selecao<C extends string | number> {
  selecionados: ReadonlySet<C>;
  onChange: (s: Set<C>) => void;
  /** Nome do item para o rótulo da caixa ("Selecionar Família Albuquerque"). */
  rotulo: (chave: C) => string;
}

export function DataTable<T, C extends string | number, K extends string = string>({
  itens,
  colunas,
  chave,
  label,
  ordem,
  onOrdenar,
  selecao,
  onAbrir,
  ativa,
  minWidth,
  vazio,
}: {
  itens: readonly T[];
  colunas: readonly Coluna<T, K>[];
  chave: (item: T) => C;
  /** Nome da tabela (aria-label), ex.: "Convites". */
  label: string;
  ordem?: Ordem<K>;
  /** Clique no cabeçalho de uma coluna ordenável (use alternarOrdem de lib/ordenar.ts). */
  onOrdenar?: (coluna: K) => void;
  selecao?: Selecao<C>;
  onAbrir?: (item: T) => void;
  /** Chave da linha aberta na gaveta (fica destacada). */
  ativa?: C | null;
  /** Largura mínima da tabela (rola de lado no celular), ex.: 1000. */
  minWidth?: number;
  /** Mostrado no lugar da tabela quando não há itens (ex.: <EmptyState>). */
  vazio?: ReactNode;
}) {
  if (!itens.length && vazio) return <>{vazio}</>;

  const chaves = itens.map(chave);
  const marcados = selecao ? chaves.filter((k) => selecao.selecionados.has(k)).length : 0;

  function cliqueLinha(e: MouseEvent<HTMLTableRowElement>, item: T) {
    if (!onAbrir) return;
    const alvo = e.target as HTMLElement;
    const interativo = alvo.closest("button, a, input, select, textarea, label, [role='menu']");
    if (interativo && !interativo.hasAttribute("data-abre-linha")) return;
    onAbrir(item);
  }

  return (
    <div className="tabela-caixa">
      <table className="tabela" aria-label={label} style={minWidth ? { minWidth } : undefined}>
        <thead>
          <tr>
            {selecao && (
              <th scope="col" className="tabela__col-sel">
                <CaixaTodos
                  total={chaves.length}
                  marcados={marcados}
                  label={`Selecionar todos (${chaves.length})`}
                  onChange={(todos) => {
                    const s = new Set(selecao.selecionados);
                    for (const k of chaves) {
                      if (todos) s.add(k);
                      else s.delete(k);
                    }
                    selecao.onChange(s);
                  }}
                />
              </th>
            )}
            {colunas.map((c) => {
              const sort = c.ordenavel ? ariaSort(ordem, c.id) : undefined;
              return (
                <th
                  key={c.id}
                  scope="col"
                  aria-sort={sort}
                  style={c.largura ? { width: c.largura } : undefined}
                  className={c.numerica ? "tabela__col-num" : undefined}
                >
                  {c.ordenavel && onOrdenar ? (
                    <button
                      type="button"
                      className="tabela__ordenar"
                      onClick={() => onOrdenar(c.id)}
                    >
                      {c.titulo}
                      {sort !== "none" ? (
                        <Icon name={sort === "ascending" ? "seta-cima" : "seta-baixo"} size={14} />
                      ) : (
                        <span className="tabela__seta" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    c.titulo
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {itens.map((item, i) => {
            const k = chaves[i]!;
            const marcada = selecao?.selecionados.has(k) ?? false;
            const cls = [
              onAbrir ? "tabela__linha--clicavel" : "",
              marcada || (ativa !== undefined && ativa === k) ? "tabela__linha--marcada" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <tr key={k} className={cls || undefined} onClick={(e) => cliqueLinha(e, item)}>
                {selecao && (
                  <td className="tabela__col-sel">
                    <input
                      type="checkbox"
                      className="chk"
                      aria-label={`Selecionar ${selecao.rotulo(k)}`}
                      checked={marcada}
                      onChange={() => {
                        const s = new Set(selecao.selecionados);
                        if (marcada) s.delete(k);
                        else s.add(k);
                        selecao.onChange(s);
                      }}
                    />
                  </td>
                )}
                {colunas.map((c) => (
                  <td
                    key={c.id}
                    className={
                      [c.numerica ? "tabela__col-num" : "", c.className ?? ""]
                        .filter(Boolean)
                        .join(" ") || undefined
                    }
                  >
                    {c.celula(item)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CaixaTodos({
  total,
  marcados,
  label,
  onChange,
}: {
  total: number;
  marcados: number;
  label: string;
  onChange: (todos: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = marcados > 0 && marcados < total;
  }, [marcados, total]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="chk"
      aria-label={label}
      checked={total > 0 && marcados === total}
      disabled={total === 0}
      onChange={() => onChange(marcados < total)}
    />
  );
}

/** Nome na coluna principal: botão (foco por teclado) que abre a gaveta da linha. */
export function RowTitle({ children }: { children: ReactNode }) {
  return (
    <button type="button" className="tabela__nome" data-abre-linha>
      {children}
    </button>
  );
}
