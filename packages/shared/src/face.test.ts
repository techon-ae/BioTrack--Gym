import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FACE_THRESHOLDS, autoCaptureAdvice, decideFace, type FaceMeasure, type FaceShot, type FrameFace } from "./face.ts";

const selfie: FaceShot = { faces: 1, match: 0.7, turn: 0.02, live: 0.95 };
const turned: FaceShot = { faces: 1, match: 0.55, turn: 0.35, live: null };
const measure = (a: Partial<FaceShot> = {}, b: Partial<FaceShot> = {}, reference = 1): FaceMeasure => ({
  reference: { faces: reference },
  selfie: { ...selfie, ...a },
  turned: { ...turned, ...b },
});
const reason = (m: FaceMeasure) => {
  const d = decideFace(m);
  return d.ok ? null : d.reason;
};

test("a matching, live person who turns their head passes", () => {
  assert.deepEqual(decideFace(measure()), { ok: true });
  assert.equal(reason(measure({}, { turn: -0.3 })), null);
});

test("pictures that cannot be judged are refused first", () => {
  assert.equal(reason(measure({}, {}, 0)), "BAD_REFERENCE");
  assert.equal(reason(measure({ faces: 0 })), "NO_FACE");
  assert.equal(reason(measure({}, { faces: 0 })), "NO_FACE");
  assert.equal(reason(measure({ faces: 2 })), "MANY_FACES");
});

test("the head must be straight, then turned", () => {
  assert.equal(reason(measure({ turn: 0.3 }, { turn: 0.6 })), "NOT_STRAIGHT");
  // A still photo shows the same turn twice.
  assert.equal(reason(measure({}, { turn: 0.05 })), "NOT_TURNED");
});

test("a photo or a screen is refused even when the face matches", () => {
  assert.equal(reason(measure({ live: 0.01 })), "SPOOF");
});

test("another person is refused in either picture", () => {
  assert.equal(reason(measure({ match: 0.2 })), "NO_MATCH");
  assert.equal(reason(measure({}, { match: 0.1 })), "NO_MATCH");
});

test("missing numbers never pass", () => {
  assert.equal(reason(measure({ match: null })), "NO_MATCH");
  assert.equal(reason(measure({ live: null })), "SPOOF");
  assert.equal(reason(measure({ turn: null })), "NOT_STRAIGHT");
  assert.equal(reason(measure({}, { turn: null })), "NOT_TURNED");
});

const frame = (yaw: number, size = 0.5): FrameFace => ({ yaw, size });
const hint = (faces: FrameFace[], straightYaw: number | null = null) => {
  const a = autoCaptureAdvice(faces, straightYaw);
  return a.ready ? "ready" : a.hint;
};

test("auto capture waits for one close face", () => {
  assert.equal(hint([]), "Put your face inside the oval.");
  assert.equal(hint([frame(0), frame(0)]), "Only one person may be in the picture.");
  assert.equal(hint([frame(0, 0.2)]), "Move closer.");
});

test("auto capture takes the first picture only when looking straight", () => {
  assert.equal(hint([frame(15)]), "Look straight at the camera.");
  assert.equal(hint([frame(-5)]), "ready");
});

test("auto capture takes the second picture only when turned enough, to either side", () => {
  assert.equal(hint([frame(10)], 2), "Turn your head more to one side.");
  assert.equal(hint([frame(35)], 2), "ready");
  assert.equal(hint([frame(-33)], 2), "ready");
  assert.equal(hint([frame(70)], 2), "Turn back a little.");
});

test("a score exactly on the threshold passes", () => {
  const t = DEFAULT_FACE_THRESHOLDS;
  assert.equal(reason(measure({ match: t.match, live: t.live, turn: t.straightMax }, { match: t.turnedMatch, turn: t.straightMax + t.turnMin + 0.001 })), null);
});
