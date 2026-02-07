import json
import os
import shutil
import subprocess
import tempfile
from fastapi import FastAPI, File, Form, UploadFile, HTTPException

app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/transcribe")
def transcribe(
    file: UploadFile = File(...),
    model: str = Form("large"),
    compute_type: str = Form("float16"),
    diarize: bool = Form(True),
    language: str | None = Form(None),
    diarize_model: str | None = Form(None),
):
    hf_token = os.environ.get("HF_TOKEN")
    if diarize and not hf_token:
        raise HTTPException(status_code=400, detail="HF_TOKEN is required for diarization")

    with tempfile.TemporaryDirectory() as tmpdir:
        in_path = os.path.join(tmpdir, file.filename)
        with open(in_path, "wb") as f:
            shutil.copyfileobj(file.file, f)

        out_dir = os.path.join(tmpdir, "out")
        os.makedirs(out_dir, exist_ok=True)

        # Fallback to int8 on CPU if float16 was requested
        ct = compute_type
        if ct == "float16":
            try:
                import torch
                if not torch.cuda.is_available():
                    ct = "int8"
            except Exception:
                ct = "int8"

        cmd = [
            "whisperx",
            "--model", model,
            "--compute_type", ct,
            "--output_format", "json",
            "--output_dir", out_dir,
        ]
        if diarize:
            cmd.append("--diarize")
            cmd.extend(["--hf_token", hf_token])
            # whisperx CLI currently does not support --diarize_model
        lang = language or os.environ.get("DEFAULT_LANGUAGE")
        if lang:
            cmd.extend(["--language", lang])

        cmd.append(in_path)

        try:
            subprocess.check_call(cmd)
        except subprocess.CalledProcessError as e:
            raise HTTPException(status_code=500, detail=f"whisperx failed: {e}")

        # WhisperX writes <basename>.json
        base = os.path.splitext(os.path.basename(in_path))[0]
        json_path = os.path.join(out_dir, f"{base}.json")
        if not os.path.exists(json_path):
            raise HTTPException(status_code=500, detail="output json not found")

        with open(json_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        return data
