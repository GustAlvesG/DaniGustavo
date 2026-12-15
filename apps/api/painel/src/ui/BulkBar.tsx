/*
 * Barra de ações em lote: aparece fixa embaixo quando há itens selecionados
 * ("3 selecionados · Marcar como enviados · Exportar · Excluir · Cancelar").
 */

export interface AcaoLote {
  label: string;
  onClick: () => void;
  perigo?: boolean;
  disabled?: boolean;
}

export function BulkBar({
  count,
  actions,
  onCancel,
  label = "Ações com os itens selecionados",
  texto,
}: {
  count: number;
  actions: readonly AcaoLote[];
  onCancel: () => void;
  label?: string;
  /** Troca "3 selecionados" (ex.: "3 convites selecionados"). */
  texto?: string;
}) {
  if (count <= 0) return null;
  return (
    <div className="lote" role="region" aria-label={label}>
      <span className="lote__texto" role="status">
        {texto ?? `${count} ${count === 1 ? "selecionado" : "selecionados"}`}
      </span>
      {actions.map((a) => (
        <button
          key={a.label}
          type="button"
          className={`lote__acao${a.perigo ? " lote__acao--perigo" : ""}`}
          onClick={a.onClick}
          disabled={a.disabled}
        >
          {a.label}
        </button>
      ))}
      <button type="button" className="lote__acao lote__acao--cancelar" onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}
