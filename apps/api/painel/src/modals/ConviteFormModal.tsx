/*
 * Novo convite / editar convite (modal 640px). Na edição abre por cima da gaveta.
 * Nome, lado (Dani/Gustavo/Sem lado), máximo de pessoas, WhatsApp, e-mail, acompanhante e
 * convidados (nome, criança + faixa, restrição alimentar). Validação com AdminInvitationInput;
 * POST /invitations ou PUT /invitations/:id (o PUT leva todos os campos de cada convidado,
 * inclusive resposta, contato e restrição, senão o servidor os apaga).
 */
import {
  AdminInvitationInput,
  type AdminInvitation,
  type AgeRange,
  type RsvpStatus,
} from "@casamento/shared";
import { useEffect, useState } from "react";
import { api, errorMessage, send } from "../api.ts";
import { invalidar, ler } from "../data.ts";
import { ROTULO_IDADE } from "../lib/convites.ts";
import {
  Carregando,
  Checkbox,
  Field,
  FormError,
  Icon,
  Input,
  Modal,
  Select,
  Segmented,
} from "../ui/index.ts";
import { useToast } from "../ui/Toast.tsx";
import "../pages/convites/convites.css";

interface Rascunho {
  chave: string;
  id?: number;
  nome: string;
  crianca: boolean;
  faixa: AgeRange | "";
  dieta: string;
  /** Guardados da edição (o formulário não mostra, mas o PUT precisa mandar). */
  rsvpStatus: RsvpStatus;
  phone: string | null;
  email: string | null;
  acompanhante: boolean;
}

interface Formulario {
  nome: string;
  lado: "" | "dani" | "gustavo";
  max: string;
  whats: string;
  email: string;
  acomp: boolean;
  convidados: Rascunho[];
}

let seq = 0;
const novoConvidado = (): Rascunho => ({
  chave: `n${++seq}`,
  nome: "",
  crianca: false,
  faixa: "",
  dieta: "",
  rsvpStatus: "pending",
  phone: null,
  email: null,
  acompanhante: false,
});

const vazio = (): Formulario => ({
  nome: "",
  lado: "",
  max: "2",
  whats: "",
  email: "",
  acomp: false,
  convidados: [novoConvidado()],
});

function doConvite(c: AdminInvitation): Formulario {
  return {
    nome: c.label,
    lado: c.side ?? "",
    max: String(c.maxGuests),
    whats: c.contactPhone ?? "",
    email: c.contactEmail ?? "",
    acomp: c.allowPlusOne,
    convidados: c.guests.map((g) => ({
      chave: `g${g.id}`,
      id: g.id,
      nome: g.name,
      crianca: g.isChild,
      faixa: g.ageRange ?? "",
      dieta: g.dietaryNotes ?? "",
      rsvpStatus: g.rsvpStatus,
      phone: g.phone,
      email: g.email,
      acompanhante: g.isPlusOne,
    })),
  };
}

/** Mensagens do protótipo para os erros mais comuns; o resto vem do schema compartilhado. */
function validar(f: Formulario): string | null {
  const max = Number.parseInt(f.max, 10) || 0;
  const nomes = f.convidados.filter((g) => g.nome.trim());
  if (!f.nome.trim()) return "Dê um nome ao convite, como “Família Albuquerque”.";
  if (max < 1) return "O máximo de pessoas precisa ser pelo menos 1.";
  if (!nomes.length) return "Inclua pelo menos um convidado com nome.";
  if (nomes.length > max) return "Há mais convidados do que o máximo de pessoas do convite.";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()))
    return "Confira o e-mail: parece que falta alguma parte.";
  return null;
}

function corpo(f: Formulario): AdminInvitationInput {
  return {
    label: f.nome.trim(),
    side: f.lado || null,
    maxGuests: Number.parseInt(f.max, 10),
    allowPlusOne: f.acomp,
    contactEmail: f.email.trim() || null,
    contactPhone: f.whats.trim() || null,
    guests: f.convidados
      .filter((g) => g.nome.trim())
      .map((g) => ({
        ...(g.id ? { id: g.id } : {}),
        name: g.nome.trim(),
        isChild: g.crianca,
        ageRange: g.crianca && g.faixa ? g.faixa : null,
        rsvpStatus: g.rsvpStatus,
        phone: g.phone,
        email: g.email,
        dietaryNotes: g.dieta.trim() || null,
      })),
  };
}

export function ConviteFormModal({
  open,
  onClose,
  id,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Convite a editar; sem id = novo convite. */
  id?: number | null;
  onSaved?: (convite: AdminInvitation) => void;
}) {
  const toast = useToast();
  const editando = Boolean(id);
  const [form, setForm] = useState<Formulario>(vazio);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);

  // Ao abrir: formulário limpo (novo) ou com o convite (do cache; se não houver, da API).
  useEffect(() => {
    if (!open) return;
    setErro(null);
    if (!id) {
      setForm(vazio());
      return;
    }
    const doCache = ler("invitations").data?.invitations.find((c) => c.id === id);
    if (doCache) {
      setForm(doConvite(doCache));
      return;
    }
    let vivo = true;
    setCarregando(true);
    api<{ invitation: AdminInvitation }>(`/invitations/${id}`)
      .then((r) => vivo && setForm(doConvite(r.invitation)))
      .catch((e: unknown) => vivo && setErro(errorMessage(e)))
      .finally(() => vivo && setCarregando(false));
    return () => {
      vivo = false;
    };
  }, [open, id]);

  const mudar = (p: Partial<Formulario>) => {
    setForm((f) => ({ ...f, ...p }));
    setErro(null);
  };
  const mudarConvidado = (chave: string, p: Partial<Rascunho>) =>
    mudar({
      convidados: form.convidados.map((g) => (g.chave === chave ? { ...g, ...p } : g)),
    });

  async function salvar() {
    const problema = validar(form);
    if (problema) return setErro(problema);
    const dados = corpo(form);
    const check = AdminInvitationInput.safeParse(dados);
    if (!check.success) return setErro(check.error.issues[0]?.message ?? "Confira o formulário.");
    setSalvando(true);
    setErro(null);
    try {
      const r = await send<{ invitation: AdminInvitation }>(
        editando ? "PUT" : "POST",
        editando ? `/invitations/${id}` : "/invitations",
        dados,
      );
      invalidar("invitations", "dashboard", "activity");
      onSaved?.(r.invitation);
      onClose();
      if (editando) toast("Alterações salvas.");
      else
        toast("Convite criado. O link já está pronto para enviar.", {
          acao: {
            rotulo: "Copiar link",
            onClick: () => {
              void navigator.clipboard
                .writeText(r.invitation.link)
                .then(() => toast("Link copiado."))
                .catch(() => toast("Não deu para copiar o link.", { tipo: "erro" }));
            },
          },
        });
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setSalvando(false);
    }
  }

  const max = Number.parseInt(form.max, 10) || 0;
  const qtd = form.convidados.length;

  return (
    <Modal
      open={open}
      onClose={salvando ? () => {} : onClose}
      title={editando ? "Editar convite" : "Novo convite"}
      description={
        editando
          ? "As respostas já dadas continuam guardadas."
          : "Cada convite ganha um link próprio para a família responder."
      }
      onSubmit={() => void salvar()}
      footer={
        <>
          <button type="button" className="btn btn--fantasma" onClick={onClose} disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primario" disabled={salvando || carregando}>
            {salvando ? "Salvando…" : editando ? "Salvar alterações" : "Criar convite"}
          </button>
        </>
      }
    >
      {carregando ? (
        <Carregando label="Carregando o convite…" />
      ) : (
        <>
          <Field label="Nome do convite" hint="É o nome que aparece no topo do convite.">
            <Input
              data-autofocus
              value={form.nome}
              maxLength={191}
              placeholder="Ex.: Família Albuquerque"
              onChange={(e) => mudar({ nome: e.target.value })}
            />
          </Field>
          <div className="cv-form__linha">
            <div className="cv-form__lado">
              <div className="campo__rotulo" id="cv-lado-rot">
                Lado
              </div>
              <Segmented
                label="Lado"
                value={form.lado}
                onChange={(lado) => mudar({ lado })}
                options={[
                  { value: "dani", label: "Dani" },
                  { value: "gustavo", label: "Gustavo" },
                  { value: "", label: "Sem lado" },
                ]}
              />
            </div>
            <Field label="Máximo de pessoas" className="cv-form__max">
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={30}
                value={form.max}
                onChange={(e) => mudar({ max: e.target.value })}
              />
            </Field>
          </div>
          <div className="cv-form__linha">
            <Field label="WhatsApp" className="cv-form__meio">
              <Input
                type="tel"
                inputMode="tel"
                maxLength={32}
                placeholder="(24) 99999-0000"
                value={form.whats}
                onChange={(e) => mudar({ whats: e.target.value })}
              />
            </Field>
            <Field label="E-mail" hint="Usado para os lembretes de RSVP." className="cv-form__meio">
              <Input
                type="email"
                maxLength={191}
                placeholder="nome@exemplo.com"
                value={form.email}
                onChange={(e) => mudar({ email: e.target.value })}
              />
            </Field>
          </div>
          <Checkbox
            label={<strong className="cv-peso">Permitir acompanhante</strong>}
            hint="o convidado poderá incluir mais uma pessoa"
            checked={form.acomp}
            onChange={(e) => mudar({ acomp: e.target.checked })}
          />

          <div>
            <div className="cv-form__cab-conv">
              <span className="campo__rotulo">Convidados</span>
              <span className="sutil-p">
                {qtd} {qtd === 1 ? "convidado" : "convidados"}
                {max ? ` de no máximo ${max}` : ""}
              </span>
            </div>
            <ul className="cv-form__convidados">
              {form.convidados.map((g, i) => (
                <li key={g.chave} className="cv-caixa cv-form__convidado">
                  <Input
                    aria-label={`Nome do convidado ${i + 1}`}
                    className="cv-form__nome"
                    value={g.nome}
                    maxLength={191}
                    placeholder={g.acompanhante ? "Nome do acompanhante" : "Nome e sobrenome"}
                    onChange={(e) => mudarConvidado(g.chave, { nome: e.target.value })}
                  />
                  <Checkbox
                    label="Criança"
                    checked={g.crianca}
                    onChange={(e) => mudarConvidado(g.chave, { crianca: e.target.checked })}
                  />
                  {g.crianca && (
                    <Select
                      aria-label={`Faixa etária do convidado ${i + 1}`}
                      value={g.faixa}
                      onChange={(e) =>
                        mudarConvidado(g.chave, { faixa: e.target.value as AgeRange | "" })
                      }
                    >
                      <option value="">Faixa não informada</option>
                      {(Object.keys(ROTULO_IDADE) as AgeRange[]).map((a) => (
                        <option key={a} value={a}>
                          {ROTULO_IDADE[a]}
                        </option>
                      ))}
                    </Select>
                  )}
                  {form.convidados.length > 1 && (
                    <button
                      type="button"
                      className="btn btn--fantasma btn--icone"
                      aria-label={`Remover ${g.nome.trim() || `convidado ${i + 1}`}`}
                      onClick={() =>
                        mudar({ convidados: form.convidados.filter((x) => x.chave !== g.chave) })
                      }
                    >
                      <Icon name="fechar" />
                    </button>
                  )}
                  <Input
                    aria-label={`Restrição alimentar do convidado ${i + 1}`}
                    className="ctl--compacto cv-form__dieta"
                    value={g.dieta}
                    maxLength={200}
                    placeholder="Restrição alimentar (opcional)"
                    onChange={(e) => mudarConvidado(g.chave, { dieta: e.target.value })}
                  />
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn--fantasma cv-form__add"
              onClick={() => mudar({ convidados: [...form.convidados, novoConvidado()] })}
            >
              <Icon name="mais" />
              Adicionar convidado
            </button>
          </div>
          <FormError message={erro} />
        </>
      )}
    </Modal>
  );
}
