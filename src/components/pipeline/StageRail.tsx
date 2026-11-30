import {
  Check,
  ChevronRight,
  Crop,
  Crosshair,
  Eraser,
  Images,
  Layers,
  Loader2,
  Map,
  PenTool,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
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

const stageIcons = {
  raw: Images,
  background: Eraser,
  crop: Crop,
  mosaic: Layers,
  sr: Sparkles,
  digitize: PenTool,
  georef: Crosshair,
};
const stageLabels = {
  raw: "Raw images",
  background: "Background removal",
  crop: "Cropping",
  mosaic: "Mosaicking",
  sr: "Super resolution",
  digitize: "Digitization",
  georef: "Georeferencing",
};

export function StageRail({
  activeStage,
  completed,
  unlocked,
  runningAll,
  onSelectStage,
  onRunFullPipeline,
  canRunFull,
}: StageRailProps) {
  const done = PIPELINE_STAGES.filter((stage) => completed[stage.id]).length;
  return (
    <aside className="pipeline-sidebar flex flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex items-center gap-3 px-6 py-7">
        <div className="flex size-10 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
          <Map className="size-6" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">
            GeoPipe<span className="text-sidebar-primary">.</span>
          </h1>
          <p className="text-[10px] text-sidebar-foreground/50">GEOSPATIAL WORKSPACE</p>
        </div>
      </div>
      <div className="mx-5 mb-7 flex items-center gap-3 border-y border-sidebar-border py-4">
        <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-accent">
          <Layers className="size-4 text-sidebar-primary" />
        </div>
        <div>
          <p className="text-xs font-medium">Imagery pipeline</p>
          <p className="mt-0.5 text-[11px] text-sidebar-foreground/45">Current workspace</p>
        </div>
      </div>
      <div className="mb-3 flex items-center justify-between px-6 text-[10px] font-medium uppercase text-sidebar-foreground/45">
        <span>Processing stages</span>
        <span className="font-mono">{done} / 7</span>
      </div>
      <nav aria-label="Pipeline stages" className="stage-navigation space-y-1 px-3">
        {PIPELINE_STAGES.map((stage) => {
          const Icon = stageIcons[stage.id];
          const isActive = activeStage === stage.id;
          return (
            <Button
              key={stage.id}
              variant="ghost"
              disabled={!unlocked[stage.id]}
              onClick={() => onSelectStage(stage.id)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "stage-nav-button h-12 w-full justify-start gap-3 rounded-md px-3 text-xs font-normal hover:bg-sidebar-accent hover:text-sidebar-foreground disabled:opacity-35",
                isActive && "bg-sidebar-accent text-sidebar-primary",
                !isActive && "text-sidebar-foreground/70",
              )}
            >
              <Icon className="size-4" />
              <span className="flex-1 text-left">{stageLabels[stage.id]}</span>
              {completed[stage.id] && !isActive ? (
                <Check className="size-3.5 text-sidebar-primary" />
              ) : isActive ? (
                <ChevronRight className="size-3.5" />
              ) : (
                <span className="font-mono text-[10px] text-sidebar-foreground/35">
                  0{stage.step}
                </span>
              )}
            </Button>
          );
        })}
      </nav>
      <div className="sidebar-bottom mt-auto px-5 pb-6 pt-8">
        <div className="mb-4 border-t border-sidebar-border pt-5">
          <div className="mb-2 flex justify-between text-[11px] text-sidebar-foreground/55">
            <span>Pipeline progress</span>
            <span>{Math.round((done / 7) * 100)}%</span>
          </div>
          <div className="flex gap-1" aria-label={`${done} of 7 stages complete`}>
            {PIPELINE_STAGES.map((stage) => (
              <div
                key={stage.id}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  completed[stage.id] ? "bg-sidebar-primary" : "bg-sidebar-border",
                )}
              />
            ))}
          </div>
        </div>
        <Button
          onClick={onRunFullPipeline}
          disabled={!canRunFull || runningAll}
          className="h-10 w-full bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90"
        >
          {runningAll ? <Loader2 className="animate-spin" /> : <Play />}{" "}
          {runningAll ? "Running Pipeline…" : "Run Full Pipeline"}
        </Button>
        <div className="mt-5 flex items-center justify-center gap-2 text-[10px] text-sidebar-foreground/45">
          <ShieldCheck className="size-3.5" /> Local processing · Private by default
        </div>
      </div>
    </aside>
  );
}
