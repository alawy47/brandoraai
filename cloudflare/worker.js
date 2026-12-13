// BRANDORA on Cloudflare Workers (free plan): the website (static assets in dist/) and the AI API on one Worker.
//   /api/*      → handleApi (the same code the Netlify functions use)
//   anything else → the built single-page app (served by Workers Static Assets, see wrangler.jsonc)
// Long AI jobs run in a Durable Object alarm (up to 15 minutes of wall time), not in the request.
// Job state, usage and rate limits live in Durable Object storage (SQLite-backed, available on the free plan).
import { DurableObject } from 'cloudflare:workers';
import { handleApi, runJob } from '../netlify/lib/api.js';

/** Generic key-value store; one instance per store name ("jobs", "usage", "ratelimit"). */
export class KVStore extends DurableObject {
  async get(k) { return (await this.ctx.storage.get(k)) ?? null; }
  async set(k, v) { await this.ctx.storage.put(k, v); }
  async del(k) { await this.ctx.storage.delete(k); }
  async keys(prefix = '') { return [...(await this.ctx.storage.list({ prefix })).keys()]; }
}

const storesFor = (env) => (name) => {
  const stub = env.STORE.get(env.STORE.idFromName(name));
  return { get: (k) => stub.get(k), set: (k, v) => stub.set(k, v), del: (k) => stub.del(k), keys: (p) => stub.keys(p) };
};

/** One instance per job. start() saves the job id and secret and sets an alarm; the alarm runs the AI task. */
export class JobRunner extends DurableObject {
  async start(jobId, token) {
    await this.ctx.storage.put('job', { jobId, token });
    await this.ctx.storage.setAlarm(Date.now());
  }
  async alarm() {
    const job = await this.ctx.storage.get('job');
    if (!job) return;
    const stores = storesFor(this.env);
    if (job.tried) {
      // The first run was cut off (usually the free plan's CPU limit). Cloudflare retries alarms; fail the job
      // clearly instead of leaving it "running" until it times out.
      await this.ctx.storage.deleteAll();
      const rec = await stores('jobs').get(job.jobId);
      if (rec && rec.status !== 'done' && rec.status !== 'failed') {
        await stores('jobs').set(job.jobId, { ...rec, status: 'failed', error: 'The generation stopped before it finished. Try again.', finishedAt: Date.now() });
      }
      return;
    }
    await this.ctx.storage.put('job', { ...job, tried: true });
    await runJob(job, { stores, env: this.env });
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    // Cloudflare gives the visitor's IP in cf-connecting-ip; the shared code reads x-forwarded-for.
    const headers = new Headers(req.headers);
    const ip = req.headers.get('cf-connecting-ip');
    if (ip) headers.set('x-forwarded-for', ip);
    return handleApi(new Request(req, { headers }), {
      stores: storesFor(env),
      env,
      host: 'cloudflare',
      trigger: (jobId, token) => env.JOBS.get(env.JOBS.idFromName(jobId)).start(jobId, token),
    });
  },
};
