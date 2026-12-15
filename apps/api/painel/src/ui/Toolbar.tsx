/*
 * Barra de ferramentas das listas: busca, controle segmentado com contadores, popover de filtros
 * (rascunho com Limpar/Aplicar), menu de ordenação com direção e pílulas dos filtros ativos.
 * Busca/filtros/ordem são estado da tela; a lógica pura fica em lib/filtros.ts e lib/ordenar.ts.
 *
 *   <Toolbar>
 *     <SearchInput ... />  <Segmented ... />  <FilterPopover ... />  <SortMenu ... />
 *     <ActivePills ... />          ← vira a segunda linha
 *   </Toolbar>
 */
import { useState, type ReactNode } from "react";
import {
  alternar,
  contarAtivos,
  marcado,
  mostrando,
  type Filtros,
  type GrupoFiltro,
} from "../lib/filtros.ts";
import type { Direcao, Ordem } from "../lib/ordenar.ts";
import { Icon } from "./Icon.tsx";
import { MenuItem, MenuSeparador, Popover } from "./Popover.tsx";

/** Caixa branca da barra. Filhos diretos ficam na primeira linha; `segunda` vai embaixo. */
export function Toolbar({
  children,
  segunda,
  label = "Busca e filtros",
}: {
  children: ReactNode;
  segunda?: ReactNode;
  label?: string;
}) {
  return (
    <section className="ferramentas" aria-label={label}>
      <div className="ferramentas__linha">{children}</div>
      {segunda && <div className="ferramentas__linha">{segunda}</div>}
    </section>
  );
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Nome acessível ("Buscar convites e convidados"). */
  label: string;
  placeholder?: string;
  id?: string;
}) {
  return (
    <div className="busca" role="search">
      <span className="busca__lupa">
        <Icon name="buscar" />
      </span>
      <input
        id={id}
        className="ctl busca__campo"
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            e.stopPropagation();
            onChange("");
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="btn btn--fantasma btn--icone btn--pequeno busca__limpar"
          aria-label="Limpar busca"
          onClick={() => onChange("")}
        >
          <Icon name="fechar" />
        </button>
      )}
    </div>
  );
}

export interface OpcaoSegmentada<T extends string> {
  value: T;
  label: string;
  /** Contador ao lado ("Confirmados 9"). */
  count?: number;
}

/** Controle segmentado (grupo de botões aria-pressed). */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly OpcaoSegmentada<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="segm" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="segm__op"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && <span className="segm__n">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/**
 * Botão "Filtros (n)" com popover. Marcar opções mexe só no rascunho; "Aplicar" entrega o
 * rascunho, "Limpar" esvazia o rascunho. `counts[grupo][valor]` mostra quantos itens cada opção pega.
 */
export function FilterPopover({
  groups,
  value,
  onApply,
  counts,
  label = "Filtros",
}: {
  groups: readonly GrupoFiltro[];
  value: Filtros;
  onApply: (f: Filtros) => void;
  counts?: Readonly<Record<string, Readonly<Record<string, number>>>>;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rascunho, setRascunho] = useState<Filtros>(value);
  const n = contarAtivos(value);

  return (
    <Popover
      label={label}
      open={open}
      onOpenChange={(v) => {
        if (v) setRascunho(value);
        setOpen(v);
      }}
      folgado
      width="min(360px, calc(100vw - 32px))"
      button={
        <>
          <Icon name="filtros" />
          {label}
          {n > 0 && (
            <span className="btn__conta" aria-label={`${n} ${n === 1 ? "ativo" : "ativos"}`}>
              {n}
            </span>
          )}
        </>
      }
    >
      {(fechar) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApply(rascunho);
            fechar();
          }}
        >
          {groups.map((g) => (
            <fieldset key={g.id} className="filtros__grupo">
              <legend className="rotulo">{g.titulo}</legend>
              <div className="filtros__opcoes">
                {g.opcoes.map((o) => (
                  <label key={o.valor} className="marcar">
                    <input
                      type={g.escolha === "um" ? "radio" : "checkbox"}
                      name={g.escolha === "um" ? `filtro-${g.id}` : undefined}
                      className="chk"
                      checked={marcado(rascunho, g.id, o.valor)}
                      onChange={() => setRascunho((r) => alternar(r, g, o.valor))}
                      onClick={(e) => {
                        // Rádio já marcado: clicar de novo desmarca (o grupo é opcional).
                        if (g.escolha === "um" && marcado(rascunho, g.id, o.valor)) {
                          e.preventDefault();
                          setRascunho((r) => alternar(r, g, o.valor));
                        }
                      }}
                    />
                    {o.rotulo}
                    {counts?.[g.id]?.[o.valor] !== undefined && (
                      <span className="filtros__n">{counts[g.id]![o.valor]}</span>
                    )}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="pop__rodape">
            <button type="button" className="btn btn--fantasma" onClick={() => setRascunho({})}>
              Limpar
            </button>
            <button type="submit" className="btn btn--primario">
              Aplicar
            </button>
          </div>
        </form>
      )}
    </Popover>
  );
}

export interface OpcaoOrdem<K extends string> {
  value: K;
  label: string;
  /** Direção ao escolher esta opção (datas e valores costumam começar do maior). */
  dir?: Direcao;
}

/** "Ordenar: Nome" com as opções e, embaixo, Crescente/Decrescente. */
export function SortMenu<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly OpcaoOrdem<K>[];
  value: Ordem<K>;
  onChange: (o: Ordem<K>) => void;
}) {
  const atual = options.find((o) => o.value === value.chave);
  return (
    <Popover
      role="menu"
      label="Ordenar por"
      width="240px"
      button={
        <>
          <Icon name="ordenar" />
          Ordenar: {atual?.label ?? "—"}
        </>
      }
    >
      {(fechar) => (
        <>
          {options.map((o) => (
            <MenuItem
              key={o.value}
              checked={o.value === value.chave}
              onClick={() => {
                onChange({ chave: o.value, dir: o.dir ?? "asc" });
                fechar();
              }}
            >
              {o.label}
            </MenuItem>
          ))}
          <MenuSeparador />
          {(
            [
              ["asc", "Crescente"],
              ["desc", "Decrescente"],
            ] as const
          ).map(([dir, rotulo]) => (
            <MenuItem
              key={dir}
              checked={value.dir === dir}
              onClick={() => {
                onChange({ chave: value.chave, dir });
                fechar();
              }}
            >
              {rotulo}
            </MenuItem>
          ))}
        </>
      )}
    </Popover>
  );
}

export interface PilulaAtiva {
  key: string;
  label: string;
  onRemove: () => void;
}

/** Pílulas removíveis + "Limpar tudo" + "Mostrando X de Y" (anunciado ao mudar). */
export function ActivePills({
  pills,
  onClearAll,
  shown,
  total,
  unit,
  children,
}: {
  pills: readonly PilulaAtiva[];
  onClearAll: () => void;
  shown: number;
  total: number;
  /** "pessoas" → "Mostrando 3 de 62 pessoas". */
  unit?: string;
  /** Algo à direita do total (ex.: segmentado "Por convite / Por pessoa"). */
  children?: ReactNode;
}) {
  return (
    <div className="pilulas" style={{ flex: 1 }}>
      {pills.map((p) => (
        <button
          key={p.key}
          type="button"
          className="pilula"
          aria-label={`Remover filtro ${p.label}`}
          onClick={p.onRemove}
        >
          {p.label}
          <Icon name="fechar" size={14} />
        </button>
      ))}
      {pills.length > 0 && (
        <button
          type="button"
          className="btn btn--link"
          style={{ padding: "4px 6px" }}
          onClick={onClearAll}
        >
          Limpar tudo
        </button>
      )}
      <span className="pilulas__total" role="status">
        {mostrando(shown, total, unit)}
      </span>
      {children}
    </div>
  );
}
