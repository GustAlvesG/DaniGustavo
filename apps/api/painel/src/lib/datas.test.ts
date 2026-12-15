import { describe, expect, it } from "vitest";
import { deNumero, diaLocal, diasCorridos, numeroDia } from "./datas.ts";

describe("datas", () => {
  it("diaLocal usa o fuso de Brasília", () => {
    expect(diaLocal(new Date("2026-12-15T02:00:00.000Z"))).toBe("2026-12-14");
  });
  it("diasCorridos conta dias do calendário", () => {
    const agora = new Date("2026-12-15T15:00:00.000Z");
    expect(diasCorridos("2027-04-10T16:00:00-03:00", agora)).toBe(116);
    expect(diasCorridos("2026-12-15T23:00:00-03:00", agora)).toBe(0);
    expect(diasCorridos("2026-12-14T10:00:00-03:00", agora)).toBe(-1);
  });
  it("numeroDia e deNumero são inversos", () => {
    expect(deNumero(numeroDia("2027-04-10"))).toBe("2027-04-10");
  });
});
