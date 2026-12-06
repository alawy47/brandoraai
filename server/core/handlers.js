// The AI tasks, independent of the web framework. Express (server/index.js) and Netlify
// Functions (netlify/functions) call these with the same inputs and get the same results.
import { BrandResult, LogoList, LogoPatch, BriefInput, TemplateCopy, SymbolIdeas, normalizeLogo, normalizeFonts } from '../lib/schemas.js';
import { cleanSymbolPath } from '../lib/svgClean.js';
import { SYSTEM, brandPrompt, directionsPrompt, refinePrompt, mockupPrompt, symbolPrompt, templateCopyPrompt, symbolIdeasPrompt, photoPrompt } from '../lib/prompts.js';

// Anthropic's SDK refuses non-streaming requests that could run past 10 minutes (about 21,000 output tokens or more),
// so keep every request below that.
export const BRAND_MAX_TOKENS = 16000;

export class InputError extends Error { constructor(m) { super(m); this.status = 400; } }

const HEX = /^#[0-9A-F]{6}$/i;
const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'brand';
const dataUrl = (img) => `data:${img.mime};base64,${img.b64}`;
export const parseDataUrl = (u) => { const m = /^data:([^;]+);base64,(.+)$/.exec(u || ''); return m ? { mime: m[1], b64: m[2] } : null; };
let seq = 0;

function finishConcept(c, input) {
  const lang = input.language === 'ar' ? 'ar' : 'en';
  const slug = slugify(input.name);
  seq++;
  return {
    ...c,
    id: `concept_${Date.now().toString(36)}${seq.toString(36)}`,
    palette: c.palette.map((p) => ({ ...p, hex: HEX.test(p.hex) ? p.hex.toUpperCase() : '#777777' })),
    fonts: normalizeFonts(c.fonts),
    logo: { ...normalizeLogo(c.logo), id: `${normalizeLogo(c.logo).style}-ai-${Date.now().toString(36)}${seq}` },
    social: { posts: c.social.posts, stories: [{ type: 'arrival', ...c.social.stories.arrival }, { type: 'poll', ...c.social.stories.poll }], hashtags: c.social.hashtags },
    card: { name: lang === 'ar' ? 'ليلى حداد' : 'Layla Haddad', title: lang === 'ar' ? 'المؤسسة' : 'Founder', phone: '+971 50 123 4567', email: `hello@${slug}.com`, web: `${slug}.com`, city: lang === 'ar' ? 'دبي، الإمارات' : 'Dubai, UAE' },
  };
}

export function createHandlers(registry) {
  return {
    /** Creative brief + three concepts. */
    async brand(payload, progress = () => {}) {
      const parsed = BriefInput.safeParse(payload.input ?? payload);
      if (!parsed.success) throw new InputError('The brief is missing a name, category or personality.');
      const input = parsed.data;
      progress(0.1);
      const out = await registry.run('text', { system: SYSTEM, prompt: brandPrompt(input), schema: BrandResult, maxTokens: BRAND_MAX_TOKENS }, { cacheable: true });
      progress(0.95);
      return { seed: Date.now(), brief: out.data.brief, concepts: out.data.concepts.slice(0, 3).map((c) => finishConcept(c, input)), provider: out.provider };
    },
    async directions({ input, direction, count = 6 }) {
      if (!input?.name || !direction) throw new InputError('Send the brief and a direction.');
      const out = await registry.run('text', { system: SYSTEM, prompt: directionsPrompt(input, direction, Math.min(9, count)), schema: LogoList, maxTokens: 6000, effort: 'low' });
      return { logos: out.data.logos.map((l) => normalizeLogo(l)).map((l, i) => ({ ...l, id: `${l.style}-ai-${Date.now().toString(36)}-${i}` })), provider: out.provider };
    },
    async refine({ input, logo, request, history = [] }) {
      if (!input?.name || !logo || !request?.trim()) throw new InputError('Send the brief, the logo and what to change.');
      // The symbol's path data can be thousands of characters and says nothing the model can use, so it stays out of the prompt.
      const plain = ({ custom, id, ...rest } = {}) => rest;
      const past = (Array.isArray(history) ? history : []).slice(-4).map((h) => ({ request: String(h?.request || '').slice(0, 300), applied: (h?.applied || []).slice(0, 8).map((a) => String(a).slice(0, 120)), before: h?.before && typeof h.before === 'object' ? plain(h.before) : {} }));
      const out = await registry.run('text', { system: SYSTEM, prompt: refinePrompt(input, plain(logo), request.slice(0, 500), past), schema: LogoPatch, maxTokens: 3000, effort: 'low' });
      // The model returns the whole updated logo (it skips fields in partial patches); send only what changed.
      const next = normalizeLogo(out.data.logo, false, logo);
      const patch = Object.fromEntries(Object.entries(next).filter(([key, v]) => key !== 'id' && key !== 'custom' && v !== logo[key]));
      return { patch, applied: out.data.applied, note: out.data.note, provider: out.provider };
    },
    /** Image model draws flat symbols (up to 4 options), each vectorised into one SVG path and cleaned of stray bits. */
    async symbol({ input, idea, direction, count = 1 }) {
      if (!input?.name || !idea) throw new InputError('Describe the symbol you want.');
      const n = Math.max(1, Math.min(4, Number(count) || 1));
      const base = symbolPrompt({ input, idea: String(idea).slice(0, 300), direction });
      // Image models return a different drawing on each call, so the variations only nudge the style. Safety filters
      // (Cloudflare's in particular) sometimes refuse a harmless variation; that option is then drawn from the base prompt.
      const variants = ['', ' Alternative design with a different composition.', ' Alternative design using simpler shapes.', ' Alternative design with thinner, even lines.'];
      const draw = async (prompt) => registry.run('image', { prompt, size: '1024x1024' });
      const one = async (i) => {
        // Filters are not fully consistent: the same prompt can pass on a second try.
        const img = await draw(base + variants[i]).catch(() => draw(base)).catch(() => draw(base));
        const vec = await registry.run('vector', { b64: img.image.b64, mime: img.image.mime }, { cacheable: true });
        const clean = cleanSymbolPath(vec.d, vec.viewBox);
        return { option: { d: clean.d, viewBox: clean.viewBox }, providers: { image: img.provider, vector: vec.provider } };
      };
      const results = await Promise.allSettled(Array.from({ length: n }, (_, i) => one(i)));
      const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
      if (!ok.length) throw results[0].reason;
      return { custom: ok[0].option, options: ok.map((r) => r.option), providers: ok[0].providers };
    },
    /** A photograph for a template (food, product, interior…), from a short English description. */
    async photo({ input, subject, palette }) {
      if (!input?.category || !String(subject || '').trim()) throw new InputError('Describe the photo you want.');
      const out = await registry.run('image', { prompt: photoPrompt({ input, subject: String(subject).slice(0, 400), palette: String(palette || '').slice(0, 200) }), size: '1024x1024' });
      return { image: dataUrl(out.image), provider: out.provider };
    },
    /** Three symbol ideas from the brief and the chosen concept. */
    async symbolIdeas({ input, concept }) {
      if (!input?.name) throw new InputError('Send the brief.');
      const out = await registry.run('text', { system: SYSTEM, prompt: symbolIdeasPrompt(input, concept), schema: SymbolIdeas, maxTokens: 1500, effort: 'low' });
      return { ideas: out.data.ideas.slice(0, 3).map((x) => ({ label: String(x.label).slice(0, 80), prompt: String(x.prompt).slice(0, 200) })), provider: out.provider };
    },
    /** Text for up to 12 studio templates, written for this brand. */
    async templates({ input, concept, templates }) {
      if (!input?.name || !Array.isArray(templates) || !templates.length) throw new InputError('Send the brief and the templates.');
      const list = templates.slice(0, 12).map((t) => ({ id: String(t.id).slice(0, 40), name: String(t.name || t.id).slice(0, 60), fields: (t.fields || []).filter((f) => ['kicker', 'headline', 'sub', 'cta', 'big', 'items'].includes(f)), example: t.example || {} }));
      const out = await registry.run('text', { system: SYSTEM, prompt: templateCopyPrompt(input, concept, list), schema: TemplateCopy, maxTokens: 6000, effort: 'low' });
      const copy = {};
      for (const t of list) {
        const got = out.data.items.find((x) => x.id === t.id);
        if (!got) continue;
        copy[t.id] = Object.fromEntries(t.fields.map((f) => [f, String(got[f] ?? '').slice(0, f === 'items' ? 600 : 220)]));
      }
      return { copy, provider: out.provider };
    },
    /** Photo mockup with the real logo as the reference image. */
    async mockup({ input, scene, palette, tagline, logoPng }) {
      const ref = parseDataUrl(logoPng);
      if (!input?.name || !ref) throw new InputError('Send the brief and the logo image.');
      const out = await registry.run('edit', { prompt: mockupPrompt({ input, scene, palette, tagline }), images: [ref], size: '1536x1024', format: 'jpeg' });
      return { image: dataUrl(out.image), provider: out.provider };
    },
    async edit({ image, prompt }) {
      const ref = parseDataUrl(image);
      if (!ref || !prompt) throw new InputError('Send an image and the change you want.');
      const out = await registry.run('edit', { prompt: prompt.slice(0, 1000), images: [ref] });
      return { image: dataUrl(out.image), provider: out.provider };
    },
    async vectorize({ image, threshold }) {
      const ref = parseDataUrl(image);
      if (!ref) throw new InputError('Send a PNG or JPG as a data URL.');
      const out = await registry.run('vector', { ...ref, threshold }, { cacheable: true });
      return { svg: out.svg, d: out.d, viewBox: out.viewBox, provider: out.provider };
    },
    async fonts({ category, script } = {}) {
      const out = await registry.run('fonts', { category, script }, { cacheable: true });
      return { fonts: out.fonts, source: out.model };
    },
  };
}

/** Job types that run in the background (long AI calls). */
export const JOB_TYPES = ['brand', 'directions', 'refine', 'symbol', 'mockup', 'edit', 'templates', 'symbolIdeas', 'photo'];

/** A message that is safe to show users; provider details stay in the logs. */
export function publicError(e) {
  // When every provider failed for a reason the owner can act on, say so instead of a generic message.
  const all = [e.message, ...(e.details || [])].join(' | ');
  if (/daily free allocation|exceeded your current quota|resource_exhausted|quota used up/i.test(all)) return "Today's free image quota is used up. It resets tomorrow; meanwhile you can upload your own photo.";
  if (/credit balance|no credit or invalid key/i.test(all)) return 'The AI account has no credit left or its key is not valid. Check the keys in your hosting settings.';
  if (e.status === 400 || e.status === 401 || e.status === 503) return e.message;
  if (e.status === 422) return 'This request could not be processed. Change the wording and try again.';
  return 'The AI providers could not complete this request. Try again.';
}
