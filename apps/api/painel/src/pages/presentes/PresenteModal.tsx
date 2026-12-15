/* Modal de criar/editar presente, com prévia ao vivo ("Como aparece no site") e pedidos do presente. */
import {
  UPLOAD_MAX_BYTES,
  UPLOAD_TYPES,
  type AdminGift,
  type AdminOrder,
  type GiftCategory,
} from "@casamento/shared";
import { useState, type DragEvent } from "react";
import { api, errorMessage, send } from "../../api.ts";
import { formatBRL, formatDateTime, parseBRL } from "../../format.ts";
import { invalidar } from "../../data.ts";
import { codigoCurto, ROTULO_STATUS, TOM_STATUS } from "../../lib/pedidos.ts";
import { hrefDe } from "../../router.ts";
import {
  Chip,
  Checkbox,
  Field,
  FormError,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
} from "../../ui/index.ts";
import { Miniatura } from "./Pecas.tsx";
import {
  DESCRICAO_MAX,
  formDoPresente,
  validarForm,
  type ErrosForm,
  type FormPresente,
} from "./presentes.ts";

export function PresenteModal({
  gift,
  categorias,
  pedidos,
  onClose,
  onSalvo,
  onExcluir,
}: {
  /** null = novo presente. */
  gift: AdminGift | null;
  categorias: readonly GiftCategory[];
  /** Pedidos deste presente (mais recentes primeiro). */
  pedidos: readonly AdminOrder[];
  onClose: () => void;
  onSalvo: (mensagem: string) => void;
  onExcluir: (g: AdminGift) => void;
}) {
  const [form, setForm] = useState<FormPresente>(() => formDoPresente(gift, categorias));
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [erroGeral, setErroGeral] = useState<string | null>(null);

  const vendidas = gift ? gift.quotaPaid + gift.quotaReserved : 0;
  const { erros, payload } = validarForm(form, vendidas);
  const mostra = (k: keyof ErrosForm) => (tentou ? erros[k] : undefined);
  const mudar = (p: Partial<FormPresente>) => setForm((f) => ({ ...f, ...p }));

  const slugLivre = categorias.find((c) => c.slug === "livre")?.slug;
  function escolherTipo(livre: boolean) {
    if (livre === form.openAmount) return;
    if (livre) {
      mudar({
        openAmount: true,
        ...(slugLivre ? { category: slugLivre } : {}),
        ...(gift ? {} : { quotaTotal: "999" }),
      });
    } else {
      mudar({
        openAmount: false,
        ...(form.category === slugLivre
          ? { category: categorias.find((c) => c.slug !== slugLivre)?.slug ?? form.category }
          : {}),
        ...(gift ? {} : { quotaTotal: "1" }),
      });
    }
  }

  async function receberFoto(file: File | undefined) {
    if (!file) return;
    if (!(UPLOAD_TYPES as readonly string[]).includes(file.type)) {
      setErroFoto("Use uma foto em JPG, PNG ou WebP.");
      return;
    }
    if (file.size > UPLOAD_MAX_BYTES) {
      setErroFoto("A foto passa de 2 MB. Que tal uma versão menor?");
      return;
    }
    setEnviando(true);
    setErroFoto(null);
    try {
      const corpo = new FormData();
      corpo.set("file", file);
      const r = await api<{ path: string }>("/uploads", { method: "POST", body: corpo });
      mudar({ image: r.path });
    } catch (e) {
      setErroFoto(errorMessage(e));
    } finally {
      setEnviando(false);
    }
  }

  async function salvar() {
    setTentou(true);
    if (!payload) return;
    setSalvando(true);
    setErroGeral(null);
    try {
      await send(gift ? "PUT" : "POST", gift ? `/gifts/${gift.id}` : "/gifts", payload);
      invalidar("gifts", "dashboard");
      onSalvo(
        gift
          ? "Presente salvo. O site já mostra a mudança."
          : payload.active
            ? "Presente criado e já aparece no site."
            : "Presente criado e guardado como oculto.",
      );
    } catch (e) {
      setErroGeral(errorMessage(e));
    } finally {
      setSalvando(false);
    }
  }

  const centavos = parseBRL(form.price);
  const precoOk = centavos !== null && centavos >= 100 && centavos <= 10_000_000;
  const total = Number(form.quotaTotal);
  const disponiveis = Number.isInteger(total) && total > 0 ? Math.max(0, total - vendidas) : 0;
  const nomeCategoria = categorias.find((c) => c.slug === form.category)?.label ?? "";
  const bloqueado = (gift?.hasOrders ?? false) || pedidos.length > 0;

  const prevPreco = form.openAmount
    ? precoOk
      ? `Sugestão ${formatBRL(centavos)}`
      : "Valor livre"
    : precoOk
      ? `${formatBRL(centavos)}${total > 1 ? " a cota" : ""}`
      : "R$ —";
  const prevCotas = form.openAmount
    ? "Você escolhe quanto quer dar"
    : total > 1
      ? `${disponiveis} ${disponiveis === 1 ? "cota disponível" : "cotas disponíveis"} de ${total}`
      : disponiveis
        ? "Presente único"
        : "Esgotado";

  const soltar = (e: DragEvent) => {
    e.preventDefault();
    void receberFoto(e.dataTransfer.files[0]);
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="gg"
      className="pr-janela"
      title={gift ? "Editar presente" : "Novo presente"}
      description={
        gift
          ? "As mudanças aparecem no site assim que vocês salvarem."
          : "Ele entra no fim da lista do site. Depois dá para mudar a ordem."
      }
      onSubmit={() => void salvar()}
      footer={
        <>
          <div className="pr-rodape__esq">
            {gift && !bloqueado && (
              <button
                type="button"
                className="btn btn--perigo-texto"
                onClick={() => onExcluir(gift)}
              >
                Excluir
              </button>
            )}
            {gift && bloqueado && (
              <span className="sutil-p">Tem pedidos: não dá para excluir, só ocultar.</span>
            )}
          </div>
          <button type="button" className="btn btn--fantasma" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primario" disabled={salvando || enviando}>
            {salvando ? "Salvando…" : gift ? "Salvar" : "Criar presente"}
          </button>
        </>
      }
    >
      <div className="pr-form">
        <div className="pr-form__campos">
          <Field label="Nome" error={mostra("title")}>
            <Input
              data-autofocus
              value={form.title}
              maxLength={191}
              placeholder="Ex.: Jantar em Lisboa"
              onChange={(e) => mudar({ title: e.target.value })}
            />
          </Field>
          <Field
            label={
              <span className="pr-rotulo-duplo">
                Descrição
                <span className="sutil-p">
                  {form.description.length}/{DESCRICAO_MAX}
                </span>
              </span>
            }
          >
            <Textarea
              rows={3}
              maxLength={DESCRICAO_MAX}
              value={form.description}
              placeholder="Conte em uma frase o que esse presente significa para vocês."
              onChange={(e) => mudar({ description: e.target.value })}
            />
          </Field>
          <div className="pr-linha">
            <Field label="Categoria" error={mostra("category")} className="pr-linha__item">
              <Select value={form.category} onChange={(e) => mudar({ category: e.target.value })}>
                {categorias.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="campo pr-linha__item pr-linha__item--largo">
              <span className="campo__rotulo" id="pr-tipo-rotulo">
                Tipo de preço
              </span>
              <div className="pr-tipo" role="group" aria-labelledby="pr-tipo-rotulo">
                <button
                  type="button"
                  aria-pressed={!form.openAmount}
                  onClick={() => escolherTipo(false)}
                >
                  Cotas com preço fixo
                </button>
                <button
                  type="button"
                  aria-pressed={form.openAmount}
                  onClick={() => escolherTipo(true)}
                >
                  Valor livre
                </button>
              </div>
            </div>
          </div>
          <div className="pr-linha">
            <Field
              label={form.openAmount ? "Valor sugerido" : "Preço da cota"}
              error={mostra("price")}
              className="pr-linha__item"
            >
              {(props) => (
                <span className="pr-preco">
                  <span className="pr-preco__rs" aria-hidden="true">
                    R$
                  </span>
                  <Input
                    {...props}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={form.price}
                    onChange={(e) => mudar({ price: e.target.value })}
                  />
                </span>
              )}
            </Field>
            <Field
              label="Total de cotas"
              error={mostra("quotaTotal")}
              hint={
                form.openAmount
                  ? "No valor livre, cada contribuição usa uma cota."
                  : vendidas
                    ? `Já pagas ou reservadas: ${vendidas}.`
                    : "Use 1 para um presente único."
              }
              className="pr-linha__item"
            >
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={1000}
                value={form.quotaTotal}
                onChange={(e) => mudar({ quotaTotal: e.target.value })}
              />
            </Field>
          </div>
          <Checkbox
            label="Mostrar no site"
            hint="desmarcado, o presente fica guardado só aqui"
            checked={form.active}
            onChange={(e) => mudar({ active: e.target.checked })}
          />
          <div className="campo">
            <span className="campo__rotulo">Foto</span>
            <div className="pr-foto" onDragOver={(e) => e.preventDefault()} onDrop={soltar}>
              <Miniatura
                image={form.image}
                titulo={form.title}
                categoria={form.category}
                tamanho="pequena"
              />
              <div className="pr-foto__texto">
                <strong>
                  {enviando
                    ? "Enviando…"
                    : form.image
                      ? "Foto enviada"
                      : "Solte a foto aqui ou escolha um arquivo"}
                </strong>
                <span className="sutil-p">JPG, PNG ou WebP até 2 MB.</span>
              </div>
              <label className="btn">
                {form.image ? "Trocar" : "Escolher foto"}
                <input
                  type="file"
                  className="so-leitor"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={enviando}
                  onChange={(e) => {
                    void receberFoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {form.image && (
                <button
                  type="button"
                  className="btn btn--perigo-texto"
                  onClick={() => {
                    mudar({ image: null });
                    setErroFoto(null);
                  }}
                >
                  Remover
                </button>
              )}
            </div>
            {erroFoto && (
              <span className="campo__erro" role="alert">
                {erroFoto}
              </span>
            )}
          </div>
          {gift && pedidos.length > 0 && (
            <section className="pr-pedidos" aria-label="Pedidos deste presente">
              <div className="pr-pedidos__cab">
                <span className="rotulo">Pedidos deste presente</span>
                <a href={hrefDe("pedidos")} onClick={onClose}>
                  {pedidos.length > 3
                    ? `Ver todos os ${pedidos.length} em Pedidos`
                    : "Ver todos em Pedidos"}
                </a>
              </div>
              <ul>
                {pedidos.slice(0, 3).map((o) => (
                  <li key={o.publicId}>
                    <span className="pr-pedidos__quem">
                      <strong>{o.buyerName}</strong>
                      <span className="sutil-p">
                        {codigoCurto(o.publicId)} · {formatDateTime(o.createdAt)}
                        {o.quantity > 1 ? ` · ${o.quantity} cotas` : ""}
                      </span>
                    </span>
                    <span className="num">{formatBRL(o.amountCents)}</span>
                    <Chip tom={TOM_STATUS[o.status]}>{ROTULO_STATUS[o.status]}</Chip>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <FormError message={erroGeral} />
        </div>

        <aside className="pr-previa" aria-label="Prévia">
          <div className="rotulo">Como aparece no site</div>
          {!form.active && (
            <div className="pr-previa__aviso">
              <Icon name="olho-fechado" size={16} />
              Oculto: os convidados não veem este presente agora.
            </div>
          )}
          <div className="pr-polaroid">
            <Miniatura
              image={form.image}
              titulo={form.title}
              categoria={form.category}
              tamanho="previa"
            />
            <div className="pr-polaroid__texto">
              <div className="rotulo">{nomeCategoria}</div>
              <div className="pr-polaroid__titulo">{form.title.trim() || "Nome do presente"}</div>
              <p>
                {form.description.trim() ||
                  "A descrição aparece aqui, do jeitinho que vocês escreverem."}
              </p>
              <div className="pr-polaroid__preco">{prevPreco}</div>
              <div className="sutil-p">{prevCotas}</div>
              <span className="pr-polaroid__botao">Presentear</span>
            </div>
          </div>
        </aside>
      </div>
    </Modal>
  );
}
