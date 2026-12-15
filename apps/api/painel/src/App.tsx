import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { SESSION_EXPIRED } from "./api.ts";
import { authClient, describeError } from "./auth-client.ts";
import { limparTudo } from "./data.ts";
import { ModaisGlobais } from "./modals/ModaisGlobais.tsx";
import { TelaConfiguracoes } from "./pages/configuracoes/TelaConfiguracoes.tsx";
import { TelaConvites } from "./pages/convites/TelaConvites.tsx";
import { TelaInicio } from "./pages/inicio/TelaInicio.tsx";
import { TelaPedidos } from "./pages/pedidos/TelaPedidos.tsx";
import { TelaPresentes } from "./pages/presentes/TelaPresentes.tsx";
import { TelaRecados } from "./pages/recados/TelaRecados.tsx";
import {
  caminhoDe,
  chaveDeRolagem,
  navegar,
  redirecionarLegado,
  useRota,
  type ModalGlobal,
  type Rota,
} from "./router.ts";
import type { AcaoRapida } from "./shell/CommandPalette.tsx";
import { useCasca } from "./shell/contexto.ts";
import { Shell } from "./shell/Shell.tsx";
import { TopBar } from "./shell/TopBar.tsx";
import { Carregando, EmptyState, Field, FormError, Input } from "./ui/index.ts";
import { ToastProvider } from "./ui/Toast.tsx";

/** Cada tela traz a própria barra superior (trilha, título, ações). */
function TelaAtual({ rota }: { rota: Rota }) {
  switch (rota.tela) {
    case "inicio":
      return <TelaInicio />;
    case "convites":
      return <TelaConvites />;
    case "presentes":
      return <TelaPresentes />;
    case "pedidos":
      return <TelaPedidos />;
    case "recados":
      return <TelaRecados />;
    case "configuracoes":
      return <TelaConfiguracoes />;
    case null:
      return (
        <>
          <TopBar titulo="Página não encontrada" />
          <EmptyState
            icon="buscar"
            title="Esse endereço não existe no painel."
            text="Pode ter sido um link antigo. Volte ao início e siga pelo menu."
            action={
              <a className="btn" href="#/">
                Voltar ao início
              </a>
            }
          />
        </>
      );
  }
}

/* ------------------------------------------------------------------------ */
/* Painel logado                                                             */
/* ------------------------------------------------------------------------ */

function Painel({ usuario }: { usuario: { name: string; email: string } }) {
  const rota = useRota();
  const [modal, setModal] = useState<ModalGlobal | null>(null);

  // Só a troca de tela volta ao topo; abrir/fechar gaveta mantém a posição da lista.
  const chave = chaveDeRolagem(rota);
  // Chaves no corpo: no Chrome novo o scrollTo devolve uma Promise, e o React trataria o valor
  // devolvido pelo efeito como função de limpeza.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [chave]);

  // Hashes antigos (#/convites/novo, /importar, /qr, /listas, #/lembretes, #/conta) viram a tela
  // nova + o modal equivalente.
  useEffect(() => {
    const r = redirecionarLegado(rota.caminho);
    if (!r) return;
    navegar(r.caminho, { substituir: true });
    setModal(r.modal);
  }, [rota.caminho]);

  const abrirModal = useCallback((m: ModalGlobal) => setModal(m), []);

  const sair = useCallback(async () => {
    await authClient.signOut();
    limparTudo();
    navegar("/", { substituir: true });
  }, []);

  const acoes = useMemo<AcaoRapida[]>(
    () => [
      {
        id: "novo-convite",
        label: "Novo convite",
        executar: () => abrirModal({ tipo: "convite-novo" }),
      },
      {
        id: "novo-presente",
        label: "Novo presente",
        executar: () => navegar(caminhoDe("presentes", "novo")),
      },
      {
        id: "lembretes",
        label: "Enviar lembretes",
        executar: () => abrirModal({ tipo: "lembretes" }),
      },
      {
        id: "exportar",
        label: "Exportar convidados (planilha)",
        executar: () => window.location.assign("/api/admin/invitations/export.csv?status=all"),
      },
    ],
    [abrirModal],
  );

  return (
    <Shell usuario={usuario} rota={rota} acoes={acoes} onModal={abrirModal} onSair={sair}>
      <TelaAtual rota={rota} />
      <ModaisGlobais modal={modal?.tipo === "conta" ? null : modal} onChange={(m) => setModal(m)} />
      {modal?.tipo === "conta" && <AbrirConta onDone={() => setModal(null)} />}
    </Shell>
  );
}

/** Pedido de abrir a conta (modal da casca) vindo de abrirModal({ tipo: "conta" }) ou #/conta. */
function AbrirConta({ onDone }: { onDone: () => void }) {
  const { abrirConta } = useCasca();
  useEffect(() => {
    abrirConta();
    onDone();
  }, [abrirConta, onDone]);
  return null;
}

/* ------------------------------------------------------------------------ */
/* App                                                                       */
/* ------------------------------------------------------------------------ */

export function App() {
  const { data, isPending, refetch } = authClient.useSession();
  // O Better Auth refaz a busca da sessão após o login; o "Carregando…" só na primeira carga.
  const [loaded, setLoaded] = useState(false);
  if (!isPending && !loaded) setLoaded(true);

  useEffect(() => {
    const on = () => void refetch();
    window.addEventListener(SESSION_EXPIRED, on);
    return () => window.removeEventListener(SESSION_EXPIRED, on);
  }, [refetch]);

  if (!loaded) {
    return (
      <main className="entrada">
        <Carregando label="Abrindo o painel…" />
      </main>
    );
  }

  return data ? (
    <ToastProvider>
      <Painel usuario={data.user} />
    </ToastProvider>
  ) : (
    <Login />
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (error) setError(describeError(error));
  }

  return (
    <main className="entrada">
      <section className="entrada__cartao cartao" aria-labelledby="entrada-titulo">
        <div className="entrada__marca" aria-hidden="true">
          D &amp; G
        </div>
        <h1 className="titulo-pagina" id="entrada-titulo">
          Entrar no painel
        </h1>
        <p className="sutil">Acesso só para os noivos.</p>
        <form onSubmit={onSubmit} className="pilha">
          <Field label="E-mail">
            <Input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Senha">
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <FormError message={error} />
          <button className="btn btn--primario btn--bloco" type="submit" disabled={busy}>
            {busy ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </section>
    </main>
  );
}
