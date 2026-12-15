import { describe, expect, it } from "vitest";
import type { AdminGuest, AdminInvitation } from "@casamento/shared";
import { confirmadosPorLado, lerDias, quandoRelativo, semResposta } from "./calculos.ts";

const g = (rsvpStatus: AdminGuest["rsvpStatus"]): AdminGuest => ({
  id: 1,
  name: "X",
  isChild: false,
  ageRange: null,
  isPlusOne: false,
  rsvpStatus,
  phone: null,
  email: null,
  dietaryNotes: null,
  respondedAt: null,
});
const c = (
  id: number,
  side: AdminInvitation["side"],
  guests: AdminGuest[],
  contactEmail: string | null = null,
): AdminInvitation =>
  ({
    id,
    label: `Convite ${id}`,
    side,
    guests,
    contactEmail,
    contactPhone: null,
  }) as AdminInvitation;

describe("confirmadosPorLado", () => {
  it("separa por lado e conta só confirmados", () => {
    const r = confirmadosPorLado([
      c(1, "dani", [g("confirmed"), g("pending")]),
      c(2, "gustavo", [g("confirmed"), g("confirmed")]),
      c(3, null, [g("confirmed"), g("declined")]),
    ]);
    expect(r).toEqual({ dani: 1, gustavo: 2, sem: 1 });
  });
});

describe("semResposta", () => {
  it("conta convites sem nenhuma resposta e quem não tem e-mail", () => {
    const r = semResposta([
      c(1, "dani", [g("pending"), g("pending")], "a@b.com"),
      c(2, "dani", [g("pending")]),
      c(3, "dani", [g("confirmed"), g("pending")]),
    ]);
    expect(r.convites).toBe(2);
    expect(r.pessoas).toBe(3);
    expect(r.comEmail).toBe(1);
    expect(r.semEmail.map((s) => s.id)).toEqual([2]);
  });
});

describe("quandoRelativo", () => {
  const agora = new Date("2026-12-15T15:00:00Z");
  it("formata horas, ontem e dias", () => {
    expect(quandoRelativo("2026-12-15T14:59:00Z", agora)).toBe("agora há pouco");
    expect(quandoRelativo("2026-12-15T13:00:00Z", agora)).toBe("há 2 horas");
    expect(quandoRelativo("2026-12-14T20:00:00Z", agora)).toBe("ontem");
    expect(quandoRelativo("2026-12-12T20:00:00Z", agora)).toBe("há 3 dias");
  });
});

describe("lerDias", () => {
  it("lê, ordena e valida", () => {
    expect(lerDias("3, 14")).toEqual({ dias: [14, 3], erro: "" });
    expect(lerDias("").erro).not.toBe("");
    expect(lerDias("a").erro).not.toBe("");
    expect(lerDias("0").erro).not.toBe("");
    expect(lerDias("200").erro).not.toBe("");
  });
});
