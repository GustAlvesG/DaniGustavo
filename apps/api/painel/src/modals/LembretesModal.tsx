/*
 * Lembretes de RSVP (modal 640px): resumo de quem não respondeu, convites sem e-mail, lembretes
 * automáticos (dias antes do prazo) e "Enviar agora" com confirmação pequena.
 * Endpoints: GET/PUT /reminders, POST /reminders/send {invitationIds?}.
 */
import type { ReminderSendResult, ReminderStatus } from "@casamento/shared";
import { useEffect, useMemo, useState } from "react";
import { errorMessage, send } from "../api.ts";
import { plural } from "../format.ts";
import { useDados, invalidar } from "../data.ts";
import { lerDias, semResposta } from "../pages/inicio/calculos.ts";
import {
  Carregando,
  Checkbox,
  ConfirmModal,
  ErroCarga,
  Field,
  FormError,
  Input,
  Modal,
} from "../ui/index.ts";
import { useToast } from "../ui/index.ts";
import { definirLembretes, useLembretes } from "./lembretes-dados.ts";
import "../pages/inicio/inicio.css";

const dataLonga = (d: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);

export function LembretesModal({
  open,
  onClose,
  invitationIds,
}: {
  open: boolean;
  onClose: () => void;
  /** Só estes convites (ação em lote); sem lista = todos os sem resposta. */
  invitationIds?: readonly number[];
}) {
  const toast = useToast();
  const { status, error, loading, recarregar } = useLembretes(open);
  const convites = useDados("invitations", open);
  const [auto, setAuto] = useState(true);
  const [dias, setDias] = useState("");
  const [erroForm, setErroForm] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);

  // Cada vez que o modal abre, parte do que está salvo.
  useEffect(() => {
    if (!open || !status) return;
    setAuto(status.enabled);
    setDias(status.daysBefore.join(", "));
    setErroForm("");
  }, [open, status?.enabled, status?.daysBefore.join(",")]);

  const resumo = useMemo(() => semResposta(convites.data?.invitations ?? []), [convites.data]);
  const lido = lerDias(dias);
  const proximos = useMemo(() => {
    if (!status || lido.erro) return [];
    const prazo = new Date(status.deadline).getTime();
    return lido.dias
      .map((d) => ({ d, quando: new Date(prazo - d * 86_400_000) }))
      .filter((p) => p.quando.getTime() > Date.now());
  }, [status, lido.erro, dias]);

  const prazoTxt = status
    ? new Intl.DateTimeFormat("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(status.deadline))
    : null;

  async function salvar() {
    if (!status) return;
    if (auto && lido.erro) return setErroForm(lido.erro);
    setSalvando(true);
    setErroForm("");
    try {
      const novo = await send<ReminderStatus>("PUT", "/reminders", {
        enabled: auto,
        daysBefore: auto ? lido.dias : status.daysBefore,
      });
      definirLembretes(novo);
      onClose();
      toast(auto ? "Lembretes automáticos salvos." : "Lembretes automáticos desligados.");
    } catch (err) {
      setErroForm(errorMessage(err));
    } finally {
      setSalvando(false);
    }
  }

  async function enviarAgora() {
    setEnviando(true);
    try {
      const r = await send<ReminderSendResult & { status: ReminderStatus }>(
        "POST",
        "/reminders/send",
        invitationIds?.length ? { invitationIds: [...invitationIds] } : undefined,
      );
      definirLembretes(r.status);
      invalidar("activity");
      setConfirmando(false);
      onClose();
      if (r.failed)
        toast(
          `${plural(r.sent, "lembrete enviado", "lembretes enviados")}; ${plural(r.failed, "falhou", "falharam")}. Tente de novo mais tarde.`,
          { tipo: "erro" },
        );
      else if (r.sent === 0)
        toast("Ninguém para lembrar agora: todos já responderam ou receberam um lembrete hoje.");
      else toast(`Lembretes enviados para ${plural(r.sent, "convite", "convites")}.`);
    } catch (err) {
      setConfirmando(false);
      toast(errorMessage(err), { tipo: "erro" });
    } finally {
      setEnviando(false);
    }
  }

  const podeEnviar = !!status && (invitationIds?.length ? true : status.sendableNow > 0);
  const qtdEnvio = invitationIds?.length ? invitationIds.length : (status?.sendableNow ?? 0);

  return (
    <>
      <Modal
        open={open && !confirmando}
        onClose={onClose}
        title="Lembretes de RSVP"
        description={
          prazoTxt
            ? `Um e-mail gentil para quem ainda não respondeu. O prazo é ${prazoTxt}.`
            : "Um e-mail gentil para quem ainda não respondeu."
        }
        size="m"
        footer={
          <>
            <button type="button" className="btn btn--fantasma" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => void salvar()}
              disabled={salvando || !status}
            >
              {salvando ? "Salvando…" : "Salvar"}
            </button>
            <button
              type="button"
              className="btn btn--primario"
              onClick={() => setConfirmando(true)}
              disabled={!podeEnviar}
              title={podeEnviar ? undefined : "Nenhum convite pode receber um lembrete agora."}
            >
              Enviar agora
            </button>
          </>
        }
      >
        {error && !status && <ErroCarga message={error} onRetry={() => void recarregar()} />}
        {loading && !status && <Carregando />}
        {status && (
          <>
            <div className="in-duplo">
              <div className="in-mini">
                <div className="in-mini__num">{resumo.pessoas}</div>
                <div className="sutil-p">
                  {resumo.pessoas === 1 ? "pessoa sem resposta" : "pessoas sem resposta"}
                </div>
              </div>
              <div className="in-mini">
                <div className="in-mini__num">{resumo.convites}</div>
                <div className="sutil-p">
                  {resumo.convites === 1 ? "convite" : "convites"}, {resumo.comEmail} com e-mail
                </div>
              </div>
            </div>

            {status.withoutEmail > 0 && (
              <div className="caixa caixa--aviso">
                <strong>
                  {status.withoutEmail === 1
                    ? "1 convite sem e-mail não recebe o lembrete"
                    : `${status.withoutEmail} convites sem e-mail não recebem o lembrete`}
                </strong>
                {resumo.semEmail.length > 0 && (
                  <ul className="in-lista-simples">
                    {resumo.semEmail.slice(0, 6).map((s) => (
                      <li key={s.id}>
                        {s.label} · {plural(s.pessoas, "pessoa", "pessoas")}
                        {s.telefone ? ` · WhatsApp ${s.telefone}` : ""}
                      </li>
                    ))}
                    {resumo.semEmail.length > 6 && <li>e mais {resumo.semEmail.length - 6}</li>}
                  </ul>
                )}
                <div className="sutil-p in-aviso-nota">Vale lembrar esses pelo WhatsApp.</div>
              </div>
            )}

            <div className="in-bloco">
              <Checkbox
                label="Lembretes automáticos"
                hint="Enviamos sozinhos, só para quem ainda não respondeu."
                checked={auto}
                onChange={(e) => {
                  setAuto(e.target.checked);
                  setErroForm("");
                }}
              />
              {auto && (
                <div className="in-bloco__dentro">
                  <Field label="Quantos dias antes do prazo" hint="Separe por vírgula. Ex.: 14, 3">
                    <Input
                      value={dias}
                      onChange={(e) => {
                        setDias(e.target.value);
                        setErroForm("");
                      }}
                      inputMode="numeric"
                      style={{ width: "min(240px, 100%)" }}
                    />
                  </Field>
                  <FormError message={erroForm || lido.erro || null} />
                  <div className="rotulo in-bloco__sub">Próximos envios</div>
                  {proximos.length === 0 ? (
                    <p className="sutil-p">Nenhum envio pela frente: as datas já passaram.</p>
                  ) : (
                    <ul className="in-envios">
                      {proximos.map((p) => (
                        <li key={p.d}>
                          <span>{dataLonga(p.quando)}</span>
                          <span className="sutil">
                            {p.d === 1 ? "1 dia antes do prazo" : `${p.d} dias antes do prazo`}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {!auto && erroForm && <FormError message={erroForm} />}
              <p className="sutil-p in-bloco__nota">
                {plural(status.sentTotal, "lembrete já enviado", "lembretes já enviados")} até hoje.
              </p>
            </div>
          </>
        )}
      </Modal>

      <ConfirmModal
        open={open && confirmando}
        title="Enviar lembretes agora?"
        confirmLabel={`Enviar para ${plural(qtdEnvio, "convite", "convites")}`}
        busy={enviando}
        onConfirm={() => void enviarAgora()}
        onCancel={() => setConfirmando(false)}
      >
        {invitationIds?.length
          ? `Vamos mandar um e-mail para os convites selecionados que ainda não responderam e têm e-mail. Quem já respondeu, não tem e-mail ou recebeu um lembrete nas últimas 24 horas fica de fora.`
          : `Vamos mandar um e-mail para ${plural(qtdEnvio, "convite sem resposta que tem", "convites sem resposta que têm")} e-mail.${
              status && status.withoutEmail > 0
                ? ` ${status.withoutEmail === 1 ? "O 1 sem e-mail fica" : `Os ${status.withoutEmail} sem e-mail ficam`} de fora.`
                : ""
            } Não dá para desfazer.`}
      </ConfirmModal>
    </>
  );
}
