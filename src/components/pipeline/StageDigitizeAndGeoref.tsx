import { useMemo, useState, type MouseEvent } from "react";
import {
  ArrowRight,
  Check,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  MapPin,
  PenTool,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { buildGeoJson, buildWorldFile, solveAffineGeoref } from "@/lib/pipeline-engine";
import type {
  CrsCode,
  DigitizedFeature,
  GeometryKind,
  GroundControlPoint,
  NormPoint,
  SuperResOutput,
  VectorLayerType,
} from "@/lib/pipeline-types";
import { cn } from "@/lib/utils";

const LAYER_META: Record<
  VectorLayerType,
  { label: string; strokeClass: string; fillClass: string }
> = {
  parcel: { label: "Parcels", strokeClass: "stroke-vector", fillClass: "fill-vector/20" },
  road: { label: "Roads", strokeClass: "stroke-signal", fillClass: "fill-none" },
  structure: { label: "Structures", strokeClass: "stroke-primary", fillClass: "fill-primary/25" },
};

function downloadTextFile(filename: string, content: string, mime = "application/json") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function VectorOverlay({
  features,
  visibleLayers,
  draftPoints,
  draftKind,
  draftLayer,
}: {
  features: DigitizedFeature[];
  visibleLayers: Record<VectorLayerType, boolean>;
  draftPoints?: NormPoint[];
  draftKind?: GeometryKind;
  draftLayer?: VectorLayerType;
}) {
  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {features
        .filter((f) => visibleLayers[f.layer])
        .map((feat) => {
          const style = LAYER_META[feat.layer];
          const pts = feat.points
            .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
            .join(" ");
          if (feat.kind === "point") {
            const p = feat.points[0];
            if (!p) return null;
            return (
              <circle
                key={feat.id}
                cx={p.x * 1000}
                cy={p.y * 1000}
                r={10}
                className={cn(style.strokeClass, style.fillClass)}
                strokeWidth={5}
              />
            );
          }
          if (feat.kind === "polyline") {
            return (
              <polyline
                key={feat.id}
                points={pts}
                fill="none"
                className={style.strokeClass}
                strokeWidth={7}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          }
          return (
            <polygon
              key={feat.id}
              points={pts}
              className={cn(style.strokeClass, style.fillClass)}
              strokeWidth={5}
              strokeLinejoin="round"
            />
          );
        })}

      {draftPoints && draftPoints.length > 0 && draftLayer && (
        <g>
          <polyline
            points={draftPoints
              .map((p) => `${(p.x * 1000).toFixed(1)},${(p.y * 1000).toFixed(1)}`)
              .join(" ")}
            fill="none"
            className={LAYER_META[draftLayer].strokeClass}
            strokeWidth={6}
            strokeDasharray={draftKind === "polygon" ? "14 8" : undefined}
          />
          {draftPoints.map((p, idx) => (
            <circle
              key={idx}
              cx={p.x * 1000}
              cy={p.y * 1000}
              r={8}
              className="fill-signal stroke-canvas-ink"
              strokeWidth={3}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

interface DigitizeStageProps {
  sr: SuperResOutput | null;
  features: DigitizedFeature[];
  busy: boolean;
  onAutoExtract: (sensitivity: number) => void;
  onAddFeature: (feat: DigitizedFeature) => void;
  onRemoveFeature: (id: string) => void;
  onClearFeatures: () => void;
  onProceed: () => void;
}

export function DigitizeStage({
  sr,
  features,
  busy,
  onAutoExtract,
  onAddFeature,
  onRemoveFeature,
  onClearFeatures,
  onProceed,
}: DigitizeStageProps) {
  const [sensitivity, setSensitivity] = useState(65);
  const [drawKind, setDrawKind] = useState<GeometryKind | "none">("none");
  const [activeLayer, setActiveLayer] = useState<VectorLayerType>("parcel");
  const [draftPoints, setDraftPoints] = useState<NormPoint[]>([]);
  const [visibleLayers, setVisibleLayers] = useState<Record<VectorLayerType, boolean>>({
    parcel: true,
    road: true,
    structure: true,
  });
  const [showJson, setShowJson] = useState(false);

  if (!sr) return null;

  const commitDraft = () => {
    const minPts = drawKind === "polygon" ? 3 : drawKind === "polyline" ? 2 : 1;
    if (drawKind === "none" || draftPoints.length < minPts) return;
    onAddFeature({
      id: `manual-${Date.now()}`,
      label: `${LAYER_META[activeLayer].label.slice(0, -1)} #${features.length + 1}`,
      layer: activeLayer,
      kind: drawKind,
      points: draftPoints,
      source: "manual",
    });
    setDraftPoints([]);
  };

  const handleCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
    if (drawKind === "none") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    if (drawKind === "point") {
      onAddFeature({
        id: `manual-${Date.now()}`,
        label: `Point #${features.length + 1}`,
        layer: activeLayer,
        kind: "point",
        points: [{ x, y }],
        source: "manual",
      });
      return;
    }
    setDraftPoints((prev) => [...prev, { x, y }]);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">6. Digitization</h2>
            <p className="font-mono text-xs text-muted-foreground">
              {features.length} vector features ·{" "}
              {drawKind === "none"
                ? "Auto-extract or pick a draw tool"
                : `Click map to add ${drawKind} vertices`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {draftPoints.length > 0 && (
              <>
                <Button
                  size="sm"
                  onClick={commitDraft}
                  disabled={draftPoints.length < (drawKind === "polygon" ? 3 : 2)}
                  className="gap-1"
                >
                  <Check className="h-3.5 w-3.5" />
                  Finish ({draftPoints.length})
                </Button>
                <Button size="sm" variant="outline" onClick={() => setDraftPoints([])}>
                  Cancel
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" onClick={() => setShowJson((s) => !s)}>
              {showJson ? "Hide GeoJSON" : "Preview GeoJSON"}
            </Button>
          </div>
        </div>

        <div className="workbench-grid flex min-h-[380px] flex-1 flex-col items-center justify-center p-5">
          <div
            onClick={handleCanvasClick}
            className={cn(
              "relative inline-block max-w-full overflow-hidden rounded border border-border/60 shadow-lg",
              drawKind !== "none" && "cursor-crosshair",
            )}
          >
            <img
              src={sr.src}
              alt="Super-resolved mosaic for digitization"
              className="block max-h-[430px] w-auto max-w-full select-none"
            />
            <VectorOverlay
              features={features}
              visibleLayers={visibleLayers}
              draftPoints={draftPoints}
              draftKind={drawKind === "none" ? "polygon" : drawKind}
              draftLayer={activeLayer}
            />
          </div>
          {showJson && (
            <pre className="mt-4 max-h-48 w-full overflow-auto rounded-md border border-border bg-card p-3 font-mono text-[11px] text-foreground">
              {buildGeoJson(features, sr.width, sr.height, null, "EPSG:4326")}
            </pre>
          )}
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold tracking-wide text-muted-foreground uppercase">
                Auto-Vectorize
              </span>
              <span className="font-mono text-muted-foreground">{sensitivity}%</span>
            </div>
            <Slider
              min={15}
              max={95}
              step={5}
              value={[sensitivity]}
              onValueChange={(v) => setSensitivity(v[0] ?? 65)}
            />
            <Button
              variant="secondary"
              size="sm"
              className="w-full gap-1.5"
              disabled={busy}
              onClick={() => onAutoExtract(sensitivity)}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {busy ? "Extracting Vectors…" : "Auto-Extract Features"}
            </Button>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Manual Trace Tool
            </span>
            <div className="grid grid-cols-4 gap-1">
              {(["none", "polygon", "polyline", "point"] as const).map((k) => (
                <Button
                  variant="ghost"
                  key={k}
                  type="button"
                  onClick={() => {
                    setDrawKind(k);
                    setDraftPoints([]);
                  }}
                  className={cn(
                    "rounded border py-1 text-[11px] font-medium capitalize transition-colors",
                    drawKind === k
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-secondary",
                  )}
                >
                  {k === "none" ? "View" : k === "polyline" ? "Line" : k}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(["parcel", "road", "structure"] as const).map((layer) => (
                <Button
                  variant="ghost"
                  key={layer}
                  type="button"
                  onClick={() => setActiveLayer(layer)}
                  className={cn(
                    "flex items-center justify-center gap-1 rounded border py-1 text-[11px] font-medium transition-colors",
                    activeLayer === layer
                      ? "border-primary bg-accent text-accent-foreground"
                      : "border-border bg-background text-muted-foreground hover:bg-secondary",
                  )}
                >
                  <PenTool className="h-3 w-3" />
                  {LAYER_META[layer].label}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Layers & Features ({features.length})
              </span>
              {features.length > 0 && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={onClearFeatures}
                  className="text-[11px] text-destructive hover:underline"
                >
                  Clear all
                </Button>
              )}
            </div>
            <div className="flex gap-1.5">
              {(["parcel", "road", "structure"] as const).map((layer) => (
                <Button
                  variant="ghost"
                  key={layer}
                  type="button"
                  onClick={() => setVisibleLayers((v) => ({ ...v, [layer]: !v[layer] }))}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px]",
                    visibleLayers[layer]
                      ? "border-border bg-muted/60 text-foreground"
                      : "border-border/50 text-muted-foreground line-through",
                  )}
                >
                  {visibleLayers[layer] ? (
                    <Eye className="h-3 w-3" />
                  ) : (
                    <EyeOff className="h-3 w-3" />
                  )}
                  {LAYER_META[layer].label}
                </Button>
              ))}
            </div>
            <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
              {features.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between rounded border border-border px-2 py-1 text-xs"
                >
                  <span className="truncate font-medium text-foreground">
                    {f.label}{" "}
                    <span className="font-mono text-[10px] text-muted-foreground">({f.kind})</span>
                  </span>
                  <Button
                    variant="ghost"
                    type="button"
                    aria-label={`Delete ${f.label}`}
                    onClick={() => onRemoveFeature(f.id)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <Button onClick={onProceed} className="w-full gap-1.5">
          Continue to GEOref
          <ArrowRight className="h-4 w-4" />
        </Button>
      </aside>
    </div>
  );
}

interface GeorefStageProps {
  sr: SuperResOutput | null;
  features: DigitizedFeature[];
  crs: CrsCode;
  gcps: GroundControlPoint[];
  onChangeCrs: (crs: CrsCode) => void;
  onAddGcp: (gcp: GroundControlPoint) => void;
  onUpdateGcp: (id: string, patch: Partial<Pick<GroundControlPoint, "geoX" | "geoY">>) => void;
  onRemoveGcp: (id: string) => void;
  onLoadSampleGcps: () => void;
}

export function GeorefStage({
  sr,
  features,
  crs,
  gcps,
  onChangeCrs,
  onAddGcp,
  onUpdateGcp,
  onRemoveGcp,
  onLoadSampleGcps,
}: GeorefStageProps) {
  const solution = useMemo(
    () => (sr ? solveAffineGeoref(gcps, sr.width, sr.height) : null),
    [gcps, sr],
  );

  if (!sr) return null;

  const handleMapClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const px = Math.round(nx * sr.width);
    const py = Math.round(ny * sr.height);
    const geoX = solution
      ? Number((solution.a * px + solution.b * py + solution.c).toFixed(6))
      : Number((77.2 + nx * 0.012).toFixed(6));
    const geoY = solution
      ? Number((solution.d * px + solution.e * py + solution.f).toFixed(6))
      : Number((28.62 - ny * 0.006).toFixed(6));
    onAddGcp({
      id: `gcp-${Date.now()}`,
      name: `GCP-${gcps.length + 1}`,
      px,
      py,
      geoX,
      geoY,
    });
  };

  const allVisible: Record<VectorLayerType, boolean> = {
    parcel: true,
    road: true,
    structure: true,
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <section className="panel-section flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">7. GEOref (Georeferencing)</h2>
            <p className="font-mono text-xs text-muted-foreground">
              Click map to place Ground Control Points (min. 3 for affine transform)
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={onLoadSampleGcps} className="gap-1.5">
            <Crosshair className="h-3.5 w-3.5" />
            Auto-Place 4 GCPs
          </Button>
        </div>

        <div className="workbench-grid flex min-h-[380px] flex-1 flex-col items-center justify-center p-5">
          <div
            onClick={handleMapClick}
            className="relative inline-block max-w-full cursor-crosshair overflow-hidden rounded border border-border/60 shadow-lg"
          >
            <img
              src={sr.src}
              alt="Mosaic for georeferencing"
              className="block max-h-[430px] w-auto max-w-full select-none"
            />
            <VectorOverlay features={features} visibleLayers={allVisible} />
            {gcps.map((g, i) => (
              <div
                key={g.id}
                style={{ left: `${(g.px / sr.width) * 100}%`, top: `${(g.py / sr.height) * 100}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-canvas-ink bg-signal font-mono text-[10px] font-bold text-signal-foreground shadow">
                  {i + 1}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <aside className="panel-section flex flex-col justify-between gap-4 p-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Coordinate Reference System
            </h3>
            <select
              aria-label="Coordinate Reference System"
              value={crs}
              onChange={(e) => onChangeCrs(e.target.value as CrsCode)}
              className="rounded-md border border-input bg-background px-2 py-1 font-mono text-xs text-foreground"
            >
              <option value="EPSG:4326">EPSG:4326 (WGS84)</option>
              <option value="EPSG:3857">EPSG:3857 (Web Mercator)</option>
              <option value="EPSG:32643">EPSG:32643 (UTM 43N)</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/60 p-3 font-mono text-xs">
            <div>
              <p className="text-[10px] text-muted-foreground uppercase">Affine RMSE</p>
              <p className="text-base font-semibold text-foreground">
                {solution ? `${solution.rmsePx.toFixed(2)} px` : "Need ≥ 3 GCPs"}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-muted-foreground uppercase">Status</p>
              <p
                className={cn(
                  "text-sm font-semibold",
                  solution ? "text-stage-done" : "text-muted-foreground",
                )}
              >
                {solution ? "Georeferenced" : `${gcps.length}/3 placed`}
              </p>
            </div>
            {solution && (
              <div className="col-span-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                Bounds: {solution.bounds.minX.toFixed(4)}..{solution.bounds.maxX.toFixed(4)} E,{" "}
                {solution.bounds.minY.toFixed(4)}..{solution.bounds.maxY.toFixed(4)} N
              </div>
            )}
          </div>

          <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
            {gcps.length === 0 && (
              <p className="rounded border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
                Click landmarks on the mosaic or click &ldquo;Auto-Place 4 GCPs&rdquo; to bind map
                coordinates.
              </p>
            )}
            {gcps.map((g, idx) => {
              const res = solution?.residuals.find((r) => r.id === g.id);
              return (
                <div key={g.id} className="space-y-1.5 rounded-md border border-border p-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1 font-mono font-semibold text-foreground">
                      <MapPin className="h-3 w-3 text-signal" />#{idx + 1} ({g.px}, {g.py} px)
                    </span>
                    <div className="flex items-center gap-2">
                      {res && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          err {res.distPx.toFixed(2)}px
                        </span>
                      )}
                      <Button
                        variant="ghost"
                        type="button"
                        aria-label={`Remove ${g.name}`}
                        onClick={() => onRemoveGcp(g.id)}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <Input
                      type="number"
                      step="0.0001"
                      aria-label={`${g.name} Longitude or X`}
                      value={g.geoX}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) onUpdateGcp(g.id, { geoX: v });
                      }}
                      className="h-7 font-mono text-xs"
                    />
                    <Input
                      type="number"
                      step="0.0001"
                      aria-label={`${g.name} Latitude or Y`}
                      value={g.geoY}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v)) onUpdateGcp(g.id, { geoY: v });
                      }}
                      className="h-7 font-mono text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <Button
            className="w-full gap-1.5"
            disabled={!solution}
            onClick={() =>
              downloadTextFile(
                "geopipe-vectors.geojson",
                buildGeoJson(features, sr.width, sr.height, solution, crs),
              )
            }
          >
            <Download className="h-4 w-4" />
            Export Georeferenced GeoJSON
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!solution}
              onClick={() =>
                solution &&
                downloadTextFile("geopipe-mosaic.pgw", buildWorldFile(solution), "text/plain")
              }
            >
              World File (.pgw)
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                const a = document.createElement("a");
                a.href = sr.src;
                a.download = "geopipe-mosaic-sr.png";
                a.click();
              }}
            >
              Mosaic PNG
            </Button>
          </div>
        </div>
      </aside>
    </div>
  );
}
