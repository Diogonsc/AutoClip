export type Aspect = "9:16" | "1:1" | "16:9";
export const ASPECT_SIZE: Record<Aspect, { w: number; h: number }> = {
  "9:16": { w: 720, h: 1280 },
  "1:1": { w: 1080, h: 1080 },
  "16:9": { w: 1280, h: 720 },
};
export function clampTrim(start: number, end: number, duration: number) {
  const s = Math.max(0, Math.min(start || 0, Math.max(0, duration - 0.1)));
  const e = Math.max(s + 0.1, Math.min(end || duration, duration || s + 0.1));
  return { start: s, end: e };
}
/** Retângulo cover (preenche o quadro cortando o excesso). */
export function coverRect(sw: number, sh: number, dw: number, dh: number) {
  const scale = Math.max(dw / sw, dh / sh);
  const w = sw * scale, h = sh * scale;
  return { x: (dw - w) / 2, y: (dh - h) / 2, w, h };
}
export type TextPos = "topo" | "centro" | "rodape";
export function textY(pos: TextPos, h: number) {
  return pos === "topo" ? h * 0.12 : pos === "centro" ? h * 0.5 : h * 0.88;
}
export function pickRecorderMime(isSupported: (m: string) => boolean): string | null {
  for (const m of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"])
    if (isSupported(m)) return m;
  return null;
}
