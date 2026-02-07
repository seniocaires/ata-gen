import os
import shutil
import subprocess
import tempfile
from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse

app = FastAPI()

@app.get("/health")
def health():
    return {"status": "ok"}


def _safe_unlink(path: str) -> None:
    try:
        os.remove(path)
    except FileNotFoundError:
        pass


def _is_docx(path: str) -> bool:
    try:
        with open(path, "rb") as f:
            return f.read(4) == b"PK\x03\x04"
    except OSError:
        return False


@app.post("/convert")
def convert(
    background_tasks: BackgroundTasks,
    txt: UploadFile = File(...),
    modelo: UploadFile | None = File(None),
):
    if not txt.filename.lower().endswith(".txt"):
        raise HTTPException(status_code=400, detail="Only .txt files are supported")

    txt_tmp = tempfile.NamedTemporaryFile(suffix=".txt", delete=False)
    out_tmp = tempfile.NamedTemporaryFile(suffix=".docx", delete=False)

    txt_path = txt_tmp.name
    out_path = out_tmp.name

    txt_tmp.close()
    out_tmp.close()

    try:
        with open(txt_path, "wb") as f:
            shutil.copyfileobj(txt.file, f)

        modelo_path = None
        if modelo is not None:
            if not modelo.filename.lower().endswith(".docx"):
                raise HTTPException(status_code=400, detail="Only .docx templates are supported")
            modelo_tmp = tempfile.NamedTemporaryFile(suffix=".docx", delete=False)
            modelo_path = modelo_tmp.name
            modelo_tmp.close()
            with open(modelo_path, "wb") as f:
                shutil.copyfileobj(modelo.file, f)
            if not _is_docx(modelo_path):
                raise HTTPException(status_code=400, detail="Template is not a valid .docx")
        else:
            fallback = os.path.join(os.path.dirname(__file__), "reference.docx")
            if os.path.exists(fallback) and _is_docx(fallback):
                modelo_path = fallback

        cmd = [
            "pandoc",
            txt_path,
            "-o",
            out_path,
            "--resource-path=.",
            "--from=markdown+pipe_tables+raw_html",
        ]
        if modelo_path:
            cmd.append(f"--reference-doc={modelo_path}")

        try:
            subprocess.check_call(cmd)
        except subprocess.CalledProcessError as e:
            raise HTTPException(status_code=500, detail=f"pandoc failed: {e}")

        if not _is_docx(out_path):
            raise HTTPException(status_code=500, detail="Generated file is not a valid .docx")

        background_tasks.add_task(_safe_unlink, txt_path)
        if modelo_path and os.path.dirname(modelo_path) != os.path.dirname(__file__):
            background_tasks.add_task(_safe_unlink, modelo_path)
        background_tasks.add_task(_safe_unlink, out_path)

        return FileResponse(
            out_path,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            filename="output.docx",
        )
    except Exception:
        _safe_unlink(txt_path)
        _safe_unlink(out_path)
        raise
