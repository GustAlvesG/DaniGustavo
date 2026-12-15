import { describe, expect, it } from "vitest";
import {
  casaBusca,
  contar,
  inicial,
  normalizar,
  primeiroNome,
  soDigitos,
  termos,
} from "./texto.ts";

describe("normalizar", () => {
  it("tira acentos, maiúsculas e espaços extras", () => {
    expect(normalizar("  Família   Júlia Conceição ")).toBe("familia julia conceicao");
    expect(normalizar("ÓTIMO à Noite")).toBe("otimo a noite");
  });
  it("aceita vazio", () => {
    expect(normalizar(null)).toBe("");
    expect(normalizar(undefined)).toBe("");
    expect(normalizar("   ")).toBe("");
  });
});

describe("casaBusca", () => {
  const campos = ["Família Albuquerque", "Helena", "Rafael", null, "helena@exemplo.com"];
  it("busca vazia casa com tudo", () => {
    expect(casaBusca(campos, "")).toBe(true);
    expect(casaBusca(campos, "   ")).toBe(true);
  });
  it("ignora acento e maiúscula", () => {
    expect(casaBusca(campos, "familia")).toBe(true);
    expect(casaBusca(campos, "ALBUQUERQUE")).toBe(true);
  });
  it("todos os termos precisam aparecer, em qualquer campo", () => {
    expect(casaBusca(campos, "helena rafael")).toBe(true);
    expect(casaBusca(campos, "helena marina")).toBe(false);
  });
  it("aceita números", () => {
    expect(casaBusca([42, "x"], "42")).toBe(true);
  });
});

describe("ajudantes de texto", () => {
  it("termos", () => expect(termos(" Júlia  Ferraz ")).toEqual(["julia", "ferraz"]));
  it("soDigitos", () => expect(soDigitos("(24) 99999-0000")).toBe("24999990000"));
  it("contar", () => {
    expect(contar(1, "convite", "convites")).toBe("1 convite");
    expect(contar(0, "convite", "convites")).toBe("0 convites");
  });
  it("inicial e primeiroNome", () => {
    expect(inicial("gustavo")).toBe("G");
    expect(inicial("")).toBe("?");
    expect(primeiroNome("Gustavo Delgado")).toBe("Gustavo");
  });
});
