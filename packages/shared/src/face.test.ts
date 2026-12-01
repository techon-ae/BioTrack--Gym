import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_FACE_THRESHOLDS, autoCaptureAdvice, decideFace, type FaceMeasure, type FaceShot, type FrameFace } from "./face.ts";

const selfie: FaceShot = { faces: 1, match: 0.7, turn: 0.02, live: 0.95 };
const measure = (a: Partial<FaceShot> = {}, reference = 1): FaceMeasure => ({
  reference: { faces: reference },
  selfie: { ...selfie, ...a },
});
const reason = (m: FaceMeasure) => {
  const d = decideFace(m);
  return d.ok ? null : d.reason;
};

test("a matching, live person looking at the camera passes", () => {
  assert.deepEqual(decideFace(measure()), { ok: true });
});

test("pictures that cannot be judged are refused first", () => {
  assert.equal(reason(measure({}, 0)), "BAD_REFERENCE");
  assert.equal(reason(measure({ faces: 0 })), "NO_FACE");
  assert.equal(reason(measure({ faces: 2 })), "MANY_FACES");
});

test("the head must face the camera, from either side", () => {
  assert.equal(reason(measure({ turn: 0.3 })), "NOT_STRAIGHT");
  assert.equal(reason(measure({ turn: -0.3 })), "NOT_STRAIGHT");
});

test("a photo or a screen is refused even when the face matches", () => {
  assert.equal(reason(measure({ live: 0.01 })), "SPOOF");
});

test("another person is refused", () => {
  assert.equal(reason(measure({ match: 0.2 })), "NO_MATCH");
});

test("missing numbers never pass", () => {
  assert.equal(reason(measure({ match: null })), "NO_MATCH");
  assert.equal(reason(measure({ live: null })), "SPOOF");
  assert.equal(reason(measure({ turn: null })), "NOT_STRAIGHT");
});

const frame = (yaw: number, size = 0.5): FrameFace => ({ yaw, size });
const hint = (faces: FrameFace[]) => {
  const a = autoCaptureAdvice(faces);
  return a.ready ? "ready" : a.hint;
};

test("auto capture waits for one close face", () => {
  assert.equal(hint([]), "Put your face inside the oval.");
  assert.equal(hint([frame(0), frame(0)]), "Only one person may be in the picture.");
  assert.equal(hint([frame(0, 0.2)]), "Move closer.");
});

test("auto capture takes the picture only when looking straight", () => {
  assert.equal(hint([frame(15)]), "Look straight at the camera.");
  assert.equal(hint([frame(-5)]), "ready");
});

test("a score exactly on the threshold passes", () => {
  const t = DEFAULT_FACE_THRESHOLDS;
  assert.equal(reason(measure({ match: t.match, live: t.live, turn: t.straightMax })), null);
});
