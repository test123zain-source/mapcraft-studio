import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Crop,
  FileImage,
  Images,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { clampCropMargins } from "@/lib/pipeline-engine";
import type { CropMargins, RawImageItem } from "@/lib/pipeline-types";
import { cn } from "@/lib/utils";

interface RawStageProps {
  images: RawImageItem[];
  onAddFiles: (files: FileList | File[]) => void;
  onLoadSamples: () => void;
  onRemove: (id: string) => void;
  onReorder: (index: number, delta: -1 | 1) => void;
  onProceed: () => void;
}

export function RawImgsStage({
  images,
  onAddFiles,
  onLoadSamples,
  onRemove,
  onReorder,
  onProceed,
}: RawStageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  return (
    <div className="stage-layout grid gap-6 lg:grid-cols-[1fr_280px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Source frames</h2>
            <p className="text-xs text-muted-foreground">Aerial survey / Frame collection</p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onLoadSamples} className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Sample sheets
            </Button>
            <Button size="sm" onClick={() => inputRef.current?.click()} className="gap-1.5">
              <Upload className="h-3.5 w-3.5" />
              Upload Images
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files.length > 0) onAddFiles(e.dataTransfer.files);
          }}
          className={cn(
            "raw-frame-area min-h-[380px] flex-1 py-5 transition-colors",
            dragActive ? "bg-accent/50" : "bg-transparent",
          )}
        >
          {images.length === 0 ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-card/70 p-8 text-center">
              <Images className="h-10 w-10 text-primary" />
              <h3 className="mt-3 text-sm font-semibold text-foreground">
                Drop raw imagery frames here
              </h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Supports PNG, JPEG, and WebP. Multiple overlapping frames will be cropped and
                stitched in sequence.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => inputRef.current?.click()}>
                  Choose Files
                </Button>
                <Button variant="outline" size="sm" onClick={onLoadSamples}>
                  Try Sample Survey Set
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {images.map((item, idx) => (
                  <div
                    key={item.id}
                    className="overflow-hidden rounded-lg border border-border bg-card"
                  >
                    <div className="workbench-grid relative aspect-[4/5] overflow-hidden">
                      <img
                        src={item.src}
                        alt={item.name}
                        className="h-full w-full object-contain p-3 transition-transform duration-300 hover:scale-[1.03]"
                      />
                      <span className="absolute top-2 left-2 rounded bg-canvas-scrim px-1.5 py-0.5 font-mono text-[11px] text-canvas-ink">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-foreground">{item.name}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {item.width} × {item.height} px
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === 0}
                          aria-label={`Move ${item.name} left`}
                          onClick={() => onReorder(idx, -1)}
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          disabled={idx === images.length - 1}
                          aria-label={`Move ${item.name} right`}
                          onClick={() => onReorder(idx, 1)}
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => onRemove(item.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                variant="outline"
                onClick={() => inputRef.current?.click()}
                className="h-24 w-full flex-col gap-2 border-dashed bg-card/50 text-muted-foreground hover:border-primary hover:text-primary"
              >
                <Upload className="size-5" />
                <span className="text-xs">
                  Add more frames <span className="font-normal opacity-60">· PNG, JPEG, WebP</span>
                </span>
              </Button>
              <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Check className="size-3.5 text-stage-done" />
                  {images.length} frames loaded
                </span>
                <span>Original resolution preserved</span>
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="panel-section flex flex-col gap-6 p-5">
        <div>
          <div className="mb-5 flex items-center justify-between">
            <h3 className="text-xs font-semibold">Batch overview</h3>
            <span className="rounded bg-accent px-2 py-1 text-[10px] font-medium text-accent-foreground">
              {images.length > 0 ? "Ready" : "Empty"}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-b border-border pb-5">
            <div>
              <dt className="text-[11px] text-muted-foreground">Source frames</dt>
              <dd className="mt-1 text-3xl font-semibold">
                {String(images.length).padStart(2, "0")}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Total megapixels</dt>
              <dd className="mt-1 text-3xl font-semibold">
                {(images.reduce((s, i) => s + i.width * i.height, 0) / 1_000_000).toFixed(2)}
              </dd>
            </div>
          </dl>
          <div className="space-y-4 py-5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Collection</span>
              <span>Aerial survey</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Processing</span>
              <span>On-device</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Output</span>
              <span className="font-mono text-[11px]">GeoJSON / PGW</span>
            </div>
          </div>
          <div className="border-t border-border pt-5">
            <h4 className="mb-3 text-[10px] font-medium uppercase text-muted-foreground">
              Frame manifest
            </h4>
            <div className="max-h-44 space-y-3 overflow-auto">
              {images.map((item, idx) => (
                <div key={item.id} className="flex min-w-0 items-center gap-2 text-[11px]">
                  <FileImage className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span className="font-mono text-muted-foreground">0{idx + 1}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-auto border-t border-border pt-5">
          <p className="mb-2 text-[10px] font-medium uppercase text-muted-foreground">Up next</p>
          <p className="mb-4 text-sm font-medium">Background removal</p>
          <Button
            onClick={onProceed}
            disabled={images.length === 0}
            className="h-auto min-h-10 w-full gap-2 whitespace-normal py-2"
          >
            Continue to Background Removal
            <ArrowRight className="size-4 shrink-0" />
          </Button>
          <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
            <ShieldCheck className="size-3" /> Your images stay on this device
          </p>
        </div>
      </aside>
    </div>
  );
}

interface CropStageProps {
  images: RawImageItem[];
  selectedId: string;
  busy: boolean;
  onSelectId: (id: string) => void;
  onUpdateCrop: (id: string, crop: CropMargins) => void;
  onApplyAll: (crop: CropMargins) => void;
  onRunCrop: () => void;
}

export function CropStage({
  images,
  selectedId,
  busy,
  onSelectId,
  onUpdateCrop,
  onApplyAll,
  onRunCrop,
}: CropStageProps) {
  const active = images.find((i) => i.id === selectedId) ?? images[0];
  if (!active) return null;

  const m = clampCropMargins(active.crop);
  const outW = Math.round(((100 - m.left - m.right) / 100) * active.width);
  const outH = Math.round(((100 - m.top - m.bottom) / 100) * active.height);

  const setSide = (side: keyof CropMargins, val: number) => {
    onUpdateCrop(active.id, clampCropMargins({ ...m, [side]: val }));
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">3. Cropping — {active.name}</h2>
            <p className="font-mono text-xs text-muted-foreground">
              Source {active.width}×{active.height} → Cropped {outW}×{outH} px
            </p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {images.map((img, i) => (
              <Button
                variant="outline"
                key={img.id}
                type="button"
                onClick={() => onSelectId(img.id)}
                className={cn(
                  "rounded border px-2 py-1 font-mono text-xs transition-colors",
                  img.id === active.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-secondary",
                )}
              >
                #{i + 1}
              </Button>
            ))}
          </div>
        </div>

        <div className="workbench-grid flex min-h-[380px] flex-1 items-center justify-center p-6">
          <div className="relative inline-block max-w-full overflow-hidden rounded border border-border/60 shadow-lg">
            <img
              src={active.backgroundSrc ?? active.src}
              alt={`${active.name} with background removed`}
              className="block max-h-[440px] w-auto max-w-full select-none"
            />
            {/* Darkened outer trim regions */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 bg-canvas-scrim"
              style={{ height: `${m.top}%` }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 bg-canvas-scrim"
              style={{ height: `${m.bottom}%` }}
            />
            <div
              className="pointer-events-none absolute left-0 bg-canvas-scrim"
              style={{ top: `${m.top}%`, bottom: `${m.bottom}%`, width: `${m.left}%` }}
            />
            <div
              className="pointer-events-none absolute right-0 bg-canvas-scrim"
              style={{ top: `${m.top}%`, bottom: `${m.bottom}%`, width: `${m.right}%` }}
            />
            {/* Active crop frame */}
            <div
              className="pointer-events-none absolute border-2 border-signal"
              style={{
                top: `${m.top}%`,
                right: `${m.right}%`,
                bottom: `${m.bottom}%`,
                left: `${m.left}%`,
              }}
            >
              <span className="absolute top-1 left-1 rounded bg-signal px-1.5 py-0.5 font-mono text-[10px] font-semibold text-signal-foreground">
                {outW} × {outH}
              </span>
            </div>
          </div>
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Trim Margins (%)
            </h3>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => onUpdateCrop(active.id, { top: 0, right: 0, bottom: 0, left: 0 })}
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </Button>
          </div>

          {(["top", "bottom", "left", "right"] as const).map((side) => (
            <div key={side} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="capitalize text-foreground">{side}</span>
                <span className="font-mono text-muted-foreground">{m[side]}%</span>
              </div>
              <Slider
                min={0}
                max={40}
                step={1}
                value={[m[side]]}
                onValueChange={(vals) => setSide(side, vals[0] ?? 0)}
              />
            </div>
          ))}

          <Button variant="outline" size="sm" className="w-full" onClick={() => onApplyAll(m)}>
            Apply Margins to All {images.length} Frames
          </Button>
        </div>

        <Button onClick={onRunCrop} disabled={busy} className="w-full gap-1.5">
          <Crop className="h-4 w-4" />
          {busy ? "Cropping Frames…" : "Crop & Continue to Mosaicking"}
        </Button>
      </aside>
    </div>
  );
}
