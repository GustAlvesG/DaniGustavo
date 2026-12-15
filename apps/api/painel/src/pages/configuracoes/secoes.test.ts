import { parseSettings, SETTINGS_KEYS } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import {
  atualizadoDe,
  CHAVES_EDITAVEIS,
  limparManual,
  mensagemAmigavel,
  montarBackup,
  prepararValor,
  resumo,
  SECOES,
  secaoBate,
  secaoPorId,
  slugDe,
  telefoneBonito,
  tempoRelativo,
} from "./secoes.ts";

const AGORA = new Date("2026-12-15T15:00:00Z");

describe("seções", () => {
  it("toda chave de settings tem exatamente uma seção que a edita", () => {
    const sem = SETTINGS_KEYS.filter((k) => !CHAVES_EDITAVEIS.includes(k));
    expect(sem).toEqual([]);
    expect(new Set(CHAVES_EDITAVEIS).size).toBe(CHAVES_EDITAVEIS.length);
  });

  it("ids únicos", () => {
    expect(new Set(SECOES.map((s) => s.id)).size).toBe(SECOES.length);
  });
});

describe("resumo", () => {
  const v = {
    "couple.names": "Dani & Gustavo",
    "couple.monogram": "D & G",
    "wedding.datetime": "2027-04-10T16:00:00-03:00",
    "rsvp.deadline": "2027-03-10T23:59:00-03:00",
    "ceremony.venue": { name: "Solare Roma", address: "R. A, 1", time: "16h" },
    "reception.venue": { name: "Solare Roma", address: "R. A, 1", time: "18h" },
  };
  it("casal", () => {
    expect(resumo("casal", v, AGORA)).toBe(
      "Dani & Gustavo · sábado, 10 de abril de 2027, 16h · monograma D & G",
    );
  });
  it("locais no mesmo lugar", () => {
    expect(resumo("locais", v, AGORA)).toContain("recepção às 18h no mesmo local");
  });
  it("prazo conta os dias", () => {
    expect(resumo("prazo", v, AGORA)).toContain("faltam 85 dias");
  });
  it("tolera valores vazios", () => {
    expect(resumo("contato", {}, AGORA)).toBe("Nenhum WhatsApp cadastrado.");
    expect(resumo("duvidas", {}, AGORA)).toBe("Nenhuma dúvida ainda.");
  });
});

describe("busca", () => {
  it("acha pelo conteúdo, sem acento", () => {
    const s = secaoPorId("duvidas")!;
    const v = { "faq.items": [{ question: "Posso levar crianças?", answer: "Sim." }] };
    expect(secaoBate(s, v, "criancas")).toBe(true);
    expect(secaoBate(s, v, "estacionamento")).toBe(false);
  });
});

describe("tempo e atualização", () => {
  it("relativo em pt-BR", () => {
    expect(tempoRelativo("2026-12-15T14:59:40Z", AGORA)).toBe("agora há pouco");
    expect(tempoRelativo("2026-12-12T15:00:00Z", AGORA)).toBe("há 3 dias");
    expect(tempoRelativo("2026-12-14T15:00:00Z", AGORA)).toBe("há 1 dia");
    expect(tempoRelativo("2026-10-01T15:00:00Z", AGORA)).toBe("há 2 meses");
  });
  it("pega a gravação mais recente da seção", () => {
    const s = secaoPorId("casal")!;
    const meta = {
      "couple.names": { updatedAt: "2026-12-01T10:00:00Z", updatedBy: "Gustavo" },
      "wedding.datetime": { updatedAt: "2026-12-12T15:00:00Z", updatedBy: "Dani" },
    };
    expect(atualizadoDe(s, meta, AGORA)).toBe("Atualizado há 3 dias por Dani");
    expect(atualizadoDe(s, {}, AGORA)).toBeNull();
  });
});

describe("antes de salvar", () => {
  it("contato: só dígitos e sem e-mail antigo", () => {
    const r = prepararValor("couple.contact", {
      whatsappDani: "(24) 99999-0000",
      email: "x@y.com",
      message: "oi",
    }) as Record<string, unknown>;
    expect(r).toEqual({ whatsappDani: "24999990000", whatsappGustavo: "", message: "oi" });
  });

  it("categorias: nova ganha código do nome, antiga mantém, sem repetir", () => {
    const r = prepararValor("gifts.categories", [
      { slug: "casa", label: "Casa" },
      { slug: "", label: "Lua de Mel!" },
      { slug: "", label: "Casa" },
    ]) as { slug: string }[];
    expect(r.map((c) => c.slug)).toEqual(["casa", "lua-de-mel", "casa-2"]);
  });

  it("manual: remove partes opcionais em branco e passa no schema", () => {
    const limpo = limparManual({
      dressCode: "x",
      schedule: [],
      palette: [],
      notes: ["a", "  "],
      invitation: " ",
      bridesmaids: { text: "", inspiration: { name: "", hex: "" } },
      groomsmen: { text: "", summary: "" },
      music: { text: "", albumText: "", playlistUrl: "", albumUrl: "" },
      verse: { text: "", reference: "" },
      missions: [{ title: "", text: "" }],
      missionsClosing: "",
    });
    expect(limpo).toEqual({
      dressCode: "x",
      schedule: [],
      palette: [],
      notes: ["a"],
      missions: [],
    });
    expect(parseSettings({ "godparents.manual": limpo }).ok).toBe(true);
  });

  it("slug", () => {
    expect(slugDe("Experiências & Passeios")).toBe("experiencias-passeios");
  });
});

describe("mensagens e backup", () => {
  it("troca a chave pelo nome", () => {
    expect(mensagemAmigavel("couple.names: Too small")).toBe("Nomes do casal: Too small");
    expect(mensagemAmigavel("seo (title): vazio")).toBe("Prévia do link (title): vazio");
  });
  it("telefone", () => {
    expect(telefoneBonito("5524999990000")).toBe("(24) 99999-0000");
    expect(telefoneBonito("")).toBe("");
  });
  it("backup traz todas as chaves", () => {
    const b = montarBackup({ "couple.names": "X" }, undefined, AGORA);
    expect(Object.keys(b.configuracoes).sort()).toEqual([...SETTINGS_KEYS].sort());
    expect(b.geradoEm).toBe(AGORA.toISOString());
  });
});
