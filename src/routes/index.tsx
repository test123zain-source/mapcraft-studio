import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChevronRight, Circle, Layers, ScanLine } from "lucide-react";
import { StageRail } from "@/components/pipeline/StageRail";
import { CropStage, RawImgsStage } from "@/components/pipeline/StageRawAndCrop";
import { BackgroundRemovalStage } from "@/components/pipeline/StageBackgroundRemoval";
import { MosaicStage, SuperResStage } from "@/components/pipeline/StageMosaicAndSR";
import { DigitizeStage, GeorefStage } from "@/components/pipeline/StageDigitizeAndGeoref";
import {
  autoExtractFeatures,
  cropImageItem,
  generateSampleSurveyTiles,
  loadImageElement,
  mergeMosaic,
  removeImageBackground,
  runSuperResolution,
} from "@/lib/pipeline-engine";
import type {
  BackgroundRemovalConfig,
  CropMargins,
  CrsCode,
  DigitizedFeature,
  GroundControlPoint,
  MosaicConfig,
  MosaicOutput,
  RawImageItem,
  StageId,
  SuperResConfig,
  SuperResOutput,
} from "@/lib/pipeline-types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "GeoPipe — Raw to GEOref Imagery Pipeline" },
      {
        name: "description",
        content:
          "Interactive geospatial imagery pipeline: raw images, background removal, cropping, mosaicking, super resolution, digitization, and georeferencing.",
      },
      { property: "og:title", content: "GeoPipe — Raw to GEOref Imagery Pipeline" },
      {
        property: "og:description",
        content:
          "Run raw imagery through background removal, cropping, mosaicking, super resolution, vector digitization, and affine georeferencing.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PipelineWorkbench,
});

function makeDefaultGcps(w: number, h: number): GroundControlPoint[] {
  return [
    {
      id: "gcp-1",
      name: "GCP-1",
      px: Math.round(w * 0.08),
      py: Math.round(h * 0.12),
      geoX: 77.2012,
      geoY: 28.6194,
    },
    {
      id: "gcp-2",
      name: "GCP-2",
      px: Math.round(w * 0.92),
      py: Math.round(h * 0.14),
      geoX: 77.2118,
      geoY: 28.6192,
    },
    {
      id: "gcp-3",
      name: "GCP-3",
      px: Math.round(w * 0.9),
      py: Math.round(h * 0.88),
      geoX: 77.2116,
      geoY: 28.6144,
    },
    {
      id: "gcp-4",
      name: "GCP-4",
      px: Math.round(w * 0.1),
      py: Math.round(h * 0.86),
      geoX: 77.2014,
      geoY: 28.6146,
    },
  ];
}

function PipelineWorkbench() {
  const [activeStage, setActiveStage] = useState<StageId>("raw");
  const [images, setImages] = useState<RawImageItem[]>([]);
  const [selectedCropId, setSelectedCropId] = useState("");
  const [backgroundConfig, setBackgroundConfig] = useState<BackgroundRemovalConfig>({
    tolerance: 32,
    softness: 1,
  });
  const [mosaicConfig, setMosaicConfig] = useState<MosaicConfig>({
    layout: "horizontal",
    overlapPct: 16,
    feather: true,
    gapPx: 0,
  });
  const [mosaicOut, setMosaicOut] = useState<MosaicOutput | null>(null);
  const [srConfig, setSrConfig] = useState<SuperResConfig>({
    scale: 2,
    sharpen: 58,
    contrast: 22,
    denoise: 12,
  });
  const [srOut, setSrOut] = useState<SuperResOutput | null>(null);
  const [features, setFeatures] = useState<DigitizedFeature[]>([]);
  const [crs, setCrs] = useState<CrsCode>("EPSG:4326");
  const [gcps, setGcps] = useState<GroundControlPoint[]>([]);
  const [busy, setBusy] = useState(false);
  const [runningAll, setRunningAll] = useState(false);

  useEffect(() => {
    const samples = generateSampleSurveyTiles();
    setImages(samples);
    if (samples[0]) setSelectedCropId(samples[0].id);
  }, []);

  const invalidateDownstream = (from: "crop" | "mosaic" | "sr") => {
    if (from === "crop") {
      setMosaicOut(null);
      setSrOut(null);
      setFeatures([]);
      setGcps([]);
    } else if (from === "mosaic") {
      setSrOut(null);
      setFeatures([]);
      setGcps([]);
    } else {
      setFeatures([]);
      setGcps([]);
    }
  };

  const handleLoadSamples = () => {
    const samples = generateSampleSurveyTiles();
    setImages(samples);
    if (samples[0]) setSelectedCropId(samples[0].id);
    invalidateDownstream("crop");
    toast.success("Loaded 3 sample aerial survey sheets");
  };

  const handleAddFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      toast.error("Please choose PNG, JPEG, or WebP images.");
      return;
    }
    const loaded: RawImageItem[] = [];
    for (const file of files) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(new Error("Read failed"));
        reader.readAsDataURL(file);
      });
      const img = await loadImageElement(dataUrl);
      loaded.push({
        id: `raw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        src: dataUrl,
        width: img.width,
        height: img.height,
        crop: { top: 0, right: 0, bottom: 0, left: 0 },
      });
    }
    setImages((prev) => {
      const next = [...prev, ...loaded];
      if (!selectedCropId && next[0]) setSelectedCropId(next[0].id);
      return next;
    });
    invalidateDownstream("crop");
    toast.success(`Added ${loaded.length} raw image${loaded.length > 1 ? "s" : ""}`);
  };

  const handleRunBackgroundRemoval = async (
    sourceItems: RawImageItem[] = images,
  ): Promise<RawImageItem[] | null> => {
    setBusy(true);
    try {
      const cleaned = await Promise.all(
        sourceItems.map(async (item) => {
          const res = await removeImageBackground(item, backgroundConfig);
          const {
            croppedSrc: _croppedSrc,
            croppedWidth: _croppedWidth,
            croppedHeight: _croppedHeight,
            ...base
          } = item;
          return {
            ...base,
            backgroundSrc: res.src,
            backgroundRemovedPct: res.removedPct,
          };
        }),
      );
      setImages(cleaned);
      invalidateDownstream("crop");
      return cleaned;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Background removal failed");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleSkipBackgroundRemoval = (): RawImageItem[] => {
    const kept = images.map((item) => {
      const {
        croppedSrc: _croppedSrc,
        croppedWidth: _croppedWidth,
        croppedHeight: _croppedHeight,
        ...base
      } = item;
      return { ...base, backgroundSrc: item.src, backgroundRemovedPct: 0 };
    });
    setImages(kept);
    invalidateDownstream("crop");
    return kept;
  };

  const handleRunCrop = async (sourceItems: RawImageItem[] = images): Promise<RawImageItem[]> => {
    setBusy(true);
    try {
      const cropped = await Promise.all(
        sourceItems.map(async (item) => {
          const res = await cropImageItem(item);
          return {
            ...item,
            croppedSrc: res.src,
            croppedWidth: res.width,
            croppedHeight: res.height,
          };
        }),
      );
      setImages(cropped);
      invalidateDownstream("crop");
      return cropped;
    } finally {
      setBusy(false);
    }
  };

  const handleMerge = async (
    sourceItems: RawImageItem[] = images,
  ): Promise<MosaicOutput | null> => {
    setBusy(true);
    try {
      const out = await mergeMosaic(sourceItems, mosaicConfig);
      setMosaicOut(out);
      invalidateDownstream("mosaic");
      return out;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Mosaic failed");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleRunSR = async (
    sourceMosaic: MosaicOutput | null = mosaicOut,
  ): Promise<SuperResOutput | null> => {
    if (!sourceMosaic) return null;
    setBusy(true);
    try {
      const out = await runSuperResolution(sourceMosaic, srConfig);
      setSrOut(out);
      invalidateDownstream("sr");
      return out;
    } finally {
      setBusy(false);
    }
  };

  const handleAutoExtract = async (
    sensitivity: number,
    targetSr: SuperResOutput | null = srOut,
  ) => {
    if (!targetSr) return;
    setBusy(true);
    try {
      const extracted = await autoExtractFeatures(targetSr, sensitivity);
      setFeatures(extracted);
      toast.success(`Extracted ${extracted.length} vector features`);
    } finally {
      setBusy(false);
    }
  };

  const handleRunFullPipeline = async () => {
    if (images.length === 0) return;
    setRunningAll(true);
    try {
      const cleaned = await handleRunBackgroundRemoval();
      if (!cleaned) return;
      const cropped = await handleRunCrop(cleaned);
      const merged = await handleMerge(cropped);
      const sr = await handleRunSR(merged);
      if (sr) {
        const extracted = await autoExtractFeatures(sr, 65);
        setFeatures(extracted);
        setGcps(makeDefaultGcps(sr.width, sr.height));
        setActiveStage("georef");
        toast.success("Completed all 7 pipeline stages through GEOref");
      }
    } finally {
      setRunningAll(false);
    }
  };

  const hasBackgroundRemoved = images.length > 0 && images.every((i) => Boolean(i.backgroundSrc));
  const hasCropped = images.length > 0 && images.every((i) => Boolean(i.croppedSrc));
  const completed: Record<StageId, boolean> = {
    raw: images.length > 0,
    background: hasBackgroundRemoved,
    crop: hasCropped,
    mosaic: Boolean(mosaicOut),
    sr: Boolean(srOut),
    digitize: features.length > 0,
    georef: gcps.length >= 3,
  };
  const unlocked: Record<StageId, boolean> = {
    raw: true,
    background: images.length > 0,
    crop: hasBackgroundRemoved,
    mosaic: hasCropped,
    sr: Boolean(mosaicOut),
    digitize: Boolean(srOut),
    georef: Boolean(srOut),
  };

  const stageTitles: Record<StageId, string> = {
    raw: "Raw imagery",
    background: "Background removal",
    crop: "Cropping",
    mosaic: "Mosaicking",
    sr: "Super resolution",
    digitize: "Digitization",
    georef: "Georeferencing",
  };
  const stageNumbers: Record<StageId, number> = {
    raw: 1,
    background: 2,
    crop: 3,
    mosaic: 4,
    sr: 5,
    digitize: 6,
    georef: 7,
  };

  return (
    <div className="pipeline-app min-h-screen bg-background text-foreground">
      <StageRail
        activeStage={activeStage}
        completed={completed}
        unlocked={unlocked}
        runningAll={runningAll}
        canRunFull={images.length > 0}
        onSelectStage={setActiveStage}
        onRunFullPipeline={handleRunFullPipeline}
      />

      <div className="pipeline-main">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-7 py-4">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Layers className="size-4" />
            <span>Workspace</span>
            <ChevronRight className="size-3" />
            <span className="font-medium text-foreground">Imagery pipeline</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Circle className="size-1.5 fill-stage-done text-stage-done" />
              {busy || runningAll ? "Processing" : "Ready to process"}
            </span>
            <div className="flex size-7 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold">
              GP
            </div>
          </div>
        </header>
        <main className="workspace-content mx-auto w-full max-w-[1500px] px-7 py-7">
          <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 font-mono text-[10px] font-medium text-primary">
                STAGE 0{stageNumbers[activeStage]} / 07
              </p>
              <h2 className="text-3xl font-semibold leading-tight">{stageTitles[activeStage]}</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                {activeStage === "raw"
                  ? "Your source frames. The starting point for every great map."
                  : "Aerial survey · Current batch"}
              </p>
            </div>
            <span className="flex items-center gap-2 border-l border-border pl-4 font-mono text-[11px] text-muted-foreground">
              <ScanLine className="size-4 text-primary" />
              {images.length} SOURCE FRAMES
            </span>
          </div>
          {activeStage === "raw" && (
            <RawImgsStage
              images={images}
              onAddFiles={handleAddFiles}
              onLoadSamples={handleLoadSamples}
              onRemove={(id) => {
                setImages((prev) => prev.filter((i) => i.id !== id));
                invalidateDownstream("crop");
              }}
              onReorder={(idx, delta) => {
                setImages((prev) => {
                  const next = [...prev];
                  const target = idx + delta;
                  const a = next[idx];
                  const b = next[target];
                  if (!a || !b) return prev;
                  next[idx] = b;
                  next[target] = a;
                  return next;
                });
                invalidateDownstream("crop");
              }}
              onProceed={() => {
                if (images[0] && !images.some((i) => i.id === selectedCropId)) {
                  setSelectedCropId(images[0].id);
                }
                setActiveStage("background");
              }}
            />
          )}

          {activeStage === "background" && (
            <BackgroundRemovalStage
              images={images}
              selectedId={selectedCropId}
              config={backgroundConfig}
              busy={busy}
              onSelectId={setSelectedCropId}
              onChangeConfig={setBackgroundConfig}
              onRun={async () => {
                const cleaned = await handleRunBackgroundRemoval();
                if (cleaned) {
                  const removed =
                    cleaned.reduce((sum, item) => sum + (item.backgroundRemovedPct ?? 0), 0) /
                    cleaned.length;
                  toast.success(
                    `Backgrounds removed · ${removed.toFixed(1)}% average transparency`,
                  );
                }
              }}
              onSkip={() => {
                handleSkipBackgroundRemoval();
                toast.success("Kept original backgrounds for this batch");
              }}
              onProceed={() => setActiveStage("crop")}
            />
          )}

          {activeStage === "crop" && (
            <CropStage
              images={images}
              selectedId={selectedCropId}
              busy={busy}
              onSelectId={setSelectedCropId}
              onUpdateCrop={(id, crop: CropMargins) => {
                setImages((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, crop } : item)),
                );
              }}
              onApplyAll={(crop: CropMargins) => {
                setImages((prev) => prev.map((item) => ({ ...item, crop })));
                toast.success("Applied crop margins to all frames");
              }}
              onRunCrop={async () => {
                await handleRunCrop();
                setActiveStage("mosaic");
                toast.success("Cropped all frames");
              }}
            />
          )}

          {activeStage === "mosaic" && (
            <MosaicStage
              images={images}
              config={mosaicConfig}
              output={mosaicOut}
              busy={busy}
              onChangeConfig={setMosaicConfig}
              onMerge={async () => {
                const out = await handleMerge();
                if (out)
                  toast.success(
                    `Merged ${out.tileCount} tiles into ${out.width}×${out.height} mosaic`,
                  );
              }}
              onProceed={() => setActiveStage("sr")}
            />
          )}

          {activeStage === "sr" && (
            <SuperResStage
              mosaic={mosaicOut}
              config={srConfig}
              output={srOut}
              busy={busy}
              onChangeConfig={setSrConfig}
              onRunSR={async () => {
                const out = await handleRunSR();
                if (out) toast.success(`Super-resolved to ${out.width}×${out.height} px`);
              }}
              onProceed={() => setActiveStage("digitize")}
            />
          )}

          {activeStage === "digitize" && (
            <DigitizeStage
              sr={srOut}
              features={features}
              busy={busy}
              onAutoExtract={(s) => handleAutoExtract(s)}
              onAddFeature={(feat) => setFeatures((prev) => [...prev, feat])}
              onRemoveFeature={(id) => setFeatures((prev) => prev.filter((f) => f.id !== id))}
              onClearFeatures={() => setFeatures([])}
              onProceed={() => setActiveStage("georef")}
            />
          )}

          {activeStage === "georef" && (
            <GeorefStage
              sr={srOut}
              features={features}
              crs={crs}
              gcps={gcps}
              onChangeCrs={setCrs}
              onAddGcp={(g) => setGcps((prev) => [...prev, g])}
              onUpdateGcp={(id, patch) =>
                setGcps((prev) => prev.map((g) => (g.id === id ? { ...g, ...patch } : g)))
              }
              onRemoveGcp={(id) => setGcps((prev) => prev.filter((g) => g.id !== id))}
              onLoadSampleGcps={() => {
                if (srOut) {
                  setGcps(makeDefaultGcps(srOut.width, srOut.height));
                  toast.success("Placed 4 corner Ground Control Points");
                }
              }}
            />
          )}
        </main>
        <footer className="mx-7 flex flex-wrap items-center justify-between gap-2 border-t border-border py-4 font-mono text-[10px] text-muted-foreground">
          <span>GEOPIPE WORKSPACE</span>
          <span>PNG · JPEG · WEBP → GEOJSON · PGW</span>
        </footer>
      </div>
    </div>
  );
}
