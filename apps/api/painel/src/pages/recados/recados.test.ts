import type { AdminMessage } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import {
  contarPorEstado,
  dataCompleta,
  listar,
  proximoAposAgir,
  tempoRelativo,
  type Consulta,
} from "./recados.ts";

const agora = new Date("2026-12-15T13:00:00Z");
const m = (id: number, p: Partial<AdminMessage>): AdminMessage => ({
  id,
  author: `Autor ${id}`,
  body: "Texto",
  approved: false,
  estado: "pendente",
  giftTitle: null,
  orderPublicId: null,
  createdAt: "2026-12-14T12:00:00Z",
  ...p,
});
const msgs = [
  m(1, { author: "Júlia Ferraz", createdAt: "2026-12-15T09:31:00Z" }),
  m(2, {
    estado: "aprovado",
    giftTitle: "Jantar em Lisboa",
    orderPublicId: "PD-1",
    createdAt: "2026-12-01T12:00:00Z",
  }),
  m(3, { estado: "oculto", body: "Promoção de buffet" }),
];
const base: Consulta = {
  seg: "todos",
  busca: "",
  filtros: {},
  ordem: { chave: "data", dir: "desc" },
};

describe("recados", () => {
  it("conta por estado", () => {
    expect(contarPorEstado(msgs)).toEqual({ pendente: 1, aprovado: 1, oculto: 1, todos: 3 });
  });
  it("filtra por segmento e busca sem acento (autor, texto, presente)", () => {
    expect(listar(msgs, { ...base, seg: "pendente" }, agora).map((x) => x.id)).toEqual([1]);
    expect(listar(msgs, { ...base, busca: "julia" }, agora).map((x) => x.id)).toEqual([1]);
    expect(listar(msgs, { ...base, busca: "lisboa" }, agora).map((x) => x.id)).toEqual([2]);
    expect(listar(msgs, { ...base, busca: "buffet" }, agora).map((x) => x.id)).toEqual([3]);
  });
  it("filtra por origem e período", () => {
    expect(
      listar(msgs, { ...base, filtros: { origem: ["presente"] } }, agora).map((x) => x.id),
    ).toEqual([2]);
    expect(
      listar(msgs, { ...base, filtros: { origem: ["mural", "presente"] } }, agora),
    ).toHaveLength(3);
    expect(listar(msgs, { ...base, filtros: { periodo: ["7"] } }, agora).map((x) => x.id)).toEqual([
      1, 3,
    ]);
  });
  it("ordena por data e por autor", () => {
    expect(listar(msgs, base, agora).map((x) => x.id)).toEqual([1, 3, 2]);
    expect(
      listar(msgs, { ...base, ordem: { chave: "data", dir: "asc" } }, agora).map((x) => x.id),
    ).toEqual([2, 3, 1]);
    expect(
      listar(msgs, { ...base, ordem: { chave: "autor", dir: "asc" } }, agora).map((x) => x.id),
    ).toEqual([2, 3, 1]);
  });
  it("escolhe o próximo recado depois de agir", () => {
    expect(proximoAposAgir([1, 2, 3], 2, "pendente")).toBe(3);
    expect(proximoAposAgir([1, 2, 3], 3, "pendente")).toBe(2);
    expect(proximoAposAgir([1], 1, "pendente")).toBeNull();
    expect(proximoAposAgir([1, 2], 1, "todos")).toBe(1);
  });
  it("escreve datas em português", () => {
    expect(tempoRelativo("2026-12-15T12:30:00Z", agora)).toBe("há 30 minutos");
    expect(tempoRelativo("2026-12-14T12:00:00Z", agora)).toBe("ontem");
    expect(dataCompleta("2026-12-15T09:31:00Z")).toBe("15 de dezembro de 2026, às 06h31");
  });
});
