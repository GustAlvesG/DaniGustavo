/*
 * Casca do painel. Desktop: menu lateral marinho de 248px (monograma, contagem dos dias,
 * navegação com contadores, usuário com Trocar senha e Sair). Abaixo de 900px: barra inferior
 * fixa (Início, Convites, Menu, Conta); Menu e Conta abrem folhas inferiores.
 * Também cuida da busca global (Ctrl/Cmd+K) e do modal de troca de senha.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useDados } from "../data.ts";
import { formatDate } from "../format.ts";
import { diasCorridos } from "../lib/datas.ts";
import { inicial } from "../lib/texto.ts";
import { hrefDe, ROTULO_TELA, TELAS, type ModalGlobal, type Rota, type Tela } from "../router.ts";
import { Icon, type IconName } from "../ui/Icon.tsx";
import { useDialogo } from "../ui/Modal.tsx";
import { CommandPalette, type AcaoRapida } from "./CommandPalette.tsx";
import { ContaModal } from "./ContaModal.tsx";
import { Casca, type ContextoCasca, type Usuario } from "./contexto.ts";

const ICONE: Record<Tela, IconName> = {
  inicio: "inicio",
  convites: "convites",
  presentes: "presentes",
  pedidos: "pedidos",
  recados: "recados",
  configuracoes: "configuracoes",
};

interface Contador {
  n: number;
  /** Texto para leitor de tela ("62 convidados"). */
  aria: string;
  /** Pede atenção (recados aguardando moderação). */
  destaque?: boolean;
}

function useContadores(): Partial<Record<Tela, Contador>> {
  const { data } = useDados("dashboard");
  if (!data) return {};
  const c: Partial<Record<Tela, Contador>> = {};
  if (data.guests.total)
    c.convites = { n: data.guests.total, aria: `${data.guests.total} convidados` };
  if (data.money.pendingOrders)
    c.pedidos = {
      n: data.money.pendingOrders,
      aria: `${data.money.pendingOrders} aguardando pagamento`,
    };
  if (data.pendingMessages)
    c.recados = {
      n: data.pendingMessages,
      aria: `${data.pendingMessages} aguardando moderação`,
      destaque: true,
    };
  return c;
}

/** "116 dias" / "para 10 de abril de 2027" a partir de settings."wedding.datetime". */
function useContagem(): { dias: string; data: string } | null {
  const { data } = useDados("settings");
  const iso = data?.values["wedding.datetime"];
  if (typeof iso !== "string") return null;
  const d = diasCorridos(iso);
  const quando = formatDate(iso);
  if (d > 1) return { dias: `${d} dias`, data: `para ${quando}` };
  if (d === 1) return { dias: "1 dia", data: `para ${quando}` };
  if (d === 0) return { dias: "É hoje!", data: quando };
  return { dias: "Casados!", data: `desde ${quando}` };
}

export function Shell({
  usuario,
  rota,
  acoes,
  onModal,
  onSair,
  children,
}: {
  usuario: Usuario;
  rota: Rota;
  /** Ações rápidas da busca global (Novo convite, Novo presente...). */
  acoes: readonly AcaoRapida[];
  onModal: (m: ModalGlobal) => void;
  onSair: () => Promise<void>;
  children: ReactNode;
}) {
  const [busca, setBusca] = useState(false);
  const [conta, setConta] = useState(false);
  const [folha, setFolha] = useState<"secoes" | "conta" | null>(null);
  const contadores = useContadores();
  const contagem = useContagem();
  const principal = useRef<HTMLElement>(null);

  // Ctrl/Cmd+K abre a busca de qualquer lugar (inclusive com foco num campo).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFolha(null);
        setBusca(true);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);

  // Trocar de tela fecha as folhas do celular.
  useEffect(() => {
    setFolha(null);
  }, [rota.tela]);

  const abrirConta = useCallback(() => {
    setFolha(null);
    setConta(true);
  }, []);
  const ctx = useMemo<ContextoCasca>(
    () => ({
      usuario,
      abrirBusca: () => setBusca(true),
      abrirConta,
      abrirModal: onModal,
      sair: onSair,
    }),
    [usuario, abrirConta, onModal, onSair],
  );

  const tela = rota.tela;

  return (
    <Casca.Provider value={ctx}>
      <div className="casca">
        <button type="button" className="casca__pular" onClick={() => principal.current?.focus()}>
          Pular para o conteúdo
        </button>

        <aside className="lateral" aria-label="Menu do painel">
          <a className="marca-painel" href="#/" aria-label="Painel dos noivos, início">
            <span className="marca-painel__mono" aria-hidden="true">
              D &amp; G
            </span>
            <span className="marca-painel__rotulo" aria-hidden="true">
              Painel dos noivos
            </span>
          </a>
          {contagem && (
            <div className="contagem">
              <div className="contagem__dias">{contagem.dias}</div>
              <div className="contagem__data">{contagem.data}</div>
            </div>
          )}
          <nav className="nav-lateral" aria-label="Seções do painel">
            {TELAS.map((t) => {
              const c = contadores[t];
              const atual = tela === t;
              return (
                <a
                  key={t}
                  className="nav-lateral__item"
                  href={hrefDe(t)}
                  aria-current={atual ? "page" : undefined}
                >
                  <Icon name={ICONE[t]} />
                  <span className="nav-lateral__rotulo">{ROTULO_TELA[t]}</span>
                  {c ? (
                    <span
                      className={`nav-lateral__conta${c.destaque ? " nav-lateral__conta--destaque" : ""}`}
                      aria-label={c.aria}
                    >
                      {c.n}
                    </span>
                  ) : (
                    atual && <span className="nav-lateral__ponto" aria-hidden="true" />
                  )}
                </a>
              );
            })}
          </nav>
          <div className="usuario">
            <span className="avatar" aria-hidden="true">
              {inicial(usuario.name)}
            </span>
            <div className="usuario__dados">
              <div className="usuario__nome" title={usuario.email}>
                {usuario.name}
              </div>
              <button type="button" className="usuario__senha" onClick={abrirConta}>
                Trocar senha
              </button>
            </div>
            <button
              type="button"
              className="usuario__sair"
              aria-label="Sair do painel"
              onClick={() => void onSair()}
            >
              <Icon name="sair" />
            </button>
          </div>
        </aside>

        <main className="casca__conteudo" id="conteudo" tabIndex={-1} ref={principal}>
          <div className="casca__miolo">{children}</div>
        </main>

        <nav className="barra-inf" aria-label="Navegação principal">
          <a
            className="barra-inf__item"
            href={hrefDe("inicio")}
            aria-current={tela === "inicio" ? "page" : undefined}
          >
            <span className="barra-inf__icone">
              <Icon name="inicio" />
            </span>
            Início
          </a>
          <a
            className="barra-inf__item"
            href={hrefDe("convites")}
            aria-current={tela === "convites" ? "page" : undefined}
          >
            <span className="barra-inf__icone">
              <Icon name="convites" />
            </span>
            Convites
          </a>
          <button
            type="button"
            className={`barra-inf__item${
              folha === null && tela && !["inicio", "convites"].includes(tela)
                ? " barra-inf__item--ativo"
                : ""
            }`}
            aria-haspopup="dialog"
            aria-expanded={folha === "secoes"}
            onClick={() => setFolha(folha === "secoes" ? null : "secoes")}
          >
            <span className="barra-inf__icone">
              <Icon name={folha === "secoes" ? "fechar" : "menu"} />
              {contadores.recados && <span className="barra-inf__ponto" aria-hidden="true" />}
            </span>
            Menu
          </button>
          <button
            type="button"
            className="barra-inf__item"
            aria-haspopup="dialog"
            aria-expanded={folha === "conta"}
            onClick={() => setFolha(folha === "conta" ? null : "conta")}
          >
            <span className="barra-inf__icone">
              <Icon name="conta" />
            </span>
            Conta
          </button>
        </nav>

        <Folha aberta={folha === "secoes"} titulo="Seções" onClose={() => setFolha(null)}>
          <ul className="secoes">
            {TELAS.map((t) => {
              const c = contadores[t];
              return (
                <li key={t}>
                  <a
                    className={`secoes__bloco secoes__bloco--${t}`}
                    href={hrefDe(t)}
                    aria-current={tela === t ? "page" : undefined}
                    onClick={() => setFolha(null)}
                  >
                    <Icon name={ICONE[t]} />
                    {ROTULO_TELA[t]}
                    {c && (
                      <span className="secoes__conta" aria-label={c.aria}>
                        {c.n}
                      </span>
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </Folha>

        <Folha aberta={folha === "conta"} titulo="Conta" onClose={() => setFolha(null)}>
          <div className="conta-folha">
            <div className="conta-folha__pessoa">
              <span className="avatar" aria-hidden="true">
                {inicial(usuario.name)}
              </span>
              <div>
                <div className="conta-folha__nome">{usuario.name}</div>
                <div className="sutil-p">{usuario.email}</div>
              </div>
            </div>
            {contagem && (
              <div className="conta-folha__contagem">
                <div className="contagem__dias">{contagem.dias}</div>
                <div className="contagem__data">{contagem.data}</div>
              </div>
            )}
            <button type="button" className="btn btn--bloco" onClick={abrirConta}>
              <Icon name="cadeado" />
              Trocar senha
            </button>
            <button
              type="button"
              className="btn btn--perigo-texto btn--bloco"
              onClick={() => void onSair()}
            >
              <Icon name="sair" />
              Sair do painel
            </button>
          </div>
        </Folha>

        <CommandPalette open={busca} onClose={() => setBusca(false)} acoes={acoes} />
        <ContaModal open={conta} onClose={() => setConta(false)} nome={usuario.name} />
      </div>
    </Casca.Provider>
  );
}

/** Folha inferior (celular): <dialog> preso embaixo, cantos arredondados em cima, título e ×. */
function Folha({
  aberta,
  titulo,
  onClose,
  children,
}: {
  aberta: boolean;
  titulo: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const handlers = useDialogo(ref, aberta, onClose);
  return (
    <dialog ref={ref} className="folha" aria-label={titulo} {...handlers}>
      {aberta && (
        <>
          <div className="folha__cab">
            <span className="rotulo">{titulo}</span>
            <button type="button" className="folha__fechar" aria-label="Fechar" onClick={onClose}>
              <Icon name="fechar" />
            </button>
          </div>
          <div className="folha__corpo">{children}</div>
        </>
      )}
    </dialog>
  );
}
