const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Exercise the real editor's change/submit handlers with a small hook host. This
// checks retry identity without native I/O or a network/account fixture.
const root = path.resolve(__dirname, '..'), mobile = path.join(root, 'mobile');
const modulesRoot = path.join(mobile, 'node_modules/.pnpm');
function dependency(name) {
  const prefix = name.replace('/', '+') + '@';
  const folder = fs.readdirSync(modulesRoot).find(value => value.startsWith(prefix));
  if (!folder) throw Error(`Missing installed test dependency: ${name}`);
  return require(path.join(modulesRoot, folder, 'node_modules', name));
}
const babel = dependency('@babel/core'), jsx = dependency('@babel/plugin-transform-react-jsx');
const commonjs = dependency('@babel/plugin-transform-modules-commonjs');
const React = require(path.join(mobile, 'node_modules/react'));
const theme = require('../mobile/src/ui/theme');
let host;
function useState(initial) {
  const index = host.cursor++, owner = host;
  if (!owner.cells[index]) owner.cells[index] = { value: typeof initial === 'function' ? initial() : initial };
  const cell = owner.cells[index];
  return [cell.value, value => { cell.value = typeof value === 'function' ? value(cell.value) : value; }];
}
function useRef(initial) {
  const index = host.cursor++;
  if (!host.cells[index]) host.cells[index] = { current: initial };
  return host.cells[index];
}
const hooks = { ...React, useState, useRef, useEffect() { host.cursor++; }, useMemo(factory) { host.cursor++; return factory(); } };
const load = Module._load;
Module._load = function (request, parent) {
  if (request === 'react') return hooks;
  if (request === 'react-native') return { Keyboard: { dismiss() {} }, useWindowDimensions: () => ({ width: 390, height: 844 }), View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Switch: 'Switch', StyleSheet: { create: value => value } };
  if (request === 'lucide-react-native') return new Proxy({}, { get: (_object, key) => key === '__esModule' ? false : String(key) });
  if (request === './ui' && parent?.filename.endsWith('/calendar/ActivityEditor.js')) return { Button: 'Button', Field: 'Field' };
  if (request === '../ui/AppearanceContext') return { useAppearance: () => theme.createTheme({ mode: 'light' }) };
  return load.apply(this, arguments);
};
const filename = path.join(mobile, 'src/calendar/ActivityEditor.js');
const editorModule = new Module(filename, module); editorModule.filename = filename; editorModule.paths = Module._nodeModulePaths(path.dirname(filename));
const source = babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, babelrc: false, configFile: false,
  plugins: [[jsx, { runtime: 'automatic' }], commonjs] }).code;
editorModule._compile(source, filename);
const ActivityEditor = editorModule.exports.ActivityEditor;
function find(element, predicate) {
  if (!element || typeof element !== 'object') return null;
  if (predicate(element)) return element;
  for (const child of [element.props?.children].flat(Infinity)) { const match = find(child, predicate); if (match) return match; }
  return null;
}
function mount(props) {
  const state = { cursor: 0, cells: [] };
  const body = ActivityEditor({ date: '2026-10-30', ...props });
  let currentProps = body.props;
  function render(nextProps) { if (nextProps) currentProps = { ...currentProps, ...nextProps }; host = state; state.cursor = 0; return body.type(currentProps); }
  return { render, changeTitle(value) { find(render(), element => element.type === 'Field' && element.props.label === 'Activity title').props.onChangeText(value); },
    field(label) { return find(render(), element => element.type === 'Field' && element.props.label === label).props.value; },
    save() {
      for (let i = 0; i < 4; i++) {
        const tree = render();
        const save = find(tree, node => node.type === 'Button' && node.props.children === 'Save activity');
        if (save) return save.props.onPress();
        const progress = find(tree, node => node.props?.accessibilityRole === 'progressbar').props.accessibilityValue.now;
        find(tree, node => node.type === 'Button' && node.props.children === 'Next').props.onPress();
        if (find(render(), node => node.props?.accessibilityRole === 'progressbar').props.accessibilityValue.now === progress) return;
      }
    } };
}

test('new editor retains its first valid ID across a lost response and subsequent draft edits', async () => {
  const submitted = [];
  const editor = mount({ onSave: async event => { submitted.push(event); throw new TypeError('Lost response'); } });
  editor.changeTitle('School pickup'); await editor.save(); await editor.save();
  editor.changeTitle('School pickup at north gate'); await editor.save();
  assert.equal(submitted.length, 3);
  assert.ok(submitted[0].id);
  assert.equal(submitted[1].id, submitted[0].id); assert.equal(submitted[2].id, submitted[0].id);
  assert.equal(submitted[2].title, 'School pickup at north gate');
});

test('a new mounted draft gets its own identity while existing event IDs stay unchanged', async () => {
  const submitted = [], onSave = async event => { submitted.push(event); return false; };
  const first = mount({ onSave }); first.changeTitle('First'); await first.save();
  const second = mount({ onSave }); second.changeTitle('Second'); await second.save();
  assert.notEqual(submitted[0].id, submitted[1].id);
  const existing = { id: 17, title: 'Existing', startDate: '2026-10-30', start: '08:00', end: '09:00', recurrence: 'none' };
  const edit = mount({ event: existing, onSave }); edit.changeTitle('Updated'); await edit.save(); await edit.save();
  assert.equal(submitted[2].id, 17); assert.equal(submitted[3].id, 17); assert.equal(existing.title, 'Existing');
});

test('validation failures do not submit or reserve an invalid event before the valid retry', async () => {
  const submitted = [], editor = mount({ onSave: async event => { submitted.push(event); return false; } });
  await editor.save(); assert.equal(submitted.length, 0);
  editor.changeTitle('Valid plan'); await editor.save(); await editor.save();
  assert.equal(submitted.length, 2); assert.equal(submitted[0].id, submitted[1].id);
});

test('a proposed window seeds only a new form and saves as a new activity after explicit submission', async () => {
  const submitted = [], seed = { startDate: '2026-11-07', endDate: '', start: '18:30', end: '19:15',
    id: 'not-an-existing-event', title: 'Do not prefill metadata', recurrence: 'weekly' };
  const before = structuredClone(seed);
  const editor = mount({ initialDraft: seed, preferences: { hours: 'morning', reminders: '10' },
    onSave: async (event, options) => { submitted.push({ event, options }); return false; } });
  assert.equal(editor.field('Start date'), '2026-11-07'); assert.equal(editor.field('End date (optional)'), '');
  assert.equal(editor.field('Starts'), '18:30'); assert.equal(editor.field('Ends'), '19:15');
  assert.equal(editor.field('Activity title'), ''); assert.deepEqual(submitted, []);
  editor.changeTitle('Chosen window'); await editor.save();
  assert.equal(submitted.length, 1); assert.equal(submitted[0].options.original, null);
  assert.equal(submitted[0].event.startDate, '2026-11-07'); assert.equal(submitted[0].event.start, '18:30'); assert.equal(submitted[0].event.end, '19:15');
  assert.equal(submitted[0].event.recurrence, 'none'); assert.equal(submitted[0].event.reminderMinutes, 10);
  assert.notEqual(submitted[0].event.id, seed.id); assert.deepEqual(seed, before);
});

test('existing event details ignore proposed-window seeds', async () => {
  const existing = { id: 17, title: 'Existing', startDate: '2026-11-08', start: '01:30', end: '02:30', recurrence: 'none' };
  const submitted = [];
  const editor = mount({ event: existing, initialDraft: { startDate: '2026-11-09', endDate: '2026-11-10', start: '18:30', end: '19:15' },
    onSave: async (event, options) => { submitted.push({ event, options }); return false; } });
  assert.equal(editor.field('Start date'), '2026-11-08'); assert.equal(editor.field('End date (optional)'), '');
  assert.equal(editor.field('Starts'), '01:30'); assert.equal(editor.field('Ends'), '02:30');
  assert.deepEqual(submitted, []); await editor.save();
  assert.equal(submitted[0].options.original, existing); assert.equal(submitted[0].event.id, 17);
  assert.equal(submitted[0].event.startDate, '2026-11-08'); assert.equal(submitted[0].event.start, '01:30');
});

test('seeded drafts keep user edits and retry identity when props rerender or a response is lost', async () => {
  const submitted = [], editor = mount({ initialDraft: { startDate: '2026-11-07', start: '06:15', end: '07:00' },
    onSave: async (event, options) => { submitted.push({ event, options }); throw new TypeError('Lost response'); } });
  editor.changeTitle('Keep this plan'); await editor.save();
  editor.render({ initialDraft: { startDate: '2026-11-09', start: '12:00', end: '13:00' } });
  assert.equal(editor.field('Activity title'), 'Keep this plan'); assert.equal(editor.field('Start date'), '2026-11-07');
  assert.equal(editor.field('Starts'), '06:15'); await editor.save();
  assert.equal(submitted.length, 2); assert.equal(submitted[0].event.id, submitted[1].event.id);
  assert.equal(submitted[0].options.original, null); assert.equal(submitted[1].options.original, null);
});

test.after(() => { Module._load = load; });

test('wrapped Bedtime shortcut fills a reviewable daily plan and only saves on explicit submission', async () => {
  const submitted = [];
  const editor = mount({ onSave: async event => { submitted.push(event); return false; } });
  const shortcuts = find(editor.render(), element => element.props?.label === 'Event shortcuts');
  assert.ok(shortcuts); assert.equal(shortcuts.props.wrap, true);
  assert.ok(shortcuts.props.options.some(option => option.value === 'bedtime'));
  shortcuts.props.onChange('bedtime');
  assert.equal(editor.field('Activity title'), 'Bedtime');
  assert.equal(editor.field('Starts'), '19:30');
  assert.equal(editor.field('Ends'), '20:00');
  assert.equal(submitted.length, 0);
  await editor.save();
  assert.equal(submitted.length, 1);
  assert.equal(submitted[0].start, '19:30');
  assert.equal(submitted[0].end, '20:00');
  assert.equal(submitted[0].recurrence, 'daily');
  assert.equal(submitted[0].title, 'Bedtime');
});
