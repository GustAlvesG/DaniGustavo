/*
 * Campos de formulário: rótulo acima (13px 500), controle de 40px, dica e erro ligados ao
 * controle por aria-describedby. O Field gera o id e entrega ao controle filho.
 */
import {
  cloneElement,
  isValidElement,
  useId,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

/** Atributos que o Field passa para o controle. */
export interface PropsDoControle {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

export function Field({
  label,
  hint,
  error,
  optional,
  hideLabel,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  /** Mensagem de erro do campo (vira aria-invalid no controle). */
  error?: ReactNode;
  /** Mostra "(opcional)" ao lado do rótulo. */
  optional?: boolean;
  /** Rótulo só para leitor de tela. */
  hideLabel?: boolean;
  className?: string;
  /** Um controle (Input, Select, Textarea...) ou uma função que recebe id/aria. */
  children: ReactElement<PropsDoControle> | ((props: PropsDoControle) => ReactNode);
}) {
  const id = useId();
  const dicaId = hint ? `${id}-dica` : undefined;
  const erroId = error ? `${id}-erro` : undefined;
  const describedBy = [dicaId, erroId].filter(Boolean).join(" ") || undefined;
  const props: PropsDoControle = {
    id,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(error ? { "aria-invalid": true as const } : {}),
  };
  const controle =
    typeof children === "function"
      ? children(props)
      : isValidElement(children)
        ? cloneElement(children, props)
        : children;
  return (
    <div className={`campo${className ? ` ${className}` : ""}`}>
      <label className={hideLabel ? "so-leitor" : "campo__rotulo"} htmlFor={id}>
        {label}
        {optional && <span className="campo__opcional"> (opcional)</span>}
      </label>
      {controle}
      {hint && (
        <span className="campo__dica" id={dicaId}>
          {hint}
        </span>
      )}
      {error && (
        <span className="campo__erro" id={erroId} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

const junta = (base: string, extra?: string) => (extra ? `${base} ${extra}` : base);

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={junta("ctl", className)} {...props} />;
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={junta("ctl", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={junta("ctl", className)} {...props} />;
}

/** Caixa de seleção com o texto ao lado; `hint` aparece em cinza depois do rótulo. */
export function Checkbox({
  label,
  hint,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label className={junta("marcar", className)}>
      <input type="checkbox" className="chk" {...props} />
      <span>
        {label}
        {hint && <span className="sutil"> · {hint}</span>}
      </span>
    </label>
  );
}

/** Mensagem de erro do formulário inteiro (fica acima do rodapé). */
export function FormError({ message }: { message: ReactNode | null | undefined }) {
  if (!message) return null;
  return (
    <div className="caixa caixa--erro" role="alert">
      {message}
    </div>
  );
}
