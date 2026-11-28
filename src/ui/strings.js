// @ts-check
// Common strings, EN and ES, and the t() implementation. Wording follows GAME_DESIGN 3.3, 4 and 6.1.
// Screens keep their own tables beside them ({ en: {...}, es: {...} }) and pass them as the third
// argument of ctx.t, or bind one with withTable(ctx, table).
/** @typedef {import('../types').Lang} Lang */
/** @typedef {import('../types').TierId} TierId */
/** @typedef {import('../types').Tone} Tone */
/** @typedef {import('../types').Mode} Mode */
/** @typedef {{ en: Record<string, string>, es: Record<string, string> }} StringTable */

export { createFmt, madridISO, parseISO, weekdayOf, formatInt } from './fmt.js';

/** @type {StringTable} */
export const STRINGS = {
  en: {
    'brand': 'Black Swan',
    'tagline': 'Think like no one else.',

    'today.headline': 'Seven prompts. Same for everyone.',
    'today.lead': 'The rarer your answer, the further you drift and the darker your swan. About four minutes.',
    'today.cta': 'Begin',
    'today.done': 'You drifted {m} today. Come back tomorrow.',

    'play.placeholder': 'Your answer',
    'play.hint': 'One answer. No take-backs.',
    'play.sheet': 'Sheet {n} of 7',

    'seal.label': 'Seal your call',
    'seal.left': '{n} seals left',
    'seal.left.one': '1 seal left',
    'seal.none': 'No call',
    'seal.empty': 'No seals left',
    'seal.hit': 'Sealed. A quarter more.',
    'seal.miss': 'The seal smudged.',

    'reveal.share': '{pct} of the flock said the same.',
    'reveal.count': '{n} of 1,000',
    'reveal.only': 'Nobody else on the lake said this.',
    'reveal.uncharted': 'The flock never said it. Counted as grey, unconfirmed.',
    'reveal.trap': 'Too clever.',
    'reveal.gem': "That was today's black swan.",
    'reveal.next': 'Next sheet',

    'reject.empty': 'Nothing to release.',
    'reject.gibberish': "That isn't a word the lake knows.",
    'reject.echo': "That's the question, not an answer.",
    'reject.too-long': 'Shorter. One answer.',
    'reject.listed': 'Not that one.',
    'reject.offensive': 'Not on this lake.',
    'miss': 'Time dried up.',

    'summary.drifted': 'You drifted',
    'summary.from': 'from the flock.',
    'summary.percentile': 'Further out than {n}% of the flock.',
    'summary.next': 'Next sheet in {time}',

    'ledger.title': 'The ledger',
    'ledger.gem': 'The black swan was',
    'ledger.said': '{n} of 1,000 said it',

    'about.flock': 'The flock is 1,000 simulated minds. They answered every prompt before you did.',

    // tiers (names) and the five inks
    'tier.white': 'White', 'tier.pale': 'Pale', 'tier.grey': 'Grey', 'tier.dusk': 'Dusk',
    'tier.black': 'Black', 'tier.only': 'Only one', 'tier.uncharted': 'Uncharted', 'tier.off': 'Off the lake',
    'tone.0': 'Clear', 'tone.1': 'Pale', 'tone.2': 'Grey', 'tone.3': 'Dusk', 'tone.4': 'Black',

    // verdict lines, daily
    'verdict.white': 'Safe in the flock.', 'verdict.pale': 'Close to the flock.', 'verdict.grey': 'Drifting away.',
    'verdict.dusk': 'Few saw it.', 'verdict.black': 'Black swan.', 'verdict.only': 'Only one.',
    'verdict.uncharted': 'Uncharted water.', 'verdict.off': "That one doesn't swim.", 'verdict.trap': 'Too clever.',
    // verdict lines, White Swan Sunday (by tone, 4 is closest to the flock)
    'sunday.4': 'Heart of the flock.', 'sunday.3': 'In formation.', 'sunday.2': 'On the edge.',
    'sunday.1': 'Straggler.', 'sunday.0': 'Alone out there.',
    'sunday.name': 'White Swan Sunday',

    // day titles
    'title.white': 'White swan', 'title.pale': 'Pale swan', 'title.grey': 'Grey swan',
    'title.dusk': 'Dusk swan', 'title.black': 'Black swan',

    // keys
    'key.enter': 'Enter', 'key.esc': 'Esc', 'key.tab': 'Tab', 'key.shift': 'Shift', 'key.space': 'Space',
    'key.left': '←', 'key.right': '→', 'key.up': '↑', 'key.down': '↓',
    // key hint labels (lower case, they read after the key: "Enter release")
    'hint.begin': 'begin', 'hint.resume': 'resume', 'hint.release': 'release', 'hint.seal': 'seal',
    'hint.skip': 'skip', 'hint.next': 'next sheet', 'hint.menu': 'menu', 'hint.sound': 'sound',
    'hint.how': 'how it works', 'hint.share': 'share', 'hint.save': 'save painting', 'hint.duel': 'duel link',
    'hint.ledger': 'ledger', 'hint.move': 'move', 'hint.open': 'open', 'hint.close': 'close',
    'hint.expand': 'expand', 'hint.play': 'play', 'hint.back': 'back',

    // menu
    'menu.title': 'Menu', 'menu.today': 'Today', 'menu.scroll': 'The scroll', 'menu.archive': 'Archive',
    'menu.how': 'How it works', 'menu.settings': 'Settings', 'menu.about': 'About the flock',
    'menu.close': 'Close', 'menu.language': 'Language', 'menu.theme': 'Theme',

    // frame
    'frame.home': 'Black Swan, back to today',
    'frame.menu': 'Menu',
    'frame.sound': 'Sound',
    'frame.sound.on': 'Sound on.',
    'frame.sound.off': 'Sound off.',
    'frame.seals': '{left} of 3 seals left, {hits} pressed',
    'frame.lake': '{m} from the flock',
    'frame.flock': 'flock',
    'frame.keys': 'Keys',

    // settings vocabulary
    'set.theme.paper': 'Paper', 'set.theme.night': 'Night',
    'set.motion': 'Motion', 'set.motion.auto': 'Auto', 'set.motion.full': 'Full', 'set.motion.reduced': 'Reduced',
    'set.mode': 'Mode', 'set.mode.black': 'Daily', 'set.mode.white': 'Sunday',
    'set.seal': 'Seal', 'set.seal.vermilion': 'Vermilion', 'set.seal.mono': 'Ink',
    'set.sound': 'Sound', 'set.timer': 'Drying line',
    'set.on': 'On', 'set.off': 'Off',
    'lang.en': 'English', 'lang.es': 'Español',

    // not painted yet
    'notyet.title': 'Not painted yet.',
    'notyet.body': 'This sheet of the scroll is still blank. The ink is being ground.',
    'notyet.lost': 'There is no sheet here.',
    'notyet.lostBody': 'The scroll does not reach this far.',
    'notyet.back': 'Back to today',
    'notyet.system': 'Open the design system',
  },
  es: {
    'brand': 'Black Swan',
    'tagline': 'Piensa como nadie.',

    'today.headline': 'Siete preguntas. Las mismas para todos.',
    'today.lead': 'Cuanto más rara tu respuesta, más te alejas y más se oscurece tu cisne. Unos cuatro minutos.',
    'today.cta': 'Empezar',
    'today.done': 'Hoy te alejaste {m}. Vuelve mañana.',

    'play.placeholder': 'Tu respuesta',
    'play.hint': 'Una respuesta. Sin vuelta atrás.',
    'play.sheet': 'Hoja {n} de 7',

    'seal.label': 'Sella tu apuesta',
    'seal.left': 'Quedan {n} sellos',
    'seal.left.one': 'Queda 1 sello',
    'seal.none': 'Sin apuesta',
    'seal.empty': 'No quedan sellos',
    'seal.hit': 'Sellado. Un cuarto más.',
    'seal.miss': 'El sello se corrió.',

    'reveal.share': 'El {pct} de la bandada dijo lo mismo.',
    'reveal.count': '{n} de 1.000',
    'reveal.only': 'Nadie más en el lago dijo esto.',
    'reveal.uncharted': 'La bandada no lo dijo. Cuenta como gris, sin confirmar.',
    'reveal.trap': 'Demasiado listo.',
    'reveal.gem': 'Ese era el cisne negro de hoy.',
    'reveal.next': 'Siguiente hoja',

    'reject.empty': 'Nada que soltar.',
    'reject.gibberish': 'El lago no conoce esa palabra.',
    'reject.echo': 'Esa es la pregunta, no una respuesta.',
    'reject.too-long': 'Más corto. Una respuesta.',
    'reject.listed': 'Esa no.',
    'reject.offensive': 'Eso no cabe en este lago.',
    'miss': 'Se secó la tinta.',

    'summary.drifted': 'Te alejaste',
    'summary.from': 'de la bandada.',
    'summary.percentile': 'Más lejos que el {n}% de la bandada.',
    'summary.next': 'Próxima hoja en {time}',

    'ledger.title': 'El registro',
    'ledger.gem': 'El cisne negro era',
    'ledger.said': '{n} de 1.000 lo dijeron',

    'about.flock': 'La bandada son 1.000 mentes simuladas. Respondieron a cada pregunta antes que tú.',

    'tier.white': 'Blanco', 'tier.pale': 'Pálido', 'tier.grey': 'Gris', 'tier.dusk': 'Ocaso',
    'tier.black': 'Negro', 'tier.only': 'Único', 'tier.uncharted': 'Sin cartografiar', 'tier.off': 'Fuera del lago',
    'tone.0': 'Clara', 'tone.1': 'Pálida', 'tone.2': 'Gris', 'tone.3': 'Ocaso', 'tone.4': 'Negra',

    'verdict.white': 'A salvo en la bandada.', 'verdict.pale': 'Cerca de la bandada.', 'verdict.grey': 'A la deriva.',
    'verdict.dusk': 'Pocos lo vieron.', 'verdict.black': 'Cisne negro.', 'verdict.only': 'Solo tú.',
    'verdict.uncharted': 'Aguas sin cartografiar.', 'verdict.off': 'Ese no nada.', 'verdict.trap': 'Demasiado listo.',
    'sunday.4': 'En el corazón de la bandada.', 'sunday.3': 'En formación.', 'sunday.2': 'En el borde.',
    'sunday.1': 'Rezagado.', 'sunday.0': 'Solo ahí fuera.',
    'sunday.name': 'Domingo de cisne blanco',

    'title.white': 'Cisne blanco', 'title.pale': 'Cisne pálido', 'title.grey': 'Cisne gris',
    'title.dusk': 'Cisne del ocaso', 'title.black': 'Cisne negro',

    'key.enter': 'Intro', 'key.esc': 'Esc', 'key.tab': 'Tab', 'key.shift': 'Mayús', 'key.space': 'Espacio',
    'key.left': '←', 'key.right': '→', 'key.up': '↑', 'key.down': '↓',
    'hint.begin': 'empezar', 'hint.resume': 'seguir', 'hint.release': 'soltar', 'hint.seal': 'sellar',
    'hint.skip': 'saltar', 'hint.next': 'siguiente hoja', 'hint.menu': 'menú', 'hint.sound': 'sonido',
    'hint.how': 'cómo funciona', 'hint.share': 'compartir', 'hint.save': 'guardar pintura', 'hint.duel': 'enlace de duelo',
    'hint.ledger': 'registro', 'hint.move': 'moverse', 'hint.open': 'abrir', 'hint.close': 'cerrar',
    'hint.expand': 'desplegar', 'hint.play': 'jugar', 'hint.back': 'volver',

    'menu.title': 'Menú', 'menu.today': 'Hoy', 'menu.scroll': 'El pergamino', 'menu.archive': 'Archivo',
    'menu.how': 'Cómo funciona', 'menu.settings': 'Ajustes', 'menu.about': 'Sobre la bandada',
    'menu.close': 'Cerrar', 'menu.language': 'Idioma', 'menu.theme': 'Tema',

    'frame.home': 'Black Swan, volver a hoy',
    'frame.menu': 'Menú',
    'frame.sound': 'Sonido',
    'frame.sound.on': 'Sonido activado.',
    'frame.sound.off': 'Sonido desactivado.',
    'frame.seals': 'Quedan {left} de 3 sellos, {hits} estampados',
    'frame.lake': 'A {m} de la bandada',
    'frame.flock': 'bandada',
    'frame.keys': 'Teclas',

    'set.theme.paper': 'Papel', 'set.theme.night': 'Noche',
    'set.motion': 'Movimiento', 'set.motion.auto': 'Auto', 'set.motion.full': 'Completo', 'set.motion.reduced': 'Reducido',
    'set.mode': 'Modo', 'set.mode.black': 'Diario', 'set.mode.white': 'Domingo',
    'set.seal': 'Sello', 'set.seal.vermilion': 'Bermellón', 'set.seal.mono': 'Tinta',
    'set.sound': 'Sonido', 'set.timer': 'Línea que se seca',
    'set.on': 'Sí', 'set.off': 'No',
    'lang.en': 'English', 'lang.es': 'Español',

    'notyet.title': 'Aún sin pintar.',
    'notyet.body': 'Esta hoja del pergamino sigue en blanco. La tinta aún se está moliendo.',
    'notyet.lost': 'Aquí no hay ninguna hoja.',
    'notyet.lostBody': 'El pergamino no llega tan lejos.',
    'notyet.back': 'Volver a hoy',
    'notyet.system': 'Abrir el sistema de diseño',
  },
};

/**
 * Translate a key. Looks in the screen table first, then the common strings, then English.
 * Unknown keys come back as the key itself, so a gap is visible but never breaks the page.
 * @param {Lang} lang
 * @param {string} key
 * @param {Record<string, string | number>} [vars] replaces {name} placeholders
 * @param {Partial<StringTable>} [table] a screen's own table
 */
export function translate(lang, key, vars, table) {
  const l = lang === 'es' ? 'es' : 'en';
  let s = table?.[l]?.[key] ?? STRINGS[l][key] ?? table?.en?.[key] ?? STRINGS.en[key];
  if (s === undefined) return key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
  return s;
}

/**
 * Bind a screen's table to the context: const t = withTable(ctx, table); t('my.key', { n: 3 }).
 * @param {{ lang: Lang }} ctx
 * @param {Partial<StringTable>} table
 */
export function withTable(ctx, table) {
  return (key, vars) => translate(ctx.lang, key, vars, table);
}

/**
 * The key of the verdict line for a judged answer.
 * Daily: by tier (trap replaces the line). Sunday: by tone (closeness), off and uncharted keep theirs.
 * @param {{ tier: TierId, tone: Tone, trap?: boolean }} v
 * @param {Mode} mode
 */
export function verdictKey(v, mode) {
  if (v.tier === 'off') return 'verdict.off';
  if (v.trap) return 'verdict.trap';
  if (mode === 'white' && v.tier !== 'uncharted') return `sunday.${v.tone}`;
  return `verdict.${v.tier}`;
}

/** The key of a tier name. @param {TierId} tier */
export const tierKey = (tier) => `tier.${tier}`;
