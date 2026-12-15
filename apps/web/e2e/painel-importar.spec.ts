import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

/*
 * Painel: importar os 50 convidados do CSV de exemplo (modal em 3 etapas) → confirmar uma família
 * na gaveta → listas para fornecedores (buffet com restrição alimentar, portaria sem) → QR em lote
 * pela barra de seleção. Os convites do exemplo são apagados pela própria API do painel antes e
 * depois. Screenshots em .screenshots/fase-painel-novo/e2e/.
 */

const painelUrl =
  process.env.PAINEL_URL ??
  `${(process.env.API_URL ?? "http://localhost:3333").replace(/\/+$/, "")}/painel/`;
const apiBase = new URL("/api/admin", painelUrl).toString();
const email = process.env.E2E_ADMIN_EMAIL ?? process.env.ADMIN_EMAIL_1 ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? process.env.ADMIN_PASSWORD_INICIAL ?? "";
const root = join(__dirname, "..", "..", "..");
const exemplo = join(root, "docs", "exemplos", "convidados-exemplo.csv");
const shots = join(root, ".screenshots", "fase-painel-novo", "e2e");
const EXAMPLE_LABELS = ["Família Andrade", "Vó Lourdes", "Colegas do escritório", "Rita Calado"];

test.skip(!email || !password, "Defina ADMIN_EMAIL_1 e ADMIN_PASSWORD_INICIAL no .env.");
test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1440, height: 900 } });

/** Apaga os convites do CSV de exemplo (todos têm nomes fictícios próprios). */
async function removeExample(page: Page) {
  const labels = new Set(
    (await import("node:fs"))
      .readFileSync(exemplo, "utf8")
      .split(/\r?\n/)
      .slice(1)
      .map((l) => l.split(";")[0])
      .filter(Boolean),
  );
  const res = await page.request.get(`${apiBase}/invitations`);
  const { invitations } = (await res.json()) as { invitations: { id: number; label: string }[] };
  for (const inv of invitations.filter((i) => labels.has(i.label))) {
    await page.request.delete(`${apiBase}/invitations/${inv.id}`, {
      headers: { Origin: new URL(painelUrl).origin },
    });
  }
}

async function shot(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  for (const [w, h] of [
    [390, 844],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.screenshot({ path: join(shots, `${name}-${w}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

const aviso = (page: Page, texto: string | RegExp) =>
  page.getByRole("region", { name: "Avisos" }).getByText(texto);

async function abrirImportar(page: Page) {
  await page.getByRole("button", { name: "Mais" }).click();
  await page.getByRole("menuitem", { name: "Importar planilha" }).click();
  const modal = page.getByRole("dialog", { name: "Importar planilha" });
  await expect(modal).toBeVisible();
  return modal;
}

test("importar 50 convidados → confirmar família → listas → QR em lote", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(painelUrl);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Início" })).toBeVisible();
  await removeExample(page);

  // Modal de importação, etapa 1
  await page
    .getByRole("navigation", { name: "Seções do painel" })
    .getByRole("link", { name: /^Convites/ })
    .click();
  let modal = await abrirImportar(page);
  await shot(page, "importar");

  // Arquivo com erros: etapa 2 mostra os erros e não deixa importar
  const header = "convite;lado;nome;tipo;faixa_etaria;telefone;email;acompanhante;max_pessoas";
  await modal.locator('input[type="file"]').setInputFiles({
    name: "com-erros.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      `${header}\nFamília Teste;Dani;Ana Teste;adulto;;;;;;\nFamília Teste;Noiva;Bia Teste;criança;;;bia@;talvez;;\n;Gustavo;Sem Convite;;;;;;;\n`,
    ),
  });
  await modal.getByRole("button", { name: "Continuar" }).click();
  await expect(modal.getByRole("alert")).toContainText(/A planilha tem \d+ erros?/);
  await expect(modal.getByText(/Noiva/).first()).toBeVisible();
  await expect(modal.getByRole("button", { name: /^Importar/ })).toBeDisabled();
  await shot(page, "importar-previa-erros");

  // CSV de exemplo: 22 convites, 50 pessoas; avisos não bloqueiam
  await modal.getByRole("button", { name: "Voltar" }).click();
  await modal.locator('input[type="file"]').setInputFiles(exemplo);
  await expect(modal.getByText(/22 convites e 50 convidados encontrados/)).toBeVisible();
  await modal.getByRole("button", { name: "Continuar" }).click();
  const importar = modal.getByRole("button", { name: "Importar 22 convites" });
  await expect(importar).toBeEnabled();
  await expect(modal.getByRole("button", { name: /^Com aviso [1-9]/ })).toBeVisible();
  await shot(page, "importar-previa-ok");
  await importar.click();
  await expect(modal.getByText("22 convites criados")).toBeVisible();
  await expect(modal.getByText("São 50 convidados a mais na lista.")).toBeVisible();
  await modal.getByRole("button", { name: "Concluir" }).click();
  await expect(modal).toBeHidden();

  // Reimportar o mesmo arquivo: tudo já existe, nada a importar
  modal = await abrirImportar(page);
  await modal.locator('input[type="file"]').setInputFiles(exemplo);
  await modal.getByRole("button", { name: "Continuar" }).click();
  await expect(modal.getByText(/22 já existem e ficam de fora/)).toBeVisible();
  await expect(modal.getByRole("button", { name: /^Importar/ })).toBeDisabled();
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await expect(modal).toBeHidden();

  // Convites na lista; confirmar a Família Andrade pela gaveta
  for (const label of EXAMPLE_LABELS) {
    await expect(page.getByRole("button", { name: label, exact: true })).toBeVisible();
  }
  await page.getByRole("button", { name: "Família Andrade", exact: true }).click();
  const gaveta = page.getByRole("dialog", { name: "Família Andrade" });
  await expect(gaveta).toBeVisible();
  const grupos = gaveta.getByRole("group", { name: /^Resposta de / });
  const n = await grupos.count();
  expect(n).toBe(4);
  for (let i = 0; i < n; i++) {
    const vai = grupos.nth(i).getByRole("button", { name: "Vai" });
    // Um PUT por vez (cada um manda o convite inteiro).
    await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === "PUT" && /\/api\/admin\/invitations\/\d+$/.test(r.url()),
      ),
      vai.click(),
    ]);
    await expect(vai).toHaveAttribute("aria-pressed", "true");
  }
  await expect(aviso(page, /Resposta de .* atualizada\./).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(gaveta).toBeHidden();

  // Listas: modal com abas; buffet com restrição alimentar, portaria sem
  await page.goto(`${painelUrl}#/convites/listas/buffet`);
  const listas = page.getByRole("dialog", { name: "Listas para fornecedores" });
  await expect(listas.getByRole("tab", { name: "Buffet" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(listas.getByRole("cell", { name: "Theo Andrade" })).toBeVisible();
  await expect(listas.getByRole("columnheader", { name: "Restrição alimentar" })).toHaveCount(1);
  const csv = await page.request.get(`${apiBase}/invitations/lists/buffet.csv`);
  const text = await csv.text();
  expect(text).toContain("Convidado;Convite;Adulto/criança;Faixa etária;Restrição alimentar");
  expect(text).toContain("Theo Andrade;Família Andrade;Criança;3 a 7 anos");
  await shot(page, "lista-buffet");
  await listas.getByRole("tab", { name: "Portaria" }).click();
  await expect(listas.getByRole("cell", { name: "Theo Andrade" })).toBeVisible();
  await expect(listas.getByRole("columnheader", { name: "Restrição alimentar" })).toHaveCount(0);
  const portaria = await (
    await page.request.get(`${apiBase}/invitations/lists/portaria.csv`)
  ).text();
  expect(portaria).not.toContain("Restrição");
  await listas.getByRole("tab", { name: "Cerimonial" }).click();
  await expect(listas.getByText("Família Andrade").first()).toBeVisible();
  await shot(page, "lista-cerimonial");
  await listas.getByRole("button", { name: "Fechar", exact: true }).first().click();
  await expect(listas).toBeHidden();

  // QR em lote: seleciona os convites do exemplo e gera pela barra de seleção
  for (const label of EXAMPLE_LABELS) {
    await page.getByRole("checkbox", { name: `Selecionar ${label}` }).check();
  }
  const lote = page.getByRole("region", { name: "Ações com os itens selecionados" });
  await expect(lote).toContainText(`${EXAMPLE_LABELS.length} selecionados`);
  await lote.getByRole("button", { name: "Gerar QR codes" }).click();
  const qr = page.getByRole("dialog", { name: "QR codes para impressão" });
  await expect(qr).toBeVisible();
  const cartoes = page.locator(".cv-impressao .cv-cartao");
  await expect(cartoes).toHaveCount(EXAMPLE_LABELS.length);
  await expect(cartoes.first().locator(".cv-cartao__link")).toContainText("/c/");
  await shot(page, "qr-lote");

  // Tenta decodificar o QR com o BarcodeDetector do Chromium (não existe em todo sistema).
  const decoded = await page.evaluate(async () => {
    const BD = (
      window as unknown as {
        BarcodeDetector?: new (o: object) => {
          detect: (s: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;
    if (!BD) return null;
    const svg = document.querySelector(".cv-impressao .cv-cartao__qr svg")!;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.outerHTML)}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 400;
    canvas.getContext("2d")!.drawImage(img, 0, 0, 400, 400);
    const found = await new BD({ formats: ["qr_code"] }).detect(canvas);
    return found.map((f) => f.rawValue);
  });
  const firstLink = (await cartoes.first().locator(".cv-cartao__link").textContent()) ?? "";
  if (decoded === null) {
    test.info().annotations.push({
      type: "qr",
      description:
        "BarcodeDetector indisponível neste sistema: QR validado pelos testes unitários.",
    });
  } else {
    expect(decoded[0]).toContain(firstLink);
  }

  await page.emulateMedia({ media: "print" });
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.screenshot({ path: join(shots, "qr-impressao.png"), fullPage: true });
  await page.pdf({ path: join(shots, "qr-impressao.pdf"), format: "A4", printBackground: true });
  await page.emulateMedia({ media: "screen" });

  await removeExample(page);
});
