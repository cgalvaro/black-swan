// @ts-check
// #/system: the living design system. Tokens read live from the page, every kit component in its
// states, the frame and lake strip driven from here, the sound board and the global switches.
// This page scrolls; everything else in the game is a fixed stage.
import { h, clear, on } from '../ui/dom.js';
import { swanMark } from '../ui/mark.js';
import {
  button, kbd, keyHint, pill, chip, note, segmented, toggle, field, sealBlanks, sealPicker,
  verdict, distribution, progressRow, ledgerRow, card, toastEl, toneSwatch,
} from '../ui/kit.js';
import { withTable, verdictKey } from '../ui/strings.js';
import { bezier } from '../lib/ease.js';
import { CL, POLY, VIEWBOX } from '../ink/swan-paths.js';
/** @typedef {import('../types').AppContext} AppContext */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').SoundId} SoundId */

const S = {
  en: {
    'pill': 'Design system',
    'version': 'v1.0',
    'hero.title': 'One brush, five inks.',
    'hero.lead': 'A white sheet, black ink, one continuous stroke. This page is the system itself: every value is read live from the stylesheet, every component is the real one.',
    'hero.replay': 'Paint it again',
    'desk': 'Switches',
    'desk.theme': 'Theme', 'desk.mode': 'Mode', 'desk.motion': 'Motion', 'desk.seal': 'Seal', 'desk.lang': 'Language', 'desk.sound': 'Sound',
    'index': 'Contents',
    'sec.principles': 'Principles', 'sec.principles.d': 'Seven rules. When in doubt, remove.',
    'sec.colour': 'Colour', 'sec.colour.d': 'Semantic tokens, read from the page as it is painted now. Switch theme or mode to watch them change.',
    'sec.inks': 'The five inks', 'sec.inks.d': 'Five tones of one ink. Tone encodes rarity everywhere, and a tier is always named in words beside it.',
    'sec.type': 'Type', 'sec.type.d': 'Inter Tight for display, Inter for reading, JetBrains Mono for every number. Specs are measured from the samples.',
    'sec.space': 'Space and shape', 'sec.space.d': 'A 4 px base, a 12 column sheet, soft radii, shadows only on cards.',
    'sec.motion': 'Motion', 'sec.motion.d': 'Three curves, no spring, no overshoot. Each dot runs on its own curve.',
    'sec.components': 'Components', 'sec.components.d': 'The kit, in every state. Focus rings are 2 px of ink, 3 px away. Every hit area is at least 44 px.',
    'sec.frame': 'Frame and lake', 'sec.frame.d': 'The frame around every sheet is the real one: the controls here drive it. Look down at the lake strip.',
    'sec.sound': 'Sound', 'sec.sound.d': 'Twelve sounds, synthesised in the browser. Quiet, dry, short. Never the only signal.',
    'sec.rules': 'Do and do not', 'sec.rules.d': 'The short version.',
    'p1': 'One brush.', 'p1.d': 'Every drawn mark is one stroke with thick and thin, wet at the start and dry at the end. If it cannot be a stroke, it is type or a hairline.',
    'p2': 'Five inks.', 'p2.d': 'Clear, pale, grey, dusk, black. Tone encodes rarity everywhere. There are no other colours.',
    'p3': 'Paper is the interface.', 'p3.d': 'One sheet per moment. White space is the lake. Cards only for secondary surfaces, never around the swan.',
    'p4': 'Black is earned.', 'p4.d': 'Full black surfaces appear only as a reward: a Black verdict, Only one, the colophon numbers.',
    'p5': 'One seal.', 'p5.d': 'Vermilion appears at most once per sheet, only as a pressed seal, only for something the player earned.',
    'p6': 'Stillness, then one gesture.', 'p6.d': 'Each screen has one signature motion. Everything else is a fade under 300 ms.',
    'p7': 'One world.', 'p7.d': 'Screens are panels of one handscroll. The camera pans. The water line never breaks.',
    'g.paper': 'Paper', 'g.text': 'Text', 'g.ink': 'Ink and seal', 'g.black': 'On black',
    'ink.share': 'Share', 'ink.metres': 'Metres', 'ink.tide': 'Tide',
    'ink.wash': 'Wash',
    't.colossal': 'Colossal', 't.hero': 'Hero', 't.verdict': 'Verdict', 't.prompt': 'Prompt', 't.answer': 'Answer', 't.title': 'Title',
    't.lead': 'Lead', 't.body': 'Body', 't.ui': 'UI', 't.small': 'Small', 't.mono': 'Mono', 't.monolg': 'Mono large', 't.colophon': 'Colophon',
    'sample.prompt': 'Something that has a neck but no head.',
    'sample.answer': 'A Klein bottle',
    'space.scale': 'Spacing scale', 'space.layout': 'Layout', 'space.radius': 'Radius', 'space.shadow': 'Elevation',
    'm.ink': 'Settles, like ink into paper. Fades, verdicts, the tide.',
    'm.brush': 'A stroke: slow start, committed finish. Draw-ons and rules.',
    'm.scroll': 'The handscroll being pulled. Pans and the lake swan.',
    'm.durations': 'Durations',
    'c.buttons': 'Buttons', 'c.keys': 'Keys', 'c.pills': 'Pill and chip', 'c.settings': 'Segmented and toggle', 'c.field': 'Answer field',
    'c.note': 'Note', 'c.picker': 'Seal picker', 'c.blanks': 'Seal blanks', 'c.verdict': 'Verdict', 'c.dist': 'Distribution',
    'c.progress': 'Progress row', 'c.ledger': 'Ledger row', 'c.toast': 'Toast', 'c.menu': 'Menu', 'c.card': 'Card',
    's.rest': 'Rest', 's.hover': 'Hover', 's.focus': 'Focus', 's.disabled': 'Disabled', 's.none': 'No call', 's.chosen': 'Called', 's.empty': 'No seals left',
    's.unused': 'Unused', 's.hit': 'Hit', 's.miss': 'Missed', 's.open': 'Open',
    'b.begin': 'Begin', 'b.share': 'Share', 'b.ledger': 'Open the ledger', 'b.toast': 'Show a toast', 'b.menu': 'Open the menu',
    'cycle.prev': 'Previous call', 'cycle.next': 'Next call',
    'toast.sample': 'Copied. Three lines, no answers.',
    'card.title': 'A secondary surface', 'card.body': 'Cards hold the menu, the ledger and the settings. They never sit around the swan.',
    'note.sample': 'The flock heard bottle first, and stopped thinking.',
    'dist.a1': 'A bottle', 'dist.a2': 'A shirt', 'dist.a3': 'A guitar', 'dist.a4': 'A vase',
    'ledger.gem': 'A Klein bottle', 'ledger.note': "A Klein bottle's neck passes through its own side.",
    'ledger.answer': 'A guitar', 'ledger.more': 'The flock’s top ten sits here as brushed bars.',
    'frame.metres': 'Metres on the lake', 'frame.leave': 'Finish a sheet', 'frame.reset': 'Start the day again',
    'frame.seals': 'Seals', 'frame.pill': 'Pill', 'frame.status': 'Status',
    'frame.anatomy': 'Anatomy', 'frame.top': 'frame top', 'frame.stage': 'the sheet', 'frame.bottom': 'lake strip and keys', 'frame.col': 'colophon',
    'seals.a': '3 left', 'seals.b': '1 hit', 'seals.c': 'hit and miss', 'seals.d': 'all spent',
    'sound.depth': 'Depth', 'sound.off': 'Sound is off. Turn it on to hear the board.',
    'snd.brush': 'a stroke draws', 'snd.key': 'a character typed', 'snd.release': 'accepted Enter', 'snd.drop': 'the drop lands',
    'snd.tide': 'the tide rises', 'snd.mark': 'a gauge mark passes', 'snd.verdict': 'the verdict lands', 'snd.black': 'Black or Only one',
    'snd.seal': 'the seal is pressed', 'snd.reject': 'a rejected answer', 'snd.tick': 'the last five seconds', 'snd.page': 'the scroll pans',
    'do': 'Do', 'dont': 'Do not',
    'do1': 'Leave the sheet mostly empty', 'dont1': 'Fill space with cards, icons or illustrations',
    'do2': 'Use one stroke with a wet start and a dry end', 'dont2': 'Use uniform lines or perfect shapes for drawn marks',
    'do3': 'Let rare outcomes take longer and go darker', 'dont3': 'Add confetti, glows, gradients, shakes or bounces',
    'do4': 'Use the seal once, when earned', 'dont4': 'Use vermilion for emphasis or state',
    'do5': 'Write short, dry, of the lake', 'dont5': 'Write quiz words or exclamation marks',
    'do6': 'Keep numbers in mono, tabular', 'dont6': 'Animate layout or let numbers jitter',
    'foot': 'Think like no one else.',
  },
  es: {
    'pill': 'Sistema de diseño',
    'version': 'v1.0',
    'hero.title': 'Un pincel, cinco tintas.',
    'hero.lead': 'Una hoja blanca, tinta negra, un solo trazo. Esta página es el propio sistema: cada valor se lee en vivo de la hoja de estilos y cada componente es el de verdad.',
    'hero.replay': 'Pintarlo otra vez',
    'desk': 'Interruptores',
    'desk.theme': 'Tema', 'desk.mode': 'Modo', 'desk.motion': 'Movimiento', 'desk.seal': 'Sello', 'desk.lang': 'Idioma', 'desk.sound': 'Sonido',
    'index': 'Contenido',
    'sec.principles': 'Principios', 'sec.principles.d': 'Siete reglas. Ante la duda, quita.',
    'sec.colour': 'Color', 'sec.colour.d': 'Tokens semánticos, leídos de la página tal como está pintada ahora. Cambia el tema o el modo y míralos cambiar.',
    'sec.inks': 'Las cinco tintas', 'sec.inks.d': 'Cinco tonos de una misma tinta. El tono marca la rareza en todas partes, y cada nivel se nombra siempre con palabras.',
    'sec.type': 'Tipografía', 'sec.type.d': 'Inter Tight para titulares, Inter para leer, JetBrains Mono para cada número. Las medidas salen de las muestras.',
    'sec.space': 'Espacio y forma', 'sec.space.d': 'Base de 4 px, una hoja de 12 columnas, radios suaves, sombras solo en las tarjetas.',
    'sec.motion': 'Movimiento', 'sec.motion.d': 'Tres curvas, sin muelles, sin rebotes. Cada punto corre sobre su curva.',
    'sec.components': 'Componentes', 'sec.components.d': 'El kit, en todos sus estados. El foco es un anillo de 2 px de tinta a 3 px. Toda zona de toque mide al menos 44 px.',
    'sec.frame': 'Marco y lago', 'sec.frame.d': 'El marco que rodea cada hoja es el de verdad: estos controles lo mueven. Mira abajo, a la franja del lago.',
    'sec.sound': 'Sonido', 'sec.sound.d': 'Doce sonidos, sintetizados en el navegador. Bajos, secos, cortos. Nunca la única señal.',
    'sec.rules': 'Sí y no', 'sec.rules.d': 'La versión corta.',
    'p1': 'Un pincel.', 'p1.d': 'Cada marca es un trazo con gruesos y finos, húmedo al empezar y seco al terminar. Si no puede ser un trazo, es texto o un filete.',
    'p2': 'Cinco tintas.', 'p2.d': 'Clara, pálida, gris, ocaso, negra. El tono marca la rareza en todas partes. No hay más colores.',
    'p3': 'El papel es la interfaz.', 'p3.d': 'Una hoja por momento. El blanco es el lago. Tarjetas solo para superficies secundarias, nunca alrededor del cisne.',
    'p4': 'El negro se gana.', 'p4.d': 'Las superficies negras solo aparecen como premio: un veredicto Negro, Solo tú, las cifras del colofón.',
    'p5': 'Un sello.', 'p5.d': 'El bermellón aparece como mucho una vez por hoja, solo como sello estampado y solo por algo ganado.',
    'p6': 'Quietud, y un gesto.', 'p6.d': 'Cada pantalla tiene un solo movimiento propio. Todo lo demás es un fundido de menos de 300 ms.',
    'p7': 'Un solo mundo.', 'p7.d': 'Las pantallas son paneles de un mismo pergamino. La cámara se desplaza. La línea del agua nunca se rompe.',
    'g.paper': 'Papel', 'g.text': 'Texto', 'g.ink': 'Tinta y sello', 'g.black': 'Sobre negro',
    'ink.share': 'Cuota', 'ink.metres': 'Metros', 'ink.tide': 'Marea',
    'ink.wash': 'Aguada',
    't.colossal': 'Colosal', 't.hero': 'Portada', 't.verdict': 'Veredicto', 't.prompt': 'Pregunta', 't.answer': 'Respuesta', 't.title': 'Título',
    't.lead': 'Entradilla', 't.body': 'Cuerpo', 't.ui': 'Interfaz', 't.small': 'Pequeño', 't.mono': 'Mono', 't.monolg': 'Mono grande', 't.colophon': 'Colofón',
    'sample.prompt': 'Algo que tiene cuello pero no cabeza.',
    'sample.answer': 'Una botella de Klein',
    'space.scale': 'Escala de espacios', 'space.layout': 'Maqueta', 'space.radius': 'Radios', 'space.shadow': 'Elevación',
    'm.ink': 'Asienta, como la tinta en el papel. Fundidos, veredictos, la marea.',
    'm.brush': 'Un trazo: arranque lento, final decidido. Dibujos y filetes.',
    'm.scroll': 'El pergamino al tirar de él. Desplazamientos y el cisne del lago.',
    'm.durations': 'Duraciones',
    'c.buttons': 'Botones', 'c.keys': 'Teclas', 'c.pills': 'Píldora y etiqueta', 'c.settings': 'Selector y conmutador', 'c.field': 'Campo de respuesta',
    'c.note': 'Nota', 'c.picker': 'Selector de sello', 'c.blanks': 'Sellos en blanco', 'c.verdict': 'Veredicto', 'c.dist': 'Distribución',
    'c.progress': 'Fila de progreso', 'c.ledger': 'Fila del registro', 'c.toast': 'Aviso', 'c.menu': 'Menú', 'c.card': 'Tarjeta',
    's.rest': 'Reposo', 's.hover': 'Encima', 's.focus': 'Foco', 's.disabled': 'Desactivado', 's.none': 'Sin apuesta', 's.chosen': 'Apostado', 's.empty': 'Sin sellos',
    's.unused': 'Sin usar', 's.hit': 'Acierto', 's.miss': 'Fallo', 's.open': 'Abierto',
    'b.begin': 'Empezar', 'b.share': 'Compartir', 'b.ledger': 'Abrir el registro', 'b.toast': 'Mostrar un aviso', 'b.menu': 'Abrir el menú',
    'cycle.prev': 'Apuesta anterior', 'cycle.next': 'Apuesta siguiente',
    'toast.sample': 'Copiado. Tres líneas, sin respuestas.',
    'card.title': 'Una superficie secundaria', 'card.body': 'Las tarjetas guardan el menú, el registro y los ajustes. Nunca rodean al cisne.',
    'note.sample': 'La bandada oyó botella y dejó de pensar.',
    'dist.a1': 'Una botella', 'dist.a2': 'Una camisa', 'dist.a3': 'Una guitarra', 'dist.a4': 'Un jarrón',
    'ledger.gem': 'Una botella de Klein', 'ledger.note': 'El cuello de una botella de Klein atraviesa su propio costado.',
    'ledger.answer': 'Una guitarra', 'ledger.more': 'Aquí van las diez respuestas de la bandada, en barras de pincel.',
    'frame.metres': 'Metros en el lago', 'frame.leave': 'Terminar una hoja', 'frame.reset': 'Empezar el día otra vez',
    'frame.seals': 'Sellos', 'frame.pill': 'Píldora', 'frame.status': 'Estado',
    'frame.anatomy': 'Anatomía', 'frame.top': 'marco superior', 'frame.stage': 'la hoja', 'frame.bottom': 'franja del lago y teclas', 'frame.col': 'colofón',
    'seals.a': 'quedan 3', 'seals.b': '1 acierto', 'seals.c': 'acierto y fallo', 'seals.d': 'gastados',
    'sound.depth': 'Profundidad', 'sound.off': 'El sonido está apagado. Enciéndelo para oír el tablero.',
    'snd.brush': 'se dibuja un trazo', 'snd.key': 'se teclea una letra', 'snd.release': 'Intro aceptado', 'snd.drop': 'cae la gota',
    'snd.tide': 'sube la marea', 'snd.mark': 'pasa una marca', 'snd.verdict': 'llega el veredicto', 'snd.black': 'Negro o Solo tú',
    'snd.seal': 'se estampa el sello', 'snd.reject': 'respuesta rechazada', 'snd.tick': 'los últimos cinco segundos', 'snd.page': 'se desplaza el pergamino',
    'do': 'Sí', 'dont': 'No',
    'do1': 'Deja la hoja casi vacía', 'dont1': 'Llenar el espacio de tarjetas, iconos o ilustraciones',
    'do2': 'Un trazo, húmedo al empezar y seco al acabar', 'dont2': 'Líneas uniformes o formas perfectas para lo dibujado',
    'do3': 'Que lo raro tarde más y sea más oscuro', 'dont3': 'Confeti, brillos, degradados, temblores o rebotes',
    'do4': 'El sello una vez, cuando se gana', 'dont4': 'El bermellón para destacar o marcar estados',
    'do5': 'Escribe corto, seco, del lago', 'dont5': 'Palabras de concurso o exclamaciones',
    'do6': 'Números en mono, tabulares', 'dont6': 'Animar la maqueta o que los números bailen',
    'foot': 'Piensa como nadie.',
  },
};

const SOUNDS = /** @type {SoundId[]} */ (['brush', 'key', 'release', 'drop', 'tide', 'mark', 'verdict', 'black', 'seal', 'reject', 'tick', 'page']);

const COLOUR_GROUPS = [
  ['g.paper', ['--bg', '--sheet', '--surface', '--sunk', '--line', '--line-2', '--grid']],
  ['g.text', ['--fg', '--fg-2', '--muted', '--faint']],
  ['g.ink', ['--stroke', '--black', '--seal', '--seal-deep', '--seal-paper', '--eye-on-ink']],
  ['g.black', ['--on-black', '--on-black-2', '--on-black-line']],
];

const TYPES = [
  ['t.colossal', '--type-colossal', '--track-colossal', 'num'],
  ['t.hero', '--type-hero', '--track-hero', 'tagline'],
  ['t.verdict', '--type-verdict', '--track-verdict', 'verdict'],
  ['t.prompt', '--type-prompt', '--track-prompt', 'prompt'],
  ['t.answer', '--type-answer', '-.025em', 'answer'],

  ['t.title', '--type-title', '--track-title', 'title'],
  ['t.lead', '--type-lead', '--track-body', 'lead'],
  ['t.body', '--type-body', '--track-body', 'body'],
  ['t.ui', '--type-ui', null, 'ui'],
  ['t.small', '--type-small', null, 'small'],
  ['t.mono', '--type-mono', null, 'mono'],
  ['t.monolg', '--type-mono-lg', null, 'monolg'],
  ['t.colophon', '--type-colophon', '--track-colophon', 'colophon'],
];

const INKS = [
  { tier: 'white', tone: 0, share: [0.25, 1], metres: [0, 60], tide: 0 },
  { tier: 'pale', tone: 1, share: [0.1, 0.25], metres: [60, 100], tide: 0.28 },
  { tier: 'grey', tone: 2, share: [0.03, 0.1], metres: [100, 152], tide: 0.52 },
  { tier: 'dusk', tone: 3, share: [0.005, 0.03], metres: [152, 230], tide: 0.76 },
  { tier: 'black', tone: 4, share: [0, 0.005], metres: [230, 300], tide: 1 },
];

/** @type {import('../types').ScreenMount} */
export default function mountSystem(root, ctx) {
  const t = withTable(ctx, S);
  const T = ctx.t;
  const offs = [];
  /** @type {(() => void)[]} */ const refreshers = [];
  const html = document.documentElement;
  const reduced = () => ctx.reducedMotion();
  root.classList.add('sys');

  // ── the frame shows itself off ──
  const lakeState = { metres: 620, tones: /** @type {Tone[]} */ ([1, 3, 2, 0]), max: 2400 };
  const frameKeys = () => [{ key: T('key.esc'), label: T('hint.menu') }, { key: 'M', label: T('hint.sound') }, { key: '?', label: T('hint.how') }];
  ctx.frame.set({
    pill: `${t('pill')} · ${t('version')}`,
    status: T('play.sheet', { n: 5 }),
    seals: { left: 2, hits: 1 },
    lake: { ...lakeState },
    keys: frameKeys(),
  });

  // ── hero ──
  const heroSwan = paintedSwan();
  const hero = h('header', { class: 'sys-hero ui-practice-grid' },
    h('div', { class: 'sys-hero-text' },
      pill([t('pill'), { strong: t('version') }, ctx.fmt.colophonDate(isoToday(ctx))]),
      h('h1', { class: 'sys-hero-title' }, t('hero.title')),
      h('p', { class: 'sys-hero-lead' }, t('hero.lead')),
      h('div', { class: 'sys-hero-actions' },
        button({ label: t('hero.replay'), variant: 'line', onClick: () => { heroSwan.replay(); ctx.audio.play('brush', { duration: 3400 }); } }),
        keyHint(T('key.esc'), T('hint.menu')))),
    h('figure', { class: 'sys-hero-swan', 'aria-hidden': 'true' }, heroSwan.el));

  // ── switches ──
  const s0 = ctx.settings.get();
  const desk = h('section', { class: 'sys-desk', 'aria-label': t('desk') },
    deskItem(t('desk.theme'), segmented({ label: t('desk.theme'), value: s0.theme, options: [{ value: 'paper', label: T('set.theme.paper') }, { value: 'night', label: T('set.theme.night') }], onChange: (v) => ctx.settings.set({ theme: v }) })),
    deskItem(t('desk.mode'), segmented({ label: t('desk.mode'), value: ctx.mode, options: [{ value: 'black', label: T('set.mode.black') }, { value: 'white', label: T('set.mode.white') }], onChange: (v) => ctx.setMode(v) })),
    deskItem(t('desk.motion'), segmented({ label: t('desk.motion'), value: s0.motion, options: ['auto', 'full', 'reduced'].map((v) => ({ value: v, label: T(`set.motion.${v}`) })), onChange: (v) => ctx.settings.set({ motion: v }) })),
    deskItem(t('desk.seal'), segmented({ label: t('desk.seal'), value: s0.monoSeal ? 'mono' : 'vermilion', options: [{ value: 'vermilion', label: T('set.seal.vermilion') }, { value: 'mono', label: T('set.seal.mono') }], onChange: (v) => ctx.settings.set({ monoSeal: v === 'mono' }) })),
    deskItem(t('desk.lang'), segmented({ label: t('desk.lang'), value: ctx.lang, options: [{ value: 'en', label: 'EN' }, { value: 'es', label: 'ES' }], onChange: (v) => ctx.settings.set({ lang: v }) })),
    deskItem(t('desk.sound'), toggle({ label: t('desk.sound'), checked: s0.sound, on: T('set.on'), off: T('set.off'), onChange: (v) => ctx.settings.set({ sound: v }) })));

  // ── sections ──
  const sections = [
    ['principles', principles()],
    ['colour', colour()],
    ['inks', inks()],
    ['type', type()],
    ['space', space()],
    ['motion', motion()],
    ['components', components()],
    ['frame', frameDemo()],
    ['sound', soundBoard()],
    ['rules', rules()],
  ];
  const indexLinks = [];
  const main = h('div', { class: 'sys-main' }, sections.map(([id, body], i) => {
    const no = String(i + 1).padStart(2, '0');
    return h('section', { class: 'sys-sec', id: `sys-${id}`, 'aria-labelledby': `sys-${id}-h`, dataset: { sec: id } },
      h('header', { class: 'sys-sec-head' },
        h('span', { class: 'sys-no' }, no),
        h('h2', { class: 'sys-h2', id: `sys-${id}-h` }, t(`sec.${id}`)),
        h('p', { class: 'sys-desc' }, t(`sec.${id}.d`))),
      body);
  }));
  const index = h('nav', { class: 'sys-index', 'aria-label': t('index') },
    h('p', { class: 'sys-index-title' }, t('index')),
    h('ol', null, sections.map(([id], i) => {
      const b = h('button', { type: 'button', class: 'sys-index-link', dataset: { sec: id }, onClick: () => goTo(id) },
        h('span', { class: 'sys-index-no' }, String(i + 1).padStart(2, '0')), t(`sec.${id}`));
      indexLinks.push(b);
      return h('li', null, b);
    })));

  const foot = h('footer', { class: 'sys-foot scope-black' },
    h('div', { class: 'sys-foot-inner' },
      swanMark({ variant: 'full', className: 'sys-foot-swan' }),
      h('div', { class: 'sys-foot-row' },
        h('p', { class: 'sys-foot-line' }, t('foot')),
        h('p', { class: 'sys-foot-meta' }, `Black Swan · ${t('pill')} ${t('version')} · ${ctx.fmt.colophonDate(isoToday(ctx))}`))));

  root.append(hero, h('div', { class: 'sys-wrap' }, desk, h('div', { class: 'sys-body' }, index, main)), foot);

  // ── live values ──
  const refreshAll = () => refreshers.forEach((fn) => fn());
  requestAnimationFrame(refreshAll);
  if (document.fonts?.ready) document.fonts.ready.then(() => { if (root.isConnected) refreshAll(); });
  const mo = new MutationObserver(() => requestAnimationFrame(refreshAll));
  mo.observe(html, { attributes: true, attributeFilter: ['data-theme', 'data-mode', 'data-seal', 'data-motion'] });
  const ro = new ResizeObserver(() => refreshAll());
  ro.observe(root);
  offs.push(ctx.settings.subscribe(() => requestAnimationFrame(refreshAll)));

  // ── index follows the reading position ──
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) {
      const id = /** @type {HTMLElement} */ (e.target).dataset.sec;
      indexLinks.forEach((b) => b.classList.toggle('is-here', b.dataset.sec === id));
    }
  }, { root, rootMargin: '-30% 0px -60% 0px' });
  main.querySelectorAll('.sys-sec').forEach((s) => io.observe(s));

  function goTo(id) {
    const el = root.querySelector(`#sys-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    /** @type {HTMLElement} */ (el.querySelector('.sys-h2'))?.setAttribute('tabindex', '-1');
    /** @type {HTMLElement} */ (el.querySelector('.sys-h2'))?.focus({ preventScroll: true });
  }

  // ═════════════ builders ═════════════

  function deskItem(label, control) {
    return h('div', { class: 'sys-desk-item' }, h('span', { class: 'sys-label' }, label), control);
  }

  function principles() {
    return h('ol', { class: 'sys-principles' }, [1, 2, 3, 4, 5, 6, 7].map((n) => h('li', { class: 'sys-principle' },
      h('span', { class: 'sys-principle-no' }, String(n)),
      h('h3', { class: 'sys-h3' }, t(`p${n}`)),
      h('p', { class: 'sys-p' }, t(`p${n}.d`)))));
  }

  function colour() {
    return h('div', { class: 'sys-colours' }, COLOUR_GROUPS.map(([g, names]) => {
      const black = g === 'g.black';
      return h('div', { class: ['sys-colour-group', black && 'sys-colour-group--black'] },
        h('h3', { class: 'sys-h4' }, t(/** @type {string} */ (g))),
        h('div', { class: 'sys-swatches' }, /** @type {string[]} */ (names).map((name) => {
          const value = h('span', { class: 'sys-swatch-value' });
          const chipEl = h('span', { class: 'sys-swatch-chip', style: { background: `var(${name})` } });
          const el = h('div', { class: 'sys-swatch' }, chipEl, h('span', { class: 'sys-swatch-name' }, name), value);
          refreshers.push(() => { value.textContent = normaliseColour(getComputedStyle(el).getPropertyValue(name)); });
          return el;
        })));
    }));
  }

  function inks() {
    const wash = h('div', { class: 'sys-wash' }, [1, 2, 3, 4].map((n) => {
      const v = h('span', { class: 'sys-wash-v' });
      const el = h('div', { class: 'sys-wash-cell', style: { '--o': `var(--wash-${n})` } }, h('i'), h('span', { class: 'sys-wash-n' }, `--wash-${n}`), v);
      refreshers.push(() => { v.textContent = getComputedStyle(el).getPropertyValue(`--wash-${n}`).trim(); });
      return el;
    }));
    const pct = (x) => ctx.fmt.pct(x);
    return h('div', null,
      h('div', { class: 'sys-inks' }, INKS.map((k) => h('figure', { class: 'sys-ink', dataset: { tone: k.tone } },
        h('div', { class: 'sys-ink-band' }, h('span', { class: 'sys-ink-tone' }, T(`tone.${k.tone}`))),
        swanMark({ variant: 'mini', tone: /** @type {Tone} */ (k.tone), eye: true, className: 'sys-ink-swan' }),
        h('figcaption', null,
          h('b', { class: 'sys-ink-name' }, T(`tier.${k.tier}`)),
          h('span', { class: 'sys-ink-verdict' }, T(verdictKey({ tier: /** @type {any} */ (k.tier), tone: /** @type {Tone} */ (k.tone) }, 'black'))),
          h('dl', { class: 'sys-ink-facts' },
            h('dt', null, t('ink.share')), h('dd', null, k.tier === 'white' ? `≥ ${pct(0.25)}` : k.tier === 'black' ? `< ${pct(0.005)}` : `${pct(k.share[0])} – ${pct(k.share[1])}`),
            h('dt', null, t('ink.metres')), h('dd', null, `${ctx.fmt.int(k.metres[0])}–${ctx.fmt.metres(k.metres[1])}`),
            h('dt', null, t('ink.tide')), h('dd', null, k.tide.toFixed(2).replace(/^0/, '').replace('.00', '').replace(/^1$/, '1') || '0')))))),
      h('h3', { class: 'sys-h4 sys-gap' }, t('ink.wash')),
      wash);
  }

  function type() {
    const samples = {
      num: ctx.fmt.int(1180), tagline: T('tagline'), verdict: T('verdict.black'), prompt: t('sample.prompt'), answer: t('sample.answer'),
      title: T('ledger.title'), lead: T('today.lead'), body: T('about.flock'), ui: T('today.cta'), small: T('play.hint'),
      mono: `No. 142 · ${ctx.fmt.pct(0.004)} · ${ctx.fmt.metres(1180)}`, monolg: `+${ctx.fmt.metres(230)}`,
      colophon: `No. 142 · ${ctx.fmt.colophonDate(isoToday(ctx))} · ${ctx.lang.toUpperCase()}`,
    };
    return h('div', { class: 'sys-types' }, TYPES.map(([key, token, track, sample]) => {
      const spec = h('span', { class: 'sys-type-spec' });
      const s = h('div', { class: ['sys-type-sample', `sys-type-sample--${sample}`], style: { font: `var(${token})`, letterSpacing: track ? (track.startsWith('--') ? `var(${track})` : track) : '0' } }, samples[sample]);
      refreshers.push(() => {
        const cs = getComputedStyle(s);
        const px = (v) => (v.endsWith('px') ? `${Math.round(parseFloat(v) * 10) / 10}` : v);
        const ls = cs.letterSpacing === 'normal' ? '0' : `${(parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize)).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}em`;
        const lh = cs.lineHeight === 'normal' ? 'normal' : (parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
        spec.textContent = `${cs.fontFamily.split(',')[0].replace(/"/g, '')} ${cs.fontWeight} · ${px(cs.fontSize)} / ${lh} · ${ls}`;
      });
      return h('div', { class: 'sys-type' },
        h('div', { class: 'sys-type-meta' }, h('b', { class: 'sys-type-role' }, t(key)), h('span', { class: 'sys-type-token' }, token), spec),
        s);
    }));
  }

  function space() {
    const scale = h('div', { class: 'sys-scale' }, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
      const v = h('span', { class: 'sys-scale-v' });
      const el = h('div', { class: 'sys-scale-row' }, h('span', { class: 'sys-scale-n' }, `--s-${n}`), h('span', { class: 'sys-scale-bar', style: { width: `var(--s-${n})` } }), v);
      refreshers.push(() => { v.textContent = getComputedStyle(el).getPropertyValue(`--s-${n}`).trim(); });
      return el;
    }));
    const layoutTokens = ['--margin', '--content', '--frame-top', '--frame-bottom', '--control-h', '--hairline'];
    const layout = h('dl', { class: 'sys-tokens' }, layoutTokens.map((n) => {
      const dd = h('dd', null);
      refreshers.push(() => {
        const raw = getComputedStyle(root).getPropertyValue(n).trim();
        const probe = n === '--margin' ? `${Math.round(parseFloat(getComputedStyle(probeEl).paddingLeft))}px` : '';
        dd.textContent = probe ? `${raw}  →  ${probe}` : raw;
      });
      return [h('dt', null, n), dd];
    }));
    const probeEl = h('span', { class: 'sys-probe', 'aria-hidden': 'true' });
    const radii = h('div', { class: 'sys-radii' }, ['--r-kbd', '--r-control', '--r-card', '--r-pill'].map((n) => {
      const v = h('span', { class: 'sys-radius-v' });
      const el = h('div', { class: 'sys-radius' }, h('i', { style: { borderRadius: `var(${n})` } }), h('span', { class: 'sys-radius-n' }, n), v);
      refreshers.push(() => { v.textContent = getComputedStyle(el).getPropertyValue(n).trim(); });
      return el;
    }));
    const shadows = h('div', { class: 'sys-shadows' }, ['--shadow-1', '--shadow-2', '--shadow-3'].map((n) => h('div', { class: 'sys-shadow', style: { boxShadow: `var(${n})` } }, h('span', null, n))));
    return h('div', { class: 'sys-space' },
      h('div', null, h('h3', { class: 'sys-h4' }, t('space.scale')), scale),
      h('div', null, h('h3', { class: 'sys-h4' }, t('space.layout')), layout, probeEl,
        h('h3', { class: 'sys-h4 sys-gap' }, t('space.radius')), radii,
        h('h3', { class: 'sys-h4 sys-gap' }, t('space.shadow')), shadows));
  }

  function motion() {
    const curves = [
      ['--ease-ink', [0.3, 0.7, 0.1, 1], 'm.ink'],
      ['--ease-brush', [0.55, 0.05, 0.25, 1], 'm.brush'],
      ['--ease-scroll', [0.7, 0, 0.2, 1], 'm.scroll'],
    ];
    const plots = h('div', { class: 'sys-curves' }, curves.map(([name, p, desc]) => {
      const f = bezier(...p);
      const pts = Array.from({ length: 61 }, (_, i) => { const x = i / 60; return `${(8 + x * 144).toFixed(2)} ${(112 - f(x) * 104).toFixed(2)}`; });
      const v = h('span', { class: 'sys-curve-v' });
      const el = h('figure', { class: 'sys-curve' },
        h('svg', { class: 'sys-curve-plot', viewBox: '0 0 160 120', 'aria-hidden': 'true' },
          h('path', { class: 'sys-curve-axis', d: 'M8 8V112H152' }),
          h('path', { class: 'sys-curve-diag', d: 'M8 112L152 8' }),
          h('path', { class: 'sys-curve-line', d: `M${pts.join(' L')}` })),
        h('div', { class: 'sys-run', style: { '--e': `var(${name})` } }, h('i')),
        h('figcaption', null, h('b', { class: 'sys-curve-name' }, name), v, h('p', { class: 'sys-p' }, t(/** @type {string} */ (desc)))));
      refreshers.push(() => { v.textContent = getComputedStyle(el).getPropertyValue(/** @type {string} */ (name)).trim(); });
      return el;
    }));
    const durs = ['--t-micro', '--t-short', '--t-medium', '--t-long', '--t-draw-short', '--t-tide', '--t-draw'];
    const bars = h('div', { class: 'sys-durs' }, durs.map((n) => {
      const v = h('span', { class: 'sys-dur-v' });
      const bar = h('span', { class: 'sys-dur-bar' }, h('i'));
      const el = h('div', { class: 'sys-dur' }, h('span', { class: 'sys-dur-n' }, n), bar, v);
      refreshers.push(() => {
        const raw = getComputedStyle(el).getPropertyValue(n).trim();
        const ms = raw.endsWith('ms') ? parseFloat(raw) : parseFloat(raw) * 1000;
        v.textContent = `${ctx.fmt.int(ms)} ms`;
        bar.style.setProperty('--v', String(Math.min(1, ms / 3400)));
      });
      return el;
    }));
    return h('div', null, plots, h('h3', { class: 'sys-h4 sys-gap' }, t('m.durations')), bars);
  }

  function spec(title, ...body) {
    return h('div', { class: 'sys-spec' }, h('h3', { class: 'sys-spec-title' }, title), h('div', { class: 'sys-spec-body' }, body));
  }
  function stateCol(label, el) {
    return h('div', { class: 'sys-state' }, el, h('span', { class: 'sys-state-label' }, label));
  }

  function components() {
    // buttons in every state
    const states = (variant, label, key) => [
      stateCol(t('s.rest'), button({ label, variant, key })),
      stateCol(t('s.hover'), button({ label, variant, key, className: 'sys-force-hover', attrs: { tabindex: '-1', 'aria-hidden': 'true' } })),
      stateCol(t('s.focus'), button({ label, variant, key, className: 'sys-force-focus', attrs: { tabindex: '-1', 'aria-hidden': 'true' } })),
      stateCol(t('s.disabled'), button({ label, variant, key, disabled: true })),
    ];
    const buttons = spec(t('c.buttons'),
      h('div', { class: 'sys-states' }, states('ink', t('b.begin'), T('key.enter'))),
      h('div', { class: 'sys-states' }, states('line', t('b.share'), 'S')),
      h('div', { class: 'sys-states' }, states('quiet', t('b.ledger'), 'L')));

    const keys = spec(t('c.keys'),
      h('div', { class: 'sys-row' }, [T('key.enter'), T('key.tab'), T('key.esc'), T('key.shift'), T('key.left'), T('key.right'), 'M', 'S', '?'].map((k) => kbd(k))),
      h('div', { class: 'sys-row' }, keyHint(T('key.enter'), T('hint.release')), keyHint(T('key.tab'), T('hint.seal')), keyHint(T('key.esc'), T('hint.menu'))));

    const pills = spec(t('c.pills'),
      h('div', { class: 'sys-row' }, pill([{ strong: 'No. 142' }, ctx.fmt.date(isoToday(ctx))]), pill(['No. 142'])),
      h('div', { class: 'sys-row' }, chip(ctx.lang === 'es' ? 'Lateral' : 'Lateral'), chip(ctx.lang === 'es' ? 'Mercados' : 'Markets'), chip(T('title.black'), { solid: true })));

    const settingsSpec = spec(t('c.settings'),
      h('div', { class: 'sys-row' }, segmented({ label: 'demo', value: 'paper', options: [{ value: 'paper', label: T('set.theme.paper') }, { value: 'night', label: T('set.theme.night') }] }),
        segmented({ label: 'demo', value: 'auto', options: ['auto', 'full', 'reduced'].map((v) => ({ value: v, label: T(`set.motion.${v}`) })) })),
      h('div', { class: 'sys-row' }, toggle({ label: 'demo on', checked: true, on: T('set.on'), off: T('set.off') }), toggle({ label: 'demo off', checked: false, on: T('set.on'), off: T('set.off') })));

    const f = field({ placeholder: T('play.placeholder'), label: T('play.placeholder') });
    const fSettled = field({ placeholder: T('play.placeholder'), label: T('play.placeholder'), value: t('sample.answer') });
    fSettled.settle(true);
    const fieldSpec = spec(t('c.field'),
      h('div', { class: 'sys-field' }, f, h('p', { class: 'sys-caption' }, T('play.hint'))),
      h('div', { class: 'sys-field' }, fSettled, h('p', { class: 'sys-caption' }, `${T('hint.release')} · 60%`)));

    const noteSpec = spec(t('c.note'), note(t('note.sample')), note(T('reject.gibberish')));

    const names = ['white', 'pale', 'grey', 'dusk', 'black'].map((k) => T(`tier.${k}`));
    const pickA = sealPicker({ names, value: 2, left: 2, label: T('seal.label'), leftText: T('seal.left', { n: 2 }), noneText: T('seal.none'), onChange: () => ctx.audio.play('mark') });
    const pickB = sealPicker({ names, value: null, left: 3, label: T('seal.label'), leftText: T('seal.left', { n: 3 }), noneText: T('seal.none') });
    const pickC = sealPicker({ names, value: null, left: 0, label: T('seal.label'), leftText: T('seal.empty'), noneText: T('seal.none') });
    const pickerSpec = spec(t('c.picker'),
      h('div', { class: 'sys-pickers' }, stateCol(t('s.chosen'), pickA), stateCol(t('s.open'), pickB), stateCol(t('s.disabled'), pickC)),
      h('div', { class: 'sys-row' },
        button({ label: t('cycle.prev'), variant: 'line', key: `${T('key.shift')} ${T('key.tab')}`, onClick: () => pickA.cycle(-1) }),
        button({ label: t('cycle.next'), variant: 'line', key: T('key.tab'), onClick: () => pickA.cycle(1) })));

    const blanksSpec = spec(t('c.blanks'),
      h('div', { class: 'sys-states' },
        stateCol(t('s.unused'), sealBlanks({ left: 3, hits: 0 })),
        stateCol(t('s.hit'), sealBlanks({ left: 2, hits: 1 })),
        stateCol(t('s.miss'), sealBlanks({ left: 1, hits: 1 })),
        stateCol('0', sealBlanks({ left: 0, hits: 2 }))));

    const vGrey = verdict({ line: T('verdict.grey'), sub: T('reveal.share', { pct: ctx.fmt.pct(0.062) }), metres: ctx.fmt.metres(121) });
    const vBlack = verdict({ line: T('verdict.black'), sub: T('reveal.gem'), metres: ctx.fmt.metres(375) });
    vBlack.seal.append(flatSeal());
    const vSunday = verdict({ line: T('sunday.4'), sub: T('reveal.share', { pct: ctx.fmt.pct(0.31) }), metres: ctx.fmt.metres(400) });
    const verdictSpec = spec(t('c.verdict'),
      h('div', { class: 'sys-verdict scope-paper' }, vGrey),
      h('div', { class: 'sys-verdict scope-black' }, vBlack),
      h('div', { class: 'sys-verdict sys-verdict--sunday scope-black' }, h('span', { class: 'sys-caption' }, T('sunday.name')), vSunday));

    const distSpec = spec(t('c.dist'), distribution({
      rows: [
        { answer: t('dist.a1'), pct: ctx.fmt.pct(0.38), value: 1, tone: 0 },
        { answer: t('dist.a2'), pct: ctx.fmt.pct(0.21), value: 0.21 / 0.38, tone: 1 },
        { answer: t('dist.a3'), pct: ctx.fmt.pct(0.12), value: 0.12 / 0.38, tone: 1 },
        { answer: t('dist.a4'), pct: ctx.fmt.pct(0.06), value: 0.06 / 0.38, tone: 2 },
        { answer: t('sample.answer'), pct: ctx.fmt.pct(0.002), value: 0.02, tone: 4, me: true },
      ],
    }));

    const progressSpec = spec(t('c.progress'),
      progressRow({ tones: [1, 3, 0, 4], current: 4, label: T('play.sheet', { n: 5 }) }),
      h('p', { class: 'sys-caption' }, `${T('tone.1')}, ${T('tone.3')}, ${T('tone.0')}, ${T('tone.4')} · ${T('play.sheet', { n: 5 })}`));

    const ledgerSpec = spec(t('c.ledger'), h('div', { class: 'sys-ledger' },
      ledgerRow({ no: 1, prompt: t('sample.prompt'), answer: t('ledger.answer'), tone: 1, tier: T('tier.pale'), metres: ctx.fmt.metres(72),
        gemLabel: T('ledger.gem'), gem: t('ledger.gem'), gemNote: t('ledger.note'), said: T('ledger.said', { n: 2 }) }),
      (() => {
        const r = ledgerRow({ no: 2, prompt: t('sample.prompt'), answer: t('sample.answer'), tone: 4, tier: T('tier.black'), metres: ctx.fmt.metres(300),
          gemLabel: T('ledger.gem'), gem: t('ledger.gem'), said: T('ledger.said', { n: 2 }), open: true });
        r.more.append(h('p', { class: 'sys-caption' }, t('ledger.more')));
        return r;
      })()));

    const toastSpec = spec(t('c.toast'),
      h('div', { class: 'sys-toast-demo' }, (() => { const el = toastEl(t('toast.sample')); el.classList.add('is-in'); return el; })()),
      h('div', { class: 'sys-row' }, button({ label: t('b.toast'), variant: 'line', onClick: () => ctx.toast(t('toast.sample')) }),
        button({ label: t('b.menu'), variant: 'quiet', key: T('key.esc'), onClick: () => ctx.openMenu() })));

    const cardSpec = spec(t('c.card'), card([h('h3', { class: 'sys-h3' }, t('card.title')), h('p', { class: 'sys-p' }, t('card.body'))]));

    for (const wide of [buttons, pickerSpec, verdictSpec, ledgerSpec]) wide.classList.add('sys-spec--wide');
    return h('div', { class: 'sys-specs' },
      buttons, keys, pills, settingsSpec, fieldSpec, noteSpec, blanksSpec, pickerSpec, verdictSpec, distSpec, progressSpec, ledgerSpec, toastSpec, cardSpec);
  }

  function frameDemo() {
    const out = h('output', { class: 'sys-range-out' }, ctx.fmt.metres(lakeState.metres));
    const range = h('input', { type: 'range', class: 'sys-range', min: 0, max: 2400, step: 10, value: lakeState.metres, 'aria-label': t('frame.metres') });
    range.addEventListener('input', () => {
      lakeState.metres = Number(range.value);
      out.textContent = ctx.fmt.metres(lakeState.metres);
      ctx.frame.patch({ lake: { ...lakeState, tones: [...lakeState.tones] } });
    });
    const cycle = /** @type {Tone[]} */ ([2, 3, 1, 4, 0, 3, 2]);
    const gain = [40, 80, 120, 190, 260];
    const leave = button({ label: t('frame.leave'), variant: 'ink', onClick: () => {
      if (lakeState.tones.length >= 7) { lakeState.tones = []; lakeState.metres = 0; }
      const tone = cycle[lakeState.tones.length % cycle.length];
      lakeState.tones = [...lakeState.tones, tone];
      lakeState.metres = Math.min(2400, lakeState.metres + gain[tone]);
      range.value = String(lakeState.metres);
      out.textContent = ctx.fmt.metres(lakeState.metres);
      ctx.frame.patch({ lake: { ...lakeState, tones: [...lakeState.tones] }, status: T('play.sheet', { n: Math.min(7, lakeState.tones.length + 1) }) });
      ctx.audio.play('drop', { depth: lakeState.tones.length / 7 });
    } });
    const reset = button({ label: t('frame.reset'), variant: 'quiet', onClick: () => {
      lakeState.tones = []; lakeState.metres = 0; range.value = '0'; out.textContent = ctx.fmt.metres(0);
      ctx.frame.patch({ lake: { ...lakeState, tones: [] }, status: T('play.sheet', { n: 1 }), seals: { left: 3, hits: 0 } });
      sealSeg.setValue('a');
    } });
    const sealOpts = { a: { left: 3, hits: 0 }, b: { left: 2, hits: 1 }, c: { left: 1, hits: 1 }, d: { left: 0, hits: 2 } };
    const sealSeg = segmented({ label: t('frame.seals'), value: 'b', options: ['a', 'b', 'c', 'd'].map((k) => ({ value: k, label: t(`seals.${k}`) })), onChange: (v) => ctx.frame.patch({ seals: sealOpts[v] }) });
    const pillIn = h('input', { class: 'sys-input', type: 'text', value: `${t('pill')} · ${t('version')}`, 'aria-label': t('frame.pill') });
    pillIn.addEventListener('input', () => ctx.frame.patch({ pill: pillIn.value }));
    const statusIn = h('input', { class: 'sys-input', type: 'text', value: T('play.sheet', { n: 5 }), 'aria-label': t('frame.status') });
    statusIn.addEventListener('input', () => ctx.frame.patch({ status: statusIn.value }));

    const anatomy = h('figure', { class: 'sys-anatomy', 'aria-label': t('frame.anatomy') },
      h('div', { class: 'sys-anat-top' }, h('span', null, `${t('frame.top')} · 64`)),
      h('div', { class: 'sys-anat-stage' }, h('span', null, t('frame.stage')), h('i', { class: 'sys-anat-water' })),
      h('div', { class: 'sys-anat-bottom' }, h('span', null, `${t('frame.bottom')} · 72`)),
      h('div', { class: 'sys-anat-col' }, h('span', null, `${t('frame.col')} · 40`)));

    return h('div', { class: 'sys-frame' },
      anatomy,
      h('div', { class: 'sys-frame-controls' },
        h('label', { class: 'sys-field-row' }, h('span', { class: 'sys-label' }, t('frame.metres')), h('div', { class: 'sys-range-row' }, range, out)),
        h('div', { class: 'sys-row' }, leave, reset),
        h('div', { class: 'sys-field-row' }, h('span', { class: 'sys-label' }, t('frame.seals')), sealSeg),
        h('div', { class: 'sys-two' },
          h('label', { class: 'sys-field-row' }, h('span', { class: 'sys-label' }, t('frame.pill')), pillIn),
          h('label', { class: 'sys-field-row' }, h('span', { class: 'sys-label' }, t('frame.status')), statusIn))));
  }

  function soundBoard() {
    let depth = 0;
    const off = h('p', { class: 'sys-sound-off', hidden: ctx.settings.get().sound }, note(t('sound.off')));
    offs.push(ctx.settings.subscribe((s) => { off.hidden = s.sound; }));
    const depthOut = h('output', { class: 'sys-range-out' }, '0.00');
    const depthIn = h('input', { type: 'range', class: 'sys-range', min: 0, max: 1, step: 0.05, value: 0, 'aria-label': t('sound.depth') });
    depthIn.addEventListener('input', () => { depth = Number(depthIn.value); depthOut.textContent = depth.toFixed(2); });
    let markStep = 0;
    const board = h('div', { class: 'sys-board' }, SOUNDS.map((id) => h('button', {
      type: 'button', class: 'sys-pad', dataset: { sound: id },
      onClick: (e) => {
        const opts = { depth };
        if (id === 'mark') { opts.step = markStep; markStep = (markStep + 1) % 4; }
        if (id === 'brush') opts.duration = 900;
        ctx.audio.play(id, opts);
        const pad = /** @type {HTMLElement} */ (e.currentTarget);
        pad.classList.remove('is-hit'); void pad.offsetWidth; pad.classList.add('is-hit');
      },
    }, h('span', { class: 'sys-pad-id' }, id), h('span', { class: 'sys-pad-when' }, t(`snd.${id}`)), h('i', { class: 'sys-pad-wave', 'aria-hidden': 'true' }))));
    return h('div', null, off, board,
      h('label', { class: 'sys-field-row sys-gap' }, h('span', { class: 'sys-label' }, t('sound.depth')), h('div', { class: 'sys-range-row' }, depthIn, depthOut)));
  }

  function rules() {
    return h('div', { class: 'sys-rules' },
      h('div', { class: 'sys-rules-col' }, h('h3', { class: 'sys-h4' }, t('do')), h('ul', null, [1, 2, 3, 4, 5, 6].map((n) => h('li', null, t(`do${n}`))))),
      h('div', { class: 'sys-rules-col sys-rules-col--dont' }, h('h3', { class: 'sys-h4' }, t('dont')), h('ul', null, [1, 2, 3, 4, 5, 6].map((n) => h('li', null, t(`dont${n}`))))));
  }

  /** The hero: the master stroke painting itself, flat ink, through a mask along the centreline. */
  function paintedSwan() {
    const id = `sys-draw-${Math.random().toString(36).slice(2, 8)}`;
    const maskPath = h('path', { class: 'sys-draw-path', d: CL, pathLength: '1' });
    const svg = h('svg', { class: 'sys-swan', viewBox: VIEWBOX, focusable: 'false' },
      h('defs', null, h('mask', { id, maskUnits: 'userSpaceOnUse', x: '0', y: '60', width: '1000', height: '460' }, maskPath)),
      h('path', { d: POLY, fill: 'currentColor', mask: `url(#${id})` }),
      h('circle', { class: 'sys-swan-eye', cx: 304, cy: 133, r: 3.6, fill: 'currentColor' }));
    function replay() {
      svg.classList.remove('is-drawn', 'is-drawing');
      void svg.getBoundingClientRect();
      if (reduced()) { svg.classList.add('is-drawn'); return; }
      svg.classList.add('is-drawing');
    }
    requestAnimationFrame(replay);
    return { el: svg, replay };
  }

  /** A flat stand-in for the pressed seal (the real one is ink.sealStamp). */
  function flatSeal() {
    return h('span', { class: 'sys-seal', 'aria-hidden': 'true' }, swanMark({ variant: 'mark' }));
  }

  return {
    unmount() {
      offs.forEach((f) => f());
      mo.disconnect(); ro.disconnect(); io.disconnect();
    },
    onKey(e) {
      // nothing special: the page scrolls with the usual keys; the menu and shortcuts stay global
      return false;
    },
  };
}

function isoToday(ctx) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ctx.now());
}

/** rgb(11, 11, 12) -> #0B0B0C; keeps alpha colours readable. */
function normaliseColour(v) {
  const s = v.trim();
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (!m) return s.toUpperCase().startsWith('#') ? s.toUpperCase() : s;
  const [r, g, b, a] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  const hex = '#' + [r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  return a !== undefined && a < 1 ? `${hex} ${Math.round(a * 100)}%` : hex;
}
