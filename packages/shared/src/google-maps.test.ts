import { test } from "node:test";
import assert from "node:assert/strict";
import { googleMaps, type MapFetch } from "./google-maps.ts";

const DAY = 24 * 60 * 60 * 1000;

/** A stand-in for Google: counts the sessions asked for, each good for 14 days from `clock.time`. */
function fake(clock: { time: number }, fail = { next: false }) {
  const calls: { url: string; body?: string }[] = [];
  let sessions = 0;
  const request: MapFetch = async (url, init) => {
    calls.push({ url, body: init?.body });
    if (fail.next) {
      fail.next = false;
      return { ok: false, status: 403, json: async () => ({}) };
    }
    if (url.includes("createSession")) {
      sessions++;
      return { ok: true, status: 200, json: async () => ({ session: `s${sessions}`, expiry: String((clock.time + 14 * DAY) / 1000) }) };
    }
    return { ok: true, status: 200, json: async () => ({ copyright: "Map data ©2026" }) };
  };
  return { request, calls, count: () => sessions };
}

test("maps opened together share one English session", async () => {
  const clock = { time: 1_000_000 };
  const google = fake(clock);
  const maps = googleMaps("a key", google.request, () => clock.time);
  const [a, b] = await Promise.all([maps.tiles(), maps.tiles()]);
  assert.equal(a, b);
  assert.equal(a, "https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=s1&key=a%20key");
  assert.equal(google.count(), 1);
  assert.equal(JSON.parse(google.calls[0].body!).language, "en-US");
});

test("a new session is asked for a day before the old one ends", async () => {
  const clock = { time: 1_000_000 };
  const google = fake(clock);
  const maps = googleMaps("k", google.request, () => clock.time);
  await maps.tiles();
  clock.time += 12 * DAY;
  await maps.tiles();
  assert.equal(google.count(), 1);
  clock.time += DAY + 1;
  assert.match(await maps.tiles(), /session=s2&/);
});

test("a refused key is reported, and tried again next time", async () => {
  const clock = { time: 1_000_000 };
  const fail = { next: true };
  const google = fake(clock, fail);
  const maps = googleMaps("k", google.request, () => clock.time);
  await assert.rejects(maps.tiles(), /refused the key \(403\)/);
  assert.match(await maps.tiles(), /session=s1&/);
});

test("the copyright line is asked for what is on screen", async () => {
  const clock = { time: 1_000_000 };
  const google = fake(clock);
  const maps = googleMaps("k", google.request, () => clock.time);
  assert.equal(await maps.credit({ zoom: 15, north: 25.3, south: 25.1, east: 55.4, west: 55.2 }), "Map data ©2026");
  assert.match(google.calls.at(-1)!.url, /viewport\?session=s1&key=k&zoom=15&north=25\.3&south=25\.1&east=55\.4&west=55\.2$/);
});
