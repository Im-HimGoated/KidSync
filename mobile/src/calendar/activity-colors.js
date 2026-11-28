const theme = require('../ui/theme');
const eventOptions = require('./event-options');

const automaticIds = Object.freeze(['blue', 'green', 'coral', 'gold', 'purple', 'pink']);
// Keep saved color names while using readable event fills in dark appearance.
const darkExplicit = Object.freeze({
  red: Object.freeze({ line: '#F08E85', soft: '#4A2D2B', ink: '#FFD5D0' }),
  yellow: theme.darkPalettes.yellow,
  purple: theme.darkPalettes.purple,
  coral: theme.darkPalettes.coral,
  green: theme.darkPalettes.green,
  orange: Object.freeze({ line: '#F1A180', soft: '#4A3228', ink: '#FFD9C6' }),
  teal: Object.freeze({ line: '#76C5B9', soft: '#243E39', ink: '#BCEBE3' }),
  gray: Object.freeze({ line: '#A5AEBB', soft: '#343B43', ink: '#DBE2EC' }),
  indigo: Object.freeze({ line: '#A5B2EA', soft: '#30364C', ink: '#D6DDFF' }),
  cyan: Object.freeze({ line: '#7AC6E8', soft: '#253E49', ink: '#C4EAFC' }),
  brown: Object.freeze({ line: '#CBA47B', soft: '#40362B', ink: '#ECD7BD' }),
});

/** Resolve display colors without changing event metadata or child palettes. */
function activityPalette(event, currentPalettes = theme.lightPalettes) {
  const palettes = currentPalettes || theme.lightPalettes;
  if (event?.isBuiltInHoliday) return palettes.green || null;
  const explicit = eventOptions.paletteFor(event?.color);
  if (explicit) return palettes === theme.darkPalettes ? darkExplicit[event.color] : explicit;
  if (typeof event?.style === 'string' && event.style !== 'default' && Object.hasOwn(palettes, event.style)) {
    return palettes[event.style];
  }
  const title = typeof event?.title === 'string'
    ? event.title.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ') : '';
  if (!title) return null;
  let hash = 0;
  for (const character of title) hash = (Math.imul(hash, 31) + character.codePointAt(0)) >>> 0;
  return palettes[automaticIds[hash % automaticIds.length]] || null;
}

module.exports = { activityPalette };
