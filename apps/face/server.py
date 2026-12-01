"""
Face measurements for app punches. This service only measures; the API decides.

POST /verify   {"reference": b64, "selfie": b64, "turned": b64}
  reference: the photo HR saved for the employee
  selfie:    looking straight at the phone
  turned:    the same person with the head turned to one side

It keeps nothing: no files, no database, no logging of pictures. It must only be reachable by the API
(no published port).

Models (see Dockerfile): YuNet face detector (MIT), SFace face matcher (Apache 2.0),
MiniFASNetV2 anti-spoofing (Apache 2.0, Minivision Silent-Face-Anti-Spoofing).
"""

import base64
import binascii
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# Refuse pictures that would decode into a huge amount of memory (set before cv2 is imported).
os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", "40000000")

import cv2  # noqa: E402
import numpy as np  # noqa: E402

MODEL_DIR = os.environ.get("MODEL_DIR", os.path.join(os.path.dirname(os.path.abspath(__file__)), "models"))
PORT = int(os.environ.get("PORT", "5000"))
MAX_BODY_BYTES = 12 * 1024 * 1024
# YuNet finds faces up to about 300 px wide, so pictures are made smaller before looking.
DETECT_SIDES = (480, 320, 640)
# A second face this large compared with the main one counts as another person in the picture.
OTHER_FACE_SHARE = 0.25
ANTI_SPOOF_SCALE = 2.7
ANTI_SPOOF_SIZE = 80


class BadPicture(ValueError):
    pass


def model(name):
    return os.path.join(MODEL_DIR, name)


class Faces:
    def __init__(self):
        self.detector = cv2.FaceDetectorYN.create(model("yunet.onnx"), "", (320, 320), 0.7, 0.3, 50)
        self.recognizer = cv2.FaceRecognizerSF.create(model("sface.onnx"), "")
        self.anti_spoof = cv2.dnn.readNetFromONNX(model("minifasnet_v2.onnx"))
        # The OpenCV models are not safe to share between threads.
        self.lock = threading.Lock()

    def find(self, image):
        """
        The picture as a face was found in it (resized, and turned upright if a phone sent it
        sideways), and the faces in it, largest first.
        """
        for turn in (None, cv2.ROTATE_90_CLOCKWISE, cv2.ROTATE_90_COUNTERCLOCKWISE):
            upright = image if turn is None else cv2.rotate(image, turn)
            small, found = self.find_upright(upright)
            if found:
                return small, found
        return image, []

    def find_upright(self, image):
        height, width = image.shape[:2]
        for side in DETECT_SIDES:
            scale = min(1.0, side / max(height, width))
            small = image if scale == 1.0 else cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            self.detector.setInputSize((small.shape[1], small.shape[0]))
            _, found = self.detector.detect(small)
            if found is not None and len(found):
                return small, sorted(found, key=lambda f: float(f[2] * f[3]), reverse=True)
        return image, []

    def feature(self, image, face):
        return self.recognizer.feature(self.recognizer.alignCrop(image, face)).copy()

    def similarity(self, a, b):
        return float(self.recognizer.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))

    def live_score(self, image, face):
        """How likely the camera saw a real face (0 to 1), not a printed photo or a screen."""
        height, width = image.shape[:2]
        x, y, w, h = (float(v) for v in face[:4])
        scale = min((height - 1) / h, (width - 1) / w, ANTI_SPOOF_SCALE)
        new_w, new_h = w * scale, h * scale
        center_x, center_y = x + w / 2, y + h / 2
        x1, y1 = max(0, int(center_x - new_w / 2)), max(0, int(center_y - new_h / 2))
        x2, y2 = min(width - 1, int(center_x + new_w / 2)), min(height - 1, int(center_y + new_h / 2))
        crop = cv2.resize(image[y1 : y2 + 1, x1 : x2 + 1], (ANTI_SPOOF_SIZE, ANTI_SPOOF_SIZE))
        # The model reads plain BGR values from 0 to 255.
        self.anti_spoof.setInput(cv2.dnn.blobFromImage(crop))
        logits = self.anti_spoof.forward()[0]
        exp = np.exp(logits - np.max(logits))
        # Class 1 is "real"; the others are kinds of fake.
        return float(exp[1] / exp.sum())


def turn_of(face):
    """
    How far the head is turned: the nose's distance from the middle of the eyes, along the line of
    the eyes, as a share of the distance between them. About 0 when looking straight. A flat photo
    barely changes this number however it is held.
    """
    right_eye, left_eye, nose = np.array(face[4:6]), np.array(face[6:8]), np.array(face[8:10])
    eyes = left_eye - right_eye
    span = float(np.linalg.norm(eyes))
    if span < 1:
        return 0.0
    return float(np.dot(nose - (right_eye + left_eye) / 2, eyes / span) / span)


def decode(value, name):
    if not isinstance(value, str) or not value:
        raise BadPicture(f"{name} is missing")
    try:
        data = base64.b64decode(value, validate=True)
        image = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    except (binascii.Error, ValueError, cv2.error) as error:
        raise BadPicture(f"{name} is not a picture") from error
    if image is None or min(image.shape[:2]) < 64:
        raise BadPicture(f"{name} is not a picture")
    return image


def measure(faces, reference, selfie, turned):
    with faces.lock:
        ref_image, ref_faces = faces.find(reference)
        result = {"reference": {"faces": len(ref_faces)}}
        wanted = faces.feature(ref_image, ref_faces[0]) if ref_faces else None
        for name, picture in (("selfie", selfie), ("turned", turned)):
            image, found = faces.find(picture)
            main_area = float(found[0][2] * found[0][3]) if found else 0.0
            people = sum(1 for f in found if float(f[2] * f[3]) >= main_area * OTHER_FACE_SHARE)
            entry = {"faces": people, "match": None, "turn": None, "live": None}
            if found:
                entry["turn"] = turn_of(found[0])
                if wanted is not None:
                    entry["match"] = faces.similarity(wanted, faces.feature(image, found[0]))
                if name == "selfie":
                    entry["live"] = faces.live_score(image, found[0])
            result[name] = entry
    return result


def make_handler(faces):
    class Handler(BaseHTTPRequestHandler):
        timeout = 30

        def reply(self, status, body):
            data = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            self.reply(200 if self.path == "/health" else 404, {"status": "ok" if self.path == "/health" else "not found"})

        def do_POST(self):
            if self.path != "/verify":
                return self.reply(404, {"message": "not found"})
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= MAX_BODY_BYTES:
                    return self.reply(413, {"message": "request too large or empty"})
                body = json.loads(self.rfile.read(length))
                if not isinstance(body, dict):
                    raise BadPicture("send a JSON object")
                pictures = [decode(body.get(name), name) for name in ("reference", "selfie", "turned")]
                return self.reply(200, measure(faces, *pictures))
            except BadPicture as error:
                return self.reply(400, {"message": str(error)})
            except json.JSONDecodeError:
                return self.reply(400, {"message": "send JSON"})
            except Exception as error:  # noqa: BLE001 - report the failure, never the picture
                print(f"verify failed: {type(error).__name__}: {error}", flush=True)
                return self.reply(500, {"message": "face check failed"})

        def log_message(self, *args):
            pass

    return Handler


def main():
    faces = Faces()
    print(f"face service on port {PORT}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), make_handler(faces)).serve_forever()


if __name__ == "__main__":
    main()
