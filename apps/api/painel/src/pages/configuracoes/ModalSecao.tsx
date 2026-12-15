/*
 * Modal de edição de uma seção (#/configuracoes/:secao). Trabalha num rascunho (cópia das chaves
 * da seção); fechar com mudanças pergunta "Descartar alterações?"; salvar envia só as chaves da
 * seção (PUT /settings). Erro do servidor (ex.: categoria em uso, 422) aparece aqui dentro.
 */
import { parseSettings, type SettingsKey } from "@casamento/shared";
import { useState } from "react";
import { errorMessage, send } from "../../api.ts";
import { invalidar } from "../../data.ts";
import { ConfirmModal, FormError, Modal, useToast } from "../../ui/index.ts";
import { CamposDaSecao } from "./CamposDaSecao.tsx";
import {
  ehIgual,
  mensagemAmigavel,
  prepararRascunho,
  rascunhoDe,
  type Secao,
  type Valores,
} from "./secoes.ts";

export function ModalSecao({
  secao,
  valores,
  usoCategorias,
  onClose,
}: {
  secao: Secao;
  /** Valores salvos (GET /settings). */
  valores: Valores;
  usoCategorias: Record<string, number>;
  /** Fecha de vez (tira a seção do hash). */
  onClose: () => void;
}) {
  const toast = useToast();
  const [inicial] = useState(() => rascunhoDe(secao, valores));
  const [rascunho, setRascunho] = useState<Valores>(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [descartar, setDescartar] = useState(false);

  const sujo = !ehIgual(rascunho, inicial);
  const pedirFechar = () => {
    if (salvando) return;
    if (sujo) setDescartar(true);
    else onClose();
  };

  const set = (k: SettingsKey, v: unknown) => {
    setRascunho((r) => ({ ...r, [k]: v }));
    setErro(null);
  };

  async function salvar() {
    const subconjunto = prepararRascunho(secao, rascunho);
    const check = parseSettings(subconjunto);
    if (!check.ok) return setErro(mensagemAmigavel(check.message));
    setSalvando(true);
    setErro(null);
    try {
      await send("PUT", "/settings", { values: subconjunto });
      invalidar("settings", "dashboard");
      if (secao.keys.includes("gifts.categories")) invalidar("gifts");
      onClose();
      toast("Salvo. O site já foi atualizado.");
    } catch (e) {
      setErro(errorMessage(e));
      setSalvando(false);
    }
  }

  return (
    <>
      <Modal
        open
        onClose={pedirFechar}
        title={secao.titulo}
        description={secao.desc || undefined}
        size={secao.tamanho}
        className="cf-modal"
        onSubmit={() => void salvar()}
        footer={
          <>
            <button type="button" className="btn btn--fantasma" onClick={pedirFechar}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primario" disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </button>
          </>
        }
      >
        <CamposDaSecao id={secao.id} valores={rascunho} set={set} usoCategorias={usoCategorias} />
        <FormError message={erro} />
      </Modal>
      <ConfirmModal
        open={descartar}
        title="Descartar alterações?"
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        danger
        onCancel={() => setDescartar(false)}
        onConfirm={onClose}
      >
        Você mudou algo e ainda não salvou. Se descartar, o site continua como está.
      </ConfirmModal>
    </>
  );
}
