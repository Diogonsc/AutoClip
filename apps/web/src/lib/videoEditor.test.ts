import { describe, expect, it } from "vitest";
import { ASPECT_SIZE, clampTrim, coverRect, pickRecorderMime, textY } from "./videoEditor";
describe("videoEditor", () => {
  it("clampTrim limita ao vídeo", () => {
    expect(clampTrim(-5, 999, 30)).toEqual({ start: 0, end: 30 });
    expect(clampTrim(10, 5, 30).end).toBeGreaterThan(10);
  });
  it("coverRect preenche 9:16 a partir de 16:9", () => {
    const r = coverRect(1280, 720, 720, 1280);
    expect(r.h).toBeCloseTo(1280); expect(r.w).toBeGreaterThan(720);
  });
  it("formatos e posição do texto", () => {
    expect(ASPECT_SIZE["9:16"]).toEqual({ w: 720, h: 1280 });
    expect(textY("rodape", 1280)).toBeGreaterThan(textY("topo", 1280));
  });
  it("prefere MP4 no gravador", () => {
    expect(pickRecorderMime(() => true)).toContain("mp4");
    expect(pickRecorderMime((m) => m.includes("webm"))).toContain("webm");
    expect(pickRecorderMime(() => false)).toBeNull();
  });
});
