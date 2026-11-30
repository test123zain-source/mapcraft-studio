import { ArrowRight, Eraser, Image as ImageIcon, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import type { BackgroundRemovalConfig, RawImageItem } from "@/lib/pipeline-types";
import { cn } from "@/lib/utils";

interface BackgroundRemovalStageProps {
  images: RawImageItem[];
  selectedId: string;
  config: BackgroundRemovalConfig;
  busy: boolean;
  onSelectId: (id: string) => void;
  onChangeConfig: (config: BackgroundRemovalConfig) => void;
  onRun: () => void;
  onSkip: () => void;
  onProceed: () => void;
}

export function BackgroundRemovalStage({
  images,
  selectedId,
  config,
  busy,
  onSelectId,
  onChangeConfig,
  onRun,
  onSkip,
  onProceed,
}: BackgroundRemovalStageProps) {
  const active = images.find((image) => image.id === selectedId) ?? images[0];
  if (!active) return null;

  const processedCount = images.filter((image) => Boolean(image.backgroundSrc)).length;
  const allProcessed = processedCount === images.length;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              2. Background Removal — {active.name}
            </h2>
            <p className="text-xs text-muted-foreground">Original frame / Transparent output</p>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {images.map((image, index) => (
              <Button
                variant="ghost"
                key={image.id}
                type="button"
                onClick={() => onSelectId(image.id)}
                aria-label={`Preview background removal for frame ${index + 1}`}
                className={cn(
                  "rounded border px-2 py-1 font-mono text-xs transition-colors",
                  image.id === active.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-secondary",
                )}
              >
                #{index + 1}
              </Button>
            ))}
          </div>
        </div>

        <div className="workbench-grid grid min-h-[380px] flex-1 gap-4 p-5 md:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-canvas-ink">
                <ImageIcon className="h-3.5 w-3.5" /> ORIGINAL
              </span>
              <span className="font-mono text-[11px] text-canvas-ink/70">RGB SOURCE</span>
            </div>
            <div className="alpha-grid flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-md border border-border/60 p-3 shadow-lg">
              <img
                src={active.src}
                alt={`Original ${active.name}`}
                className="max-h-[390px] max-w-full object-contain select-none"
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono text-[11px] font-medium text-canvas-ink">
                <Eraser className="h-3.5 w-3.5" /> BACKGROUND REMOVED
              </span>
              <span className="font-mono text-[11px] text-canvas-ink/70">TRANSPARENT PNG</span>
            </div>
            <div className="alpha-grid relative flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-md border border-border/60 p-3 shadow-lg">
              <img
                src={active.backgroundSrc ?? active.src}
                alt={
                  active.backgroundSrc
                    ? `${active.name} with transparent background`
                    : `${active.name} awaiting background removal`
                }
                className={cn(
                  "max-h-[390px] max-w-full object-contain select-none",
                  !active.backgroundSrc && "opacity-45",
                )}
              />
              {!active.backgroundSrc && (
                <div className="absolute inset-0 flex items-center justify-center bg-canvas-scrim p-6 text-center">
                  <div>
                    <ScanLine className="mx-auto h-7 w-7 text-canvas-ink" />
                    <p className="mt-2 text-xs font-medium text-canvas-ink">Awaiting processing</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Removal Settings
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Connected border pixels · Enclosed areas preserved
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Color Tolerance</span>
              <span className="font-mono text-muted-foreground">{config.tolerance}</span>
            </div>
            <Slider
              aria-label="Background color tolerance"
              min={0}
              max={100}
              step={1}
              value={[config.tolerance]}
              onValueChange={(values) => onChangeConfig({ ...config, tolerance: values[0] ?? 32 })}
            />
            <p className="text-[11px] text-muted-foreground"></p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Edge Softness</span>
              <span className="font-mono text-muted-foreground">{config.softness} px</span>
            </div>
            <Slider
              aria-label="Background edge softness"
              min={0}
              max={4}
              step={1}
              value={[config.softness]}
              onValueChange={(values) => onChangeConfig({ ...config, softness: values[0] ?? 1 })}
            />
            <p className="text-[11px] text-muted-foreground"></p>
          </div>

          <dl className="grid grid-cols-2 gap-2 rounded-md bg-muted/60 p-3 font-mono text-xs">
            <div>
              <dt className="text-[10px] text-muted-foreground uppercase">Frames Ready</dt>
              <dd className="mt-1 text-base font-semibold text-foreground">
                {processedCount}/{images.length}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-muted-foreground uppercase">Frame Removed</dt>
              <dd className="mt-1 text-base font-semibold text-foreground">
                {active.backgroundRemovedPct === undefined
                  ? "—"
                  : `${active.backgroundRemovedPct.toFixed(1)}%`}
              </dd>
            </div>
          </dl>

          <Button variant="secondary" onClick={onRun} disabled={busy} className="w-full gap-1.5">
            <Eraser className="h-4 w-4" />
            {busy
              ? "Removing Backgrounds…"
              : allProcessed
                ? "Re-Run Background Removal"
                : "Remove Backgrounds"}
          </Button>
          <Button
            variant="ghost"
            type="button"
            onClick={onSkip}
            disabled={busy}
            className="w-full text-center text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
          >
            Keep originals for this batch
          </Button>
        </div>

        <Button onClick={onProceed} disabled={!allProcessed || busy} className="w-full gap-1.5">
          Continue to Cropping
          <ArrowRight className="h-4 w-4" />
        </Button>
      </aside>
    </div>
  );
}
