import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_ZOOM, TILE_SIZE, fitMap, geoOfPixel, metersPerPixel, worldPixel } from "./map.ts";

const OFFICE = { lat: 25.1972, lng: 55.2744 };

test("worldPixel: the middle of the world is the middle of the single zoom-0 tile", () => {
  const p = worldPixel({ lat: 0, lng: 0 }, 0);
  assert.ok(Math.abs(p.x - TILE_SIZE / 2) < 1e-6 && Math.abs(p.y - TILE_SIZE / 2) < 1e-6);
});

test("worldPixel: north is up, east is right, and each zoom doubles", () => {
  const here = worldPixel(OFFICE, 10);
  assert.ok(worldPixel({ lat: OFFICE.lat + 0.1, lng: OFFICE.lng }, 10).y < here.y);
  assert.ok(worldPixel({ lat: OFFICE.lat, lng: OFFICE.lng + 0.1 }, 10).x > here.x);
  assert.ok(Math.abs(worldPixel(OFFICE, 11).x - here.x * 2) < 1e-6);
});

test("geoOfPixel gives back the place worldPixel was asked about", () => {
  const p = worldPixel(OFFICE, 15);
  const back = geoOfPixel(p.x, p.y, 15);
  assert.ok(Math.abs(back.lat - OFFICE.lat) < 1e-9 && Math.abs(back.lng - OFFICE.lng) < 1e-9);
});

test("metersPerPixel agrees with the pixel distance of two close points", () => {
  const a = worldPixel(OFFICE, 16);
  const b = worldPixel({ lat: OFFICE.lat, lng: OFFICE.lng + 0.001 }, 16);
  const metres = (b.x - a.x) * metersPerPixel(OFFICE.lat, 16);
  assert.ok(metres > 98 && metres < 103, `got ${metres}`);
});

test("fitMap: a wider spread needs a farther zoom, and the circle is included", () => {
  const near = fitMap([OFFICE, { lat: OFFICE.lat + 0.001, lng: OFFICE.lng }], 360, 240);
  const far = fitMap([OFFICE, { lat: OFFICE.lat + 0.1, lng: OFFICE.lng }], 360, 240);
  assert.ok(near.zoom > far.zoom);
  assert.ok(fitMap([{ ...OFFICE, radiusM: 2000 }], 360, 240).zoom < fitMap([OFFICE], 360, 240).zoom);
});

test("fitMap: one point is shown close up, and no points still give a place", () => {
  assert.equal(fitMap([OFFICE], 360, 240).zoom, MAX_ZOOM - 1);
  assert.deepEqual(fitMap([OFFICE], 360, 240).center, OFFICE);
  assert.ok(fitMap([], 360, 240).zoom > 0);
});
