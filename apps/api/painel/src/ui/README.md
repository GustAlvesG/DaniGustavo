# Peças do painel (Fase B → Fase C)

Referência visual: `.screenshots/prototipo-painel/project/*.dc.html` e `SPEC.md`. Tudo em pt-BR,
sem emoji, sem dependência nova. Importe de `../ui/index.ts`.

## Estrutura

- `styles/tokens.css` cores, raios, sombras, medidas, camadas e `@font-face` (Jost, Cormorant).
- `styles/base.css` corpo 14px Jost, foco, utilitários (`.rotulo`, `.sutil`, `.sutil-p`, `.num`,
  `.titulo-pagina`, `.titulo-modal`, `.titulo-secao`, `.numero-destaque`, `.cartao`, `.pilha`,
  `.linha-flex`, `.so-leitor`).
- `styles/components.css` peças abaixo. `styles/shell.css` casca.
- Cada tela nova importa o próprio `pages/<tela>.css` com prefixo do bloco (ex.: `.cv-` em
  Convites, `.pr-` em Presentes). Não reutilize nomes antigos (`.button`, `.modal`, `.field`,
  `.card`, `.badge`, `.table`, `.tabs`, `.toast`, `.stack`): o `styles.css` antigo ainda está
  carregado até a Fase D. Controles de formulário usam `className="ctl"` (via `Input`, `Select`,
  `Textarea`) para vencer a regra global antiga de `input`.

## Botões (CSS)

`btn` (secundário, branco com borda) · `btn btn--primario` (marinho) · `btn--fantasma` ·
`btn--perigo` · `btn--perigo-texto` · `btn--whatsapp` · `btn--link` · tamanhos `btn--pequeno`,
`btn--icone` (quadrado; sempre com `aria-label`), `btn--bloco`. Contador: `<span className="btn__conta">`.

## Componentes

- `Icon({ name, size?: 14|16|18|20|40, title? })` traço 1.6; decorativo (aria-hidden) sem `title`.
- `Chip({ tom: "ok"|"aviso"|"erro"|"info"|"neutro", semBolinha? })`, `Marca({ neutra? })`.
- `Field({ label, hint?, error?, optional?, hideLabel?, children })` liga rótulo/dica/erro ao
  controle filho (id e aria por `cloneElement`, ou `children` como função que recebe as props).
  `Input`, `Select`, `Textarea`, `Checkbox({ label, hint? })`, `FormError({ message })`.
- `Modal({ open, onClose, title, description?, size?: "p"|"m"|"g"|"gg", footer?, onSubmit?, alert? })`
  `<dialog>` nativo (foco preso, Esc, véu fecha). Com `onSubmit` corpo e rodapé viram `<form>`
  (botão principal `type="submit"`). Foco inicial: atributo `data-autofocus` no campo.
  No celular vira folha inferior. `ConfirmModal({ open, title, children, confirmLabel, danger?, busy?, onConfirm, onCancel })`.
  Não use `<form method="dialog">`: quem fecha é o estado do React.
- `Drawer({ open, onClose, title, subtitle?, tabs?, tab?, onTabChange?, footer?, onPrev?, onNext?, position? })`
  gaveta à direita (tela toda no celular). `onPrev/onNext = null` desliga o botão; sem a prop
  some a navegação. Abas com setas do teclado.
- `Popover({ button, label, role?: "dialog"|"menu", align?, width?, folgado?, open?, onOpenChange?, children })`
  `children` pode ser `(fechar) => ...`. Itens: `MenuItem({ onClick, icon?, perigo?, checked? })`, `MenuSeparador`.
- Barra de listas: `Toolbar({ children, segunda? })`, `SearchInput({ value, onChange, label, placeholder? })`,
  `Segmented({ label, options: [{ value, label, count? }], value, onChange })`,
  `FilterPopover({ groups, value, onApply, counts? })` (rascunho; Limpar/Aplicar),
  `SortMenu({ options: [{ value, label, dir? }], value: { chave, dir }, onChange })`,
  `ActivePills({ pills: [{ key, label, onRemove }], onClearAll, shown, total, unit? })`.
- `DataTable({ itens, colunas, chave, label, ordem?, onOrdenar?, selecao?, onAbrir?, ativa?, minWidth?, vazio? })`.
  Coluna: `{ id, titulo, celula, ordenavel?, largura?, numerica? }`. Na coluna principal use
  `<RowTitle>` (botão que abre a linha pelo teclado). Clique em outros botões/links não abre.
- `BulkBar({ count, actions: [{ label, onClick, perigo? }], onCancel, texto? })`.
- `EmptyState({ title, text?, icon?, action?: { label, onClick } | ReactNode, solto? })`,
  `Carregando({ label? })`, `ErroCarga({ message, onRetry? })`.
- `useToast()` → `toast("Link copiado.")`, `toast(texto, { tipo: "erro" })`,
  `toast(texto, { acao: { rotulo: "Desfazer", onClick } })`. Some em ~6 s; fica na camada do
  topo (por cima de gaveta/modal), mas com modal aberto a ação do aviso não é clicável: mostre o
  aviso depois de fechar o modal.

## Estado e dados

- Lógica pura e testada em `lib/` (`texto`, `filtros`, `ordenar`, `datas`, `convites`, `pedidos`);
  datas e dinheiro em `format.ts`. Teste novo: `lib/*.test.ts` (roda no `pnpm test`).
- Dados: `useDados("invitations" | "gifts" | "orders" | "messages" | "dashboard" | "settings" | "activity")`
  → `{ data, error, loading, recarregar }`. Cache único por chave, compartilhado com menu e busca.
  Depois de salvar: `invalidar("invitations", "dashboard", "activity")`. Otimista:
  `const desfazer = definir("messages", (d) => ...)`. Escrita continua com `send()` de `api.ts`.
- Busca, filtros, ordem e seleção são `useState` da tela (não vão para o hash).
- Rotas (`router.ts`): `useRota()` → `{ tela, item, busca, caminho }`. Gaveta aberta =
  `rota.item !== null`; abrir `abrirItem("convites", id)`, fechar `fecharItem("convites")`,
  Anterior/Próximo `abrirItem(tela, id, { substituir: true })`. Não rola a página.
- Casca (`shell/`): cada tela começa com `<TopBar titulo="Convites" acoes={...} />`.
  `useCasca()` → `{ usuario, abrirBusca, abrirConta, abrirModal({ tipo: "convite-novo" | ... }), sair }`.
- Modais globais em `modals/` (esboços com TODO); `App.tsx` liga `MODAIS_NOVOS` na Fase C.
