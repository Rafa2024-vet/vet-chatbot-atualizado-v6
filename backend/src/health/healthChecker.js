// ESM
import os from 'node:os';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { Gauge, register } from 'prom-client';

const depGauge = new Gauge({
  name: 'app_dependency_up',
  help: 'Estado das dependências (1=up, 0=down)',
  labelNames: ['name'],
});

async function fsWritableCheck() {
  const p = join(os.tmpdir(), `rw-check-${Date.now()}`);
  await fs.writeFile(p, 'ok');
  await fs.unlink(p);
  return true;
}

export class HealthChecker {
  constructor(checks = []) {
    this.checks = checks;
    this.cacheMs = 1000; // evita espancar checks pesados
    this._last = null;
  }

  async readiness() {
    const now = Date.now();
    if (this._last && now - this._last.t < this.cacheMs) return this._last.v;

    const details = [];
    let ok = true;

    for (const c of this.checks) {
      try {
        const up = await c.fn();
        details.push({ name: c.name, up: !!up });
        depGauge.set({ name: c.name }, up ? 1 : 0);
        if (!up && !c.optional) ok = false;
      } catch (e) {
        details.push({ name: c.name, up: false });
        depGauge.set({ name: c.name }, 0);
        if (!c.optional) ok = false;
      }
    }

    const value = { ok, details };
    this._last = { t: now, v: value };
    return value;
  }
}

// checks padrão (adicione DB, Redis, fila etc. quando existir)
export const checker = new HealthChecker([
  { name: 'fs_writable', fn: fsWritableCheck },
  { name: 'env_loaded', fn: async () => Boolean(process.env.NODE_ENV) },
]);

// Útil para testes
export function __setChecks(checks) {
  checker.checks = checks;
}
