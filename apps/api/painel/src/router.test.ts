import { describe, expect, it } from "vitest";
import { caminhoDe, chaveDeRolagem, hrefDe, lerRota, redirecionarLegado } from "./router.ts";

describe("lerRota", () => {
  it("telas e itens", () => {
    expect(lerRota("")).toMatchObject({ tela: "inicio", item: null, caminho: "/" });
    expect(lerRota("#/")).toMatchObject({ tela: "inicio", item: null });
    expect(lerRota("#/convites")).toMatchObject({ tela: "convites", item: null });
    expect(lerRota("#/convites/12")).toMatchObject({ tela: "convites", item: "12" });
    expect(lerRota("#/pedidos/01JFZ8Y3QK7K2M")).toMatchObject({
      tela: "pedidos",
      item: "01JFZ8Y3QK7K2M",
    });
    expect(lerRota("#/configuracoes/evento")).toMatchObject({
      tela: "configuracoes",
      item: "evento",
    });
  });
  it("query", () => {
    expect(lerRota("#/convites?ids=1,2").busca.get("ids")).toBe("1,2");
  });
  it("desconhecida", () => {
    expect(lerRota("#/xyz").tela).toBeNull();
    expect(lerRota("#/convites/1/2").tela).toBeNull();
  });
});

describe("caminhoDe e hrefDe", () => {
  it("monta os caminhos", () => {
    expect(caminhoDe("inicio")).toBe("/");
    expect(caminhoDe("convites", 12)).toBe("/convites/12");
    expect(hrefDe("pedidos", "AB")).toBe("#/pedidos/AB");
    expect(caminhoDe("recados", null)).toBe("/recados");
  });
});

describe("redirecionarLegado", () => {
  it("formulários e ferramentas de convites viram modal", () => {
    expect(redirecionarLegado("#/convites/novo")).toEqual({
      caminho: "/convites",
      modal: { tipo: "convite-novo" },
    });
    expect(redirecionarLegado("#/convites/12/editar")).toEqual({
      caminho: "/convites/12",
      modal: { tipo: "convite-editar", id: 12 },
    });
    expect(redirecionarLegado("#/convites/importar")).toEqual({
      caminho: "/convites",
      modal: { tipo: "importar" },
    });
    expect(redirecionarLegado("#/convites/qr?ids=3,x,7")).toEqual({
      caminho: "/convites",
      modal: { tipo: "qr", ids: [3, 7] },
    });
    expect(redirecionarLegado("#/convites/listas/portaria")).toEqual({
      caminho: "/convites",
      modal: { tipo: "listas", lista: "portaria" },
    });
    expect(redirecionarLegado("#/convites/listas")).toEqual({
      caminho: "/convites",
      modal: { tipo: "listas", lista: "buffet" },
    });
  });
  it("lembretes e conta abrem sobre o Início", () => {
    expect(redirecionarLegado("#/lembretes")).toEqual({
      caminho: "/",
      modal: { tipo: "lembretes" },
    });
    expect(redirecionarLegado("#/conta")).toEqual({ caminho: "/", modal: { tipo: "conta" } });
  });
  it("rotas novas não mudam", () => {
    expect(redirecionarLegado("#/convites/12")).toBeNull();
    expect(redirecionarLegado("#/pedidos")).toBeNull();
    expect(redirecionarLegado("")).toBeNull();
  });
});

describe("chaveDeRolagem", () => {
  it("abrir gaveta não muda a chave; trocar de tela muda", () => {
    expect(chaveDeRolagem(lerRota("#/convites"))).toBe(chaveDeRolagem(lerRota("#/convites/12")));
    expect(chaveDeRolagem(lerRota("#/convites"))).not.toBe(chaveDeRolagem(lerRota("#/pedidos")));
  });
});
