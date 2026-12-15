/*
 * Início: indicadores, prazo do RSVP, quem vem, restrições alimentares, listas, ações rápidas e
 * atividade recente. Dados: /dashboard, /invitations e /activity (useDados), /reminders (chip).
 */
import { useMemo } from "react";
import { useDados } from "../../data.ts";
import { daysUntil, formatBRL, plural } from "../../format.ts";
import { diasCorridos } from "../../lib/datas.ts";
import { ROTULO_IDADE } from "../../lib/convites.ts";
import { useLembretes } from "../../modals/lembretes-dados.ts";
import { hrefDe, type TipoLista } from "../../router.ts";
import { useCasca } from "../../shell/contexto.ts";
import { TopBar } from "../../shell/TopBar.tsx";
import { Carregando, Chip, ErroCarga, Icon, type IconName } from "../../ui/index.ts";
import { Atividade } from "./Atividade.tsx";
import { confirmadosPorLado, dataPorExtenso, saudacao, semResposta } from "./calculos.ts";
import "./inicio.css";

const FAIXAS = ["0-2", "3-7", "8-12"] as const;
const MAX_RESTRICOES = 8;

const mesDia = (iso: string) => {
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(new Date(iso));
  return { mes: f({ month: "short" }).replace(".", ""), dia: f({ day: "numeric" }) };
};
const prazoLongo = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));

function Acao({
  icone,
  tom,
  children,
  onClick,
  href,
}: {
  icone: IconName;
  tom: "info" | "ok" | "neutro";
  children: string;
  onClick?: () => void;
  href?: string;
}) {
  const miolo = (
    <>
      <span className={`in-acao__icone in-tom--${tom}`} aria-hidden="true">
        <Icon name={icone} />
      </span>
      {children}
    </>
  );
  return href ? (
    <a className="in-acao" href={href}>
      {miolo}
    </a>
  ) : (
    <button type="button" className="in-acao" onClick={onClick}>
      {miolo}
    </button>
  );
}

export function TelaInicio() {
  const { abrirModal } = useCasca();
  const painel = useDados("dashboard");
  const convites = useDados("invitations");
  const atividade = useDados("activity");
  const lembretes = useLembretes();

  const lista = convites.data?.invitations;
  const lados = useMemo(() => (lista ? confirmadosPorLado(lista) : null), [lista]);
  const pendentes = useMemo(() => (lista ? semResposta(lista) : null), [lista]);

  const agora = new Date();
  const topo = (
    <TopBar
      titulo="Início"
      subtitulo={`${dataPorExtenso(agora)}. ${saudacao(agora)}, Dani e Gustavo!`}
      acoes={
        <button
          type="button"
          className="btn btn--primario"
          onClick={() => abrirModal({ tipo: "convite-novo" })}
        >
          <Icon name="mais" />
          Novo convite
        </button>
      }
    />
  );

  const d = painel.data;
  if (!d) {
    return (
      <>
        {topo}
        {painel.error ? (
          <ErroCarga message={painel.error} onRetry={painel.recarregar} />
        ) : (
          <Carregando />
        )}
      </>
    );
  }

  const respondidos = d.invitations.total - d.invitations.pending;
  const pct = (n: number, t: number) => (t ? Math.min(100, (n / t) * 100) : 0);
  const dias = d.rsvpDeadline ? diasCorridos(d.rsvpDeadline) : null;
  const passou = dias !== null && (dias < 0 || daysUntil(d.rsvpDeadline) < 0);
  const prazo = d.rsvpDeadline ? mesDia(d.rsvpDeadline) : null;
  const { attending } = d;
  const semFaixa = attending.childrenByAge["sem-faixa"];
  const totalLados = d.guests.confirmed || 1;
  const abrirLista = (lista: TipoLista) => abrirModal({ tipo: "listas", lista });
  const status = lembretes.status;

  return (
    <>
      {topo}

      <section className="in-indicadores" aria-label="Indicadores">
        <div className="cartao">
          <div className="rotulo">Respostas</div>
          <div className="in-ind__valor">
            <span className="numero-destaque">{respondidos}</span>
            <span className="in-ind__de">
              de {plural(d.invitations.total, "convite", "convites")}
            </span>
          </div>
          <div
            className="in-barra"
            role="progressbar"
            aria-label="Convites respondidos"
            aria-valuemin={0}
            aria-valuemax={d.invitations.total}
            aria-valuenow={respondidos}
          >
            <span style={{ width: `${pct(respondidos, d.invitations.total)}%` }} />
          </div>
          <div className="in-ind__nota">
            {d.invitations.total === 0
              ? "Nenhum convite ainda"
              : d.invitations.pending === 0
                ? "Todos já responderam"
                : `${d.invitations.pending} ainda sem resposta`}
          </div>
        </div>
        <div className="cartao">
          <div className="rotulo">Pessoas confirmadas</div>
          <div className="in-ind__valor">
            <span className="numero-destaque">{d.guests.confirmed}</span>
            <span className="in-ind__de">de {d.guests.total}</span>
          </div>
          <div
            className="in-barra"
            role="progressbar"
            aria-label="Pessoas confirmadas"
            aria-valuemin={0}
            aria-valuemax={d.guests.total}
            aria-valuenow={d.guests.confirmed}
          >
            <span style={{ width: `${pct(d.guests.confirmed, d.guests.total)}%` }} />
          </div>
          <div className="in-ind__nota">
            {plural(attending.adults, "adulto", "adultos")} ·{" "}
            {plural(attending.children, "criança", "crianças")}
          </div>
        </div>
        <div className="cartao">
          <div className="rotulo">Arrecadado</div>
          <div className="in-ind__valor numero-destaque">{formatBRL(d.money.grossCents)}</div>
          <div className="in-ind__nota in-ind__nota--fim num">
            líquido {formatBRL(d.money.netCents)} ·{" "}
            {plural(d.money.paidOrders, "presente", "presentes")}
          </div>
        </div>
        <div className="cartao">
          <div className="rotulo">Recados aguardando</div>
          <div className="in-ind__valor numero-destaque">{d.pendingMessages}</div>
          <div className="in-ind__nota in-ind__nota--fim in-ind__rodape">
            <span>
              {d.pendingMessages === 0 ? "nada para aprovar" : "esperando a aprovação de vocês"}
            </span>
            <a href={hrefDe("recados")}>
              Moderar <Icon name="seta-direita" size={14} />
            </a>
          </div>
        </div>
      </section>

      <div className="in-colunas">
        <div className="in-principal">
          <section className="in-cartao in-prazo" aria-labelledby="in-t-prazo">
            <div className="in-prazo__ident">
              {prazo && (
                <div className="in-prazo__data" aria-hidden="true">
                  <span className="in-prazo__mes">{prazo.mes}</span>
                  <span className="in-prazo__dia">{prazo.dia}</span>
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div className="rotulo" id="in-t-prazo">
                  Prazo do RSVP
                </div>
                <div className="in-prazo__titulo">
                  {d.rsvpDeadline ? prazoLongo(d.rsvpDeadline) : "Sem prazo definido"}
                </div>
                <div className="in-prazo__texto">
                  {dias === null ? (
                    <>Defina o prazo em Configurações.</>
                  ) : passou ? (
                    <>O prazo já passou: o site não aceita mais respostas.</>
                  ) : (
                    <>
                      Faltam{" "}
                      <strong>{dias === 0 ? "menos de 1 dia" : plural(dias, "dia", "dias")}</strong>
                    </>
                  )}
                  {pendentes && pendentes.convites > 0
                    ? ` · ${plural(pendentes.pessoas, "pessoa", "pessoas")} em ${plural(pendentes.convites, "convite", "convites")} ainda não responderam.`
                    : pendentes
                      ? " · Ninguém sem resposta."
                      : ""}
                </div>
                {status && (
                  <div className="in-prazo__chip">
                    <Chip tom={status.enabled ? "ok" : "neutro"}>
                      {status.enabled
                        ? "Lembretes automáticos ligados"
                        : "Lembretes automáticos desligados"}
                    </Chip>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => abrirModal({ tipo: "lembretes" })}
            >
              <Icon name="enviar" />
              Enviar lembretes
            </button>
          </section>

          <section className="in-cartao" aria-labelledby="in-t-quem">
            <div className="in-cab">
              <h2 className="titulo-modal" id="in-t-quem">
                Quem vem
              </h2>
              <span className="sutil-p">
                {plural(d.guests.confirmed, "pessoa confirmada", "pessoas confirmadas")} até agora
              </span>
            </div>
            <div className="in-quem">
              <div>
                <div className="in-par">
                  <div>
                    <div className="rotulo">Adultos</div>
                    <div className="in-num34">{attending.adults}</div>
                  </div>
                  <div>
                    <div className="rotulo">Crianças</div>
                    <div className="in-num34">{attending.children}</div>
                  </div>
                </div>
                <div className="rotulo in-sub">Crianças por idade</div>
                {attending.children === 0 ? (
                  <p className="sutil-p">Nenhuma criança confirmada.</p>
                ) : (
                  <ul className="in-faixas">
                    {FAIXAS.map((f) => (
                      <li key={f}>
                        <b>{attending.childrenByAge[f]}</b>{" "}
                        <span className="sutil">de {ROTULO_IDADE[f]}</span>
                      </li>
                    ))}
                    {semFaixa > 0 && (
                      <li>
                        <b>{semFaixa}</b> <span className="sutil">sem faixa informada</span>
                      </li>
                    )}
                  </ul>
                )}
              </div>
              <div>
                <div className="rotulo">Por lado</div>
                {lados ? (
                  <ul className="in-lados">
                    {(
                      [
                        ["Lado da Dani", lados.dani, "var(--serenity)"],
                        ["Lado do Gustavo", lados.gustavo, "var(--enfase)"],
                        ["Sem lado", lados.sem, "var(--borda-forte)"],
                      ] as const
                    )
                      .filter(([, n], i) => n > 0 || i < 2)
                      .map(([rotulo, n, cor]) => (
                        <li key={rotulo}>
                          <div className="in-lados__linha">
                            <span>{rotulo}</span>
                            <b>{n}</b>
                          </div>
                          <div className="in-lados__trilho">
                            <span style={{ width: `${pct(n, totalLados)}%`, background: cor }} />
                          </div>
                        </li>
                      ))}
                  </ul>
                ) : convites.error ? (
                  <ErroCarga message={convites.error} onRetry={convites.recarregar} />
                ) : (
                  <Carregando />
                )}
              </div>
            </div>

            <div className="in-restricoes">
              <div className="rotulo">Restrições alimentares</div>
              {d.dietary.length === 0 ? (
                <p className="sutil-p">Nenhuma restrição informada até agora.</p>
              ) : (
                <ul>
                  {d.dietary.slice(0, MAX_RESTRICOES).map((r) => (
                    <li key={r.guestId}>
                      <a href={hrefDe("convites", r.invitationId)}>{r.name}</a>
                      <span className="sutil"> · {r.invitationLabel}</span>
                      <Chip tom="aviso" semBolinha>
                        {r.notes}
                      </Chip>
                    </li>
                  ))}
                </ul>
              )}
              {d.dietary.length > MAX_RESTRICOES && (
                <p className="sutil-p">
                  e mais {d.dietary.length - MAX_RESTRICOES}. A lista do buffet traz todas.
                </p>
              )}
            </div>

            <div className="in-listas-botoes">
              <button type="button" className="btn" onClick={() => abrirLista("buffet")}>
                Lista do buffet
              </button>
              <button type="button" className="btn" onClick={() => abrirLista("cerimonial")}>
                Lista do cerimonial
              </button>
              <button type="button" className="btn" onClick={() => abrirLista("portaria")}>
                Lista da portaria
              </button>
            </div>
          </section>
        </div>

        <div className="in-lateral">
          <section className="in-cartao" aria-labelledby="in-t-acoes">
            <h2 className="rotulo" id="in-t-acoes">
              Ações rápidas
            </h2>
            <div className="in-acoes">
              <Acao
                icone="convites"
                tom="info"
                onClick={() => abrirModal({ tipo: "convite-novo" })}
              >
                Novo convite
              </Acao>
              <Acao icone="presentes" tom="ok" href={hrefDe("presentes", "novo")}>
                Novo presente
              </Acao>
              <Acao icone="importar" tom="neutro" onClick={() => abrirModal({ tipo: "importar" })}>
                Importar planilha de convidados
              </Acao>
              <Acao icone="enviar" tom="info" onClick={() => abrirModal({ tipo: "lembretes" })}>
                Enviar lembretes de RSVP
              </Acao>
            </div>
          </section>

          {atividade.data ? (
            <Atividade itens={atividade.data.activity} />
          ) : (
            <section className="in-cartao">
              <h2 className="titulo-modal">Atividade recente</h2>
              {atividade.error ? (
                <ErroCarga message={atividade.error} onRetry={atividade.recarregar} />
              ) : (
                <Carregando />
              )}
            </section>
          )}
        </div>
      </div>
    </>
  );
}
