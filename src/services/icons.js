// Free icon library through the Iconify API (api.iconify.design): no key, HTTPS, CORS.
// Only sets that are filled (they read as solid logo symbols) and under MIT or Apache 2.0, which need no attribution.
const API = 'https://api.iconify.design';
export const ICON_SETS = {
  mdi: 'Material Design Icons · Apache 2.0', ph: 'Phosphor · MIT', ri: 'Remix Icon · Apache 2.0', bi: 'Bootstrap Icons · MIT',
  'material-symbols': 'Material Symbols · Apache 2.0', mingcute: 'MingCute · Apache 2.0', fluent: 'Fluent UI · MIT', carbon: 'Carbon · Apache 2.0', ic: 'Google Material · Apache 2.0',
};

const ALLOWED_TAGS = new Set(['g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
const ALLOWED_ATTRS = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'points', 'transform', 'fill', 'fill-rule', 'clip-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'opacity', 'fill-opacity', 'stroke-opacity']);

/** Keeps only plain shapes and drawing attributes, so the markup is safe to embed in logos and exports. */
export function sanitizeIconBody(body) {
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`, 'image/svg+xml');
  if (doc.querySelector('parsererror')) return '';
  const walk = (el) => {
    [...el.children].forEach((child) => {
      if (!ALLOWED_TAGS.has(child.localName)) { child.remove(); return; }
      [...child.attributes].forEach((a) => { if (!ALLOWED_ATTRS.has(a.name) || /url\(|javascript:/i.test(a.value)) child.removeAttribute(a.name); });
      walk(child);
    });
  };
  walk(doc.documentElement);
  return doc.documentElement.innerHTML;
}

/** Icon ids such as "mdi:coffee" for an English search term. */
export async function searchIcons(query, limit = 64) {
  const res = await fetch(`${API}/search?query=${encodeURIComponent(query)}&limit=${limit}&prefixes=${Object.keys(ICON_SETS).join(',')}`);
  if (!res.ok) throw new Error('The icon library did not answer. Try again.');
  return (await res.json()).icons || [];
}

export const iconUrl = (id) => `${API}/${id.replace(':', '/')}.svg`;

/** The icon as a custom logo symbol: { body, viewBox, source, license }. */
export async function getIconSymbol(id) {
  const [prefix, name] = id.split(':');
  if (!ICON_SETS[prefix]) throw new Error('This icon set is not available.');
  const res = await fetch(`${API}/${prefix}.json?icons=${encodeURIComponent(name)}`);
  if (!res.ok) throw new Error('The icon could not be loaded. Try again.');
  const data = await res.json();
  const icon = data.icons?.[name];
  if (!icon) throw new Error('The icon could not be loaded. Try again.');
  const body = sanitizeIconBody(icon.body);
  if (!body) throw new Error('This icon cannot be used as a symbol.');
  return { body, viewBox: `${icon.left || 0} ${icon.top || 0} ${icon.width || data.width || 24} ${icon.height || data.height || 24}`, source: id, license: ICON_SETS[prefix] };
}
