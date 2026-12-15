import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

/**
 * Estado vazio caloroso: "Nenhum convite com esses filtros." + texto + ação (ex.: Limpar filtros).
 * `solto` tira a caixa branca (para usar dentro de cartões e gavetas).
 */
export function EmptyState({
  title,
  text,
  icon,
  action,
  solto,
}: {
  title: ReactNode;
  text?: ReactNode;
  icon?: IconName;
  /** Botão pronto ou { rótulo, ao clicar } (vira botão secundário). */
  action?: ReactNode | { label: string; onClick: () => void };
  solto?: boolean;
}) {
  const acao =
    action && typeof action === "object" && "label" in action && "onClick" in action ? (
      <button type="button" className="btn" onClick={action.onClick}>
        {action.label}
      </button>
    ) : (
      action
    );
  return (
    <div className={`vazio${solto ? " vazio--solto" : ""}`}>
      {icon && (
        <span className="vazio__icone">
          <Icon name={icon} size={40} />
        </span>
      )}
      <div className="vazio__titulo">{title}</div>
      {text && <p className="vazio__texto">{text}</p>}
      {acao}
    </div>
  );
}

/** "Carregando…" com rodinha (role=status). */
export function Carregando({ label = "Carregando…" }: { label?: string }) {
  return (
    <p className="carregando" role="status">
      <span className="carregando__roda" aria-hidden="true" />
      {label}
    </p>
  );
}

/** Erro ao buscar dados, com "Tentar de novo". */
export function ErroCarga({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="caixa caixa--erro linha-flex" role="alert">
      <span style={{ flex: 1 }}>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn--pequeno" onClick={onRetry}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}
