/*
 * Configurações: lógica pura (sem React). Define as seções (cartões), a que chaves de settings
 * cada uma pertence, o resumo de cada cartão, a busca, o "Atualizado há X por Fulano", a
 * limpeza dos valores antes de salvar e o arquivo de backup. Testada em secoes.test.ts.
 */
import {
  DEFAULT_INSTALLMENT_FEES,
  parseInstallmentFees,
  type SettingMeta,
  type SettingsKey,
} from "@casamento/shared";
import { diasCorridos } from "../../lib/datas.ts";
import { casaBusca, normalizar } from "../../lib/texto.ts";

export type GrupoId =
  "casamento" | "convidados" | "presentes" | "conteudo" | "compartilhamento" | "conta";

export const GRUPOS: readonly { id: GrupoId; rotulo: string }[] = [
  { id: "casamento", rotulo: "Casamento" },
  { id: "convidados", rotulo: "Convidados" },
  { id: "presentes", rotulo: "Presentes" },
  { id: "conteudo", rotulo: "Conteúdo do site" },
  { id: "compartilhamento", rotulo: "Compartilhamento" },
  { id: "conta", rotulo: "Conta" },
];

export interface Secao {
  /** Vai no hash: #/configuracoes/:id. */
  id: string;
  grupo: GrupoId;
  titulo: string;
  desc: string;
  /** Chaves de settings que o modal grava (só estas vão no PUT). */
  keys: readonly SettingsKey[];
  tamanho: "p" | "m" | "g" | "gg";
  /** Cartões que não editam settings: abrem o modal de outra tela / da casca. */
  especial?: "lembretes" | "conta";
}

export const SECOES: readonly Secao[] = [
  {
    id: "casal",
    grupo: "casamento",
    titulo: "Casal e datas",
    desc: "Nomes, monograma, data e hora do casamento e fuso horário.",
    keys: ["couple.names", "couple.monogram", "wedding.datetime", "wedding.timezone"],
    tamanho: "m",
  },
  {
    id: "locais",
    grupo: "casamento",
    titulo: "Locais",
    desc: "Onde acontecem a cerimônia e a recepção.",
    keys: ["ceremony.venue", "reception.venue"],
    tamanho: "m",
  },
  {
    id: "programacao",
    grupo: "casamento",
    titulo: "Programação",
    desc: "O que acontece em cada horário. A lista aparece no site na ordem daqui.",
    keys: ["schedule.items"],
    tamanho: "g",
  },
  {
    id: "prazo",
    grupo: "convidados",
    titulo: "Prazo do RSVP",
    desc: "Data limite para os convidados responderem.",
    keys: ["rsvp.deadline"],
    tamanho: "p",
  },
  {
    id: "lembretes",
    grupo: "convidados",
    titulo: "Lembretes de RSVP",
    desc: "",
    keys: [],
    tamanho: "m",
    especial: "lembretes",
  },
  {
    id: "contato",
    grupo: "convidados",
    titulo: "Contato",
    desc: "Como os convidados falam com vocês.",
    keys: ["couple.contact"],
    tamanho: "m",
  },
  {
    id: "categorias",
    grupo: "presentes",
    titulo: "Categorias de presentes",
    desc: "Os grupos em que a lista de presentes é organizada.",
    keys: ["gifts.categories"],
    tamanho: "m",
  },
  {
    id: "pagamento",
    grupo: "presentes",
    titulo: "Pagamento",
    desc: "Quanto o cartão custa nos presentes e os juros do parcelamento.",
    keys: ["payments.card_fee_percent", "payments.installment_fees"],
    tamanho: "m",
  },
  {
    id: "traje",
    grupo: "conteudo",
    titulo: "Traje",
    desc: "Orientação de roupa, cores sugeridas e o que evitar.",
    keys: ["dresscode"],
    tamanho: "m",
  },
  {
    id: "hospedagem",
    grupo: "conteudo",
    titulo: "Hospedagem",
    desc: "Sugestões para quem vem de fora.",
    keys: ["accommodation.items"],
    tamanho: "g",
  },
  {
    id: "chegar",
    grupo: "conteudo",
    titulo: "Como chegar",
    desc: "Orientações de carro, aplicativo e estacionamento.",
    keys: ["accommodation.how_to_get_there"],
    tamanho: "m",
  },
  {
    id: "duvidas",
    grupo: "conteudo",
    titulo: "Dúvidas",
    desc: "Perguntas frequentes que aparecem no site.",
    keys: ["faq.items"],
    tamanho: "g",
  },
  {
    id: "historia",
    grupo: "conteudo",
    titulo: "Nossa história",
    desc: "Os momentos da página que conta como tudo começou.",
    keys: ["story.items"],
    tamanho: "g",
  },
  {
    id: "galeria",
    grupo: "conteudo",
    titulo: "Galeria",
    desc: "As fotos da página de fotos. Os arquivos ficam na pasta do site (veja docs/PERSONALIZAR.md).",
    keys: ["gallery.items", "gallery.official_soon"],
    tamanho: "g",
  },
  {
    id: "manual",
    grupo: "conteudo",
    titulo: "Manual dos padrinhos",
    desc: "Página reservada aos padrinhos e madrinhas.",
    keys: ["godparents.manual"],
    tamanho: "gg",
  },
  {
    id: "seo",
    grupo: "compartilhamento",
    titulo: "Prévia do link",
    desc: "Como o site aparece no Google e quando alguém compartilha o link no WhatsApp.",
    keys: ["seo"],
    tamanho: "m",
  },
  {
    id: "conta",
    grupo: "conta",
    titulo: "Trocar senha",
    desc: "",
    keys: [],
    tamanho: "p",
    especial: "conta",
  },
];

export const secaoPorId = (id: string | null | undefined) =>
  SECOES.find((s) => s.id === id) ?? null;

export const rotuloDoGrupo = (g: GrupoId) => GRUPOS.find((x) => x.id === g)?.rotulo ?? "";

/** Todas as chaves de settings que alguma seção edita (o teste confere que não falta nenhuma). */
export const CHAVES_EDITAVEIS: readonly SettingsKey[] = SECOES.flatMap((s) => [...s.keys]);

/* ------------------------------------------------------------------------ */
/* Valores                                                                   */
/* ------------------------------------------------------------------------ */

export type Valores = Partial<Record<SettingsKey, unknown>>;
type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const texto = (v: unknown) =>
  typeof v === "string" ? v : v === null || v === undefined ? "" : String(v);

export const copiar = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

/** Rascunho de uma seção: cópia só das chaves dela. */
export function rascunhoDe(secao: Secao, valores: Valores): Valores {
  const r: Valores = {};
  for (const k of secao.keys) r[k] = copiar(valores[k] ?? valorPadrao(k));
  return r;
}

/** Valor para a chave ainda vazia no banco (o editor precisa de algo para mostrar). */
export function valorPadrao(k: SettingsKey): unknown {
  switch (k) {
    case "ceremony.venue":
    case "reception.venue":
      return { name: "", address: "", time: "", lat: null, lng: null, mapsUrl: null };
    case "couple.contact":
      return { whatsappDani: "", whatsappGustavo: "", message: "" };
    case "dresscode":
      return { text: "", palette: [], avoid: [] };
    case "seo":
      return { title: "", description: "", ogTitle: "", ogDescription: "" };
    case "godparents.manual":
      return { dressCode: "", schedule: [], palette: [], notes: [] };
    case "gallery.official_soon":
      return false;
    case "wedding.timezone":
      return "America/Sao_Paulo";
    case "payments.card_fee_percent":
      return 0;
    case "payments.installment_fees":
      // Sem a tabela salva ainda: começa pela padrão (o site já usa a mesma).
      return { ...DEFAULT_INSTALLMENT_FEES };
    case "couple.names":
    case "couple.monogram":
    case "wedding.datetime":
    case "rsvp.deadline":
    case "accommodation.how_to_get_there":
      return "";
    default:
      return [];
  }
}

export const ehIgual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------------------------------ */
/* Datas e telefones para os resumos                                         */
/* ------------------------------------------------------------------------ */

const TZ = "America/Sao_Paulo";

export function dataLonga(iso: string, comSemana = true): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    ...(comSemana ? { weekday: "long" as const } : {}),
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** "16h" ou "16h30". */
export function horaCurta(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const h = Number(partes.find((p) => p.type === "hour")?.value ?? 0);
  const m = partes.find((p) => p.type === "minute")?.value ?? "00";
  return m === "00" ? `${h}h` : `${h}h${m}`;
}

/** 5524999990000 → "(24) 99999-0000" (sem o 55). Vazio vira "". */
export function telefoneBonito(digitos: string): string {
  const d = digitos.replace(/\D/g, "");
  const local = d.length >= 12 && d.startsWith("55") ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return local;
}

export function cortar(t: string, n: number): string {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length > n ? `${s.slice(0, n - 1).trim()}…` : s;
}

export const listaE = (a: readonly string[]) =>
  a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} e ${a[a.length - 1]}`;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "Algo & Outro" → "algo-outro" (código da categoria: minúsculas, números e hífen). */
export function slugDe(nome: string): string {
  return normalizar(nome)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/* ------------------------------------------------------------------------ */
/* Resumo do cartão                                                          */
/* ------------------------------------------------------------------------ */

export function resumo(id: string, v: Valores, agora: Date = new Date()): string {
  switch (id) {
    case "casal": {
      const dt = texto(v["wedding.datetime"]);
      return [
        texto(v["couple.names"]),
        [dataLonga(dt), horaCurta(dt)].filter(Boolean).join(", "),
        v["couple.monogram"] ? `monograma ${texto(v["couple.monogram"])}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "locais": {
      const c = obj(v["ceremony.venue"]);
      const r = obj(v["reception.venue"]);
      const mesmo = c.name === r.name && c.address === r.address;
      return [
        [texto(c.name), texto(c.address)].filter(Boolean).join(", "),
        c.time ? `cerimônia às ${texto(c.time)}` : "",
        r.time || r.name
          ? `recepção${r.time ? ` às ${texto(r.time)}` : ""}${mesmo ? " no mesmo local" : r.name ? ` em ${texto(r.name)}` : ""}`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "programacao": {
      const it = lista(v["schedule.items"]);
      return it.length
        ? it.map((x) => `${texto(x.title)} ${texto(x.time)}`.trim()).join(" · ")
        : "Nenhum momento ainda.";
    }
    case "prazo": {
      const dt = texto(v["rsvp.deadline"]);
      if (!dt) return "Sem prazo definido.";
      const n = diasCorridos(dt, agora);
      return `${dataLonga(dt, false)} · ${
        n > 1
          ? `faltam ${n} dias`
          : n === 1
            ? "falta 1 dia"
            : n === 0
              ? "é hoje"
              : "prazo encerrado"
      }`;
    }
    case "contato": {
      const c = obj(v["couple.contact"]);
      const dani = telefoneBonito(texto(c.whatsappDani));
      const gu = telefoneBonito(texto(c.whatsappGustavo));
      return (
        [dani && `Dani ${dani}`, gu && `Gustavo ${gu}`].filter(Boolean).join(" · ") ||
        "Nenhum WhatsApp cadastrado."
      );
    }
    case "categorias": {
      const c = lista(v["gifts.categories"]);
      return c.map((x) => texto(x.label)).join(" · ") || "Nenhuma categoria.";
    }
    case "pagamento": {
      const juros = Object.values(parseInstallmentFees(v["payments.installment_fees"]));
      const pct = (n: unknown) => texto(n).replace(".", ",");
      return `Taxa do cartão ${pct(v["payments.card_fee_percent"] ?? 0)}% · até 12x com juros de ${pct(Math.min(...juros))}% a ${pct(Math.max(...juros))}%`;
    }
    case "traje": {
      const d = obj(v.dresscode);
      const cores = lista(d.palette);
      return [
        cortar(texto(d.text), 80),
        cores.length
          ? `${plural(cores.length, "cor", "cores")}: ${cores.map((c) => texto(c.name)).join(", ")}`
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "hospedagem": {
      const it = lista(v["accommodation.items"]);
      return it.length
        ? `${plural(it.length, "sugestão", "sugestões")}: ${it.map((x) => texto(x.name)).join(" · ")}`
        : "Nenhuma sugestão ainda.";
    }
    case "chegar":
      return cortar(texto(v["accommodation.how_to_get_there"]), 110) || "Sem texto ainda.";
    case "duvidas": {
      const it = lista(v["faq.items"]);
      return it.length
        ? `${plural(it.length, "pergunta", "perguntas")}: ${it
            .slice(0, 3)
            .map((x) => cortar(texto(x.question), 36))
            .join(" · ")}`
        : "Nenhuma dúvida ainda.";
    }
    case "historia": {
      const it = lista(v["story.items"]);
      return it.length
        ? `${plural(it.length, "momento", "momentos")}: ${it.map((x) => texto(x.title)).join(" · ")}`
        : "Nenhum momento ainda.";
    }
    case "galeria": {
      const it = lista(v["gallery.items"]);
      return `${plural(it.length, "foto", "fotos")} · ${
        v["gallery.official_soon"]
          ? "“fotos oficiais em breve” aparece no site"
          : "sem aviso de fotos oficiais"
      }`;
    }
    case "manual": {
      const m = obj(v["godparents.manual"]);
      const missoes = lista(m.missions).length;
      return [
        cortar(texto(m.invitation) || texto(m.dressCode), 80),
        missoes ? plural(missoes, "missão", "missões") : "",
        `${plural(lista(m.schedule).length, "horário", "horários")}`,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "seo": {
      const s = obj(v.seo);
      return [cortar(texto(s.title), 60), cortar(texto(s.description), 70)]
        .filter(Boolean)
        .join(" · ");
    }
    case "conta":
      return "A entrada no painel é só com e-mail e senha.";
    default:
      return "";
  }
}

/** Texto para a busca de configuração: título, resumo e o conteúdo de todas as chaves da seção. */
export function textoBusca(secao: Secao, v: Valores): string {
  const conteudo = secao.keys.map((k) => JSON.stringify(v[k] ?? "")).join(" ");
  return `${secao.titulo} ${secao.desc} ${rotuloDoGrupo(secao.grupo)} ${resumo(secao.id, v)} ${conteudo}`;
}

export const secaoBate = (secao: Secao, v: Valores, busca: string) =>
  casaBusca([textoBusca(secao, v)], busca);

/* ------------------------------------------------------------------------ */
/* Atualizado há X por Fulano                                                */
/* ------------------------------------------------------------------------ */

export function tempoRelativo(iso: string, agora: Date = new Date()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const seg = Math.max(0, Math.round((agora.getTime() - t) / 1000));
  if (seg < 60) return "agora há pouco";
  const min = Math.floor(seg / 60);
  if (min < 60) return `há ${min} ${min === 1 ? "minuto" : "minutos"}`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} ${h === 1 ? "hora" : "horas"}`;
  const d = Math.floor(h / 24);
  if (d < 7) return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  if (d < 30) {
    const s = Math.floor(d / 7);
    return `há ${s} ${s === 1 ? "semana" : "semanas"}`;
  }
  if (d < 365) {
    const m = Math.max(1, Math.floor(d / 30));
    return `há ${m} ${m === 1 ? "mês" : "meses"}`;
  }
  const a = Math.floor(d / 365);
  return `há ${a} ${a === 1 ? "ano" : "anos"}`;
}

/** "Atualizado há 3 dias por Dani": a gravação mais recente entre as chaves da seção. */
export function atualizadoDe(
  secao: Secao,
  meta: Partial<Record<SettingsKey, SettingMeta>> | undefined,
  agora: Date = new Date(),
): string | null {
  let ultima: SettingMeta | null = null;
  for (const k of secao.keys) {
    const m = meta?.[k];
    if (m && (!ultima || m.updatedAt > ultima.updatedAt)) ultima = m;
  }
  if (!ultima) return null;
  const quando = tempoRelativo(ultima.updatedAt, agora);
  if (!quando) return null;
  return `Atualizado ${quando}${ultima.updatedBy ? ` por ${ultima.updatedBy}` : ""}`;
}

/* ------------------------------------------------------------------------ */
/* Antes de salvar                                                           */
/* ------------------------------------------------------------------------ */

const vazio = (v: unknown) => !texto(v).trim();

/** Tira o que ficou em branco nas partes opcionais do manual (o schema aceita ausente, não vazio). */
export function limparManual(m: Obj): Obj {
  const r: Obj = { ...m };
  const strs = (a: unknown) => (Array.isArray(a) ? a.map(texto).filter((s) => s.trim()) : []);
  r.notes = strs(m.notes);
  if (m.bigDay !== undefined) r.bigDay = strs(m.bigDay);
  if (vazio(m.invitation)) delete r.invitation;
  if (vazio(m.missionsClosing)) delete r.missionsClosing;
  if (Array.isArray(m.missions)) {
    r.missions = lista(m.missions).filter((x) => !vazio(x.title) || !vazio(x.text));
  }
  const b = obj(m.bridesmaids);
  const insp = obj(b.inspiration);
  if (vazio(b.text) && vazio(insp.name) && vazio(insp.hex)) delete r.bridesmaids;
  const g = obj(m.groomsmen);
  if (vazio(g.text) && vazio(g.summary)) delete r.groomsmen;
  const mu = obj(m.music);
  if (vazio(mu.text) && vazio(mu.albumText) && vazio(mu.playlistUrl) && vazio(mu.albumUrl)) {
    delete r.music;
  } else if (m.music) {
    r.music = {
      text: texto(mu.text),
      albumText: texto(mu.albumText),
      playlistUrl: vazio(mu.playlistUrl) ? null : texto(mu.playlistUrl).trim(),
      albumUrl: vazio(mu.albumUrl) ? null : texto(mu.albumUrl).trim(),
    };
  }
  const vs = obj(m.verse);
  if (vazio(vs.text) && vazio(vs.reference)) delete r.verse;
  return r;
}

/** Valor de uma chave pronto para o PUT (limpezas que o schema não faz). */
export function prepararValor(key: SettingsKey, valor: unknown): unknown {
  if (key === "couple.contact") {
    const c = obj(valor);
    // Registro antigo traz `email`: o campo saiu do schema, não reenvia.
    return {
      whatsappDani: texto(c.whatsappDani).replace(/\D/g, ""),
      whatsappGustavo: texto(c.whatsappGustavo).replace(/\D/g, ""),
      message: texto(c.message),
    };
  }
  if (key === "godparents.manual") return limparManual(obj(valor));
  if (key === "dresscode") {
    const d = obj(valor);
    return {
      ...d,
      avoid: (Array.isArray(d.avoid) ? d.avoid.map(texto) : []).filter((s) => s.trim()),
    };
  }
  if (key === "gifts.categories") {
    // Categoria nova ganha o código do nome; as antigas mantêm o código (os presentes usam).
    const usados = new Set<string>();
    return lista(valor).map((c) => {
      let slug = texto(c.slug) || slugDe(texto(c.label));
      const base = slug;
      for (let i = 2; usados.has(slug); i++) slug = `${base}-${i}`.slice(0, 64);
      usados.add(slug);
      return { slug, label: texto(c.label).trim() };
    });
  }
  if (key === "accommodation.items") {
    return lista(valor).map((x) => ({ ...x, url: vazio(x.url) ? null : texto(x.url).trim() }));
  }
  return valor;
}

export function prepararRascunho(secao: Secao, rascunho: Valores): Record<string, unknown> {
  return Object.fromEntries(secao.keys.map((k) => [k, prepararValor(k, rascunho[k])]));
}

const NOME_DA_CHAVE: Partial<Record<SettingsKey, string>> = {
  "couple.names": "Nomes do casal",
  "couple.monogram": "Monograma",
  "wedding.datetime": "Data do casamento",
  "wedding.timezone": "Fuso horário",
  "ceremony.venue": "Cerimônia",
  "reception.venue": "Recepção",
  "rsvp.deadline": "Prazo do RSVP",
  "payments.card_fee_percent": "Taxa do cartão",
  "payments.installment_fees": "Juros do parcelamento",
  "gifts.categories": "Categorias",
  "couple.contact": "Contato",
  "schedule.items": "Programação",
  dresscode: "Traje",
  "accommodation.items": "Hospedagem",
  "accommodation.how_to_get_there": "Como chegar",
  "faq.items": "Dúvidas",
  "story.items": "Nossa história",
  "godparents.manual": "Manual dos padrinhos",
  "gallery.items": "Galeria",
  "gallery.official_soon": "Galeria",
  seo: "Prévia do link",
};

/** "couple.names: …" → "Nomes do casal: …" (a mensagem do parseSettings começa pela chave). */
export function mensagemAmigavel(msg: string): string {
  for (const [k, nome] of Object.entries(NOME_DA_CHAVE)) {
    if (msg.startsWith(`${k} (`) || msg.startsWith(`${k}:`)) return `${nome}${msg.slice(k.length)}`;
  }
  return msg;
}

/* ------------------------------------------------------------------------ */
/* Backup                                                                    */
/* ------------------------------------------------------------------------ */

export function montarBackup(
  valores: Valores,
  meta: Partial<Record<SettingsKey, SettingMeta>> | undefined,
  agora: Date = new Date(),
) {
  return {
    tipo: "configuracoes-do-site",
    geradoEm: agora.toISOString(),
    configuracoes: Object.fromEntries(
      CHAVES_EDITAVEIS.map((k) => [
        k,
        {
          valor: valores[k] ?? null,
          atualizadoEm: meta?.[k]?.updatedAt ?? null,
          atualizadoPor: meta?.[k]?.updatedBy ?? null,
        },
      ]),
    ),
  };
}

export const nomeDoBackup = (agora: Date = new Date()) =>
  `configuracoes-${agora.toISOString().slice(0, 10)}.json`;
