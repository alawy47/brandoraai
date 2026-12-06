// The single place the UI asks for AI output.
// The app asks the server what it can do (which providers have keys) and uses the AI only for
// those tasks. Everything else falls back to the built-in sample engine, and the UI says so.
//
// VITE_API_URL:  empty  → sample mode only
//                "/"    → the API lives on the same site (Netlify Functions)
//                URL    → a separate API server (see README)
import { generateConcepts } from '../lib/generator';
import { interpretLogoRequest } from '../lib/logoEdits';
import { generateCreativeBrief } from '../lib/brief';
import { accessToken } from './cloud';
import { generateDirectionVariations } from '../lib/logoDirections';

const RAW = (import.meta.env.VITE_API_URL || '').trim();
export const apiConfigured = Boolean(RAW);
const API = RAW === '/' ? '' : RAW.replace(/\/+$/, '');
export const apiUrl = RAW === '/' ? (typeof window !== 'undefined' ? window.location.origin : '/') : RAW;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---- What the server can do ------------------------------------------------------------ */
let caps = { checking: apiConfigured, reachable: false, text: false, image: false, edit: false, status: null, error: '' };
const listeners = new Set();
export const getBackend = () => caps;
export const subscribeBackend = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const setCaps = (c) => { caps = c; listeners.forEach((f) => f()); };

/**
 * Asks the server which providers are configured. Retries once with a longer wait, because the first
 * request after a quiet period can be slow (a cold function, or a VPN or slow connection).
 */
export async function probeBackend() {
  if (!apiConfigured) return setCaps({ ...caps, checking: false });
  setCaps({ ...caps, checking: true });
  let lastError = '';
  for (const wait_ms of [12000, 30000]) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), wait_ms);
    try {
      const res = await fetch(`${API}/api/providers/status`, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) throw new Error(res.ok ? 'No API was found at this address.' : `The API answered ${res.status}.`);
      const status = await res.json();
      const r = status.routing || {};
      return setCaps({ checking: false, reachable: true, text: !!r.text?.length, image: !!r.image?.length, edit: !!r.edit?.length, status, error: '' });
    } catch (e) {
      lastError = e.name === 'AbortError' ? 'The API did not answer in time. Check your connection (turn off a VPN), then press Refresh.'
        : e.name === 'TypeError' ? 'Could not connect to the API. Check your connection (turn off a VPN or ad blocker), then press Refresh.' : e.message;
      if (e.message.startsWith('No API') || e.message.startsWith('The API answered')) break; // retrying will not help
    } finally { clearTimeout(timer); }
    await wait(800);
  }
  setCaps({ checking: false, reachable: false, text: false, image: false, edit: false, status: null, error: lastError });
}

// If the first check failed, check again before an AI action so one slow start does not lock the app into sample mode.
async function ensureProbed() { if (apiConfigured && !caps.reachable && !caps.checking) await probeBackend(); }

/* ---- Requests -------------------------------------------------------------------------- */
async function post(path, body, token = accessToken()) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `The request failed (${res.status}). Try again.`);
  }
  return res.json();
}

async function pollJob(id, onStep, token = accessToken()) {
  const started = Date.now();
  for (;;) {
    await wait(1200);
    if (Date.now() - started > 14 * 60 * 1000) throw new Error('The generation took too long. Try again.');
    const res = await fetch(`${API}/api/jobs/${id}`, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Cache-Control': 'no-store' } });
    if (res.status === 404) throw new Error('The generation was lost. Try again.');
    const job = await res.json().catch(() => ({}));
    if (job.progress != null) onStep?.(Math.min(6, Math.floor(job.progress * 7)));
    if (job.status === 'done') return job.result;
    if (job.status === 'failed') throw new Error(job.error || 'The generation failed. Try again.');
  }
}

/** Runs one AI task as a background job and waits for its result. */
async function runTask(type, payload, { onStep, token } = {}) {
  const { jobId } = await post('/api/jobs', { type, ...payload }, token);
  return pollJob(jobId, onStep, token);
}

/** A plain request to the API. Returns { status, data } and does not throw on HTTP errors. */
export async function apiRequest(path, { method = 'GET', headers = {}, body } = {}) {
  const res = await fetch(`${API}${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}
export { runTask };

/* ---- Tasks ----------------------------------------------------------------------------- */

/** Returns { seed, brief, concepts: Concept[3] }. */
export async function generateBrand(input, { onStep, token } = {}) {
  const seed = Date.now();
  await ensureProbed();
  if (caps.text) {
    onStep?.(0);
    const data = await runTask('brand', { input }, { onStep, token });
    return { seed: data.seed ?? seed, concepts: data.concepts, brief: { ...data.brief, source: 'ai' } };
  }
  // Sample mode: walk through the steps so the experience matches a real run.
  for (let i = 0; i < 7; i++) {
    onStep?.(i);
    await wait(420 + Math.random() * 260);
  }
  return { seed, concepts: generateConcepts(input, seed), brief: generateCreativeBrief(input) };
}

/**
 * Refine one logo from a plain-language request.
 * With a language model: it returns a validated config patch. Without: a keyword interpreter handles common requests.
 * @returns {{ patch: object, applied: string[], source: 'ai' | 'offline', note?: string }}
 */
export async function refineLogo({ project, logo, request, lang, history = [], token }) {
  await ensureProbed();
  if (caps.text) {
    const data = await runTask('refine', { input: project.input, logo, request, history }, { token });
    return { patch: data.patch, applied: data.applied || [], note: data.note, source: 'ai' };
  }
  return { ...interpretLogoRequest(request, logo, lang), source: 'offline' };
}

/** More logos inside one creative direction. */
export async function generateDirectionLogos({ project, direction, start, token }) {
  await ensureProbed();
  if (caps.text) return (await runTask('directions', { input: project.input, direction, count: 6 }, { token })).logos;
  await wait(450);
  return generateDirectionVariations(direction, project, start, 6);
}

/** A photographic mockup from the image provider. Needs an image-editing provider. */
export async function generateMockupPhoto({ project, concept, scene, token }) {
  await ensureProbed();
  if (!caps.edit) throw new Error('Connect an image provider to generate photo mockups.');
  const palette = concept.palette.map((c) => `${c.role} ${c.hex}`).join(', ');
  // The real vector logo is rendered and sent as the reference, so the model places it rather than redrawing it.
  const { standaloneLogoSvg, svgToPngDataUrl } = await import('../lib/download');
  const logoPng = await svgToPngDataUrl(await standaloneLogoSvg({ name: project.input.name, concept }), 1024);
  const data = await runTask('mockup', { input: project.input, scene, palette, tagline: concept.tagline, logoPng }, { token });
  return { image: data.image, provider: data.provider };
}

/** AI symbol: the image model draws a flat mark, the server vectorises it into one SVG path. */
export async function generateCustomSymbol({ project, idea, direction, count = 1, token }) {
  await ensureProbed();
  if (!caps.image) throw new Error('Connect an image provider to draw custom symbols.');
  const data = await runTask('symbol', { input: project.input, idea, direction, count }, { token });
  return { ...data, options: data.options || [data.custom] };
}

// The parts of a concept the language model needs to write in the brand's voice.
const conceptBrief = (c = {}) => ({ title: c.title, tagline: c.tagline, summary: c.summary, voice: c.voice, values: c.values });

/** A photograph for a template, from an English description: returns a data URL (JPEG). */
export async function generatePhoto({ project, concept, subject, token }) {
  await ensureProbed();
  if (!caps.image) throw new Error('Connect an image provider to generate photos.');
  const palette = concept.palette.map((c) => `${c.role} ${c.hex}`).join(', ');
  return (await runTask('photo', { input: project.input, subject, palette }, { token })).image;
}

/** Three symbol ideas from the brief and the chosen concept: [{ label, prompt }]. */
export async function suggestSymbolIdeas({ project, concept, token }) {
  await ensureProbed();
  if (!caps.text) throw new Error('Connect a language model to suggest symbol ideas.');
  return (await runTask('symbolIdeas', { input: project.input, concept: conceptBrief(concept) }, { token })).ideas;
}

/** Text for the given templates, written for this brand: { [templateId]: { kicker, headline, … } }. */
export async function writeTemplateCopy({ project, concept, templates, token }) {
  await ensureProbed();
  if (!caps.text) throw new Error('Connect a language model to write the template text.');
  return (await runTask('templates', { input: project.input, concept: conceptBrief(concept), templates }, { token })).copy;
}
