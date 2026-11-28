const API_BASE = "http://127.0.0.1:8000";
const POLL_INTERVAL_MS = 1500;

const urlBox = document.getElementById("url-box");
const btnMp4 = document.getElementById("btn-mp4");
const btnMp3 = document.getElementById("btn-mp3");
const statusCard = document.getElementById("status-card");
const statusBadge = document.getElementById("status-badge");
const statusMessage = document.getElementById("status-message");
const statusMeta = document.getElementById("status-meta");

let currentYouTubeUrl = null;
let pollTimer = null;

function isYouTubeWatchOrShorts(urlStr) {
  try {
    const u = new URL(urlStr);
    const isYouTubeHost =
      u.hostname === "www.youtube.com" ||
      u.hostname === "youtube.com" ||
      u.hostname === "m.youtube.com";
    return isYouTubeHost && (u.pathname === "/watch" || u.pathname.startsWith("/shorts/"));
  } catch {
    return false;
  }
}

function renderJobStatus(job) {
  statusCard.style.display = "block";
  const state = job.status || "bekliyor";
  statusBadge.className = `badge badge-${state}`;
  statusBadge.textContent = state.toUpperCase();
  statusMessage.textContent = job.message || "";

  const parts = [];
  if (job.format) parts.push(`Format: ${job.format.toUpperCase()}`);
  if (job.job_id) parts.push(`ID: ${job.job_id.slice(0, 8)}`);
  statusMeta.textContent = parts.join(" • ");

  const isActive = state === "bekliyor" || state === "isleniyor";
  if (currentYouTubeUrl) {
    btnMp4.disabled = isActive;
    btnMp3.disabled = isActive;
  }
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

async function fetchStatusOnce(jobId) {
  const res = await fetch(`${API_BASE}/status/${encodeURIComponent(jobId)}`);
  if (!res.ok) {
    throw new Error(`Durum sorgusu başarısız (${res.status})`);
  }
  return res.json();
}

function startPolling(jobId) {
  stopPolling();

  const tick = async () => {
    try {
      const job = await fetchStatusOnce(jobId);
      renderJobStatus(job);

      if (job.status === "tamamlandi" || job.status === "hata") {
        stopPolling();
      }
    } catch (err) {
      renderJobStatus({
        job_id: jobId,
        status: "hata",
        message: `Durum okunamadı: ${err.message}`
      });
      stopPolling();
    }
  };

  tick();
  pollTimer = setInterval(tick, POLL_INTERVAL_MS);
}

async function sendDownloadRequest(format) {
  if (!currentYouTubeUrl) return;

  btnMp4.disabled = true;
  btnMp3.disabled = true;

  renderJobStatus({
    status: "bekliyor",
    format,
    message: "İstek yerel sunucuya gönderiliyor..."
  });

  try {
    const response = await fetch(`${API_BASE}/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: currentYouTubeUrl,
        format
      })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.detail || `Sunucu yanıtı: ${response.status}`);
    }

    await chrome.storage.local.set({ lastJobId: data.job_id });
    renderJobStatus(data);
    startPolling(data.job_id);
  } catch (err) {
    renderJobStatus({
      status: "hata",
      format,
      message:
        `Yerel servise bağlanılamadı (${err.message}). ` +
        `127.0.0.1:8000 adresindeki FastAPI sunucusunu kontrol edin.`
    });
    btnMp4.disabled = false;
    btnMp3.disabled = false;
  }
}

async function initPopup() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !tab.url || !isYouTubeWatchOrShorts(tab.url)) {
    urlBox.textContent = "Lütfen açık bir YouTube video veya Shorts sekmesine geçin.";
  } else {
    currentYouTubeUrl = tab.url;
    urlBox.textContent = currentYouTubeUrl;
    btnMp4.disabled = false;
    btnMp3.disabled = false;
  }

  const { lastJobId } = await chrome.storage.local.get("lastJobId");
  if (lastJobId) {
    try {
      const job = await fetchStatusOnce(lastJobId);
      renderJobStatus(job);
      if (job.status === "bekliyor" || job.status === "isleniyor") {
        startPolling(lastJobId);
      }
    } catch {
      // Sunucu yeniden başlatılmışsa eski job_id bulunamayabilir; sessizce geç
    }
  }
}

btnMp4.addEventListener("click", () => sendDownloadRequest("mp4"));
btnMp3.addEventListener("click", () => sendDownloadRequest("mp3"));
window.addEventListener("unload", stopPolling);

initPopup();