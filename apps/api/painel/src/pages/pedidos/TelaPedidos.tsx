/*
 * Tela Pedidos: indicadores, gráfico das últimas 8 semanas, lista com busca/filtros/ordem e a
 * gaveta do pedido (#/pedidos/:publicId) com reembolso e conferência de pagamentos.
 * Cache: useDados("orders"). Detalhe (pagamentos, recado, reembolso): GET /orders/:publicId.
 */
import type { AdminOrder, AdminOrderDetail, ReconcileResult } from "@casamento/shared";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage, send } from "../../api.ts";
import { invalidar, useDados } from "../../data.ts";
import { formatBRL, formatDateTime } from "../../format.ts";
import { diaLocal } from "../../lib/datas.ts";
import { alternarOrdem, type Ordem } from "../../lib/ordenar.ts";
import {
  ROTULO_METODO,
  ROTULO_STATUS,
  ROTULO_STATUS_CURTO,
  TOM_STATUS,
  casaPedido,
  codigoCurto,
  indicadores,
  rotuloForma,
  semanas,
} from "../../lib/pedidos.ts";
import { contar, inicial } from "../../lib/texto.ts";
import { abrirItem, fecharItem, hrefDe, useRota } from "../../router.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import {
  ActivePills,
  Carregando,
  Chip,
  Drawer,
  EmptyState,
  ErroCarga,
  Field,
  Icon,
  Input,
  Modal,
  Popover,
  SearchInput,
  Segmented,
  SortMenu,
  Toolbar,
  useToast,
  type OpcaoOrdem,
  type OpcaoSegmentada,
} from "../../ui/index.ts";
import {
  DIR_INICIAL,
  FILTROS_PEDIDO_VAZIOS,
  ROTULO_MURAL,
  ROTULO_PROVEDOR,
  contarFiltros,
  linhaTempo,
  liquidoDoPedido,
  ordenarPedidos,
  passaFiltros,
  pedidosCsv,
  pilulasDe,
  totalFiltrado,
  type ChaveOrdem,
  type FiltrosPedido,
  type Periodo,
} from "./pedidos.ts";
import "./pedidos.css";

type Segmento = "todos" | AdminOrder["status"];

const OPCOES_ORDEM: readonly OpcaoOrdem<ChaveOrdem>[] = [
  { value: "data", label: "Data", dir: "desc" },
  { value: "nome", label: "Quem deu", dir: "asc" },
  { value: "presente", label: "Presente", dir: "asc" },
  { value: "forma", label: "Forma", dir: "asc" },
  { value: "total", label: "Total", dir: "desc" },
  { value: "situacao", label: "Situação", dir: "asc" },
];

const PERIODOS: readonly { valor: Periodo; rotulo: string }[] = [
  { valor: "tudo", rotulo: "Todo o período" },
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "30", rotulo: "Últimos 30 dias" },
  { valor: "datas", rotulo: "Escolher datas" },
];

/** Status da cobrança no Asaas, em português; desconhecido não aparece. */
const STATUS_COBRANCA: Record<string, string> = {
  PENDING: "Aguardando",
  RECEIVED: "Recebida",
  CONFIRMED: "Confirmada",
  RECEIVED_IN_CASH: "Recebida",
  REFUNDED: "Estornada",
  REFUND_REQUESTED: "Estorno pedido",
  OVERDUE: "Vencida",
  DELETED: "Apagada",
};
const statusCobranca = (s: string | null) =>
  s ? (STATUS_COBRANCA[s.toUpperCase()] ?? null) : null;

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function TelaPedidos() {
  const rota = useRota();
  const toast = useToast();
  const { data, error, loading, recarregar } = useDados("orders");
  const [busca, setBusca] = useState("");
  const [segmento, setSegmento] = useState<Segmento>("todos");
  const [filtros, setFiltros] = useState<FiltrosPedido>(FILTROS_PEDIDO_VAZIOS);
  const [ordem, setOrdem] = useState<Ordem<ChaveOrdem>>({ chave: "data", dir: "desc" });
  const [conferindo, setConferindo] = useState(false);
  /** Sobe a cada conferência para a gaveta buscar o detalhe de novo. */
  const [versao, setVersao] = useState(0);

  const pedidos = data?.orders;
  const taxa = data?.cardFeePercent ?? 0;

  const base = useMemo(
    () => (pedidos ?? []).filter((p) => casaPedido(p, busca) && passaFiltros(p, filtros)),
    [pedidos, busca, filtros],
  );
  const lista = useMemo(
    () =>
      ordenarPedidos(
        base.filter((p) => segmento === "todos" || p.status === segmento),
        ordem,
      ),
    [base, segmento, ordem],
  );
  const ind = useMemo(() => indicadores(pedidos ?? [], taxa), [pedidos, taxa]);
  const grafico = useMemo(() => semanas(pedidos ?? []), [pedidos]);
  const soma = useMemo(() => totalFiltrado(lista), [lista]);

  const opcoesSegmento: OpcaoSegmentada<Segmento>[] = useMemo(() => {
    const n = (s: AdminOrder["status"]) => base.filter((p) => p.status === s).length;
    return [
      { value: "todos", label: "Todos", count: base.length },
      ...(["paid", "pending", "expired", "failed", "refunded"] as const).map((s) => ({
        value: s as Segmento,
        label: ROTULO_STATUS_CURTO[s],
        count: n(s),
      })),
    ];
  }, [base]);

  const pilulas = pilulasDe(filtros);
  const filtrado = busca.trim() !== "" || pilulas.length > 0 || segmento !== "todos";

  function limparTudo() {
    setBusca("");
    setSegmento("todos");
    setFiltros(FILTROS_PEDIDO_VAZIOS);
  }

  async function conferir() {
    setConferindo(true);
    try {
      const r = await send<ReconcileResult>("POST", "/orders/reconcile");
      const conferidos = contar(r.checked, "pedido conferido", "pedidos conferidos");
      toast(
        r.changed.length
          ? `Tudo conferido: ${conferidos}, ${contar(r.changed.length, "atualizado", "atualizados")}.`
          : `Tudo conferido: ${conferidos}. Nenhum pedido mudou.`,
        { tipo: r.errors ? "erro" : "ok" },
      );
      invalidar("orders", "dashboard", "activity", "messages");
      setVersao((v) => v + 1);
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    } finally {
      setConferindo(false);
    }
  }

  function exportar() {
    const blob = new Blob([pedidosCsv(lista)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pedidos-${diaLocal(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast(`Planilha de pedidos baixada, com ${contar(lista.length, "pedido", "pedidos")}.`);
  }

  const aberto = rota.item;
  const idx = aberto ? lista.findIndex((p) => p.publicId === aberto) : -1;
  const anterior = idx > 0 ? lista[idx - 1]! : null;
  const proximo = idx >= 0 && idx < lista.length - 1 ? lista[idx + 1]! : null;
  const irPara = (p: AdminOrder) => abrirItem("pedidos", p.publicId, { substituir: true });

  const totalSemanas = grafico.reduce((t, s) => t + s.totalCents, 0);
  const maiorSemana = Math.max(1, ...grafico.map((s) => s.totalCents));

  return (
    <>
      <TopBar
        titulo="Pedidos"
        subtitulo="Os presentes que os convidados deram pelo site, no Pix ou no cartão, pagos pelo Asaas."
        acoes={
          <>
            <button type="button" className="btn" onClick={exportar} disabled={!lista.length}>
              <Icon name="baixar" />
              Exportar planilha
            </button>
            <button
              type="button"
              className="btn btn--primario"
              onClick={conferir}
              disabled={conferindo}
              aria-busy={conferindo}
            >
              <Icon name="atualizar" className={conferindo ? "pd-girar" : undefined} />
              {conferindo ? "Conferindo…" : "Conferir pagamentos"}
            </button>
          </>
        }
      />

      {error && !data && <ErroCarga message={error} onRetry={recarregar} />}
      {loading && !data && <Carregando label="Carregando pedidos…" />}

      {data && (
        <>
          <section className="pd-indicadores" aria-label="Indicadores">
            <div className="cartao">
              <div className="rotulo">Recebido</div>
              <div className="pd-ind__valor">{formatBRL(ind.recebidoCents)}</div>
              <div className="pd-ind__nota">
                {contar(ind.pagos, "presente pago", "presentes pagos")}
              </div>
            </div>
            <div className="cartao">
              <div className="rotulo">Líquido</div>
              <div className="pd-ind__valor">{formatBRL(ind.liquidoCents)}</div>
              <div className="pd-ind__nota">
                {ind.taxasCents > 0
                  ? `Depois de ${formatBRL(ind.taxasCents)} de taxas do cartão`
                  : "Sem taxas até agora"}
              </div>
            </div>
            <div className="cartao">
              <div className="rotulo">Aguardando pagamento</div>
              <div className="pd-ind__valor--contagem">
                <span className="pd-ind__num">{ind.aguardando}</span>{" "}
                <span className="pd-ind__soma">{formatBRL(ind.aguardandoCents)}</span>
              </div>
              <div className="pd-ind__nota pd-ind__nota--contagem">
                cotas reservadas por 30 minutos
              </div>
            </div>
            <div className="cartao">
              <div className="rotulo">Reembolsados</div>
              <div className="pd-ind__valor--contagem">
                <span className="pd-ind__num">{ind.reembolsados}</span>{" "}
                <span className="pd-ind__soma">{formatBRL(ind.reembolsadosCents)}</span>
              </div>
              <div className="pd-ind__nota pd-ind__nota--contagem">devolvidos a quem deu</div>
            </div>
            <div className="cartao">
              <div className="rotulo">Ticket médio</div>
              <div className="pd-ind__valor">{formatBRL(ind.ticketMedioCents)}</div>
              <div className="pd-ind__nota">por presente pago</div>
            </div>
          </section>

          <section className="cartao pd-grafico" aria-labelledby="pd-semanas">
            <div className="pd-grafico__cab">
              <h2 className="titulo-modal" id="pd-semanas">
                Recebido por semana
              </h2>
              <span className="pd-grafico__resumo">
                {formatBRL(totalSemanas)} nas últimas 8 semanas
              </span>
            </div>
            <ul className="pd-barras">
              {grafico.map((s, i) => (
                <li
                  key={s.inicio}
                  aria-label={`Semana de ${ddmm(s.inicio)} a ${ddmm(s.fim)}: ${formatBRL(s.totalCents)}`}
                >
                  <span className="pd-barras__valor" aria-hidden="true">
                    {s.totalCents ? formatBRL(s.totalCents).replace(",00", "") : ""}
                  </span>
                  <div
                    className={`pd-barras__barra${i === grafico.length - 1 ? " pd-barras__barra--ultima" : ""}`}
                    style={{ height: `${Math.round((s.totalCents / maiorSemana) * 78)}%` }}
                  />
                  <span className="pd-barras__rotulo" aria-hidden="true">
                    {ddmm(s.fim)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="pd-lista" aria-label="Lista de pedidos">
            <Toolbar
              label="Busca e filtros dos pedidos"
              segunda={
                <ActivePills
                  pills={pilulas.map((p) => ({
                    key: p.chave,
                    label: p.rotulo,
                    onRemove: () => setFiltros((f) => ({ ...f, ...p.limpa })),
                  }))}
                  onClearAll={() => setFiltros(FILTROS_PEDIDO_VAZIOS)}
                  shown={lista.length}
                  total={data.orders.length}
                  unit="pedidos"
                />
              }
            >
              <SearchInput
                value={busca}
                onChange={setBusca}
                label="Buscar pedidos"
                placeholder="Quem deu, e-mail, presente ou código"
              />
              <Segmented
                label="Situação do pedido"
                options={opcoesSegmento}
                value={segmento}
                onChange={setSegmento}
              />
              <span
                style={{ marginLeft: "auto", display: "inline-flex", gap: 8, flexWrap: "wrap" }}
              >
                <FiltrosPedidos value={filtros} onApply={setFiltros} />
                <SortMenu options={OPCOES_ORDEM} value={ordem} onChange={setOrdem} />
              </span>
            </Toolbar>

            {lista.length === 0 ? (
              <div className="pd-tabela-caixa">
                {data.orders.length === 0 ? (
                  <EmptyState
                    icon="pedidos"
                    title="Nenhum presente pago ainda."
                    text="Quando alguém der um presente pelo site, o pedido aparece aqui."
                  />
                ) : (
                  <EmptyState
                    icon="pedidos"
                    title="Nenhum pedido com esses filtros."
                    text="Tente outra busca ou tire algum filtro para ver os presentes de novo."
                    action={filtrado ? { label: "Limpar filtros", onClick: limparTudo } : undefined}
                  />
                )}
              </div>
            ) : (
              <TabelaPedidos
                lista={lista}
                ordem={ordem}
                onOrdenar={(c) => setOrdem((o) => alternarOrdem(o, c, DIR_INICIAL[c]))}
                ativa={aberto}
                soma={soma}
              />
            )}
          </section>
        </>
      )}

      <Drawer
        open={aberto !== null}
        onClose={() => fecharItem("pedidos")}
        label="Detalhes do pedido"
        title={aberto ? codigoCurto(aberto) : ""}
        onPrev={anterior ? () => irPara(anterior) : null}
        onNext={proximo ? () => irPara(proximo) : null}
        position={idx >= 0 ? `${idx + 1} de ${lista.length}` : "Fora do filtro atual"}
      >
        {aberto && (
          <DetalhePedido
            key={aberto}
            publicId={aberto}
            taxa={taxa}
            versao={versao}
            onMudou={() => {
              invalidar("orders", "dashboard", "activity", "messages");
              setVersao((v) => v + 1);
            }}
            onConferir={conferir}
            conferindo={conferindo}
          />
        )}
      </Drawer>
    </>
  );
}

/* ------------------------------------------------------------------ filtros */

function FiltrosPedidos({
  value,
  onApply,
}: {
  value: FiltrosPedido;
  onApply: (f: FiltrosPedido) => void;
}) {
  const [open, setOpen] = useState(false);
  const [r, setR] = useState<FiltrosPedido>(value);
  const n = contarFiltros(value);
  const mudar = (p: Partial<FiltrosPedido>) => setR((x) => ({ ...x, ...p }));
  const hoje = diaLocal(new Date());

  return (
    <Popover
      label="Filtros"
      open={open}
      onOpenChange={(v) => {
        if (v) setR(value);
        setOpen(v);
      }}
      folgado
      width="min(360px, calc(100vw - 32px))"
      button={
        <>
          <Icon name="filtros" />
          Filtros
          {n > 0 && (
            <span className="btn__conta" aria-label={`${n} ${n === 1 ? "ativo" : "ativos"}`}>
              {n}
            </span>
          )}
        </>
      }
    >
      {(fechar) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onApply(r);
            fechar();
          }}
        >
          <fieldset className="filtros__grupo">
            <legend className="rotulo">Forma de pagamento</legend>
            <div className="filtros__opcoes">
              <label className="marcar">
                <input
                  type="checkbox"
                  className="chk"
                  checked={r.pix}
                  onChange={(e) => mudar({ pix: e.target.checked })}
                />
                Pix
              </label>
              <label className="marcar">
                <input
                  type="checkbox"
                  className="chk"
                  checked={r.card}
                  onChange={(e) => mudar({ card: e.target.checked })}
                />
                Cartão
              </label>
            </div>
          </fieldset>
          <fieldset className="filtros__grupo">
            <legend className="rotulo">Período</legend>
            <div className="filtros__opcoes">
              {PERIODOS.map((p) => (
                <label key={p.valor} className="marcar">
                  <input
                    type="radio"
                    name="pd-periodo"
                    className="chk"
                    checked={r.periodo === p.valor}
                    onChange={() => mudar({ periodo: p.valor })}
                  />
                  {p.rotulo}
                </label>
              ))}
            </div>
            {r.periodo === "datas" && (
              <div className="pd-filtros-datas">
                <Field label="De">
                  <Input
                    type="date"
                    max={hoje}
                    value={r.de}
                    onChange={(e) => mudar({ de: e.target.value })}
                  />
                </Field>
                <Field label="Até">
                  <Input
                    type="date"
                    max={hoje}
                    value={r.ate}
                    onChange={(e) => mudar({ ate: e.target.value })}
                  />
                </Field>
              </div>
            )}
          </fieldset>
          <fieldset className="filtros__grupo">
            <legend className="rotulo">Valor do pedido (R$)</legend>
            <div className="pd-filtros-datas">
              <Field label="Mínimo">
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={r.min}
                  onChange={(e) => mudar({ min: e.target.value })}
                />
              </Field>
              <Field label="Máximo">
                <Input
                  type="text"
                  inputMode="decimal"
                  placeholder="Sem limite"
                  value={r.max}
                  onChange={(e) => mudar({ max: e.target.value })}
                />
              </Field>
            </div>
          </fieldset>
          <label className="marcar">
            <input
              type="checkbox"
              className="chk"
              checked={r.recado}
              onChange={(e) => mudar({ recado: e.target.checked })}
            />
            <span>
              <strong style={{ fontWeight: 500 }}>Com recado</strong>
              <span className="sutil"> · quem deixou mensagem</span>
            </span>
          </label>
          <div className="pop__rodape">
            <button
              type="button"
              className="btn btn--fantasma"
              onClick={() => setR(FILTROS_PEDIDO_VAZIOS)}
            >
              Limpar
            </button>
            <button type="submit" className="btn btn--primario">
              Aplicar
            </button>
          </div>
        </form>
      )}
    </Popover>
  );
}

/* ------------------------------------------------------------------ tabela */

const COLUNAS: { id: ChaveOrdem; titulo: string; largura: string; numerica?: boolean }[] = [
  { id: "data", titulo: "Data", largura: "11%" },
  { id: "nome", titulo: "Quem deu", largura: "25%" },
  { id: "presente", titulo: "Presente", largura: "21%" },
  { id: "forma", titulo: "Forma", largura: "11%" },
  { id: "total", titulo: "Total", largura: "12%", numerica: true },
  { id: "situacao", titulo: "Situação", largura: "14%" },
];

function TabelaPedidos({
  lista,
  ordem,
  onOrdenar,
  ativa,
  soma,
}: {
  lista: readonly AdminOrder[];
  ordem: Ordem<ChaveOrdem>;
  onOrdenar: (c: ChaveOrdem) => void;
  ativa: string | null;
  soma: ReturnType<typeof totalFiltrado>;
}) {
  return (
    <div className="tabela-caixa pd-tabela-caixa">
      <table className="tabela pd-tabela" aria-label="Pedidos" style={{ minWidth: 880 }}>
        <thead>
          <tr>
            {COLUNAS.map((c) => {
              const ativo = ordem.chave === c.id;
              return (
                <th
                  key={c.id}
                  scope="col"
                  style={{ width: c.largura }}
                  className={c.numerica ? "tabela__col-num" : undefined}
                  aria-sort={ativo ? (ordem.dir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button type="button" className="tabela__ordenar" onClick={() => onOrdenar(c.id)}>
                    {c.titulo}
                    {ativo ? (
                      <Icon name={ordem.dir === "asc" ? "seta-cima" : "seta-baixo"} size={14} />
                    ) : (
                      <span className="tabela__seta" aria-hidden="true" />
                    )}
                  </button>
                </th>
              );
            })}
            <th scope="col" style={{ width: "6%" }}>
              <span className="so-leitor">Recado</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => {
            const [dia, hora] = formatDateTime(p.createdAt).replace(",", "").split(" ");
            return (
              <tr
                key={p.publicId}
                className={`tabela__linha--clicavel${ativa === p.publicId ? " tabela__linha--marcada" : ""}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button, a")) return;
                  abrirItem("pedidos", p.publicId);
                }}
              >
                <td>
                  <div className="pd-forte">{dia?.slice(0, 5)}</div>
                  <div className="pd-sub">{hora}</div>
                </td>
                <td>
                  <button
                    type="button"
                    className="tabela__nome"
                    aria-label={`Abrir pedido de ${p.buyerName}, ${codigoCurto(p.publicId)}`}
                    onClick={() => abrirItem("pedidos", p.publicId)}
                  >
                    {p.buyerName}
                  </button>
                  <div className="pd-sub">{p.buyerEmail}</div>
                </td>
                <td>
                  <div>{p.gift.title}</div>
                  {p.quantity > 1 && <div className="pd-sub">{p.quantity} cotas</div>}
                </td>
                <td>
                  <span className="pd-forma">
                    <Icon name={p.method === "pix" ? "dinheiro" : "pedidos"} />
                    {rotuloForma(p)}
                  </span>
                </td>
                <td className="tabela__col-num">
                  <span className="pd-forte" style={{ whiteSpace: "nowrap" }}>
                    {formatBRL(p.totalCents)}
                  </span>
                </td>
                <td>
                  <Chip tom={TOM_STATUS[p.status]}>{ROTULO_STATUS[p.status]}</Chip>
                </td>
                <td>
                  {p.message && (
                    <span
                      className="pd-recado-ico"
                      role="img"
                      aria-label="Tem recado"
                      title="Tem recado"
                    >
                      <Icon name="recados" />
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td>
              <span style={{ whiteSpace: "nowrap" }}>Total filtrado:</span>
            </td>
            <td>
              <span className="pd-sub">{contar(soma.quantidade, "pedido", "pedidos")}</span>
            </td>
            <td />
            <td />
            <td className="tabela__col-num">
              <span style={{ whiteSpace: "nowrap" }}>{formatBRL(soma.totalCents)}</span>
            </td>
            <td>
              <span className="pd-sub">{formatBRL(soma.pagoCents)} pagos</span>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ gaveta */

function DetalhePedido({
  publicId,
  taxa,
  versao,
  onMudou,
  onConferir,
  conferindo,
}: {
  publicId: string;
  taxa: number;
  versao: number;
  onMudou: () => void;
  onConferir: () => void;
  conferindo: boolean;
}) {
  const toast = useToast();
  const [o, setO] = useState<AdminOrderDetail | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [reembolsando, setReembolsando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    api<{ order: AdminOrderDetail }>(`/orders/${publicId}`)
      .then((r) => {
        if (!vivo) return;
        setO(r.order);
        setErro(null);
      })
      .catch((e) => {
        if (vivo) setErro(errorMessage(e));
      });
    return () => {
      vivo = false;
    };
  }, [publicId, versao, tentativa]);

  const copiar = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(codigoCurto(publicId));
      toast("Código copiado.");
    } catch {
      toast("Não deu para copiar. Selecione o código e copie.", { tipo: "erro" });
    }
  }, [publicId, toast]);

  if (!o) {
    return erro ? (
      <ErroCarga message={erro} onRetry={() => setTentativa((t) => t + 1)} />
    ) : (
      <Carregando label="Carregando o pedido…" />
    );
  }

  const cartao = o.method === "card";
  const { taxaCents, jurosCents, liquidoCents } = liquidoDoPedido(o, taxa);
  const cobrou = o.status === "paid" || o.status === "refunded";
  const prov = ROTULO_PROVEDOR[o.status];
  const passos = linhaTempo(o);
  const porCota = o.quantity > 0 ? Math.round(o.amountCents / o.quantity) : o.amountCents;
  const livre = o.gift.title.toLowerCase().includes("livre");
  const taxaTexto = String(taxa).replace(".", ",");

  async function reembolsar() {
    setOcupado(true);
    try {
      await send(
        "POST",
        `/orders/${publicId}/refund`,
        motivo.trim() ? { note: motivo.trim() } : {},
      );
      setReembolsando(false);
      setMotivo("");
      toast("Reembolso feito. O valor volta para quem deu pelo Asaas.");
      onMudou();
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <div className="linha-flex" style={{ marginBottom: 6 }}>
        <Chip tom={TOM_STATUS[o.status]}>{ROTULO_STATUS[o.status]}</Chip>
        <button type="button" className="btn btn--fantasma btn--pequeno" onClick={copiar}>
          <Icon name="copiar" size={16} />
          Copiar código
        </button>
      </div>
      <div className="pd-g-total">
        <span className="pd-g-total__valor">{formatBRL(o.totalCents)}</span>
        <span className="pd-g-total__sub">
          {o.gift.title}
          {livre ? " · valor livre" : ` · ${contar(o.quantity, "cota", "cotas")}`} ·{" "}
          {rotuloForma(o)}
        </span>
      </div>

      <h3 className="rotulo pd-g-secao">Resumo</h3>
      <dl className="pd-dl">
        <div>
          <dt>Presente</dt>
          <dd>{o.gift.title}</dd>
        </div>
        <div>
          <dt>Cotas</dt>
          <dd>{livre ? "Valor livre" : `${o.quantity} × ${formatBRL(porCota)}`}</dd>
        </div>
        <div>
          <dt>Valor</dt>
          <dd>{formatBRL(o.totalCents)}</dd>
        </div>
        <div>
          <dt>Taxa</dt>
          <dd>
            {!cartao
              ? "Sem taxa no Pix"
              : o.status === "paid"
                ? `${formatBRL(taxaCents)} (${taxaTexto}%)`
                : "Cobrada só se for pago"}
          </dd>
        </div>
        {o.interestCents > 0 && (
          <div>
            <dt>Juros</dt>
            <dd>
              {formatBRL(o.interestCents)} do parcelamento em {o.installments}x, pagos pelo
              convidado
            </dd>
          </div>
        )}
        <div>
          <dt>Líquido</dt>
          <dd>
            {o.status === "paid"
              ? formatBRL(liquidoCents)
              : o.status === "refunded"
                ? "R$ 0,00 (reembolsado)"
                : "Ainda não recebido"}
          </dd>
        </div>
      </dl>

      <h3 className="rotulo pd-g-secao">Quem deu</h3>
      <div className="pd-quem">
        <span className="pd-quem__avatar" aria-hidden="true">
          {inicial(o.buyerName)}
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 500 }}>{o.buyerName}</div>
          <a href={`mailto:${o.buyerEmail}`}>{o.buyerEmail}</a>
        </div>
      </div>

      <h3 className="rotulo pd-g-secao">Linha do tempo</h3>
      <ol className="pd-tempo">
        {passos.map((t, i) => (
          <li key={i}>
            <div className="pd-tempo__trilho" aria-hidden="true">
              <span className={`pd-tempo__ponto pd-tempo__ponto--${t.tom}`} />
              <span className="pd-tempo__fio" />
            </div>
            <div className="pd-tempo__corpo">
              <div className="pd-tempo__titulo">{t.titulo}</div>
              <div className="pd-tempo__quando">{t.quando}</div>
              {t.detalhe && <div className="pd-tempo__detalhe">{t.detalhe}</div>}
            </div>
          </li>
        ))}
      </ol>

      <h3 className="rotulo pd-g-secao">Pagamentos</h3>
      <div className="pd-pagamento">
        <div className="pd-pagamento__cab">
          <span style={{ fontWeight: 500 }}>
            Asaas · {cartao ? "Cartão (fatura do Asaas)" : "Pix"}
          </span>
          <Chip tom={prov.tom}>{prov.texto}</Chip>
        </div>
        {o.statusDetail && <div className="pd-pagamento__id">{o.statusDetail}</div>}
        {o.providerOrderId && (
          <div className="pd-pagamento__id">
            Identificador no Asaas: <code>{o.providerOrderId}</code>
          </div>
        )}
        <dl className="pd-dl">
          <div>
            <dt>Bruto</dt>
            <dd>{formatBRL(o.totalCents)}</dd>
          </div>
          <div>
            <dt>Taxa</dt>
            <dd>{formatBRL(cartao && cobrou ? taxaCents : 0)}</dd>
          </div>
          {jurosCents > 0 && (
            <div>
              <dt>Juros</dt>
              <dd>{formatBRL(jurosCents)}</dd>
            </div>
          )}
          <div>
            <dt>{o.status === "refunded" ? "Devolvido" : "Líquido"}</dt>
            <dd>
              {formatBRL(
                o.status === "refunded" ? o.totalCents : o.status === "paid" ? liquidoCents : 0,
              )}
            </dd>
          </div>
        </dl>
      </div>
      {o.payments.length > 1 &&
        o.payments.map((pg) => (
          <div key={pg.gatewayId} className="pd-pagamento">
            <div className="pd-pagamento__cab">
              <span style={{ fontWeight: 500 }}>
                {ROTULO_METODO[pg.method]} · {formatBRL(pg.grossCents)}
              </span>
              {statusCobranca(pg.gatewayStatus) && (
                <Chip tom="neutro">{statusCobranca(pg.gatewayStatus)}</Chip>
              )}
            </div>
            <div className="pd-pagamento__id">
              Cobrança <code>{pg.gatewayId}</code> · {formatDateTime(pg.createdAt)}
            </div>
          </div>
        ))}

      <h3 className="rotulo pd-g-secao">Recado</h3>
      {o.message ? (
        <>
          <blockquote className="pd-citacao">“{o.message}”</blockquote>
          <div className="pd-recado-rodape">
            {o.recado ? (
              <Chip tom={ROTULO_MURAL[o.recado.estado].tom}>
                {ROTULO_MURAL[o.recado.estado].texto}
              </Chip>
            ) : (
              <Chip tom="neutro">{o.showOnWall ? "Aguardando moderação" : "Não vai ao mural"}</Chip>
            )}
            {o.recado && (
              <a href={hrefDe("recados", o.recado.id)}>
                Abrir em Recados <Icon name="seta-direita" size={14} />
              </a>
            )}
          </div>
        </>
      ) : (
        <p className="pd-mudo">Quem deu não deixou recado neste pedido.</p>
      )}

      <div className="linha-flex" style={{ marginTop: 24 }}>
        <button type="button" className="btn" onClick={onConferir} disabled={conferindo}>
          <Icon name="atualizar" className={conferindo ? "pd-girar" : undefined} />
          {conferindo ? "Conferindo…" : "Conferir pagamentos"}
        </button>
        {o.canRefund && (
          <button type="button" className="btn btn--perigo" onClick={() => setReembolsando(true)}>
            <Icon name="reembolso" />
            Reembolsar
          </button>
        )}
      </div>

      <Modal
        open={reembolsando}
        onClose={() => !ocupado && setReembolsando(false)}
        title="Reembolsar este presente?"
        size="p"
        alert
        onSubmit={(e) => {
          e.preventDefault();
          void reembolsar();
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn--fantasma"
              onClick={() => setReembolsando(false)}
              disabled={ocupado}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn--perigo" disabled={ocupado}>
              {ocupado ? "Reembolsando…" : `Reembolsar ${formatBRL(o.totalCents)}`}
            </button>
          </>
        }
      >
        <p className="sutil-p" style={{ margin: 0 }}>
          Vamos pedir ao Asaas para devolver {formatBRL(o.totalCents)} a {o.buyerName}.
        </p>
        <ul className="pd-reemb__lista">
          <li>
            {cartao
              ? "O valor volta como estorno no cartão; pode aparecer só na próxima fatura."
              : "O valor volta pelo Pix, para a mesma conta que pagou."}
          </li>
          <li>
            {livre
              ? "A contribuição sai do total arrecadado."
              : o.quantity > 1
                ? `As ${o.quantity} cotas de ${o.gift.title} voltam a ficar livres na lista.`
                : `A cota de ${o.gift.title} volta a ficar livre na lista.`}
          </li>
          {o.message && <li>O recado sai do mural.</li>}
        </ul>
        <p className="sutil-p" style={{ margin: "8px 0 0" }}>
          Não dá para desfazer depois.
        </p>
        <div className="pd-reemb__campo">
          <Field label="Motivo" optional hint="Fica só aqui no painel, para vocês lembrarem.">
            <Input
              type="text"
              value={motivo}
              maxLength={191}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: comprou duas vezes por engano"
              data-autofocus
            />
          </Field>
        </div>
      </Modal>
    </>
  );
}
