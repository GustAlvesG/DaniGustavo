/*
 * Peças de edição das Configurações (reaproveitadas da tela antiga, agora com as peças de ui/):
 * ListEditor (lista de itens com subir/descer/remover), VenueFields, DateTimeField, mais
 * ListaDeTextos e PaletaEditor para o traje e o manual dos padrinhos.
 */
import { useId, useState, type ReactNode } from "react";
import { isoToLocalInput, localInputToIso } from "../../format.ts";
import { Field, Icon, Input, Textarea } from "../../ui/index.ts";

export type Item = Record<string, unknown>;

export interface CampoDeLista {
  key: string;
  label: string;
  type?: "text" | "textarea" | "number" | "url";
  wide?: boolean;
  hint?: ReactNode;
  optional?: boolean;
  placeholder?: string;
}

const texto = (v: unknown) => (v === null || v === undefined ? "" : String(v));

function mover<T>(itens: T[], i: number, d: number): T[] {
  const nova = [...itens];
  const [x] = nova.splice(i, 1);
  nova.splice(i + d, 0, x!);
  return nova;
}

/** Botões subir / descer / remover de um item. */
function Acoes({
  i,
  total,
  nome,
  onMover,
  onRemover,
  semOrdem,
  semRemover,
}: {
  i: number;
  total: number;
  nome: string;
  onMover: (d: number) => void;
  onRemover: () => void;
  semOrdem?: boolean;
  semRemover?: boolean;
}) {
  return (
    <div className="cf-item__acoes">
      <button
        type="button"
        className="btn btn--fantasma btn--icone btn--pequeno"
        disabled={semOrdem || i === 0}
        onClick={() => onMover(-1)}
        aria-label={`Subir ${nome}`}
      >
        <Icon name="seta-cima" />
      </button>
      <button
        type="button"
        className="btn btn--fantasma btn--icone btn--pequeno"
        disabled={semOrdem || i === total - 1}
        onClick={() => onMover(1)}
        aria-label={`Descer ${nome}`}
      >
        <Icon name="seta-baixo" />
      </button>
      <button
        type="button"
        className="btn btn--perigo-texto btn--icone btn--pequeno"
        disabled={semRemover}
        onClick={onRemover}
        aria-label={`Remover ${nome}`}
      >
        <Icon name="excluir" />
      </button>
    </div>
  );
}

/** Lista editável (programação, dúvidas, hospedagem, história, galeria): campos por item. */
export function ListEditor({
  label,
  items,
  fields,
  blank,
  onChange,
  itemName,
  addLabel = "Adicionar item",
  visivel,
  semOrdem,
  nota,
  vazio,
}: {
  label?: string;
  items: Item[];
  fields: CampoDeLista[];
  blank: Item;
  onChange: (items: Item[]) => void;
  itemName: (item: Item, i: number) => string;
  addLabel?: string;
  /** Filtro de exibição (busca): os itens escondidos continuam na lista. */
  visivel?: (item: Item, i: number) => boolean;
  /** Desliga subir/descer (ex.: com a busca ligada). */
  semOrdem?: boolean;
  nota?: ReactNode;
  vazio?: string;
}) {
  const set = (i: number, key: string, value: unknown) =>
    onChange(items.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
  const mostrados = items
    .map((it, i) => ({ it, i }))
    .filter(({ it, i }) => !visivel || visivel(it, i));
  return (
    <div className="cf-lista">
      {label && <div className="rotulo">{label}</div>}
      {mostrados.length === 0 && (
        <p className="sutil-p cf-lista__vazio">{vazio ?? "Nada por aqui ainda."}</p>
      )}
      <ul className="cf-lista__itens">
        {mostrados.map(({ it, i }) => {
          const nome = itemName(it, i);
          return (
            <li key={i}>
              <fieldset className="cf-item">
                <legend className="so-leitor">{nome}</legend>
                <div className="cf-item__topo">
                  <span className="cf-item__num">{i + 1}</span>
                  <span className="cf-item__nome">{nome}</span>
                  <Acoes
                    i={i}
                    total={items.length}
                    nome={nome}
                    semOrdem={semOrdem}
                    onMover={(d) => onChange(mover(items, i, d))}
                    onRemover={() => onChange(items.filter((_, j) => j !== i))}
                  />
                </div>
                <div className="cf-grade">
                  {fields.map((f) => (
                    <Field
                      key={f.key}
                      label={f.label}
                      hint={f.hint}
                      optional={f.optional}
                      className={f.wide ? "cf-largo" : undefined}
                    >
                      {f.type === "textarea" ? (
                        <Textarea
                          rows={3}
                          placeholder={f.placeholder}
                          value={texto(it[f.key])}
                          onChange={(e) => set(i, f.key, e.target.value)}
                        />
                      ) : (
                        <Input
                          type={f.type === "number" ? "number" : "text"}
                          inputMode={
                            f.type === "number" ? "numeric" : f.type === "url" ? "url" : undefined
                          }
                          placeholder={f.placeholder}
                          value={texto(it[f.key])}
                          onChange={(e) => {
                            const v = e.target.value;
                            set(i, f.key, f.type === "number" ? (v === "" ? null : Number(v)) : v);
                          }}
                        />
                      )}
                    </Field>
                  ))}
                </div>
              </fieldset>
            </li>
          );
        })}
      </ul>
      {nota && <p className="sutil-p">{nota}</p>}
      <div>
        <button type="button" className="btn" onClick={() => onChange([...items, { ...blank }])}>
          <Icon name="mais" />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

/** Lista de frases soltas (observações, o que evitar, orientações do grande dia). */
export function ListaDeTextos({
  label,
  hint,
  items,
  onChange,
  addLabel,
  placeholder,
  nomeItem,
}: {
  label: string;
  hint?: ReactNode;
  items: string[];
  onChange: (items: string[]) => void;
  addLabel: string;
  placeholder?: string;
  nomeItem: string;
}) {
  const id = useId();
  return (
    <div className="cf-lista">
      <div className="rotulo" id={id}>
        {label}
      </div>
      {hint && <p className="sutil-p">{hint}</p>}
      <ul className="cf-lista__itens" aria-labelledby={id}>
        {items.map((t, i) => (
          <li key={i} className="cf-texto">
            <Field label={`${nomeItem} ${i + 1}`} hideLabel>
              <Input
                value={t}
                placeholder={placeholder}
                onChange={(e) => onChange(items.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </Field>
            <Acoes
              i={i}
              total={items.length}
              nome={`${nomeItem} ${i + 1}`}
              onMover={(d) => onChange(mover(items, i, d))}
              onRemover={() => onChange(items.filter((_, j) => j !== i))}
            />
          </li>
        ))}
      </ul>
      <div>
        <button type="button" className="btn" onClick={() => onChange([...items, ""])}>
          <Icon name="mais" />
          {addLabel}
        </button>
      </div>
    </div>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Paleta de cores (nome + código #RRGGBB com amostra). */
export function PaletaEditor({
  label,
  items,
  onChange,
}: {
  label: string;
  items: Item[];
  onChange: (items: Item[]) => void;
}) {
  const set = (i: number, k: string, v: string) =>
    onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
  return (
    <div className="cf-lista">
      <div className="rotulo">{label}</div>
      <ul className="cf-lista__itens">
        {items.map((c, i) => {
          const hex = texto(c.hex);
          return (
            <li key={i} className="cf-cor">
              <span
                className="cf-cor__amostra"
                aria-hidden="true"
                style={{ background: HEX.test(hex) ? hex : "#ffffff" }}
              />
              <Field label={`Nome da cor ${i + 1}`} hideLabel>
                <Input
                  value={texto(c.name)}
                  placeholder="Nome da cor"
                  onChange={(e) => set(i, "name", e.target.value)}
                />
              </Field>
              <Field label={`Código da cor ${i + 1}`} hideLabel>
                <Input
                  value={hex}
                  placeholder="#92A8D1"
                  maxLength={7}
                  onChange={(e) => set(i, "hex", e.target.value)}
                />
              </Field>
              <button
                type="button"
                className="btn btn--perigo-texto btn--icone btn--pequeno"
                onClick={() => onChange(items.filter((_, j) => j !== i))}
                aria-label={`Remover a cor ${texto(c.name) || i + 1}`}
              >
                <Icon name="excluir" />
              </button>
            </li>
          );
        })}
      </ul>
      <div>
        <button
          type="button"
          className="btn"
          onClick={() => onChange([...items, { name: "", hex: "#" }])}
        >
          <Icon name="mais" />
          Adicionar cor
        </button>
      </div>
    </div>
  );
}

export function DateTimeField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  value: string;
  onChange: (iso: string) => void;
}) {
  return (
    <Field label={label} hint={hint ?? "Horário de Brasília."}>
      <Input
        type="datetime-local"
        step={60}
        value={value ? isoToLocalInput(value).slice(0, 16) : ""}
        onChange={(e) => e.target.value && onChange(localInputToIso(e.target.value, value))}
      />
    </Field>
  );
}

/** Número decimal digitável ("-22," não vira NaN): guarda o texto enquanto a pessoa digita. */
export function CampoNumero({
  value,
  onChange,
  ...resto
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}) {
  const [bruto, setBruto] = useState<string | null>(null);
  const ler = (t: string) => {
    const n = Number(t.trim().replace(",", "."));
    return t.trim() === "" || Number.isNaN(n) ? null : n;
  };
  // Se o valor mudou por fora (ex.: "copiar da cerimônia"), vale o valor, não o texto antigo.
  const mostrar =
    bruto !== null && ler(bruto) === value ? bruto : value === null ? "" : String(value);
  return (
    <Input
      {...resto}
      inputMode="decimal"
      value={mostrar}
      onChange={(e) => {
        setBruto(e.target.value);
        onChange(ler(e.target.value));
      }}
    />
  );
}

/** Local da cerimônia ou da recepção. */
export function VenueFields({ value, onChange }: { value: Item; onChange: (v: Item) => void }) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return (
    <div className="cf-grade">
      <Field label="Nome do local">
        <Input value={texto(value.name)} onChange={(e) => set("name", e.target.value)} />
      </Field>
      <Field label="Horário" hint="Texto livre, ex.: 16h.">
        <Input value={texto(value.time)} onChange={(e) => set("time", e.target.value)} />
      </Field>
      <Field label="Endereço" className="cf-largo">
        <Input value={texto(value.address)} onChange={(e) => set("address", e.target.value)} />
      </Field>
      <Field
        label="Link do mapa"
        optional
        hint="Vazio: o site monta o link do Google Maps pelo endereço ou pelas coordenadas."
        className="cf-largo"
      >
        <Input
          type="url"
          inputMode="url"
          value={texto(value.mapsUrl)}
          onChange={(e) => set("mapsUrl", e.target.value.trim() || null)}
        />
      </Field>
      <Field label="Latitude" optional hint="Ex.: -22.5231">
        <CampoNumero value={num(value.lat)} onChange={(n) => set("lat", n)} />
      </Field>
      <Field label="Longitude" optional hint="Ex.: -44.1040">
        <CampoNumero value={num(value.lng)} onChange={(n) => set("lng", n)} />
      </Field>
    </div>
  );
}
