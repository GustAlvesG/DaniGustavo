import {
  desc,
  eq,
  giftOrders,
  gifts,
  guests,
  inArray,
  invitations,
  isNotNull,
  messages,
  rsvpLogs,
  type Database,
} from "@casamento/db";
import type { AdminActivity } from "@casamento/shared";
import { Hono } from "hono";
import type { AdminDeps, AdminEnv } from "./context.ts";
import { describeRsvp, rsvpLogMeta } from "./invitations.ts";

/*
 * GET /api/admin/activity?limit=40 — feed "Atividade recente" do Início: respostas de RSVP,
 * presentes pagos e recados novos, misturados do mais recente para o mais antigo.
 */

export const ACTIVITY_DEFAULT_LIMIT = 40;
export const ACTIVITY_MAX_LIMIT = 100;

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** Corta textos longos para caber no feed (o detalhe completo fica na tela do item). */
const short = (text: string, max = 140) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

export function parseActivityLimit(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) return ACTIVITY_DEFAULT_LIMIT;
  return Math.min(n, ACTIVITY_MAX_LIMIT);
}

export async function listActivity(db: Database, limit: number): Promise<AdminActivity[]> {
  const [logs, orders, msgs] = await Promise.all([
    db
      .select({
        id: rsvpLogs.id,
        invitationId: rsvpLogs.invitationId,
        payload: rsvpLogs.payload,
        createdAt: rsvpLogs.createdAt,
        label: invitations.label,
      })
      .from(rsvpLogs)
      .innerJoin(invitations, eq(invitations.id, rsvpLogs.invitationId))
      .orderBy(desc(rsvpLogs.createdAt), desc(rsvpLogs.id))
      // Folga para descartar as trocas de link sem faltar resposta.
      .limit(limit * 2),
    db
      .select({
        publicId: giftOrders.publicId,
        buyerName: giftOrders.buyerName,
        amount: giftOrders.amountCents,
        fee: giftOrders.feeCents,
        interest: giftOrders.interestCents,
        installments: giftOrders.installments,
        method: giftOrders.method,
        status: giftOrders.status,
        message: giftOrders.message,
        paidAt: giftOrders.paidAt,
        giftTitle: gifts.title,
      })
      .from(giftOrders)
      .innerJoin(gifts, eq(gifts.id, giftOrders.giftId))
      .where(isNotNull(giftOrders.paidAt))
      .orderBy(desc(giftOrders.paidAt))
      .limit(limit),
    db
      .select({
        id: messages.id,
        author: messages.author,
        body: messages.body,
        createdAt: messages.createdAt,
      })
      .from(messages)
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit),
  ]);

  const answers = logs.filter((l) => rsvpLogMeta(l.payload).tipo === "rsvp").slice(0, limit);
  const invIds = [...new Set(answers.map((l) => l.invitationId))];
  const names = new Map<number, string>();
  if (invIds.length) {
    const gs = await db
      .select({ id: guests.id, name: guests.name })
      .from(guests)
      .where(inArray(guests.invitationId, invIds));
    for (const g of gs) names.set(g.id, g.name);
  }

  const items: AdminActivity[] = [];
  for (const l of answers) {
    const meta = rsvpLogMeta(l.payload);
    items.push({
      tipo: "resposta",
      titulo:
        meta.origem === "painel"
          ? `Resposta de ${l.label} marcada por ${meta.por ?? "vocês"}`
          : `${l.label} respondeu pelo site`,
      quando: l.createdAt.toISOString(),
      linhas: describeRsvp(l.payload, names).slice(0, 4),
      ref: { tipo: "convite", id: l.invitationId },
    });
  }
  for (const o of orders) {
    const linhas = [
      `${brl.format((o.amount + o.fee + o.interest) / 100)} no ${o.method === "card" ? (o.installments > 1 ? `cartão em ${o.installments}x` : "cartão") : "Pix"}`,
    ];
    if (o.status === "refunded") linhas.push("Reembolsado depois.");
    if (o.message?.trim()) linhas.push(`“${short(o.message.trim())}”`);
    items.push({
      tipo: "pedido",
      titulo: `${o.buyerName} deu ${o.giftTitle}`,
      quando: o.paidAt!.toISOString(),
      linhas,
      ref: { tipo: "pedido", publicId: o.publicId },
    });
  }
  for (const m of msgs) {
    items.push({
      tipo: "recado",
      titulo: `Recado de ${m.author}`,
      quando: m.createdAt.toISOString(),
      linhas: [short(m.body)],
      ref: { tipo: "recado", id: m.id },
    });
  }
  // ISO em UTC: a ordem do texto é a ordem do tempo.
  items.sort((a, b) => (a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : 0));
  return items.slice(0, limit);
}

export function adminActivityRoutes(deps: AdminDeps) {
  const app = new Hono<AdminEnv>();
  app.get("/", async (c) => {
    const activity = await listActivity(deps.db, parseActivityLimit(c.req.query("limit")));
    return c.json({ activity });
  });
  return app;
}
