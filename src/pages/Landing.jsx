import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, ChevronDown, Plus, FileText, Wand2 } from 'lucide-react';
import Button from '../components/ui/Button';
import Logo from '../components/brand/Logo';
import PaletteStrip from '../components/brand/PaletteStrip';
import ScaledFrame from '../components/social/ScaledFrame';
import { Template, TEMPLATES } from '../components/templates/Templates';
import { templateDefaults } from '../lib/templateCopy';
import { packIds } from '../lib/templatePacks';
import { SHOWCASE_PHOTOS } from '../data/showcasePhotos';
import { BoxMockup, CardFront } from '../components/mockups/Mockups';
import { Background, COVERS, CoverDesign } from '../components/brand/BrandKit';
import { BG_STYLES } from '../lib/backgrounds';
import Footer from '../components/layout/Footer';
import { useI18n } from '../i18n/I18nContext';
import { buildSampleProjects } from '../data/sampleProjects';
import { findCategory, findPersonality } from '../data/options';
import { paletteMap } from '../lib/brand';

function LiveStudio({ samples }) {
  const { t, pick } = useI18n();
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setI((n) => (n + 1) % samples.length), 4200);
    return () => clearInterval(id);
  }, [samples.length, reduce]);
  const p = samples[i];
  const c = p.concepts[p.selected];
  const P = paletteMap(c);

  return (
    <div className="panel relative overflow-hidden p-3 shadow-[0_40px_120px_-40px_rgba(110,63,240,.55)] sm:p-4">
      <div className="flex items-center justify-between px-2 pb-3 pt-1 text-xs text-mute">
        <span className="flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-success" />{t('landing.studioLabel')}</span>
        <span>{t('landing.generating')} {p.selected + 1} {t('landing.of')} 3</span>
      </div>
      {/* The brief */}
      <AnimatePresence mode="wait">
        <motion.div key={`brief-${p.id}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap gap-1.5 px-2 pb-3">
          {[p.input.name, pick(findCategory(p.input.category)), pick(findPersonality(p.input.personality))].map((x, k) => (
            <motion.span key={x} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: k * 0.12 }}
              className="rounded-lg border border-line bg-ink-2 px-2.5 py-1 text-xs text-soft">{x}</motion.span>
          ))}
        </motion.div>
      </AnimatePresence>
      {/* The output */}
      <div className="relative overflow-hidden rounded-[14px]" style={{ background: P.light }}>
        <AnimatePresence mode="wait">
          <motion.div key={p.id} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.01 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
            <div className="flex h-44 items-center justify-center px-8 sm:h-52">
              <Logo name={p.input.name} concept={c} className="h-20 w-full max-w-[300px] sm:h-24" />
            </div>
            <div className="grid grid-cols-5">
              {c.palette.map((s, k) => (
                <motion.div key={s.role} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.25 + k * 0.07, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  style={{ background: s.hex, transformOrigin: 'bottom' }} className="flex h-20 items-end p-2">
                  <span dir="ltr" className="font-mono text-[10px] opacity-80" style={{ color: k > 2 ? (k === 3 ? '#fff' : '#111') : P.light }}>{s.hex}</span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={`meta-${p.id}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.5 }}
          className="grid grid-cols-2 gap-3 px-2 pb-1 pt-4 text-sm">
          <div>
            <div className="text-xs text-mute">{c.title}</div>
            <div className="mt-1 truncate text-paper" dir={p.input.language === 'ar' ? 'rtl' : 'ltr'}>{c.tagline}</div>
          </div>
          <div className="text-end">
            <div className="text-xs text-mute">Aa</div>
            <div className="mt-1 truncate text-paper">{p.input.language === 'ar' ? c.fonts.headingAr : c.fonts.heading}</div>
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="mt-3 flex gap-1.5 px-2 pb-1">
        {samples.map((s, k) => (
          <button key={s.id} onClick={() => setI(k)} aria-label={s.input.name}
            className={`h-1 flex-1 rounded-full transition-colors ${k === i ? 'bg-lilac' : 'bg-line-2 hover:bg-mute'}`} />
        ))}
      </div>
    </div>
  );
}

// A template from the sample brand's own pack, with its starter text and (when we have one) a real photo.
function SampleTemplate({ id, project, w, h, className = '' }) {
  const concept = project.concepts[project.selected];
  const text = { ...templateDefaults(id, project.input.language, project.input.category), photo: SHOWCASE_PHOTOS[project.input.category] };
  return <ScaledFrame width={w} height={h} className={`rounded-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,.6)] ${className}`}><Template id={id} project={project} concept={concept} text={text} bg="aurora" /></ScaledFrame>;
}

/** Pick a business type and see the designs its pack gets. */
function ForYourBusiness({ samples }) {
  const { t, pick } = useI18n();
  const [i, setI] = useState(0);
  const s = samples[i];
  const c = s.concepts[s.selected];
  const ids = packIds(s.input.category);
  const post = ids.find((x) => x !== 'photopost' && !/story$/.test(x)) || 'event';
  const story = [...ids].reverse().find((x) => /story$/.test(x) && x !== 'photostory') || 'qstory';
  return (
    <div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist">
        {samples.map((x, k) => (
          <button key={x.id} role="tab" aria-selected={k === i} onClick={() => setI(k)}
            className={`shrink-0 rounded-full border px-4 py-2 text-sm transition-colors duration-200 ${k === i ? 'border-lilac/70 bg-white/[.07] text-paper' : 'border-line text-mute hover:text-soft'}`}>
            {pick(findCategory(x.input.category))}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }}
          className="mt-6 grid items-start gap-4 lg:grid-cols-[1fr_1fr_0.62fr]">
          <div className="space-y-4">
            <div className="panel overflow-hidden">
              <div className="flex h-44 items-center justify-center px-8" style={{ background: paletteMap(c).light }}><Logo name={s.input.name} concept={c} className="h-20 w-full max-w-[280px]" /></div>
              <PaletteStrip palette={c.palette} className="h-2" rounded="" />
              <div className="flex items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0"><div className="truncate font-medium">{s.input.name}</div><div className="text-sm text-mute">{c.title}</div></div>
                <Link to={`/project/${s.id}?tab=templates`} className="inline-flex shrink-0 items-center gap-1 text-sm text-lilac hover:underline">{t('landing.openStudio')}<ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></Link>
              </div>
            </div>
            <SampleTemplate id={post} project={s} w={540} h={540} />
          </div>
          <div className="space-y-4">
            <SampleTemplate id="photopost" project={s} w={540} h={540} />
            <div className="panel p-5">
              <div className="text-sm font-medium">{t('landing.packTitle')} <span className="text-mute">({ids.length})</span></div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ids.map((id) => { const tpl = TEMPLATES.find((x) => x.id === id); return tpl ? <span key={id} className="rounded-full border border-line px-2.5 py-1 text-xs text-soft">{pick(tpl)}</span> : null; })}
              </div>
            </div>
          </div>
          <SampleTemplate id={story} project={s} w={270} h={480} className="mx-auto w-full max-w-[300px]" />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function Section({ id, title, sub, children, className = '' }) {
  return (
    <section id={id} className={`mx-auto max-w-7xl scroll-mt-20 px-4 py-20 sm:px-6 sm:py-28 ${className}`}>
      <div className="mb-12 max-w-2xl">
        <h2 className="font-display text-3xl font-semibold leading-[1.1] tracking-[-0.02em] text-balance sm:text-[44px]">{title}</h2>
        {sub && <p className="mt-4 text-lg leading-relaxed text-mute">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

function Deliverable({ title, sub, children, className = '' }) {
  return (
    <div className={`panel flex flex-col overflow-hidden ${className}`}>
      <div className="flex-1 p-4">{children}</div>
      <div className="border-t border-line px-5 py-4">
        <h3 className="font-display text-[17px] font-semibold">{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-mute">{sub}</p>
      </div>
    </div>
  );
}

export default function Landing() {
  const { t, pick } = useI18n();
  const samples = useMemo(() => buildSampleProjects(), []);
  const hero = samples[0];
  const hc = hero.concepts[hero.selected];
  const HP = paletteMap(hc);

  return (
    <>
      {/* Hero */}
      <section className="grain relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -top-40 start-1/2 h-[620px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(155,107,255,.28),transparent)] rtl:translate-x-1/2" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 pb-20 pt-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-20">
          <div>
            <h1 className="font-display text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] text-balance sm:text-6xl lg:text-[76px]">
              {t('landing.heroTitle')}
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-soft/90">{t('landing.heroSub')}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button size="lg" to="/create"><Wand2 className="h-5 w-5" />{t('landing.ctaPrimary')}</Button>
              <Button size="lg" variant="outline" href="#showcase">{t('landing.ctaSecondary')}</Button>
            </div>
            <p className="mt-5 text-sm text-mute">{t('landing.heroNote')}</p>
          </div>
          <LiveStudio samples={samples} />
        </div>
      </section>

      <div className="border-y border-line bg-ink-2/60">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-px px-4 sm:px-6 lg:grid-cols-4">
          {t('landing.facts').map((f) => (
            <div key={f.label} className="flex items-baseline gap-3 px-2 py-6 sm:px-4">
              <dt className="font-display text-3xl font-semibold tracking-tight text-paper">{f.big}</dt>
              <dd className="text-sm leading-snug text-mute">{f.label}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Deliverables */}
      <Section id="features" title={t('landing.deliverTitle')} sub={t('landing.deliverSub')}>
        <div className="grid gap-4 md:grid-cols-6">
          <Deliverable className="md:col-span-3" title={t('landing.d1')} sub={t('landing.d1s')}>
            <div className="grid h-full grid-cols-2 gap-2">
              <div className="col-span-2 flex h-36 items-center justify-center rounded-xl px-6" style={{ background: HP.light }}><Logo name={hero.input.name} concept={hc} className="h-16 w-full max-w-[260px]" /></div>
              <div className="flex h-28 items-center justify-center rounded-xl" style={{ background: HP.dark }}><Logo name={hero.input.name} concept={hc} variant="inverse" layout="stacked" className="h-20 w-28" /></div>
              <div className="flex h-28 items-center justify-center rounded-xl" style={{ background: HP.primary }}><Logo name={hero.input.name} concept={hc} variant="onPrimary" layout="icon" className="h-16 w-16" /></div>
            </div>
          </Deliverable>
          <Deliverable className="md:col-span-3" title={t('landing.d2')} sub={t('landing.d2s')}>
            <div className="flex h-full flex-col gap-3">
              <div className="grid flex-1 grid-cols-5 overflow-hidden rounded-xl">
                {hc.palette.map((s) => <div key={s.role} className="min-h-28" style={{ background: s.hex }} />)}
              </div>
              <div className="flex items-end justify-between gap-4 rounded-xl px-5 py-4" style={{ background: HP.light, color: HP.dark }}>
                <span style={{ fontFamily: hc.fonts.heading }} className="text-5xl font-bold leading-none">Aa</span>
                <span className="text-end text-xs leading-relaxed" style={{ fontFamily: hc.fonts.body }}>{hc.fonts.heading}<br />{hc.fonts.body}</span>
              </div>
            </div>
          </Deliverable>
          <Deliverable className="md:col-span-2" title={t('landing.d3')} sub={t('landing.d3s')}>
            <div className="grid grid-cols-[1.6fr_1fr] gap-2">
              <SampleTemplate id="dish" project={hero} w={540} h={540} className="!rounded-lg !shadow-none" />
              <SampleTemplate id="hoursstory" project={hero} w={270} h={480} className="!rounded-lg !shadow-none" />
            </div>
          </Deliverable>
          <Deliverable className="md:col-span-2" title={t('landing.d4')} sub={t('landing.d4s')}>
            <div className="relative flex h-full min-h-48 items-center justify-center rounded-xl" style={{ background: `linear-gradient(160deg, ${HP.secondary}, ${HP.light})` }}>
              <div className="w-1/2"><BoxMockup project={hero} concept={hc} /></div>
              <div className="absolute bottom-4 end-4 w-[46%] rotate-[-6deg] overflow-hidden rounded-md shadow-xl"><ScaledFrame width={350} height={200}><CardFront project={hero} concept={hc} /></ScaledFrame></div>
            </div>
          </Deliverable>
          <Deliverable className="md:col-span-2" title={t('landing.d5')} sub={t('landing.d5s')}>
            <div className="relative flex h-full min-h-48 items-center justify-center">
              {[2, 1, 0].map((k) => (
                <div key={k} className="absolute aspect-[297/210] w-[70%] rounded-md border border-black/5 p-3 shadow-2xl"
                  style={{ background: k === 0 ? HP.dark : HP.light, transform: `translate(${k * 14}px, ${k * -12}px) rotate(${k * 3}deg)` }}>
                  {k === 0 && <div className="flex h-full flex-col justify-between"><Logo name={hero.input.name} concept={hc} variant="inverse" className="h-7 w-28" /><div><FileText className="h-4 w-4 text-white/40" /><div className="mt-1 h-1.5 w-1/2 rounded-full" style={{ background: HP.accent }} /></div></div>}
                </div>
              ))}
            </div>
          </Deliverable>
          <Deliverable className="md:col-span-6" title={t('landing.d6')} sub={t('landing.d6s')}>
            <div className="grid gap-2 lg:grid-cols-[1.4fr_1fr]">
              <div className="overflow-hidden rounded-lg"><ScaledFrame width={750} height={250}><CoverDesign cover={COVERS[0]} styleId="girih" project={hero} concept={hc} /></ScaledFrame></div>
              <div className="grid grid-cols-3 gap-2">
                {BG_STYLES.filter((b) => b.id !== 'girih').slice(0, 6).map((b) => (
                  <Background key={b.id} styleId={b.id} concept={hc} name={hero.input.name} w={320} h={200} className="aspect-[16/10] overflow-hidden rounded-lg" />
                ))}
              </div>
            </div>
          </Deliverable>
        </div>
      </Section>

      {/* How it works */}
      <Section id="how" title={t('landing.howTitle')} className="border-t border-line">
        <ol className="grid gap-px overflow-hidden rounded-[20px] border border-line bg-line md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <li key={n} className="bg-ink p-7 sm:p-9">
              <span className="font-display text-5xl font-semibold text-amethyst/80">{n}</span>
              <h3 className="mt-6 font-display text-xl font-semibold">{t(`landing.s${n}`)}</h3>
              <p className="mt-2 leading-relaxed text-mute">{t(`landing.s${n}s`)}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Showcase */}
      <Section id="showcase" title={t('landing.showcaseTitle')} sub={t('landing.showcaseSub')} className="border-t border-line">
        <ForYourBusiness samples={samples} />
      </Section>

      {/* FAQ */}
      <Section title={t('landing.faqTitle')} className="border-t border-line">
        <div className="max-w-3xl divide-y divide-line border-y border-line">
          {t('landing.faq').map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {f.q}<ChevronDown className="h-5 w-5 shrink-0 text-mute transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 max-w-2xl leading-relaxed text-mute">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <div className="grain relative overflow-hidden rounded-[28px] border border-line-2 bg-[radial-gradient(120%_140%_at_100%_0%,#3B2380_0%,#1B1630_45%,#100D1A_100%)] px-6 py-16 text-center sm:px-16">
          <h2 className="font-display text-4xl font-semibold tracking-[-0.02em] sm:text-5xl">{t('landing.finalTitle')}</h2>
          <p className="mx-auto mt-4 max-w-md text-lg text-soft/80">{t('landing.finalSub')}</p>
          <Button size="lg" className="mt-8" to="/create"><Plus className="h-5 w-5" />{t('landing.ctaPrimary')}</Button>
        </div>
      </section>
      <Footer />
    </>
  );
}
