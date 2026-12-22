/*
 * Regras de exibição dos pedidos (puras, testadas em pedidos.test.ts): rótulos, código curto,
 * indicadores e o gráfico "Recebido por semana". Valores sempre em centavos.
 */
import {
  cardFeeCents,
  type AdminOrder,
  type OrderStatus,
  type PaymentMethod,
} from "@casamento/shared";
import { deNumero, diaLocal, numeroDia } from "./datas.ts";
import { casaBusca } from "./texto.ts";

export type Tom = "ok" | "aviso" | "erro" | "info" | "neutro";

export const ROTULO_STATUS: Record<OrderStatus, string> = {
  pending: "Aguardando pagamento",
  paid: "Pago",
  expired: "Expirado",
  failed: "Recusado",
  refunded: "Reembolsado",
};

/** Rótulo curto para o controle segmentado ("Aguardando 2"). */
export const ROTULO_STATUS_CURTO: Record<OrderStatus, string> = {
  pending: "Aguardando",
  paid: "Pagos",
  expired: "Expirados",
  failed: "Recusados",
  refunded: "Reembolsados",
};

export const TOM_STATUS: Record<OrderStatus, Tom> = {
  pending: "aviso",
  paid: "ok",
  expired: "neutro",
  failed: "erro",
  refunded: "info",
};

export const ROTULO_METODO: Record<PaymentMethod, string> = {
  pix: "Pix",
  card: "Cartão",
};

/** "Pix", "Cartão" ou "Cartão em 3x" (parcelado). */
export function rotuloForma(
  p: Pick<AdminOrder, "method"> & Partial<Pick<AdminOrder, "installments">>,
): string {
  const n = p.installments ?? 1;
  return p.method === "card" && n > 1 ? `Cartão em ${n}x` : ROTULO_METODO[p.method];
}

/**
 * Código curto só para exibição ("PD-7K2M"): os 4 últimos caracteres do publicId (ULID).
 * O link e a busca continuam usando o publicId inteiro.
 */
export function codigoCurto(publicId: string): string {
  return `PD-${publicId.slice(-4).toUpperCase()}`;
}

type PedidoBusca = Pick<AdminOrder, "publicId" | "buyerName" | "buyerEmail" | "gift" | "message">;

/** Busca por quem deu, e-mail, presente, recado, código curto ou publicId. */
export function casaPedido(p: PedidoBusca, busca: string): boolean {
  return casaBusca(
    [p.buyerName, p.buyerEmail, p.gift.title, p.message, p.publicId, codigoCurto(p.publicId)],
    busca,
  );
}

type PedidoValor = Pick<AdminOrder, "status" | "method" | "totalCents"> &
  Partial<Pick<AdminOrder, "interestCents">>;

/**
 * Taxa estimada de um pedido pago com cartão: a do cartão sobre o valor sem juros, mais os
 * juros do parcelamento (cobrem a tarifa do parcelado). Mesma conta do netCents do Início.
 */
export function taxaDoCartao(p: PedidoValor, taxaCartaoPercent: number): number {
  if (p.status !== "paid" || p.method !== "card") return 0;
  const juros = p.interestCents ?? 0;
  return cardFeeCents(p.totalCents - juros, taxaCartaoPercent) + juros;
}

export interface Indicadores {
  /** Soma paga pelos convidados (bruto). */
  recebidoCents: number;
  /** Taxa estimada do cartão sobre os pagos com cartão (com os juros do parcelamento). */
  taxasCents: number;
  liquidoCents: number;
  pagos: number;
  aguardando: number;
  aguardandoCents: number;
  reembolsados: number;
  reembolsadosCents: number;
  /** Média por presente pago (0 sem pagos). */
  ticketMedioCents: number;
}

/** Mesma conta do Início (netCents): bruto menos a taxa do cartão nos pagos com cartão. */
export function indicadores(
  pedidos: readonly PedidoValor[],
  taxaCartaoPercent: number,
): Indicadores {
  const i: Indicadores = {
    recebidoCents: 0,
    taxasCents: 0,
    liquidoCents: 0,
    pagos: 0,
    aguardando: 0,
    aguardandoCents: 0,
    reembolsados: 0,
    reembolsadosCents: 0,
    ticketMedioCents: 0,
  };
  for (const p of pedidos) {
    if (p.status === "paid") {
      i.pagos++;
      i.recebidoCents += p.totalCents;
      i.taxasCents += taxaDoCartao(p, taxaCartaoPercent);
    } else if (p.status === "pending") {
      i.aguardando++;
      i.aguardandoCents += p.totalCents;
    } else if (p.status === "refunded") {
      i.reembolsados++;
      i.reembolsadosCents += p.totalCents;
    }
  }
  i.liquidoCents = i.recebidoCents - i.taxasCents;
  i.ticketMedioCents = i.pagos ? Math.round(i.recebidoCents / i.pagos) : 0;
  return i;
}

export interface Semana {
  /** Primeiro e último dia da semana, "AAAA-MM-DD" no fuso de Brasília. */
  inicio: string;
  fim: string;
  totalCents: number;
}

/**
 * Últimas `n` semanas terminando hoje (a última semana é hoje e os 6 dias antes), pelo dia do
 * pagamento. Só pedidos pagos entram.
 */
export function semanas(
  pedidos: readonly Pick<AdminOrder, "status" | "paidAt" | "totalCents">[],
  hoje: Date = new Date(),
  n = 8,
): Semana[] {
  const hojeN = numeroDia(diaLocal(hoje));
  const lista: Semana[] = Array.from({ length: n }, (_, i) => {
    const fim = hojeN - 7 * (n - 1 - i);
    return { inicio: deNumero(fim - 6), fim: deNumero(fim), totalCents: 0 };
  });
  for (const p of pedidos) {
    if (p.status !== "paid" || !p.paidAt) continue;
    const k = Math.floor((hojeN - numeroDia(diaLocal(new Date(p.paidAt)))) / 7);
    if (k >= 0 && k < n) lista[n - 1 - k]!.totalCents += p.totalCents;
  }
  return lista;
}
