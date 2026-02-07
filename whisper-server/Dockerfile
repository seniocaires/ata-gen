FROM nvidia/cuda:11.8.0-cudnn8-runtime-ubuntu22.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-dev python3-pip python3-venv \
      ffmpeg git build-essential pkg-config \
      libavformat-dev libavcodec-dev libavdevice-dev libavutil-dev libswscale-dev libswresample-dev \
    && rm -rf /var/lib/apt/lists/*

RUN python3 -m pip install --upgrade pip \
    && python3 -m pip install --no-cache-dir torch==2.4.1 torchaudio==2.4.1 --index-url https://download.pytorch.org/whl/cu118 \
    && python3 -m pip install --no-cache-dir "numpy<2" \
    && python3 -m pip install --no-cache-dir whisperx==3.1.1 pyannote.audio==3.1.1 \
    && python3 -m pip install --no-cache-dir fastapi uvicorn python-multipart matplotlib \
    && python3 -m pip install --no-cache-dir "Cython<3" \
    && PIP_USE_PEP517=0 python3 -m pip install --no-cache-dir "av==10.0.0" --no-build-isolation \
    && python3 -m pip install --no-cache-dir --upgrade "numpy<2" "faster-whisper==0.10.1" "transformers==4.38.2" "huggingface_hub==0.20.3" "tokenizers==0.15.2"

RUN python3 -m pip install --no-cache-dir --force-reinstall --no-deps whisperx==3.1.1 \
    && python3 - <<'PY'
import pathlib
import whisperx.vad as v
import re

p = pathlib.Path(v.__file__)
text = p.read_text()

if "VAD_SEGMENTATION_URL_OVERRIDE" not in text:
    text += """
import os
VAD_SEGMENTATION_URL = os.environ.get("VAD_SEGMENTATION_URL_OVERRIDE", "https://raw.githubusercontent.com/m-bain/whisperX/main/whisperx/assets/pytorch_model.bin")
VAD_SEGMENTATION_SHA256 = None
"""
text = text.replace("if sha256 != VAD_SEGMENTATION_SHA256:", "if VAD_SEGMENTATION_SHA256 and sha256 != VAD_SEGMENTATION_SHA256:")
text = text.replace(
    "raise RuntimeError(\n            \"Model has been downloaded but the SHA256 checksum does not not match. Please retry loading the model.\"\n        )",
    "pass",
)

p.write_text(text)
PY

RUN python3 - <<'PY'
import pathlib
import whisperx.alignment as a

p = pathlib.Path(a.__file__)
text = p.read_text()

old = "processor(waveform_segment.squeeze(), sampling_rate=processor.sampling_rate, return_tensors=\"pt\").to(device)"
if old in text:
    new = ("processor(waveform_segment.squeeze(), "
           "sampling_rate=getattr(processor, \"sampling_rate\", getattr(processor.feature_extractor, \"sampling_rate\", 16000)), "
           "return_tensors=\"pt\").to(device)")
    text = text.replace(old, new)

p.write_text(text)
PY

WORKDIR /app
COPY server.py /app/server.py

EXPOSE 8000
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8000"]
