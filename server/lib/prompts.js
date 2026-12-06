import { CATEGORIES, PERSONALITIES } from '../../src/data/options.js';
import { DIRECTIONS, MARKS, LAYOUTS, LATIN, ARABIC } from './schemas.js';

export const SYSTEM = `You are the creative director of BRANDORA, a brand identity studio for founders in the Gulf and worldwide. You work like a senior agency team: strategist, identity designer and copywriter.

Principles:
- A logo is an identifier, not an explanation. Prefer one clear idea built with craft over literal illustration.
- Every concept must work at 16px, in one colour, reversed, on packaging, apparel and signage.
- Directions must differ in construction (symbol type, typeface family, case, spacing, lockup), not just colour.
- Avoid clichés: no swooshes for speed, no lightbulbs for ideas, no globes for "international", no stock gradients.
- Palettes: the primary reaches at least 4.5:1 contrast on the light colour; dark is near-black; light is a near-white tint.
- Write all copy in the brief's brand language. Arabic must read as native Modern Standard Arabic for marketing, not translation. Keep the brand name exactly as given.
- Avoid filler words such as "elevate", "unleash", "journey" and "seamless".

Logo directions you can use (style ids): ${DIRECTIONS.join(', ')}.
Lockups (layout ids): ${LAYOUTS.join(', ')}. crest suits luxury, badge vintage, emblem is circular, box streetwear, corporate adds a descriptor.
Symbol ids (mark): ${MARKS.join(', ')}.
Use these exact ids and font family names; anything else is replaced.
Latin font families: ${LATIN.join(', ')}.
Arabic font families: ${ARABIC.join(', ')}.`;

export function briefText(input) {
  const cat = CATEGORIES.find((c) => c.id === input.category);
  const per = PERSONALITIES.find((p) => p.id === input.personality);
  return [
    `Brand name: ${input.name}`,
    `Category: ${cat?.en ?? input.category}`,
    `Target audience: ${input.audience || 'not specified'}`,
    `Personality: ${per?.en ?? input.personality} (${per?.desc.en ?? ''})`,
    `Preferred colours: ${[...(input.colors || []), input.customColor].filter(Boolean).join(', ') || 'none; choose for the category and audience'}`,
    `Brand language: ${input.language === 'ar' ? 'Arabic' : 'English'}`,
    input.description ? `Founder's notes: ${input.description}` : '',
  ].filter(Boolean).join('\n');
}

export const brandPrompt = (input) => `${briefText(input)}

Step 1: write the creative brief.
Step 2: create three brand concepts: "signature" (faithful to the brief), "contrast" (high contrast, complementary palette) and "expressive" (the unexpected route). Give each a logo using a different direction.`;

export const directionsPrompt = (input, direction, count) => `${briefText(input)}

Propose ${count} logo options inside the "${direction}" direction. Each must use a different symbol or typeface and be clearly distinct from the others.`;

export const refinePrompt = (input, logo, request, history = []) => `${briefText(input)}

Current logo configuration:
${JSON.stringify(logo)}
${history.length ? `
Earlier edits in this session, oldest first. Use them to understand requests such as "undo", "go back", "like before" or "more of that":
${history.map((h, i) => `${i + 1}. Request: "${h.request}". Changes: ${(h.applied || []).join('; ') || 'none'}. Logo before this edit: ${JSON.stringify(h.before)}`).join('\n')}
` : ''}
The client asks: "${request}"

Return the complete logo configuration after the change. Change every field the request needs (for example "uppercase" means case "upper", "gold" or "accent colour" means colorway "accent", "wider spacing" means a larger tracking), and copy all other fields unchanged. To undo, return the "before" configuration of the edit being undone. List each change in "applied". If the request cannot be done with these controls, return the logo unchanged and explain in the note.`;

const SCENES = {
  storefront: 'the shopfront of a boutique on a sunny street in Dubai, the logo on the fascia sign and the glass door',
  packaging: 'premium product packaging on a stone surface: a box, a bag and a label, the logo printed on each',
  apparel: 'a folded heavyweight t-shirt and a cap on a clean surface, the logo printed on the chest and embroidered on the cap',
  'coffee-cup': 'a takeaway cup with a sleeve held in a hand, the logo printed on the cup',
  office: 'a reception wall in a modern office, the logo as dimensional letters on the wall',
  billboard: 'a large billboard at dusk on a city road, showing the logo and the tagline',
};
export const mockupPrompt = ({ input, scene, palette, tagline }) =>
  `Create a photorealistic brand mockup: ${SCENES[scene] || SCENES.storefront}. Use the attached logo exactly as provided: do not redraw, restyle or misspell it, and keep its proportions. Brand: ${input.name}. Colour palette: ${palette}. ${tagline ? `Tagline: "${tagline}".` : ''} Natural light, realistic materials and shadows, professional product photography, no extra text.`;

// The brand name is left out on purpose: image models (FLUX in particular) tend to write any name they are given
// into the picture, even when told not to. The app sets the name next to the symbol itself.
export const symbolPrompt = ({ input, idea, direction }) => {
  const cat = CATEGORIES.find((c) => c.id === input.category)?.en?.toLowerCase() || 'modern';
  return `A minimal flat pictogram icon of ${idea}, ${direction || 'minimal geometric'} style, for a ${cat} brand. `
    + 'One solid black silhouette centred on a pure white background, like an app icon glyph or a signage pictogram. '
    + 'Wordless image: only the shape, with no letters, words, numbers, captions, labels, logotype or signature anywhere. '
    + 'Bold simple geometry that reads at 16 pixels, even line weight, no gradients, no shadows, no border or frame.';
};

function conceptText(concept = {}) {
  return [
    concept.title && `Chosen concept: ${concept.title}`, concept.tagline && `Tagline: ${concept.tagline}`,
    concept.summary && `Idea: ${concept.summary}`, concept.voice?.traits?.length && `Voice: ${concept.voice.traits.join(', ')}`,
    concept.values?.length && `Values: ${concept.values.join(', ')}`,
  ].filter(Boolean).join('\n');
}

export const templateCopyPrompt = (input, concept, templates) => `${briefText(input)}
${conceptText(concept)}

Write the text for these ready-made design templates for this brand. Each template lists the fields it shows and an example of the kind of text it expects; replace the example with text written for this brand, in the brand language, in its voice. Keep every field about as short as the example (the text is printed on a small image). Leave a field empty only when the example is empty.
Do not invent facts that would mislead customers: prices, dates, addresses, phone numbers, statistics and discounts must stay as obvious placeholders in the same style as the example (keep the example's numbers if unsure). Never copy the example text word for word.

${templates.map((t) => `- id "${t.id}" (${t.name}): ${JSON.stringify(t.example)}`).join('\n')}

Return one item per template, using the same ids.`;

export const symbolIdeasPrompt = (input, concept) => `${briefText(input)}
${conceptText(concept)}

Suggest exactly 3 different ideas for a simple logo symbol for this brand. Each must be drawable as one flat black pictogram (an object, a shape or a combination of two simple things), meaningful for the brand, not a cliché, and clearly different from the other two. Give a short label in the brand language and an English prompt for the image model. In the English prompt, name plain objects and geometric shapes (arch, cup, star, circle, leaf…); avoid words about bodies, curves touching, slits, gaps or openings between rounded forms, because image safety filters misread them and refuse the drawing.`;

// A photograph for a template. The brand name is left out so the model does not print text into the picture.
export const photoPrompt = ({ input, subject, palette }) => {
  const cat = CATEGORIES.find((c) => c.id === input.category)?.en?.toLowerCase() || 'premium';
  return `Professional commercial photograph for a ${cat} brand campaign: ${subject}. `
    + 'Premium editorial style, natural soft light, shallow depth of field, clean composition with calm empty space for a headline. '
    + `${palette ? `Colour mood that suits this palette: ${palette}. ` : ''}`
    + 'Photorealistic, sharp, high detail. No text, no letters, no logos, no labels, no watermark.';
};
