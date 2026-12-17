import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Download, Images, Scissors, Type, Upload } from "lucide-react";
import { useCurrentWorkspace } from "../auth/WorkspaceProvider";
import { SelectField } from "../components/select-field";
import { ErrorBox, Field, Notice, PageHeader } from "../components/ui";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { ApiError, unwrap } from "../lib/api";
import { supabase } from "../lib/supabase";
import { ASPECT_SIZE, clampTrim, coverRect, pickRecorderMime, textY, type Aspect, type TextPos } from "../lib/videoEditor";

/**
 * Editor de vídeo no navegador: corte, texto sobreposto, formato de saída
 * e criação de vídeo a partir de imagens (slideshow com legenda).
 * A exportação renderiza de verdade no cliente (canvas + MediaRecorder)
 * e o arquivo final pode ir para a Biblioteca para agendar/publicar.
 */
export default function VideoEditorPage() {
  const ws = useCurrentWorkspace();
  const qc = useQueryClient();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const rafRef = useRef(0);
  const [mode, setMode] = useState<"video" | "slideshow">("video");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [secondsPerImage, setSecondsPerImage] = useState(3);
  const [aspect, setAspect] = useState<Aspect>("9:16");
  const [overlay, setOverlay] = useState("");
  const [pos, setPos] = useState<TextPos>("rodape");
  const [fontSize, setFontSize] = useState(56);
  const [color, setColor] = useState("#ffffff");
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState<{ url: string; file: File } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { w, h } = ASPECT_SIZE[aspect];
  const totalDuration = mode === "video" ? Math.max(0, end - start) : images.length * secondsPerImage;

  function draw(source: CanvasImageSource, sw: number, sh: number) {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, h);
    const r = coverRect(sw, sh, w, h);
    ctx.drawImage(source, r.x, r.y, r.w, r.h);
    if (overlay.trim()) {
      ctx.font = `bold ${fontSize}px sans-serif`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const lines = overlay.split("\n");
      lines.forEach((line, i) => {
        const y = textY(pos, h) + (i - (lines.length - 1) / 2) * fontSize * 1.25;
        ctx.lineWidth = Math.max(4, fontSize / 8); ctx.strokeStyle = "#000";
        ctx.strokeText(line, w / 2, y); ctx.fillStyle = color; ctx.fillText(line, w / 2, y);
      });
    }
  }

  // Prévia ao vivo
  useEffect(() => {
    cancelAnimationFrame(rafRef.current);
    const loop = () => {
      if (mode === "video" && videoRef.current && videoRef.current.videoWidth)
        draw(videoRef.current, videoRef.current.videoWidth, videoRef.current.videoHeight);
      else if (mode === "slideshow" && images[0]) draw(images[0], images[0].naturalWidth, images[0].naturalHeight);
      rafRef.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(rafRef.current);
  }, [mode, images, aspect, overlay, pos, fontSize, color, videoUrl]);

  function loadVideo(file: File) {
    setError(null); setResult(null);
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
  }
  async function loadImages(files: FileList) {
    setError(null); setResult(null);
    const imgs = await Promise.all([...files].slice(0, 20).map((f) => new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image(); img.onload = () => resolve(img); img.onerror = reject;
      img.src = URL.createObjectURL(f);
    })));
    setImages(imgs);
  }

  async function exportVideo() {
    setError(null); setResult(null);
    const canvas = canvasRef.current; if (!canvas) return;
    const mime = pickRecorderMime((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m));
    if (!mime) return setError("Este navegador não suporta gravação de vídeo. Use Chrome ou Edge atualizados.");
    if (mode === "video" && !videoRef.current) return setError("Selecione um vídeo primeiro.");
    if (mode === "slideshow" && images.length === 0) return setError("Selecione ao menos uma imagem.");
    setExporting(true);
    try {
      const stream = canvas.captureStream(30);
      // Áudio original quando o navegador expõe a trilha do elemento de vídeo.
      const video = videoRef.current as (HTMLVideoElement & { captureStream?: () => MediaStream }) | null;
      if (mode === "video" && video?.captureStream) {
        video.captureStream().getAudioTracks().forEach((t) => stream.addTrack(t));
      }
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise<Blob>((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(";")[0] })); });
      recorder.start(250);
      if (mode === "video" && video) {
        const trim = clampTrim(start, end, duration);
        video.currentTime = trim.start;
        await video.play();
        await new Promise<void>((resolve) => {
          const check = () => (video.currentTime >= trim.end || video.ended) ? resolve() : requestAnimationFrame(check);
          check();
        });
        video.pause();
      } else {
        for (const img of images) {
          const until = performance.now() + secondsPerImage * 1000;
          while (performance.now() < until) {
            draw(img, img.naturalWidth, img.naturalHeight);
            await new Promise((r) => requestAnimationFrame(r));
          }
        }
      }
      recorder.stop();
      const blob = await done;
      const ext = mime.includes("mp4") ? "mp4" : "webm";
      const file = new File([blob], `video-editado-${Date.now()}.${ext}`, { type: blob.type });
      setResult({ url: URL.createObjectURL(blob), file });
    } catch {
      setError("Falha ao exportar o vídeo neste navegador. Tente um arquivo menor.");
    } finally { setExporting(false); }
  }

  const saveToLibrary = useMutation({
    mutationFn: async () => {
      if (!result) throw new ApiError("Exporte o vídeo primeiro.");
      if (!result.file.type.includes("mp4"))
        throw new ApiError("A biblioteca aceita MP4. Este navegador exportou WebM: baixe o arquivo ou exporte no Chrome/Edge para salvar direto.");
      const started = unwrap(await supabase.rpc("begin_media_upload", {
        p_workspace: ws.id, p_filename: result.file.name, p_mime: "video/mp4", p_size: result.file.size,
      })) as { media_id: string; quarantine_key: string };
      const up = await supabase.storage.from("media-quarantine").upload(started.quarantine_key, result.file, { contentType: "video/mp4", upsert: false });
      if (up.error) throw new ApiError(`Falha no envio: ${up.error.message}`);
      const validation = await supabase.functions.invoke("media-validate", { body: { media_id: started.media_id } });
      if (validation.error) throw new ApiError("O servidor não aceitou o vídeo exportado.");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["media", ws.id] }),
  });

  return (
    <div className="grid gap-4">
      <PageHeader title="Editor de vídeo" subtitle="Crie e edite vídeos aqui: corte, texto na tela, formato 9:16/1:1/16:9 ou vídeo a partir de imagens. Exporte e salve na biblioteca para agendar com ou sem produto." />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={mode === "video" ? "default" : "outline"} onClick={() => setMode("video")}><Scissors /> Editar vídeo</Button>
        <Button type="button" variant={mode === "slideshow" ? "default" : "outline"} onClick={() => setMode("slideshow")}><Images /> Criar de imagens</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="grid content-start gap-4 rounded-lg border p-4" aria-label="Ferramentas de edição">
          {mode === "video" ? (
            <>
              <Field label="Vídeo de origem">
                <Input type="file" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => e.target.files?.[0] && loadVideo(e.target.files[0])} />
              </Field>
              {videoUrl && <video ref={videoRef} src={videoUrl} controls playsInline className="max-h-64 w-full rounded-md bg-black"
                onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); setStart(0); setEnd(e.currentTarget.duration); }} />}
              <div className="grid grid-cols-2 gap-3">
                <Field label={`Corte: início (s) de ${duration.toFixed(1)}s`}>
                  <Input type="number" min={0} step={0.1} value={start} onChange={(e) => setStart(Number(e.target.value))} />
                </Field>
                <Field label="Corte: fim (s)">
                  <Input type="number" min={0} step={0.1} value={end} onChange={(e) => setEnd(Number(e.target.value))} />
                </Field>
              </div>
            </>
          ) : (
            <>
              <Field label="Imagens (até 20, na ordem do vídeo)">
                <Input type="file" accept="image/*" multiple onChange={(e) => e.target.files && loadImages(e.target.files)} />
              </Field>
              <Field label="Segundos por imagem">
                <Input type="number" min={1} max={10} value={secondsPerImage} onChange={(e) => setSecondsPerImage(Math.max(1, Number(e.target.value)))} />
              </Field>
              <p className="m-0 text-sm text-muted-foreground">{images.length} imagem(ns) carregada(s). O texto abaixo vira a legenda do vídeo criado.</p>
            </>
          )}
          <Field label="Formato de saída">
            <SelectField value={aspect} onValueChange={(v) => setAspect(v as Aspect)} options={[
              { value: "9:16", label: "Vertical 9:16 (720×1280) — TikTok" },
              { value: "1:1", label: "Quadrado 1:1 (1080×1080)" },
              { value: "16:9", label: "Horizontal 16:9 (1280×720)" },
            ]} />
          </Field>
          <Field label="Texto na tela (uma linha por quebra)">
            <Input value={overlay} onChange={(e) => setOverlay(e.target.value)} placeholder="Ex.: Confira este produto" />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Posição do texto">
              <SelectField value={pos} onValueChange={(v) => setPos(v as TextPos)} options={[
                { value: "topo", label: "Topo" }, { value: "centro", label: "Centro" }, { value: "rodape", label: "Rodapé" },
              ]} />
            </Field>
            <Field label="Tamanho">
              <Input type="number" min={24} max={120} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} />
            </Field>
            <Field label="Cor do texto">
              <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </Field>
          </div>
          <Button type="button" disabled={exporting} onClick={exportVideo}>
            <Clapperboard /> {exporting ? "Exportando… (tempo real)" : `Exportar vídeo editado (${totalDuration.toFixed(1)}s)`}
          </Button>
          <Notice tone="info">A exportação acontece no seu navegador, em tempo real, já com corte, texto e formato aplicados ao arquivo final.</Notice>
          {error && <ErrorBox error={new Error(error)} />}
          {result && (
            <div className="grid gap-3 rounded-lg border p-3">
              <strong className="text-sm">Vídeo editado pronto</strong>
              <video src={result.url} controls playsInline className="max-h-80 w-full rounded-md bg-black" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" asChild><a href={result.url} download={result.file.name}><Download /> Baixar</a></Button>
                <Button type="button" disabled={saveToLibrary.isPending} onClick={() => saveToLibrary.mutate()}>
                  <Upload /> {saveToLibrary.isPending ? "Salvando…" : "Salvar na biblioteca"}
                </Button>
              </div>
              {saveToLibrary.isSuccess && <Notice tone="success">Salvo na biblioteca. Agora agende em Publicações, com ou sem produto com carrinho.</Notice>}
              <ErrorBox error={saveToLibrary.error} />
            </div>
          )}
        </section>
        <section className="grid content-start gap-2 rounded-lg border p-4" aria-label="Prévia do editor">
          <strong className="text-sm"><Type className="mr-1 inline size-4" />Prévia ao vivo ({aspect})</strong>
          <canvas ref={canvasRef} width={w} height={h} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-md bg-black" />
        </section>
      </div>
    </div>
  );
}
