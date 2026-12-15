/*
 * Tela de Convites (#/convites, #/convites/:id abre a gaveta). Lista por convite ou por pessoa,
 * busca/filtros/ordem no cliente, seleção com ações em lote, gaveta de detalhes e os modais
 * da tela (novo/editar, importar, QR). Listas e lembretes abrem os modais globais da casca.
 */
import type { AdminInvitation, ReminderSendResult } from "@casamento/shared";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { errorMessage, send } from "../../api.ts";
import { definir, invalidar, useDados } from "../../data.ts";
import {
  contagem,
  ROTULO_IDADE,
  ROTULO_RESPOSTA,
  ROTULO_SITUACAO,
  situacao,
  TOM_RESPOSTA,
  TOM_SITUACAO,
  totais,
  ultimaResposta,
} from "../../lib/convites.ts";
import { contarAtivos, pilulas, remover, type Filtros } from "../../lib/filtros.ts";
import { alternarOrdem, type Ordem } from "../../lib/ordenar.ts";
import { ConviteFormModal } from "../../modals/ConviteFormModal.tsx";
import { ImportarModal } from "../../modals/ImportarModal.tsx";
import { QrModal } from "../../modals/QrModal.tsx";
import { abrirItem, fecharItem, useRota } from "../../router.ts";
import { useCasca } from "../../shell/contexto.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import {
  ActivePills,
  BulkBar,
  Carregando,
  Chip,
  ConfirmModal,
  DataTable,
  EmptyState,
  ErroCarga,
  FilterPopover,
  Icon,
  Marca,
  MenuItem,
  Popover,
  RowTitle,
  SearchInput,
  Segmented,
  SortMenu,
  Toolbar,
  useToast,
  type Coluna,
  type IconName,
} from "../../ui/index.ts";
import { GavetaConvite, type AbaConvite } from "./GavetaConvite.tsx";
import {
  buscarConvite,
  contagemFiltros,
  convitesDaOrdem,
  diaMes,
  DIR_INICIAL_CONVITE,
  GRUPOS,
  noSegmentoConvite,
  noSegmentoPessoa,
  ORDENS_CONVITE,
  ordenarConvites,
  ordenarPessoas,
  passaFiltros,
  pessoasDe,
  primeiro,
  relativo,
  SEGMENTOS,
  whatsappLink,
  type ChaveConvite,
  type ChavePessoa,
  type Pessoa,
  type ResultadoBusca,
  type Segmento,
} from "./logica.ts";
import "./convites.css";

type Linha = AdminInvitation & { busca: ResultadoBusca };
type Visao = "convite" | "pessoa";

type Confirmacao =
  | { tipo: "excluir"; ids: number[] }
  | { tipo: "link"; id: number }
  | { tipo: "lembrete"; ids: number[]; semEmail: number };

type ModalLocal =
  | { tipo: "form"; id: number | null }
  | { tipo: "importar" }
  | { tipo: "qr"; ids: number[]; rotulo: string };

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const temEmail = (c: AdminInvitation) => Boolean(c.contactEmail || c.guests.some((g) => g.email));
const COLUNAS_ORDENAVEIS = new Set<string>(["nome", "pessoas", "pendentes", "envio", "resposta"]);

export function TelaConvites() {
  const toast = useToast();
  const { abrirModal } = useCasca();
  const rota = useRota();
  const { data, error, loading, recarregar } = useDados("invitations");

  const [busca, setBusca] = useState("");
  const [seg, setSeg] = useState<Segmento>("todos");
  const [filtros, setFiltros] = useState<Filtros>({});
  const [ordem, setOrdem] = useState<Ordem<ChaveConvite>>({ chave: "nome", dir: "asc" });
  const [ordemP, setOrdemP] = useState<Ordem<ChavePessoa>>({ chave: "nome", dir: "asc" });
  const [visao, setVisao] = useState<Visao>("convite");
  const [sel, setSel] = useState<Set<number>>(() => new Set());
  const [aba, setAba] = useState<AbaConvite>("convidados");
  const [confirmar, setConfirmar] = useState<Confirmacao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [modal, setModal] = useState<ModalLocal | null>(null);

  const todos = useMemo(() => data?.invitations ?? [], [data]);
  const idAberto = rota.item && /^\d+$/.test(rota.item) ? Number(rota.item) : null;
  const aberto = idAberto !== null ? (todos.find((c) => c.id === idAberto) ?? null) : null;
  const gavetaAberta = idAberto !== null;

  // Convite que sumiu (excluído, link antigo): fecha a gaveta.
  useEffect(() => {
    if (data && idAberto !== null && !aberto) fecharItem("convites");
  }, [data, idAberto, aberto]);

  // Mudar busca, filtros, segmento ou visão limpa a seleção.
  const limparSel = () => setSel(new Set());
  const mudarBusca = (v: string) => (setBusca(v), limparSel());
  const mudarFiltros = (f: Filtros) => (setFiltros(f), limparSel());
  const mudarSeg = (s: Segmento) => (setSeg(s), limparSel());
  const limparTudo = () => {
    setBusca("");
    setFiltros({});
    setSeg("todos");
    limparSel();
  };

  /* ---------------------------------------------------------- derivados */

  const filtrados = useMemo(() => todos.filter((c) => passaFiltros(c, filtros)), [todos, filtros]);
  const buscados = useMemo<Linha[]>(
    () =>
      filtrados.map((c) => ({ ...c, busca: buscarConvite(c, busca) })).filter((c) => c.busca.casa),
    [filtrados, busca],
  );
  const pessoasBase = useMemo(() => pessoasDe(filtrados, busca), [filtrados, busca]);
  const porConvite = visao === "convite";

  const linhas = useMemo(
    () => ordenarConvites(buscados, ordem).filter((c) => noSegmentoConvite(c, seg)) as Linha[],
    [buscados, ordem, seg],
  );
  const pessoas = useMemo(
    () => ordenarPessoas(pessoasBase, ordemP).filter((p) => noSegmentoPessoa(p, seg)),
    [pessoasBase, ordemP, seg],
  );

  const t = useMemo(() => totais(todos), [todos]);
  const contagens = useMemo(() => contagemFiltros(todos), [todos]);
  const segmentos = SEGMENTOS.map((s) => ({
    ...s,
    count: porConvite
      ? buscados.filter((c) => noSegmentoConvite(c, s.value)).length
      : pessoasBase.filter((p) => noSegmentoPessoa(p, s.value)).length,
  }));

  const ordemIds = porConvite ? linhas.map((c) => c.id) : convitesDaOrdem(pessoas);
  const pos = idAberto !== null ? ordemIds.indexOf(idAberto) : -1;
  const irPara = (i: number) => abrirItem("convites", ordemIds[i]!, { substituir: true });

  const pills = [
    ...(busca.trim()
      ? [{ key: "busca", label: `Busca: “${busca.trim()}”`, onRemove: () => mudarBusca("") }]
      : []),
    ...pilulas(GRUPOS, filtros).map((p) => ({
      key: `${p.grupo}:${p.valor}`,
      label: p.rotulo,
      onRemove: () => mudarFiltros(remover(filtros, p.grupo, p.valor)),
    })),
  ];

  /* ---------------------------------------------------------- ações */

  async function mudarEnvio(ids: number[], enviado: boolean, comDesfazer = false) {
    if (!ids.length) return;
    const agora = new Date().toISOString();
    const desfazer = definir("invitations", (d) => ({
      ...d,
      invitations: d.invitations.map((c) =>
        ids.includes(c.id) ? { ...c, sentAt: enviado ? agora : null } : c,
      ),
    }));
    try {
      if (ids.length === 1 && enviado) await send("POST", `/invitations/${ids[0]}/sent`);
      else
        await send("POST", "/invitations/bulk", {
          ids,
          acao: enviado ? "enviado" : "nao-enviado",
        });
    } catch (e) {
      desfazer();
      toast(errorMessage(e), { tipo: "erro" });
      return;
    } finally {
      invalidar("invitations", "dashboard", "activity");
    }
    const texto = enviado
      ? ids.length === 1
        ? "Marcado como enviado."
        : `${ids.length} convites marcados como enviados.`
      : ids.length === 1
        ? "Envio desmarcado."
        : `Envio de ${ids.length} convites desmarcado.`;
    toast(
      texto,
      comDesfazer
        ? { acao: { rotulo: "Desfazer", onClick: () => void mudarEnvio(ids, !enviado) } }
        : undefined,
    );
  }

  async function copiarLink(c: AdminInvitation) {
    try {
      await navigator.clipboard.writeText(c.link);
      toast(`Link de ${c.label} copiado.`);
    } catch {
      toast("Não deu para copiar o link. Abra o convite e copie por lá.", { tipo: "erro" });
    }
  }

  function exportar(ids: number[] | null) {
    const url = ids
      ? `/api/admin/invitations/export.csv?ids=${ids.join(",")}`
      : "/api/admin/invitations/export.csv?status=all";
    window.location.assign(url);
    toast(
      ids
        ? `Planilha com ${plural(ids.length, "convite", "convites")} baixada.`
        : `Planilha com os ${t.total} convidados baixada.`,
    );
  }

  function pedirLembrete(ids: number[]) {
    const alvo = todos.filter(
      (c) => ids.includes(c.id) && c.guests.some((g) => g.rsvpStatus === "pending"),
    );
    if (!alvo.length) return toast("Todos os selecionados já responderam.");
    const com = alvo.filter(temEmail);
    if (!com.length)
      return toast(
        `Nenhum lembrete enviado: ${alvo.length === 1 ? "o convite sem resposta não tem" : "os convites sem resposta não têm"} e-mail. Vale lembrar pelo WhatsApp.`,
      );
    setConfirmar({
      tipo: "lembrete",
      ids: com.map((c) => c.id),
      semEmail: alvo.length - com.length,
    });
  }

  async function confirmarAcao() {
    if (!confirmar) return;
    setOcupado(true);
    try {
      if (confirmar.tipo === "excluir") {
        const { ids } = confirmar;
        if (ids.length === 1) await send("DELETE", `/invitations/${ids[0]}`);
        else await send("POST", "/invitations/bulk", { ids, acao: "excluir" });
        setSel((s) => new Set([...s].filter((x) => !ids.includes(x))));
        if (idAberto !== null && ids.includes(idAberto)) fecharItem("convites");
        invalidar("invitations", "dashboard", "activity");
        setConfirmar(null);
        toast(ids.length === 1 ? "Convite excluído." : `${ids.length} convites excluídos.`);
      } else if (confirmar.tipo === "link") {
        const r = await send<{ invitation: AdminInvitation }>(
          "POST",
          `/invitations/${confirmar.id}/token`,
        );
        invalidar("invitations", "dashboard", "activity");
        setConfirmar(null);
        // Com a gaveta aberta o aviso não é clicável: o link novo já aparece nela.
        toast(
          "Novo link gerado. Reenviem para a família.",
          gavetaAberta
            ? undefined
            : {
                acao: {
                  rotulo: "Copiar link",
                  onClick: () => void navigator.clipboard.writeText(r.invitation.link),
                },
              },
        );
      } else {
        const r = await send<ReminderSendResult>("POST", "/reminders/send", {
          invitationIds: confirmar.ids,
        });
        setConfirmar(null);
        invalidar("dashboard");
        toast(
          (r.sent
            ? `Lembrete enviado para ${plural(r.sent, "convite", "convites")}.`
            : "Nenhum lembrete enviado: quem recebeu um nas últimas 24 horas fica de fora.") +
            (r.failed ? ` ${plural(r.failed, "envio falhou", "envios falharam")}.` : ""),
          r.failed ? { tipo: "erro" } : undefined,
        );
      }
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    } finally {
      setOcupado(false);
    }
  }

  const abrirQr = (ids: number[], rotulo = "Selecionados") => setModal({ tipo: "qr", ids, rotulo });

  /* ---------------------------------------------------------- colunas */

  const colunasConvite: Coluna<Linha, string>[] = [
    {
      id: "nome",
      titulo: "Convite",
      ordenavel: true,
      largura: "27%",
      celula: (c) => (
        <div>
          <RowTitle>{c.label}</RowTitle>
          <div className="cv-nomes">
            {c.guests.map((g, i) => (
              <span key={g.id}>
                <span className={c.busca.hits.has(g.id) ? "cv-hl" : undefined}>
                  {primeiro(g.name)}
                </span>
                {g.isChild && <Marca>criança</Marca>}
                {g.isPlusOne && <Marca neutra>acompanhante</Marca>}
                {i < c.guests.length - 1 && ", "}
              </span>
            ))}
          </div>
          {c.busca.motivo && <div className="cv-motivo">{c.busca.motivo}</div>}
        </div>
      ),
    },
    {
      id: "lado",
      titulo: "Lado",
      largura: "9%",
      celula: (c) => (
        <span className={`cv-lado cv-lado--${c.side ?? "sem"}`}>
          {c.side === "dani" ? "Dani" : c.side === "gustavo" ? "Gustavo" : "Sem lado"}
        </span>
      ),
    },
    {
      id: "pessoas",
      titulo: "Pessoas",
      ordenavel: true,
      largura: "13%",
      celula: (c) => <Pessoas convite={c} />,
    },
    {
      id: "pendentes",
      titulo: "Situação",
      ordenavel: true,
      largura: "11%",
      celula: (c) => {
        const s = situacao(c.guests);
        return <Chip tom={TOM_SITUACAO[s]}>{ROTULO_SITUACAO[s]}</Chip>;
      },
    },
    {
      id: "envio",
      titulo: "Envio",
      ordenavel: true,
      largura: "12%",
      celula: (c) =>
        c.sentAt ? (
          <span className="num">Enviado {diaMes(c.sentAt)}</span>
        ) : (
          <button
            type="button"
            className="btn btn--link cv-link-acao"
            onClick={() => void mudarEnvio([c.id], true, true)}
          >
            Marcar enviado
          </button>
        ),
    },
    {
      id: "resposta",
      titulo: "Última resposta",
      ordenavel: true,
      largura: "12%",
      celula: (c) => {
        const u = ultimaResposta(c.guests);
        return u ? <span>{relativo(u)}</span> : <span className="sutil">Sem resposta</span>;
      },
    },
    {
      id: "acoes",
      titulo: "Ações",
      largura: "12%",
      celula: (c) => (
        <div className="cv-acoes">
          <button
            type="button"
            className="btn btn--fantasma btn--icone cv-ic"
            aria-label={`Copiar link de ${c.label}`}
            title="Copiar link"
            onClick={() => void copiarLink(c)}
          >
            <Icon name="link" />
          </button>
          {c.contactPhone ? (
            <a
              className="btn btn--fantasma btn--icone cv-ic cv-ic--whats"
              href={whatsappLink(c)}
              target="_blank"
              rel="noreferrer"
              aria-label={`Abrir WhatsApp de ${c.label}`}
              title="Abrir WhatsApp"
              onClick={() => {
                if (!c.sentAt) void mudarEnvio([c.id], true, true);
              }}
            >
              <Icon name="whatsapp" />
            </a>
          ) : (
            <button
              type="button"
              className="btn btn--fantasma btn--icone cv-ic cv-ic--whats"
              aria-label={`${c.label} não tem WhatsApp`}
              title="Sem WhatsApp: edite o convite para incluir"
              disabled
            >
              <Icon name="whatsapp" />
            </button>
          )}
          <MenuLinha
            label={`Mais ações para ${c.label}`}
            itens={[
              {
                rotulo: "Abrir detalhes",
                icon: "seta-direita",
                onClick: () => (setAba("convidados"), abrirItem("convites", c.id)),
              },
              c.sentAt
                ? {
                    rotulo: "Desmarcar envio",
                    icon: "check",
                    onClick: () => void mudarEnvio([c.id], false, true),
                  }
                : {
                    rotulo: "Marcar como enviado",
                    icon: "check",
                    onClick: () => void mudarEnvio([c.id], true, true),
                  },
              {
                rotulo: "Ver QR code",
                icon: "qr",
                onClick: () => (setAba("link"), abrirItem("convites", c.id)),
              },
              {
                rotulo: "Gerar novo link",
                icon: "atualizar",
                onClick: () => setConfirmar({ tipo: "link", id: c.id }),
              },
              {
                rotulo: "Excluir convite",
                icon: "excluir",
                perigo: true,
                onClick: () => setConfirmar({ tipo: "excluir", ids: [c.id] }),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  const colunasPessoa: Coluna<Pessoa, ChavePessoa>[] = [
    {
      id: "nome",
      titulo: "Nome",
      ordenavel: true,
      largura: "22%",
      celula: (p) => (
        <div>
          <RowTitle>
            <span className={p.hit ? "cv-hl" : undefined}>{p.convidado.name}</span>
          </RowTitle>
          {p.convidado.isPlusOne && <Marca neutra>acompanhante</Marca>}
        </div>
      ),
    },
    {
      id: "convite",
      titulo: "Convite",
      ordenavel: true,
      largura: "24%",
      celula: (p) => <span className="sutil">{p.convite.label}</span>,
    },
    {
      id: "resposta",
      titulo: "Resposta",
      ordenavel: true,
      largura: "14%",
      celula: (p) => (
        <Chip tom={TOM_RESPOSTA[p.convidado.rsvpStatus]}>
          {ROTULO_RESPOSTA[p.convidado.rsvpStatus]}
        </Chip>
      ),
    },
    {
      id: "idade",
      titulo: "Idade",
      ordenavel: true,
      largura: "13%",
      celula: (p) =>
        p.convidado.isChild
          ? p.convidado.ageRange
            ? ROTULO_IDADE[p.convidado.ageRange]
            : "Criança"
          : "Adulto",
    },
    {
      id: "restricao",
      titulo: "Restrição",
      ordenavel: true,
      largura: "14%",
      celula: (p) => p.convidado.dietaryNotes || <span className="sutil">—</span>,
    },
    {
      id: "respondido",
      titulo: "Respondido em",
      ordenavel: true,
      largura: "13%",
      celula: (p) =>
        p.convidado.respondedAt ? (
          <span className="num">{diaMes(p.convidado.respondedAt)}</span>
        ) : (
          <span className="sutil">—</span>
        ),
    },
  ];

  /* ---------------------------------------------------------- render */

  const vazioFiltro = (
    <EmptyState
      icon="convites"
      title={porConvite ? "Nenhum convite com esses filtros." : "Ninguém com esses filtros."}
      text="Tente outra palavra ou tire alguns filtros."
      action={{ label: "Limpar filtros", onClick: limparTudo }}
    />
  );

  const nSel = sel.size;
  const temFiltro = contarAtivos(filtros) > 0 || busca.trim() !== "" || seg !== "todos";
  const idsSel = [...sel];
  const confirmacao = textoConfirmacao(confirmar, todos);

  const maisAcoes: { rotulo: string; icon: IconName; onClick: () => void }[] = [
    {
      rotulo: "Importar planilha",
      icon: "importar",
      onClick: () => setModal({ tipo: "importar" }),
    },
    {
      rotulo: "QR codes para impressão",
      icon: "qr",
      onClick: () => abrirQr(nSel ? idsSel : []),
    },
    {
      rotulo: "Listas (buffet, cerimonial, portaria)",
      icon: "lista",
      onClick: () => abrirModal({ tipo: "listas", lista: "buffet" }),
    },
    { rotulo: "Exportar convidados (planilha)", icon: "baixar", onClick: () => exportar(null) },
    { rotulo: "Lembretes de RSVP", icon: "sino", onClick: () => abrirModal({ tipo: "lembretes" }) },
  ];

  let conteudo: ReactNode;
  if (error && !data) conteudo = <ErroCarga message={error} onRetry={recarregar} />;
  else if (!data) conteudo = <Carregando label="Carregando os convites…" />;
  else if (!todos.length)
    conteudo = (
      <EmptyState
        icon="convites"
        title="Nenhum convite ainda."
        text="Crie o primeiro convite ou traga a lista toda de uma planilha."
        action={
          <div className="linha-flex cv-centro">
            <button type="button" className="btn" onClick={() => setModal({ tipo: "importar" })}>
              <Icon name="importar" />
              Importar planilha
            </button>
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => setModal({ tipo: "form", id: null })}
            >
              <Icon name="mais" />
              Novo convite
            </button>
          </div>
        }
      />
    );
  else
    conteudo = (
      <>
        <Toolbar
          segunda={
            <ActivePills
              pills={pills}
              onClearAll={limparTudo}
              shown={porConvite ? linhas.length : pessoas.length}
              total={porConvite ? todos.length : t.total}
              unit={porConvite ? undefined : "pessoas"}
            >
              <Segmented
                label="Visualização"
                value={visao}
                onChange={(v) => (setVisao(v), limparSel())}
                options={[
                  { value: "convite", label: "Por convite" },
                  { value: "pessoa", label: "Por pessoa" },
                ]}
              />
            </ActivePills>
          }
        >
          <SearchInput
            value={busca}
            onChange={mudarBusca}
            label="Buscar convites e convidados"
            placeholder="Convite, convidado, telefone ou e-mail"
          />
          <Segmented label="Situação" value={seg} onChange={mudarSeg} options={segmentos} />
          <div className="cv-contents">
            <FilterPopover
              groups={GRUPOS}
              value={filtros}
              onApply={mudarFiltros}
              counts={contagens}
            />
          </div>
          {porConvite && (
            <SortMenu
              options={ORDENS_CONVITE.map((o) => ({ value: o.value, label: o.label, dir: o.dir }))}
              value={ordem}
              onChange={setOrdem}
            />
          )}
        </Toolbar>

        {porConvite ? (
          <DataTable
            itens={linhas}
            colunas={colunasConvite}
            chave={(c) => c.id}
            label="Convites"
            minWidth={1000}
            ordem={ordem}
            onOrdenar={(col) => {
              if (!COLUNAS_ORDENAVEIS.has(col)) return;
              const k = col as ChaveConvite;
              setOrdem((o) => alternarOrdem(o, k, DIR_INICIAL_CONVITE[k]));
            }}
            selecao={{
              selecionados: sel,
              onChange: setSel,
              rotulo: (id) => todos.find((c) => c.id === id)?.label ?? "convite",
            }}
            onAbrir={(c) => (setAba("convidados"), abrirItem("convites", c.id))}
            ativa={idAberto}
            vazio={vazioFiltro}
          />
        ) : (
          <DataTable
            itens={pessoas}
            colunas={colunasPessoa}
            chave={(p) => p.convidado.id}
            label="Convidados"
            minWidth={860}
            ordem={ordemP}
            onOrdenar={(k) => setOrdemP((o) => alternarOrdem(o, k, "asc"))}
            onAbrir={(p) => (setAba("convidados"), abrirItem("convites", p.convite.id))}
            vazio={vazioFiltro}
          />
        )}
      </>
    );

  return (
    <div className="cv-tela">
      <TopBar
        titulo="Convites"
        subtitulo="Quem vem, quem falta responder e o link de cada família."
        acoes={
          <>
            <div className="cv-contents">
              <Popover
                role="menu"
                label="Mais ações"
                width="300px"
                button={
                  <>
                    Mais
                    <Icon name="chevron-baixo" size={16} />
                  </>
                }
              >
                {(fechar) =>
                  maisAcoes.map((a) => (
                    <MenuItem
                      key={a.rotulo}
                      icon={a.icon}
                      onClick={() => {
                        fechar();
                        a.onClick();
                      }}
                    >
                      {a.rotulo}
                    </MenuItem>
                  ))
                }
              </Popover>
            </div>
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => setModal({ tipo: "form", id: null })}
            >
              <Icon name="mais" />
              Novo convite
            </button>
          </>
        }
      />

      {data && todos.length > 0 && (
        <section className="cv-indicadores" aria-label="Resumo dos convites">
          {(
            [
              ["Convites", t.convites, ""],
              ["Pessoas", t.total, ""],
              ["Confirmadas", t.confirmados, ""],
              ["Não vão", t.recusados, ""],
              ["Pendentes", t.pendentes, ""],
              ["Enviados", t.enviados, `de ${t.convites}`],
            ] as const
          ).map(([rotulo, valor, extra]) => (
            <div key={rotulo} className="cv-indicador">
              <div className="rotulo">{rotulo}</div>
              <div>
                <span className="cv-indicador__n">{valor}</span>
                {extra && <span className="sutil-p"> {extra}</span>}
              </div>
            </div>
          ))}
        </section>
      )}

      {error && data && <ErroCarga message={error} onRetry={recarregar} />}
      <div aria-busy={loading}>{conteudo}</div>

      {porConvite && (
        <BulkBar
          count={nSel}
          label="Ações com os convites selecionados"
          onCancel={limparSel}
          actions={[
            {
              label: "Marcar como enviados",
              onClick: () => {
                const ids = todos.filter((c) => sel.has(c.id) && !c.sentAt).map((c) => c.id);
                if (!ids.length) return toast("Todos já estavam marcados como enviados.");
                limparSel();
                void mudarEnvio(ids, true, true);
              },
            },
            { label: "Gerar QR codes", onClick: () => abrirQr(idsSel) },
            { label: "Exportar", onClick: () => exportar(idsSel) },
            { label: "Enviar lembrete", onClick: () => pedirLembrete(idsSel) },
            {
              label: "Excluir",
              perigo: true,
              onClick: () => setConfirmar({ tipo: "excluir", ids: idsSel }),
            },
          ]}
        />
      )}

      <GavetaConvite
        open={gavetaAberta}
        convite={aberto}
        onClose={() => fecharItem("convites")}
        aba={aba}
        onAba={setAba}
        onPrev={pos > 0 ? () => irPara(pos - 1) : null}
        onNext={pos >= 0 && pos < ordemIds.length - 1 ? () => irPara(pos + 1) : null}
        posicao={pos >= 0 ? `${pos + 1} de ${ordemIds.length}` : ""}
        onEditar={(id) => setModal({ tipo: "form", id })}
        onQr={(id) => abrirQr([id], "Este convite")}
        onNovoLink={(id) => setConfirmar({ tipo: "link", id })}
        onExcluir={(id) => setConfirmar({ tipo: "excluir", ids: [id] })}
        onEnvio={(ids, enviado) => mudarEnvio(ids, enviado)}
      />

      <ConfirmModal
        open={confirmar !== null}
        title={confirmacao.titulo}
        confirmLabel={confirmacao.botao}
        danger={confirmar?.tipo === "excluir"}
        busy={ocupado}
        onConfirm={() => void confirmarAcao()}
        onCancel={() => setConfirmar(null)}
      >
        {confirmacao.texto}
      </ConfirmModal>

      <ConviteFormModal
        open={modal?.tipo === "form"}
        id={modal?.tipo === "form" ? modal.id : null}
        onClose={() => setModal(null)}
      />
      <ImportarModal
        open={modal?.tipo === "importar"}
        onClose={() => setModal(null)}
        onAbrirQr={(ids) => abrirQr(ids, "Importados agora")}
      />
      <QrModal
        open={modal?.tipo === "qr"}
        ids={modal?.tipo === "qr" ? modal.ids : SEM_IDS}
        rotuloIds={modal?.tipo === "qr" ? modal.rotulo : undefined}
        filtrados={porConvite && temFiltro ? linhas.map((c) => c.id) : undefined}
        onClose={() => setModal(null)}
      />
    </div>
  );
}

const SEM_IDS: number[] = [];

function textoConfirmacao(
  c: Confirmacao | null,
  todos: readonly AdminInvitation[],
): { titulo: string; texto: string; botao: string } {
  if (!c) return { titulo: "", texto: "", botao: "Confirmar" };
  if (c.tipo === "lembrete") {
    const n = c.ids.length;
    return {
      titulo: "Enviar lembrete agora?",
      texto:
        `Vamos mandar um e-mail gentil para ${n === 1 ? "o convite selecionado que ainda não respondeu" : `os ${n} convites selecionados que ainda não responderam`}.` +
        (c.semEmail
          ? ` ${plural(c.semEmail, "convite sem e-mail fica", "convites sem e-mail ficam")} de fora.`
          : "") +
        " Quem recebeu um lembrete nas últimas 24 horas também fica de fora.",
      botao: `Enviar para ${plural(n, "convite", "convites")}`,
    };
  }
  if (c.tipo === "link") {
    const nome = todos.find((x) => x.id === c.id)?.label ?? "este convite";
    return {
      titulo: "Gerar um novo link?",
      texto: `O link atual de “${nome}” para de funcionar na hora, inclusive no QR code já impresso. As respostas dadas continuam salvas; só lembrem de reenviar o link novo para a família.`,
      botao: "Gerar novo link",
    };
  }
  const alvo = todos.filter((x) => c.ids.includes(x.id));
  const pessoas = alvo.reduce((n, x) => n + x.guests.length, 0);
  const um = alvo.length === 1;
  return {
    titulo: um ? `Excluir “${alvo[0]!.label}”?` : `Excluir ${alvo.length} convites?`,
    texto: `${um ? "O convite e as respostas de" : "Os convites e as respostas de"} ${plural(pessoas, "pessoa", "pessoas")} saem do painel, e ${um ? "o link deixa" : "os links deixam"} de funcionar. Não dá para desfazer.`,
    botao: um ? "Excluir convite" : `Excluir ${alvo.length} convites`,
  };
}

/** "2 de 3 vão" + barrinha verde/âmbar/cinza + "1 sem resposta · 1 não vai". */
function Pessoas({ convite }: { convite: AdminInvitation }) {
  const c = contagem(convite.guests);
  const pct = (n: number) => `${((n / (c.total || 1)) * 100).toFixed(1)}%`;
  const sub = [
    c.pendentes ? `${c.pendentes} sem resposta` : "",
    c.recusados ? `${c.recusados} ${c.recusados === 1 ? "não vai" : "não vão"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <div>
      <div className="num">
        {c.confirmados} de {c.total} {c.confirmados === 1 ? "vai" : "vão"}
      </div>
      <div className="cv-barra" aria-hidden="true">
        <span className="cv-barra__vai" style={{ width: pct(c.confirmados) }} />
        <span className="cv-barra__pend" style={{ width: pct(c.pendentes) }} />
        <span className="cv-barra__nao" style={{ width: pct(c.recusados) }} />
      </div>
      {sub && <div className="sutil-p cv-pessoas-sub">{sub}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Menu "⋯" da linha                                                         */
/* ------------------------------------------------------------------------ */

interface ItemMenu {
  rotulo: string;
  icon: IconName;
  onClick: () => void;
  perigo?: boolean;
}

/** Menu "⋯" da linha (o Popover fica em position: fixed e não é cortado pela tabela). */
function MenuLinha({ label, itens }: { label: string; itens: readonly ItemMenu[] }) {
  return (
    <Popover
      role="menu"
      label={label}
      ariaLabel={label}
      width="220px"
      buttonClassName="btn btn--fantasma btn--icone cv-ic"
      button={<Icon name="mais-acoes" />}
    >
      {(fechar) =>
        itens.map((it) => (
          <MenuItem
            key={it.rotulo}
            icon={it.icon}
            perigo={it.perigo}
            onClick={() => {
              fechar();
              it.onClick();
            }}
          >
            {it.rotulo}
          </MenuItem>
        ))
      }
    </Popover>
  );
}
