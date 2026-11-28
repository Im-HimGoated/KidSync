const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const mobile = path.resolve(__dirname, '../mobile');
function dependency(name) {
  const folder = fs.readdirSync(path.join(mobile, 'node_modules/.pnpm')).find(value => value.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(mobile, 'node_modules/.pnpm', folder, 'node_modules', name));
}
const babel = dependency('@babel/core');
const React = require(path.join(mobile, 'node_modules/react'));
const theme = require('../mobile/src/ui/theme').createTheme({ mode: 'dark' });
const load = Module._load;
Module._load = function (request, parent) {
  if (!parent?.filename?.startsWith(path.join(mobile, 'src/calendar'))) return load.apply(this, arguments);
  if (request === 'react') return { ...React, useMemo: fn => fn() };
  if (request === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', StyleSheet: { create: value => value }, Platform: { select: () => ({}) } };
  if (request === 'lucide-react-native') return new Proxy({}, { get: (_v, key) => key === '__esModule' ? false : String(key) });
  if (request === '../ui/AppearanceContext') return { useAppearance: () => theme };
  if (request === './ui') return { personColor: () => theme.palettes.blue, Button: 'Button', Field: 'Field' };
  return load.apply(this, arguments);
};
function compile(relative, extra) {
  const filename = path.join(mobile, 'src/calendar', relative), compiled = new Module(filename, module);
  compiled.filename = filename; compiled.paths = Module._nodeModulePaths(path.dirname(filename));
  compiled._compile(babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, babelrc: false, configFile: false,
    plugins: [[dependency('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], dependency('@babel/plugin-transform-modules-commonjs')] }).code + extra, filename);
  return compiled.exports;
}
let EventBlock, FormChoices;
try {
  EventBlock = compile('CalendarViews.js', '\nexports.__EventBlock = EventBlock;').__EventBlock;
  FormChoices = compile('ActivityEditor.js', '\nexports.__FormChoices = FormChoices;').__FormChoices;
} finally { Module._load = load; }
function find(tree, type) {
  if (!tree || typeof tree !== 'object') return [];
  return [...(tree.type === type ? [tree] : []), ...[tree.props?.children].flat(Infinity).flatMap(child => find(child, type))];
}
const event = { id: 'soccer', title: 'Soccer practice', child: 'Maya', startDate: '2026-12-14', start: '16:00', end: '17:00', recurrence: 'none' };
const t = { family: 'Family', activity: 'Activity', details: 'Open details', overlap: count => `${count} more` };
function block(patch = {}) { return EventBlock({ event, date: new Date(2026, 11, 14), kids: [], language: 'en', t, time: '4 PM', style: { width: 94, height: 60 }, ...patch }); }
test('hour-long week events allow two title lines without losing the time or event details action', () => {
  let opened;
  const tree = block({ onEvent: selected => { opened = selected; } });
  const texts = find(tree, 'Text');
  assert.equal(texts[0].props.numberOfLines, 2);
  assert.ok(texts.some(node => node.props.children === '4 PM'));
  assert.match(tree.props.accessibilityLabel, /Soccer practice/);
  tree.props.onPress(); assert.equal(opened, event);
});
test('short and overlapping events keep their compact title and full accessible label', () => {
  for (const patch of [{ style: { width: 94, height: 36 } }, { narrow: true }, { overlapCount: 2 }]) {
    const tree = block(patch);
    assert.equal(find(tree, 'Text')[0].props.numberOfLines, 1);
    assert.match(tree.props.accessibilityLabel, /Soccer practice/);
  }
});
test('all five shortcuts wrap into flexible touch-sized cells and Bedtime remains selectable', () => {
  let selected;
  const options = ['School', 'Sports', 'Trip', 'Bedtime', 'Chores'].map(label => ({ value: label.toLowerCase(), label }));
  const tree = FormChoices({ label: 'Event shortcuts', options, wrap: true, onChange: value => { selected = value; } });
  assert.equal(find(tree, 'ScrollView').length, 0);
  assert.ok(find(tree, 'View').some(view => view.props.style?.flexWrap === 'wrap'));
  const choices = find(tree, 'Pressable'); assert.equal(choices.length, 5);
  const bedtime = choices.find(button => button.props.accessibilityLabel.endsWith('Bedtime'));
  bedtime.props.onPress(); assert.equal(selected, 'bedtime');
  const styles = bedtime.props.style({ pressed: false }).filter(Boolean);
  assert.ok(styles.some(style => style.minHeight === 44));
  assert.ok(styles.some(style => style.flexBasis === '45%' && style.maxWidth === '100%'));
});
test('other choice rows keep their horizontal scrolling and disabled state', () => {
  const tree = FormChoices({ label: 'Who', options: [{ value: 'family', label: 'Everyone' }], disabled: true, onChange() {} });
  assert.equal(find(tree, 'ScrollView')[0].props.horizontal, true);
  assert.equal(find(tree, 'Pressable')[0].props.disabled, true);
});
