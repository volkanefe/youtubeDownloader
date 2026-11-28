const API_BASE = "http://127.0.0.1:8000";

async function handleApiRequest(payload) {
  const { endpoint, method = "GET", body = null } = payload || {};
  const url = `${API_BASE}${endpoint}`;

  const options = {
    method,
    headers: {}
  };

  if (body !== null && body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const text = await response.text();

  let data = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text || `Sunucu yanıtı: ${response.status}` };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      error: data.detail || data.message || `Sunucu hatası (${response.status})`
    };
  }

  return {
    ok: true,
    status: response.status,
    data
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "API_REQUEST") {
    return false;
  }

  handleApiRequest(message.payload)
    .then((result) => sendResponse(result))
    .catch((err) =>
      sendResponse({
        ok: false,
        status: 0,
        error: err && err.message ? err.message : "Ağ bağlantı hatası"
      })
    );

  return true; // Asenkron sendResponse için açık tut
});
