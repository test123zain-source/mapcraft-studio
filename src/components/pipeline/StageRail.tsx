import { ArrowRight, Check, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PIPELINE_STAGES, type StageId } from "@/lib/pipeline-types";
import { cn } from "@/lib/utils";

interface StageRailProps {
  activeStage: StageId;
  completed: Record<StageId, boolean>;
  unlocked: Record<StageId, boolean>;
  runningAll: boolean;
  onSelectStage: (stage: StageId) => void;
  onRunFullPipeline: () => void;
  canRunFull: boolean;
}

export function StageRail({
  activeStage,
  completed,
  unlocked,
  runningAll,
  onSelectStage,
  onRunFullPipeline,
  canRunFull,
}: StageRailProps) {
  return (
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary font-mono text-xs font-semibold text-primary-foreground">
            GP
          </div>
          <div>
            <h1 className="text-base font-semibold leading-tight tracking-tight text-foreground">
              GeoPipe
            </h1>
            <p className="font-mono text-[11px] text-muted-foreground">
              RAW → BG REMOVE → CROP → MOSAIC → SR → DIGITIZE → GEOREF
            </p>
          </div>
        </div>

        <Button
          size="sm"
          onClick={onRunFullPipeline}
          disabled={!canRunFull || runningAll}
          className="gap-1.5"
        >
          <Play className="h-3.5 w-3.5" />
          {runningAll ? "Running Pipeline…" : "Run Full Pipeline"}
        </Button>
      </div>

      <nav
        aria-label="Pipeline stages"
        className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto border-t border-border px-4 py-2"
      >
        {PIPELINE_STAGES.map((stage, idx) => {
          const isActive = activeStage === stage.id;
          const isDone = completed[stage.id];
          const isUnlocked = unlocked[stage.id];
          return (
            <div key={stage.id} className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => isUnlocked && onSelectStage(stage.id)}
                disabled={!isUnlocked}
                aria-current={isActive ? "step" : undefined}
                className={cn(
                  "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : isDone
                      ? "border-stage-done/40 bg-accent/60 text-foreground hover:bg-accent"
                      : isUnlocked
                        ? "border-border bg-background text-foreground hover:bg-secondary"
                        : "cursor-not-allowed border-transparent bg-muted/60 text-muted-foreground opacity-65",
                )}
              >
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-semibold",
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : isDone
                        ? "bg-stage-done text-primary-foreground"
                        : "bg-secondary text-secondary-foreground",
                  )}
                >
                  {isDone && !isActive ? <Check className="h-3 w-3" /> : stage.step}
                </span>
                <span className="font-medium whitespace-nowrap">{stage.label}</span>
              </button>
              {idx < PIPELINE_STAGES.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
              )}
            </div>
          );
        })}
      </nav>
    </header>
  );
}