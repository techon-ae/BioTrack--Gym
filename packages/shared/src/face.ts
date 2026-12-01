/**
 * Face check for app punches (pure functions, no database or network).
 *
 * The face service measures two pictures taken at the punch: one looking straight, one with the
 * head turned. `decideFace` turns those numbers into pass or refuse. The thresholds are starting
 * values: tune them with real staff photos.
 */

/** Days a punch selfie is kept before it is deleted. The result and scores stay. */
export const DEFAULT_FACE_SELFIE_DAYS = 30;
/** After this many refused checks in the window, a person has to wait. */
export const FACE_MAX_FAILURES = 5;
export const FACE_FAILURE_WINDOW_MINUTES = 10;
/** Largest picture the API accepts from the phone. */
export const FACE_PICTURE_MAX_BYTES = 2 * 1024 * 1024;

export interface FaceThresholds {
  /** Least similarity (cosine) between the straight picture and the HR photo. */
  match: number;
  /** Least similarity for the turned picture: a side view scores lower. */
  turnedMatch: number;
  /** Least anti-spoofing score (0 to 1) of the straight picture. */
  live: number;
  /** Most the head may be turned in the straight picture. */
  straightMax: number;
  /** Least change of head turn between the two pictures. */
  turnMin: number;
}

export const DEFAULT_FACE_THRESHOLDS: FaceThresholds = {
  match: 0.363, // OpenCV's recommended cosine threshold for SFace
  turnedMatch: 0.3,
  live: 0.5,
  straightMax: 0.18,
  turnMin: 0.2,
};

export interface FaceShot {
  /** People found in the picture. */
  faces: number;
  match: number | null;
  /** Head turn: about 0 looking straight, positive or negative to the sides. */
  turn: number | null;
  live: number | null;
}

/** What the face service answers. */
export interface FaceMeasure {
  reference: { faces: number };
  selfie: FaceShot;
  turned: FaceShot;
}

export type FaceRefusal = "BAD_REFERENCE" | "NO_FACE" | "MANY_FACES" | "NOT_STRAIGHT" | "NOT_TURNED" | "SPOOF" | "NO_MATCH";

export const FACE_REFUSAL_MESSAGE: Record<FaceRefusal, string> = {
  BAD_REFERENCE: "No face was found in your HR photo. Ask HR to upload a clear photo of your face.",
  NO_FACE: "No face was found. Face the camera in good light and try again.",
  MANY_FACES: "More than one person is in the picture. Take it alone.",
  NOT_STRAIGHT: "Look straight at the camera for the first picture.",
  NOT_TURNED: "Turn your head clearly to one side for the second picture.",
  SPOOF: "This looks like a photo or a screen. Use your own face, in good light.",
  NO_MATCH: "Your face was not recognised. Try again in good light, or ask HR to check your photo.",
};

export type FaceDecision = { ok: true } | { ok: false; reason: FaceRefusal; message: string };

const refuse = (reason: FaceRefusal): FaceDecision => ({ ok: false, reason, message: FACE_REFUSAL_MESSAGE[reason] });

/** Checks run from "the pictures cannot be judged" to "this is not the person". */
export function decideFace(m: FaceMeasure, t: FaceThresholds = DEFAULT_FACE_THRESHOLDS): FaceDecision {
  if (m.reference.faces < 1) return refuse("BAD_REFERENCE");
  const { selfie, turned } = m;
  if (selfie.faces < 1 || turned.faces < 1) return refuse("NO_FACE");
  if (selfie.faces > 1 || turned.faces > 1) return refuse("MANY_FACES");
  // A missing number is a refusal, never a pass.
  if (selfie.turn === null || Math.abs(selfie.turn) > t.straightMax) return refuse("NOT_STRAIGHT");
  if (turned.turn === null || Math.abs(turned.turn - selfie.turn) < t.turnMin) return refuse("NOT_TURNED");
  if (selfie.live === null || selfie.live < t.live) return refuse("SPOOF");
  if (selfie.match === null || selfie.match < t.match) return refuse("NO_MATCH");
  if (turned.match === null || turned.match < t.turnedMatch) return refuse("NO_MATCH");
  return { ok: true };
}

/** One face as the phone's own detector sees it in a camera frame (app builds with on-device detection). */
export interface FrameFace {
  /** Head turn in degrees: about 0 looking straight, positive or negative to the sides. */
  yaw: number;
  /** The face's width as a share of the frame's shorter side. */
  size: number;
}

/**
 * When the phone may take a picture by itself. Stricter than the server's check, so a picture taken
 * here is not refused for its pose. The phone only picks the moment: the server still judges.
 */
export const AUTO_CAPTURE = { minSize: 0.3, straightMaxDeg: 8, turnMinDeg: 28, turnMaxDeg: 48 } as const;

export type AutoAdvice = { ready: true } | { ready: false; hint: string };

const wait = (hint: string): AutoAdvice => ({ ready: false, hint });

/** `straightYaw` is null for the first picture, and the first picture's angle for the second. */
export function autoCaptureAdvice(faces: readonly FrameFace[], straightYaw: number | null): AutoAdvice {
  if (faces.length === 0) return wait("Put your face inside the oval.");
  if (faces.length > 1) return wait("Only one person may be in the picture.");
  const [face] = faces;
  if (face.size < AUTO_CAPTURE.minSize) return wait("Move closer.");
  if (straightYaw === null) {
    return Math.abs(face.yaw) <= AUTO_CAPTURE.straightMaxDeg ? { ready: true } : wait("Look straight at the camera.");
  }
  const turned = Math.abs(face.yaw - straightYaw);
  if (turned < AUTO_CAPTURE.turnMinDeg) return wait("Turn your head more to one side.");
  return turned <= AUTO_CAPTURE.turnMaxDeg ? { ready: true } : wait("Turn back a little.");
}

/** What the punch screen needs to know about the face check. */
export interface FaceClockInfo {
  /** The company asks for a face check on app punches. */
  required: boolean;
  /** The server can check faces right now. */
  available: boolean;
  /** This person has agreed to the face check. */
  consented: boolean;
  /** HR has saved a photo to compare with. */
  hasPhoto: boolean;
  selfieDays: number;
}

/** The company setting. */
export interface FaceSettings {
  enabled: boolean;
  /** The server has a face service set up. */
  available: boolean;
  selfieDays: number;
}

/** The wording a person agrees to before their first face check. */
export const faceConsentText = (selfieDays: number): string =>
  "To clock in or out from the app, your company checks your face. Two pictures are sent to your company's " +
  "BioTrack server and compared with the photo HR holds for you, to confirm it is you. " +
  `Punch pictures are deleted after ${selfieDays} days; the pass or fail result is kept with your attendance records. ` +
  "You can withdraw your agreement at any time; then you cannot punch from the app and your saved pictures are deleted.";
