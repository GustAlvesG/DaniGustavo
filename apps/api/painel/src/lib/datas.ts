/*
 * Datas no fuso de Brasília, contadas em dias do calendário (não em blocos de 24 h):
 * de 15/12 ao meio-dia até 10/04 às 16h são 116 dias, como no protótipo.
 */

const TZ = "America/Sao_Paulo";
const diaSP = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "AAAA-MM-DD" do instante no fuso de Brasília. */
export const diaLocal = (d: Date) => diaSP.format(d);

/** Número do dia (dias desde 1970) de uma data "AAAA-MM-DD", sem fuso. */
export const numeroDia = (iso: string) =>
  Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);

/** Inverso de numeroDia. */
export const deNumero = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

/** Dias do calendário de hoje até a data (0 = hoje; negativo = já passou). */
export function diasCorridos(iso: string, agora: Date = new Date()): number {
  return numeroDia(diaLocal(new Date(iso))) - numeroDia(diaLocal(agora));
}
