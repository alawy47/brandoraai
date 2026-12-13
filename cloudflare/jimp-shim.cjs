// Stand-in for "jimp" inside the Cloudflare Worker. Potrace only needs Jimp.read() and image.scan();
// the real jimp builds code from strings (eval), which Workers forbid. Decodes PNG and JPEG in plain JS.
// Large images are scaled down first so tracing fits the Worker's CPU budget.
const { decode: decodePng } = require('fast-png');
const jpeg = require('jpeg-js');

const MAX = Number(globalThis.process?.env?.POTRACE_MAX_SIZE) || 512;

function toRgba(png) {
  const { width, height, data, channels } = png;
  if (channels === 4 && data instanceof Uint8Array) return new Uint8Array(data);
  const out = new Uint8Array(width * height * 4);
  const scale = png.depth === 16 ? 257 : 1;
  for (let i = 0, j = 0; i < width * height; i++, j += channels) {
    const g = data[j] / scale;
    const rgb = channels >= 3 ? [g, data[j + 1] / scale, data[j + 2] / scale] : [g, g, g];
    const a = channels === 4 ? data[j + 3] / scale : channels === 2 ? data[j + 1] / scale : 255;
    out.set([rgb[0], rgb[1], rgb[2], a], i * 4);
  }
  return out;
}

function shrink({ width, height, data }) {
  const f = Math.ceil(Math.max(width, height) / MAX);
  if (f <= 1) return { width, height, data };
  const w = Math.floor(width / f), h = Math.floor(height / f), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sum = [0, 0, 0, 0];
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
      const k = ((y * f + dy) * width + (x * f + dx)) * 4;
      for (let c = 0; c < 4; c++) sum[c] += data[k + c];
    }
    for (let c = 0; c < 4; c++) out[(y * w + x) * 4 + c] = sum[c] / (f * f);
  }
  return { width: w, height: h, data: out };
}

class Jimp {
  constructor(bitmap) { this.bitmap = bitmap; }
  scan(x0, y0, w, h, fn) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) fn.call(this, x, y, (y * this.bitmap.width + x) * 4);
  }
  static read(buf, cb) {
    try {
      const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
      let img;
      if (b[0] === 0x89 && b[1] === 0x50) { const p = decodePng(b); img = { width: p.width, height: p.height, data: toRgba(p) }; }
      else if (b[0] === 0xff && b[1] === 0xd8) { const j = jpeg.decode(b, { useTArray: true, formatAsRGBA: true }); img = { width: j.width, height: j.height, data: j.data }; }
      else throw new Error('Only PNG and JPEG images can be vectorised here.');
      const out = new Jimp(shrink(img));
      queueMicrotask(() => cb(null, out));
    } catch (e) { queueMicrotask(() => cb(e)); }
  }
}
module.exports = Jimp;
