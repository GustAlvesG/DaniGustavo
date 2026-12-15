import type { ImportRowPreview } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import { agruparPorConvite } from "./importacao.ts";

const linha = (line: number, invitation: string, extra: Partial<ImportRowPreview> = {}) =>
  ({
    line,
    invitation,
    name: `Pessoa ${line}`,
    side: "",
    type: "adulto",
    errors: [],
    warnings: [],
    duplicate: false,
    ...extra,
  }) satisfies ImportRowPreview;

describe("agruparPorConvite", () => {
  it("junta as linhas do mesmo convite e decide a situação", () => {
    const g = agruparPorConvite([
      linha(2, "Família Guimarães"),
      linha(3, "Família Guimarães", { warnings: ["Sem faixa etária."] }),
      linha(4, "Marina Toledo", { duplicate: true }),
      linha(5, "Família Peixoto", { errors: ["Faixa inválida."] }),
      linha(6, "Rita Fagundes"),
    ]);
    expect(g.map((x) => [x.convite, x.pessoas, x.situacao])).toEqual([
      ["Família Guimarães", 2, "aviso"],
      ["Marina Toledo", 1, "existe"],
      ["Família Peixoto", 1, "erro"],
      ["Rita Fagundes", 1, "ok"],
    ]);
    expect(g[0]!.obs).toBe("Linha 3: Sem faixa etária.");
    expect(g[2]!.obs).toBe("Linha 5: Faixa inválida.");
  });

  it("linha sem convite vira um grupo próprio", () => {
    expect(agruparPorConvite([linha(7, " ", { errors: ["Falta o convite."] })])[0]!.convite).toBe(
      "Linha 7",
    );
  });
});
