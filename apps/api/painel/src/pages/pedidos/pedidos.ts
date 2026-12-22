/*
 * Regras da tela Pedidos (puras, testadas em pedidos.test.ts): filtros extras, ordem da tabela,
 * total filtrado, linha do tempo da gaveta e exportação em planilha. Dinheiro em centavos.
 */
import {
  cardFeeCents,
  type AdminOrder,
  type AdminOrderDetail,
  type MessageState,
  type OrderStatus,
} from "@casamento/shared";
import { formatBRL, formatDateTime, parseBRL } from "../../format.ts";
import { diaLocal, numeroDia } from "../../lib/datas.ts";
import { ordenar, type Direcao, type Ordem } from "../../lib/ordenar.ts";
import { ROTULO_METODO, ROTULO_STATUS, rotuloForma, type Tom } from "../../lib/pedidos.ts";

export type Periodo = "tudo" | "7" | "30" | "datas";

export interface FiltrosPedido {
  pix: boolean;
  card: boolean;
  periodo: Periodo;
  /** "AAAA-MM-DD" (campo de data). */
  de: string;
  ate: string;
  /** Texto digitado em reais ("150,00"). */
  min: string;
  max: string;
  recado: boolean;
}

export const FILTROS_PEDIDO_VAZIOS: FiltrosPedido = {
  pix: false,
  card: false,
  periodo: "tudo",
  de: "",
  ate: "",
  min: "",
  max: "",
  recado: false,
};

type PedidoFiltravel = Pick<AdminOrder, "method" | "createdAt" | "totalCents" | "message">;

/** Dia do pedido (fuso de Brasília) como "AAAA-MM-DD". */
const diaDoPedido = (p: Pick<AdminOrder, "createdAt">) => diaLocal(new Date(p.createdAt));

export function passaFiltros(
  p: PedidoFiltravel,
  f: FiltrosPedido,
  hoje: Date = new Date(),
): boolean {
  if ((f.pix || f.card) && !((f.pix && p.method === "pix") || (f.card && p.method === "card"))) {
    return false;
  }
  const dia = diaDoPedido(p);
  if (f.periodo === "7" || f.periodo === "30") {
    const n = Number(f.periodo);
    if (numeroDia(dia) < numeroDia(diaLocal(hoje)) - (n - 1)) return false;
  }
  if (f.periodo === "datas") {
    if (f.de && dia < f.de) return false;
    if (f.ate && dia > f.ate) return false;
  }
  const min = f.min.trim() ? parseBRL(f.min) : null;
  const max = f.max.trim() ? parseBRL(f.max) : null;
  if (min !== null && p.totalCents < min) return false;
  if (max !== null && p.totalCents > max) return false;
  if (f.recado && !p.message) return false;
  return true;
}

export function contarFiltros(f: FiltrosPedido): number {
  let n = 0;
  if (f.pix || f.card) n++;
  if (f.periodo === "7" || f.periodo === "30" || (f.periodo === "datas" && (f.de || f.ate))) n++;
  if (parseBRL(f.min) !== null || parseBRL(f.max) !== null) n++;
  if (f.recado) n++;
  return n;
}

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export interface PilulaPedido {
  chave: string;
  rotulo: string;
  /** Campos que voltam ao valor vazio ao remover. */
  limpa: Partial<FiltrosPedido>;
}

export function pilulasDe(f: FiltrosPedido): PilulaPedido[] {
  const out: PilulaPedido[] = [];
  if (f.pix || f.card) {
    const t = f.pix && f.card ? "Pix ou cartão" : f.pix ? "Pix" : "Cartão";
    out.push({ chave: "forma", rotulo: `Forma: ${t}`, limpa: { pix: false, card: false } });
  }
  if (f.periodo === "7") {
    out.push({ chave: "periodo", rotulo: "Últimos 7 dias", limpa: { periodo: "tudo" } });
  } else if (f.periodo === "30") {
    out.push({ chave: "periodo", rotulo: "Últimos 30 dias", limpa: { periodo: "tudo" } });
  } else if (f.periodo === "datas" && (f.de || f.ate)) {
    const t =
      f.de && f.ate
        ? `De ${ddmm(f.de)} a ${ddmm(f.ate)}`
        : f.de
          ? `A partir de ${ddmm(f.de)}`
          : `Até ${ddmm(f.ate)}`;
    out.push({ chave: "periodo", rotulo: t, limpa: { periodo: "tudo", de: "", ate: "" } });
  }
  const min = f.min.trim() ? parseBRL(f.min) : null;
  const max = f.max.trim() ? parseBRL(f.max) : null;
  if (min !== null || max !== null) {
    const t =
      min !== null && max !== null
        ? `Valor: ${formatBRL(min)} a ${formatBRL(max)}`
        : min !== null
          ? `Valor: a partir de ${formatBRL(min)}`
          : `Valor: até ${formatBRL(max!)}`;
    out.push({ chave: "valor", rotulo: t, limpa: { min: "", max: "" } });
  }
  if (f.recado) out.push({ chave: "recado", rotulo: "Com recado", limpa: { recado: false } });
  return out;
}

export type ChaveOrdem = "data" | "nome" | "presente" | "forma" | "total" | "situacao";

const ORDEM_STATUS: Record<OrderStatus, number> = {
  paid: 1,
  pending: 2,
  expired: 3,
  failed: 4,
  refunded: 5,
};

/** Direção em que cada coluna começa ao ser escolhida (data e valor, do maior). */
export const DIR_INICIAL: Record<ChaveOrdem, Direcao> = {
  data: "desc",
  nome: "asc",
  presente: "asc",
  forma: "asc",
  total: "desc",
  situacao: "asc",
};

export function ordenarPedidos(lista: readonly AdminOrder[], ordem: Ordem<ChaveOrdem>) {
  const valor = (p: AdminOrder) => {
    switch (ordem.chave) {
      case "data":
        return new Date(p.createdAt);
      case "nome":
        return p.buyerName;
      case "presente":
        return p.gift.title;
      case "forma":
        return ROTULO_METODO[p.method];
      case "total":
        return p.totalCents;
      case "situacao":
        return ORDEM_STATUS[p.status];
    }
  };
  return ordenar(lista, valor, ordem.dir, (p) => -new Date(p.createdAt).getTime());
}

export interface TotalFiltrado {
  quantidade: number;
  totalCents: number;
  pagoCents: number;
}

export function totalFiltrado(lista: readonly AdminOrder[]): TotalFiltrado {
  let totalCents = 0;
  let pagoCents = 0;
  for (const p of lista) {
    totalCents += p.totalCents;
    if (p.status === "paid") pagoCents += p.totalCents;
  }
  return { quantidade: lista.length, totalCents, pagoCents };
}

/**
 * Taxa e líquido estimados de um pedido (só pagos com cartão pagam taxa). A taxa do cartão é
 * sobre o valor sem os juros do parcelamento; os juros (pagos pelo convidado) cobrem a tarifa do
 * parcelado e também saem do líquido, como no Início.
 */
export function liquidoDoPedido(
  p: Pick<AdminOrder, "status" | "method" | "totalCents"> &
    Partial<Pick<AdminOrder, "interestCents">>,
  taxaPercent: number,
) {
  const pagoNoCartao = p.status === "paid" && p.method === "card";
  const jurosCents = pagoNoCartao ? (p.interestCents ?? 0) : 0;
  const taxaCents = pagoNoCartao ? cardFeeCents(p.totalCents - jurosCents, taxaPercent) : 0;
  return {
    taxaCents,
    jurosCents,
    liquidoCents: p.status === "paid" ? p.totalCents - taxaCents - jurosCents : 0,
  };
}

export interface PassoTempo {
  titulo: string;
  quando: string;
  tom: Tom;
  detalhe?: string;
}

const longa = (iso: string | null) =>
  iso ? formatDateTime(iso).replace(/,?\s(\d{2}:\d{2})$/, " às $1") : "";
const hora = (iso: string) => formatDateTime(iso).slice(-5);

export function linhaTempo(o: AdminOrderDetail, agora: Date = new Date()): PassoTempo[] {
  const passos: PassoTempo[] = [];
  const cotas =
    o.quantity > 1
      ? `${o.quantity} cotas reservadas por 30 minutos`
      : "Cota reservada por 30 minutos";
  passos.push({
    titulo: "Pedido criado",
    quando: longa(o.createdAt),
    tom: "neutro",
    detalhe: cotas,
  });
  passos.push(
    o.method === "pix"
      ? {
          titulo: "Pix gerado",
          quando: longa(o.createdAt),
          tom: "info",
          detalhe: "QR Code e copia e cola na tela de quem deu",
        }
      : {
          titulo: "Fatura do cartão aberta",
          quando: longa(o.createdAt),
          tom: "info",
          detalhe: "Pagamento na página segura do Asaas",
        },
  );
  if (o.paidAt) {
    passos.push({
      titulo: o.method === "pix" ? "Pago no Pix" : "Pago no cartão",
      quando: longa(o.paidAt),
      tom: "ok",
    });
  }
  if (o.status === "pending") {
    const expirou = new Date(o.expiresAt).getTime() <= agora.getTime();
    passos.push({
      titulo: expirou ? "Prazo de pagamento terminando" : "Aguardando pagamento",
      quando: expirou ? longa(o.expiresAt) : `Expira às ${hora(o.expiresAt)}`,
      tom: "aviso",
      detalhe: "Se não for pago, as cotas voltam a ficar livres.",
    });
  } else if (o.status === "expired") {
    passos.push({
      titulo: "Expirou em 30 minutos",
      quando: longa(o.expiresAt),
      tom: "neutro",
      detalhe: "Ninguém pagou; as cotas voltaram a ficar livres e a cobrança foi apagada.",
    });
  } else if (o.status === "failed") {
    passos.push({
      titulo: "Pagamento recusado",
      quando: longa(o.createdAt),
      tom: "erro",
      detalhe: o.statusDetail ?? "As cotas voltaram a ficar livres.",
    });
  } else if (o.status === "refunded") {
    passos.push({
      titulo: "Reembolsado",
      quando: longa(o.refundedAt),
      tom: "info",
      detalhe: o.refundNote ? `Motivo: ${o.refundNote}` : "O valor voltou para quem deu.",
    });
  }
  return passos;
}

export const ROTULO_MURAL: Record<MessageState, { texto: string; tom: Tom }> = {
  aprovado: { texto: "Aparece no mural", tom: "ok" },
  pendente: { texto: "Aguardando moderação", tom: "aviso" },
  oculto: { texto: "Saiu do mural", tom: "neutro" },
};

/** Texto do status do provedor na gaveta. */
export const ROTULO_PROVEDOR: Record<OrderStatus, { texto: string; tom: Tom }> = {
  paid: { texto: "Recebido", tom: "ok" },
  pending: { texto: "Aguardando pagamento", tom: "aviso" },
  expired: { texto: "Cobrança apagada", tom: "neutro" },
  failed: { texto: "Recusado", tom: "erro" },
  refunded: { texto: "Estornado", tom: "info" },
};

const aspas = (v: string) => `"${v.replace(/"/g, '""')}"`;
const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

/** CSV em português (separador ";", vírgula decimal, BOM para o Excel abrir com acentos). */
export function pedidosCsv(lista: readonly AdminOrder[]): string {
  const cab = [
    "Código",
    "Data",
    "Quem deu",
    "E-mail",
    "Presente",
    "Cotas",
    "Forma",
    "Total (R$)",
    "Situação",
    "Recado",
  ];
  const linhas = lista.map((p) =>
    [
      p.publicId,
      formatDateTime(p.createdAt),
      p.buyerName,
      p.buyerEmail,
      p.gift.title,
      String(p.quantity),
      rotuloForma(p),
      reais(p.totalCents),
      ROTULO_STATUS[p.status],
      p.message ?? "",
    ]
      .map(aspas)
      .join(";"),
  );
  return `\uFEFF${[cab.map(aspas).join(";"), ...linhas].join("\r\n")}\r\n`;
}
