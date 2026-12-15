import type { AdminGuest, AdminInvitation, AdminRsvpLog } from "@casamento/shared";
import { AdminInvitationInput } from "@casamento/shared";
import { describe, expect, it } from "vitest";
import {
  aplicarMudancas,
  buscarConvite,
  contagemFiltros,
  convitesDaOrdem,
  dataHora,
  historico,
  noSegmentoConvite,
  noSegmentoPessoa,
  ordenarConvites,
  ordenarPessoas,
  paraEntrada,
  passaFiltros,
  pessoasDe,
  relativo,
  whatsappLink,
} from "./logica.ts";

let gid = 0;
const g = (name: string, extra: Partial<AdminGuest> = {}): AdminGuest => ({
  id: ++gid,
  name,
  isChild: false,
  ageRange: null,
  isPlusOne: false,
  rsvpStatus: "pending",
  phone: null,
  email: null,
  dietaryNotes: null,
  respondedAt: null,
  ...extra,
});
const conv = (
  id: number,
  label: string,
  guests: AdminGuest[],
  extra: Partial<AdminInvitation> = {},
) =>
  ({
    id,
    token: `t${id}`,
    label,
    side: null,
    maxGuests: guests.length,
    allowPlusOne: false,
    contactEmail: null,
    contactPhone: null,
    sentAt: null,
    status: "pending",
    link: `https://site/c/t${id}`,
    guests,
    createdAt: "2026-11-20T13:00:00.000Z",
    updatedAt: "2026-11-20T13:00:00.000Z",
    ...extra,
  }) satisfies AdminInvitation;

const albuquerque = conv(
  1,
  "Família Albuquerque",
  [
    g("Helena Albuquerque", { rsvpStatus: "confirmed", respondedAt: "2026-12-15T12:40:00.000Z" }),
    g("Rafael Albuquerque", { rsvpStatus: "confirmed", dietaryNotes: "Vegetariano" }),
    g("Lia Albuquerque", { isChild: true, ageRange: "3-7" }),
  ],
  {
    side: "dani",
    contactPhone: "(24) 99812-3301",
    contactEmail: "helena@exemplo.com",
    sentAt: "2026-12-02T12:00:00.000Z",
  },
);
const marina = conv(
  2,
  "Marina Toledo",
  [g("Marina Toledo", { rsvpStatus: "confirmed", respondedAt: "2026-12-03T23:12:00.000Z" })],
  { side: "gustavo", contactPhone: "(21) 98744-1020" },
);
const otavio = conv(
  3,
  "Tio Otávio e tia Célia",
  [
    g("Otávio Duarte", { rsvpStatus: "declined", respondedAt: "2026-12-14T23:15:00.000Z" }),
    g("Célia Duarte", { rsvpStatus: "declined", dietaryNotes: "Alergia a camarão" }),
  ],
  { side: "gustavo", allowPlusOne: true },
);
const ramos = conv(4, "Família Ramos", [g("Sandra Ramos"), g("Paulo Ramos")], {
  contactPhone: "(24) 99821-4410",
});
const todos = [albuquerque, marina, otavio, ramos];

describe("filtros", () => {
  it("lado e envio aceitam qualquer opção marcada", () => {
    const f = { lado: ["dani", "sem"] };
    expect(todos.filter((c) => passaFiltros(c, f)).map((c) => c.id)).toEqual([1, 4]);
    expect(todos.filter((c) => passaFiltros(c, { envio: ["nao"] })).map((c) => c.id)).toEqual([
      2, 3, 4,
    ]);
  });

  it("composição exige todas as marcadas", () => {
    expect(todos.filter((c) => passaFiltros(c, { comp: ["dieta"] })).map((c) => c.id)).toEqual([
      1, 3,
    ]);
    expect(
      todos.filter((c) => passaFiltros(c, { comp: ["dieta", "crianca"] })).map((c) => c.id),
    ).toEqual([1]);
    expect(
      todos.filter((c) => passaFiltros(c, { comp: ["acomp", "dieta"] })).map((c) => c.id),
    ).toEqual([3]);
  });

  it("contato: sem e-mail e sem WhatsApp", () => {
    expect(
      todos.filter((c) => passaFiltros(c, { contato: ["semEmail", "semWhats"] })).map((c) => c.id),
    ).toEqual([3]);
  });

  it("conta quantos convites cada opção pega", () => {
    const n = contagemFiltros(todos);
    expect(n.lado).toEqual({ dani: 1, gustavo: 2, sem: 1 });
    expect(n.comp!.dieta).toBe(2);
  });
});

describe("busca", () => {
  it("acha pelo nome do convidado e destaca", () => {
    const r = buscarConvite(albuquerque, "rafael");
    expect(r.casa).toBe(true);
    expect([...r.hits]).toEqual([albuquerque.guests[1]!.id]);
    expect(r.motivo).toBe("");
  });

  it("sem acento e sem maiúscula", () => {
    expect(buscarConvite(otavio, "OTAVIO").casa).toBe(true);
    expect(buscarConvite(otavio, "celia").hits.size).toBe(1);
  });

  it("acha pelo telefone (só dígitos) e explica o motivo", () => {
    const r = buscarConvite(ramos, "99821");
    expect(r.casa).toBe(true);
    expect(r.motivo).toBe("Encontrado pelo contato: (24) 99821-4410");
    expect(buscarConvite(albuquerque, "helena@exemplo").casa).toBe(true);
  });

  it("não acha o que não existe", () => {
    expect(buscarConvite(marina, "joaquim").casa).toBe(false);
  });
});

describe("segmentos e pessoas", () => {
  it("situação por convite", () => {
    expect(todos.filter((c) => noSegmentoConvite(c, "parcial")).map((c) => c.id)).toEqual([1]);
    expect(todos.filter((c) => noSegmentoConvite(c, "naovao")).map((c) => c.id)).toEqual([3]);
  });

  it("pessoas: busca por nome traz só quem casou; pelo convite, todos", () => {
    expect(pessoasDe(todos, "rafael").map((p) => p.convidado.name)).toEqual(["Rafael Albuquerque"]);
    expect(pessoasDe(todos, "familia ramos")).toHaveLength(2);
    expect(pessoasDe(todos, "")).toHaveLength(8);
  });

  it("'Parciais' por pessoa = quem está num convite parcial", () => {
    const ps = pessoasDe(todos, "");
    expect(ps.filter((p) => noSegmentoPessoa(p, "parcial"))).toHaveLength(3);
    expect(ps.filter((p) => noSegmentoPessoa(p, "pendente"))).toHaveLength(3);
  });
});

describe("ordenação", () => {
  it("por nome, pessoas e pendentes primeiro", () => {
    expect(ordenarConvites(todos, { chave: "nome", dir: "asc" }).map((c) => c.id)).toEqual([
      1, 4, 2, 3,
    ]);
    expect(ordenarConvites(todos, { chave: "pessoas", dir: "desc" })[0]!.id).toBe(1);
    expect(ordenarConvites(todos, { chave: "pendentes", dir: "asc" }).map((c) => c.id)).toEqual([
      4, 1, 2, 3,
    ]);
  });

  it("última resposta e envio deixam os vazios no fim", () => {
    expect(ordenarConvites(todos, { chave: "resposta", dir: "desc" }).map((c) => c.id)).toEqual([
      1, 3, 2, 4,
    ]);
    expect(ordenarConvites(todos, { chave: "envio", dir: "asc" }).map((c) => c.id)[0]).toBe(1);
  });

  it("pessoas por restrição e ordem dos convites na gaveta", () => {
    const ps = ordenarPessoas(pessoasDe(todos, ""), { chave: "restricao", dir: "asc" });
    expect(ps.slice(0, 2).map((p) => p.convidado.dietaryNotes)).toEqual([
      "Alergia a camarão",
      "Vegetariano",
    ]);
    expect(convitesDaOrdem(ps).slice(0, 2)).toEqual([3, 1]);
  });
});

describe("histórico", () => {
  it("junta criação, envio e registros do servidor, mais recente primeiro", () => {
    const regs: AdminRsvpLog[] = [
      {
        id: 1,
        createdAt: "2026-12-15T12:40:00.000Z",
        origem: "site",
        tipo: "rsvp",
        por: null,
        lines: ["Helena: vai"],
      },
      {
        id: 2,
        createdAt: "2026-12-14T10:00:00.000Z",
        origem: "painel",
        tipo: "rsvp",
        por: "Dani",
        lines: ["Rafael: vai"],
      },
      {
        id: 3,
        createdAt: "2026-12-10T10:00:00.000Z",
        origem: "painel",
        tipo: "novo-link",
        por: "Gustavo",
        lines: [],
      },
    ];
    const h = historico(albuquerque, regs);
    expect(h.map((e) => e.titulo)).toEqual([
      "Resposta pelo site",
      "Resposta marcada por Dani",
      "Novo link gerado por Gustavo",
      "Link enviado",
      "Convite criado",
    ]);
    expect(h[2]!.linhas).toEqual(["O link anterior parou de funcionar."]);
  });
});

describe("escrita", () => {
  it("PUT manda todos os campos e a restrição de cada convidado", () => {
    const corpo = paraEntrada(albuquerque, {
      [albuquerque.guests[2]!.id]: { rsvpStatus: "declined" },
    });
    expect(AdminInvitationInput.safeParse(corpo).success).toBe(true);
    expect(corpo.guests.map((x) => x.dietaryNotes)).toEqual([null, "Vegetariano", null]);
    expect(corpo.guests.map((x) => x.rsvpStatus)).toEqual(["confirmed", "confirmed", "declined"]);
    expect(corpo.guests.every((x) => "dietaryNotes" in x && "id" in x)).toBe(true);
  });

  it("restrição vazia vira null; mudança local marca a data da resposta", () => {
    const id = albuquerque.guests[1]!.id;
    expect(paraEntrada(albuquerque, { [id]: { dietaryNotes: "" } }).guests[1]!.dietaryNotes).toBe(
      null,
    );
    const lia = albuquerque.guests[2]!.id;
    const novo = aplicarMudancas(albuquerque, { [lia]: { rsvpStatus: "confirmed" } }, "AGORA");
    expect(novo.guests[2]!.respondedAt).toBe("AGORA");
    expect(novo.guests[0]).toBe(albuquerque.guests[0]);
  });
});

describe("textos", () => {
  const agora = new Date("2026-12-15T15:00:00.000Z"); // 12h em Brasília

  it("tempo relativo em dias do calendário", () => {
    expect(relativo("2026-12-15T14:30:00.000Z", agora)).toBe("agora há pouco");
    expect(relativo("2026-12-15T12:00:00.000Z", agora)).toBe("há 3 horas");
    expect(relativo("2026-12-14T23:15:00.000Z", agora)).toBe("ontem");
    expect(relativo("2026-12-09T14:00:00.000Z", agora)).toBe("há 6 dias");
  });

  it("data e hora no fuso de Brasília", () => {
    expect(dataHora("2026-12-15T12:40:00.000Z")).toBe("15/12/2026 às 9h40");
  });

  it("WhatsApp com DDI e mensagem", () => {
    const url = whatsappLink(albuquerque);
    expect(url.startsWith("https://wa.me/5524998123301?text=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("https://site/c/t1");
  });
});
