const assert = require('node:assert/strict');
const { test } = require('node:test');
const { activityPalette } = require('../mobile/src/calendar/activity-colors');
const options = require('../mobile/src/calendar/event-options');
const theme = require('../mobile/src/ui/theme');

function luminance(hex) {
  return hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}
function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

test('automatic colors distinguish common activity names in light and dark appearance', () => {
  for (const mode of ['light', 'dark']) {
    const { palettes } = theme.createTheme({ mode });
    const colors = ['School', 'Soccer', 'Piano'].map(title => activityPalette({ title }, palettes));
    assert.equal(new Set(colors.map(palette => palette.soft)).size, 3, mode);
    for (const palette of colors) assert(contrast(palette.ink, palette.soft) >= 4.5, mode);
  }
});

test('automatic colors normalize case, spacing, and compatibility Unicode', () => {
  const palettes = theme.lightPalettes;
  for (const titles of [
    ['Piano', ' piano ', 'ＰＩＡＮＯ'],
    ['After school', '  AFTER\t SCHOOL\n', 'Ａｆｔｅｒ　ｓｃｈｏｏｌ'],
    ['钢琴课', '  钢琴课  '],
  ]) {
    const expected = activityPalette({ title: titles[0] }, palettes);
    for (const title of titles) assert.equal(activityPalette({ title }, palettes), expected, title);
  }
});

test('a recurring activity keeps its color across dates, children, order, and appearance', () => {
  const original = { id: 'piano', title: 'Piano', child: 'Sam', recurrence: 'weekly', startDate: '2026-11-28' };
  for (const palettes of [theme.lightPalettes, theme.darkPalettes]) {
    const expected = activityPalette(original, palettes);
    const changed = { ...original, id: 'other-id', child: 'Alex', startDate: '2027-01-02', occurrenceDate: '2027-01-09' };
    assert.equal(activityPalette(changed, palettes), expected);
    for (const title of ['Soccer', 'School', '钢琴课']) activityPalette({ title }, palettes);
    assert.equal(activityPalette(original, palettes), expected);
  }
  const light = activityPalette(original, theme.lightPalettes), dark = activityPalette(original, theme.darkPalettes);
  const identity = Object.keys(theme.lightPalettes).find(key => theme.lightPalettes[key] === light);
  assert.equal(dark, theme.darkPalettes[identity]);
});

test('saved explicit colors override style and automatic choices with AA event text in both modes', () => {
  for (const id of options.colorIds.filter(value => value !== 'default')) {
    const event = { title: 'Piano', color: id, style: 'blue' };
    const light = activityPalette(event, theme.lightPalettes), dark = activityPalette(event, theme.darkPalettes);
    assert.deepEqual(light, options.paletteFor(id), id);
    assert.notDeepEqual(dark, light, `${id} has a dark palette`);
    for (const [mode, palette] of [['light', light], ['dark', dark]]) {
      for (const value of Object.values(palette)) assert.match(value, /^#[\da-f]{6}$/i, `${id}/${mode}`);
      assert(contrast(palette.ink, palette.soft) >= 4.5, `${id}/${mode}`);
    }
  }
});

test('built-in holidays remain green and valid explicit styles retain their palette', () => {
  for (const palettes of [theme.lightPalettes, theme.darkPalettes]) {
    assert.equal(activityPalette({ title: 'Holiday', isBuiltInHoliday: true, color: 'red', style: 'purple' }, palettes), palettes.green);
    for (const style of Object.keys(palettes)) {
      assert.equal(activityPalette({ title: 'Piano', color: 'default', style }, palettes), palettes[style], style);
    }
    const automatic = activityPalette({ title: 'Piano' }, palettes);
    for (const style of ['default', 'child', 'invalid', 'toString', '__proto__']) {
      assert.equal(activityPalette({ title: 'Piano', style }, palettes), automatic, style);
    }
    assert.equal(activityPalette({ title: 'Piano', color: 'unknown' }, palettes), automatic);
  }
});

test('child identity lookups and missing titles fall back to the caller without invented colors', () => {
  for (const value of [undefined, null, {}, { child: 'Sam' }, { child: 'Sam', title: '' },
    { title: ' \t\n　' }, { title: 123 }, { title: {}, style: 'child' }]) {
    assert.equal(activityPalette(value, theme.lightPalettes), null);
    assert.equal(activityPalette(value, theme.darkPalettes), null);
  }
});

test('palette resolution never changes events or shared palette definitions', () => {
  const event = Object.freeze({ title: 'Piano', color: 'default', style: 'child', child: 'Sam', recurrence: 'weekly' });
  const explicit = Object.freeze({ ...event, color: 'red' });
  const before = JSON.stringify({ event, explicit, light: theme.lightPalettes, dark: theme.darkPalettes, colors: options.colors });
  activityPalette(event, theme.lightPalettes);
  activityPalette(event, theme.darkPalettes);
  activityPalette(explicit, theme.lightPalettes);
  activityPalette(explicit, theme.darkPalettes);
  assert.equal(JSON.stringify({ event, explicit, light: theme.lightPalettes, dark: theme.darkPalettes, colors: options.colors }), before);
});
