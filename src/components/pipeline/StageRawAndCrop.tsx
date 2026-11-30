import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Crop, Images, RotateCcw, Sparkles, Trash2, Upload } from "lucide-react";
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
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">1. Raw Images</h2>
            <p className="text-xs text-muted-foreground">
              Upload overlapping frames or load sample aerial survey sheets.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onLoadSamples} className="gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Load 3 Sample Sheets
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
            "min-h-[380px] flex-1 p-4 transition-colors",
            dragActive ? "bg-accent/50" : "bg-muted/30",
          )}
        >
          {images.length === 0 ? (
            <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-card/70 p-8 text-center">
              <Images className="h-10 w-10 text-primary" />
              <h3 className="mt-3 text-sm font-semibold text-foreground">Drop raw imagery frames here</h3>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                Supports PNG, JPEG, and WebP. Multiple overlapping frames will be cropped and stitched in sequence.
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
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {images.map((item, idx) => (
                <div key={item.id} className="overflow-hidden rounded-lg border border-border bg-card">
                  <div className="workbench-grid relative aspect-[4/3] overflow-hidden">
                    <img
                      src={item.src}
                      alt={item.name}
                      className="h-full w-full object-contain p-1.5"
                    />
                    <span className="absolute top-2 left-2 rounded bg-canvas-scrim px-1.5 py-0.5 font-mono text-[11px] text-canvas-ink">
                      #{idx + 1}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5">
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
          )}
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Batch Summary
          </h3>
          <dl className="grid grid-cols-2 gap-2 rounded-md bg-muted/60 p-3 font-mono text-xs">
            <div>
              <dt className="text-[11px] text-muted-foreground">Frames</dt>
              <dd className="text-base font-semibold text-foreground">{images.length}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-muted-foreground">Total MP</dt>
              <dd className="text-base font-semibold text-foreground">
                {(images.reduce((s, i) => s + i.width * i.height, 0) / 1_000_000).toFixed(2)}
              </dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Order frames left-to-right or top-to-bottom. Next, remove unwanted backgrounds before trimming scanner borders or fiducial margins.
          </p>
        </div>

        <Button onClick={onProceed} disabled={images.length === 0} className="w-full gap-1.5">
          Continue to Background Removal
          <ArrowRight className="h-4 w-4" />
        </Button>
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
              <button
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
              </button>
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
            <div className="pointer-events-none absolute inset-x-0 top-0 bg-canvas-scrim" style={{ height: `${m.top}%` }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-canvas-scrim" style={{ height: `${m.bottom}%` }} />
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
              style={{ top: `${m.top}%`, right: `${m.right}%`, bottom: `${m.bottom}%`, left: `${m.left}%` }}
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