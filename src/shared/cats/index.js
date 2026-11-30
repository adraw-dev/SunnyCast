// Catálogo de gatos. Cada gato es SOLO datos: el mismo "esqueleto" vectorial
// (src/shared/engine/renderer.js) los dibuja a todos, así todos comparten estilo.
//
// Para añadir un gato nuevo copia una entrada, cambia `id` (único, en minúsculas)
// y ajusta colores, patrón, orejas, cola y rasgos. Ver docs/PERSONALIZAR.md.
//
// Campos:
//   colors.fur        color principal del pelaje (obligatorio)
//   colors.outline    contorno (por defecto: pelaje oscurecido)
//   colors.belly      panza/pecho (opcional)
//   colors.innerEar   interior de las orejas
//   colors.iris       color de ojos
//   colors.nose       nariz
//   colors.paw        patas (por defecto = pelaje)
//   colors.pawPad     almohadillas
//   colors.whisker    bigotes
//   pattern           { type: 'solid' | 'tabby' | 'tuxedo' | 'calico' | 'points' | 'patched', ... }
//                     'patched' = blanco con gorro y manto atigrados (color, stripes, accent?, haunch?)
//   ears              'pointy' | 'round' | 'folded'
//   tail              { style: 'normal' | 'fluffy' | 'short', color?, rings?, tip? }
//   traits.blinkInterval  [min, max] segundos entre parpadeos
//   traits.tailSwing      multiplicador del vaivén de la cola
//   traits.quirks         animaciones de reposo propias:
//                         'yawn' | 'earTwitch' | 'headTilt' | 'slowBlink' | 'tailFlick' | 'lookAround' | 'groom'

export const CATS = [
  {
    // Gato principal, basado en la foto real: blanco con gorro y manto atigrado gris pardo,
    // ojos verdes, nariz rosa y cola gris rayada y esponjosa.
    id: 'Sunny',
    name: 'Sunny',
    description: 'Tu gato: blanco con manchas atigradas, ojos verdes y cola rayada.',
    colors: {
      fur: '#f8f6f2', outline: '#a99f95', innerEar: '#f0b6bb', iris: '#b2cf78',
      nose: '#eba2aa', pawPad: '#eba2aa', whisker: 'rgba(120,110,100,0.55)',
    },
    pattern: { type: 'patched', color: '#8d847a', stripes: '#4f4843', accent: '#d6a77b', haunch: true },
    ears: 'pointy',
    tail: { style: 'fluffy', color: '#736b64', rings: '#433e3a', tip: '#3a3532' },
    traits: { blinkInterval: [2.5, 6], tailSwing: 1.1, quirks: ['slowBlink', 'headTilt', 'groom', 'daydream', 'tailFlick'] },
  },
  {
    id: 'noche',
    name: 'Noche',
    description: 'Gato negro curioso. Parpadea despacio cuando confía en ti.',
    colors: {
      fur: '#2a2a33', outline: '#0e0e13', innerEar: '#d9879e', iris: '#f4c84a',
      nose: '#d9879e', pawPad: '#d9879e', whisker: 'rgba(255,255,255,0.55)',
    },
    pattern: { type: 'solid' },
    ears: 'pointy',
    tail: { style: 'normal' },
    traits: { blinkInterval: [2.5, 6], tailSwing: 1, quirks: ['slowBlink', 'lookAround', 'earTwitch'] },
  },
  {
    id: 'mandarina',
    name: 'Mandarina',
    description: 'Atigrado naranja con mucha energía. Mueve mucho la cola.',
    colors: {
      fur: '#f2a54a', outline: '#9a5418', belly: '#fde3bf', innerEar: '#f3a3a8', iris: '#7bc96f',
      nose: '#ee8a8f', pawPad: '#ee8a8f', whisker: 'rgba(110,60,20,0.55)',
    },
    pattern: { type: 'tabby', color: '#d27a26' },
    ears: 'pointy',
    tail: { style: 'normal' },
    traits: { blinkInterval: [2, 5], tailSwing: 1.5, quirks: ['tailFlick', 'yawn', 'headTilt'] },
  },
  {
    id: 'pinguino',
    name: 'Pingüino',
    description: 'Esmoquin elegante con calcetines blancos. Se acicala a menudo.',
    colors: {
      fur: '#2d2f3a', outline: '#111219', belly: '#f6f3ee', innerEar: '#e39aae', iris: '#8fd3f4',
      nose: '#e39aae', paw: '#f6f3ee', pawPad: '#e39aae', whisker: 'rgba(255,255,255,0.6)',
    },
    pattern: { type: 'tuxedo', color: '#f6f3ee' },
    ears: 'pointy',
    tail: { style: 'normal', tip: '#f6f3ee' },
    traits: { blinkInterval: [2.5, 6], tailSwing: 1, quirks: ['groom', 'headTilt', 'earTwitch'] },
  },
  {
    id: 'retazos',
    name: 'Retazos',
    description: 'Calicó de tres colores. Bosteza cuando se aburre.',
    colors: {
      fur: '#fbf6ee', outline: '#8a7564', belly: '#ffffff', innerEar: '#f2a7b5', iris: '#e8a33d',
      nose: '#f2a0b0', pawPad: '#f2a0b0', whisker: 'rgba(120,100,90,0.5)',
    },
    pattern: {
      type: 'calico',
      patches: [
        { space: 'head', color: '#e38a3a', x: -38, y: -28, rx: 34, ry: 30 },
        { space: 'head', color: '#3a3433', x: 36, y: -34, rx: 30, ry: 24 },
        { space: 'body', color: '#3a3433', x: -34, y: 8, rx: 26, ry: 22 },
        { space: 'body', color: '#e38a3a', x: 38, y: -6, rx: 24, ry: 30 },
      ],
    },
    ears: 'pointy',
    tail: { style: 'normal', tip: '#3a3433' },
    traits: { blinkInterval: [2, 5.5], tailSwing: 1.1, quirks: ['yawn', 'lookAround', 'earTwitch'] },
  },
  {
    id: 'capuchino',
    name: 'Capuchino',
    description: 'Siamés de ojos azules y puntas oscuras. Ladea la cabeza con curiosidad.',
    colors: {
      fur: '#f4e6d2', outline: '#7f6450', belly: '#fbf3e7', innerEar: '#6b4a37', iris: '#5aa9f0',
      nose: '#5a3e2f', paw: '#6b4a37', pawPad: '#3d2a20', whisker: 'rgba(90,62,47,0.45)',
    },
    pattern: { type: 'points', color: '#6b4a37' },
    ears: 'pointy',
    tail: { style: 'normal', tip: '#6b4a37' },
    traits: { blinkInterval: [3, 7], tailSwing: 0.9, quirks: ['headTilt', 'slowBlink', 'lookAround'] },
  },
  {
    id: 'nube',
    name: 'Nube',
    description: 'Gata blanca esponjosa de cola peluda. Muy dormilona.',
    colors: {
      fur: '#fdfcfa', outline: '#9aa3b5', innerEar: '#f6b6c4', iris: '#9b8cf0',
      nose: '#f4a6b8', pawPad: '#f4a6b8', whisker: 'rgba(130,140,160,0.55)',
    },
    pattern: { type: 'solid' },
    ears: 'round',
    tail: { style: 'fluffy' },
    traits: { blinkInterval: [3, 7], tailSwing: 0.8, sleepiness: 1.6, quirks: ['yawn', 'slowBlink', 'groom'] },
  },
  {
    id: 'bollito',
    name: 'Bollito',
    description: 'Gris de orejas dobladas y cola cortita. Tranquilo y observador.',
    colors: {
      fur: '#9aa1ad', outline: '#4c525e', belly: '#d6dae2', innerEar: '#e7a6b4', iris: '#f0a83c',
      nose: '#d98ea0', pawPad: '#d98ea0', whisker: 'rgba(255,255,255,0.55)',
    },
    pattern: { type: 'solid' },
    ears: 'folded',
    tail: { style: 'short' },
    traits: { blinkInterval: [2.5, 6.5], tailSwing: 0.7, quirks: ['lookAround', 'headTilt', 'yawn'] },
  },
];

export const DEFAULT_CAT_ID = CATS[0].id;

export function getCat(id) {
  return CATS.find((c) => c.id === id) || CATS[0];
}
