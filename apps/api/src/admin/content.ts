import {
  and,
  asc,
  count,
  desc,
  eq,
  giftOrders,
  gifts,
  guests,
  inArray,
  invitations,
  isNotNull,
  isNull,
  messages,
  ne,
  settings,
  sql,
  type Database,
  type SQL,
} from "@casamento/db";
import {
  cardFeeCents,
  MessageBulkInput,
  MessageUpdateInput,
  parseSettings,
  SETTINGS_KEYS,
  SettingsUpdate,
  type AdminBulkResult,
  type AdminMessage,
  type AdminSettingsResponse,
  type DashboardData,
  type GiftCategory,
  type MessageState,
  type SettingMeta,
  type SettingsKey,
} from "@casamento/shared";
import { Hono } from "hono";
import { cardFeePercent } from "../orders/service.ts";
import { buildSiteContent } from "../site-content.ts";
import { invalid, notFound, readJson } from "./context.ts";
import type { AdminDeps, AdminEnv } from "./context.ts";
import { invitationStatus } from "./invitations.ts";

/* ------------------------------------------------------------------------ */
/* Dashboard                                                                 */
/* ------------------------------------------------------------------------ */

export async function dashboard(db: Database): Promise<DashboardData> {
  const [invs, gs, paid, pending, recent, deadlineRow, feePercent, pendingMsgs] = await Promise.all(
    [
      db.select({ id: invitations.id }).from(invitations),
      db
        .select({
          invitationId: guests.invitationId,
          rsvpStatus: guests.rsvpStatus,
          isChild: guests.isChild,
          ageRange: guests.ageRange,
        })
        .from(guests),
      db
        .select({
          amount: giftOrders.amountCents,
          fee: giftOrders.feeCents,
          interest: giftOrders.interestCents,
          method: giftOrders.method,
        })
        .from(giftOrders)
        .where(eq(giftOrders.status, "paid")),
      db.select({ n: count() }).from(giftOrders).where(eq(giftOrders.status, "pending")),
      db
        .select({
          publicId: giftOrders.publicId,
          buyerName: giftOrders.buyerName,
          giftTitle: gifts.title,
          amount: giftOrders.amountCents,
          fee: giftOrders.feeCents,
          interest: giftOrders.interestCents,
          message: giftOrders.message,
          paidAt: giftOrders.paidAt,
        })
        .from(giftOrders)
        .innerJoin(gifts, eq(gifts.id, giftOrders.giftId))
        .where(eq(giftOrders.status, "paid"))
        .orderBy(desc(giftOrders.paidAt))
        .limit(6),
      db.select().from(settings).where(eq(settings.key, "rsvp.deadline")),
      cardFeePercent(db),
      db.select({ n: count() }).from(messages).where(PENDING_MESSAGE),
    ],
  );
  const dietaryRows = await db
    .select({
      guestId: guests.id,
      name: guests.name,
      invitationId: guests.invitationId,
      invitationLabel: invitations.label,
      rsvpStatus: guests.rsvpStatus,
      notes: guests.dietaryNotes,
    })
    .from(guests)
    .innerJoin(invitations, eq(invitations.id, guests.invitationId))
    .where(
      and(sql`TRIM(COALESCE(${guests.dietaryNotes}, '')) <> ''`, ne(guests.rsvpStatus, "declined")),
    )
    .orderBy(asc(invitations.label), asc(guests.id));

  const byInv = new Map<number, { rsvpStatus: (typeof gs)[number]["rsvpStatus"] }[]>();
  for (const g of gs) byInv.set(g.invitationId, [...(byInv.get(g.invitationId) ?? []), g]);
  const invitationCounts = { pending: 0, confirmed: 0, declined: 0, total: invs.length };
  for (const inv of invs) invitationCounts[invitationStatus(byInv.get(inv.id) ?? [])]++;

  const guestCounts = { pending: 0, confirmed: 0, declined: 0, total: gs.length };
  const attending: DashboardData["attending"] = {
    adults: 0,
    children: 0,
    childrenByAge: { "0-2": 0, "3-7": 0, "8-12": 0, "sem-faixa": 0 },
  };
  for (const g of gs) {
    guestCounts[g.rsvpStatus]++;
    if (g.rsvpStatus !== "confirmed") continue;
    if (g.isChild) {
      attending.children++;
      attending.childrenByAge[g.ageRange ?? "sem-faixa"]++;
    } else {
      attending.adults++;
    }
  }

  let grossCents = 0;
  let netCents = 0;
  for (const o of paid) {
    const gross = o.amount + o.fee + o.interest;
    grossCents += gross;
    // Os juros do parcelamento cobrem a tarifa extra do parcelado: saem do líquido.
    const card = gross - o.interest;
    netCents += o.method === "card" ? card - cardFeeCents(card, feePercent) : gross;
  }

  return {
    invitations: invitationCounts,
    guests: guestCounts,
    attending,
    money: {
      grossCents,
      netCents,
      cardFeePercent: feePercent,
      paidOrders: paid.length,
      pendingOrders: pending[0]?.n ?? 0,
    },
    recentGifts: recent.map((r) => ({
      publicId: r.publicId,
      buyerName: r.buyerName,
      giftTitle: r.giftTitle,
      totalCents: r.amount + r.fee + r.interest,
      message: r.message,
      paidAt: (r.paidAt ?? new Date(0)).toISOString(),
    })),
    rsvpDeadline: String(deadlineRow[0]?.value ?? ""),
    pendingMessages: pendingMsgs[0]?.n ?? 0,
    dietary: dietaryRows.map((r) => ({ ...r, notes: (r.notes ?? "").trim() })),
  };
}

export function adminDashboardRoutes(deps: AdminDeps) {
  const app = new Hono<AdminEnv>();
  app.get("/", async (c) => c.json(await dashboard(deps.db)));
  return app;
}

/* ------------------------------------------------------------------------ */
/* Recados                                                                   */
/* ------------------------------------------------------------------------ */

/** Pendente = não aprovado e não oculto (o que os noivos ainda precisam decidir). */
export const PENDING_MESSAGE = and(eq(messages.approved, false), isNull(messages.hiddenAt))!;
const HIDDEN_MESSAGE = isNotNull(messages.hiddenAt);

/** Estado do recado a partir das colunas (ver MessageState em @casamento/shared). */
export function messageState(m: { approved: boolean; hiddenAt: Date | null }): MessageState {
  if (m.hiddenAt) return "oculto";
  return m.approved ? "aprovado" : "pendente";
}

/** Colunas a gravar para levar o recado ao estado pedido. */
export function messageStateValues(estado: MessageState, now: Date) {
  if (estado === "aprovado") return { approved: true, hiddenAt: null };
  if (estado === "oculto") return { approved: false, hiddenAt: now };
  return { approved: false, hiddenAt: null };
}

const MESSAGE_FILTERS: Record<string, SQL> = {
  pending: PENDING_MESSAGE,
  approved: eq(messages.approved, true),
  hidden: HIDDEN_MESSAGE,
};

export function adminMessageRoutes(deps: AdminDeps) {
  const { db, revalidate, now } = deps;
  const app = new Hono<AdminEnv>();

  app.get("/", async (c) => {
    const filter = MESSAGE_FILTERS[c.req.query("status") ?? ""];
    const rows = await db
      .select({ m: messages, giftTitle: gifts.title, orderPublicId: giftOrders.publicId })
      .from(messages)
      .leftJoin(giftOrders, eq(giftOrders.id, messages.giftOrderId))
      .leftJoin(gifts, eq(gifts.id, giftOrders.giftId))
      .where(filter)
      .orderBy(asc(messages.approved), desc(messages.createdAt))
      .limit(500);
    const list: AdminMessage[] = rows.map(({ m, giftTitle, orderPublicId }) => {
      const estado = messageState(m);
      return {
        id: m.id,
        author: m.author,
        body: m.body,
        approved: estado === "aprovado",
        estado,
        giftTitle: giftTitle ?? null,
        orderPublicId: orderPublicId ?? null,
        createdAt: m.createdAt.toISOString(),
      };
    });
    // Pendentes primeiro, depois aprovados, ocultos por último; cada grupo do mais novo.
    const rank: Record<MessageState, number> = { pendente: 0, aprovado: 1, oculto: 2 };
    list.sort((a, b) => rank[a.estado] - rank[b.estado]);
    return c.json({ messages: list });
  });

  /** Muda o estado de vários recados de uma vez (uma transação, uma revalidação). */
  app.patch("/bulk", async (c) => {
    const parsed = MessageBulkInput.safeParse(await readJson(c));
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const { ids, estado } = parsed.data;
    const affected = await db.transaction(async (tx) => {
      const [res] = await tx
        .update(messages)
        .set(messageStateValues(estado, now()))
        .where(inArray(messages.id, ids));
      return res.affectedRows;
    });
    await revalidate(["messages"]);
    return c.json({ ok: true, affected } satisfies AdminBulkResult);
  });

  app.patch("/:id{[0-9]+}", async (c) => {
    const parsed = MessageUpdateInput.safeParse(await readJson(c));
    if (!parsed.success) {
      return invalid(c, [{ message: "Informe o estado: pendente, aprovado ou oculto." }]);
    }
    const estado: MessageState =
      "estado" in parsed.data ? parsed.data.estado : parsed.data.approved ? "aprovado" : "pendente";
    const [res] = await db
      .update(messages)
      .set(messageStateValues(estado, now()))
      .where(eq(messages.id, Number(c.req.param("id"))));
    if (res.affectedRows === 0) return notFound(c, "Recado");
    await revalidate(["messages"]);
    return c.json({ ok: true });
  });

  return app;
}

/* ------------------------------------------------------------------------ */
/* Configurações                                                             */
/* ------------------------------------------------------------------------ */

export function adminSettingsRoutes(deps: AdminDeps) {
  const { db, revalidate, env } = deps;
  const app = new Hono<AdminEnv>();

  const readAll = async () => {
    const rows = await db.select().from(settings);
    return new Map(
      rows.map((r) => [
        r.key,
        { value: r.value, isPublic: r.isPublic, updatedAt: r.updatedAt, updatedBy: r.updatedBy },
      ]),
    );
  };

  app.get("/", async (c) => {
    const all = await readAll();
    const values = {} as Record<SettingsKey, unknown>;
    const meta: Partial<Record<SettingsKey, SettingMeta>> = {};
    for (const key of SETTINGS_KEYS) {
      const row = all.get(key);
      values[key] = row?.value ?? null;
      if (row) meta[key] = { updatedAt: row.updatedAt.toISOString(), updatedBy: row.updatedBy };
    }
    return c.json({ values, siteUrl: env.SITE_URL, meta } satisfies AdminSettingsResponse);
  });

  app.put("/", async (c) => {
    const body = SettingsUpdate.safeParse(await readJson(c));
    if (!body.success) return invalid(c, body.error.issues);
    const parsed = parseSettings(body.data.values);
    if (!parsed.ok) return invalid(c, [{ message: parsed.message }]);

    // O conteúdo público inteiro precisa continuar válido (o site lê tudo de uma vez).
    const all = await readAll();

    // Categoria com presentes não pode sumir: o presente ficaria sem categoria no site.
    const nextCats = parsed.data["gifts.categories"] as GiftCategory[] | undefined;
    if (nextCats) {
      const before = (all.get("gifts.categories")?.value ?? []) as GiftCategory[];
      const kept = new Set(nextCats.map((cat) => cat.slug));
      const removed = before.filter((cat) => !kept.has(cat.slug));
      if (removed.length) {
        const used = await db
          .select({ category: gifts.category, n: count() })
          .from(gifts)
          .where(
            inArray(
              gifts.category,
              removed.map((cat) => cat.slug),
            ),
          )
          .groupBy(gifts.category);
        const first = used.find((u) => u.n > 0);
        if (first) {
          const label = removed.find((cat) => cat.slug === first.category)?.label ?? first.category;
          const n = first.n;
          return invalid(c, [
            {
              message: `A categoria “${label}” tem ${n} ${n === 1 ? "presente" : "presentes"}: mude a categoria deles antes de removê-la.`,
            },
          ]);
        }
      }
    }
    const merged = new Map<string, unknown>();
    for (const [k, v] of all) if (v.isPublic) merged.set(k, v.value);
    for (const [k, v] of Object.entries(parsed.data)) merged.set(k, v);
    try {
      buildSiteContent(merged);
    } catch {
      return invalid(c, [
        {
          message: "Com essas mudanças o site ficaria incompleto. Confira os campos obrigatórios.",
        },
      ]);
    }

    const by = c.get("user").name;
    await db.transaction(async (tx) => {
      for (const [key, value] of Object.entries(parsed.data)) {
        await tx
          .insert(settings)
          .values({ key, value, isPublic: all.get(key)?.isPublic ?? true, updatedBy: by })
          .onDuplicateKeyUpdate({ set: { value, updatedAt: new Date(), updatedBy: by } });
      }
    });
    await revalidate(["site", "gifts"]);
    return c.json({ ok: true, saved: Object.keys(parsed.data) });
  });

  return app;
}
