// What to photograph for each business, written for an image model (English). Used to pre-fill the photo request
// in the template editor; the owner can change it before generating.
const SCENES = {
  coffee: 'a freshly poured latte with latte art on a warm wooden café counter, coffee beans and soft morning light',
  restaurant: 'a beautifully plated signature dish on a dark stone table in a warm, elegant restaurant',
  fashion: 'a tailored wool coat on a wooden hanger against a minimal plaster wall, soft daylight',
  beauty: 'a glass skincare serum bottle on a stone pedestal with soft shadows and water droplets',
  perfume: 'an elegant glass perfume bottle on dark marble with warm rim light and a sprig of oud wood',
  jewelry: 'a gold ring with a brilliant diamond on a velvet stand, macro photograph',
  tech: 'a slim laptop and a phone on a clean desk with soft blue ambient light',
  wellness: 'a calm wellness studio with plants, a rolled yoga mat and morning light',
  fitness: 'dumbbells and a towel on the floor of a modern gym with dramatic side light',
  realestate: 'a bright modern apartment living room with floor-to-ceiling windows at golden hour',
  finance: 'a tidy modern office desk with a tablet showing simple charts, soft daylight',
  education: 'an open notebook, books and a pen on a bright study desk near a window',
  travel: 'a desert resort pool at sunset with palm trees and warm light',
  agency: 'a creative studio desk with sketches, colour swatches and a laptop',
  ecommerce: 'a neat flat lay of a product with its box on a clean pastel background',
};
// Some designs need a scene of their own, whatever the business: a venue for an event, a team for a job post…
const SCENE_BY_TEMPLATE = {
  event: 'an inviting venue set up for an evening event, warm lights and empty chairs', hiring: 'a bright, friendly workplace with a small team working together, natural light',
  course: 'a bright classroom with a teacher at a whiteboard and students taking notes', coursestory: 'a bright classroom with a teacher at a whiteboard and students taking notes',
  workout: 'an energetic group fitness class in a modern studio, motion and dramatic light', schedulestory: 'an energetic group fitness class in a modern studio, motion and dramatic light',
  itinerary: 'a breathtaking travel landscape of mountains meeting the sea at golden hour', itinerarystory: 'a breathtaking travel landscape of mountains meeting the sea at golden hour',
  portfolio: 'a designer arranging printed brand materials and packaging on a large studio table', casestory: 'a designer arranging printed brand materials and packaging on a large studio table',
  appui: 'a hand holding a modern smartphone over a clean desk, soft blue light, screen facing away', appstory: 'a hand holding a modern smartphone over a clean desk, soft blue light, screen facing away',
};
const KIND = { dish: 'food', dishstory: 'food', showcase: 'product', productstory: 'product', lookbook: 'editorial', lookstory: 'editorial', listing: 'property', listingstory: 'property' };
const STYLE = { food: 'professional food photography, plated, overhead three-quarter angle', product: 'studio product photography on a simple pedestal', editorial: 'editorial fashion still life', property: 'architectural interior photography' };

/** An English description of the photo for this template, using the headline when it is in a Latin script. */
export function photoSubject(category, id, text = {}) {
  const base = SCENES[category] || 'a calm, premium lifestyle scene that suits a modern brand';
  const latin = text.headline && !/[؀-ۿ]/.test(text.headline) ? text.headline : '';
  const kind = KIND[id];
  if (latin && kind) return `${latin}, ${STYLE[kind]}`;
  return SCENE_BY_TEMPLATE[id] || base;
}
