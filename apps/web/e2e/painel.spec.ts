import { expect, test, type Page } from "@playwright/test";
import { painelCleanup, painelFixture } from "./support/db";

/*
 * Painel dos noivos (servido pela API em /painel). Usa um presente, um pedido pago (simulado) e
 * um recado criados só para o teste, e apaga tudo no fim. O convite criado aqui é excluído pelo
 * próprio painel.
 * Login: E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD, ou ADMIN_EMAIL_1/ADMIN_PASSWORD_INICIAL do .env.
 */

const painelUrl =
  process.env.PAINEL_URL ??
  `${(process.env.API_URL ?? "http://localhost:3333").replace(/\/+$/, "")}/painel/`;
const email = process.env.E2E_ADMIN_EMAIL ?? process.env.ADMIN_EMAIL_1 ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD_INICIAL ?? "";
const run = Date.now().toString(36);

test.skip(!email || !password, "Defina ADMIN_EMAIL_1 e ADMIN_PASSWORD_INICIAL no .env.");
test.use({ viewport: { width: 1440, height: 900 } });

let fixture: { slug: string; publicId: string; giftId: number };

test.beforeAll(async () => {
  fixture = await painelFixture(run);
});

test.afterAll(async () => {
  await painelCleanup(run);
});

async function entrar(page: Page) {
  await page.goto(painelUrl);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
}

/** Link do menu lateral (o nome acessível inclui o contador, ex.: "Convites 62 convidados"). */
const menu = (page: Page, nome: string) =>
  page
    .getByRole("navigation", { name: "Seções do painel" })
    .getByRole("link", { name: new RegExp(`^${nome}`) });

/** Aviso (toast) com o texto, onde quer que esteja (no corpo ou dentro do diálogo do topo). */
const aviso = (page: Page, texto: string | RegExp) =>
  page.getByRole("region", { name: "Avisos" }).getByText(texto);

test("início → convite (modal, gaveta, excluir) → presente → recado com Desfazer → reembolso", async ({
  page,
}) => {
  await entrar(page);
  await expect(page.getByText("Arrecadado", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Prazo do RSVP", { exact: true }).first()).toBeVisible();

  // Trocar de tela pelo menu mostra a tela sem precisar recarregar.
  for (const [nome, titulo] of [
    ["Convites", "Convites"],
    ["Presentes", "Presentes"],
    ["Pedidos", "Pedidos"],
    ["Recados", "Recados"],
    ["Configurações", "Configurações"],
    ["Início", "Início"],
  ] as const) {
    await menu(page, nome).click();
    await expect(page.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
  }

  /* ------------------------------------------------------------ convite */
  const rotulo = `Convite E2E ${run}`;
  await menu(page, "Convites").click();
  await page.getByRole("button", { name: "Novo convite" }).first().click();
  const novo = page.getByRole("dialog", { name: "Novo convite" });
  await novo.getByLabel("Nome do convite").fill(rotulo);
  await novo.getByLabel("WhatsApp").fill("(24) 99999-0000");
  await novo.getByLabel("Nome do convidado 1").fill("Joana Teste");
  await novo.getByRole("button", { name: "Adicionar convidado" }).click();
  await novo.getByLabel("Nome do convidado 2").fill("Pedro Teste");
  await novo.getByRole("button", { name: "Criar convite" }).click();
  await expect(novo).toBeHidden();
  await expect(aviso(page, /Convite criado/)).toBeVisible();

  await page.getByLabel("Buscar convites e convidados").fill(rotulo);
  await page.getByRole("button", { name: rotulo, exact: true }).click();
  await expect(page).toHaveURL(/#\/convites\/\d+$/);
  const gaveta = page.getByRole("dialog", { name: rotulo });
  await expect(gaveta).toBeVisible();

  await gaveta
    .getByRole("group", { name: "Resposta de Joana Teste" })
    .getByRole("button", { name: "Vai" })
    .click();
  await expect(aviso(page, "Resposta de Joana atualizada.")).toBeVisible();

  await gaveta.getByRole("tab", { name: "Link e envio" }).click();
  await expect(gaveta.getByRole("textbox", { name: "Link do convite" })).toHaveValue(
    /\/c\/[0-9A-Z]{26}$/,
  );
  await expect(gaveta.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/5524999990000\?text=/,
  );

  // Fechar a gaveta volta para a lista (#/convites).
  await page.keyboard.press("Escape");
  await expect(gaveta).toBeHidden();
  await expect(page).toHaveURL(/#\/convites$/);

  // Lote: marcar como enviado e desfazer pelo aviso.
  await page.getByRole("checkbox", { name: `Selecionar ${rotulo}` }).check();
  const lote = page.getByRole("region", { name: "Ações com os itens selecionados" });
  await expect(lote).toContainText("1 selecionado");
  await lote.getByRole("button", { name: "Marcar como enviados" }).click();
  await expect(aviso(page, "Marcado como enviado.")).toBeVisible();
  await page
    .getByRole("region", { name: "Avisos" })
    .getByRole("button", { name: "Desfazer" })
    .click();
  await expect(aviso(page, "Envio desmarcado.")).toBeVisible();

  // Menu "⋯" da linha → excluir.
  await page.getByRole("button", { name: `Mais ações para ${rotulo}` }).click();
  await page.getByRole("menuitem", { name: "Excluir convite" }).click();
  const confirma = page.getByRole("alertdialog", { name: `Excluir “${rotulo}”?` });
  await confirma.getByRole("button", { name: "Excluir convite" }).click();
  await expect(aviso(page, "Convite excluído.")).toBeVisible();
  await expect(page.getByRole("button", { name: rotulo, exact: true })).toHaveCount(0);

  /* ------------------------------------------------------------ presente */
  await menu(page, "Presentes").click();
  await page.getByLabel("Buscar presentes").fill(`Presente e2e ${run}`);
  await page
    .getByRole("button", { name: `Editar Presente e2e ${run}` })
    .first()
    .click();
  const presente = page.getByRole("dialog", { name: "Editar presente" });
  await presente.getByLabel("Descrição").fill("Descrição alterada no e2e.");
  await presente.getByLabel("Preço da cota").fill("130,00");
  await presente.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(presente).toBeHidden();
  await expect(aviso(page, /Presente salvo/)).toBeVisible();
  await expect(page.getByText("R$ 130,00 a cota").first()).toBeVisible();

  // #/presentes/novo abre o modal vazio.
  await page.goto(`${painelUrl}#/presentes/novo`);
  const novoPresente = page.getByRole("dialog", { name: "Novo presente" });
  await expect(novoPresente).toBeVisible();
  await novoPresente.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(/#\/presentes$/);

  /* ------------------------------------------------------------ recado */
  await menu(page, "Recados").click();
  await page.getByRole("button", { name: `Ler o recado de Tia E2E ${run}` }).click();
  const leitura = page.getByRole("dialog", { name: `Recado de Tia E2E ${run}` });
  await expect(leitura).toContainText(`Recado e2e ${run}`);
  await leitura.getByRole("button", { name: "Aprovar" }).click();
  await expect(aviso(page, "Recado aprovado. Já está no mural.")).toBeVisible();
  // O aviso fica dentro do diálogo do topo: "Desfazer" é clicável mesmo com o modal aberto.
  await page
    .getByRole("region", { name: "Avisos" })
    .getByRole("button", { name: "Desfazer" })
    .click();
  await expect(aviso(page, "Pronto, voltou como estava.")).toBeVisible();
  if (await leitura.isVisible()) await page.keyboard.press("Escape");

  const cartao = page
    .getByRole("list", { name: "Recados" })
    .getByRole("listitem")
    .filter({ hasText: `Recado e2e ${run}` });
  await expect(cartao).toContainText("Aguardando");
  await cartao.getByRole("button", { name: "Aprovar" }).click();
  await expect(aviso(page, "Recado aprovado. Já está no mural.")).toBeVisible();

  /* ------------------------------------------------------------ reembolso */
  await menu(page, "Pedidos").click();
  await page.getByLabel("Buscar pedidos").fill(`Madrinha E2E ${run}`);
  await page
    .getByRole("button", { name: new RegExp(`^Abrir pedido de Madrinha E2E ${run}`) })
    .click();
  await expect(page).toHaveURL(new RegExp(`#/pedidos/${fixture.publicId}$`));
  const pedido = page.getByRole("dialog", { name: /^PD-/ });
  await pedido.getByRole("button", { name: "Reembolsar" }).click();
  const reembolso = page.getByRole("alertdialog", { name: "Reembolsar este presente?" });
  await reembolso.getByLabel("Motivo").fill("Teste automático");
  await reembolso.getByRole("button", { name: "Reembolsar R$ 120,00" }).click();
  await expect(aviso(page, /Reembolso feito/)).toBeVisible();
  await expect(pedido.getByText("Reembolsado").first()).toBeVisible();
  await expect(pedido).toContainText("Teste automático");
});
