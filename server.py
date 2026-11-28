from datetime import datetime, timezone
import os
from pathlib import Path
from threading import Event, Lock
from typing import Literal
from urllib.parse import urlparse
import uuid

import certifi
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import yt_dlp

os.environ.setdefault("SSL_CERT_FILE", certifi.where())
os.environ.setdefault("REQUESTS_CA_BUNDLE", certifi.where())

app = FastAPI(title="Local YouTube Media Helper API", version="1.3.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DOWNLOAD_DIR = Path.home() / "Downloads" / "YT_Media_Helper"
DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)

JobStatus = Literal["bekliyor", "isleniyor", "tamamlandi", "iptal", "hata"]
QualityOption = Literal["best", "1080", "720", "480", "360"]

jobs: dict[str, dict] = {}
cancel_events: dict[str, Event] = {}
jobs_lock = Lock()


class DownloadRequest(BaseModel):
    url: str = Field(..., min_length=5)
    format: Literal["mp4", "mp3"]
    quality: QualityOption = "best"


class DownloadCancelledError(Exception):
    """Kullanıcı tarafından iptal edilen indirme görevleri için özel hata."""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def update_job(job_id: str, **fields) -> None:
    with jobs_lock:
        if job_id in jobs:
            jobs[job_id].update(fields)
            jobs[job_id]["updated_at"] = now_iso()


def is_cancelled(job_id: str) -> bool:
    with jobs_lock:
        ev = cancel_events.get(job_id)
        return bool(ev and ev.is_set())


def is_valid_youtube_url(url: str) -> bool:
    try:
        parsed = urlparse(url.strip())
        host = (parsed.hostname or "").lower()
        allowed_hosts = {
            "youtube.com",
            "www.youtube.com",
            "m.youtube.com",
            "youtu.be",
        }
        return parsed.scheme in {"http", "https"} and host in allowed_hosts
    except Exception:
        return False


def build_mp4_format(quality: QualityOption) -> str:
    if quality == "best":
        return "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best"
    height = int(quality)
    return (
        f"bestvideo[height<={height}][ext=mp4]+bestaudio[ext=m4a]/"
        f"bestvideo[height<={height}]+bestaudio/"
        f"best[height<={height}]/best"
    )


def run_yt_dlp(
    job_id: str,
    url: str,
    fmt: Literal["mp4", "mp3"],
    quality: QualityOption = "best",
) -> None:
    if is_cancelled(job_id):
        update_job(job_id, status="iptal", message="İşlem kullanıcı tarafından iptal edildi.")
        return

    update_job(
        job_id,
        status="isleniyor",
        message="Video bilgisi alınıyor ve indiriliyor...",
    )

    outtmpl = str(DOWNLOAD_DIR / "%(title)s [%(id)s].%(ext)s")

    def progress_hook(d: dict) -> None:
        if is_cancelled(job_id):
            raise DownloadCancelledError("İptal isteği algılandı.")

        info = d.get("info_dict") or {}
        title = info.get("title")
        if title:
            update_job(job_id, title=title)

        if d.get("status") == "downloading":
            pct = (d.get("_percent_str") or "").strip()
            speed = (d.get("_speed_str") or "").strip()
            detail = f"İndiriliyor: {pct}".strip()
            if speed and speed != "N/A":
                detail += f" ({speed})"
            update_job(job_id, status="isleniyor", message=detail)
        elif d.get("status") == "finished":
            msg = (
                "MP3'e dönüştürülüyor..."
                if fmt == "mp3"
                else "Dosya birleştiriliyor..."
            )
            update_job(job_id, status="isleniyor", message=msg)

    base_opts = {
        "outtmpl": outtmpl,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "progress_hooks": [progress_hook],
    }

    if fmt == "mp3":
        ydl_opts = {
            **base_opts,
            "format": "bestaudio/best",
            "postprocessors": [
                {
                    "key": "FFmpegExtractAudio",
                    "preferredcodec": "mp3",
                    "preferredquality": "192",
                }
            ],
        }
    else:
        ydl_opts = {
            **base_opts,
            "format": build_mp4_format(quality),
            "merge_output_format": "mp4",
        }

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            title = (info or {}).get("title") or "İçerik"
        if is_cancelled(job_id):
            update_job(job_id, status="iptal", message="İşlem kullanıcı tarafından iptal edildi.")
            return
        update_job(
            job_id,
            status="tamamlandi",
            title=title,
            message=f"Tamamlandı ({fmt.upper()}): {title}",
        )
    except DownloadCancelledError:
        update_job(
            job_id,
            status="iptal",
            message="İşlem kullanıcı tarafından iptal edildi.",
        )
    except Exception as exc:
        if is_cancelled(job_id):
            update_job(
                job_id,
                status="iptal",
                message="İşlem kullanıcı tarafından iptal edildi.",
            )
            return
        update_job(
            job_id,
            status="hata",
            message=f"İşlem sırasında hata oluştu: {exc}",
        )


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "download_dir": str(DOWNLOAD_DIR),
    }


@app.post("/download")
def start_download(payload: DownloadRequest, background_tasks: BackgroundTasks):
    if not is_valid_youtube_url(payload.url):
        raise HTTPException(
            status_code=400,
            detail="Geçersiz veya desteklenmeyen YouTube bağlantısı.",
        )

    job_id = str(uuid.uuid4())
    event = Event()
    job_record = {
        "job_id": job_id,
        "url": payload.url.strip(),
        "format": payload.format,
        "quality": payload.quality,
        "status": "bekliyor",
        "title": None,
        "message": "Görev kuyrukta bekliyor...",
        "output_dir": str(DOWNLOAD_DIR),
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }

    with jobs_lock:
        jobs[job_id] = job_record
        cancel_events[job_id] = event

    background_tasks.add_task(
        run_yt_dlp,
        job_id,
        payload.url.strip(),
        payload.format,
        payload.quality,
    )
    return job_record


@app.post("/cancel/{job_id}")
def cancel_download(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)
        ev = cancel_events.get(job_id)

    if not job:
        raise HTTPException(status_code=404, detail="Görev bulunamadı.")

    if job["status"] in {"tamamlandi", "hata", "iptal"}:
        return job

    if ev:
        ev.set()

    update_job(job_id, status="iptal", message="İptal talebi alındı, işlem durduruluyor...")
    with jobs_lock:
        return jobs[job_id]


@app.get("/status/{job_id}")
def get_job_status(job_id: str):
    with jobs_lock:
        job = jobs.get(job_id)

    if not job:
        raise HTTPException(status_code=404, detail="Görev bulunamadı.")

    return job
