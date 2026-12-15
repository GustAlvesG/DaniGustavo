/*
 * Importar planilha de convidados (modal 820px) em 3 etapas: enviar arquivo → conferir → pronto.
 * Nada é gravado antes da conferência: POST /invitations/import/preview lê o arquivo e devolve a
 * prévia validada; POST /invitations/import grava (o servidor recusa se houver erros).
 */
import {
  IMPORT_COLUMNS,
  IMPORT_MAX_BYTES,
  type ImportPreview,
  type ImportResult,
} from "@casamento/shared";
import { useEffect, useState, type DragEvent } from "react";
import { api, errorMessage } from "../api.ts";
import { invalidar } from "../data.ts";
import { useCasca } from "../shell/contexto.ts";
import { Chip, FormError, Icon, Modal, type Tom } from "../ui/index.ts";
import { agruparPorConvite, type SituacaoLinha } from "../pages/convites/importacao.ts";
import "../pages/convites/convites.css";

type Etapa = 1 | 2 | 3;

const ROTULO_SITUACAO: Record<SituacaoLinha, [string, Tom]> = {
  ok: ["Pronto", "ok"],
  aviso: ["Pronto com aviso", "aviso"],
  existe: ["Já existe", "neutro"],
  erro: ["Com erro", "erro"],
};

const FILTROS: readonly [SituacaoLinha | "todos", string][] = [
  ["todos", "Todos"],
  ["ok", "Prontos"],
  ["aviso", "Com aviso"],
  ["existe", "Já existem"],
  ["erro", "Com erro"],
];

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function ImportarModal({
  open,
  onClose,
  onImported,
  onAbrirQr,
}: {
  open: boolean;
  onClose: () => void;
  /** Chamado depois de importar (com quantos convites entraram e os ids). */
  onImported?: (convites: number, ids: number[]) => void;
  /** "Gerar QR codes destes convites"; sem a prop, abre o modal global de QR. */
  onAbrirQr?: (ids: number[]) => void;
}) {
  const { abrirModal } = useCasca();
  const [etapa, setEtapa] = useState<Etapa>(1);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<ImportPreview | null>(null);
  const [resultado, setResultado] = useState<ImportResult | null>(null);
  const [ocupado, setOcupado] = useState<null | "lendo" | "importando">(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<SituacaoLinha | "todos">("todos");
  const [arrastando, setArrastando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEtapa(1);
    setArquivo(null);
    setPrevia(null);
    setResultado(null);
    setErro(null);
    setFiltro("todos");
  }, [open]);

  const enviar = <T,>(caminho: string, f: File) => {
    const form = new FormData();
    form.append("file", f);
    return api<T>(`/invitations/import${caminho}`, { method: "POST", body: form });
  };

  async function escolher(f: File | undefined) {
    if (!f) return;
    setArquivo(f);
    setPrevia(null);
    setErro(null);
    if (!/\.(csv|xlsx)$/i.test(f.name)) {
      setErro("Escolha um arquivo CSV ou XLSX. Planilha .xls antiga não é aceita.");
      return;
    }
    if (f.size > IMPORT_MAX_BYTES) {
      setErro("O arquivo passa de 2 MB. Divida a planilha em duas.");
      return;
    }
    setOcupado("lendo");
    try {
      const p = (await enviar<{ preview: ImportPreview }>("/preview", f)).preview;
      setPrevia(p);
      if (p.fileError) setErro(p.fileError);
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setOcupado(null);
    }
  }

  async function importar() {
    if (!arquivo) return;
    setOcupado("importando");
    setErro(null);
    try {
      const r = (await enviar<{ result: ImportResult }>("", arquivo)).result;
      setResultado(r);
      setEtapa(3);
      invalidar("invitations", "dashboard", "activity");
      onImported?.(r.created.invitations, r.ids);
    } catch (e) {
      setErro(errorMessage(e));
    } finally {
      setOcupado(null);
    }
  }

  const soltar = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setArrastando(false);
    void escolher(e.dataTransfer.files[0]);
  };

  const grupos = previa ? agruparPorConvite(previa.rows) : [];
  const visiveis = grupos.filter((g) => filtro === "todos" || g.situacao === filtro);
  const pronta = Boolean(previa && !previa.fileError);
  const podeImportar =
    !!previa && !previa.fileError && previa.errorCount === 0 && previa.toCreate.invitations > 0;
  const nErro = grupos.filter((g) => g.situacao === "erro").length;
  const nExiste = grupos.filter((g) => g.situacao === "existe").length;
  const nProntos = grupos.length - nErro - nExiste;

  const qr = (ids: number[]) => {
    if (onAbrirQr) onAbrirQr(ids);
    else abrirModal({ tipo: "qr", ids });
  };

  return (
    <Modal
      open={open}
      onClose={ocupado ? () => {} : onClose}
      size="gg"
      title="Importar planilha"
      description="Traga a lista toda de uma vez. Nada é criado antes de vocês conferirem."
      footer={
        <>
          {etapa === 2 && (
            <button
              type="button"
              className="btn btn--fantasma cv-rodape-esq"
              onClick={() => setEtapa(1)}
              disabled={ocupado !== null}
            >
              Voltar
            </button>
          )}
          {etapa < 3 && (
            <button
              type="button"
              className="btn btn--fantasma"
              onClick={onClose}
              disabled={ocupado !== null}
            >
              Cancelar
            </button>
          )}
          {etapa === 1 && (
            <button
              type="button"
              className="btn btn--primario"
              disabled={!pronta || ocupado !== null}
              onClick={() => (pronta ? setEtapa(2) : setErro("Escolha um arquivo CSV ou XLSX."))}
            >
              Continuar
            </button>
          )}
          {etapa === 2 && (
            <button
              type="button"
              className="btn btn--primario"
              disabled={!podeImportar || ocupado !== null}
              onClick={() => void importar()}
            >
              {ocupado === "importando"
                ? "Importando…"
                : podeImportar
                  ? `Importar ${plural(previa!.toCreate.invitations, "convite", "convites")}`
                  : "Importar"}
            </button>
          )}
          {etapa === 3 && (
            <>
              {resultado && resultado.ids.length > 0 && (
                <button type="button" className="btn" onClick={() => qr(resultado.ids)}>
                  Gerar QR codes destes convites
                </button>
              )}
              <button type="button" className="btn btn--primario" onClick={onClose}>
                Concluir
              </button>
            </>
          )}
        </>
      }
    >
      <ol className="cv-etapas" aria-label="Etapas">
        {["Enviar arquivo", "Conferir", "Pronto"].map((t, i) => {
          const n = (i + 1) as Etapa;
          const estado = etapa === n ? "atual" : etapa > n ? "feita" : "futura";
          return (
            <li
              key={t}
              className={`cv-etapa cv-etapa--${estado}`}
              aria-current={etapa === n ? "step" : undefined}
            >
              <span className="cv-etapa__n">
                {estado === "feita" ? <Icon name="check" size={14} /> : n}
              </span>
              {t}
            </li>
          );
        })}
      </ol>

      {etapa === 1 && (
        <>
          <label
            className={`cv-soltar${previa && !previa.fileError ? " cv-soltar--ok" : ""}${arrastando ? " cv-soltar--sobre" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={soltar}
          >
            <input
              type="file"
              className="so-leitor"
              accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={ocupado !== null}
              onChange={(e) => {
                void escolher(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <Icon name="enviar" size={20} />
            <span className="cv-soltar__titulo">
              {ocupado === "lendo"
                ? "Lendo a planilha…"
                : arquivo
                  ? arquivo.name
                  : "Solte o arquivo aqui ou clique para escolher"}
            </span>
            <span className="sutil-p">
              {previa && !previa.fileError
                ? `${plural(grupos.length, "convite", "convites")} e ${plural(previa.rows.length, "convidado", "convidados")} encontrados. Clique para trocar.`
                : "CSV ou XLSX, até 2 MB"}
            </span>
          </label>
          <FormError message={erro} />
          <div className="cv-entre">
            <span className="rotulo">Colunas esperadas</span>
            <span className="cv-modelos">
              Baixar modelo:{" "}
              <a href="/api/admin/invitations/import/modelo.xlsx" download>
                XLSX
              </a>{" "}
              ·{" "}
              <a href="/api/admin/invitations/import/modelo.csv" download>
                CSV
              </a>
            </span>
          </div>
          <div className="cv-caixa cv-rola">
            <table className="tabela">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "24%" }}>
                    Coluna
                  </th>
                  <th scope="col">O que preencher</th>
                </tr>
              </thead>
              <tbody>
                {IMPORT_COLUMNS.map((c) => (
                  <tr key={c.key}>
                    <td>
                      <code>{c.key}</code>
                      {c.required && <span className="sutil-p"> (obrigatória)</span>}
                    </td>
                    <td className="sutil">{c.help}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sutil-p cv-sem-margem">
            Uma linha por convidado; linhas com o mesmo convite viram um convite só. Convite com
            nome igual a um que já está no painel fica de fora, então dá para reimportar a mesma
            planilha sem duplicar. Do Excel ou do Google Planilhas, salve como .xlsx ou .csv.
          </p>
        </>
      )}

      {etapa === 2 && previa && (
        <>
          <p className="cv-sem-margem">
            Encontramos{" "}
            <strong className="cv-peso">{plural(grupos.length, "convite", "convites")}</strong> no
            arquivo.{" "}
            <strong className="cv-peso">
              {nProntos === 1 ? "1 está pronto" : `${nProntos} estão prontos`}
            </strong>
            {nExiste > 0 &&
              `; ${plural(nExiste, "já existe e fica", "já existem e ficam")} de fora`}
            {nErro > 0 && `; ${plural(nErro, "tem erros", "têm erros")}`}.
          </p>
          {previa.errorCount > 0 && (
            <div className="caixa caixa--erro" role="alert">
              A planilha tem {plural(previa.errorCount, "erro", "erros")}. Corrija na planilha,
              salve e envie de novo: nada é importado enquanto houver erro.
            </div>
          )}
          {previa.warnings.length > 0 && (
            <div className="caixa caixa--info">
              <ul className="cv-lista-simples">
                {previa.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="cv-chips-filtro" role="group" aria-label="Filtrar por situação">
            {FILTROS.map(([v, rotulo]) => (
              <button
                key={v}
                type="button"
                className="cv-chip-filtro"
                aria-pressed={filtro === v}
                onClick={() => setFiltro(v)}
              >
                {rotulo}{" "}
                {v === "todos" ? grupos.length : grupos.filter((g) => g.situacao === v).length}
              </button>
            ))}
          </div>
          <div className="cv-caixa cv-rola">
            <table className="tabela" style={{ minWidth: 600 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "30%" }}>
                    Convite
                  </th>
                  <th scope="col" style={{ width: "12%" }}>
                    Pessoas
                  </th>
                  <th scope="col" style={{ width: "22%" }}>
                    Situação
                  </th>
                  <th scope="col">Observação</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((g) => (
                  <tr key={g.convite}>
                    <td className="cv-peso">{g.convite}</td>
                    <td className="num">{g.pessoas}</td>
                    <td>
                      <Chip tom={ROTULO_SITUACAO[g.situacao][1]}>
                        {ROTULO_SITUACAO[g.situacao][0]}
                      </Chip>
                    </td>
                    <td className="sutil">{g.obs || "—"}</td>
                  </tr>
                ))}
                {!visiveis.length && (
                  <tr>
                    <td colSpan={4} className="sutil">
                      Nenhum convite nesta situação.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <FormError message={erro} />
        </>
      )}

      {etapa === 3 && resultado && (
        <div className="cv-pronto">
          <span className="cv-pronto__icone">
            <Icon name="check" size={20} />
          </span>
          <div className="cv-pronto__titulo">
            {plural(resultado.created.invitations, "convite criado", "convites criados")}
          </div>
          <p className="sutil">
            São {plural(resultado.created.guests, "convidado", "convidados")} a mais na lista.
            {resultado.skipped.invitations > 0 &&
              ` ${plural(resultado.skipped.invitations, "convite já existia e ficou", "convites já existiam e ficaram")} de fora.`}
          </p>
        </div>
      )}
    </Modal>
  );
}
