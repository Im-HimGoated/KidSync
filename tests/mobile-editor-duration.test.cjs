const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Run the actual editor and model. Only native render hosts are inert: these
// interactions perform no storage, account, network, or notification work.
const mobile = path.resolve(__dirname, '../mobile');
const modulesRoot = path.join(mobile, 'node_modules/.pnpm');
function dependency(name) {
  const folder = fs.readdirSync(modulesRoot).find(value => value.startsWith(name.replace('/', '+') + '@'));
  if (!folder) throw Error(`Missing installed test dependency: ${name}`);
  return require(path.join(modulesRoot, folder, 'node_modules', name));
}
const babel = dependency('@babel/core'), jsx = dependency('@babel/plugin-transform-react-jsx');
const commonjs = dependency('@babel/plugin-transform-modules-commonjs');
const React = require(path.join(mobile, 'node_modules/react'));
const theme = require('../mobile/src/ui/theme');
const calendar = require('../mobile/src/lib/calendar');
const model = require('../mobile/src/calendar/model');
let host;
function useState(initial) {
  const owner = host, index = owner.cursor++;
  if (!owner.cells[index]) owner.cells[index] = { value: typeof initial === 'function' ? initial() : initial };
  const cell = owner.cells[index];
  return [cell.value, value => { cell.value = typeof value === 'function' ? value(cell.value) : value; }];
}
function useRef(initial) {
  const index = host.cursor++;
  if (!host.cells[index]) host.cells[index] = { current: initial };
  return host.cells[index];
}
function useEffect(effect, dependencies) {
  const owner = host, index = owner.cursor++, previous = owner.cells[index];
  if (!previous || !dependencies || dependencies.some((value, i) => !Object.is(value, previous.dependencies?.[i]))) {
    owner.effects.push(effect);
  }
  owner.cells[index] = { dependencies };
}
const hooks = { ...React, useState, useRef, useEffect, useMemo(factory) { host.cursor++; return factory(); } };
const filename = path.join(mobile, 'src/calendar/ActivityEditor.js');
const editorModule = new Module(filename, module);
editorModule.filename = filename; editorModule.paths = Module._nodeModulePaths(path.dirname(filename));
const load = Module._load;
try {
  Module._load = function (request, parent) {
    if (parent?.filename === filename) {
      if (request === 'react') return hooks;
      if (request === 'react-native') return { Keyboard: { dismiss() {} }, useWindowDimensions: () => ({ width: 390, height: 844 }), View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Switch: 'Switch', StyleSheet: { create: value => value } };
      if (request === 'lucide-react-native') return new Proxy({}, { get: (_object, key) => key === '__esModule' ? false : String(key) });
      if (request === './ui') return { Button: 'Button', Field: 'Field' };
      if (request === '../ui/AppearanceContext') return { useAppearance: () => theme.createTheme({ mode: 'light' }) };
    }
    return load.apply(this, arguments);
  };
  const compiled = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, babelrc: false, configFile: false, plugins: [[jsx, { runtime: 'automatic' }], commonjs],
  }).code;
  editorModule._compile(compiled, filename);
} finally { Module._load = load; }
const ActivityEditor = editorModule.exports.ActivityEditor;
const frames = [], previousFrame = global.requestAnimationFrame;
global.requestAnimationFrame = callback => { frames.push(callback); return frames.length; };
test.after(() => { if (previousFrame === undefined) delete global.requestAnimationFrame; else global.requestAnimationFrame = previousFrame; });
test.beforeEach(() => { frames.length = 0; });

function find(element, predicate) {
  if (!element || typeof element !== 'object') return null;
  if (predicate(element)) return element;
  for (const child of [element.props?.children].flat(Infinity)) { const match = find(child, predicate); if (match) return match; }
  return null;
}
function flushFrames() {
  for (let limit = 0; frames.length && limit < 20; limit++) frames.shift()();
  assert.equal(frames.length, 0, 'Animation callbacks settle');
}
function mount(props = {}) {
  const state = { cursor: 0, cells: [], effects: [] }, submitted = [];
  const body = ActivityEditor({ date: '2026-12-14', onSave: async event => { submitted.push(event); return false; }, ...props });
  function render() {
    host = state; state.cursor = 0;
    const tree = body.type(body.props);
    while (state.effects.length) state.effects.shift()();
    return tree;
  }
  function field(label) {
    const element = find(render(), item => item.type === 'Field' && item.props.label === label);
    assert(element, `Rendered field: ${label}`);
    return element.props;
  }
  function choices(label) {
    const element = find(render(), item => item.props?.label === label && Array.isArray(item.props.options));
    assert(element, `Rendered choices: ${label}`);
    return element.props;
  }
  function toggleOptions() {
    const element = find(render(), item => item.type === 'Pressable' && typeof item.props.accessibilityState?.expanded === 'boolean');
    assert(element, 'Rendered Event options toggle'); element.props.onPress();
  }
  return { render, field, submitted, toggleOptions,
    change: (label, value) => field(label).onChangeText(value),
    duration: value => choices('Event length').onChange(value),
    shortcut: value => choices('Event shortcuts').onChange(value),
    option: (label, value) => choices(label).onChange(value),
    save() {
      for (let i = 0; i < 4; i++) {
        const tree = render();
        const save = find(tree, node => node.type === 'Button' && node.props.children === 'Save activity');
        if (save) return save.props.onPress();
        const progress = find(tree, node => node.props?.accessibilityRole === 'progressbar').props.accessibilityValue.now;
        find(tree, node => node.type === 'Button' && node.props.children === 'Next').props.onPress();
        if (find(render(), node => node.props?.accessibilityRole === 'progressbar').props.accessibilityValue.now === progress) return;
      }
    },
  };
}
const activity = extra => ({ id: 'existing', title: 'Evening plan', child: '__family__', eventType: 'activity',
  startDate: '2026-12-14', start: '23:30', end: '23:45', recurrence: 'none', ...extra });
function elapsed(event) {
  return (calendar.dateSerial(calendar.parseDateKey(event.endDate || event.startDate))
    - calendar.dateSerial(calendar.parseDateKey(event.startDate))) * 1440 + model.timeMinutes(event.end) - model.timeMinutes(event.start);
}

test('shortening an automatically overnight duration saves fifteen minutes on the original date', async () => {
  const editor = mount();
  editor.change('Activity title', 'Late practice'); editor.change('Starts', '23:30');
  editor.duration(90);
  assert.equal(editor.field('Ends').value, '01:00');
  assert.equal(editor.field('End date (optional)').value, '2026-12-15');
  editor.duration(15);
  assert.equal(editor.field('Ends').value, '23:45');
  assert.equal(editor.field('End date (optional)').value, '');
  await editor.save();
  assert.equal(editor.submitted.length, 1);
  assert.equal(elapsed(editor.submitted[0]), 15);
  assert.equal(editor.submitted[0].eventType, 'activity');
  assert.equal(editor.submitted[0].endDate, '');
});

test('duration rollover crosses a year boundary and clears again when the start moves earlier', async () => {
  const editor = mount({ date: '2026-12-31' });
  editor.change('Activity title', 'New Year plan'); editor.change('Starts', '23:45'); editor.duration(15);
  assert.equal(editor.field('Ends').value, '00:00');
  assert.equal(editor.field('End date (optional)').value, '2027-01-01');
  editor.change('Starts', '10:00'); editor.duration(30);
  assert.equal(editor.field('End date (optional)').value, '');
  await editor.save();
  assert.equal(editor.submitted.length, 1); assert.equal(elapsed(editor.submitted[0]), 30);
});

for (const eventType of ['activity', 'trip']) {
  test(`an explicit future ${eventType} end date survives same-day and midnight-crossing presets`, async () => {
    const original = activity({ eventType, start: '09:00', end: '10:00', endDate: '2026-12-20' });
    const before = structuredClone(original), editor = mount({ event: original });
    editor.duration(30);
    assert.equal(editor.field('Ends').value, '09:30');
    assert.equal(editor.field('End date (optional)').value, '2026-12-20');
    editor.change('Starts', '23:30'); editor.duration(90);
    assert.equal(editor.field('Ends').value, '01:00');
    assert.equal(editor.field('End date (optional)').value, '2026-12-20');
    await editor.save();
    assert.equal(editor.submitted.length, 1);
    assert.equal(editor.submitted[0].endDate, '2026-12-20');
    assert.equal(editor.submitted[0].id, original.id); assert.deepEqual(original, before);
  });
}

test('manually entering an end date cancels automatic management even when the value is unchanged', () => {
  for (const endDate of ['2026-12-15', '2026-12-20']) {
    const editor = mount(); editor.change('Starts', '23:30'); editor.duration(90);
    editor.change('End date (optional)', endDate); editor.duration(15);
    assert.equal(editor.field('Ends').value, '23:45');
    assert.equal(editor.field('End date (optional)').value, endDate);
  }
});

test('generated rollover follows a changed start date and saves the newly selected duration', async () => {
  for (const [startDate, followingDate] of [['2026-12-13', '2026-12-14'], ['2026-12-15', '2026-12-16']]) {
    for (const duration of [15, 90]) {
      const editor = mount();
      editor.change('Activity title', 'Late practice'); editor.change('Starts', '23:30'); editor.duration(90);
      assert.equal(editor.field('End date (optional)').value, '2026-12-15');
      editor.change('Start date', startDate); editor.duration(duration);
      assert.equal(editor.field('Start date').value, startDate);
      assert.equal(editor.field('Ends').value, duration === 15 ? '23:45' : '01:00');
      assert.equal(editor.field('End date (optional)').value, duration === 15 ? '' : followingDate);
      await editor.save();
      assert.equal(editor.submitted.length, 1);
      assert.equal(editor.submitted[0].startDate, startDate);
      assert.equal(elapsed(editor.submitted[0]), duration);
    }
  }
});

test('manually choosing the event type protects a previously generated future end date', () => {
  const editor = mount(); editor.change('Starts', '23:30'); editor.duration(90);
  editor.toggleOptions(); editor.option('Event type', 'trip'); editor.duration(15);
  assert.equal(editor.field('End date (optional)').value, '2026-12-15');
});

test('a managed same-day trip retains the required end date when an overnight preset is shortened', async () => {
  const editor = mount(); editor.change('Activity title', 'Late trip'); editor.change('Starts', '23:30');
  editor.toggleOptions(); editor.option('Event type', 'trip');
  assert.equal(editor.field('End date (optional)').value, '');
  editor.duration(90); assert.equal(editor.field('End date (optional)').value, '2026-12-15');
  editor.duration(15); assert.equal(editor.field('End date (optional)').value, '2026-12-14');
  await editor.save();
  assert.equal(editor.submitted.length, 1); assert.equal(editor.submitted[0].eventType, 'trip');
  assert.equal(elapsed(editor.submitted[0]), 15);
});

test('a timed trip from the Trip shortcut rolls over at midnight and saves', async () => {
  const editor = mount();
  editor.shortcut('trip');
  const allDay = find(editor.render(), item => item.type === 'Switch' && item.props.accessibilityLabel === 'All day');
  assert.equal(allDay.props.value, true);
  allDay.props.onValueChange(false);
  editor.change('Starts', '23:30');
  editor.duration(90);
  await editor.save();
  assert.equal(editor.submitted.length, 1);
  assert.equal(editor.submitted[0].endDate, '2026-12-15');
  assert.equal(elapsed(editor.submitted[0]), 90);
});

test('an explicit same-day date is preserved even when a preset crosses midnight', async () => {
  for (const eventType of ['activity', 'trip']) {
    const editor = mount({ event: activity({ eventType, start: '09:00', end: '10:00', endDate: '2026-12-14' }) });
    editor.duration(30);
    assert.equal(editor.field('Ends').value, '09:30');
    assert.equal(editor.field('End date (optional)').value, '2026-12-14');
    editor.change('Starts', '23:30'); editor.duration(90);
    assert.equal(editor.field('Ends').value, '01:00');
    assert.equal(editor.field('End date (optional)').value, '2026-12-14');
    await editor.save();
    assert.equal(editor.submitted.length, 0, 'Conflicting explicit dates require the person to resolve the clock');
    assert.ok(editor.field('Ends').error);
  }
});

test('shortcuts preserve a filled title, packing list, custom times, and repeat choices', async () => {
  const editor = mount();
  editor.change('Activity title', 'Piano recital'); editor.change('What to bring', 'Dress; sheet music');
  editor.change('Starts', '19:00'); editor.change('Ends', '20:30'); editor.option('Repeats', 'yearly');
  editor.change('Repeat every', '2'); editor.change('Repeat until (optional)', '2030-12-14');
  editor.shortcut('sports');
  for (const [label, value] of [['Activity title', 'Piano recital'], ['What to bring', 'Dress; sheet music'],
    ['Starts', '19:00'], ['Ends', '20:30'], ['Repeat every', '2'], ['Repeat until (optional)', '2030-12-14']]) {
    assert.equal(editor.field(label).value, value, label);
  }
  await editor.save();
  assert.equal(editor.submitted.length, 1); assert.equal(editor.submitted[0].recurrence, 'yearly');
});

test('shortcuts preserve a proposed date and time window', () => {
  const seed = Object.freeze({ startDate: '2026-12-18', endDate: '2026-12-19', start: '23:00', end: '01:00' });
  const editor = mount({ initialDraft: seed }); editor.shortcut('school');
  for (const [label, value] of [['Start date', seed.startDate], ['End date (optional)', seed.endDate], ['Starts', seed.start], ['Ends', seed.end]]) {
    assert.equal(editor.field(label).value, value, label);
  }
});

test('duplicated plans omit inapplicable shortcuts and preserve their values on save', async () => {
  const copyDraft = Object.freeze({ title: 'Concert', child: '__family__', eventType: 'trip', allDay: false,
    startDate: '2026-12-18', endDate: '2026-12-19', start: '19:00', end: '01:00', items: 'Tickets',
    icon: '🎵', recurrence: 'none', repeatInterval: 1, repeatDays: [], repeatUntil: '' });
  const editor = mount({ copyDraft });
  assert.equal(find(editor.render(), item => item.props?.label === 'Event shortcuts'), null);
  await editor.save();
  assert.equal(editor.submitted.length, 1);
  for (const key of ['title', 'child', 'eventType', 'allDay', 'startDate', 'endDate', 'start', 'end', 'items', 'icon', 'recurrence']) {
    assert.deepEqual(editor.submitted[0][key], copyDraft[key], key);
  }
});

test('pristine shortcuts can switch defaults while later user edits protect only their fields', async () => {
  const editor = mount(); editor.shortcut('sports');
  assert.equal(editor.field('Activity title').value, 'Sports'); assert.equal(editor.field('Starts').value, '16:00');
  editor.shortcut('bedtime');
  assert.equal(editor.field('Activity title').value, 'Bedtime'); assert.equal(editor.field('Starts').value, '19:30');
  editor.change('Activity title', 'Quiet family time'); editor.change('Starts', '18:45');
  editor.change('What to bring', 'Favorite book'); editor.shortcut('school');
  assert.equal(editor.field('Activity title').value, 'Quiet family time');
  assert.equal(editor.field('Starts').value, '18:45'); assert.equal(editor.field('What to bring').value, 'Favorite book');
  assert.equal(editor.field('Ends').value, '15:00', 'Untouched template fields remain switchable');
  assert.equal(editor.submitted.length, 0, 'Shortcuts never submit a plan');
});

test('an invalid Icon hidden in Event options is revealed only after its input and layout mount', async () => {
  const editor = mount(), calls = [];
  editor.change('Activity title', 'Valid plan');
  const scroll = find(editor.render(), item => item.type === 'ScrollView');
  scroll.props.ref.current = { scrollTo: value => calls.push(['scroll', value.y]) };
  editor.toggleOptions();
  const oldIcon = editor.field('Icon');
  oldIcon.inputRef({ focus: () => calls.push(['old-focus']) });
  oldIcon.onLayout({ nativeEvent: { layout: { y: 600 } } }); flushFrames();
  editor.change('Icon', ''); editor.toggleOptions(); oldIcon.inputRef(null);
  assert.equal(find(editor.render(), item => item.type === 'Field' && item.props.label === 'Icon'), null);
  await editor.save(); editor.render(); flushFrames();
  assert.equal(editor.submitted.length, 0); assert.ok(calls.every(call => call[0] === 'scroll' && call[1] === 0), 'Step navigation can reset the scroll, but must not jump to a hidden input');
  calls.length = 0;
  const icon = editor.field('Icon');
  assert.ok(icon.error); icon.inputRef({ focus: () => calls.push(['focus']) });
  icon.onLayout({ nativeEvent: { layout: { y: 720 } } }); flushFrames();
  assert.deepEqual(calls, [['scroll', 708], ['focus']]);
});
