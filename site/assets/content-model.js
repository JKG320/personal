export const MAX_PROJECTS = 30;
export const MEDIA_PATH = /^assets\/[a-f0-9-]{36}\.(?:jpe?g|png|webp|avif|gif|mp4|webm)$/;
export const BLOCK_TYPES = ['text', 'heading', 'image', 'pair', 'gallery', 'split', 'quote', 'video', 'link', 'spacer'];
export const TEMPLATES = {
  editorial: {name: 'Editorial', description: 'A story told through text and generous images.'},
  gallery: {name: 'Gallery', description: 'Big pictures, paired details, quiet captions.'},
  'case-study': {name: 'Case study', description: 'Context, process, and the finished project.'},
};
const titles = ['A little out of the ordinary.', 'Somewhere between worlds.', 'A softer kind of signal.', 'Room for possibility.', 'Ideas in full bloom.', 'A frequency of its own.'];
const disciplines = ['EXPERIMENTAL DESIGN','DIGITAL EXPERIENCE','VISUAL IDENTITY','SPATIAL EXPLORATION','CREATIVE CODING','INTERACTION DESIGN'];
const descriptions = [
  'An exploration of familiar things, seen a little differently. A space for unexpected interactions, playful details, and ideas that don’t quite fit in a folder.',
  'A study in space, rhythm, and the feeling of discovering something new. Bringing a small imaginary world to life, one considered interaction at a time.',
  'Finding a visual language in the overlap between nature and technology. An evolving system of shapes, textures, and moments of quiet clarity.',
  'An open-ended experiment in the way objects occupy space. Building a sense of place through simple forms and the relationships between them.',
  'A collection of small generative experiments. Rules become patterns, patterns become surprises, and a few lines of code become something worth keeping.',
  'Turning an invisible rhythm into something tangible. An investigation of feedback, movement, and the small moments that make an interface feel alive.',
];
export function createProject(slot) {
  return {title: titles[slot % 6], description: descriptions[slot % 6], discipline: disciplines[slot % 6], year: slot<15?['2026','2026','2025','2025','2025','2024'][slot%6]:String(new Date().getFullYear()), template: 'editorial', blocks: []};
}
export function createBlock(type = 'text') {
  return {id: crypto.randomUUID(), type, text: '', heading: '', caption: '', url: '', images: [], align: 'left', spacing: 'medium'};
}
export function starterBlocks(template) {
  const types = template === 'gallery' ? ['image','pair','gallery','text'] : template === 'case-study' ? ['text','image','heading','split','gallery','quote'] : ['text','image','split','pair'];
  return types.map(type => ({...createBlock(type), ...(type === 'heading' ? {text:'The process'} : {})}));
}
const text = (value, max) => {if (typeof value !== 'string' || value.length > max) throw new Error('Some content is too long or has an invalid format.'); return value.trim();};
export function safeLink(value, video = false) {
  if (!value) return '';
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error('Links must start with https://.');
  if (video && !['youtube.com','www.youtube.com','youtu.be','vimeo.com','www.vimeo.com'].includes(url.hostname)) throw new Error('Use a YouTube or Vimeo video link.');
  return url.href;
}
export function validateProject(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.blocks) || input.blocks.length > 80) throw new Error('A project can contain up to 80 sections.');
  const project = {
    title: text(input.title, 160), description: text(input.description, 800),
    discipline: text(input.discipline, 100), year: text(input.year, 20),
    template: Object.hasOwn(TEMPLATES, input.template) ? input.template : 'editorial', blocks: [],
  };
  if (!project.title) throw new Error('Give your project a title.');
  const ids = new Set();
  project.blocks = input.blocks.map(block => {
    if (!block || !BLOCK_TYPES.includes(block.type) || typeof block.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(block.id) || ids.has(block.id)) throw new Error('Invalid or duplicate section.');
    ids.add(block.id);
    const images = block.images ?? [];
    if (!Array.isArray(images) || images.length > 12 || (block.type === 'image' && images.length > 1) || (block.type === 'split' && images.length > 1) || (block.type === 'pair' && images.length > 2)) throw new Error('Too many images in a section.');
    return {id:block.id, type:block.type, text:text(block.text ?? '', 20000), heading:text(block.heading ?? '', 200), caption:text(block.caption ?? '', 600),
      url: safeLink(text(block.url ?? '', 2000), block.type === 'video'), align: block.align === 'right' ? 'right' : 'left', spacing: ['small','medium','large'].includes(block.spacing) ? block.spacing : 'medium',
      images: images.map(image => {
        if (!image || typeof image.path!=='string' || !MEDIA_PATH.test(image.path)) throw new Error('An image references an invalid upload.');
        const dimension=value=>Number.isInteger(value)&&value>0&&value<=20000?value:0;
        return {path:image.path, alt:text(image.alt ?? '', 500), caption:text(image.caption ?? '', 600), fit: image.fit === 'contain' ? 'contain' : 'cover',width:dimension(image.width),height:dimension(image.height)};
      })};
  });
  return project;
}
export const assetPaths = project => (project?.blocks ?? []).flatMap(block => block.images.map(image => image.path));
