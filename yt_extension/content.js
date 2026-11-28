const POLL_INTERVAL_MS = 1200;
const CANCEL_HIDE_DELAY_MS = 2500;
const BAR_ID = "yt-media-helper-bar";

let pollTimer = null;
let cancelHideTimer = null;
let activeJobId = null;

function apiFetch(endpoint, method = "GET", body = null) {
  return new Promise((resolve, reject) => {
    if (!chrome || !chrome.runtime || !chrome.runtime.sendMessage) {
      reject(new Error("Eklenti bağlantı arayüzü bulunamadı."));
      return;
    }

    chrome.runtime.sendMessage(
      {
        type: "API_REQUEST",
        payload: { endpoint, method, body }
      },
      (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!response) {
          reject(new Error("Arka plan servisinden yanıt alınamadı."));
          return;
        }
        if (!response.ok) {
          reject(new Error(response.error || `Sunucu hatası (${response.status})`));
          return;
        }
        resolve(response.data);
      }
    );
  });
}

function getPageMode() {
  if (
    window.location.pathname === "/watch" &&
    new URLSearchParams(window.location.search).has("v")
  ) {
    return "watch";
  }
  if (window.location.pathname.startsWith("/shorts/")) {
    return "shorts";
  }
  return null;
}

function getCurrentVideoUrl() {
  return window.location.href;
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

function clearCancelHideTimer() {
  if (cancelHideTimer) {
    clearTimeout(cancelHideTimer);
    cancelHideTimer = null;
  }
}

function findWatchAnchor() {
  return (
    document.querySelector("#below") ||
    document.querySelector("#above-the-fold") ||
    document.querySelector("#meta-contents")
  );
}

function setStatusUI(state, message, autoHideAfterMs = 0) {
  const statusBox = document.getElementById("ytmh-status");
  const badge = document.getElementById("ytmh-badge");
  const msgEl = document.getElementById("ytmh-msg");
  const btnMp4 = document.getElementById("ytmh-btn-mp4");
  const btnMp3 = document.getElementById("ytmh-btn-mp3");
  const btnCancel = document.getElementById("ytmh-btn-cancel");

  if (!statusBox || !badge || !msgEl) return;

  clearCancelHideTimer();
  statusBox.style.display = "flex";
  const safeState = state || "bekliyor";
  badge.className = `ytmh-badge ytmh-badge-${safeState}`;
  badge.textContent = safeState.toUpperCase();
  msgEl.textContent = message || "";

  const isBusy = safeState === "bekliyor" || safeState === "isleniyor";
  if (btnMp4) btnMp4.disabled = isBusy;
  if (btnMp3) btnMp3.disabled = isBusy;
  if (btnCancel) btnCancel.disabled = !isBusy || !activeJobId;

  if (autoHideAfterMs > 0) {
    cancelHideTimer = setTimeout(() => {
      const currentStatusBox = document.getElementById("ytmh-status");
      if (currentStatusBox) {
        currentStatusBox.style.display = "none";
      }
      cancelHideTimer = null;
    }, autoHideAfterMs);
  }
}

function startPolling(jobId) {
  stopPolling();
  activeJobId = jobId;

  const tick = async () => {
    try {
      const job = await apiFetch(`/status/${encodeURIComponent(jobId)}`, "GET");
      const isCancelled = job.status === "iptal";
      setStatusUI(
        job.status,
        job.message,
        isCancelled ? CANCEL_HIDE_DELAY_MS : 0
      );

      if (
        job.status === "tamamlandi" ||
        job.status === "iptal" ||
        job.status === "hata"
      ) {
        stopPolling();
        if (activeJobId === jobId) {
          activeJobId = null;
          setStatusUI(
            job.status,
            job.message,
            isCancelled ? CANCEL_HIDE_DELAY_MS : 0
          );
        }
      }
    } catch (err) {
      setStatusUI("hata", `Durum alınamadı: ${err.message}`);
      stopPolling();
      activeJobId = null;
    }
  };

  tick();
  pollTimer = setInterval(tick, POLL_INTERVAL_MS);
}

async function triggerDownload(format) {
  const url = getCurrentVideoUrl();
  const qualitySelect = document.getElementById("ytmh-quality");
  const quality = qualitySelect ? qualitySelect.value : "best";

  const qualityLabel =
    format === "mp4"
      ? ` (${quality === "best" ? "En Yüksek" : quality + "p"})`
      : "";
  setStatusUI(
    "bekliyor",
    `${format.toUpperCase()}${qualityLabel} isteği gönderiliyor...`
  );

  try {
    const data = await apiFetch("/download", "POST", {
      url,
      format,
      quality
    });

    activeJobId = data.job_id;
    setStatusUI(data.status, data.message);
    startPolling(data.job_id);
  } catch (err) {
    setStatusUI(
      "hata",
      `Yerel sunucuya bağlanılamadı (${err.message}). 127.0.0.1:8000 adresini kontrol edin.`
    );
  }
}

async function cancelCurrentDownload() {
  if (!activeJobId) return;

  const btnCancel = document.getElementById("ytmh-btn-cancel");
  if (btnCancel) btnCancel.disabled = true;

  try {
    const data = await apiFetch(
      `/cancel/${encodeURIComponent(activeJobId)}`,
      "POST"
    );
    setStatusUI(
      data.status || "iptal",
      data.message || "İşlem iptal edildi.",
      CANCEL_HIDE_DELAY_MS
    );
  } catch (err) {
    setStatusUI("hata", `İptal isteği gönderilemedi: ${err.message}`);
  } finally {
    stopPolling();
    activeJobId = null;
    const btnMp4 = document.getElementById("ytmh-btn-mp4");
    const btnMp3 = document.getElementById("ytmh-btn-mp3");
    if (btnMp4) btnMp4.disabled = false;
    if (btnMp3) btnMp3.disabled = false;
    if (btnCancel) btnCancel.disabled = true;
  }
}

function buildBarElement() {
  const bar = document.createElement("div");
  bar.id = BAR_ID;
  bar.innerHTML = `
    <div class="ytmh-top-row">
      <div class="ytmh-brand-group">
        <span class="ytmh-title">Yerel İndirici</span>
        <span class="ytmh-author">Created by V.EFE</span>
      </div>
      <div class="ytmh-controls">
        <select id="ytmh-quality" class="ytmh-select" title="Video Kalitesi">
          <option value="best" selected>Kalite: En Yüksek</option>
          <option value="1080">1080p</option>
          <option value="720">720p</option>
          <option value="480">480p</option>
          <option value="360">360p</option>
        </select>
        <button id="ytmh-btn-mp4" class="ytmh-btn ytmh-btn-mp4">MP4</button>
        <button id="ytmh-btn-mp3" class="ytmh-btn ytmh-btn-mp3">MP3</button>
        <button id="ytmh-btn-cancel" class="ytmh-btn ytmh-btn-cancel" disabled>İptal</button>
      </div>
    </div>
    <div id="ytmh-status" class="ytmh-status">
      <span id="ytmh-badge" class="ytmh-badge ytmh-badge-bekliyor">BEKLİYOR</span>
      <span id="ytmh-msg" class="ytmh-msg"></span>
    </div>
  `;

  bar
    .querySelector("#ytmh-btn-mp4")
    .addEventListener("click", () => triggerDownload("mp4"));
  bar
    .querySelector("#ytmh-btn-mp3")
    .addEventListener("click", () => triggerDownload("mp3"));
  bar
    .querySelector("#ytmh-btn-cancel")
    .addEventListener("click", cancelCurrentDownload);

  return bar;
}

function mountBar() {
  const mode = getPageMode();
  if (!mode) {
    const existing = document.getElementById(BAR_ID);
    if (existing) existing.remove();
    return;
  }

  let bar = document.getElementById(BAR_ID);
  if (!bar) {
    bar = buildBarElement();
  }

  const isShorts = mode === "shorts";
  bar.classList.toggle("ytmh-shorts", isShorts);

  if (isShorts) {
    const targetParent = document.body || document.documentElement;
    if (targetParent && bar.parentElement !== targetParent) {
      targetParent.appendChild(bar);
    }
  } else {
    const anchor = findWatchAnchor();
    if (!anchor) return;

    if (bar.parentElement !== anchor || anchor.firstElementChild !== bar) {
      anchor.prepend(bar);
    }
  }
}

document.addEventListener("yt-navigate-finish", () => {
  mountBar();
});

const observer = new MutationObserver(() => {
  mountBar();
});

observer.observe(document.body || document.documentElement, {
  childList: true,
  subtree: true
});

mountBar();
