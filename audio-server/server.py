import os
import shutil
import tempfile
import subprocess
from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse

app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/convert")
def convert(background_tasks: BackgroundTasks, file: UploadFile = File(...)):
    if not file.filename.lower().endswith(".mp4"):
        raise HTTPException(status_code=400, detail="Only .mp4 files are supported")

    in_tmp = tempfile.NamedTemporaryFile(suffix=".mp4", delete=False)
    out_tmp = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)
    in_path = in_tmp.name
    out_path = out_tmp.name
    in_tmp.close()
    out_tmp.close()

    try:
        with open(in_path, "wb") as f:
            shutil.copyfileobj(file.file, f)

        cmd = [
            "ffmpeg",
            "-y",
            "-i", in_path,
            "-vn",
            "-acodec", "libmp3lame",
            "-q:a", "4",
            "-ar", "16000",
            "-ac", "1",
            out_path,
        ]

        try:
            subprocess.check_call(cmd)
        except subprocess.CalledProcessError as e:
            raise HTTPException(status_code=500, detail=f"ffmpeg failed: {e}")

        background_tasks.add_task(_safe_unlink, in_path)
        background_tasks.add_task(_safe_unlink, out_path)

        return FileResponse(
            out_path,
            media_type="audio/mpeg",
            filename="output.mp3",
        )
    except Exception:
        _safe_unlink(in_path)
        _safe_unlink(out_path)
        raise


def _safe_unlink(path: str) -> None:
    try:
        os.remove(path)
    except FileNotFoundError:
        pass
