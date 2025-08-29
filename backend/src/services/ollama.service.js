// backend/src/services/ollama.service.js
const { 
  OLLAMA_URL = 'http://127.0.0.1:11434', 
  LLM_MODEL = 'llama3.2',
  OLLAMA_TIMEOUT = '30000' // 30 seconds default
} = process.env;

// Node 18+ tem fetch global
export async function generateCompletion({ prompt, model, temperature = 0.2, system, context }) {
  const url = `${OLLAMA_URL.replace(/\/$/, '')}/api/generate`;
  const timeout = parseInt(OLLAMA_TIMEOUT, 10) || 30000;
  
  const body = {
    model: model || LLM_MODEL,
    prompt,
    stream: false,
    system,
    options: { temperature },
    ...(context ? { context } : {}),
  };

  // Create AbortController for timeout
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Ollama error (${res.status}) ${text}`.slice(0, 300));
      err.status = 502;
      throw err;
    }

    const data = await res.json();
    // Resposta típica: { response: "...", context: [numbers], ... }
    return { text: data.response || '', context: data.context };
    
  } catch (error) {
    clearTimeout(timeoutId);
    
    if (error.name === 'AbortError') {
      const err = new Error(`Ollama timeout after ${timeout}ms`);
      err.status = 504; // Gateway Timeout
      err.code = 'OLLAMA_TIMEOUT';
      throw err;
    }
    
    // Network or other errors
    if (error.cause?.code === 'ECONNREFUSED') {
      const err = new Error('Ollama service unavailable');
      err.status = 503; // Service Unavailable
      err.code = 'OLLAMA_UNAVAILABLE';
      throw err;
    }
    
    throw error;
  }
}

// Health check function for Ollama service
export async function checkOllamaHealth() {
  const url = `${OLLAMA_URL.replace(/\/$/, '')}/api/version`;
  const timeout = 5000; // 5 seconds for health check
  
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  
  try {
    const res = await fetch(url, { 
      method: 'GET',
      signal: controller.signal 
    });
    
    clearTimeout(timeoutId);
    
    if (!res.ok) {
      return { healthy: false, error: `HTTP ${res.status}` };
    }
    
    const data = await res.json();
    return { healthy: true, version: data.version };
    
  } catch (error) {
    clearTimeout(timeoutId);
    
    if (error.name === 'AbortError') {
      return { healthy: false, error: 'Timeout' };
    }
    
    return { healthy: false, error: error.message };
  }
}
