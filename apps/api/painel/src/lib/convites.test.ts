import type { RsvpStatus } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import {
  casaConvite,
  contagem,
  descreverConvidado,
  rotuloLado,
  situacao,
  totais,
  ultimaResposta,
  type Convidado,
  type Convite,
} from "./convites.ts";

let proximo = 1;
function g(rsvpStatus: RsvpStatus, extra: Partial<Convidado> = {}): Convidado {
  return {
    id: proximo++,
    name: "Convidado",
    isChild: false,
    ageRange: null,
    isPlusOne: false,
    rsvpStatus,
    phone: null,
    email: null,
    dietaryNotes: null,
    respondedAt: null,
    ...extra,
  };
}

function convite(guests: Convidado[], extra: Partial<Convite> = {}): Convite {
  return {
    id: proximo++,
    token: "t",
    label: "Convite",
    side: null,
    maxGuests: guests.length,
    allowPlusOne: false,
    contactEmail: null,
    contactPhone: null,
    sentAt: null,
    status: "pending",
    link: "https://exemplo.com/c/t",
    guests,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...extra,
  };
}

describe("situacao", () => {
  it("pendente quando ninguém respondeu ou não há convidados", () => {
    expect(situacao([g("pending"), g("pending")])).toBe("pendente");
    expect(situacao([])).toBe("pendente");
  });
  it("não vão quando todos recusaram", () => {
    expect(situacao([g("declined"), g("declined")])).toBe("naovao");
  });
  it("parcial quando ainda há pendentes e alguém respondeu", () => {
    expect(situacao([g("confirmed"), g("pending")])).toBe("parcial");
    expect(situacao([g("declined"), g("pending")])).toBe("parcial");
  });
  it("confirmado quando todos responderam e alguém vai", () => {
    expect(situacao([g("confirmed"), g("declined")])).toBe("confirmado");
    expect(situacao([g("confirmed")])).toBe("confirmado");
  });
});

describe("contagem e totais", () => {
  it("separa adultos e crianças confirmados", () => {
    const c = contagem([
      g("confirmed"),
      g("confirmed", { isChild: true }),
      g("declined"),
      g("pending"),
    ]);
    expect(c).toEqual({
      total: 4,
      confirmados: 2,
      recusados: 1,
      pendentes: 1,
      adultosConfirmados: 1,
      criancasConfirmadas: 1,
    });
  });

  it("totais por situação e enviados", () => {
    const t = totais([
      convite([g("confirmed")], { sentAt: "2026-12-01T10:00:00.000Z" }),
      convite([g("pending")]),
      convite([g("declined")]),
    ]);
    expect(t.convites).toBe(3);
    expect(t.enviados).toBe(1);
    expect(t.porSituacao).toEqual({ confirmado: 1, parcial: 0, pendente: 1, naovao: 1 });
    expect(t.total).toBe(3);
  });
});

describe("ultimaResposta", () => {
  it("pega a mais recente e ignora vazias", () => {
    expect(
      ultimaResposta([
        g("confirmed", { respondedAt: "2026-12-10T10:00:00.000Z" }),
        g("pending"),
        g("declined", { respondedAt: "2026-12-12T08:00:00.000Z" }),
      ]),
    ).toBe("2026-12-12T08:00:00.000Z");
    expect(ultimaResposta([g("pending")])).toBeNull();
  });
});

describe("textos", () => {
  it("descreverConvidado", () => {
    expect(descreverConvidado(g("pending"))).toBe("Adulto");
    expect(descreverConvidado(g("pending", { isChild: true, ageRange: "3-7" }))).toBe(
      "Criança, 3 a 7 anos",
    );
    expect(descreverConvidado(g("pending", { isPlusOne: true }))).toBe("Adulto · acompanhante");
  });
  it("rotuloLado", () => {
    expect(rotuloLado("dani")).toBe("Dani");
    expect(rotuloLado(null)).toBe("Sem lado");
  });
});

describe("casaConvite", () => {
  const c = convite(
    [
      g("pending", { name: "Célia Duarte", dietaryNotes: "alergia a camarão" }),
      g("pending", { name: "Otávio" }),
    ],
    { label: "Tio Otávio e tia Célia", contactPhone: "5524999990000" },
  );
  it("acha por convite, convidado, telefone e restrição", () => {
    expect(casaConvite(c, "celia")).toBe(true);
    expect(casaConvite(c, "tio otavio")).toBe(true);
    expect(casaConvite(c, "99999")).toBe(true);
    expect(casaConvite(c, "camarao")).toBe(true);
    expect(casaConvite(c, "marina")).toBe(false);
  });
});
