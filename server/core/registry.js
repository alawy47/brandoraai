// Provider registry: picks providers per task, retries transient failures with backoff,
// falls back to the next provider, caches results and records usage for every attempt.
import { ProviderError } from './http.js';
import { ResultCache } from './cache.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Errors that retrying cannot fix: no credit, a bad key, or an exhausted free quota. The provider is skipped for a
// while so every request goes straight to the next one (for example Gemini) instead of failing at this one first.
export function unusable(e) {
  const msg = String(e?.message || '');
  if (/credit balance|insufficient (funds|credit)|billing|payment required|invalid.{0,12}api key|api key not valid|authentication|unauthori[sz]ed|permission_denied|incorrect api key/i.test(msg) || e?.status === 401 || e?.status === 402 || e?.status === 403) {
    return { scope: 'provider', ms: 30 * 60 * 1000, reason: 'no credit or invalid key' };
  }
  if (/exceeded your current quota|quota exceeded|resource_exhausted/i.test(msg)) return { scope: 'task', ms: 5 * 60 * 1000, reason: 'quota used up' };
  return null;
}

export class ProviderRegistry {
  /**
   * @param {object} o
   * @param {Record<string, object>} o.providers  id -> provider ({ id, configured, tasks: { text?, image?, edit?, vector?, fonts? } })
   * @param {Record<string, string[]>} o.order    task -> provider ids in preference order
   * @param {import('./usage.js').UsageTracker} o.usage
   */
  constructor({ providers, order, usage, retries = 2, baseDelayMs = 800, cache = new ResultCache() }) {
    this.providers = providers; this.order = order; this.usage = usage;
    this.retries = retries; this.baseDelayMs = baseDelayMs; this.cache = cache;
    this.cooldownUntil = {};
    this.skipReason = {};
  }

  available(task) {
    return (this.order[task] || []).filter((id) => {
      const p = this.providers[id];
      return p && p.configured && typeof p.tasks[task] === 'function';
    });
  }

  /** Runs `task` with the first provider that succeeds. `cacheable` results are reused for identical input. */
  async run(task, input, { cacheable = false, prefer } = {}) {
    const chain = this.available(task);
    if (prefer && chain.includes(prefer)) chain.sort((a, b) => (a === prefer ? -1 : b === prefer ? 1 : 0));
    if (!chain.length) throw new ProviderError(`No provider is configured for "${task}". Add an API key (see README: Connect AI).`, { status: 503 });
    const exec = () => this.#runChain(task, input, chain);
    if (!cacheable) return exec();
    const { value, cached } = await this.cache.wrap(ResultCacheKey(task, input), exec);
    return { ...value, cached };
  }

  async #runChain(task, input, chain) {
    const errors = [];
    for (const id of chain) {
      if ((this.cooldownUntil[id] || 0) > Date.now() || (this.cooldownUntil[`${id}:${task}`] || 0) > Date.now()) { errors.push(`${id}: skipped (${this.skipReason[id] || this.skipReason[`${id}:${task}`] || 'cooling down'})`); continue; }
      const provider = this.providers[id];
      for (let attempt = 0; attempt <= this.retries; attempt++) {
        const t0 = Date.now();
        try {
          const out = await provider.tasks[task](input);
          this.usage.record({ task, provider: id, model: out.model, ok: true, ms: Date.now() - t0, usage: out.usage, attempt });
          return { ...out, provider: id };
        } catch (e) {
          this.usage.record({ task, provider: id, ok: false, ms: Date.now() - t0, error: e.message, status: e.status, attempt });
          errors.push(e.message);
          if (e.status === 429 && e.retryAfterMs > 5000) { this.cooldownUntil[id] = Date.now() + e.retryAfterMs; break; }
          const skip = unusable(e);
          if (skip) { const key = skip.scope === 'provider' ? id : `${id}:${task}`; this.cooldownUntil[key] = Date.now() + skip.ms; this.skipReason[key] = skip.reason; break; }
          if (!e.retryable || attempt === this.retries) break; // non-retryable: go to the next provider
          await sleep(e.retryAfterMs ?? this.baseDelayMs * 2 ** attempt + Math.random() * 250);
        }
      }
    }
    const err = new ProviderError(`All providers failed for "${task}": ${errors.join(' | ')}`, { status: 502 });
    err.details = errors;
    throw err;
  }

  status() {
    return Object.values(this.providers).map((p) => ({
      id: p.id, label: p.label, configured: p.configured, tasks: Object.keys(p.tasks),
      models: p.models || {}, coolingDown: (this.cooldownUntil[p.id] || 0) > Date.now(),
    }));
  }
}

function ResultCacheKey(task, input) {
  // Large binary inputs (images) are summarised by length + head so keys stay small but specific.
  const slim = JSON.stringify(input, (k, v) => (typeof v === 'string' && v.length > 2000 ? `${v.length}:${v.slice(0, 200)}${v.slice(-200)}` : v));
  return ResultCache.key(task, slim);
}
