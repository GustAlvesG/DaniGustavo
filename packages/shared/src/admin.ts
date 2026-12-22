import { z } from "zod";
import { InstallmentFeeTable, OrderStatus, PaymentMethod } from "./gifts.ts";
import { AgeRange, RsvpStatus } from "./rsvp.ts";
import {
  AccommodationItem,
  FaqItem,
  GalleryPhoto,
  GodparentsManual,
  PaletteColor,
  ScheduleItem,
  SiteContent,
  StoryMoment,
} from "./site.ts";

/*
 * Contratos do painel dos noivos (/api/admin/*). Entradas validadas aqui servem à API e
 * ao formulário do painel; as mensagens já saem em pt-BR para aparecer ao lado do campo.
 */

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optionalText = (max: number, label: string) =>
  z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .max(max, { error: `${label}: use até ${max} caracteres.` })
      .nullable()
      .default(null),
  );

/** Lista de ids para as ações em lote do painel (1 a 500 itens). */
const BulkIds = z
  .array(z.number().int().positive(), { error: "Selecione pelo menos um item." })
  .min(1, { error: "Selecione pelo menos um item." })
  .max(500, { error: "Até 500 itens por vez." });

/** Resposta das ações em lote: quantos registros mudaram de fato. */
export interface AdminBulkResult {
  ok: true;
  affected: number;
}

/* ------------------------------------------------------------------------ */
/* Convites                                                                  */
/* ------------------------------------------------------------------------ */

export const SIDE_VALUES = ["dani", "gustavo"] as const;

export const AdminGuestInput = z.object({
  /** Ausente: convidado novo. */
  id: z.number().int().positive().optional(),
  name: z
    .string()
    .trim()
    .min(2, { error: "Nome do convidado: informe pelo menos 2 letras." })
    .max(191, { error: "Nome do convidado: use até 191 caracteres." }),
  isChild: z.boolean().default(false),
  ageRange: AgeRange.nullable().default(null),
  rsvpStatus: RsvpStatus.default("pending"),
  phone: optionalText(32, "Telefone"),
  email: z.preprocess(
    blankToNull,
    z.email({ error: "E-mail do convidado inválido." }).max(191).nullable().default(null),
  ),
  /**
   * Restrição alimentar (dado de saúde). Só o painel edita; vazio = sem restrição.
   * Ausente no corpo do PUT = null (o formulário sempre manda o campo).
   */
  dietaryNotes: optionalText(200, "Restrição alimentar"),
});
export type AdminGuestInput = z.input<typeof AdminGuestInput>;

export const AdminInvitationInput = z
  .object({
    label: z
      .string()
      .trim()
      .min(2, { error: "Nome do convite: informe pelo menos 2 letras." })
      .max(191, { error: "Nome do convite: use até 191 caracteres." }),
    /** Opcional: vazio ou ausente = sem lado. */
    side: z.preprocess(
      blankToNull,
      z
        .enum(SIDE_VALUES, { error: "Lado: escolha Dani, Gustavo ou deixe sem lado." })
        .nullable()
        .default(null),
    ),
    maxGuests: z
      .number({ error: "Máximo de pessoas: informe um número." })
      .int()
      .min(1, { error: "Máximo de pessoas: pelo menos 1." })
      .max(30, { error: "Máximo de pessoas: até 30." }),
    allowPlusOne: z.boolean().default(false),
    contactEmail: z.preprocess(
      blankToNull,
      z.email({ error: "E-mail de contato inválido." }).max(191).nullable().default(null),
    ),
    contactPhone: optionalText(32, "Telefone de contato"),
    guests: z
      .array(AdminGuestInput)
      .min(1, { error: "Adicione pelo menos um convidado." })
      .max(30, { error: "Até 30 convidados por convite." }),
  })
  .superRefine((inv, ctx) => {
    if (inv.guests.length > inv.maxGuests) {
      ctx.addIssue({
        code: "custom",
        path: ["maxGuests"],
        message: `O convite tem ${inv.guests.length} convidados: aumente o máximo de pessoas.`,
      });
    }
  });
export type AdminInvitationInput = z.input<typeof AdminInvitationInput>;

/** Situação do convite inteiro, calculada pelos convidados. */
export const INVITATION_STATUSES = ["pending", "confirmed", "declined"] as const;
export const InvitationStatus = z.enum(INVITATION_STATUSES);
export type InvitationStatus = z.infer<typeof InvitationStatus>;

export interface AdminGuest {
  id: number;
  name: string;
  isChild: boolean;
  ageRange: AgeRange | null;
  isPlusOne: boolean;
  rsvpStatus: RsvpStatus;
  phone: string | null;
  email: string | null;
  /** Restrição alimentar (só no painel e na lista do buffet; nunca no site nem na portaria). */
  dietaryNotes: string | null;
  respondedAt: string | null;
}

export interface AdminInvitation {
  id: number;
  token: string;
  label: string;
  /** null = sem lado. */
  side: (typeof SIDE_VALUES)[number] | null;
  maxGuests: number;
  allowPlusOne: boolean;
  contactEmail: string | null;
  contactPhone: string | null;
  sentAt: string | null;
  status: InvitationStatus;
  /** Link público do convite (SITE_URL/c/token). */
  link: string;
  guests: AdminGuest[];
  /** Quando o convite foi criado (ISO). */
  createdAt: string;
  updatedAt: string;
}

/** De onde veio o registro do histórico: o convidado pelo site ou os noivos pelo painel. */
export type RsvpLogOrigin = "site" | "painel";
/** "rsvp" = mudança de resposta; "novo-link" = link do convite trocado. */
export type RsvpLogKind = "rsvp" | "novo-link";

/** Item do histórico do convite (GET /invitations/:id → `responses`, mais recente primeiro). */
export interface AdminRsvpLog {
  id: number;
  createdAt: string;
  /** "site": respondida pelo convidado; "painel": marcada pelos noivos. */
  origem: RsvpLogOrigin;
  tipo: RsvpLogKind;
  /** Nome de quem fez pelo painel; null quando veio do site. */
  por: string | null;
  /** Resumo legível (sem IP), ex.: ["Ana: vai", "Bia: não vai"] ou ["Link novo gerado."]. */
  lines: string[];
}

/** Detalhe de GET /invitations/:id. */
export interface AdminInvitationDetail {
  invitation: AdminInvitation;
  responses: AdminRsvpLog[];
}

/**
 * POST /invitations/bulk — ação em lote nos convites selecionados.
 * "enviado" marca como enviado agora; "nao-enviado" limpa o envio; "excluir" apaga.
 * Resposta: AdminBulkResult.
 */
export const INVITATION_BULK_ACTIONS = ["enviado", "nao-enviado", "excluir"] as const;
export const InvitationBulkInput = z.object({
  ids: BulkIds,
  acao: z.enum(INVITATION_BULK_ACTIONS, { error: "Ação em lote desconhecida." }),
});
export type InvitationBulkInput = z.input<typeof InvitationBulkInput>;

/*
 * GET /invitations/export.csv?status=confirmed|pending|declined|all&ids=1,2,3
 * Com `ids` (separados por vírgula) exporta só esses convites e o padrão de `status` vira "all";
 * sem `ids`, o padrão continua "confirmed". Inclui a coluna "Restrição alimentar".
 */

/* ------------------------------------------------------------------------ */
/* Presentes                                                                 */
/* ------------------------------------------------------------------------ */

/** Caminho das imagens enviadas pelo painel (servidas pela API em /uploads). */
export const UPLOAD_PATH = /^\/uploads\/[0-9A-Z]{26}\.(?:jpg|png|webp)$/;
export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
export const UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const AdminGiftInput = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, { error: "Nome do presente: informe pelo menos 2 letras." })
      .max(191, { error: "Nome do presente: use até 191 caracteres." }),
    description: optionalText(2000, "Descrição"),
    category: z
      .string()
      .trim()
      .min(1, { error: "Escolha uma categoria." })
      .max(64, { error: "Categoria: use até 64 caracteres." }),
    priceCents: z
      .number({ error: "Preço: informe um valor." })
      .int()
      .min(100, { error: "Preço da cota: pelo menos R$ 1,00." })
      .max(10_000_000, { error: "Preço da cota: até R$ 100.000,00." }),
    quotaTotal: z
      .number({ error: "Cotas: informe um número." })
      .int()
      .min(1, { error: "Cotas: pelo menos 1." })
      .max(1000, { error: "Cotas: até 1000." }),
    openAmount: z.boolean().default(false),
    active: z.boolean().default(true),
    image: z.preprocess(
      blankToNull,
      z
        .string()
        .regex(UPLOAD_PATH, { error: "Imagem inválida: envie a foto pelo botão do painel." })
        .nullable()
        .default(null),
    ),
  })
  .strict();
export type AdminGiftInput = z.input<typeof AdminGiftInput>;

export const GiftOrderInput = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(500),
});

/**
 * PATCH /gifts/bulk — muda os presentes selecionados de uma vez: `active` (mostrar/ocultar no
 * site) e/ou `category` (slug existente em gifts.categories; outro valor → 422).
 * Resposta: AdminBulkResult & { gifts: AdminGift[] } (a lista inteira, já atualizada).
 */
export const GiftBulkInput = z
  .object({
    ids: BulkIds,
    active: z.boolean().optional(),
    category: z.string().trim().min(1).max(64).optional(),
  })
  .refine((b) => b.active !== undefined || b.category !== undefined, {
    error: "Escolha o que mudar: mostrar/ocultar ou a categoria.",
  });
export type GiftBulkInput = z.input<typeof GiftBulkInput>;

/*
 * POST /gifts/:id/duplicate — cria uma cópia oculta (active=false) chamada "<título> (cópia)",
 * com cotas zeradas, no fim da lista e com a foto copiada para um arquivo novo.
 * Resposta 201: { gift: AdminGift }.
 */

export interface AdminGift {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  category: string;
  priceCents: number;
  quotaTotal: number;
  /** Cotas pagas. */
  quotaPaid: number;
  /** Cotas presas em pedidos pendentes (Pix aguardando). */
  quotaReserved: number;
  openAmount: boolean;
  active: boolean;
  image: string | null;
  sort: number;
  /** Tem pedidos: não pode ser excluído, só desativado. */
  hasOrders: boolean;
}

/* ------------------------------------------------------------------------ */
/* Pedidos                                                                   */
/* ------------------------------------------------------------------------ */

/*
 * GET /orders → AdminOrdersResponse (até 300, mais recentes primeiro).
 * `cardFeePercent`: taxa do cartão de settings, para o painel estimar o líquido.
 */
export interface AdminOrdersResponse {
  orders: AdminOrder[];
  cardFeePercent: number;
}

export const AdminOrdersQuery = z.object({
  status: OrderStatus.optional(),
  method: PaymentMethod.optional(),
  q: z.string().trim().max(100).optional(),
});

export interface AdminOrder {
  publicId: string;
  status: OrderStatus;
  statusDetail: string | null;
  method: PaymentMethod;
  provider: string;
  providerOrderId: string | null;
  gift: { id: number; title: string };
  quantity: number;
  amountCents: number;
  feeCents: number;
  /** Juros do parcelamento pagos pelo convidado (0 à vista). */
  interestCents: number;
  /** Parcelas no cartão (1 = à vista). */
  installments: number;
  totalCents: number;
  buyerName: string;
  buyerEmail: string;
  message: string | null;
  showOnWall: boolean;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
}

export interface AdminOrderDetail extends AdminOrder {
  payments: {
    gatewayId: string;
    method: PaymentMethod;
    gatewayStatus: string | null;
    grossCents: number;
    createdAt: string;
  }[];
  canRefund: boolean;
  /** Quando foi reembolsado pelo painel (null se nunca). */
  refundedAt: string | null;
  /** Motivo informado no reembolso. */
  refundNote: string | null;
  /** Recado que veio com o presente, com o estado atual; null se não houve recado. */
  recado: { id: number; estado: MessageState } | null;
}

/** POST /orders/:publicId/refund — corpo opcional com o motivo (até 191 caracteres). */
export const RefundInput = z.object({
  note: optionalText(191, "Motivo"),
});
export type RefundInput = z.input<typeof RefundInput>;

export interface ReconcileResult {
  checked: number;
  changed: { publicId: string; from: OrderStatus; to: OrderStatus }[];
  errors: number;
}

/* ------------------------------------------------------------------------ */
/* Recados                                                                   */
/* ------------------------------------------------------------------------ */

/**
 * Estado do recado (derivado de messages.approved + messages.hidden_at):
 * - "pendente": approved=false e hidden_at nulo (aguarda os noivos);
 * - "aprovado": approved=true (aparece no mural);
 * - "oculto": hidden_at preenchido (fora do mural e fora da fila; também após reembolso).
 */
export const MESSAGE_STATES = ["pendente", "aprovado", "oculto"] as const;
export const MessageState = z.enum(MESSAGE_STATES, {
  error: "Estado do recado: pendente, aprovado ou oculto.",
});
export type MessageState = z.infer<typeof MessageState>;

/**
 * GET /messages?status=pending|approved|hidden → { messages: AdminMessage[] } (até 500).
 * Sem status: todos, pendentes primeiro.
 */
export interface AdminMessage {
  id: number;
  author: string;
  body: string;
  /** Mantido por compatibilidade: igual a `estado === "aprovado"`. */
  approved: boolean;
  estado: MessageState;
  /** Título do presente quando o recado veio com um pagamento. */
  giftTitle: string | null;
  /** Pedido do presente (para abrir #/pedidos/:publicId); null se escrito no mural. */
  orderPublicId: string | null;
  createdAt: string;
}

/**
 * PATCH /messages/:id — { estado } (ou o formato antigo { approved: boolean }).
 * Resposta: { ok: true }.
 */
export const MessageUpdateInput = z.union([
  z.object({ estado: MessageState }),
  z.object({ approved: z.boolean() }),
]);

/** PATCH /messages/bulk — muda o estado dos recados selecionados. Resposta: AdminBulkResult. */
export const MessageBulkInput = z.object({ ids: BulkIds, estado: MessageState });
export type MessageBulkInput = z.input<typeof MessageBulkInput>;

/* ------------------------------------------------------------------------ */
/* Atividade (Início)                                                        */
/* ------------------------------------------------------------------------ */

export const ACTIVITY_TYPES = ["resposta", "pedido", "recado"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/**
 * Item do feed "Atividade recente". GET /activity?limit=40 (1 a 100) →
 * { activity: AdminActivity[] }, mais recente primeiro, misturando:
 * - "resposta": registros de rsvp_logs (site ou painel; troca de link não entra);
 * - "pedido": presentes pagos (inclusive os reembolsados depois);
 * - "recado": recados recebidos (do mural ou com presente).
 */
export interface AdminActivity {
  tipo: ActivityType;
  /** Frase pronta, ex.: "Família Silva respondeu", "Ana deu Jantar romântico". */
  titulo: string;
  /** ISO. */
  quando: string;
  /** Detalhes curtos (até ~4 linhas). */
  linhas: string[];
  /** O que abrir ao clicar. */
  ref:
    | { tipo: "convite"; id: number }
    | { tipo: "pedido"; publicId: string }
    | { tipo: "recado"; id: number };
}

/* ------------------------------------------------------------------------ */
/* Dashboard                                                                 */
/* ------------------------------------------------------------------------ */

export interface DashboardData {
  invitations: Record<InvitationStatus, number> & { total: number };
  guests: Record<RsvpStatus, number> & { total: number };
  /** Só confirmados. */
  attending: {
    adults: number;
    children: number;
    childrenByAge: Record<AgeRange | "sem-faixa", number>;
  };
  money: {
    grossCents: number;
    /**
     * Bruto menos a taxa estimada do cartão (percentual de settings) nos pagamentos com cartão;
     * os juros do parcelamento também saem do líquido (cobrem a tarifa do parcelado).
     */
    netCents: number;
    cardFeePercent: number;
    paidOrders: number;
    pendingOrders: number;
  };
  recentGifts: {
    publicId: string;
    buyerName: string;
    giftTitle: string;
    totalCents: number;
    message: string | null;
    paidAt: string;
  }[];
  rsvpDeadline: string;
  /** Recados pendentes (approved=false e não ocultos). */
  pendingMessages: number;
  /** Convidados com restrição alimentar que não recusaram (bloco do Início). */
  dietary: {
    guestId: number;
    name: string;
    invitationId: number;
    invitationLabel: string;
    rsvpStatus: RsvpStatus;
    notes: string;
  }[];
}

/* ------------------------------------------------------------------------ */
/* Configurações (tabela settings)                                           */
/* ------------------------------------------------------------------------ */

const isoDateTime = z.iso.datetime({
  offset: true,
  error: "Data inválida: use dia, mês, ano e hora.",
});

/** Local como fica guardado em settings (os links de mapa são calculados, salvo `mapsUrl`). */
export const StoredVenue = z.object({
  name: z.string().trim().min(1, { error: "Nome do local: obrigatório." }).max(191),
  address: z.string().trim().max(300),
  time: z.string().trim().max(40),
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  /** Link de mapa escolhido pelos noivos; vazio usa o link calculado do endereço. */
  mapsUrl: z.preprocess(
    blankToNull,
    z.url({ error: "Link do mapa: use uma URL completa (https://…)." }).nullable().default(null),
  ),
});

const whatsappRule = z.string().regex(/^(\d{12,13})?$/, {
  error: "WhatsApp: só dígitos com DDI e DDD, ex.: 5524999990000.",
});
const contact = SiteContent.shape.contact.extend({
  whatsappDani: whatsappRule.default(""),
  whatsappGustavo: whatsappRule.default(""),
});

/** Schema de cada chave editável de settings. Chaves fora daqui não são aceitas. */
export const SETTINGS_SCHEMAS = {
  "couple.names": z.string().trim().min(1).max(120),
  "couple.monogram": z.string().trim().min(1).max(8),
  "wedding.datetime": isoDateTime,
  "wedding.timezone": z.string().min(3).max(64),
  "ceremony.venue": StoredVenue,
  "reception.venue": StoredVenue,
  "rsvp.deadline": isoDateTime,
  "payments.card_fee_percent": z
    .number({ error: "Taxa do cartão: informe um número." })
    .min(0, { error: "Taxa do cartão: não pode ser negativa." })
    .max(20, { error: "Taxa do cartão: até 20%." }),
  /** Juros (%) que o convidado paga ao parcelar, de 2x a 12x. */
  "payments.installment_fees": InstallmentFeeTable,
  "gifts.categories": z
    .array(
      z.object({
        slug: z
          .string()
          .regex(/^[a-z0-9-]{1,64}$/, { error: "Código da categoria: minúsculas, números e -." }),
        label: z.string().trim().min(1).max(64),
      }),
    )
    .min(1),
  "couple.contact": contact,
  "schedule.items": z.array(ScheduleItem),
  dresscode: SiteContent.shape.dressCode.extend({ palette: z.array(PaletteColor) }),
  "accommodation.items": z.array(AccommodationItem),
  "accommodation.how_to_get_there": z.string().max(4000),
  "faq.items": z.array(FaqItem),
  "story.items": z.array(StoryMoment),
  "godparents.manual": GodparentsManual,
  "gallery.items": z.array(GalleryPhoto),
  "gallery.official_soon": z.boolean(),
  seo: SiteContent.shape.seo,
} as const;

export type SettingsKey = keyof typeof SETTINGS_SCHEMAS;
export const SETTINGS_KEYS = Object.keys(SETTINGS_SCHEMAS) as SettingsKey[];

export const SettingsUpdate = z.object({
  values: z.record(z.string(), z.unknown()),
});

/** Última gravação de uma chave: quando e por quem (nome do usuário do painel; null = seed). */
export interface SettingMeta {
  updatedAt: string;
  updatedBy: string | null;
}

/**
 * GET /settings. `meta` tem as chaves que existem no banco (para "Atualizado há X por Dani").
 * PUT /settings { values } → { ok: true, saved: string[] }; grava `updated_by` com o nome do
 * usuário. Remover de gifts.categories uma categoria que algum presente usa → 422.
 */
export interface AdminSettingsResponse {
  values: Record<SettingsKey, unknown>;
  siteUrl: string;
  meta: Partial<Record<SettingsKey, SettingMeta>>;
}

/** Valida um lote de configurações; devolve a primeira mensagem de erro com a chave. */
export function parseSettings(
  values: Record<string, unknown>,
): { ok: true; data: Partial<Record<SettingsKey, unknown>> } | { ok: false; message: string } {
  const data: Partial<Record<SettingsKey, unknown>> = {};
  for (const [key, value] of Object.entries(values)) {
    if (!(key in SETTINGS_SCHEMAS)) {
      return { ok: false, message: `Configuração desconhecida: ${key}.` };
    }
    const schema = SETTINGS_SCHEMAS[key as SettingsKey] as z.ZodType;
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
      return { ok: false, message: `${key}${where}: ${issue?.message ?? "valor inválido"}` };
    }
    data[key as SettingsKey] = parsed.data;
  }
  return { ok: true, data };
}

/* ------------------------------------------------------------------------ */
/* Lembretes                                                                 */
/* ------------------------------------------------------------------------ */

/**
 * POST /reminders/send — corpo opcional. Sem `invitationIds`: todos os pendentes com e-mail
 * (como antes). Com a lista: só esses convites (os que não estiverem pendentes, sem e-mail
 * ou em espera de 24 h são pulados). Resposta: ReminderSendResult & { status: ReminderStatus }.
 */
export const ReminderSendInput = z.object({
  invitationIds: z.array(z.number().int().positive()).min(1).max(500).optional(),
});
export type ReminderSendInput = z.input<typeof ReminderSendInput>;
