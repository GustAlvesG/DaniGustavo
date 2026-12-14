import { describe, expect, it } from "vitest";
import { closedContactText, formatWhatsapp } from "../src/phone.ts";

describe("formatWhatsapp", () => {
  it("formata celular e fixo sem o 55", () => {
    expect(formatWhatsapp("5524981197269")).toBe("(24) 98119-7269");
    expect(formatWhatsapp("552433334444")).toBe("(24) 3333-4444");
    expect(formatWhatsapp("")).toBe("");
    expect(formatWhatsapp("123")).toBe("123");
  });
});

describe("closedContactText", () => {
  it("cita os dois, um ou nenhum", () => {
    const d = "5524988530254";
    const g = "5524981197269";
    expect(closedContactText({ whatsappDani: d, whatsappGustavo: g })).toBe(
      "WhatsApp da Dani (24) 98853-0254 ou do Gustavo (24) 98119-7269",
    );
    expect(closedContactText({ whatsappDani: d })).toBe("WhatsApp da Dani (24) 98853-0254");
    expect(closedContactText({ whatsappGustavo: g })).toBe("WhatsApp do Gustavo (24) 98119-7269");
    expect(closedContactText({})).toBe("");
  });
});
