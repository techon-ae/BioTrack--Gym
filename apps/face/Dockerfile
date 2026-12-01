# syntax=docker/dockerfile:1
# Face measurement service for app punches (see server.py). Not part of the pnpm workspace.
FROM python:3.12-slim

WORKDIR /app
RUN pip install --no-cache-dir --root-user-action=ignore numpy==2.5.5 opencv-python-headless==5.1.0.95

# Models, pinned by checksum so a changed download fails the build. The folder is made first:
# otherwise ADD --chmod also applies to it, and the unprivileged user cannot open it.
RUN mkdir -p /app/models
# YuNet face detector, MIT licence (OpenCV Zoo).
ADD --chmod=644 --checksum=sha256:8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4 \
  https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_detection_yunet/face_detection_yunet_2023mar.onnx /app/models/yunet.onnx
# SFace face matcher, Apache 2.0 (OpenCV Zoo).
ADD --chmod=644 --checksum=sha256:0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79 \
  https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/face_recognition_sface/face_recognition_sface_2021dec.onnx /app/models/sface.onnx
# MiniFASNetV2 anti-spoofing, Apache 2.0: Minivision's Silent-Face-Anti-Spoofing, ONNX export by yakhyo/face-anti-spoofing.
ADD --chmod=644 --checksum=sha256:b32929adc2d9c34b9486f8c4c7bc97c1b69bc0ea9befefc380e4faae4e463907 \
  https://github.com/yakhyo/face-anti-spoofing/releases/download/weights/MiniFASNetV2.onnx /app/models/minifasnet_v2.onnx

COPY server.py ./

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
USER nobody
EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/health', timeout=4)"

CMD ["python", "server.py"]
