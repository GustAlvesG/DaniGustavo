/*
 * Modais que qualquer tela abre por useCasca().abrirModal(...) ou pelos hashes antigos
 * (redirecionarLegado). Um por vez; fechar volta para a tela onde a pessoa estava.
 */
import type { ModalGlobal } from "../router.ts";
import { ConviteFormModal } from "./ConviteFormModal.tsx";
import { ImportarModal } from "./ImportarModal.tsx";
import { LembretesModal } from "./LembretesModal.tsx";
import { ListasModal } from "./ListasModal.tsx";
import { QrModal } from "./QrModal.tsx";

export function ModaisGlobais({
  modal,
  onChange,
}: {
  modal: ModalGlobal | null;
  /** null fecha; outro valor troca (ex.: aba das listas). */
  onChange: (m: ModalGlobal | null) => void;
}) {
  const fechar = () => onChange(null);
  return (
    <>
      <ConviteFormModal
        open={modal?.tipo === "convite-novo" || modal?.tipo === "convite-editar"}
        id={modal?.tipo === "convite-editar" ? modal.id : null}
        onClose={fechar}
      />
      <ImportarModal open={modal?.tipo === "importar"} onClose={fechar} />
      <QrModal
        open={modal?.tipo === "qr"}
        ids={modal?.tipo === "qr" ? modal.ids : []}
        onClose={fechar}
      />
      <ListasModal
        open={modal?.tipo === "listas"}
        lista={modal?.tipo === "listas" ? modal.lista : "buffet"}
        onListaChange={(lista) => onChange({ tipo: "listas", lista })}
        onClose={fechar}
      />
      <LembretesModal open={modal?.tipo === "lembretes"} onClose={fechar} />
    </>
  );
}
