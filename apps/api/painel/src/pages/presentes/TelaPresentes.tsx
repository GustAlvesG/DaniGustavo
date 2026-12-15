/*
 * Tela Presentes: indicadores, busca, categorias, filtros, ordenação, grade/tabela, ordem manual,
 * seleção em lote, duplicar e o modal de criar/editar. Tudo filtrado e ordenado no cliente.
 * Rota: #/presentes (lista) e #/presentes/:id (abre a edição).
 */
import type { AdminGift } from "@casamento/shared";
import { useEffect, useMemo, useState } from "react";
import { errorMessage, send } from "../../api.ts";
import { definir, invalidar, useDados } from "../../data.ts";
import { formatBRL } from "../../format.ts";
import {
  FILTROS_VAZIOS,
  contarPorOpcao,
  pilulas,
  remover,
  type Filtros,
} from "../../lib/filtros.ts";
import type { Ordem } from "../../lib/ordenar.ts";
import { abrirItem, fecharItem, useRota } from "../../router.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import {
  ActivePills,
  BulkBar,
  Carregando,
  EmptyState,
  ErroCarga,
  FilterPopover,
  Icon,
  Modal,
  SearchInput,
  Segmented,
  Select,
  SortMenu,
  Toolbar,
  useToast,
} from "../../ui/index.ts";
import "./presentes.css";
import { PresenteModal } from "./PresenteModal.tsx";
import { PresentesGrade, PresentesTabela } from "./PresentesLista.tsx";
import {
  GRUPOS_FILTRO,
  OPCOES_ORDEM,
  PREDICADOS,
  aplicarOrdem,
  arrecadadoPorPresente,
  filtrarPresentes,
  idsNaOrdem,
  indicadoresPresentes,
  moverIds,
  ordenarPresentes,
  trocarIds,
  type ChaveOrdem,
} from "./presentes.ts";

type Vista = "grade" | "tabela";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function TelaPresentes() {
  const toast = useToast();
  const rota = useRota();
  const presentes = useDados("gifts");
  const pedidos = useDados("orders");

  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [ordem, setOrdem] = useState<Ordem<ChaveOrdem>>({ chave: "ordem", dir: "asc" });
  const [vista, setVista] = useState<Vista>("grade");
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [aExcluir, setAExcluir] = useState<number[] | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [mudandoCategoria, setMudandoCategoria] = useState(false);
  const [categoriaLote, setCategoriaLote] = useState("");
  const [arrastando, setArrastando] = useState<number | null>(null);

  const gifts = useMemo(() => presentes.data?.gifts ?? [], [presentes.data]);
  const categorias = useMemo(() => presentes.data?.categories ?? [], [presentes.data]);
  const rotuloCategoria = (slug: string) => categorias.find((c) => c.slug === slug)?.label ?? slug;

  const arrecadado = useMemo(
    () => (pedidos.data ? arrecadadoPorPresente(pedidos.data.orders) : null),
    [pedidos.data],
  );

  // Rota #/presentes/novo abre o modal vazio; #/presentes/:id abre a edição; id que não existe
  // volta para a lista.
  const novo = rota.tela === "presentes" && rota.item === "novo";
  const idRota = rota.item && /^\d+$/.test(rota.item) ? Number(rota.item) : null;
  const aberto = idRota !== null ? (gifts.find((g) => g.id === idRota) ?? null) : null;
  useEffect(() => {
    if (rota.tela !== "presentes" || rota.item === null || novo || !presentes.data) return;
    if (!aberto) {
      toast("Não encontramos esse presente.", { tipo: "erro" });
      fecharItem("presentes");
    }
  }, [rota.tela, rota.item, novo, presentes.data, aberto, toast]);

  // Tira da seleção o que não existe mais.
  useEffect(() => {
    setSelecionados((s) => {
      const existentes = new Set(gifts.map((g) => g.id));
      const filtrado = [...s].filter((id) => existentes.has(id));
      return filtrado.length === s.size ? s : new Set(filtrado);
    });
  }, [gifts]);

  const consulta = { busca, categoria, filtros };
  const visiveis = useMemo(
    () => ordenarPresentes(filtrarPresentes(gifts, consulta), ordem, arrecadado ?? new Map()),
    [gifts, busca, categoria, filtros, ordem, arrecadado],
  );
  const ind = useMemo(
    () => indicadoresPresentes(gifts, arrecadado ?? new Map()),
    [gifts, arrecadado],
  );
  const manual = ordem.chave === "ordem" && ordem.dir === "asc";
  const haFiltro = busca.trim() !== "" || categoria !== "todas" || Object.keys(filtros).length > 0;

  const contagemCategoria = useMemo(() => {
    const base = filtrarPresentes(gifts, { busca, categoria, filtros }, true);
    const por = new Map<string, number>();
    for (const g of base) por.set(g.category, (por.get(g.category) ?? 0) + 1);
    return { todas: base.length, por };
  }, [gifts, busca, filtros]);

  const contagemFiltros = useMemo(() => {
    const base = filtrarPresentes(gifts, { busca, categoria, filtros: FILTROS_VAZIOS });
    return Object.fromEntries(
      GRUPOS_FILTRO.map((g) => [g.id, contarPorOpcao(base, g, PREDICADOS)]),
    );
  }, [gifts, busca, categoria]);

  const listaPilulas = [
    ...(categoria !== "todas"
      ? [
          {
            key: "categoria",
            label: `Categoria: ${rotuloCategoria(categoria)}`,
            onRemove: () => setCategoria("todas"),
          },
        ]
      : []),
    ...pilulas(GRUPOS_FILTRO, filtros).map((p) => ({
      key: `${p.grupo}:${p.valor}`,
      label: p.rotulo,
      onRemove: () => setFiltros((f) => remover(f, p.grupo, p.valor)),
    })),
  ];

  function limparTudo() {
    setBusca("");
    setCategoria("todas");
    setFiltros(FILTROS_VAZIOS);
  }

  /* ------------------------------ ações ------------------------------ */

  async function mostrarOuOcultar(ids: number[], active: boolean) {
    const alvo = new Set(ids);
    const desfazer = definir("gifts", (d) => ({
      ...d,
      gifts: d.gifts.map((g) => (alvo.has(g.id) ? { ...g, active } : g)),
    }));
    try {
      await send("PATCH", "/gifts/bulk", { ids, active });
      invalidar("gifts", "dashboard");
      const n = ids.length;
      toast(
        n === 1
          ? active
            ? "O presente voltou a aparecer no site."
            : "Presente oculto. Ele continua guardado aqui."
          : active
            ? `${n} presentes agora aparecem no site.`
            : `${n} presentes ocultos do site.`,
      );
    } catch (e) {
      desfazer();
      toast(errorMessage(e), { tipo: "erro" });
    }
  }

  async function loteVisibilidade(active: boolean) {
    const ids = [...selecionados];
    setSelecionados(new Set());
    await mostrarOuOcultar(ids, active);
  }

  async function aplicarCategoria() {
    const ids = [...selecionados];
    if (!categoriaLote || !ids.length) return;
    const alvo = new Set(ids);
    const desfazer = definir("gifts", (d) => ({
      ...d,
      gifts: d.gifts.map((g) => (alvo.has(g.id) ? { ...g, category: categoriaLote } : g)),
    }));
    setMudandoCategoria(false);
    try {
      await send("PATCH", "/gifts/bulk", { ids, category: categoriaLote });
      invalidar("gifts");
      setSelecionados(new Set());
      toast(
        `${plural(ids.length, "presente movido", "presentes movidos")} para ${rotuloCategoria(categoriaLote)}.`,
      );
    } catch (e) {
      desfazer();
      toast(errorMessage(e), { tipo: "erro" });
    }
  }

  async function duplicar(g: AdminGift) {
    try {
      await send("POST", `/gifts/${g.id}/duplicate`);
      invalidar("gifts");
      toast("Cópia criada e oculta do site. Ajuste e publique quando quiser.");
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    }
  }

  async function reordenar(ids: number[]) {
    const desfazer = definir("gifts", (d) => ({ ...d, gifts: aplicarOrdem(d.gifts, ids) }));
    try {
      await send("PUT", "/gifts/order", { ids });
      invalidar("gifts");
      return true;
    } catch (e) {
      desfazer();
      toast(errorMessage(e), { tipo: "erro" });
      return false;
    }
  }

  /** Setas: troca com o vizinho da lista que está na tela (respeita filtros). */
  function trocar(g: AdminGift, delta: -1 | 1) {
    const i = visiveis.findIndex((x) => x.id === g.id);
    const vizinho = visiveis[i + delta];
    if (!vizinho) return;
    void reordenar(trocarIds(idsNaOrdem(gifts), g.id, vizinho.id));
  }

  async function soltar(destino: number) {
    const origem = arrastando;
    setArrastando(null);
    if (origem === null || origem === destino) return;
    if (await reordenar(moverIds(idsNaOrdem(gifts), origem, destino))) {
      toast("Ordem no site atualizada.");
    }
  }

  function pedirExclusao(ids: number[]) {
    setAExcluir(ids);
  }

  const alvosExcluir = (aExcluir ?? [])
    .map((id) => gifts.find((g) => g.id === id))
    .filter((g): g is AdminGift => g !== undefined);
  const removiveis = alvosExcluir.filter((g) => !g.hasOrders);
  const bloqueados = alvosExcluir.filter((g) => g.hasOrders);

  async function confirmarExclusao() {
    if (!removiveis.length) return;
    setExcluindo(true);
    let feitos = 0;
    let falha: string | null = null;
    for (const g of removiveis) {
      try {
        await send("DELETE", `/gifts/${g.id}`);
        feitos++;
      } catch (e) {
        falha = errorMessage(e);
      }
    }
    setExcluindo(false);
    setAExcluir(null);
    setSelecionados((s) => new Set([...s].filter((id) => !removiveis.some((g) => g.id === id))));
    if (aberto && removiveis.some((g) => g.id === aberto.id)) fecharItem("presentes");
    invalidar("gifts", "dashboard", "orders");
    if (feitos) toast(feitos === 1 ? "Presente excluído." : `${feitos} presentes excluídos.`);
    if (falha) toast(falha, { tipo: "erro" });
  }

  function fecharModal() {
    if (rota.item !== null) fecharItem("presentes");
  }

  /* ------------------------------ tela ------------------------------ */

  const acoesTopo = (
    <button
      type="button"
      className="btn btn--primario"
      onClick={() => abrirItem("presentes", "novo")}
    >
      <Icon name="mais" />
      Novo presente
    </button>
  );

  if (presentes.loading && !presentes.data) {
    return (
      <>
        <TopBar titulo="Presentes" acoes={acoesTopo} />
        <Carregando />
      </>
    );
  }
  if (!presentes.data) {
    return (
      <>
        <TopBar titulo="Presentes" />
        <ErroCarga message={presentes.error ?? "Sem dados."} onRetry={presentes.recarregar} />
      </>
    );
  }

  const listaProps = {
    itens: visiveis,
    rotuloCategoria,
    arrecadado,
    selecionados,
    onSelecionar: setSelecionados,
    manual: manual && visiveis.length > 1,
    ordem,
    onOrdenar: setOrdem,
    onAbrir: (g: AdminGift) => abrirItem("presentes", g.id),
    onAlternarVis: (g: AdminGift) => void mostrarOuOcultar([g.id], !g.active),
    onDuplicar: (g: AdminGift) => void duplicar(g),
    onExcluir: (g: AdminGift) => pedirExclusao([g.id]),
    onTrocar: trocar,
    arrastando,
    onArrastar: setArrastando,
    onSoltar: (d: number) => void soltar(d),
  };

  const abrirModal = novo || aberto !== null;
  const pedidosDoAberto =
    aberto && pedidos.data ? pedidos.data.orders.filter((o) => o.gift.id === aberto.id) : [];

  return (
    <>
      <TopBar
        titulo="Presentes"
        subtitulo="A ordem aqui é a ordem da lista no site."
        acoes={acoesTopo}
      />

      <section className="cartao pr-indicadores" aria-label="Resumo dos presentes">
        <Indicador valor={ind.total} rotulo={ind.total === 1 ? "presente" : "presentes"} />
        <Indicador valor={ind.noSite} rotulo="no site" />
        <Indicador valor={arrecadado ? formatBRL(ind.arrecadadoCents) : "—"} rotulo="arrecadado" />
        <Indicador
          valor={ind.cotasPagas}
          rotulo={`de ${ind.cotasTotal.toLocaleString("pt-BR")} cotas vendidas`}
        />
        <Indicador valor={ind.esgotados} rotulo={ind.esgotados === 1 ? "esgotado" : "esgotados"} />
      </section>

      {gifts.length === 0 ? (
        <EmptyState
          icon="presentes"
          title="Nenhum presente por aqui ainda."
          text="Cadastrem o primeiro presente da lista: ele aparece no site assim que estiver visível."
          action={
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => abrirItem("presentes", "novo")}
            >
              Novo presente
            </button>
          }
        />
      ) : (
        <>
          <Toolbar
            segunda={
              <ActivePills
                pills={listaPilulas}
                onClearAll={limparTudo}
                shown={visiveis.length}
                total={gifts.length}
              />
            }
          >
            <SearchInput
              label="Buscar presentes"
              placeholder="Buscar por nome ou descrição"
              value={busca}
              onChange={setBusca}
            />
            <FilterPopover
              groups={GRUPOS_FILTRO}
              value={filtros}
              onApply={setFiltros}
              counts={contagemFiltros}
            />
            <SortMenu options={OPCOES_ORDEM} value={ordem} onChange={setOrdem} />
            <Segmented
              label="Modo de exibição"
              options={[
                { value: "grade", label: "Grade" },
                { value: "tabela", label: "Tabela" },
              ]}
              value={vista}
              onChange={setVista}
            />
          </Toolbar>

          <div className="pr-cats" role="group" aria-label="Categorias">
            {[{ slug: "todas", label: "Todas" }, ...categorias].map((c) => (
              <button
                key={c.slug}
                type="button"
                className="pr-cat"
                aria-pressed={categoria === c.slug}
                onClick={() => setCategoria(c.slug)}
              >
                {c.label}
                <span className="pr-cat__n">
                  {c.slug === "todas"
                    ? contagemCategoria.todas
                    : (contagemCategoria.por.get(c.slug) ?? 0)}
                </span>
              </button>
            ))}
          </div>

          {listaProps.manual && (
            <p className="pr-dica">
              <Icon name="arrastar" size={16} />
              Arraste ou use as setas para mudar a ordem no site.
            </p>
          )}

          {visiveis.length === 0 ? (
            <EmptyState
              icon="presentes"
              title="Nenhum presente com esses filtros."
              text="Tente outra busca ou tire alguns filtros."
              action={haFiltro ? { label: "Limpar filtros", onClick: limparTudo } : undefined}
            />
          ) : vista === "grade" ? (
            <PresentesGrade {...listaProps} />
          ) : (
            <PresentesTabela {...listaProps} />
          )}
        </>
      )}

      <BulkBar
        count={selecionados.size}
        label="Ações em lote"
        texto={selecionados.size === 1 ? "1 selecionado" : `${selecionados.size} selecionados`}
        actions={[
          { label: "Mostrar no site", onClick: () => void loteVisibilidade(true) },
          { label: "Ocultar", onClick: () => void loteVisibilidade(false) },
          {
            label: "Mudar categoria",
            onClick: () => {
              setCategoriaLote(categorias[0]?.slug ?? "");
              setMudandoCategoria(true);
            },
          },
          { label: "Excluir", perigo: true, onClick: () => pedirExclusao([...selecionados]) },
        ]}
        onCancel={() => setSelecionados(new Set())}
      />

      {abrirModal && (
        <PresenteModal
          key={aberto?.id ?? "novo"}
          gift={aberto}
          categorias={categorias}
          pedidos={pedidosDoAberto}
          onClose={fecharModal}
          onSalvo={(msg) => {
            fecharModal();
            toast(msg);
          }}
          onExcluir={(g) => pedirExclusao([g.id])}
        />
      )}

      <Modal
        open={mudandoCategoria}
        onClose={() => setMudandoCategoria(false)}
        size="p"
        title="Mudar categoria"
        description={`Para onde vão ${plural(selecionados.size, "presente", "presentes")}?`}
        onSubmit={() => void aplicarCategoria()}
        footer={
          <>
            <button
              type="button"
              className="btn btn--fantasma"
              onClick={() => setMudandoCategoria(false)}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn--primario">
              Mudar categoria
            </button>
          </>
        }
      >
        <label className="campo">
          <span className="campo__rotulo">Categoria</span>
          <Select
            data-autofocus
            value={categoriaLote}
            onChange={(e) => setCategoriaLote(e.target.value)}
          >
            {categorias.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </Select>
        </label>
      </Modal>

      <Modal
        open={aExcluir !== null}
        onClose={() => (excluindo ? undefined : setAExcluir(null))}
        size="p"
        alert
        title={
          alvosExcluir.length === 1
            ? `Excluir “${alvosExcluir[0]!.title}”?`
            : `Excluir ${alvosExcluir.length} presentes?`
        }
        description={
          removiveis.length
            ? removiveis.length === 1
              ? "Ele sai da lista do site e daqui do painel. Não dá para desfazer."
              : "Eles saem da lista do site e daqui do painel. Não dá para desfazer."
            : "Nenhum dos escolhidos pode ser excluído."
        }
        footer={
          <>
            <button
              type="button"
              className="btn btn--fantasma"
              disabled={excluindo}
              onClick={() => setAExcluir(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn--perigo"
              disabled={removiveis.length === 0 || excluindo}
              onClick={() => void confirmarExclusao()}
            >
              {excluindo
                ? "Excluindo…"
                : removiveis.length > 1
                  ? `Excluir ${removiveis.length} presentes`
                  : "Excluir presente"}
            </button>
          </>
        }
      >
        {bloqueados.length > 0 ? (
          <p className="caixa caixa--aviso">
            Com pedidos, ficam como estão: {bloqueados.map((g) => g.title).join(", ")}. Se quiserem
            tirar do site, usem Ocultar.
          </p>
        ) : undefined}
      </Modal>
    </>
  );
}

function Indicador({ valor, rotulo }: { valor: number | string; rotulo: string }) {
  return (
    <div className="pr-ind">
      <span className="pr-ind__valor">{valor}</span>
      <span className="sutil-p">{rotulo}</span>
    </div>
  );
}
