import { useState } from "react";
import { ArrowRight, Layers, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type {
  MosaicConfig,
  MosaicLayout,
  MosaicOutput,
  RawImageItem,
  SuperResConfig,
  SuperResOutput,
} from "@/lib/pipeline-types";
import { cn } from "@/lib/utils";

interface MosaicStageProps {
  images: RawImageItem[];
  config: MosaicConfig;
  output: MosaicOutput | null;
  busy: boolean;
  onChangeConfig: (cfg: MosaicConfig) => void;
  onMerge: () => void;
  onProceed: () => void;
}

export function MosaicStage({
  images,
  config,
  output,
  busy,
  onChangeConfig,
  onMerge,
  onProceed,
}: MosaicStageProps) {
  const layouts: Array<{ id: MosaicLayout; label: string }> = [
    { id: "horizontal", label: "Horizontal Strip" },
    { id: "vertical", label: "Vertical Strip" },
    { id: "grid", label: "2D Grid" },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Mosaic preview</h2>
            <p className="font-mono text-xs text-muted-foreground">
              {output
                ? `Merged ${output.tileCount} frames · ${output.width} × ${output.height} px`
                : `${images.length} cropped frames ready to stitch`}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={onMerge} disabled={busy} className="gap-1.5">
            <Layers className="h-3.5 w-3.5" />
            {busy ? "Merging…" : output ? "Rebuild mosaic" : "Merge frames"}
          </Button>
        </div>

        <div className="workbench-grid flex min-h-[380px] flex-1 flex-col items-center justify-center gap-4 p-6">
          {output ? (
            <img
              src={output.src}
              alt="Merged mosaic output"
              className="max-h-[440px] max-w-full rounded border border-border/60 shadow-lg"
            />
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {images.map((item, i) => (
                <div
                  key={item.id}
                  className="relative overflow-hidden rounded border border-border/60 bg-card/10 p-1"
                >
                  <img
                    src={item.croppedSrc ?? item.backgroundSrc ?? item.src}
                    alt={item.name}
                    className="h-32 w-auto object-contain"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-canvas-scrim px-1.5 py-0.5 font-mono text-[10px] text-canvas-ink">
                    Tile {i + 1}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Stitch Parameters
          </h3>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-foreground">Layout</span>
            <div className="grid grid-cols-3 gap-1.5">
              {layouts.map((l) => (
                <Button
                  variant="ghost"
                  key={l.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, layout: l.id })}
                  className={cn(
                    "rounded-md border px-2 py-1.5 text-xs font-medium transition-colors",
                    config.layout === l.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-secondary",
                  )}
                >
                  {l.label.split(" ")[0]}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span>Overlap</span>
              <span className="font-mono text-muted-foreground">{config.overlapPct}%</span>
            </div>
            <Slider
              min={0}
              max={35}
              step={1}
              value={[config.overlapPct]}
              onValueChange={(v) => onChangeConfig({ ...config, overlapPct: v[0] ?? 0 })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span>Seam Gap</span>
              <span className="font-mono text-muted-foreground">{config.gapPx} px</span>
            </div>
            <Slider
              min={0}
              max={20}
              step={1}
              value={[config.gapPx]}
              onValueChange={(v) => onChangeConfig({ ...config, gapPx: v[0] ?? 0 })}
            />
          </div>

          <label className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
            <span className="font-medium text-foreground">Feather Overlap Seams</span>
            <Switch
              checked={config.feather}
              onCheckedChange={(checked) => onChangeConfig({ ...config, feather: checked })}
            />
          </label>
        </div>

        <div className="space-y-2">
          <Button variant="secondary" onClick={onMerge} disabled={busy} className="w-full">
            {busy ? "Merging…" : "Merge frames"}
          </Button>
          <Button onClick={onProceed} disabled={!output || busy} className="w-full gap-1.5">
            Continue to Super Resolution
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </aside>
    </div>
  );
}

interface SuperResStageProps {
  mosaic: MosaicOutput | null;
  config: SuperResConfig;
  output: SuperResOutput | null;
  busy: boolean;
  onChangeConfig: (cfg: SuperResConfig) => void;
  onRunSR: () => void;
  onProceed: () => void;
}

export function SuperResStage({
  mosaic,
  config,
  output,
  busy,
  onChangeConfig,
  onRunSR,
  onProceed,
}: SuperResStageProps) {
  const [splitPct, setSplitPct] = useState(50);
  if (!mosaic) return null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">5. Super Resolution</h2>
            <p className="font-mono text-xs text-muted-foreground">
              {output
                ? `${mosaic.width}×${mosaic.height} → ${output.width}×${output.height} px (${output.scale}× · +${output.psnrGainDb} dB)`
                : `Input mosaic ${mosaic.width}×${mosaic.height} px`}
            </p>
          </div>
          {output && (
            <span className="font-mono text-xs text-muted-foreground">
              Drag divider ({splitPct}%) to compare
            </span>
          )}
        </div>

        <div className="workbench-grid flex min-h-[380px] flex-1 flex-col items-center justify-center gap-3 p-6">
          {output ? (
            <div className="w-full max-w-3xl space-y-3">
              <div className="relative mx-auto w-fit overflow-hidden rounded border border-border/60 shadow-lg">
                <img
                  src={output.src}
                  alt="Super-resolved mosaic"
                  className="block max-h-[410px] w-auto max-w-full select-none"
                />
                <div
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <img
                    src={mosaic.src}
                    alt="Original mosaic before super resolution"
                    className="h-full w-full object-cover select-none"
                  />
                </div>
                <div
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-signal"
                  style={{ left: `${splitPct}%` }}
                />
                <span className="absolute top-2 left-2 rounded bg-canvas-scrim px-2 py-0.5 font-mono text-[11px] text-canvas-ink">
                  MOSAIC 1×
                </span>
                <span className="absolute top-2 right-2 rounded bg-primary px-2 py-0.5 font-mono text-[11px] text-primary-foreground">
                  SUPER-RES {output.scale}×
                </span>
              </div>
              <Slider
                aria-label="Before and after split comparison"
                min={0}
                max={100}
                step={1}
                value={[splitPct]}
                onValueChange={(v) => setSplitPct(v[0] ?? 50)}
              />
            </div>
          ) : (
            <img
              src={mosaic.src}
              alt="Mosaic queued for super resolution"
              className="max-h-[420px] max-w-full rounded border border-border/60 opacity-90 shadow-lg"
            />
          )}
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Upscale & Detail Model
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {([2, 4] as const).map((s) => (
              <Button
                variant="ghost"
                key={s}
                type="button"
                onClick={() => onChangeConfig({ ...config, scale: s })}
                className={cn(
                  "rounded-md border py-2 font-mono text-xs font-semibold transition-colors",
                  config.scale === s
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-secondary",
                )}
              >
                {s}× Upscale
              </Button>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Edge Sharpening</span>
              <span className="font-mono text-muted-foreground">{config.sharpen}%</span>
            </div>
            <Slider
              min={0}
              max={100}
              step={2}
              value={[config.sharpen]}
              onValueChange={(v) => onChangeConfig({ ...config, sharpen: v[0] ?? 0 })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Local Contrast</span>
              <span className="font-mono text-muted-foreground">{config.contrast}%</span>
            </div>
            <Slider
              min={0}
              max={100}
              step={2}
              value={[config.contrast]}
              onValueChange={(v) => onChangeConfig({ ...config, contrast: v[0] ?? 0 })}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Denoise Pass</span>
              <span className="font-mono text-muted-foreground">{config.denoise}%</span>
            </div>
            <Slider
              min={0}
              max={100}
              step={2}
              value={[config.denoise]}
              onValueChange={(v) => onChangeConfig({ ...config, denoise: v[0] ?? 0 })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Button variant="secondary" onClick={onRunSR} disabled={busy} className="w-full gap-1.5">
            <Sparkles className="h-4 w-4" />
            {busy ? "Enhancing…" : output ? "Re-Run Super Resolution" : "Run Super Resolution"}
          </Button>
          <Button onClick={onProceed} disabled={!output || busy} className="w-full gap-1.5">
            Continue to Digitization
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </aside>
    </div>
  );
}
