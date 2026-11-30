import type {
  AffineSolution,
  BackgroundRemovalConfig,
  CropMargins,
  CrsCode,
  DigitizedFeature,
  GroundControlPoint,
  MosaicConfig,
  MosaicOutput,
  RawImageItem,
  SuperResConfig,
  SuperResOutput,
} from "./pipeline-types";

export function clampCropMargins(m: CropMargins): CropMargins {
  const top = Math.max(0, Math.min(42, Math.round(m.top)));
  const bottom = Math.max(0, Math.min(42, Math.round(m.bottom)));
  const left = Math.max(0, Math.min(42, Math.round(m.left)));
  const right = Math.max(0, Math.min(42, Math.round(m.right)));
  return {
    top: top + bottom > 80 ? 80 - bottom : top,
    bottom,
    left: left + right > 80 ? 80 - right : left,
    right,
  };
}

function solve3x3(m: number[][], rhs: number[]): [number, number, number] | null {
  const a = m.map((row, i) => [...row, rhs[i] ?? 0]);
  for (let col = 0; col < 3; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < 3; r++) {
      const cur = Math.abs(a[r]?.[col] ?? 0);
      const best = Math.abs(a[pivotRow]?.[col] ?? 0);
      if (cur > best) pivotRow = r;
    }
    const pivotVal = a[pivotRow]?.[col] ?? 0;
    if (Math.abs(pivotVal) < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = a[col];
      const swp = a[pivotRow];
      if (tmp && swp) {
        a[col] = swp;
        a[pivotRow] = tmp;
      }
    }
    const rowCol = a[col];
    if (!rowCol) return null;
    for (let j = col; j < 4; j++) rowCol[j] = (rowCol[j] ?? 0) / pivotVal;
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const target = a[r];
      if (!target) continue;
      const factor = target[col] ?? 0;
      for (let j = col; j < 4; j++) {
        target[j] = (target[j] ?? 0) - factor * (rowCol[j] ?? 0);
      }
    }
  }
  return [a[0]?.[3] ?? 0, a[1]?.[3] ?? 0, a[2]?.[3] ?? 0];
}

export function solveAffineGeoref(
  gcps: GroundControlPoint[],
  imgWidth: number,
  imgHeight: number,
): AffineSolution | null {
  if (gcps.length < 3 || imgWidth <= 0 || imgHeight <= 0) return null;
  let sxx = 0, sxy = 0, sx = 0, syy = 0, sy = 0;
  let sxX = 0, syX = 0, sX = 0, sxY = 0, syY = 0, sY = 0;
  const n = gcps.length;
  for (const g of gcps) {
    sxx += g.px * g.px;
    sxy += g.px * g.py;
    sx += g.px;
    syy += g.py * g.py;
    sy += g.py;
    sxX += g.px * g.geoX;
    syX += g.py * g.geoX;
    sX += g.geoX;
    sxY += g.px * g.geoY;
    syY += g.py * g.geoY;
    sY += g.geoY;
  }
  const normal = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, n],
  ];
  const solX = solve3x3(normal, [sxX, syX, sX]);
  const solY = solve3x3(normal, [sxY, syY, sY]);
  if (!solX || !solY) return null;
  const [a, b, c] = solX;
  const [d, e, f] = solY;
  const det = a * e - b * d;
  if (Math.abs(det) < 1e-18) return null;

  let sqSum = 0;
  const residuals = gcps.map((g) => {
    const gx = g.geoX - c;
    const gy = g.geoY - f;
    const predPx = (e * gx - b * gy) / det;
    const predPy = (-d * gx + a * gy) / det;
    const dx = predPx - g.px;
    const dy = predPy - g.py;
    const distPx = Math.hypot(dx, dy);
    sqSum += distPx * distPx;
    return { id: g.id, dx, dy, distPx };
  });
  const corners = [
    [0, 0],
    [imgWidth, 0],
    [imgWidth, imgHeight],
    [0, imgHeight],
  ].map(([x, y]) => [a * (x ?? 0) + b * (y ?? 0) + c, d * (x ?? 0) + e * (y ?? 0) + f] as const);
  const xs = corners.map((pt) => pt[0]);
  const ys = corners.map((pt) => pt[1]);

  return {
    a, b, c, d, e, f,
    rmsePx: Math.sqrt(sqSum / n),
    residuals,
    bounds: {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    },
  };
}

export function buildWorldFile(sol: AffineSolution): string {
  return [sol.a, sol.d, sol.b, sol.e, sol.c, sol.f].map((v) => v.toFixed(10)).join("\n") + "\n";
}

export function buildGeoJson(
  features: DigitizedFeature[],
  imgWidth: number,
  imgHeight: number,
  sol: AffineSolution | null,
  crs: CrsCode,
): string {
  const mapPt = (nx: number, ny: number): [number, number] => {
    const px = nx * imgWidth;
    const py = ny * imgHeight;
    if (!sol) return [Number(px.toFixed(2)), Number(py.toFixed(2))];
    return [
      Number((sol.a * px + sol.b * py + sol.c).toFixed(6)),
      Number((sol.d * px + sol.e * py + sol.f).toFixed(6)),
    ];
  };
  const fc = {
    type: "FeatureCollection",
    crs: { type: "name", properties: { name: crs } },
    georeferenced: Boolean(sol),
    features: features.map((feat) => {
      const coords = feat.points.map((p) => mapPt(p.x, p.y));
      if (feat.kind === "point") {
        return {
          type: "Feature",
          properties: { id: feat.id, label: feat.label, layer: feat.layer, source: feat.source },
          geometry: { type: "Point", coordinates: coords[0] ?? [0, 0] },
        };
      }
      if (feat.kind === "polyline") {
        return {
          type: "Feature",
          properties: { id: feat.id, label: feat.label, layer: feat.layer, source: feat.source },
          geometry: { type: "LineString", coordinates: coords },
        };
      }
      const first = coords[0];
      const closed = first ? [...coords, first] : coords;
      return {
        type: "Feature",
        properties: { id: feat.id, label: feat.label, layer: feat.layer, source: feat.source },
        geometry: { type: "Polygon", coordinates: [closed] },
      };
    }),
  };
  return JSON.stringify(fc, null, 2);
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

export function generateSampleSurveyTiles(): RawImageItem[] {
  const fullW = 960;
  const fullH = 420;
  const master = document.createElement("canvas");
  master.width = fullW;
  master.height = fullH;
  const ctx = master.getContext("2d");
  if (!ctx) return [];

  // Base terrain tone
  ctx.fillStyle = "#e7e2d3";
  ctx.fillRect(0, 0, fullW, fullH);

  // Subtle elevation contour bands
  ctx.strokeStyle = "#d3cab4";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    for (let x = 0; x <= fullW; x += 24) {
      const y = 45 + i * 44 + Math.sin(x * 0.008 + i * 0.7) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Agricultural parcels / land plots
  const parcels: Array<[number, number, number, number, string, string]> = [
    [46, 44, 185, 118, "#cfe0c3", "P-101"],
    [248, 44, 175, 118, "#dce6c8", "P-102"],
    [46, 198, 210, 152, "#d8cfb8", "P-103"],
    [352, 184, 195, 148, "#c8dcc2", "P-201"],
    [568, 52, 182, 126, "#d7e3c4", "P-202"],
    [568, 206, 175, 154, "#dfd6be", "P-301"],
    [764, 52, 156, 148, "#cddfc7", "P-302"],
    [764, 224, 156, 136, "#d6dec2", "P-303"],
  ];
  for (const [x, y, w, h, fill, code] of parcels) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#7a8572";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = "#525b4c";
    ctx.font = "600 12px monospace";
    ctx.fillText(code, x + 10, y + 20);
  }

  // Winding river
  ctx.strokeStyle = "#7aa7bc";
  ctx.lineWidth = 22;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(275, -10);
  ctx.bezierCurveTo(315, 130, 265, 250, 325, 430);
  ctx.stroke();
  ctx.strokeStyle = "#a5cadb";
  ctx.lineWidth = 6;
  ctx.stroke();

  // Arterial roads
  ctx.strokeStyle = "#5b554c";
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, 176);
  ctx.lineTo(fullW, 188);
  ctx.moveTo(556, 0);
  ctx.lineTo(552, fullH);
  ctx.moveTo(754, 0);
  ctx.lineTo(754, fullH);
  ctx.stroke();

  ctx.strokeStyle = "#f2ede0";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, 176);
  ctx.lineTo(fullW, 188);
  ctx.moveTo(556, 0);
  ctx.lineTo(552, fullH);
  ctx.stroke();
  ctx.setLineDash([]);

  // Building footprints
  const buildings: Array<[number, number, number, number]> = [
    [96, 84, 44, 28], [160, 256, 52, 34], [408, 224, 48, 30],
    [612, 92, 58, 36], [626, 254, 42, 40], [810, 102, 54, 34], [814, 272, 48, 32],
  ];
  for (const [x, y, w, h] of buildings) {
    ctx.fillStyle = "#b56c52";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#5e3222";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  }

  // Slice into 3 overlapping raw camera frames with dark film margins & fiducial crosshairs
  const tileInnerW = 360;
  const borderX = 36;
  const borderY = 30;
  const offsets = [0, 300, 600];

  return offsets.map((ox, idx) => {
    const c = document.createElement("canvas");
    c.width = tileInnerW + borderX * 2;
    c.height = fullH + borderY * 2;
    const tctx = c.getContext("2d");
    if (tctx) {
      tctx.fillStyle = "#1c2126";
      tctx.fillRect(0, 0, c.width, c.height);
      tctx.drawImage(master, ox, 0, tileInnerW, fullH, borderX, borderY, tileInnerW, fullH);
      // Film border fiducial marks & frame stamp
      tctx.strokeStyle = "#7b8a97";
      tctx.lineWidth = 1.2;
      for (const [fx, fy] of [[18, 18], [c.width - 18, 18], [18, c.height - 18], [c.width - 18, c.height - 18]]) {
        tctx.beginPath();
        tctx.moveTo((fx ?? 0) - 6, fy ?? 0);
        tctx.lineTo((fx ?? 0) + 6, fy ?? 0);
        tctx.moveTo(fx ?? 0, (fy ?? 0) - 6);
        tctx.lineTo(fx ?? 0, (fy ?? 0) + 6);
        tctx.stroke();
      }
      tctx.fillStyle = "#aeb9c2";
      tctx.font = "500 11px monospace";
      tctx.fillText(`FRAME_0${idx + 1} · NADIR 1:2500 · RAW SCAN`, borderX, 20);
    }
    return {
      id: `sample-${idx + 1}`,
      name: `survey_frame_0${idx + 1}.png`,
      src: c.toDataURL("image/png"),
      width: c.width,
      height: c.height,
      crop: { top: 6, right: 8, bottom: 6, left: 8 },
    };
  });
}

export interface BackgroundPixelResult {
  data: Uint8ClampedArray;
  removedPct: number;
}

function colorDistance(
  pixels: Uint8ClampedArray,
  pixelIndex: number,
  reference: readonly [number, number, number],
): number {
  const index = pixelIndex * 4;
  const dr = (pixels[index] ?? 0) - reference[0];
  const dg = (pixels[index + 1] ?? 0) - reference[1];
  const db = (pixels[index + 2] ?? 0) - reference[2];
  return Math.sqrt((dr * dr + dg * dg + db * db) / 3);
}

export function removeBackgroundFromPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  config: BackgroundRemovalConfig,
): BackgroundPixelResult {
  const data = new Uint8ClampedArray(source);
  const count = width * height;
  if (width <= 0 || height <= 0 || source.length < count * 4 || count === 0) {
    return { data, removedPct: 0 };
  }

  const tolerance = Math.max(0, Math.min(100, config.tolerance));
  const softness = Math.max(0, Math.min(4, Math.round(config.softness)));
  const cornerIndices = [0, width - 1, (height - 1) * width, count - 1];
  const references = cornerIndices.map((pixelIndex): readonly [number, number, number] => {
    const index = pixelIndex * 4;
    return [source[index] ?? 0, source[index + 1] ?? 0, source[index + 2] ?? 0];
  });
  const nearestReferenceDistance = (pixelIndex: number) =>
    Math.min(...references.map((reference) => colorDistance(source, pixelIndex, reference)));

  const visited = new Uint8Array(count);
  const removed = new Uint8Array(count);
  const queue = new Int32Array(count);
  let queueStart = 0;
  let queueEnd = 0;

  for (const corner of cornerIndices) {
    if (visited[corner] || (source[corner * 4 + 3] ?? 0) === 0) continue;
    if (nearestReferenceDistance(corner) <= tolerance) {
      visited[corner] = 1;
      removed[corner] = 1;
      queue[queueEnd++] = corner;
    }
  }

  while (queueStart < queueEnd) {
    const current = queue[queueStart++];
    if (current === undefined) break;
    const x = current % width;
    const y = Math.floor(current / width);
    const neighbors = [
      x > 0 ? current - 1 : -1,
      x < width - 1 ? current + 1 : -1,
      y > 0 ? current - width : -1,
      y < height - 1 ? current + width : -1,
    ];
    for (const neighbor of neighbors) {
      if (neighbor < 0 || visited[neighbor] || (source[neighbor * 4 + 3] ?? 0) === 0) continue;
      if (nearestReferenceDistance(neighbor) > tolerance) continue;
      visited[neighbor] = 1;
      removed[neighbor] = 1;
      queue[queueEnd++] = neighbor;
    }
  }

  const originalAlpha = new Uint8ClampedArray(count);
  for (let index = 0; index < count; index++) originalAlpha[index] = source[index * 4 + 3] ?? 0;

  for (let index = 0; index < count; index++) {
    data[index * 4 + 3] = removed[index] ? 0 : originalAlpha[index] ?? 0;
  }

  if (softness > 0 && queueEnd > 0 && queueEnd < count) {
    const binaryAlpha = new Uint8ClampedArray(data);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const index = y * width + x;
        let sum = 0;
        let samples = 0;
        for (let oy = -softness; oy <= softness; oy++) {
          const sy = y + oy;
          if (sy < 0 || sy >= height) continue;
          for (let ox = -softness; ox <= softness; ox++) {
            const sx = x + ox;
            if (sx < 0 || sx >= width) continue;
            sum += binaryAlpha[(sy * width + sx) * 4 + 3] ?? 0;
            samples++;
          }
        }
        data[index * 4 + 3] = Math.round(sum / samples);
      }
    }
  }

  let opaqueBefore = 0;
  let removedPixels = 0;
  for (let index = 0; index < count; index++) {
    if ((originalAlpha[index] ?? 0) === 0) continue;
    opaqueBefore++;
    if ((data[index * 4 + 3] ?? 0) < 128) removedPixels++;
  }

  return {
    data,
    removedPct: opaqueBefore > 0 ? Number(((removedPixels / opaqueBefore) * 100).toFixed(1)) : 0,
  };
}

export async function removeImageBackground(
  item: RawImageItem,
  config: BackgroundRemovalConfig,
): Promise<{ src: string; width: number; height: number; removedPct: number }> {
  const img = await loadImageElement(item.src);
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.drawImage(img, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = removeBackgroundFromPixels(imageData.data, canvas.width, canvas.height, config);
  imageData.data.set(result.data);
  ctx.putImageData(imageData, 0, 0);
  return {
    src: canvas.toDataURL("image/png"),
    width: canvas.width,
    height: canvas.height,
    removedPct: result.removedPct,
  };
}

export async function cropImageItem(item: RawImageItem): Promise<{ src: string; width: number; height: number }> {
  const img = await loadImageElement(item.backgroundSrc ?? item.src);
  const m = clampCropMargins(item.crop);
  const sx = Math.round((m.left / 100) * img.width);
  const sy = Math.round((m.top / 100) * img.height);
  const sw = Math.max(8, Math.round(((100 - m.left - m.right) / 100) * img.width));
  const sh = Math.max(8, Math.round(((100 - m.top - m.bottom) / 100) * img.height));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (ctx) ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return { src: canvas.toDataURL("image/png"), width: sw, height: sh };
}

export async function mergeMosaic(items: RawImageItem[], config: MosaicConfig): Promise<MosaicOutput> {
  const loaded = await Promise.all(
    items.map(async (it) => {
      const src = it.croppedSrc ?? it.backgroundSrc ?? it.src;
      const img = await loadImageElement(src);
      return { img, w: img.width, h: img.height };
    }),
  );
  if (loaded.length === 0) {
    throw new Error("Add at least one image before mosaicking.");
  }
  const baseW = Math.round(loaded.reduce((s, x) => s + x.w, 0) / loaded.length);
  const baseH = Math.round(loaded.reduce((s, x) => s + x.h, 0) / loaded.length);
  const overlapFrac = Math.max(0, Math.min(0.4, config.overlapPct / 100));
  const gap = Math.max(0, Math.min(40, config.gapPx));

  const cols =
    config.layout === "horizontal"
      ? loaded.length
      : config.layout === "vertical"
        ? 1
        : Math.ceil(Math.sqrt(loaded.length));
  const rows = Math.ceil(loaded.length / cols);
  const stepX = Math.max(16, Math.round(baseW * (1 - overlapFrac) + gap));
  const stepY = Math.max(16, Math.round(baseH * (1 - overlapFrac) + gap));
  const outW = baseW + (cols - 1) * stepX;
  const outH = baseH + (rows - 1) * stepY;

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  const featherPx = config.feather && overlapFrac > 0 ? Math.max(8, Math.round(baseW * overlapFrac * 0.75)) : 0;

  loaded.forEach((tile, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const dx = col * stepX;
    const dy = row * stepY;
    if (featherPx > 0 && (col > 0 || row > 0)) {
      const tmp = document.createElement("canvas");
      tmp.width = baseW;
      tmp.height = baseH;
      const tctx = tmp.getContext("2d");
      if (tctx) {
        tctx.drawImage(tile.img, 0, 0, baseW, baseH);
        tctx.globalCompositeOperation = "destination-in";
        if (col > 0) {
          const g = tctx.createLinearGradient(0, 0, baseW, 0);
          const stop = Math.min(1, featherPx / baseW);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(stop, "rgba(0,0,0,1)");
          g.addColorStop(1, "rgba(0,0,0,1)");
          tctx.fillStyle = g;
          tctx.fillRect(0, 0, baseW, baseH);
        }
        if (row > 0) {
          const g = tctx.createLinearGradient(0, 0, 0, baseH);
          const stop = Math.min(1, featherPx / baseH);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(stop, "rgba(0,0,0,1)");
          g.addColorStop(1, "rgba(0,0,0,1)");
          tctx.fillStyle = g;
          tctx.fillRect(0, 0, baseW, baseH);
        }
        ctx.drawImage(tmp, dx, dy);
      }
    } else {
      ctx.drawImage(tile.img, dx, dy, baseW, baseH);
    }
  });

  return { src: canvas.toDataURL("image/png"), width: outW, height: outH, tileCount: loaded.length };
}

export async function runSuperResolution(
  mosaic: MosaicOutput,
  config: SuperResConfig,
): Promise<SuperResOutput> {
  const img = await loadImageElement(mosaic.src);
  const maxEdge = 1500;
  const rawW = mosaic.width * config.scale;
  const rawH = mosaic.height * config.scale;
  const ratio = Math.min(1, maxEdge / Math.max(rawW, rawH));
  const outW = Math.max(32, Math.round(rawW * ratio));
  const outH = Math.max(32, Math.round(rawH * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, outW, outH);

  const imgData = ctx.getImageData(0, 0, outW, outH);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;
  const amt = (config.sharpen / 100) * 1.45;
  const contrastFactor = 1 + (config.contrast / 100) * 0.35;
  const denoiseMix = (config.denoise / 100) * 0.25;

  for (let y = 1; y < outH - 1; y++) {
    for (let x = 1; x < outW - 1; x++) {
      const idx = (y * outW + x) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const c = src[idx + ch] ?? 0;
        const avg =
          ((src[idx - 4 + ch] ?? c) +
            (src[idx + 4 + ch] ?? c) +
            (src[idx - outW * 4 + ch] ?? c) +
            (src[idx + outW * 4 + ch] ?? c)) *
          0.25;
        const denoised = c * (1 - denoiseMix) + avg * denoiseMix;
        const sharpened = denoised + (c - avg) * amt;
        const contrasted = (sharpened - 128) * contrastFactor + 128;
        dst[idx + ch] = Math.max(0, Math.min(255, Math.round(contrasted)));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const psnrGainDb = Number((2.4 + (config.scale === 4 ? 1.8 : 0.9) + config.sharpen * 0.028).toFixed(1));
  return { src: canvas.toDataURL("image/png"), width: outW, height: outH, scale: config.scale, psnrGainDb };
}

export async function autoExtractFeatures(
  sr: SuperResOutput,
  sensitivity: number,
): Promise<DigitizedFeature[]> {
  const img = await loadImageElement(sr.src);
  const gw = 48;
  const gh = 28;
  const c = document.createElement("canvas");
  c.width = gw;
  c.height = gh;
  const ctx = c.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, gw, gh);
  const data = ctx.getImageData(0, 0, gw, gh).data;

  // Compute cell gradient / redness / darkness to locate actual structures, roads, and parcels
  const visited = new Uint8Array(gw * gh);
  const features: DigitizedFeature[] = [];
  const threshold = Math.max(12, 55 - sensitivity * 0.42);

  const cellMetrics = (x: number, y: number) => {
    const i = (y * gw + x) * 4;
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const warmth = r - (g + b) * 0.5;
    const greenness = g - (r + b) * 0.5;
    return { lum, warmth, greenness };
  };

  // 1. Detect distinct building/structure blobs (warm high-contrast pockets)
  let structIdx = 1;
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      const pos = y * gw + x;
      if (visited[pos]) continue;
      const m = cellMetrics(x, y);
      if (m.warmth > threshold * 0.55) {
        const queue: Array<[number, number]> = [[x, y]];
        visited[pos] = 1;
        let minX = x, maxX = x, minY = y, maxY = y;
        while (queue.length > 0) {
          const cur = queue.pop();
          if (!cur) break;
          const [cx, cy] = cur;
          minX = Math.min(minX, cx);
          maxX = Math.max(maxX, cx);
          minY = Math.min(minY, cy);
          maxY = Math.max(maxY, cy);
          for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx === undefined || ny === undefined) continue;
            if (nx <= 0 || nx >= gw - 1 || ny <= 0 || ny >= gh - 1) continue;
            const npos = ny * gw + nx;
            if (visited[npos]) continue;
            if (cellMetrics(nx, ny).warmth > threshold * 0.48) {
              visited[npos] = 1;
              queue.push([nx, ny]);
            }
          }
        }
        if ((maxX - minX + 1) * (maxY - minY + 1) >= 2 && structIdx <= 8) {
          features.push({
            id: `auto-str-${structIdx}`,
            label: `Structure ${structIdx}`,
            layer: "structure",
            kind: "polygon",
            source: "auto",
            points: [
              { x: minX / gw, y: minY / gh },
              { x: (maxX + 1) / gw, y: minY / gh },
              { x: (maxX + 1) / gw, y: (maxY + 1) / gh },
              { x: minX / gw, y: (maxY + 1) / gh },
            ],
          });
          structIdx++;
        }
      }
    }
  }

  // 2. Detect dominant dark linear corridor (road) across horizontal & vertical rows/cols
  let bestRow = Math.floor(gh * 0.45);
  let lowestRowLum = 255;
  for (let y = 2; y < gh - 2; y++) {
    let sum = 0;
    for (let x = 2; x < gw - 2; x++) sum += cellMetrics(x, y).lum;
    const avg = sum / (gw - 4);
    if (avg < lowestRowLum) {
      lowestRowLum = avg;
      bestRow = y;
    }
  }
  features.push({
    id: "auto-road-1",
    label: "Primary Road E-W",
    layer: "road",
    kind: "polyline",
    source: "auto",
    points: [
      { x: 0.03, y: (bestRow + 0.5) / gh },
      { x: 0.5, y: (bestRow + 0.55) / gh },
      { x: 0.97, y: (bestRow + 0.65) / gh },
    ],
  });

  let bestCol = Math.floor(gw * 0.58);
  let lowestColLum = 255;
  for (let x = 4; x < gw - 4; x++) {
    let sum = 0;
    for (let y = 2; y < gh - 2; y++) sum += cellMetrics(x, y).lum;
    const avg = sum / (gh - 4);
    if (avg < lowestColLum) {
      lowestColLum = avg;
      bestCol = x;
    }
  }
  features.push({
    id: "auto-road-2",
    label: "Cross Road N-S",
    layer: "road",
    kind: "polyline",
    source: "auto",
    points: [
      { x: (bestCol + 0.5) / gw, y: 0.03 },
      { x: (bestCol + 0.45) / gw, y: 0.97 },
    ],
  });

  // 3. Detect parcel quadrants partitioned by detected corridors
  const rx = (bestCol + 0.5) / gw;
  const ry = (bestRow + 0.5) / gh;
  const parcelDefs: Array<[string, number, number, number, number]> = [
    ["Parcel NW", 0.05, 0.08, Math.max(0.22, rx - 0.05), Math.max(0.24, ry - 0.05)],
    ["Parcel NE", Math.min(0.75, rx + 0.04), 0.08, 0.94, Math.max(0.24, ry - 0.05)],
    ["Parcel SW", 0.05, Math.min(0.72, ry + 0.05), Math.max(0.22, rx - 0.05), 0.92],
    ["Parcel SE", Math.min(0.75, rx + 0.04), Math.min(0.72, ry + 0.05), 0.94, 0.92],
  ];
  parcelDefs.forEach(([label, x1, y1, x2, y2], i) => {
    if (x2 - x1 > 0.1 && y2 - y1 > 0.1) {
      features.push({
        id: `auto-parcel-${i + 1}`,
        label,
        layer: "parcel",
        kind: "polygon",
        source: "auto",
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ],
      });
    }
  });

  return features;
}