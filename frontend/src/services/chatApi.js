// frontend/src/services/chatApi.js
const BASE =
  (import.meta.env.VITE_API_BASE && import.meta.env.VITE_API_BASE.replace(/\/$/, "")) ||
  (import.meta.env.VITE_API_URL ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "") : "") ||
  "http://localhost:5000";

export const API_ROOT = `${BASE}/api`;

// Timeout padrão: 90s (pode ajustar via VITE_HTTP_TIMEOUT_MS)
const DEFAULT_TIMEOUT = Number(import.meta.env.VITE_HTTP_TIMEOUT_MS) || 90000;

async function http(path, { method = "GET", json, headers = {}, timeout = DEFAULT_TIMEOUT } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("timeout"), timeout); // dá motivo pro abort

  try {
    const res = await fetch(`${API_ROOT}${path}`, {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      body: json ? JSON.stringify(json) : undefined,
      signal: controller.signal,
      credentials: "include",
    });

    const ctype = res.headers.get("content-type") || "";
    const payload = ctype.includes("application/json")
      ? await res.json().catch(() => ({}))
      : await res.text();

    if (!res.ok) {
      const err = new Error(payload?.message || payload?.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.details = payload;
      throw err;
    }
    return payload;
  } catch (e) {
    // Converte AbortError em um erro amigável e identificável
    if (e?.name === "AbortError") {
      const err = new Error("Tempo esgotado ao contatar o servidor.");
      err.code = "ETIMEOUT";
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Chat unificado (/api/chat) — envia histórico [{role, content}] */
export async function sendChat(messages, options) {
  return http("/chat", { method: "POST", json: { messages, options } });
}

export async function generateReport(data) {
  return http("/reports/generate", { method: "POST", json: data });
}

export async function getSessionInfo(sessionId) {
  return http(`/chat/session/${encodeURIComponent(sessionId)}`);
}

export async function getStats() {
  return http("/stats");
}

export const Api = { BASE, API_ROOT };
export default { Api, sendChat, generateReport, getSessionInfo, getStats };
