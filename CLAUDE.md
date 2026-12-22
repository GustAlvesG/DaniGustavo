O modelo Opus deve ser apenas orquestrar a operação e delegar as tarefas para subagentes Opus ou inferior para execução das tarefas. Deverá ser selecionado entre Opus, Sonnet e Haiku de acordo com a dificuldade do processo.

## Visão geral

Site de casamento de Dani & Gustavo: site público (convidados, RSVP, lista de presentes, recados) e painel dos noivos. Especificação completa em `docs/PROMPT.md` (pt-BR). Gustavo é dev Laravel: explique decisões não óbvias do Next.js em uma linha.

## Stack (como construído)

- Monorepo pnpm 12 (`pnpm-workspace.yaml`), Node 24 (roda `.ts` direto, sem build com tsc).
- `apps/web`: Next.js 16.4.6, React 19.3.0, Tailwind 4.3.3, Vitest 5 + Playwright 1.65.
- `apps/api`: Hono 4.13 (@hono/node-server), Better Auth 1.7 (só e-mail+senha, sem 2FA; rate limit no login), Zod 4, painel React + Vite 8 em `/painel`.
- `packages/db` (`@casamento/db`): Drizzle ORM 0.45 + mysql2 3.24 + drizzle-kit 0.31, migrations e seed.
- Banco: MariaDB 10.4 (XAMPP) em dev, MySQL 8 no CI. TypeScript 5.9, ESLint 9 (flat), Prettier 3.

## Estrutura

- `apps/web/` site público (`src/app`; leia `apps/web/AGENTS.md` e `node_modules/next/dist/docs/`). Textos e fotos de apresentação em `src/content/` (`home.ts`, `galeria.ts`, `paginas.ts`), fotos em `public/fotos/`; guia em `docs/PERSONALIZAR.md`.
- `apps/api/` API Hono (`src/app.ts`, `auth.ts`, `env.ts`, `middleware/`, rotas do painel em `src/admin/`) e painel (`painel/src/`: `App.tsx` liga as telas, `router.ts` rotas por hash, `shell/` casca (menu, barra superior, busca Ctrl K, conta), `ui/` peças (guia em `ui/README.md`), `pages/<tela>/Tela<Nome>.tsx` + CSS próprio, `modals/` modais globais, `lib/` lógica pura testada, `data.ts` cache, `styles/` tokens e base, `fonts/` Jost e Cormorant locais com `OFL.txt`, `api.ts`).
- `packages/db/` schema, migrations, seed, `src/cli.ts`.
- `docs/PROMPT.md` especificação; `.github/workflows/ci.yml`; `docker-compose.yml` (opcional, só dev); `.screenshots/` (ignorado pelo git).
- Produção (VPS + Docker): `Dockerfile` (alvos `web` e `api`), `docker-compose.prod.yml`, `deploy/site.caddy`, `deploy/deploy.conf`, `.env.production.example`, `scripts/setup-vps.sh`, `scripts/backup-db.sh`; passo a passo em `docs/DEPLOY.md`.

## Comandos

Setup do zero: `cp .env.example .env` (preencher) → subir MariaDB (`C:\xampp\mysql\bin\mysqld.exe --defaults-file=C:\xampp\mysql\bin\my.ini`) → `pnpm install` → `pnpm db:reset` → `pnpm dev`.

- `pnpm dev` sobe web e api em paralelo; `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format` / `format:check`.
- E2E: `pnpm --filter @casamento/web test:e2e`.
- Banco: `pnpm db:generate`, `db:migrate`, `db:seed`, `db:reset`; `db:setup` = só configurações + admins (primeira carga em produção, sem dados fictícios).
- Se `drizzle-kit migrate` falhar em silêncio: `pnpm --filter @casamento/db exec node src/cli.ts migrate`.

## URLs locais

- Site: http://localhost:3000 (h1 "Dani & Gustavo")
- API: http://localhost:3333/api/health
- Painel: http://localhost:3333/painel/

## Convenções

- Texto do site e do painel em pt-BR correto (acentos, tom caloroso, sem inglês na interface; regras completas em PROMPT §2).
- Commits em Conventional Commits, em pt-BR, terminando com linha em branco e `Co-Authored-By: ...`.
- Conteúdo provisório marcado com `TODO(conteudo)`.
- Dinheiro sempre em centavos (inteiro). IDs são ULID.
- Server Components por padrão; `"use client"` só quando necessário.
- Ler a documentação instalada da lib antes de usá-la (Next 16 difere do que se conhece).
- Não adicionar dependências sem perguntar.
- No fim de toda fase de UI, tirar screenshots em 390×844 e 1440×900 em `.screenshots/faseN/`.
- Importar helpers do Drizzle (`eq`, `and`, `sql`...) de `@casamento/db`, não de `drizzle-orm`.
- Um único `.env` na raiz, carregado por `loadRootEnv()`.

## Decisões (substituem PROMPT.md §3 e §6-8 onde houver conflito)

- Sem PHP: Laravel/Filament/Pest/dx-php foram trocados por `apps/api` (Hono + Better Auth, cadastro desativado, sem 2FA por decisão do casal) e `packages/db` (Drizzle).
- Painel próprio em React+Vite servido em `/painel`; em dev: `vite build --watch` + `node --watch`, sem HMR (atualizar a página). Rotas por hash sem roteador (`router.ts`): `#/<tela>[/:item]`, o item abre gaveta ou modal sem rolar a página (`#/presentes/novo` abre o novo presente); hashes antigos (`#/convites/novo`, `/importar`, `/qr`, `/listas/:tipo`, `#/lembretes`, `#/conta`) viram modal. Visual "Álbum, versão ferramenta" do protótipo (`.screenshots/prototipo-painel/`): CSS puro, sem dependência, fontes locais. Desktop com menu lateral; abaixo de 900px, menu inferior (Início, Convites, Menu, Conta) com folhas, gaveta em tela cheia e modal como folha. Dados em cache de módulo (`useDados`/`invalidar`), filtros e ordem no cliente; formulários com schemas zod de `packages/shared/src/admin.ts`. Popover em `position: fixed` (não é cortado pela tabela); aviso (toast) renderizado dentro do diálogo do topo para o "Desfazer" ser clicável com modal aberto. Efeitos com corpo em chaves: no Chrome novo `scrollTo` devolve Promise e quebrava a troca de tela.
- Decisões do casal no painel novo (migração `0007_painel_novo`, só colunas anuláveis): restrição alimentar (`dietaryNotes`) só no painel e na lista do buffet, nunca no RSVP do site nem na portaria; recado com 3 estados (pendente, aprovado, oculto via `messages.hidden_at`; reembolso oculta o recado); `gift_orders.refunded_at`/`refund_note` (motivo do reembolso); `settings.updated_by` ("Atualizado há X por Dani"). Endpoints novos: `POST /invitations/bulk`, `GET /invitations/export.csv?ids=`, `PATCH /messages/bulk`, `PATCH /gifts/bulk`, `POST /gifts/:id/duplicate`, `POST /reminders/send`, `GET /activity`; histórico do RSVP registra mudanças feitas pelo painel.
- `/api/admin/*`: sessão do Better Auth obrigatória (`requireSession`), isento de X-Web-Key; escrita com `Origin` de outra origem → 403 (CSRF); rate limit por usuário em reembolso, conciliação, upload e novo link; troca de senha limitada a 5/min no Better Auth.
- Fotos dos presentes: upload pelo painel (JPG/PNG/WebP até 2 MB, tipo conferido pelos bytes) em `UPLOAD_DIR` (padrão `apps/api/storage/uploads`, fora do git), servidas pela API em `/uploads/:arquivo`; o Next repassa `/uploads/*` à API por `rewrites`.
- Cache do site após mudanças no painel: a API chama `POST SITE_URL/api/revalidar` (Route Handler do Next, protegido pelo mesmo `X-Web-Key`) com as tags `site`/`gifts`/`messages` → `revalidateTag(tag, { expire: 0 })`.
- Reembolso (`src/orders/reconcile.ts`): `PaymentProvider.refund` + `applyCharge` (cotas devolvidas, recado sai do mural). Conciliação: botão no painel e rotina diária (`startReconcileJob` em `src/jobs.ts`) sobre pendentes e pedidos dos últimos 3 dias.
- Pagamentos atrás da interface `PaymentProvider` (`apps/api/src/payments/`): `simulado` (padrão; Pix fictício, cartões 4111…1111 aprova / 4000…0002 recusa, botão "Simular pagamento aprovado" que chama `POST /api/dev/orders/:id/approve`, só fora de produção, e entrega à rota real um webhook no formato do Asaas) e `asaas` (API v3 com `fetch`, sem SDK; Mercado Pago removido por decisão do casal). Asaas: Pix na nossa tela (cliente por CPF → cobrança PIX → `/pixQrCode`); cartão na fatura hospedada (`invoiceUrl`, `POST /api/orders/:id/card-checkout`), dados do cartão nunca passam por nós. Parcelamento até 12x escolhido na nossa tela: juros por conta do convidado pela tabela `payments.installment_fees` (painel), conta única em `cardInstallmentPlan` (shared; juros ⌈⌉, parcela ⌊⌋, sobra na última, mínimo R$ 5/parcela), recalculada na API; no Asaas vira um parcelamento (`installmentCount` + `totalValue`) e o pedido guarda o id dele (`installments`/`interest_cents` em `gift_orders`): qualquer parcela confirma o pedido uma vez, e status/cancelamento/estorno vão em `/installments/{id}`. CPF obrigatório no formulário só com Asaas (`requiresCpf` em `/api/gifts`), validado por dígitos, repassado ao Asaas e nunca gravado/logado. `.env`: `PAYMENT_PROVIDER=simulado|asaas` (explícito), `ASAAS_API_KEY`, `ASAAS_ENV` (deduzido pelo prefixo `$aact_hmlg_`/`$aact_prod_`; diverge → API não sobe), `ASAAS_WEBHOOK_TOKEN` (obrigatório em produção). Passo a passo em `docs/PERSONALIZAR.md` §6.
- Pedidos: `gifts.quota_sold` conta vendidas + reservadas; reserva com `SELECT … FOR UPDATE` na transação; pendente segura 30 min; rotina de expiração a cada 5 min dentro do processo da API (`src/jobs.ts`, `setInterval`), que antes confere no provedor se não foi pago e, no Asaas, apaga as cobranças abertas (o QR do Asaas valeria meses). Webhook `/api/webhooks/payments` confere o header `asaas-access-token` em tempo constante (401), ignora eventos que não mudam o pedido, é idempotente (`webhook_events.event_id` = id do evento, `payments.gateway_id`) e sempre consulta o status no provedor. Sem webhook, `GET /api/orders/:id` consulta o Asaas no máximo a cada 15 s por pedido. `applyCharge` em `src/orders/service.ts` é o único lugar que marca pedido como pago (e apaga a outra cobrança aberta do pedido).
- Status do Pix no navegador: Route Handler `/api/pedidos/[publicId]` do Next consultado a cada 3 s.
- Login do painel só com e-mail e senha (2FA removido a pedido do casal); rate limit do Better Auth ligado em todos os ambientes (5 tentativas/min por IP em `/sign-in/email`).
- Sem Docker local: dev usa MariaDB do XAMPP; `docker-compose.yml` é opcional; CI usa MySQL 8.
- Deploy (`docs/DEPLOY.md`, contrato na seção "Deploy: arquitetura da VPS ArtZan" abaixo): Docker na VPS compartilhada; o Caddy é o edge único (`/srv/edge`), sem Caddy no projeto. `name: casamento` e `SLUG="casamento"` não mudam (volumes com dados); aliases na rede `edge`: `casamento-web` e `casamento-api`; `db` só na rede `banco`. Dois hosts (`deploy/site.caddy`): `DOMAIN` → web, `API_DOMAIN` → api (painel, login, webhook do Asaas); no host da API só passam `/painel`, `/api/auth`, `/api/admin`, `/api/webhooks`, `/api/health` e `/uploads`. Web build com `NEXT_OUTPUT=standalone` (só no Docker) e `outputFileTracingRoot` na raiz; `NEXT_PUBLIC_SITE_URL` e `API_URL` (rewrite de `/uploads`) são build args. Revalidação pela rede interna (`WEB_INTERNAL_URL=http://web:3000`), `/api/revalidar` fechado no `site.caddy`. IP real: snippet `ip_real` do edge sobrescreve `X-Forwarded-For`/`X-Real-IP` com `{client_ip}` (Cloudflare em `trusted_proxies` no global do edge). Pool do mysql2 com `jsonStrings: true` (MySQL 8 e MariaDB ≥ 10.5 devolviam JSON já convertido e quebravam o parse).
- Schema compatível com MariaDB 10.4 e MySQL 8: sem `serial`, coluna JSON customizada (parse na leitura), DATETIME(3) em UTC preenchido pelo app, varchar indexado ≤191.
- Projeto em `C:\dev\casamento` (fora do OneDrive).
- Web→API: Server Actions enviam `X-Web-Key` em não-GET `/api/*`; `/api/webhooks/*` e `/api/auth/*` são isentos. URL e chave da API nunca vão ao bundle do cliente.
- Design "Álbum" (Proposta C): papel + tinta marinho, polaroids, cartões de fio duplo; tokens em `globals.css`, peças em `src/app/album.css`; revelações por `animation-timeline: view()` (sem JS), menu fixo de 72px com a data entrando ao rolar (IntersectionObserver).
- Next 16: `cacheComponents: true` (dados de runtime sob Suspense ou em cache); Tailwind v4 via `@tailwindcss/turbopack` (sem postcss config); ESLint flat com `eslint` puro; `typecheck` = `next typegen && tsc --noEmit`.

## Fases

- Fases 0 a 3: concluídas. Fase 4 (presentes e pagamento): concluída; Asaas implementado e testado com respostas gravadas, falta teste real no sandbox.
- Fase 5 (painel): concluída; painel refeito a partir do protótipo (fases A–D: backend + 0007, peças, telas, integração), aguardando revisão. Dashboard, convites (link, WhatsApp, respostas, CSV), presentes (CRUD, foto, ordem), pedidos (reembolso, conciliação), recados, configurações, trocar senha. E2E: `pnpm --filter @casamento/web exec playwright test --project=painel` (usa `ADMIN_EMAIL_1`/`ADMIN_PASSWORD_INICIAL` ou `E2E_ADMIN_*`; `PAINEL_URL` para outra porta). Complemento: importar convidados CSV/XLSX (`src/admin/guest-import.ts`, leitor próprio em `spreadsheet.ts`: zip pelo diretório central + `inflateRawSync`, sem dependência; exemplo em `docs/exemplos/`), QR em lote para impressão (`#/convites/qr`, gerador próprio em `packages/shared/src/qr.ts`, byte/M, testado com vetores da norma e um decodificador no teste) e listas buffet/cerimonial/portaria (`/api/admin/invitations/lists/:tipo[.csv]`, `#/convites/listas/:tipo`, portaria sem dados de saúde).
- Fase 6 (extras): concluída. Mural de recados (`/recados`, `GET/POST /api/messages`: só aprovados; POST com honeypot, 3 por 10 min por IP, entra pendente; tag de cache "messages"), PWA (`manifest.ts`, ícones em `/icons/*` via ImageResponse, `public/sw.js` com cache só de fontes/ícones e `offline.html`) e lembretes de RSVP (`apps/api/src/reminders.ts`, job horário `startReminderJob`, tabela `rsvp_reminders`, config privada em `settings.reminders`, página Lembretes no painel). `NEXT_DIST_DIR=.next-e2e` permite um segundo `next dev` ao lado do aberto.

## Pendências

- O CI nunca rodou no GitHub (ainda sem remote).
- `gsap` e `@gsap/react` ficaram sem uso depois do design "Álbum" (Lenis roda sozinho): remover com o ok do usuário.
- Asaas real sem teste em sandbox (a chave no `.env` é de produção): com uma chave `$aact_hmlg_`, validar Pix, fatura do cartão e webhook antes de publicar.
- Conciliação diária e reembolso pelo painel: prontos sobre a interface (`getCharge`/`refund`); validar com o Asaas no sandbox.
- Parcelamento: validar no sandbox que pagar a fatura cobra o parcelamento inteiro, quais webhooks chegam (todas as parcelas confirmadas de uma vez?), o estorno de todas as parcelas e se `GET /installments/{id}/payments` aceita `limit=100`. Preencher a tabela de juros (Configurações) com as taxas reais da conta Asaas (`TODO(conteudo)`).
- Login no painel: 5 tentativas/min por IP; e2e + screenshots seguidos podem esbarrar no limite (reinicie a API de teste).
- CSP (PROMPT §9): Fase 7. Sem SDK de pagamento no front (o cartão é na página do Asaas); o QR é data URI (`img-src data:`).
- Painel novo: a migração 0007 e os testes com banco não rodaram (feito numa máquina sem MariaDB): rodar `pnpm db:migrate`, `pnpm test` e `pnpm --filter @casamento/web exec playwright test --project=painel` (e2e reescritos para a interface nova, ainda não executados).
- E2E: o `next dev` não sobe duas vezes na mesma pasta; com o servidor do usuário na 3000, rode `E2E_PORT=3000 pnpm --filter @casamento/web test:e2e`.

## Deploy: arquitetura da VPS ArtZan (siga ao criar ou alterar o deploy)

Este projeto roda numa VPS compartilhada com outros sites. Cada site fica num subdomínio
próprio de `artzan.tech` e sobe pelo script `site` da VPS (`site novo <repo>` /
`site atualizar <slug>`). Um único Caddy, o "edge" (`/srv/edge`), é dono das portas 80/443,
emite os certificados e encaminha cada subdomínio ao container certo pela rede Docker
externa `edge`. O projeto precisa cumprir o contrato abaixo, que o `site verificar` confere.

### Arquivos obrigatórios no repositório

- `docker-compose.prod.yml`: o compose de produção. O `docker-compose.yml` fica livre para o dev.
- `.env.production.example`: todas as variáveis de produção, com comentários. O `.env` real
  nunca vai para o git.
- `deploy/deploy.conf`: arquivo bash lido pelo script (modelo abaixo).
- `deploy/site.caddy`: os blocos de site do Caddy para este projeto (modelo abaixo).

### Regras do `docker-compose.prod.yml`

- `name: <slug>` no topo. O slug é igual ao `SLUG` do `deploy.conf` e usa só `a-z`, `0-9` e `-`.
  Não mude o slug depois do primeiro deploy: o nome dos volumes depende dele.
- Nenhuma porta publicada para a internet. Nada de `ports:` com `80`, `443` ou `0.0.0.0`; só
  `127.0.0.1:PORTA:PORTA` (para túnel SSH), e mesmo assim comentado por padrão. Porta publicada
  pelo Docker passa por fora do UFW.
- Só os serviços que o Caddy precisa alcançar entram na rede `edge`, sempre com um alias
  único `<slug>-<serviço>`. A rede `edge` é compartilhada por todos os sites; sem o alias,
  dois projetos com um serviço `web` colidiriam no DNS do Docker.

  ```yaml
  services:
    web:
      networks:
        interno:
        edge:
          aliases: [meusite-web]
  networks:
    interno:
    edge:
      external: true
  ```

- Banco, cache, filas e serviços internos ficam só em redes privadas do projeto, nunca na
  `edge`. Se o banco não precisa de internet, use uma rede com `internal: true`.
- Todo serviço de longa duração: `restart: unless-stopped`, `healthcheck`, e log com rotação
  (`driver: json-file`, `max-size: 10m`, `max-file: 3`).
- O `healthcheck` não pode depender das migrations: o script espera os healthchecks
  (`up -d --build --wait`) e só depois roda o `pos_subida`.
- Sem `container_name` (nomes de container são globais na VPS). Serviço com `build:` e
  `image:` usa `image: <slug>/<serviço>`, senão dois projetos com `image: app` se sobrescrevem.
- Toda variável usada no compose existe no `.env.production.example` (mesmo vazia): o
  `site verificar` roda `docker compose config` com um `.env` fictício gerado do exemplo.
- Dados persistentes em volumes nomeados (banco, uploads), nunca dentro da imagem.
- Ferramentas avulsas (migrations, primeira carga) como serviços com `profiles: [tools]`,
  rodados com `docker compose run --rm <serviço>`.
- As URLs públicas saem das variáveis de domínio do `.env` (ex.: `https://${DOMAIN}`), nunca
  fixas no código.
- Não inclua Caddy, Nginx, Traefik nem certbot no projeto: o edge cuida de HTTPS e proxy.

### `deploy/site.caddy`

Contém só blocos de site, sem o bloco global `{ ... }`. O script troca `${VAR}` pelos valores
do `.env` do projeto; só as variáveis que aparecem no arquivo são trocadas (linhas só de
comentário são descartadas). Não use `{$VAR}`: isso é variável de ambiente do container do
Caddy, que não tem o `.env` do projeto. Os upstreams usam o alias da rede `edge`. Snippets
próprios ficam globais no edge: prefixe com `<slug>_`. Dois snippets do edge estão
disponíveis (não os redefina):

- `import seguranca`: HSTS, `nosniff`, `Referrer-Policy`, remove `Server` e `X-Powered-By`.
- `import ip_real` (dentro de `reverse_proxy`): sobrescreve `X-Forwarded-For` e `X-Real-IP`
  com um único IP, o do visitante, já resolvido inclusive atrás da Cloudflare.

```caddy
${DOMAIN} {
	encode zstd gzip
	import seguranca
	reverse_proxy meusite-web:3000 {
		import ip_real
	}
}
```

### `deploy/deploy.conf`

```bash
SLUG="meusite"                          # = name: do compose
DOMAIN_VARS="DOMAIN"                    # variáveis do .env com os subdomínios públicos
REQUIRED_VARS="DOMAIN DB_PASSWORD"      # o script não sobe se alguma estiver vazia
SECRET_VARS="DB_PASSWORD APP_SECRET"    # vazias: o script gera com `openssl rand -hex 32`
HEALTH_URLS='https://${DOMAIN}/api/health'  # conferidas depois de subir (aspas simples)
# Opcionais:
# COMPOSE_FILE="docker-compose.prod.yml"
# ENV_EXAMPLE=".env.production.example"
# BACKUP_CMD="scripts/backup-db.sh"     # vai para o cron do root
# BACKUP_CRON="0 3 * * *"

# Ganchos opcionais: rodam num bash novo com `set -euo pipefail`, na pasta do projeto, depois
# do `up -d --build --wait`, com COMPOSE_FILE exportado (o `docker compose` puro já usa o de
# produção). Um erro interrompe o deploy. primeira_vez roda uma vez e grava .site/instalado
# (ignorado pelo git); se os volumes do projeto já existirem, o script pergunta antes.
# Os ganchos são lidos com `source`: no nível do arquivo, só atribuições.
primeira_vez() {   # só no primeiro deploy
  docker compose run --rm setup
}
pos_subida() {     # em todo deploy e atualização
  docker compose run --rm migrate
}
```

### Regras da aplicação

- Escuta em `0.0.0.0` numa porta interna. O app não faz TLS: o HTTPS termina no edge.
- Tem uma rota de saúde barata (`/api/health` ou `/health`), sem autenticação. É a mesma que
  o `healthcheck` do compose e o `HEALTH_URLS` usam. O script confere `HEALTH_URLS` direto
  no edge da própria VPS (sem depender do DNS) e espera HTTP 2xx/3xx.
- Atrás do proxy, o IP do visitante vem de `X-Forwarded-For` (um único valor, já tratado pelo
  edge) ou `X-Real-IP`. Rate limit e log de IP leem desses headers.
- Segredos gerados em hex (`openssl rand -hex 32`), porque `@ / : #` quebram URLs de conexão.
  No `.env` do Compose, valores com `$` vão entre aspas simples (`'$abc'`), senão o `$` vira
  variável.
- Build e start não podem depender de outro site da VPS. Se precisar de outro serviço da VPS,
  use a URL pública dele.

### Subdomínio

- Cada site tem seu subdomínio, no formato `<nome>.artzan.tech`. Se tiver API ou painel em
  host separado, use `<nome>-api.artzan.tech` ou `painel-<nome>.artzan.tech`. Só um nível:
  o SSL gratuito da Cloudflare cobre `*.artzan.tech`, mas não `*.<nome>.artzan.tech`.
- DNS na Hostinger (hPanel → Domínios → artzan.tech → DNS): registro A com o nome do
  subdomínio apontando para o IP da VPS, TTL 300. Não crie AAAA.


## Entendimento do código
- Este projeto tem um grafo do graphify em graphify-out/.
- Para qualquer pergunta sobre arquitetura, fluxo ou "onde fica X", consulte
  primeiro o grafo (GRAPH_REPORT.md, /graphify query, path, explain) antes de
  usar grep ou ler arquivos.
- Se o grafo estiver desatualizado em relação ao código, rode /graphify . --update.