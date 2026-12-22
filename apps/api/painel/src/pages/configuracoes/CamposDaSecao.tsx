/*
 * Campos de cada seção (o corpo do modal de edição). Recebe o rascunho (cópia só das chaves da
 * seção) e `set(chave, valor)`; quem salva é o ModalSecao. Toda chave de settings tem campo aqui.
 */
import {
  INSTALLMENT_FEE_KEYS,
  installmentOption,
  parseInstallmentFees,
  type SettingsKey,
} from "@casamento/shared";
import { useState } from "react";
import { formatBRL } from "../../format.ts";
import { normalizar } from "../../lib/texto.ts";
import { Checkbox, Field, Icon, Input, SearchInput, Select, Textarea } from "../../ui/index.ts";
import {
  CampoNumero,
  DateTimeField,
  ListaDeTextos,
  ListEditor,
  PaletaEditor,
  VenueFields,
  type Item,
} from "./editores.tsx";
import { slugDe, type Valores } from "./secoes.ts";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const lista = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => String(x ?? "")) : []);
const texto = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export interface PropsCampos {
  id: string;
  valores: Valores;
  set: (k: SettingsKey, v: unknown) => void;
  /** Quantos presentes usam cada categoria (slug → n). */
  usoCategorias: Record<string, number>;
}

const FUSOS: [string, string][] = [
  ["America/Sao_Paulo", "São Paulo (horário de Brasília)"],
  ["America/Fortaleza", "Fortaleza e Nordeste (horário de Brasília)"],
  ["America/Manaus", "Manaus (horário do Amazonas)"],
  ["America/Rio_Branco", "Rio Branco (horário do Acre)"],
  ["America/Noronha", "Fernando de Noronha"],
  ["Europe/Lisbon", "Lisboa"],
];

export function CamposDaSecao({ id, valores: v, set, usoCategorias }: PropsCampos) {
  switch (id) {
    case "casal":
      return <Casal v={v} set={set} />;
    case "locais":
      return <Locais v={v} set={set} />;
    case "programacao":
      return (
        <ListEditor
          items={lista(v["schedule.items"])}
          fields={[
            { key: "time", label: "Horário", hint: "Ex.: 16h" },
            { key: "title", label: "Título" },
            { key: "text", label: "Descrição", type: "textarea", wide: true },
          ]}
          blank={{ time: "", title: "", text: "" }}
          itemName={(it, i) => texto(it.title) || `Momento ${i + 1}`}
          addLabel="Adicionar momento"
          vazio="Nenhum momento na programação."
          onChange={(x) => set("schedule.items", x)}
        />
      );
    case "prazo":
      return (
        <DateTimeField
          label="Prazo para confirmar presença"
          hint="Depois disso o site não aceita respostas e mostra o contato de vocês. Horário de Brasília."
          value={texto(v["rsvp.deadline"])}
          onChange={(iso) => set("rsvp.deadline", iso)}
        />
      );
    case "contato":
      return <Contato v={v} set={set} />;
    case "categorias":
      return <Categorias v={v} set={set} uso={usoCategorias} />;
    case "pagamento":
      return (
        <>
          <Field
            label="Taxa do cartão (%)"
            hint="Somada quando o convidado escolhe cobrir a taxa; também desconta no valor líquido do Início e dos pedidos. De 0 a 20."
          >
            <CampoNumero
              value={
                typeof v["payments.card_fee_percent"] === "number"
                  ? v["payments.card_fee_percent"]
                  : null
              }
              onChange={(n) => set("payments.card_fee_percent", n)}
            />
          </Field>
          <JurosParcelamento v={v} set={set} />
        </>
      );
    case "traje":
      return <Traje v={v} set={set} />;
    case "hospedagem":
      return (
        <ListEditor
          items={lista(v["accommodation.items"])}
          fields={[
            { key: "name", label: "Nome" },
            { key: "distance", label: "Distância", hint: "Ex.: 10 min do local" },
            { key: "url", label: "Site", optional: true, type: "url", wide: true },
            { key: "note", label: "Observação", type: "textarea", wide: true },
          ]}
          blank={{ name: "", distance: "", url: null, note: "" }}
          itemName={(it, i) => texto(it.name) || `Hospedagem ${i + 1}`}
          addLabel="Adicionar sugestão"
          vazio="Nenhuma sugestão de hospedagem."
          onChange={(x) => set("accommodation.items", x)}
        />
      );
    case "chegar":
      return (
        <Field
          label="Como chegar"
          hint="Carro, aplicativo, estacionamento. Separe os parágrafos com uma linha em branco."
        >
          <Textarea
            rows={8}
            value={texto(v["accommodation.how_to_get_there"])}
            onChange={(e) => set("accommodation.how_to_get_there", e.target.value)}
          />
        </Field>
      );
    case "duvidas":
      return <Duvidas v={v} set={set} />;
    case "historia":
      return <Historia v={v} set={set} />;
    case "galeria":
      return <Galeria v={v} set={set} />;
    case "manual":
      return <Manual v={v} set={set} />;
    case "seo":
      return <Seo v={v} set={set} />;
    default:
      return null;
  }
}

type P = { v: Valores; set: PropsCampos["set"] };

function Casal({ v, set }: P) {
  const fuso = texto(v["wedding.timezone"]);
  const opcoes =
    FUSOS.some(([z]) => z === fuso) || !fuso ? FUSOS : [[fuso, fuso] as [string, string], ...FUSOS];
  return (
    <div className="cf-grade">
      <Field label="Nomes do casal">
        <Input
          data-autofocus
          value={texto(v["couple.names"])}
          onChange={(e) => set("couple.names", e.target.value)}
        />
      </Field>
      <Field label="Monograma" hint="Aparece no topo do site. Ex.: D & G">
        <Input
          value={texto(v["couple.monogram"])}
          maxLength={8}
          onChange={(e) => set("couple.monogram", e.target.value)}
        />
      </Field>
      <DateTimeField
        label="Data e hora do casamento"
        value={texto(v["wedding.datetime"])}
        onChange={(iso) => set("wedding.datetime", iso)}
      />
      <Field
        label="Fuso horário"
        hint="Quase sempre é o de Brasília. Muda só se a festa for em outro fuso."
      >
        <Select value={fuso} onChange={(e) => set("wedding.timezone", e.target.value)}>
          {opcoes.map(([z, nome]) => (
            <option key={z} value={z}>
              {nome}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

function Locais({ v, set }: P) {
  const [aba, setAba] = useState<"ceremony" | "reception">("ceremony");
  const chave = `${aba}.venue` as const;
  const cer = obj(v["ceremony.venue"]);
  return (
    <>
      <div className="cf-abas" role="tablist" aria-label="Escolher local">
        {(
          [
            ["ceremony", "Cerimônia"],
            ["reception", "Recepção"],
          ] as const
        ).map(([k, rotulo]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={aba === k}
            className="cf-aba"
            onClick={() => setAba(k)}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {aba === "reception" && (
        <div>
          <button
            type="button"
            className="btn btn--pequeno"
            onClick={() =>
              set("reception.venue", {
                ...obj(v["reception.venue"]),
                name: cer.name,
                address: cer.address,
                lat: cer.lat,
                lng: cer.lng,
                mapsUrl: cer.mapsUrl,
              })
            }
          >
            <Icon name="copiar" size={16} />
            Usar o mesmo local da cerimônia
          </button>
          <span className="sutil"> · só o horário continua o da recepção</span>
        </div>
      )}
      <VenueFields value={obj(v[chave])} onChange={(x) => set(chave, x)} />
      <p className="sutil-p">
        Latitude e longitude posicionam o ponto no mapa do site. Se estiverem vazias, o site usa só
        o link do mapa.
      </p>
    </>
  );
}

/** Presente de exemplo na tabela de juros (R$ 100,00). */
const EXEMPLO_CENTS = 10_000;

/**
 * Tabela de juros do parcelamento: um percentual por número de parcelas (2x a 12x), com o
 * exemplo de um presente de R$ 100,00 ao lado.
 */
function JurosParcelamento({ v, set }: P) {
  const atual = obj(v["payments.installment_fees"]);
  const tabela = parseInstallmentFees(atual);
  return (
    <div>
      <p className="sutil-p">
        <strong>Juros do parcelamento no cartão (%).</strong> Somados ao valor quando o convidado
        parcela (à vista não tem acréscimo). Confira com as taxas de parcelamento da conta no Asaas.
        Até 12x; parcelas abaixo de R$ 5,00 não aparecem para o convidado.
      </p>
      <div className="tabela-caixa">
        <table className="tabela" data-testid="installment-fees">
          <thead>
            <tr>
              <th scope="col">Parcelas</th>
              <th scope="col">Juros (%)</th>
              <th scope="col">Exemplo: presente de {formatBRL(EXEMPLO_CENTS)}</th>
            </tr>
          </thead>
          <tbody>
            {INSTALLMENT_FEE_KEYS.map((k) => {
              const opcao = installmentOption(EXEMPLO_CENTS, Number(k), tabela);
              const valor = atual[k];
              return (
                <tr key={k}>
                  <td>
                    <strong>{k}x</strong>
                  </td>
                  <td>
                    <CampoNumero
                      aria-label={`Juros em ${k}x (%)`}
                      value={typeof valor === "number" ? valor : null}
                      onChange={(n) => set("payments.installment_fees", { ...atual, [k]: n })}
                    />
                  </td>
                  <td>
                    {opcao
                      ? `${k}x de ${formatBRL(opcao.installmentCents)} · total ${formatBRL(opcao.totalCents)}`
                      : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Contato({ v, set }: P) {
  const c = obj(v["couple.contact"]);
  const up = (k: string, val: string) => set("couple.contact", { ...c, [k]: val });
  return (
    <div className="cf-grade">
      <Field label="WhatsApp da Dani" hint="Só números, com 55 e DDD: 5524999990000.">
        <Input
          data-autofocus
          inputMode="numeric"
          value={texto(c.whatsappDani)}
          onChange={(e) => up("whatsappDani", e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      <Field label="WhatsApp do Gustavo" optional hint="Mesmo formato.">
        <Input
          inputMode="numeric"
          value={texto(c.whatsappGustavo)}
          onChange={(e) => up("whatsappGustavo", e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      <Field
        label="Frase do contato"
        className="cf-largo"
        hint="Aparece junto dos botões de WhatsApp."
      >
        <Textarea
          rows={3}
          value={texto(c.message)}
          onChange={(e) => up("message", e.target.value)}
        />
      </Field>
    </div>
  );
}

function Categorias({ v, set, uso }: P & { uso: Record<string, number> }) {
  const itens = lista(v["gifts.categories"]);
  const up = (i: number, label: string) =>
    set(
      "gifts.categories",
      itens.map((c, j) => (j === i ? { ...c, label } : c)),
    );
  return (
    <div className="cf-lista">
      <ul className="cf-lista__itens">
        {itens.map((c, i) => {
          const slug = texto(c.slug);
          const n = slug ? (uso[slug] ?? 0) : 0;
          const nome = texto(c.label) || `Categoria ${i + 1}`;
          return (
            <li key={i} className="cf-cat">
              <Field label={`Nome da categoria ${i + 1}`}>
                <Input
                  value={texto(c.label)}
                  placeholder="Nome da categoria"
                  onChange={(e) => up(i, e.target.value)}
                />
              </Field>
              <div className="cf-cat__info">
                <span className="sutil">
                  Código: <code>{slug || slugDe(texto(c.label)) || "(preencha o nome)"}</code>
                </span>
                <span className="sutil">
                  {n > 0
                    ? `Em uso por ${n} ${n === 1 ? "presente" : "presentes"}`
                    : "Nenhum presente ainda"}
                </span>
              </div>
              <div className="cf-item__acoes">
                <button
                  type="button"
                  className="btn btn--fantasma btn--icone btn--pequeno"
                  disabled={i === 0}
                  aria-label={`Subir ${nome}`}
                  onClick={() => set("gifts.categories", troca(itens, i, -1))}
                >
                  <Icon name="seta-cima" />
                </button>
                <button
                  type="button"
                  className="btn btn--fantasma btn--icone btn--pequeno"
                  disabled={i === itens.length - 1}
                  aria-label={`Descer ${nome}`}
                  onClick={() => set("gifts.categories", troca(itens, i, 1))}
                >
                  <Icon name="seta-baixo" />
                </button>
                <button
                  type="button"
                  className="btn btn--perigo-texto btn--icone btn--pequeno"
                  disabled={n > 0 || itens.length < 2}
                  title={
                    n > 0
                      ? `Não dá para remover: em uso por ${n} ${n === 1 ? "presente" : "presentes"}`
                      : undefined
                  }
                  aria-label={
                    n > 0
                      ? `Não dá para remover ${nome}: em uso por ${n} ${n === 1 ? "presente" : "presentes"}`
                      : `Remover ${nome}`
                  }
                  onClick={() =>
                    set(
                      "gifts.categories",
                      itens.filter((_, j) => j !== i),
                    )
                  }
                >
                  <Icon name="excluir" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="sutil-p">
        A ordem daqui é a do filtro no site. O código é gerado a partir do nome e não muda depois.
        Uma categoria com presentes não pode ser removida: mude antes os presentes dela para outra
        categoria.
      </p>
      <div>
        <button
          type="button"
          className="btn"
          onClick={() => set("gifts.categories", [...itens, { slug: "", label: "" }])}
        >
          <Icon name="mais" />
          Adicionar categoria
        </button>
      </div>
    </div>
  );
}

function troca<T>(a: T[], i: number, d: number): T[] {
  const n = [...a];
  const [x] = n.splice(i, 1);
  n.splice(i + d, 0, x!);
  return n;
}

function Traje({ v, set }: P) {
  const d = obj(v.dresscode);
  const up = (k: string, val: unknown) => set("dresscode", { ...d, [k]: val });
  return (
    <>
      <Field label="Orientação de roupa" hint="É o texto que os convidados leem na página do site.">
        <Textarea
          data-autofocus
          rows={4}
          value={texto(d.text)}
          onChange={(e) => up("text", e.target.value)}
        />
      </Field>
      <PaletaEditor
        label="Paleta de cores"
        items={lista(d.palette)}
        onChange={(x) => up("palette", x)}
      />
      <ListaDeTextos
        label="O que evitar"
        hint="Cada linha vira um item (ex.: branco e off-white). Pode ficar vazio."
        items={strs(d.avoid)}
        onChange={(x) => up("avoid", x)}
        addLabel="Adicionar item"
        nomeItem="Item a evitar"
      />
    </>
  );
}

function Duvidas({ v, set }: P) {
  const [busca, setBusca] = useState("");
  const itens = lista(v["faq.items"]);
  const q = normalizar(busca);
  const mostrados = q
    ? itens.filter((it) => normalizar(`${texto(it.question)} ${texto(it.answer)}`).includes(q))
        .length
    : itens.length;
  return (
    <>
      <div className="cf-busca-interna">
        <SearchInput
          label="Buscar nas dúvidas"
          placeholder="Buscar nas dúvidas"
          value={busca}
          onChange={setBusca}
        />
        <span className="sutil" aria-live="polite">
          {q ? `${mostrados} de ${itens.length} dúvidas` : `${itens.length} dúvidas`}
        </span>
      </div>
      <ListEditor
        items={itens}
        fields={[
          { key: "question", label: "Pergunta", wide: true },
          { key: "answer", label: "Resposta", type: "textarea", wide: true },
        ]}
        blank={{ question: "", answer: "" }}
        itemName={(it, i) => texto(it.question) || `Pergunta ${i + 1}`}
        addLabel="Adicionar dúvida"
        visivel={(it) => {
          const t = `${texto(it.question)} ${texto(it.answer)}`;
          // Item em branco (recém-adicionado) fica à vista para ser preenchido.
          return !q || !t.trim() || normalizar(t).includes(q);
        }}
        semOrdem={Boolean(q)}
        nota={
          q
            ? "Com a busca ligada, subir e descer ficam desativados. Limpe a busca para reordenar."
            : undefined
        }
        vazio={q ? "Nenhuma dúvida com essa busca." : "Nenhuma dúvida ainda."}
        onChange={(x) => set("faq.items", x)}
      />
    </>
  );
}

function Historia({ v, set }: P) {
  const itens = lista(v["story.items"]);
  const proximo =
    itens.reduce((m, it) => Math.max(m, Number(/(\d+)$/.exec(texto(it.id))?.[1] ?? 0)), 0) + 1;
  return (
    <ListEditor
      items={itens}
      fields={[
        { key: "when", label: "Quando", hint: "Ex.: 2019" },
        { key: "title", label: "Título" },
        { key: "text", label: "Texto", type: "textarea", wide: true },
        { key: "image", label: "Imagem (caminho)", hint: "Ex.: /fotos/x.jpg, na pasta do site." },
        { key: "imageAlt", label: "Descrição da imagem", hint: "Para quem não enxerga a foto." },
        { key: "id", label: "Identificador", hint: "Interno, não aparece no site. Não repita." },
      ]}
      blank={{ id: `momento-${proximo}`, when: "", title: "", text: "", image: "/", imageAlt: "" }}
      itemName={(it, i) => texto(it.title) || `Momento ${i + 1}`}
      addLabel="Adicionar momento"
      vazio="Nenhum momento na história."
      onChange={(x) => set("story.items", x)}
    />
  );
}

function Galeria({ v, set }: P) {
  return (
    <>
      <Checkbox
        label="Mostrar “fotos oficiais em breve” na galeria"
        checked={Boolean(v["gallery.official_soon"])}
        onChange={(e) => set("gallery.official_soon", e.target.checked)}
      />
      <ListEditor
        label="Fotos"
        items={lista(v["gallery.items"])}
        fields={[
          { key: "src", label: "Imagem (caminho)", hint: "Ex.: /fotos/x.jpg", wide: true },
          { key: "alt", label: "Descrição", wide: true },
          { key: "width", label: "Largura (px)", type: "number" },
          { key: "height", label: "Altura (px)", type: "number" },
        ]}
        blank={{ src: "/", alt: "", width: 1200, height: 800 }}
        itemName={(it, i) => texto(it.alt) || `Foto ${i + 1}`}
        addLabel="Adicionar foto"
        vazio="Nenhuma foto na galeria."
        onChange={(x) => set("gallery.items", x)}
      />
    </>
  );
}

function Seo({ v, set }: P) {
  const s = obj(v.seo);
  const up = (k: string, val: string) => set("seo", { ...s, [k]: val });
  return (
    <div className="cf-grade">
      <Field
        label="Título da página"
        hint="Ideal até 60 caracteres. Aparece no Google e na aba."
        className="cf-largo"
      >
        <Input
          data-autofocus
          value={texto(s.title)}
          onChange={(e) => up("title", e.target.value)}
        />
      </Field>
      <Field label="Descrição" hint="Ideal até 160 caracteres." className="cf-largo">
        <Textarea
          rows={3}
          value={texto(s.description)}
          onChange={(e) => up("description", e.target.value)}
        />
      </Field>
      <Field label="Título ao compartilhar" className="cf-largo">
        <Input value={texto(s.ogTitle)} onChange={(e) => up("ogTitle", e.target.value)} />
      </Field>
      <Field label="Descrição ao compartilhar" className="cf-largo">
        <Textarea
          rows={3}
          value={texto(s.ogDescription)}
          onChange={(e) => up("ogDescription", e.target.value)}
        />
      </Field>
    </div>
  );
}

/** Manual dos padrinhos: todos os campos do schema, em blocos. Partes em branco saem ao salvar. */
function Manual({ v, set }: P) {
  const m = obj(v["godparents.manual"]);
  const up = (k: string, val: unknown) => set("godparents.manual", { ...m, [k]: val });
  const sub = (k: string) => obj(m[k]);
  const upSub = (k: string, campo: string, val: unknown) => up(k, { ...sub(k), [campo]: val });
  const insp = obj(sub("bridesmaids").inspiration);
  const music = sub("music");
  return (
    <>
      <section className="cf-bloco" aria-labelledby="mn-conv">
        <h3 id="mn-conv" className="titulo-secao">
          Convite
        </h3>
        <Field label="Texto do convite para ser padrinho ou madrinha" optional>
          <Textarea
            data-autofocus
            rows={4}
            value={texto(m.invitation)}
            onChange={(e) => up("invitation", e.target.value)}
          />
        </Field>
      </section>

      <section className="cf-bloco" aria-labelledby="mn-roupa">
        <h3 id="mn-roupa" className="titulo-secao">
          Roupa
        </h3>
        <Field label="Traje dos padrinhos">
          <Textarea
            rows={3}
            value={texto(m.dressCode)}
            onChange={(e) => up("dressCode", e.target.value)}
          />
        </Field>
        <div className="cf-grade">
          <Field label="Madrinhas" optional className="cf-largo">
            <Textarea
              rows={3}
              value={texto(sub("bridesmaids").text)}
              onChange={(e) => upSub("bridesmaids", "text", e.target.value)}
            />
          </Field>
          <Field label="Cor de inspiração das madrinhas" optional>
            <Input
              value={texto(insp.name)}
              placeholder="Azul serenity"
              onChange={(e) =>
                upSub("bridesmaids", "inspiration", { ...insp, name: e.target.value })
              }
            />
          </Field>
          <Field label="Código da cor" optional hint="Ex.: #92A8D1">
            <Input
              value={texto(insp.hex)}
              maxLength={7}
              placeholder="#92A8D1"
              onChange={(e) =>
                upSub("bridesmaids", "inspiration", { ...insp, hex: e.target.value })
              }
            />
          </Field>
          <Field label="Padrinhos" optional className="cf-largo">
            <Textarea
              rows={3}
              value={texto(sub("groomsmen").text)}
              onChange={(e) => upSub("groomsmen", "text", e.target.value)}
            />
          </Field>
          <Field label="Resumo do traje dos padrinhos" optional className="cf-largo">
            <Input
              value={texto(sub("groomsmen").summary)}
              onChange={(e) => upSub("groomsmen", "summary", e.target.value)}
            />
          </Field>
        </div>
        <PaletaEditor
          label="Paleta de cores"
          items={lista(m.palette)}
          onChange={(x) => up("palette", x)}
        />
      </section>

      <section className="cf-bloco" aria-labelledby="mn-prog">
        <h3 id="mn-prog" className="titulo-secao">
          Horários do grande dia
        </h3>
        <ListEditor
          items={lista(m.schedule)}
          fields={[
            { key: "time", label: "Horário", hint: "Ex.: 14h" },
            { key: "text", label: "O que acontece", wide: true },
          ]}
          blank={{ time: "", text: "" }}
          itemName={(it, i) => `${texto(it.time)} ${texto(it.text)}`.trim() || `Horário ${i + 1}`}
          addLabel="Adicionar horário"
          vazio="Nenhum horário."
          onChange={(x) => up("schedule", x)}
        />
      </section>

      <section className="cf-bloco" aria-labelledby="mn-miss">
        <h3 id="mn-miss" className="titulo-secao">
          Missões
        </h3>
        <ListEditor
          items={lista(m.missions)}
          fields={[
            { key: "title", label: "Título", wide: true },
            { key: "text", label: "Texto", type: "textarea", wide: true },
          ]}
          blank={{ title: "", text: "" }}
          itemName={(it, i) => texto(it.title) || `Missão ${i + 1}`}
          addLabel="Adicionar missão"
          vazio="Nenhuma missão."
          onChange={(x) => up("missions", x)}
        />
        <Field label="Frase final das missões" optional>
          <Textarea
            rows={2}
            value={texto(m.missionsClosing)}
            onChange={(e) => up("missionsClosing", e.target.value)}
          />
        </Field>
      </section>

      <section className="cf-bloco" aria-labelledby="mn-mus">
        <h3 id="mn-mus" className="titulo-secao">
          Música
        </h3>
        <div className="cf-grade">
          <Field label="Texto da playlist" optional className="cf-largo">
            <Textarea
              rows={2}
              value={texto(music.text)}
              onChange={(e) => upSub("music", "text", e.target.value)}
            />
          </Field>
          <Field label="Link da playlist" optional className="cf-largo">
            <Input
              type="url"
              inputMode="url"
              value={texto(music.playlistUrl)}
              onChange={(e) => upSub("music", "playlistUrl", e.target.value)}
            />
          </Field>
          <Field label="Texto do álbum" optional className="cf-largo">
            <Textarea
              rows={2}
              value={texto(music.albumText)}
              onChange={(e) => upSub("music", "albumText", e.target.value)}
            />
          </Field>
          <Field label="Link do álbum de fotos" optional className="cf-largo">
            <Input
              type="url"
              inputMode="url"
              value={texto(music.albumUrl)}
              onChange={(e) => upSub("music", "albumUrl", e.target.value)}
            />
          </Field>
        </div>
      </section>

      <section className="cf-bloco" aria-labelledby="mn-dia">
        <h3 id="mn-dia" className="titulo-secao">
          Orientações
        </h3>
        <ListaDeTextos
          label="Para o grande dia"
          items={strs(m.bigDay)}
          onChange={(x) => up("bigDay", x)}
          addLabel="Adicionar orientação"
          nomeItem="Orientação"
        />
        <ListaDeTextos
          label="Observações"
          items={strs(m.notes)}
          onChange={(x) => up("notes", x)}
          addLabel="Adicionar observação"
          nomeItem="Observação"
        />
      </section>

      <section className="cf-bloco" aria-labelledby="mn-ver">
        <h3 id="mn-ver" className="titulo-secao">
          Versículo
        </h3>
        <div className="cf-grade">
          <Field label="Texto" optional className="cf-largo">
            <Textarea
              rows={2}
              value={texto(sub("verse").text)}
              onChange={(e) => upSub("verse", "text", e.target.value)}
            />
          </Field>
          <Field label="Referência" optional hint="Ex.: Eclesiastes 4:9">
            <Input
              value={texto(sub("verse").reference)}
              onChange={(e) => upSub("verse", "reference", e.target.value)}
            />
          </Field>
        </div>
      </section>
    </>
  );
}
