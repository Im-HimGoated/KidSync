const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const mobile = path.resolve(__dirname, '../mobile');
function dependency(name) {
  const folder = fs.readdirSync(path.join(mobile, 'node_modules/.pnpm')).find(value => value.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(mobile, 'node_modules/.pnpm', folder, 'node_modules', name));
}
const React = require(path.join(mobile, 'node_modules/react'));
const babel = dependency('@babel/core');
const jsx = dependency('@babel/plugin-transform-react-jsx');
const commonjs = dependency('@babel/plugin-transform-modules-commonjs');
const trial = require('../mobile/src/lib/native-trial');
const { mergeTrial } = require('../shared/backend/claim-native-trial');

const filename = path.resolve(__dirname, '../mobile/src/screens/TrialCalendarScreen.js');
let host;
const hooks = {
  ...React,
  useState(initial) {
    const owner = host, index = owner.cursor++;
    if (!owner.cells[index]) owner.cells[index] = { value: typeof initial === 'function' ? initial() : initial };
    return [owner.cells[index].value, value => {
      const cell = owner.cells[index];
      cell.value = typeof value === 'function' ? value(cell.value) : value;
    }];
  },
  useRef(initial) {
    const owner = host, index = owner.cursor++;
    return owner.cells[index] ||= { current: initial };
  }
};
const colors = new Proxy({}, { get: (_target, key) => String(key) });
const palettes = { green: { line: 'green', soft: 'palegreen' }, blue: { line: 'blue', soft: 'paleblue' } };
const originalLoad = Module._load;
Module._load = function (request, parent) {
  if (request === 'react') return hooks;
  if (request === 'react-native') return {
    ActivityIndicator: 'ActivityIndicator', Keyboard: { dismiss() {} }, KeyboardAvoidingView: 'KeyboardAvoidingView',
    Modal: 'Modal', Platform: { OS: 'ios' }, Pressable: 'Pressable', ScrollView: 'ScrollView',
    StyleSheet: { create: value => value }, Switch: 'Switch', Text: 'Text', TextInput: 'TextInput', View: 'View'
  };
  if (request === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
  if (request === 'lucide-react-native') return new Proxy({}, { get: (_target, key) => String(key) });
  if (parent?.filename === filename) {
    if (request === '../ui/AppearanceContext') return {
      useAppearance: () => ({ colors, palettes }), useThemeStyles: createStyles => createStyles(colors, palettes)
    };
    if (request === '../calendar/CalendarViews') return {
      CalendarViewPicker: 'CalendarViewPicker', DateStrip: 'DateStrip', MonthGrid: 'MonthGrid', WeekGrid: 'WeekGrid'
    };
    if (request === '../calendar/ui') return { Button: 'Button' };
  }
  return originalLoad.apply(this, arguments);
};
const compiled = new Module(filename, module);
compiled.filename = filename;
compiled.paths = Module._nodeModulePaths(path.dirname(filename));
const { code } = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false, plugins: [[jsx, { runtime: 'automatic' }], commonjs]
});
compiled._compile(`${code}\nexports.__EventEditor = EventEditor;`, filename);
Module._load = originalLoad;
const TrialCalendarScreen = compiled.exports.default;
const EventEditor = compiled.exports.__EventEditor;

function find(tree, type, predicate = () => true) {
  if (!tree || typeof tree !== 'object') return null;
  if (tree.type === type && predicate(tree)) return tree;
  for (const child of [tree.props?.children].flat(Infinity)) {
    const match = find(child, type, predicate);
    if (match) return match;
  }
  return null;
}
function memory() {
  const values = new Map();
  return { getItem: async key => values.get(key) ?? null, setItem: async (key, value) => values.set(key, value) };
}
async function screen() {
  const storage = memory(), store = trial.createTrialStore(storage);
  let data = await store.start();
  const state = { cells: [], cursor: 0 };
  const props = { language: 'en', preferences: {}, error: '', onBack() {}, onPersonalize() {}, onRetry() {},
    onDraft: async draft => data = await store.saveDraft(draft),
    onSave: async (event, id) => data = await store.saveEvent(event, id),
    onDelete: async id => data = await store.removeEvent(id) };
  return { store, storage, get data() { return data; }, render() {
    host = state; state.cursor = 0;
    return TrialCalendarScreen({ ...props, data });
  } };
}

test('first-use path saves a named child in the draft, then opens that activity on the week', async () => {
  const app = await screen();
  assert.equal(app.data.events.length, 0);
  find(app.render(), 'Button', button => button.props.children === 'Add a child').props.onPress();
  let tree = app.render();
  assert.equal(find(tree, 'Modal', modal => modal.props.visible)?.props.visible, true);
  find(tree, 'TextInput', input => input.props.accessibilityLabel === "Child's name").props.onChangeText(' Maya ');
  await find(app.render(), 'Button', button => button.props.children === 'Next: add an activity').props.onPress();
  assert.equal((await app.store.load()).draft.child, 'Maya');
  tree = app.render();
  const editor = find(tree, EventEditor);
  assert.equal(editor.props.firstPlan, true);
  assert.equal(editor.props.initial.child, 'Maya');
  await editor.props.onSave({ ...editor.props.initial, title: 'Soccer practice' });
  tree = app.render();
  assert.equal(find(tree, 'WeekGrid').props.dayOnly, false);
  assert.equal(find(tree, 'WeekGrid').props.events[0].title, 'Soccer practice');
  assert.equal((await app.store.load()).draft, null);
  const imported = mergeTrial({}, { ...app.data, profile: { calendarName: 'Family' } });
  assert.deepEqual(imported.schedule.calendarData[imported.calendarId].kids.map(child => child.name), ['Maya']);
});

test('an unfinished first activity keeps its child name after leaving the calendar', async () => {
  const app = await screen();
  find(app.render(), 'Button', button => button.props.children === 'Add a child').props.onPress();
  find(app.render(), 'TextInput', input => input.props.accessibilityLabel === "Child's name").props.onChangeText('Theo');
  await find(app.render(), 'Button', button => button.props.children === 'Next: add an activity').props.onPress();
  assert.equal((await trial.createTrialStore(app.storage).load()).draft.child, 'Theo');
  assert.ok(find(app.render(), 'Pressable', pressable =>
    find(pressable, 'Text', text => text.props.children === 'Resume unfinished event')));
});

test('blank child names do not advance or create a draft', async () => {
  const app = await screen();
  find(app.render(), 'Button', button => button.props.children === 'Add a child').props.onPress();
  find(app.render(), 'Button', button => button.props.children === 'Next: add an activity').props.onPress();
  const tree = app.render();
  assert.ok(find(tree, 'Text', text => text.props.children === "Enter a child's name."));
  assert.equal(find(tree, EventEditor), null);
  assert.equal(app.data.draft, null);
});

test('whole-family path skips the child name without creating a sample child', async () => {
  const app = await screen();
  await find(app.render(), 'Button', button => button.props.children === 'Whole family').props.onPress();
  const editor = find(app.render(), EventEditor);
  assert.equal(editor.props.initial.child, '');
  await editor.props.onSave({ ...editor.props.initial, title: 'Family dinner' });
  const imported = mergeTrial({}, { ...app.data, profile: { calendarName: 'Family' } });
  assert.deepEqual(imported.schedule.calendarData[imported.calendarId].kids, []);
});

test('first activity shows only the essential fields until more details is requested', () => {
  const state = { cells: [], cursor: 0 };
  const props = { language: 'en', initial: { ...trial.defaultEvent('2026-11-29'), child: 'Maya' }, firstPlan: true,
    busy: false, error: '', onChange() {}, onSave() {}, onClose() {} };
  const render = () => { host = state; state.cursor = 0; return EventEditor(props); };
  assert.equal(find(render(), 'TextInput', input => input.props.accessibilityLabel === 'Location (optional)'), null);
  find(render(), 'Pressable', button => find(button, 'Text', text => text.props.children === 'More details')).props.onPress();
  assert.ok(find(render(), 'TextInput', input => input.props.accessibilityLabel === 'Location (optional)'));
});
