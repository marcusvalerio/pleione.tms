import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetGeocoder, geocode } from "./routing";

const hit = [{ lat: "-23.5", lon: "-46.6", display_name: "Rua A, 1", address: { house_number: "1" } }];

describe("geocode", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.useFakeTimers();
    __resetGeocoder();
    fetchMock = vi.fn(async () => new Response(JSON.stringify(hit)));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("espaça as chamadas em pelo menos 1 s, mesmo concorrentes", async () => {
    const all = Promise.all(["a 1", "b 2", "c 3"].map((a) => geocode(`Rua ${a}`)));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1100);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const out = await all;
    expect(out[0]?.precision).toBe("exato");
  });

  it("usa o cache para o mesmo endereço e passa um AbortSignal de timeout", async () => {
    const p = geocode("Rua X, 10");
    await vi.runAllTimersAsync();
    await p;
    await geocode("  rua x, 10 ");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect((fetchMock.mock.calls[0] as unknown[])[1]).toMatchObject({ signal: expect.any(AbortSignal) });
  });

  it("limita o cache a 500 endereços (LRU)", async () => {
    for (let i = 0; i < 501; i++) {
      const p = geocode(`Rua ${i}`);
      await vi.runAllTimersAsync();
      await p;
    }
    const p = geocode("Rua 0"); // o mais antigo saiu do cache
    await vi.runAllTimersAsync();
    await p;
    expect(fetchMock).toHaveBeenCalledTimes(502);
  });

  it("falha da API não trava a fila", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 503 }));
    const a = geocode("Rua falha").catch((e: Error) => e.message);
    const b = geocode("Rua ok");
    await vi.runAllTimersAsync();
    expect(await a).toContain("503");
    expect(await b).not.toBeNull();
  });
});
