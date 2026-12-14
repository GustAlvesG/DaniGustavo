import { describe, expect, it } from "vitest";
import {
  AdminInvitationInput,
  ApiError,
  ERROR_CODES,
  Invitation,
  LookupRequest,
  RsvpRequest,
  SETTINGS_SCHEMAS,
  SiteContent,
} from "../src/index.ts";

describe("RsvpRequest", () => {
  it("aceita resposta mínima e normaliza campos vazios", () => {
    const parsed = RsvpRequest.parse({
      guests: [{ id: 1, attending: true }],
      plusOneName: "",
      contact: { email: "", phone: "" },
    });
    expect(parsed.plusOneName).toBeNull();
    expect(parsed.contact).toEqual({ email: null, phone: null });
  });

  it("ignora dietaryNotes de clientes antigos, sem erro e sem repassar o campo", () => {
    const parsed = RsvpRequest.parse({
      guests: [{ id: 1, attending: true, dietaryNotes: "Vegano" }],
    });
    expect(parsed.guests[0]).toEqual({ id: 1, attending: true });
  });

  it("recusa e-mail inválido com mensagem em pt-BR", () => {
    const r = RsvpRequest.safeParse({
      guests: [{ id: 1, attending: false }],
      contact: { email: "sem-arroba" },
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toContain("E-mail inválido");
  });

  it("exige a presença de cada convidado", () => {
    expect(RsvpRequest.safeParse({ guests: [{ id: 1 }] }).success).toBe(false);
  });
});

describe("LookupRequest e ApiError", () => {
  it("exige nome e sobrenome", () => {
    expect(LookupRequest.safeParse({ firstName: "Ana", lastName: " " }).success).toBe(false);
  });

  it("valida o formato de erro", () => {
    const body = { error: { code: ERROR_CODES.rsvpClosed, message: "Prazo encerrado." } };
    expect(ApiError.parse(body)).toEqual(body);
    expect(ApiError.safeParse({ error: "x" }).success).toBe(false);
  });
});

describe("SiteContent", () => {
  it("recusa conteúdo incompleto", () => {
    expect(SiteContent.safeParse({ couple: { names: "A", monogram: "A" } }).success).toBe(false);
  });

  it("registro antigo de contato (whatsapp + email) continua valendo, sem links", () => {
    const old = { whatsapp: "5524981197269", email: "x@exemplo.com", message: "Oi" };
    const empty = { whatsappDani: "", whatsappGustavo: "", message: "Oi" };
    expect(SiteContent.shape.contact.parse(old)).toEqual(empty);
    // Salvar pelo painel descarta whatsapp/email antigos e aceita número ausente.
    expect(SETTINGS_SCHEMAS["couple.contact"].parse(old)).toEqual(empty);
    expect(
      SETTINGS_SCHEMAS["couple.contact"].parse({ ...empty, whatsappDani: "5524988530254" }),
    ).toEqual({ ...empty, whatsappDani: "5524988530254" });
    expect(
      SETTINGS_SCHEMAS["couple.contact"].safeParse({ ...empty, whatsappGustavo: "123" }).success,
    ).toBe(false);
  });
});

describe("lado opcional", () => {
  const convite = {
    label: "Família Sem Lado",
    maxGuests: 2,
    guests: [{ name: "Téo Prado", isChild: true }],
  };

  it("AdminInvitationInput: sem lado, vazio ou null vira null; lado desconhecido é recusado", () => {
    expect(AdminInvitationInput.parse(convite).side).toBeNull();
    expect(AdminInvitationInput.parse({ ...convite, side: "" }).side).toBeNull();
    expect(AdminInvitationInput.parse({ ...convite, side: null }).side).toBeNull();
    expect(AdminInvitationInput.parse({ ...convite, side: "gustavo" }).side).toBe("gustavo");
    expect(AdminInvitationInput.safeParse({ ...convite, side: "noiva" }).success).toBe(false);
    // Criança sem faixa etária é aceita.
    expect(AdminInvitationInput.parse(convite).guests[0]).toMatchObject({ ageRange: null });
  });

  it("Invitation (RSVP público) aceita convite sem lado", () => {
    const inv = Invitation.parse({
      label: "Família Sem Lado",
      side: null,
      maxGuests: 1,
      allowPlusOne: false,
      guests: [
        {
          id: 1,
          name: "Téo Prado",
          isChild: true,
          ageRange: null,
          isPlusOne: false,
          rsvpStatus: "pending",
        },
      ],
      contact: { email: null, phone: null },
      deadline: "2027-03-10T23:59:59-03:00",
      isClosed: false,
    });
    expect(inv.side).toBeNull();
  });
});
