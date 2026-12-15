/*
 * Trocar senha (abre pelo menu lateral, pela folha "Conta" no celular e pelo hash antigo #/conta).
 * Mesma lógica de pages/Conta.tsx: Better Auth changePassword, mínimo de 10 caracteres.
 */
import { useState } from "react";
import { authClient, describeError } from "../auth-client.ts";
import { primeiroNome } from "../lib/texto.ts";
import { Checkbox, Field, FormError, Input } from "../ui/Field.tsx";
import { Modal } from "../ui/Modal.tsx";
import { useToast } from "../ui/Toast.tsx";

const MINIMO = 10;

function dica(nova: string): string {
  if (!nova) return `Pelo menos ${MINIMO} caracteres. Uma frase curta é ótima.`;
  if (nova.length < MINIMO) {
    const faltam = MINIMO - nova.length;
    return `Faltam ${faltam} ${faltam === 1 ? "caractere" : "caracteres"}.`;
  }
  return "Tamanho bom.";
}

export function ContaModal({
  open,
  onClose,
  nome,
}: {
  open: boolean;
  onClose: () => void;
  nome: string;
}) {
  const toast = useToast();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [sairOutros, setSairOutros] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  function fechar() {
    if (salvando) return;
    setAtual("");
    setNova("");
    setRepetir("");
    setSairOutros(true);
    setErro(null);
    onClose();
  }

  async function salvar() {
    setErro(null);
    if (!atual) return setErro("Digite a senha atual.");
    if (nova.length < MINIMO)
      return setErro(`A nova senha precisa ter pelo menos ${MINIMO} caracteres.`);
    if (nova !== repetir) return setErro("A repetição não é igual à nova senha.");
    if (nova === atual) return setErro("A nova senha precisa ser diferente da atual.");
    setSalvando(true);
    const { error } = await authClient.changePassword({
      currentPassword: atual,
      newPassword: nova,
      revokeOtherSessions: sairOutros,
    });
    setSalvando(false);
    if (error) return setErro(describeError(error));
    const outros = sairOutros;
    setAtual("");
    setNova("");
    setRepetir("");
    setErro(null);
    onClose();
    toast(
      outros
        ? "Senha alterada. Os outros dispositivos foram desconectados."
        : "Senha alterada. Tudo certo!",
    );
  }

  const quem = primeiroNome(nome);
  return (
    <Modal
      open={open}
      onClose={fechar}
      title="Trocar senha"
      description={`Conta de ${quem || "vocês"}. Use uma senha que só vocês dois saibam.`}
      className="janela--conta"
      onSubmit={() => void salvar()}
      footer={
        <>
          <button type="button" className="btn btn--fantasma" onClick={fechar} disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className="btn btn--primario" disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar nova senha"}
          </button>
        </>
      }
    >
      <Field label="Senha atual">
        <Input
          type="password"
          autoComplete="current-password"
          value={atual}
          onChange={(e) => setAtual(e.target.value)}
          data-autofocus
        />
      </Field>
      <Field label="Nova senha" hint={dica(nova)}>
        <Input
          type="password"
          autoComplete="new-password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
        />
      </Field>
      <Field label="Repita a nova senha">
        <Input
          type="password"
          autoComplete="new-password"
          value={repetir}
          onChange={(e) => setRepetir(e.target.value)}
        />
      </Field>
      <Checkbox
        label="Sair dos outros dispositivos"
        checked={sairOutros}
        onChange={(e) => setSairOutros(e.target.checked)}
      />
      <FormError message={erro} />
    </Modal>
  );
}
