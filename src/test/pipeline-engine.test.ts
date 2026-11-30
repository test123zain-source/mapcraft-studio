import { describe, expect, it } from "vitest";
import {
  buildGeoJson,
  buildWorldFile,
  clampCropMargins,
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