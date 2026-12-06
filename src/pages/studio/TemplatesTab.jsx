import { useMemo, useRef, useState } from 'react';
import { Download, ImagePlus, Images, Loader2, PackageOpen, Pencil, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import ScaledFrame from '../../components/social/ScaledFrame';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Segmented from '../../components/ui/Segmented';
import { Background } from '../../components/brand/BrandKit';
import { Template, TEMPLATES, TEMPLATE_GROUPS, FIELD_LABELS } from '../../components/templates/Templates';
import { useI18n } from '../../i18n/I18nContext';
import { downloadNode, downloadBlob, nodeToPng } from '../../lib/download';
import { slugify } from '../../lib/generator';
import { templateDefaults } from '../../lib/templateCopy';
import { packIds, packCopy } from '../../lib/templatePacks';
import { photoSubject } from '../../lib/photoSubjects';
import { CATEGORIES } from '../../data/options';
import { writeTemplateCopy, generatePhoto } from '../../services/ai';
import { useBackend } from '../../services/useBackend';
import { useToast } from '../../components/ui/Toast';
import { BG_STYLES, defaultBg } from '../../lib/backgrounds';
import { Heading, DownloadButtons, CopyButton, useAsyncAction } from './shared';

const field = 'w-full rounded-lg border border-line bg-ink-2 px-3 py-2 text-sm text-paper outline-none transition-colors focus:border-lilac/60';

// Owner photos are scaled down to 1600 px JPEG, which keeps exports sharp and the page light.
function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This file is not an image.')); };
    img.src = url;
  });
}

const view = (state) => ({ ...state.text, photo: state.photo });

function TemplateCard({ tpl, project, concept, state, nodes, busy, run, onEdit, ui }) {
  const { pick } = useI18n();
  const ref = useRef(null);
  const slug = slugify(project.input.name);
  return (
    <div className="panel group overflow-hidden transition-[transform,border-color] duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:border-line-2">
      <div className="relative">
        <button onClick={onEdit} className="block w-full text-start" aria-label={`${ui('Edit', 'تعديل')} ${tpl.en}`}>
          <ScaledFrame ref={(el) => { ref.current = el; if (el) nodes.current.set(tpl.id, { el, tpl }); }} width={tpl.w} height={tpl.h}>
            <Template id={tpl.id} project={project} concept={concept} text={view(state)} bg={state.bg} />
          </ScaledFrame>
        </button>
        <div className="absolute end-3 top-3"><DownloadButtons id={tpl.id} busy={busy} onPng={() => run(`${tpl.id}-png`, () => downloadNode(ref.current, `${slug}-${tpl.id}.png`, tpl.ratio))} /></div>
        {tpl.photo && !state.photo && <span className="pointer-events-none absolute bottom-3 start-3 inline-flex items-center gap-1 rounded-full bg-ink/75 px-2.5 py-1 text-[11px] text-soft backdrop-blur">{<ImagePlus className="h-3 w-3" />}{ui('Add a photo', 'أضف صورة')}</span>}
      </div>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0"><div className="truncate text-sm font-medium">{pick({ en: tpl.en, ar: tpl.ar })}</div><div className="text-xs text-mute" dir="ltr">{tpl.w * tpl.ratio} × {tpl.h * tpl.ratio}</div></div>
        <button onClick={onEdit} className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs text-soft transition-colors hover:border-line-2 hover:text-paper"><Pencil className="h-3.5 w-3.5" />{ui('Edit', 'تعديل')}</button>
      </div>
    </div>
  );
}

/** Large editor: preview on one side; photo, text and background on the other. */
function TemplateEditor({ tpl, project, concept, state, setState, reset, onClose, ui }) {
  const { pick } = useI18n();
  const backend = useBackend();
  const toast = useToast();
  const ref = useRef(null);
  const fileRef = useRef(null);
  const brandLang = project.input.language === 'ar' ? 'ar' : 'en';
  const [subject, setSubject] = useState(() => photoSubject(project.input.category, tpl.id, state.text));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (key, v) => setState({ ...state, text: { ...state.text, [key]: v } });
  const upload = async (file) => {
    if (!file) return;
    try { setState({ ...state, photo: await readPhoto(file) }); } catch (e) { toast(e.message, 'error'); }
  };
  const makePhoto = async () => {
    setPhotoBusy(true);
    try { setState({ ...state, photo: await generatePhoto({ project, concept, subject }) }); } catch (e) { toast(e.message, 'error'); } finally { setPhotoBusy(false); }
  };
  const download = async () => {
    setSaving(true);
    try { await downloadNode(ref.current, `${slugify(project.input.name)}-${tpl.id}.png`, tpl.ratio); } catch (e) { toast(e.message, 'error'); } finally { setSaving(false); }
  };
  const tall = tpl.h > tpl.w;
  const section = 'space-y-2.5 rounded-xl border border-line bg-ink-2/60 p-4';
  const label = 'text-xs font-medium text-soft';

  return (
    <Modal open onClose={onClose} title={pick({ en: tpl.en, ar: tpl.ar })} width="max-w-5xl">
      <div className="grid gap-6 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-center gap-3">
          <div className={`w-full overflow-hidden rounded-xl bg-ink-2 ${tall ? 'max-w-[300px]' : ''}`}>
            <ScaledFrame ref={ref} width={tpl.w} height={tpl.h}>
              <Template id={tpl.id} project={project} concept={concept} text={view(state)} bg={state.bg} />
            </ScaledFrame>
          </div>
          <Button size="sm" onClick={download} loading={saving}>{!saving && <Download className="h-4 w-4" />}{ui('Download PNG', 'تنزيل PNG')} <span dir="ltr" className="opacity-70">{tpl.w * tpl.ratio}×{tpl.h * tpl.ratio}</span></Button>
        </div>

        <div className="max-h-[68vh] space-y-4 overflow-y-auto pe-1">
          {tpl.photo && (
            <div className={section}>
              <div className={label}>{ui('Photo', 'الصورة')}</div>
              <p className="text-xs text-mute">{ui('Use a photo of your own place, dish or product for the most authentic result, or generate one.', 'استخدم صورة حقيقية لمكانك أو طبقك أو منتجك لأفضل نتيجة، أو ولّد صورة بالذكاء الاصطناعي.')}</p>
              <div className="flex flex-wrap gap-2">
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
                <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" />{ui('Upload a photo', 'ارفع صورة')}</Button>
                {state.photo && <Button size="sm" variant="ghost" onClick={() => setState({ ...state, photo: undefined })}><Trash2 className="h-4 w-4" />{ui('Remove', 'إزالة')}</Button>}
              </div>
              {backend.image && (
                <div className="space-y-2 border-t border-line pt-3">
                  <span className="block text-xs text-mute">{ui('Or describe the photo to generate (in English):', 'أو صف الصورة المطلوبة لتوليدها (بالإنجليزي):')}</span>
                  <textarea rows={2} dir="ltr" className={field} value={subject} onChange={(e) => setSubject(e.target.value)} />
                  <Button size="sm" onClick={makePhoto} loading={photoBusy} disabled={!subject.trim()}>{!photoBusy && <Sparkles className="h-4 w-4" />}{state.photo ? ui('Generate another', 'ولّد صورة أخرى') : ui('Generate a photo', 'ولّد صورة')}</Button>
                </div>
              )}
            </div>
          )}

          {tpl.fields.length > 0 && (
            <div className={section}>
              <div className="flex items-center justify-between"><span className={label}>{ui('Text', 'النص')}</span>
                <button className="inline-flex items-center gap-1 text-xs text-lilac hover:underline" onClick={() => setState({ ...state, text: reset(tpl) })}><RotateCcw className="h-3 w-3" />{ui('Reset', 'استعادة')}</button></div>
              {tpl.fields.map((k) => (
                <label key={k} className="block text-xs text-mute">{FIELD_LABELS[k][ui('en', 'ar')]}
                  {k === 'items' ? <textarea rows={4} dir="auto" className={`${field} mt-1`} value={state.text[k] || ''} onChange={(e) => set(k, e.target.value)} />
                    : <input dir="auto" className={`${field} mt-1`} value={state.text[k] || ''} onChange={(e) => set(k, e.target.value)} />}
                </label>))}
            </div>
          )}

          {tpl.bg && (
            <div className={section}>
              <span className={label}>{state.photo ? ui('Background (shown when there is no photo)', 'الخلفية (تظهر عند عدم وجود صورة)') : ui('Background', 'الخلفية')}</span>
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {BG_STYLES.map((b) => (
                  <button key={b.id} onClick={() => setState({ ...state, bg: b.id })} title={brandLang === 'ar' ? b.ar : b.en} aria-pressed={state.bg === b.id}
                    className={`overflow-hidden rounded-lg border transition-transform duration-150 active:scale-95 ${state.bg === b.id ? 'border-amethyst ring-2 ring-amethyst/40' : 'border-line hover:border-line-2'}`}>
                    <Background styleId={b.id} concept={concept} name={project.input.name} w={160} h={100} className="block aspect-[8/5] w-full" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function TemplatesTab({ project, concept }) {
  const { pick, lang: uiLang } = useI18n();
  const ui = (en, ar) => (uiLang === 'ar' ? ar : en);
  const lang = project.input.language === 'ar' ? 'ar' : 'en';
  const cat = project.input.category;
  const catInfo = CATEGORIES.find((x) => x.id === cat);
  const ids = packIds(cat);
  const [group, setGroup] = useState(ids.length ? 'pack' : 'all');
  const [busy, run] = useAsyncAction();
  const nodes = useRef(new Map());
  const backend = useBackend();
  const toast = useToast();
  const [states, setStates] = useState({});
  const [editing, setEditing] = useState(null);
  const [photoProgress, setPhotoProgress] = useState('');
  const bg0 = defaultBg(project.input.personality);
  const startText = (tpl) => ({ ...templateDefaults(tpl.id, lang, cat), ...((tpl.id === 'bgquote' || tpl.id === 'qstory') && !packCopy(cat, tpl.id, lang).headline ? { headline: concept.tagline } : {}) });
  const get = (tpl) => states[tpl.id] || { text: startText(tpl), bg: bg0 };
  const put = (id, s) => setStates((o) => ({ ...o, [id]: s }));
  const list = useMemo(() => (group === 'pack' ? ids.map((id) => TEMPLATES.find((t) => t.id === id)).filter(Boolean) : TEMPLATES.filter((t) => group === 'all' || t.group === group)), [group, cat]); // eslint-disable-line react-hooks/exhaustive-deps
  const slug = slugify(project.input.name);

  // The language model rewrites the starter text of the visible templates (up to 12) for this brand, in its voice.
  const writeForBrand = () => run('write', async () => {
    const targets = list.filter((tpl) => tpl.fields.length).slice(0, 12);
    const copy = await writeTemplateCopy({ project, concept, templates: targets.map((tpl) => ({ id: tpl.id, name: tpl.en, fields: tpl.fields, example: Object.fromEntries(tpl.fields.map((f) => [f, get(tpl).text[f] || ''])) })) });
    setStates((o) => {
      const next = { ...o };
      for (const tpl of targets) if (copy[tpl.id]) { const cur = o[tpl.id] || get(tpl); next[tpl.id] = { ...cur, text: { ...cur.text, ...copy[tpl.id] } }; }
      return next;
    });
    toast(ui(`Wrote the text for ${Object.keys(copy).length} templates`, `كُتبت نصوص ${Object.keys(copy).length} قوالب لعلامتك`));
  });

  // Photos for the visible templates that have a photo area and none yet (6 at most, one after another).
  const addPhotos = () => run('photos', async () => {
    const targets = list.filter((tpl) => tpl.photo && !get(tpl).photo).slice(0, 6);
    let done = 0;
    for (const tpl of targets) {
      setPhotoProgress(`${done + 1}/${targets.length}`);
      try {
        const photo = await generatePhoto({ project, concept, subject: photoSubject(cat, tpl.id, get(tpl).text) });
        setStates((o) => ({ ...o, [tpl.id]: { ...(o[tpl.id] || get(tpl)), photo } }));
        done++;
      } catch (e) { toast(e.message, 'error'); break; }
    }
    setPhotoProgress('');
    if (done) toast(ui(`Added ${done} photos`, `أُضيفت ${done} صور`));
  });

  const downloadAll = () => run('all', async () => {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const tpl of list) {
      const entry = nodes.current.get(tpl.id);
      if (!entry?.el) continue;
      const data = (await nodeToPng(entry.el, tpl.ratio)).split(',')[1];
      zip.file(`${tpl.group}/${slug}-${tpl.id}.png`, data, { base64: true });
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `${slug}-templates.zip`);
  });

  const photoSlots = list.filter((tpl) => tpl.photo && !get(tpl).photo).length;
  const editTpl = editing && TEMPLATES.find((t) => t.id === editing);

  return (
    <div className="space-y-8">
      <Heading title={ui('Templates', 'القوالب')}
        sub={group === 'pack' && catInfo ? ui(`A set made for ${catInfo.en.toLowerCase()}. Add your own photos or generate them, let the AI write the text, then download.`, `مجموعة مصممة لنشاط «${catInfo.ar}». أضف صورك أو ولّدها، وخلّي الذكاء الاصطناعي يكتب النصوص، ثم نزّل.`) : ui('Ready-made designs in your colors, fonts and logo. Click a design to edit its text, photo and background.', 'قوالب جاهزة بألوان وخطوط وشعار علامتك. اضغط على أي تصميم لتعديل النص والصورة والخلفية.')}
        action={(
          <div className="flex flex-wrap gap-2">
            {backend.text && <Button size="sm" onClick={writeForBrand} loading={busy === 'write'}>{busy !== 'write' && <Sparkles className="h-4 w-4" />}{ui('Write the text for my brand', 'اكتب النصوص لعلامتي')}</Button>}
            {backend.image && photoSlots > 0 && <Button size="sm" variant="outline" onClick={addPhotos} disabled={!!busy}>{busy === 'photos' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Images className="h-4 w-4" />}{busy === 'photos' ? ui(`Generating photos ${photoProgress}`, `جارٍ توليد الصور ${photoProgress}`) : ui(`Add photos (${Math.min(6, photoSlots)})`, `أضف صورًا (${Math.min(6, photoSlots)})`)}</Button>}
            <Button size="sm" variant="outline" onClick={downloadAll} loading={busy === 'all'}><PackageOpen className="h-4 w-4" />{ui(`Download all (${list.length})`, `تنزيل الكل (${list.length})`)}</Button>
          </div>
        )} />
      <Segmented size="sm" layoutId="tpl-group" value={group} onChange={setGroup}
        options={[...(ids.length ? [{ value: 'pack', label: `★ ${catInfo ? pick(catInfo) : ''}` }] : []), { value: 'all', label: ui('All', 'الكل') }, ...TEMPLATE_GROUPS.map((g) => ({ value: g.id, label: pick(g) }))]} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((tpl) => (
          <div key={tpl.id} className={tpl.w > 450 && tpl.h < 350 ? 'sm:col-span-2 lg:col-span-1' : ''}>
            <TemplateCard tpl={tpl} project={project} concept={concept} state={get(tpl)} nodes={nodes} busy={busy} run={run} onEdit={() => setEditing(tpl.id)} ui={ui} />
          </div>))}
      </div>
      {concept.social?.posts?.length > 0 && (
        <section className="panel p-6">
          <Heading title={ui('Captions and hashtags', 'النصوص المرافقة والوسوم')} sub={ui('Ready to paste under your posts.', 'جاهزة للصق تحت منشوراتك.')} />
          <div className="grid gap-3 md:grid-cols-3">
            {concept.social.posts.map((post) => (
              <div key={post.type} className="rounded-xl border border-line bg-ink-2/60 p-4">
                <p className="text-sm leading-relaxed text-soft" dir={lang === 'ar' ? 'rtl' : 'ltr'}>{post.caption}</p>
                <div className="mt-3"><CopyButton value={`${post.caption}\n\n${(concept.social.hashtags || []).join(' ')}`} label={ui('Copy with hashtags', 'نسخ مع الوسوم')} className="text-xs text-lilac" /></div>
              </div>
            ))}
          </div>
          {concept.social.hashtags?.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
              {concept.social.hashtags.map((h) => <span key={h} className="rounded-full border border-line-2 px-3 py-1 text-sm text-lilac">{h}</span>)}
              <CopyButton value={concept.social.hashtags.join(' ')} label={ui('Copy all', 'نسخ الكل')} className="ms-auto text-xs text-soft" />
            </div>
          )}
        </section>
      )}
      {editTpl && <TemplateEditor key={editTpl.id} tpl={editTpl} project={project} concept={concept} state={get(editTpl)} setState={(s) => put(editTpl.id, s)} reset={startText} onClose={() => setEditing(null)} ui={ui} />}
    </div>
  );
}
