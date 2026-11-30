import { describe, expect, it } from "vitest";
import {
  buildGeoJson,
  buildWorldFile,
  clampCropMargins,
  removeBackgroundFromPixels,
  solveAffineGeoref,
} from "@/lib/pipeline-engine";
import type { DigitizedFeature, GroundControlPoint } from "@/lib/pipeline-types";

describe("pipeline-engine", () => {
  it("clamps negative and excessive crop margins safely", () => {
    expect(clampCropMargins({ top: -5, bottom: 50, left: 60, right: 60 })).toEqual({
      top: 0,
      bottom: 42,
      left: 38,
      right: 42,
    });
  });

  it("removes only the border-connected background and preserves the subject", () => {
    const width = 5;
    const height = 5;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index++) {
      const x = index % width;
      const y = Math.floor(index / width);
      const isSubject = x >= 1 && x <= 3 && y >= 1 && y <= 3;
      pixels.set(isSubject ? [220, 30, 30, 255] : [255, 255, 255, 255], index * 4);
    }
    // An enclosed background-colored hole is not connected to the outer background.
    pixels.set([255, 255, 255, 255], (2 * width + 2) * 4);

    const result = removeBackgroundFromPixels(pixels, width, height, { tolerance: 12, softness: 0 });

    expect(result.data[3]).toBe(0);
    expect(result.data[(2 * width + 1) * 4 + 3]).toBe(255);
    expect(result.data[(2 * width + 2) * 4 + 3]).toBe(255);
    expect(result.removedPct).toBe(64);
  });

  it("softens the background boundary with partial alpha", () => {
    const width = 3;
    const height = 3;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let index = 0; index < width * height; index++) {
      pixels.set(index === 4 ? [0, 0, 0, 255] : [255, 255, 255, 255], index * 4);
    }

    const result = removeBackgroundFromPixels(pixels, width, height, { tolerance: 10, softness: 1 });

    expect(result.data[4 * 4 + 3]).toBeGreaterThan(0);
    expect(result.data[4 * 4 + 3]).toBeLessThan(255);
    expect(result.data[3]).toBeGreaterThan(0);
    expect(result.data[3]).toBeLessThan(255);
  });

  it("requires at least 3 non-collinear GCPs for affine georeferencing", () => {
    const two: GroundControlPoint[] = [
      { id: "1", name: "GCP-1", px: 0, py: 0, geoX: 77.2, geoY: 28.62 },
      { id: "2", name: "GCP-2", px: 1000, py: 0, geoX: 77.21, geoY: 28.62 },
    ];
    expect(solveAffineGeoref(two, 1000, 500)).toBeNull();
  });

  it("solves exact affine transform with zero RMSE and exports world file + GeoJSON", () => {
    const gcps: GroundControlPoint[] = [
      { id: "1", name: "GCP-1", px: 0, py: 0, geoX: 77.2, geoY: 28.62 },
      { id: "2", name: "GCP-2", px: 1000, py: 0, geoX: 77.21, geoY: 28.62 },
      { id: "3", name: "GCP-3", px: 1000, py: 500, geoX: 77.21, geoY: 28.615 },
      { id: "4", name: "GCP-4", px: 0, py: 500, geoX: 77.2, geoY: 28.615 },
    ];
    const sol = solveAffineGeoref(gcps, 1000, 500);
    expect(sol).not.toBeNull();
    expect(sol?.rmsePx).toBeLessThan(1e-6);
    expect(sol?.bounds.minX).toBeCloseTo(77.2, 5);
    expect(sol?.bounds.maxX).toBeCloseTo(77.21, 5);
    expect(sol?.bounds.minY).toBeCloseTo(28.615, 5);
    expect(sol?.bounds.maxY).toBeCloseTo(28.62, 5);

    const worldLines = buildWorldFile(sol!).trim().split("\n");
    expect(worldLines).toHaveLength(6);
    expect(Number(worldLines[0])).toBeCloseTo(0.00001, 7);
    expect(Number(worldLines[3])).toBeCloseTo(-0.00001, 7);

    const feats: DigitizedFeature[] = [
      {
        id: "p1",
        label: "Center Point",
        layer: "structure",
        kind: "point",
        source: "manual",
        points: [{ x: 0.5, y: 0.5 }],
      },
    ];
    const parsed = JSON.parse(buildGeoJson(feats, 1000, 500, sol, "EPSG:4326"));
    expect(parsed.georeferenced).toBe(true);
    expect(parsed.features[0].geometry.coordinates[0]).toBeCloseTo(77.205, 5);
    expect(parsed.features[0].geometry.coordinates[1]).toBeCloseTo(28.6175, 5);
  });
});