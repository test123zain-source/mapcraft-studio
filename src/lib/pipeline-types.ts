export type StageId = "raw" | "background" | "crop" | "mosaic" | "sr" | "digitize" | "georef";

export interface BackgroundRemovalConfig {
  tolerance: number;
  softness: number;
}

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface RawImageItem {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  crop: CropMargins;
  backgroundSrc?: string;
  backgroundRemovedPct?: number;
  croppedSrc?: string;
  croppedWidth?: number;
  croppedHeight?: number;
}

export type MosaicLayout = "horizontal" | "vertical" | "grid";

export interface MosaicConfig {
  layout: MosaicLayout;
  overlapPct: number;
  feather: boolean;
  gapPx: number;
}

export interface MosaicOutput {
  src: string;
  width: number;
  height: number;
  tileCount: number;
}

export interface SuperResConfig {
  scale: 2 | 4;
  sharpen: number;
  contrast: number;
  denoise: number;
}

export interface SuperResOutput {
  src: string;
  width: number;
  height: number;
  scale: 2 | 4;
  psnrGainDb: number;
}

export type VectorLayerType = "parcel" | "road" | "structure";
export type GeometryKind = "polygon" | "polyline" | "point";

export interface NormPoint {
  x: number;
  y: number;
}

export interface DigitizedFeature {
  id: string;
  label: string;
  layer: VectorLayerType;
  kind: GeometryKind;
  points: NormPoint[];
  source: "auto" | "manual";
}

export type CrsCode = "EPSG:4326" | "EPSG:3857" | "EPSG:32643";

export interface GroundControlPoint {
  id: string;
  name: string;
  px: number;
  py: number;
  geoX: number;
  geoY: number;
}

export interface AffineSolution {
  /** geoX = a * px + b * py + c */
  a: number;
  b: number;
  c: number;
  /** geoY = d * px + e * py + f */
  d: number;
  e: number;
  f: number;
  rmsePx: number;
  residuals: Array<{ id: string; dx: number; dy: number; distPx: number }>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface StageMeta {
  id: StageId;
  step: number;
  label: string;
  short: string;
  description: string;
}

export const PIPELINE_STAGES: StageMeta[] = [
  { id: "raw", step: 1, label: "Raw Imgs", short: "Raw", description: "Ingest raw aerial or map frames" },
  { id: "background", step: 2, label: "BG Remove", short: "BG Remove", description: "Make connected border backgrounds transparent" },
  { id: "crop", step: 3, label: "Cropping", short: "Crop", description: "Trim borders & fiducial margins" },
  { id: "mosaic", step: 4, label: "Mosaicking", short: "Mosaic", description: "Merge cropped frames with seam blend" },
  { id: "sr", step: 5, label: "Super Resolution", short: "Super-Res", description: "Upscale & recover crisp edge detail" },
  { id: "digitize", step: 6, label: "Digitization", short: "Digitize", description: "Extract & trace vector map features" },
  { id: "georef", step: 7, label: "GEOref", short: "GEOref", description: "Bind GCPs, solve RMSE & export GIS" },
];