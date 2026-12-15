import {
  asc,
  desc,
  eq,
  guests,
  inArray,
  invitations,
  newPublicId,
  rsvpLogs,
  type Database,
} from "@casamento/db";
import {
  AdminInvitationInput,
  InvitationBulkInput,
  InvitationStatus,
  type AdminBulkResult,
  type AdminGuest,
  type AdminInvitation,
  type AdminRsvpLog,
  type RsvpLogKind,
  type RsvpLogOrigin,
  type RsvpStatus,
} from "@casamento/shared";
import { Hono } from "hono";
import { invalid, iso, notFound, readJson, sensitiveLimit } from "./context.ts";
import type { AdminDeps, AdminEnv } from "./context.ts";

type InvitationRow = typeof invitations.$inferSelect;
type GuestRow = typeof guests.$inferSelect;

/** Convite confirmado se alguém vai; recusado se todos responderam não; senão pendente. */
export function invitationStatus(list: Pick<GuestRow, "rsvpStatus">[]): InvitationStatus {
  if (list.some((g) => g.rsvpStatus === "confirmed")) return "confirmed";
  if (list.length > 0 && list.every((g) => g.rsvpStatus === "declined")) return "declined";
  return "pending";
}

export const invitationLink = (siteUrl: string, token: string) =>
  `${siteUrl.replace(/\/+$/, "")}/c/${token}`;

function guestDto(g: GuestRow): AdminGuest {
  return {
    id: g.id,
    name: g.name,
    isChild: g.isChild,
    ageRange: g.ageRange,
    isPlusOne: g.isPlusOne,
    rsvpStatus: g.rsvpStatus,
    phone: g.phone,
    email: g.email,
    dietaryNotes: g.dietaryNotes,
    respondedAt: iso(g.respondedAt),
  };
}

function invitationDto(siteUrl: string, inv: InvitationRow, list: GuestRow[]): AdminInvitation {
  return {
    id: inv.id,
    token: inv.token,
    label: inv.label,
    side: inv.side,
    maxGuests: inv.maxGuests,
    allowPlusOne: inv.allowPlusOne,
    contactEmail: inv.contactEmail,
    contactPhone: inv.contactPhone,
    sentAt: iso(inv.sentAt),
    status: invitationStatus(list),
    link: invitationLink(siteUrl, inv.token),
    guests: list.map(guestDto),
    createdAt: inv.createdAt.toISOString(),
    updatedAt: inv.updatedAt.toISOString(),
  };
}

async function loadAll(db: Database) {
  const [invs, gs] = await Promise.all([
    db.select().from(invitations).orderBy(asc(invitations.label)),
    db.select().from(guests).orderBy(asc(guests.isPlusOne), asc(guests.id)),
  ]);
  const byInv = new Map<number, GuestRow[]>();
  for (const g of gs) {
    const list = byInv.get(g.invitationId) ?? [];
    list.push(g);
    byInv.set(g.invitationId, list);
  }
  return invs.map((inv) => ({ inv, guests: byInv.get(inv.id) ?? [] }));
}

async function loadOne(db: Database, id: number) {
  const [inv] = await db.select().from(invitations).where(eq(invitations.id, id));
  if (!inv) return null;
  const list = await db
    .select()
    .from(guests)
    .where(eq(guests.invitationId, id))
    .orderBy(asc(guests.isPlusOne), asc(guests.id));
  return { inv, guests: list };
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Payload que o painel grava em rsvp_logs (sem IP). O do site não tem `origem`.
 * `guests` só no tipo "rsvp": os convidados cuja resposta mudou, com a resposta nova.
 */
export interface PanelRsvpLog {
  origem: "painel";
  tipo: RsvpLogKind;
  /** Nome do usuário do painel. */
  por: string;
  guests?: { id: number; rsvpStatus: RsvpStatus }[];
}

/** Origem, tipo e autor de um registro de rsvp_logs. */
export function rsvpLogMeta(payload: unknown): {
  origem: RsvpLogOrigin;
  tipo: RsvpLogKind;
  por: string | null;
} {
  const p = (payload ?? {}) as Partial<PanelRsvpLog>;
  if (p.origem !== "painel") return { origem: "site", tipo: "rsvp", por: null };
  return {
    origem: "painel",
    tipo: p.tipo === "novo-link" ? "novo-link" : "rsvp",
    por: typeof p.por === "string" ? p.por : null,
  };
}

const RSVP_WORD: Record<RsvpStatus, string> = {
  confirmed: "vai",
  declined: "não vai",
  pending: "sem resposta",
};

/** Resumo legível de um registro de rsvp_logs (resposta do site ou ação do painel, sem IP). */
export function describeRsvp(payload: unknown, names: Map<number, string>): string[] {
  const p = (payload ?? {}) as {
    origem?: string;
    tipo?: string;
    guests?: { id?: number; attending?: boolean; rsvpStatus?: RsvpStatus }[];
    plusOneName?: string | null;
    contact?: { email?: string | null; phone?: string | null };
  };
  if (p.origem === "painel" && p.tipo === "novo-link") {
    return ["Link novo gerado: o anterior deixou de funcionar."];
  }
  const lines: string[] = [];
  for (const g of p.guests ?? []) {
    const name = (g.id !== undefined && names.get(g.id)) || "Convidado removido";
    const word =
      g.rsvpStatus && g.rsvpStatus in RSVP_WORD
        ? RSVP_WORD[g.rsvpStatus]
        : g.attending
          ? "vai"
          : "não vai";
    lines.push(`${name}: ${word}`);
  }
  if (p.plusOneName) lines.push(`Acompanhante: ${p.plusOneName}`);
  if (p.contact?.email || p.contact?.phone) {
    lines.push(`Contato: ${[p.contact.email, p.contact.phone].filter(Boolean).join(" · ")}`);
  }
  return lines.length ? lines : ["Resposta sem convidados."];
}

/** "1,2,3" → Set dos ids válidos; vazio/ausente → null (sem filtro). */
export function parseIds(raw: string | undefined): Set<number> | null {
  if (!raw?.trim()) return null;
  const ids = raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return new Set(ids);
}

/* ------------------------------------------------------------------------ */
/* CSV                                                                       */
/* ------------------------------------------------------------------------ */

const AGE_LABEL: Record<string, string> = { "0-2": "0 a 2 anos", "3-7": "3 a 7", "8-12": "8 a 12" };
const STATUS_LABEL: Record<RsvpStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  declined: "Não vai",
};

/** Célula de CSV: aspas quando preciso e neutraliza fórmulas (=, +, -, @) do Excel. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV no formato do Excel brasileiro: separador ";" e BOM UTF-8 (acentos certos). */
export function toCsv(rows: (string | number | null)[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

/* ------------------------------------------------------------------------ */
/* Rotas                                                                     */
/* ------------------------------------------------------------------------ */

export function adminInvitationRoutes(deps: AdminDeps) {
  const { db, env, now } = deps;
  const app = new Hono<AdminEnv>();
  const siteUrl = env.SITE_URL;

  app.get("/", async (c) => {
    const q = fold(c.req.query("q")?.trim() ?? "");
    const status = InvitationStatus.safeParse(c.req.query("status"));
    const all = (await loadAll(db)).map(({ inv, guests: g }) => invitationDto(siteUrl, inv, g));
    const list = all.filter(
      (i) =>
        (!status.success || i.status === status.data) &&
        (!q || fold(i.label).includes(q) || i.guests.some((g) => fold(g.name).includes(q))),
    );
    return c.json({ invitations: list, total: all.length });
  });

  app.get("/export.csv", async (c) => {
    const ids = parseIds(c.req.query("ids"));
    // Exportar os selecionados: todos eles, salvo se pedir uma situação.
    const wanted = c.req.query("status") ?? (ids ? "all" : "confirmed");
    const all = (await loadAll(db)).filter(({ inv }) => !ids || ids.has(inv.id));
    const rows: (string | number | null)[][] = [
      [
        "Convidado",
        "Convite",
        "Lado",
        "Situação",
        "Adulto/criança",
        "Faixa etária",
        "Telefone",
        "E-mail",
        "Restrição alimentar",
      ],
    ];
    for (const { inv, guests: list } of all) {
      for (const g of list) {
        if (wanted !== "all" && g.rsvpStatus !== wanted) continue;
        rows.push([
          g.name,
          inv.label,
          inv.side === "dani" ? "Dani" : inv.side === "gustavo" ? "Gustavo" : "",
          STATUS_LABEL[g.rsvpStatus],
          g.isChild ? "Criança" : "Adulto",
          g.ageRange ? (AGE_LABEL[g.ageRange] ?? g.ageRange) : "",
          g.phone ?? inv.contactPhone,
          g.email ?? inv.contactEmail,
          g.dietaryNotes,
        ]);
      }
    }
    const name = wanted === "all" ? "convidados" : `convidados-${wanted}`;
    return c.body(toCsv(rows), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}.csv"`,
    });
  });

  /** Ações em lote: marcar enviado / não enviado ou excluir. */
  app.post("/bulk", async (c) => {
    const parsed = InvitationBulkInput.safeParse(await readJson(c));
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const { ids, acao } = parsed.data;
    const where = inArray(invitations.id, ids);
    const affected = await db.transaction(async (tx) => {
      const [res] =
        acao === "excluir"
          ? await tx.delete(invitations).where(where)
          : await tx
              .update(invitations)
              .set({ sentAt: acao === "enviado" ? now() : null })
              .where(where);
      return res.affectedRows;
    });
    return c.json({ ok: true, affected } satisfies AdminBulkResult);
  });

  app.get("/:id{[0-9]+}", async (c) => {
    const id = Number(c.req.param("id"));
    const found = await loadOne(db, id);
    if (!found) return notFound(c, "Convite");
    const logs = await db
      .select({ id: rsvpLogs.id, payload: rsvpLogs.payload, createdAt: rsvpLogs.createdAt })
      .from(rsvpLogs)
      .where(eq(rsvpLogs.invitationId, id))
      .orderBy(desc(rsvpLogs.createdAt), desc(rsvpLogs.id))
      .limit(50);
    const names = new Map(found.guests.map((g) => [g.id, g.name]));
    const responses: AdminRsvpLog[] = logs.map((l) => ({
      id: l.id,
      createdAt: l.createdAt.toISOString(),
      ...rsvpLogMeta(l.payload),
      lines: describeRsvp(l.payload, names),
    }));
    return c.json({ invitation: invitationDto(siteUrl, found.inv, found.guests), responses });
  });

  app.post("/", async (c) => {
    const parsed = AdminInvitationInput.safeParse(await readJson(c));
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const input = parsed.data;
    const moment = now();
    const id = await db.transaction(async (tx) => {
      const [res] = await tx.insert(invitations).values({
        token: newPublicId(),
        label: input.label,
        side: input.side,
        maxGuests: input.maxGuests,
        allowPlusOne: input.allowPlusOne,
        contactEmail: input.contactEmail,
        contactPhone: input.contactPhone,
        createdAt: moment,
        updatedAt: moment,
      });
      await tx.insert(guests).values(
        input.guests.map((g) => ({
          invitationId: res.insertId,
          name: g.name,
          isChild: g.isChild,
          ageRange: g.isChild ? g.ageRange : null,
          rsvpStatus: g.rsvpStatus,
          phone: g.phone,
          email: g.email,
          dietaryNotes: g.dietaryNotes,
          respondedAt: g.rsvpStatus === "pending" ? null : moment,
        })),
      );
      return res.insertId;
    });
    const found = await loadOne(db, id);
    return c.json({ invitation: invitationDto(siteUrl, found!.inv, found!.guests) }, 201);
  });

  app.put("/:id{[0-9]+}", async (c) => {
    const id = Number(c.req.param("id"));
    const parsed = AdminInvitationInput.safeParse(await readJson(c));
    if (!parsed.success) return invalid(c, parsed.error.issues);
    const input = parsed.data;
    const current = await loadOne(db, id);
    if (!current) return notFound(c, "Convite");
    const existing = new Map(current.guests.map((g) => [g.id, g]));
    if (input.guests.some((g) => g.id !== undefined && !existing.has(g.id))) {
      return invalid(c, [
        { message: "Um dos convidados não pertence a este convite. Recarregue." },
      ]);
    }
    const moment = now();
    const by = c.get("user").name;
    await db.transaction(async (tx) => {
      await tx
        .update(invitations)
        .set({
          label: input.label,
          side: input.side,
          maxGuests: input.maxGuests,
          allowPlusOne: input.allowPlusOne,
          contactEmail: input.contactEmail,
          contactPhone: input.contactPhone,
        })
        .where(eq(invitations.id, id));
      const keep = new Set<number>();
      const changes: { id: number; rsvpStatus: RsvpStatus }[] = [];
      for (const g of input.guests) {
        const values = {
          name: g.name,
          isChild: g.isChild,
          ageRange: g.isChild ? g.ageRange : null,
          rsvpStatus: g.rsvpStatus,
          phone: g.phone,
          email: g.email,
          dietaryNotes: g.dietaryNotes,
        };
        if (g.id !== undefined) {
          keep.add(g.id);
          const before = existing.get(g.id)!;
          if (before.rsvpStatus !== g.rsvpStatus) {
            changes.push({ id: g.id, rsvpStatus: g.rsvpStatus });
          }
          const respondedAt =
            before.rsvpStatus === g.rsvpStatus
              ? before.respondedAt
              : g.rsvpStatus === "pending"
                ? null
                : moment;
          await tx
            .update(guests)
            .set({ ...values, respondedAt })
            .where(eq(guests.id, g.id));
        } else {
          const [res] = await tx.insert(guests).values({
            ...values,
            invitationId: id,
            respondedAt: g.rsvpStatus === "pending" ? null : moment,
          });
          if (g.rsvpStatus !== "pending") {
            changes.push({ id: res.insertId, rsvpStatus: g.rsvpStatus });
          }
        }
      }
      const removed = current.guests.filter((g) => !keep.has(g.id)).map((g) => g.id);
      if (removed.length) await tx.delete(guests).where(inArray(guests.id, removed));
      // Histórico: resposta marcada pelos noivos (sem IP), para diferenciar da que veio do site.
      if (changes.length) {
        const payload: PanelRsvpLog = { origem: "painel", tipo: "rsvp", por: by, guests: changes };
        await tx.insert(rsvpLogs).values({ invitationId: id, payload, createdAt: moment });
      }
    });
    const found = await loadOne(db, id);
    return c.json({ invitation: invitationDto(siteUrl, found!.inv, found!.guests) });
  });

  app.delete("/:id{[0-9]+}", async (c) => {
    const id = Number(c.req.param("id"));
    const [res] = await db.delete(invitations).where(eq(invitations.id, id));
    if (res.affectedRows === 0) return notFound(c, "Convite");
    return c.json({ ok: true });
  });

  /** Gera um token novo: o link antigo deixa de funcionar. */
  app.post("/:id{[0-9]+}/token", sensitiveLimit(deps.limiter, "token"), async (c) => {
    const id = Number(c.req.param("id"));
    const [res] = await db
      .update(invitations)
      .set({ token: newPublicId(), sentAt: null })
      .where(eq(invitations.id, id));
    if (res.affectedRows === 0) return notFound(c, "Convite");
    const payload: PanelRsvpLog = { origem: "painel", tipo: "novo-link", por: c.get("user").name };
    await db.insert(rsvpLogs).values({ invitationId: id, payload, createdAt: now() });
    const found = await loadOne(db, id);
    return c.json({ invitation: invitationDto(siteUrl, found!.inv, found!.guests) });
  });

  /** Marca como enviado (o painel chama ao abrir o WhatsApp ou copiar o link). */
  app.post("/:id{[0-9]+}/sent", async (c) => {
    const id = Number(c.req.param("id"));
    const [res] = await db.update(invitations).set({ sentAt: now() }).where(eq(invitations.id, id));
    if (res.affectedRows === 0) return notFound(c, "Convite");
    return c.json({ ok: true });
  });

  return app;
}
