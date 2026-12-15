/*
 * Tela Recados: moderação do mural. Três estados (pendente, aprovado, oculto), indicadores
 * clicáveis, busca, filtros, ordem, ações nos cartões, lote e modal de leitura (#/recados/:id).
 * Mudanças são otimistas: a lista muda na hora, o PATCH confirma, e erro desfaz.
 */
import type { AdminMessage, MessageState } from "@casamento/shared";
import { useMemo, useState } from "react";
import { errorMessage, send } from "../../api.ts";
import { definir, invalidar, useDados } from "../../data.ts";
import {
  aplicar as aplicarFiltros,
  pilulas as pilulasDe,
  remover,
  type Filtros,
} from "../../lib/filtros.ts";
import type { Ordem } from "../../lib/ordenar.ts";
import { abrirItem, fecharItem, hrefDe, useRota } from "../../router.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import {
  ActivePills,
  BulkBar,
  Carregando,
  Chip,
  EmptyState,
  ErroCarga,
  FilterPopover,
  Icon,
  Modal,
  SearchInput,
  Segmented,
  SortMenu,
  Toolbar,
  useToast,
} from "../../ui/index.ts";
import { codigoCurto } from "../../lib/pedidos.ts";
import {
  contarPorEstado,
  dataCompleta,
  GRUPOS_FILTRO,
  PREDICADOS,
  listar,
  normalizarFiltros,
  proximoAposAgir,
  ROTULO_ESTADO,
  TOM_ESTADO,
  textoAcao,
  tempoRelativo,
  type ChaveOrdem,
  type Segmento,
} from "./recados.ts";
import "./recados.css";

const OPCOES_ORDEM = [
  { value: "data", label: "Data", dir: "desc" },
  { value: "autor", label: "Autor", dir: "asc" },
] as const;

const SEM_FILTROS: Filtros = {};

export function TelaRecados() {
  const toast = useToast();
  const rota = useRota();
  const { data, error, loading, recarregar } = useDados("messages");
  const config = useDados("settings");

  const [seg, setSeg] = useState<Segmento>("pendente");
  const [busca, setBusca] = useState("");
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [ordem, setOrdem] = useState<Ordem<ChaveOrdem>>({ chave: "data", dir: "desc" });
  const [sel, setSel] = useState<number[]>([]);

  const todos = data?.messages ?? [];
  const agora = useMemo(() => new Date(), [data]);
  const filtrosEf = normalizarFiltros(filtros);
  const contagem = contarPorEstado(todos);
  const lista = useMemo(
    () => listar(todos, { seg, busca, filtros, ordem }, agora),
    [todos, seg, busca, filtros, ordem, agora],
  );
  const ids = lista.map((m) => m.id);
  const selVisivel = sel.filter((i) => ids.includes(i));

  const escolherSeg = (s: Segmento) => {
    setSeg(s);
    setSel([]);
  };

  /* ---------------------------- mudar estado (otimista) ---------------------------- */

  async function gravar(alvos: { id: number; estado: MessageState }[]): Promise<boolean> {
    const porEstado = new Map<MessageState, number[]>();
    for (const a of alvos) porEstado.set(a.estado, [...(porEstado.get(a.estado) ?? []), a.id]);
    const novo = new Map(alvos.map((a) => [a.id, a.estado]));
    const desfazerLocal = definir("messages", (d) => ({
      messages: d.messages.map((m) => {
        const e = novo.get(m.id);
        return e ? { ...m, estado: e, approved: e === "aprovado" } : m;
      }),
    }));
    try {
      for (const [estado, grupo] of porEstado) {
        if (grupo.length === 1) await send("PATCH", `/messages/${grupo[0]}`, { estado });
        else await send("PATCH", "/messages/bulk", { ids: grupo, estado });
      }
      invalidar("messages", "dashboard", "activity");
      return true;
    } catch (e) {
      desfazerLocal();
      invalidar("messages", "dashboard");
      toast(errorMessage(e), { tipo: "erro" });
      return false;
    }
  }

  async function mudar(msgs: readonly AdminMessage[], estado: MessageState) {
    const alvo = msgs.filter((m) => m.estado !== estado);
    if (!alvo.length) return;
    const antes = alvo.map((m) => ({ id: m.id, estado: m.estado }));
    setSel((s) => s.filter((i) => !alvo.some((m) => m.id === i)));
    const ok = await gravar(alvo.map((m) => ({ id: m.id, estado })));
    if (!ok) return;
    const texto = textoAcao(estado, alvo.length);
    // O aviso fica dentro do diálogo do topo: "Desfazer" funciona também com o modal aberto.
    toast(texto, {
      acao: {
        rotulo: "Desfazer",
        onClick: () => {
          void gravar(antes).then((feito) => feito && toast("Pronto, voltou como estava."));
        },
      },
    });
  }

  /* ---------------------------------- modal de leitura --------------------------------- */

  const idModal = rota.item && /^\d+$/.test(rota.item) ? Number(rota.item) : null;
  const msgModal = idModal === null ? null : (todos.find((m) => m.id === idModal) ?? null);
  const iModal = msgModal ? ids.indexOf(msgModal.id) : -1;
  const fecharModal = () => fecharItem("recados");

  function agirNoModal(m: AdminMessage, estado: MessageState) {
    const prox = proximoAposAgir(ids, m.id, seg);
    if (prox === null) fecharModal();
    else if (prox !== m.id) abrirItem("recados", prox, { substituir: true });
    void mudar([m], estado);
  }

  const urlMural = config.data ? `${config.data.siteUrl.replace(/\/$/, "")}/recados` : null;

  /* --------------------------------------- tela --------------------------------------- */

  const indicadores: { estado: Segmento; rotulo: string; nota: string }[] = [
    { estado: "pendente", rotulo: "Aguardando", nota: "esperando a aprovação de vocês" },
    { estado: "aprovado", rotulo: "Aprovados", nota: "aparecendo no mural" },
    { estado: "oculto", rotulo: "Ocultos", nota: "fora do mural" },
  ];

  const pilulas = [
    ...(busca.trim()
      ? [{ key: "busca", label: `Busca: ${busca.trim()}`, onRemove: () => setBusca("") }]
      : []),
    ...pilulasDe(GRUPOS_FILTRO, filtrosEf).map((p) => ({
      key: `${p.grupo}:${p.valor}`,
      label: p.rotulo,
      onRemove: () => setFiltros((f) => remover(f, p.grupo, p.valor)),
    })),
  ];
  const limparTudo = () => {
    setBusca("");
    setFiltros(SEM_FILTROS);
  };

  const contFiltro = useMemo(() => {
    const por: Record<string, Record<string, number>> = {};
    for (const g of GRUPOS_FILTRO) {
      por[g.id] = {};
      for (const o of g.opcoes) {
        por[g.id]![o.valor] = aplicarFiltros(
          todos.filter((m) => seg === "todos" || m.estado === seg),
          { [g.id]: [o.valor] },
          PREDICADOS(agora),
        ).length;
      }
    }
    return por;
  }, [todos, seg, agora]);

  const vazioEmDia = lista.length === 0 && seg === "pendente" && pilulas.length === 0;

  return (
    <div className="pilha pilha--16">
      <TopBar
        titulo="Recados"
        subtitulo="Vocês decidem o que aparece no mural do site."
        acoes={
          urlMural && (
            <a
              className="btn btn--primario"
              href={urlMural}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver mural no site
              <Icon name="link" size={16} />
            </a>
          )
        }
      />

      {error && <ErroCarga message={error} onRetry={recarregar} />}
      {loading && !data ? (
        <Carregando />
      ) : data ? (
        <>
          <section className="rc-indicadores" aria-label="Indicadores">
            {indicadores.map((i) => (
              <button
                key={i.estado}
                type="button"
                className="cartao rc-indicador"
                aria-pressed={seg === i.estado}
                aria-label={`${i.rotulo}: ${contagem[i.estado]}. Ver essa lista.`}
                onClick={() => escolherSeg(i.estado)}
              >
                <span className="rotulo" style={{ display: "block" }}>
                  {i.rotulo}
                </span>
                <span className="rc-indicador__valor">{contagem[i.estado]}</span>
                <span className="rc-indicador__nota">{i.nota}</span>
              </button>
            ))}
          </section>

          <Toolbar
            segunda={
              <ActivePills
                pills={pilulas}
                onClearAll={limparTudo}
                shown={lista.length}
                total={todos.length}
              />
            }
          >
            <SearchInput
              value={busca}
              onChange={setBusca}
              label="Buscar por autor, texto ou presente"
              placeholder="Buscar por autor, texto ou presente"
            />
            <Segmented<Segmento>
              label="Situação do recado"
              value={seg}
              onChange={escolherSeg}
              options={[
                { value: "pendente", label: "Aguardando", count: contagem.pendente },
                { value: "aprovado", label: "Aprovados", count: contagem.aprovado },
                { value: "oculto", label: "Ocultos", count: contagem.oculto },
                { value: "todos", label: "Todos", count: contagem.todos },
              ]}
            />
            <FilterPopover
              groups={GRUPOS_FILTRO}
              value={filtrosEf}
              onApply={setFiltros}
              counts={contFiltro}
            />
            <SortMenu options={OPCOES_ORDEM} value={ordem} onChange={setOrdem} />
          </Toolbar>

          {lista.length > 0 && (
            <div className="rc-todos">
              <label>
                <input
                  type="checkbox"
                  className="chk"
                  checked={selVisivel.length === lista.length}
                  onChange={() => setSel(selVisivel.length === lista.length ? [] : ids)}
                />
                Selecionar todos ({lista.length})
              </label>
            </div>
          )}

          <ul className="rc-lista" aria-label="Recados">
            {lista.map((m) => {
              const marcado = selVisivel.includes(m.id);
              return (
                <li key={m.id} className={`rc-cartao${marcado ? " rc-cartao--sel" : ""}`}>
                  <label className="rc-marcar">
                    <span className="so-leitor">Selecionar o recado de {m.author}</span>
                    <input
                      type="checkbox"
                      className="chk"
                      checked={marcado}
                      onChange={() =>
                        setSel(
                          marcado ? selVisivel.filter((i) => i !== m.id) : [...selVisivel, m.id],
                        )
                      }
                    />
                  </label>
                  <span className="rc-aspas" aria-hidden="true">
                    &ldquo;
                  </span>
                  <div className="rc-corpo">
                    <button
                      type="button"
                      className="rc-texto"
                      aria-label={`Ler o recado de ${m.author}`}
                      onClick={() => abrirItem("recados", m.id)}
                    >
                      <span>{m.body}</span>
                    </button>
                    <div className="rc-meta">
                      <span style={{ fontWeight: 500 }}>{m.author}</span>
                      <span className="sutil-p" title={dataCompleta(m.createdAt)}>
                        {tempoRelativo(m.createdAt, agora)}
                      </span>
                      {m.giftTitle && (
                        <Chip tom="info" semBolinha>
                          com {m.giftTitle}
                        </Chip>
                      )}
                      <Chip tom={TOM_ESTADO[m.estado]}>{ROTULO_ESTADO[m.estado]}</Chip>
                    </div>
                    <div className="rc-acoes">
                      {m.estado !== "aprovado" && (
                        <button
                          type="button"
                          className="btn btn--primario btn--pequeno"
                          onClick={() => void mudar([m], "aprovado")}
                        >
                          Aprovar
                        </button>
                      )}
                      {m.estado === "pendente" && (
                        <button
                          type="button"
                          className="btn btn--pequeno"
                          onClick={() => void mudar([m], "oculto")}
                        >
                          Ocultar
                        </button>
                      )}
                      {m.estado === "aprovado" && (
                        <button
                          type="button"
                          className="btn btn--pequeno"
                          onClick={() => void mudar([m], "pendente")}
                        >
                          Tirar do mural
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {vazioEmDia ? (
            <div className="vazio">
              <span
                className="rc-aspas"
                aria-hidden="true"
                style={{ display: "block", height: 48 }}
              >
                &ldquo;
              </span>
              <div className="vazio__titulo">Tudo em dia!</div>
              <p className="vazio__texto">Nenhum recado esperando por vocês.</p>
            </div>
          ) : (
            lista.length === 0 && (
              <EmptyState
                title={
                  pilulas.length > 0
                    ? "Nenhum recado com esses filtros."
                    : seg === "aprovado"
                      ? "Nenhum recado no mural ainda."
                      : seg === "oculto"
                        ? "Nenhum recado oculto."
                        : "Nenhum recado por aqui ainda."
                }
                action={
                  pilulas.length > 0 ? { label: "Limpar filtros", onClick: limparTudo } : undefined
                }
              />
            )
          )}

          <div className={`rc-fim${selVisivel.length > 0 ? " rc-fim--lote" : ""}`} />

          <BulkBar
            count={selVisivel.length}
            texto={
              selVisivel.length === 1
                ? "1 recado selecionado"
                : `${selVisivel.length} recados selecionados`
            }
            actions={[
              {
                label: "Aprovar selecionados",
                onClick: () =>
                  void mudar(
                    todos.filter((m) => selVisivel.includes(m.id)),
                    "aprovado",
                  ),
              },
              {
                label: "Ocultar selecionados",
                onClick: () =>
                  void mudar(
                    todos.filter((m) => selVisivel.includes(m.id)),
                    "oculto",
                  ),
              },
            ]}
            onCancel={() => setSel([])}
          />
        </>
      ) : null}

      <ModalLeitura
        msg={msgModal}
        aberto={idModal !== null}
        agora={agora}
        posicao={iModal >= 0 ? `${iModal + 1} de ${ids.length}` : ""}
        anterior={iModal > 0 ? ids[iModal - 1]! : null}
        proximo={iModal >= 0 && iModal < ids.length - 1 ? ids[iModal + 1]! : null}
        onFechar={fecharModal}
        onIr={(id) => abrirItem("recados", id, { substituir: true })}
        onAgir={agirNoModal}
      />
    </div>
  );
}

function ModalLeitura({
  msg,
  aberto,
  agora,
  posicao,
  anterior,
  proximo,
  onFechar,
  onIr,
  onAgir,
}: {
  msg: AdminMessage | null;
  aberto: boolean;
  agora: Date;
  posicao: string;
  anterior: number | null;
  proximo: number | null;
  onFechar: () => void;
  onIr: (id: number) => void;
  onAgir: (m: AdminMessage, estado: MessageState) => void;
}) {
  // Sem recado (id inexistente ou dados chegando) não abre; o hash fica como está.
  if (!msg) return <Modal open={false} onClose={onFechar} title="Recado" />;
  return (
    <Modal
      open={aberto}
      onClose={onFechar}
      size="g"
      title={`Recado de ${msg.author}`}
      description={
        <>
          <Chip tom={TOM_ESTADO[msg.estado]}>{ROTULO_ESTADO[msg.estado]}</Chip>
          <span style={{ marginLeft: 8 }}>{dataCompleta(msg.createdAt)}</span>
        </>
      }
      footer={
        <>
          <div className="rc-nav">
            <button
              type="button"
              className="btn"
              disabled={anterior === null}
              onClick={() => anterior !== null && onIr(anterior)}
            >
              Anterior
            </button>
            <span className="rc-nav__pos">{posicao}</span>
            <button
              type="button"
              className="btn"
              disabled={proximo === null}
              onClick={() => proximo !== null && onIr(proximo)}
            >
              Próximo
            </button>
          </div>
          {msg.estado === "pendente" && (
            <button type="button" className="btn" onClick={() => onAgir(msg, "oculto")}>
              Ocultar
            </button>
          )}
          {msg.estado === "aprovado" && (
            <button type="button" className="btn" onClick={() => onAgir(msg, "pendente")}>
              Tirar do mural
            </button>
          )}
          {msg.estado !== "aprovado" && (
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => onAgir(msg, "aprovado")}
            >
              Aprovar
            </button>
          )}
        </>
      }
    >
      <div className="rc-leitura">
        <span className="rc-aspas" aria-hidden="true">
          &ldquo;
        </span>
        <p>{msg.body}</p>
      </div>
      <dl className="rc-dados">
        <dt className="rotulo">Autor</dt>
        <dd style={{ fontWeight: 500 }}>{msg.author}</dd>
        <dt className="rotulo">Enviado em</dt>
        <dd>
          {dataCompleta(msg.createdAt)}{" "}
          <span className="sutil-p">({tempoRelativo(msg.createdAt, agora)})</span>
        </dd>
        <dt className="rotulo">Origem</dt>
        <dd>
          {msg.orderPublicId ? "Enviado junto com um presente" : "Formulário do mural do site"}
        </dd>
        {msg.orderPublicId && (
          <>
            <dt className="rotulo">Pedido</dt>
            <dd>
              <a href={hrefDe("pedidos", msg.orderPublicId)} style={{ fontWeight: 500 }}>
                {codigoCurto(msg.orderPublicId)}
              </a>
              {msg.giftTitle && <> · {msg.giftTitle}</>}
            </dd>
          </>
        )}
      </dl>
    </Modal>
  );
}
