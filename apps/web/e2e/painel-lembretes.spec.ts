import { expect, test, type Page } from "@playwright/test";

/*
 * Lembretes de RSVP no painel (modal aberto pelo Início, pela busca global, pelo cartão de
 * Configurações ou pelo hash antigo #/lembretes). Não envia e-mail de verdade: confere a
 * confirmação (cancelada) e o liga/desliga, restaurando a configuração no fim.
 */

const painelUrl =
  process.env.PAINEL_URL ??
  `${(process.env.API_URL ?? "http://localhost:3333").replace(/\/+$/, "")}/painel/`;
const email = process.env.E2E_ADMIN_EMAIL ?? process.env.ADMIN_EMAIL_1 ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD_INICIAL ?? "";

test.skip(!email || !password, "Defina ADMIN_EMAIL_1 e ADMIN_PASSWORD_INICIAL no .env.");
test.use({ viewport: { width: 1440, height: 900 } });

const aviso = (page: Page, texto: string | RegExp) =>
  page.getByRole("region", { name: "Avisos" }).getByText(texto);

async function salvarAuto(page: Page, ligado: boolean) {
  const modal = page.getByRole("dialog", { name: "Lembretes de RSVP" });
  await modal.getByLabel("Lembretes automáticos").setChecked(ligado);
  if (ligado) {
    // Mantém os dias que já estavam; só preenche se o campo vier vazio.
    const dias = modal.getByLabel("Quantos dias antes do prazo");
    if (!(await dias.inputValue()).trim()) await dias.fill("14, 3");
  }
  await modal.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(
    aviso(page, ligado ? "Lembretes automáticos salvos." : "Lembretes automáticos desligados."),
  ).toBeVisible();
}

test("lembretes: hash antigo, confirmação e liga/desliga refletido em Configurações", async ({
  page,
}) => {
  await page.goto(painelUrl);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();

  // #/lembretes (hash antigo) abre o modal sobre o Início.
  await page.goto(`${painelUrl}#/lembretes`);
  const modal = page.getByRole("dialog", { name: "Lembretes de RSVP" });
  await expect(modal).toBeVisible();
  await expect(page).toHaveURL(/#\/$/);
  await expect(modal.getByText(/pessoas? sem resposta/)).toBeVisible();

  const enviar = modal.getByRole("button", { name: "Enviar agora" });
  if (await enviar.isEnabled()) {
    await enviar.click();
    const confirma = page.getByRole("alertdialog", { name: "Enviar lembretes agora?" });
    await expect(confirma.getByText(/Vamos mandar um e-mail/)).toBeVisible();
    await confirma.getByRole("button", { name: "Cancelar" }).click();
    await expect(confirma).toBeHidden();
    await expect(modal).toBeVisible();
  }

  const estava = await modal.getByLabel("Lembretes automáticos").isChecked();
  await salvarAuto(page, !estava);

  // O cartão de Configurações usa o mesmo cache do modal: o chip muda sem recarregar.
  await page
    .getByRole("navigation", { name: "Seções do painel" })
    .getByRole("link", { name: /^Configurações/ })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Configurações" })).toBeVisible();
  await expect(page.getByText(!estava ? "Ligado" : "Desligado", { exact: true })).toBeVisible();

  await page.reload();
  await page.goto(`${painelUrl}#/lembretes`);
  await expect(
    page.getByRole("dialog", { name: "Lembretes de RSVP" }).getByLabel("Lembretes automáticos"),
  ).toBeChecked({
    checked: !estava,
  });

  // Restaura.
  await salvarAuto(page, estava);
});
