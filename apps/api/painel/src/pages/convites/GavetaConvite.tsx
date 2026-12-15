/*
 * Gaveta do convite (#/convites/:id): abas Convidados (resposta e restrição editáveis ali mesmo),
 * Link e envio (copiar, WhatsApp, marcar/desmarcar enviado, QR, novo link) e Histórico (site ou
 * painel, com o autor). Rodapé: excluir + Anterior/Próximo da lista filtrada.
 */
import {
  qrSvg,
  type AdminGuest,
  type AdminInvitation,
  type AdminInvitationDetail,
  type AdminRsvpLog,
  type RsvpStatus,
} from "@casamento/shared";
import { useEffect, useMemo, useState } from "react";
import { api, errorMessage, send } from "../../api.ts";
import { definir, invalidar } from "../../data.ts";
import {
  contagem,
  ROTULO_IDADE,
  ROTULO_SITUACAO,
  situacao,
  TOM_SITUACAO,
} from "../../lib/convites.ts";
import { Carregando, Chip, Drawer, ErroCarga, Icon, useToast } from "../../ui/index.ts";
import {
  aplicarMudancas,
  dataHora,
  historico,
  paraEntrada,
  primeiro,
  relativo,
  whatsappLink,
} from "./logica.ts";

export type AbaConvite = "convidados" | "link" | "historico";

const ABAS = [
  { id: "convidados", label: "Convidados" },
  { id: "link", label: "Link e envio" },
  { id: "historico", label: "Histórico" },
] as const;

const OPCOES_RESPOSTA: readonly [RsvpStatus, string][] = [
  ["confirmed", "Vai"],
  ["declined", "Não vai"],
  ["pending", "Pendente"],
];

type Mudancas = Record<number, Partial<Pick<AdminGuest, "rsvpStatus" | "dietaryNotes">>>;

/** PUT do convite inteiro com as mudanças de alguns convidados, otimista no cache. */
async function salvarConvidados(convite: AdminInvitation, mudancas: Mudancas) {
  const agora = new Date().toISOString();
  const desfazer = definir("invitations", (d) => ({
    ...d,
    invitations: d.invitations.map((c) =>
      c.id === convite.id ? aplicarMudancas(c, mudancas, agora) : c,
    ),
  }));
  try {
    await send("PUT", `/invitations/${convite.id}`, paraEntrada(convite, mudancas));
  } catch (e) {
    desfazer();
    throw e;
  } finally {
    invalidar("invitations", "dashboard", "activity");
  }
}

export function GavetaConvite({
  convite,
  open,
  onClose,
  aba,
  onAba,
  onPrev,
  onNext,
  posicao,
  onEditar,
  onQr,
  onNovoLink,
  onExcluir,
  onEnvio,
}: {
  convite: AdminInvitation | null;
  open: boolean;
  onClose: () => void;
  aba: AbaConvite;
  onAba: (a: AbaConvite) => void;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  posicao: string;
  onEditar: (id: number) => void;
  onQr: (id: number) => void;
  onNovoLink: (id: number) => void;
  onExcluir: (id: number) => void;
  /** Marca/desmarca como enviado (com atualização otimista na tela). */
  onEnvio: (ids: number[], enviado: boolean) => Promise<void>;
}) {
  const sit = convite ? situacao(convite.guests) : "pendente";
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={convite?.label ?? "Convite"}
      subtitle={
        convite && (
          <>
            <Chip tom={TOM_SITUACAO[sit]}>{ROTULO_SITUACAO[sit]}</Chip>
            <span className="sutil-p">
              {convite.side === "dani"
                ? "Lado da Dani"
                : convite.side === "gustavo"
                  ? "Lado do Gustavo"
                  : "Sem lado"}
            </span>
          </>
        )
      }
      tabs={ABAS}
      tab={aba}
      onTabChange={onAba}
      onPrev={onPrev}
      onNext={onNext}
      position={posicao}
      footer={
        convite && (
          <button
            type="button"
            className="btn btn--perigo-texto"
            onClick={() => onExcluir(convite.id)}
            aria-label="Excluir convite"
          >
            <Icon name="excluir" />
            <span className="cv-so-largo">Excluir convite</span>
          </button>
        )
      }
    >
      {!convite ? (
        <Carregando />
      ) : aba === "convidados" ? (
        <AbaConvidados convite={convite} onEditar={() => onEditar(convite.id)} />
      ) : aba === "link" ? (
        <AbaLink
          convite={convite}
          onQr={() => onQr(convite.id)}
          onNovoLink={() => onNovoLink(convite.id)}
          onEnvio={onEnvio}
        />
      ) : (
        <AbaHistorico convite={convite} />
      )}
    </Drawer>
  );
}

/* ------------------------------------------------------------------------ */
/* Convidados                                                                */
/* ------------------------------------------------------------------------ */

function AbaConvidados({ convite, onEditar }: { convite: AdminInvitation; onEditar: () => void }) {
  const toast = useToast();
  const c = contagem(convite.guests);
  const semFaixa = convite.guests.filter((g) => g.isChild && !g.ageRange);
  // Rascunho das restrições: salva ao sair do campo (ou Enter).
  const [dietas, setDietas] = useState<Record<number, string>>({});
  useEffect(() => {
    setDietas({});
  }, [convite.id]);

  async function responder(g: AdminGuest, status: RsvpStatus) {
    if (g.rsvpStatus === status) return;
    try {
      await salvarConvidados(convite, { [g.id]: { rsvpStatus: status } });
      toast(`Resposta de ${primeiro(g.name)} atualizada.`);
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    }
  }

  async function salvarDieta(g: AdminGuest) {
    const rascunho = dietas[g.id];
    if (rascunho === undefined) return;
    const novo = rascunho.trim();
    if (novo === (g.dietaryNotes ?? "")) return;
    if (novo.length > 200) {
      toast("Restrição alimentar: use até 200 caracteres.", { tipo: "erro" });
      return;
    }
    try {
      await salvarConvidados(convite, { [g.id]: { dietaryNotes: novo || null } });
      setDietas((d) => {
        const resto = { ...d };
        delete resto[g.id];
        return resto;
      });
      toast(
        novo
          ? `Restrição de ${primeiro(g.name)} salva.`
          : `Restrição de ${primeiro(g.name)} removida.`,
      );
    } catch (e) {
      toast(errorMessage(e), { tipo: "erro" });
    }
  }

  const contatoConvite =
    [convite.contactPhone, convite.contactEmail].filter(Boolean).join(" · ") ||
    "Sem contato cadastrado";

  return (
    <div className="pilha">
      <div className="cv-entre">
        <span className="sutil">
          {c.confirmados} de {c.total} {c.confirmados === 1 ? "vai" : "vão"} · máximo{" "}
          {convite.maxGuests}
          {convite.allowPlusOne && " · pode levar acompanhante"}
        </span>
        <button type="button" className="btn" onClick={onEditar}>
          <Icon name="editar" />
          Editar convite
        </button>
      </div>
      {semFaixa.length > 0 && (
        <div className="caixa caixa--aviso cv-entre" role="status">
          <span>
            {semFaixa.length === 1
              ? `${primeiro(semFaixa[0]!.name)} está sem faixa etária.`
              : `${semFaixa.length} crianças estão sem faixa etária.`}{" "}
            O buffet usa essa informação.
          </span>
          <button type="button" className="btn btn--pequeno" onClick={onEditar}>
            Completar
          </button>
        </div>
      )}
      <ul className="cv-convidados">
        {convite.guests.map((g, i) => {
          const contato = [g.phone, g.email].filter(Boolean).join(" · ");
          return (
            <li key={g.id} className="cv-caixa cv-convidado">
              <div className="cv-entre">
                <div className="cv-convidado__nome">
                  <div className="cv-peso">{g.name}</div>
                  <div className="sutil-p">
                    {g.isPlusOne
                      ? "Acompanhante"
                      : g.isChild
                        ? g.ageRange
                          ? `Criança · ${ROTULO_IDADE[g.ageRange]}`
                          : "Criança · faixa não informada"
                        : "Adulto"}
                  </div>
                </div>
                <div className="cv-resp" role="group" aria-label={`Resposta de ${g.name}`}>
                  {OPCOES_RESPOSTA.map(([valor, rotulo]) => (
                    <button
                      key={valor}
                      type="button"
                      className={`cv-resp__op cv-resp__op--${valor}`}
                      aria-pressed={g.rsvpStatus === valor}
                      onClick={() => void responder(g, valor)}
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cv-convidado__extra">
                <label className="cv-convidado__dieta">
                  <span className="cv-mini-rotulo">Restrição alimentar</span>
                  <input
                    className="ctl ctl--compacto"
                    maxLength={200}
                    placeholder="Nenhuma"
                    value={dietas[g.id] ?? g.dietaryNotes ?? ""}
                    onChange={(e) => setDietas((d) => ({ ...d, [g.id]: e.target.value }))}
                    onBlur={() => void salvarDieta(g)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                  />
                </label>
                <div className="sutil-p cv-convidado__info">
                  <div>{contato || (i === 0 ? contatoConvite : "Contato pelo convite")}</div>
                  <div>
                    {g.respondedAt
                      ? `Resposta registrada ${relativo(g.respondedAt)}`
                      : "Ainda sem resposta"}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Link e envio                                                              */
/* ------------------------------------------------------------------------ */

function AbaLink({
  convite,
  onQr,
  onNovoLink,
  onEnvio,
}: {
  convite: AdminInvitation;
  onQr: () => void;
  onNovoLink: () => void;
  onEnvio: (ids: number[], enviado: boolean) => Promise<void>;
}) {
  const toast = useToast();
  const svg = useMemo(
    () =>
      qrSvg(convite.link, { dark: "#14213d", margin: 2, title: `QR do convite ${convite.label}` }),
    [convite.link, convite.label],
  );
  const svgArquivo = useMemo(
    () => qrSvg(convite.link, { dark: "#14213d", margin: 4 }),
    [convite.link],
  );

  async function copiar() {
    try {
      await navigator.clipboard.writeText(convite.link);
      toast("Link copiado.");
    } catch {
      toast("Não deu para copiar: selecione o link e copie à mão.", { tipo: "erro" });
    }
  }

  return (
    <div className="pilha pilha--16">
      <div className="campo">
        <label className="campo__rotulo" htmlFor="cv-link">
          Link do convite
        </label>
        <div className="cv-linha-link">
          <input
            id="cv-link"
            className="ctl cv-link"
            readOnly
            value={convite.link}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn" onClick={() => void copiar()}>
            <Icon name="copiar" />
            Copiar
          </button>
        </div>
      </div>
      <div className="linha-flex">
        {convite.contactPhone ? (
          <a
            className="btn btn--whatsapp"
            href={whatsappLink(convite)}
            target="_blank"
            rel="noreferrer"
            onClick={() => {
              if (!convite.sentAt) void onEnvio([convite.id], true);
            }}
          >
            <Icon name="whatsapp" />
            Abrir WhatsApp
          </a>
        ) : (
          <button type="button" className="btn btn--whatsapp" disabled>
            <Icon name="whatsapp" />
            Abrir WhatsApp
          </button>
        )}
        {!convite.sentAt && (
          <button type="button" className="btn" onClick={() => void onEnvio([convite.id], true)}>
            Marcar como enviado
          </button>
        )}
      </div>
      {!convite.contactPhone && (
        <p className="sutil-p cv-sem-margem">
          Este convite não tem WhatsApp. Edite o convite para incluir o número.
        </p>
      )}
      <div className={`caixa ${convite.sentAt ? "caixa--ok" : ""} cv-envio`} role="status">
        {convite.sentAt ? (
          <>
            Enviado em {dataHora(convite.sentAt)}.{" "}
            <button
              type="button"
              className="btn btn--link"
              onClick={() => void onEnvio([convite.id], false)}
            >
              Desfazer
            </button>
          </>
        ) : (
          "Ainda não marcado como enviado."
        )}
      </div>
      <div className="cv-caixa cv-qr-gaveta">
        <div className="cv-qr-gaveta__img" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="cv-qr-gaveta__texto">
          <div className="cv-peso">QR code</div>
          <p className="sutil-p">Leva ao mesmo link. Bom para o convite impresso.</p>
          <div className="linha-flex">
            <a
              className="btn"
              download={`qr-${convite.label}.svg`}
              href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgArquivo)}`}
            >
              <Icon name="baixar" />
              Baixar imagem
            </a>
            <button type="button" className="btn" onClick={onQr}>
              <Icon name="imprimir" />
              Imprimir cartão
            </button>
          </div>
        </div>
      </div>
      <div className="cv-novo-link">
        <div className="cv-peso">O link foi parar com a pessoa errada?</div>
        <p className="sutil-p">Gere um novo. O link atual deixa de funcionar na hora.</p>
        <button type="button" className="btn" onClick={onNovoLink}>
          <Icon name="atualizar" />
          Gerar novo link
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------ */
/* Histórico                                                                 */
/* ------------------------------------------------------------------------ */

function AbaHistorico({ convite }: { convite: AdminInvitation }) {
  const [registros, setRegistros] = useState<AdminRsvpLog[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  // Busca de novo quando o convite muda (resposta, link novo, envio).
  const versao = `${convite.id}|${convite.token}|${convite.sentAt}|${convite.guests
    .map((g) => g.rsvpStatus + g.respondedAt)
    .join(",")}`;

  useEffect(() => {
    let vivo = true;
    setErro(null);
    api<AdminInvitationDetail>(`/invitations/${convite.id}`)
      .then((r) => vivo && setRegistros(r.responses))
      .catch((e: unknown) => vivo && setErro(errorMessage(e)));
    return () => {
      vivo = false;
    };
  }, [convite.id, versao, tentativa]);

  if (erro) return <ErroCarga message={erro} onRetry={() => setTentativa((t) => t + 1)} />;
  if (!registros) return <Carregando label="Carregando o histórico…" />;
  const eventos = historico(convite, registros);
  return (
    <ol className="cv-historico">
      {eventos.map((e, i) => (
        <li
          key={`${e.quando}-${i}`}
          className={`cv-historico__item${i === 0 ? " cv-historico__item--recente" : ""}`}
        >
          <div className="sutil-p">{dataHora(e.quando)}</div>
          <div className="cv-peso">{e.titulo}</div>
          {e.linhas.map((l, j) => (
            <div key={j} className="cv-historico__linha">
              {l}
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}
