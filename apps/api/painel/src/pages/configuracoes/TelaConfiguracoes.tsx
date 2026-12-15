/*
 * Configurações: cartões de leitura (resumo + "Atualizado há X por Fulano") com "Editar", que abre
 * um modal por seção (#/configuracoes/:secao). Sub-navegação por grupos (vira abas rolantes no
 * celular), busca de configuração, cartão de Lembretes (abre o modal da tela Início), Conta
 * (trocar senha) e backup das configurações.
 */
import type { ReminderStatus } from "@casamento/shared";
import { useEffect, useMemo, useState } from "react";
import { useDados } from "../../data.ts";
import { useLembretes } from "../../modals/lembretes-dados.ts";
import { abrirItem, fecharItem, useRota } from "../../router.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import { useCasca } from "../../shell/contexto.ts";
import {
  Carregando,
  Chip,
  EmptyState,
  ErroCarga,
  Icon,
  SearchInput,
  useToast,
} from "../../ui/index.ts";
import { ModalSecao } from "./ModalSecao.tsx";
import {
  atualizadoDe,
  GRUPOS,
  montarBackup,
  nomeDoBackup,
  resumo,
  rotuloDoGrupo,
  SECOES,
  secaoBate,
  secaoPorId,
  type GrupoId,
  type Secao,
  type Valores,
} from "./secoes.ts";
import "./configuracoes.css";

export function TelaConfiguracoes() {
  const rota = useRota();
  const { abrirModal, abrirConta } = useCasca();
  const toast = useToast();
  const settings = useDados("settings");
  const gifts = useDados("gifts");
  // Mesmo cache do modal dos Lembretes: salvar lá atualiza o chip aqui.
  const lembretes = useLembretes().status;
  const [grupo, setGrupo] = useState<GrupoId | "tudo">("tudo");
  const [busca, setBusca] = useState("");

  const valores = (settings.data?.values ?? {}) as Valores;
  const meta = settings.data?.meta;

  const usoCategorias = useMemo(() => {
    const uso: Record<string, number> = {};
    for (const g of gifts.data?.gifts ?? []) uso[g.category] = (uso[g.category] ?? 0) + 1;
    return uso;
  }, [gifts.data]);

  // #/configuracoes/lembretes e /conta abrem o modal de quem é dono e voltam para a tela.
  const item = rota.tela === "configuracoes" ? rota.item : null;
  const aberta = secaoPorId(item);
  useEffect(() => {
    if (rota.tela !== "configuracoes" || item === null) return;
    if (!aberta) {
      fecharItem("configuracoes");
      return;
    }
    if (aberta.especial) {
      fecharItem("configuracoes");
      if (aberta.especial === "lembretes") abrirModal({ tipo: "lembretes" });
      else abrirConta();
    }
  }, [rota.tela, item, aberta, abrirModal, abrirConta]);

  const visiveis = useMemo(
    () => SECOES.filter((s) => secaoBate(s, valores, busca)),
    [valores, busca],
  );
  const cartoes = visiveis.filter((s) => grupo === "tudo" || s.grupo === grupo);
  const contagem = (g: GrupoId | "tudo") =>
    g === "tudo" ? visiveis.length : visiveis.filter((s) => s.grupo === g).length;

  function editar(s: Secao) {
    if (s.especial === "lembretes") return abrirModal({ tipo: "lembretes" });
    if (s.especial === "conta") return abrirConta();
    abrirItem("configuracoes", s.id);
  }

  function baixarBackup() {
    const json = JSON.stringify(montarBackup(valores, meta), null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeDoBackup();
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast("Backup das configurações baixado.");
  }

  const botaoSite = settings.data ? (
    <a
      className="btn btn--primario"
      href={settings.data.siteUrl}
      target="_blank"
      rel="noopener noreferrer"
    >
      Ver site
      <Icon name="link" />
    </a>
  ) : undefined;

  return (
    <>
      <TopBar
        titulo="Configurações"
        subtitulo="Os textos e as informações do site, em cartões. Clique em Editar para mudar uma seção."
        acoes={botaoSite}
      />

      {settings.loading && !settings.data ? (
        <Carregando />
      ) : settings.error && !settings.data ? (
        <ErroCarga message={settings.error} onRetry={settings.recarregar} />
      ) : (
        <div className="cf-corpo">
          <nav className="cf-sub" aria-label="Grupos de configurações">
            {([["tudo", "Tudo"], ...GRUPOS.map((g) => [g.id, g.rotulo] as const)] as const).map(
              ([id, rotulo]) => (
                <button
                  key={id}
                  type="button"
                  className="cf-sub__item"
                  aria-pressed={grupo === id}
                  onClick={() => setGrupo(id)}
                >
                  <span>{rotulo}</span>
                  <span className="cf-sub__conta">{contagem(id)}</span>
                </button>
              ),
            )}
          </nav>

          <div className="cf-main">
            <div className="cf-barra">
              <div className="cf-barra__busca">
                <SearchInput
                  label="Buscar configuração"
                  placeholder="Buscar configuração"
                  value={busca}
                  onChange={setBusca}
                />
              </div>
              <span className="sutil" aria-live="polite">
                Mostrando {cartoes.length} de {SECOES.length}
              </span>
            </div>

            {cartoes.length > 0 ? (
              <div className="cf-cartoes">
                {cartoes.map((s) => {
                  const atualizado = atualizadoDe(s, meta);
                  const conta = s.especial === "conta";
                  return (
                    <article
                      key={s.id}
                      className="cartao cf-cartao"
                      aria-labelledby={`cf-t-${s.id}`}
                    >
                      <div className="cf-cartao__topo">
                        <div className="cf-cartao__titulos">
                          <div className="rotulo">{rotuloDoGrupo(s.grupo)}</div>
                          <h2 className="titulo-secao" id={`cf-t-${s.id}`}>
                            {s.titulo}
                          </h2>
                        </div>
                        <button
                          type="button"
                          className="btn btn--pequeno"
                          aria-label={conta ? "Trocar senha" : `Editar ${s.titulo}`}
                          onClick={() => editar(s)}
                        >
                          {conta ? "Trocar senha" : "Editar"}
                        </button>
                      </div>
                      {s.especial === "lembretes" && lembretes && (
                        <div>
                          <Chip tom={lembretes.enabled ? "ok" : "neutro"}>
                            {lembretes.enabled ? "Ligado" : "Desligado"}
                          </Chip>
                        </div>
                      )}
                      <p className="cf-cartao__resumo">
                        {s.especial === "lembretes"
                          ? resumoLembretes(lembretes)
                          : resumo(s.id, valores)}
                      </p>
                      {atualizado && <div className="sutil-p">{atualizado}</div>}
                    </article>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="Nenhuma configuração com essa busca."
                action={{
                  label: "Limpar busca",
                  onClick: () => {
                    setBusca("");
                    setGrupo("tudo");
                  },
                }}
              />
            )}

            {grupo === "tudo" && !busca.trim() && (
              <section className="cf-avancado" aria-labelledby="cf-avancado">
                <h2 className="titulo-secao" id="cf-avancado">
                  Avançado
                </h2>
                <div className="cf-avancado__linha">
                  <div>
                    <div className="cf-avancado__titulo">Backup das configurações</div>
                    <div className="sutil-p">
                      Baixa um arquivo com os textos e ajustes de todas as seções, para guardar uma
                      cópia.
                    </div>
                  </div>
                  <button type="button" className="btn" onClick={baixarBackup}>
                    <Icon name="baixar" />
                    Exportar backup das configurações
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {aberta && !aberta.especial && settings.data && (
        <ModalSecao
          key={aberta.id}
          secao={aberta}
          valores={valores}
          usoCategorias={usoCategorias}
          onClose={() => fecharItem("configuracoes")}
        />
      )}
    </>
  );
}

function resumoLembretes(s: ReminderStatus | null): string {
  if (!s) return "Um e-mail gentil para quem ainda não respondeu.";
  if (!s.enabled) return "Nenhum envio automático. Dá para enviar à mão quando quiserem.";
  const dias = [...s.daysBefore].sort((a, b) => b - a);
  if (!dias.length) return "Ligado, mas sem datas de envio. Abra para escolher os dias.";
  const lista =
    dias.length < 2
      ? String(dias[0] ?? "")
      : `${dias.slice(0, -1).join(", ")} e ${dias[dias.length - 1]}`;
  return `${lista} ${dias.length === 1 && dias[0] === 1 ? "dia" : "dias"} antes do prazo · ${
    s.eligible
  } ${s.eligible === 1 ? "convite" : "convites"} com e-mail ainda sem resposta`;
}
