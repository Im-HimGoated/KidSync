const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const vm = require('node:vm');
const calendar = require('../mobile/src/lib/calendar');
const { parseDocumentText } = require('../shared/document/parse-document');
const mobile = path.resolve(__dirname, '../mobile');
function dependency(name) {
  const folder = fs.readdirSync(path.join(mobile, 'node_modules/.pnpm')).find(entry => entry.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(mobile, 'node_modules/.pnpm', folder, 'node_modules', name));
}
const babel = dependency('@babel/core'), jsx = dependency('@babel/plugin-transform-react-jsx');
const commonjs = dependency('@babel/plugin-transform-modules-commonjs');
const React = require(path.join(mobile, 'node_modules/react'));
const theme = require('../mobile/src/ui/theme');
const screen = fs.readFileSync(path.join(mobile, 'src/calendar/CalendarScreen.js'), 'utf8');
const ast = babel.parseSync(screen, { babelrc: false, configFile: false, plugins: [jsx] });
function astFind(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  for (const value of Object.values(node)) {
    if (!value || typeof value !== 'object') continue;
    for (const child of Array.isArray(value) ? value : [value]) {
      const found = astFind(child, predicate);
      if (found) return found;
    }
  }
  return null;
}
const importer = astFind(ast, node => node.type === 'JSXOpeningElement' && node.name?.name === 'DocumentImport');
const callback = importer.attributes.find(attribute => attribute.name?.name === 'onReview').value.expression;
const proposed = astFind(ast, node => node.type === 'FunctionDeclaration' && node.id?.name === 'openProposedEvent');
function handoff(draft, options = {}) {
  let date = new Date(2026, 11, 14), sheet = null;
  const validDate = value => value instanceof Date && Number.isFinite(value.getTime());
  const context = { calendar, validDate, canWrite: options.canWrite ?? true, busy: options.busy ?? false,
    selectDate(value) { if (validDate(value)) date = value; }, open(type, props) { sheet = { type, ...props }; } };
  vm.runInNewContext(screen.slice(proposed.start, proposed.end), context);
  const review = vm.runInNewContext('(' + screen.slice(callback.start, callback.end) + ')', context);
  const accepted = review(draft);
  return { accepted, date, sheet };
}

let host;
const hooks = { ...React,
  useState(initial) {
    const owner = host, index = owner.cursor++;
    const cell = owner.cells[index] ||= { value: typeof initial === 'function' ? initial() : initial };
    return [cell.value, value => { cell.value = typeof value === 'function' ? value(cell.value) : value; }];
  },
  useRef(initial) { return host.cells[host.cursor++] ||= { current: initial }; },
  useEffect() { host.cursor++; }, useMemo(factory) { host.cursor++; return factory(); },
};
const editorPath = path.join(mobile, 'src/calendar/ActivityEditor.js'), load = Module._load;
Module._load = function (request, parent) {
  if (parent?.filename !== editorPath) return load.apply(this, arguments);
  if (request === 'react') return hooks;
  if (request === 'react-native') return { Keyboard: { dismiss() {} }, useWindowDimensions: () => ({ width: 390, height: 844 }), View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Switch: 'Switch', StyleSheet: { create: value => value } };
  if (request === 'lucide-react-native') return new Proxy({}, { get: (_object, key) => key === '__esModule' ? false : String(key) });
  if (request === './ui') return { Button: 'Button', Field: 'Field' };
  if (request === '../ui/AppearanceContext') return { useAppearance: () => theme.createTheme({ mode: 'light' }) };
  return load.apply(this, arguments);
};
let ActivityEditor;
try {
  const compiled = new Module(editorPath, module); compiled.filename = editorPath; compiled.paths = Module._nodeModulePaths(path.dirname(editorPath));
  compiled._compile(babel.transformSync(fs.readFileSync(editorPath, 'utf8'), { filename: editorPath, babelrc: false, configFile: false,
    plugins: [[jsx, { runtime: 'automatic' }], commonjs] }).code, editorPath);
  ActivityEditor = compiled.exports.ActivityEditor;
} finally { Module._load = load; }
function find(node, predicate) {
  if (!node || typeof node !== 'object') return null;
  if (predicate(node)) return node;
  for (const child of [node.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
  return null;
}
function editorFor(result, onSave) {
  const state = { cursor: 0, cells: [] };
  const body = ActivityEditor({ date: result.date, ...result.sheet, kids: [], onSave });
  const render = () => { host = state; state.cursor = 0; return body.type(body.props); };
  const field = label => find(render(), node => node.type === 'Field' && node.props.label === label);
  return { field, render, save() {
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

test('the real document handoff preserves logistics and submits only after editor Save', async () => {
  const source = 'Title: Soccer\nDate: 2026-12-20\nTime: 4-5 PM\nResponsible adult: Coach Chen\nBring: Water and cleats';
  const draft = parseDocumentText(source).draft, before = structuredClone(draft), submitted = [];
  const result = handoff(draft); assert.equal(result.accepted, true); assert.equal(calendar.dateKey(result.date), '2026-12-20');
  const editor = editorFor(result, async event => { submitted.push(event); return false; });
  assert.equal(editor.field('Activity title').props.value, 'Soccer');
  assert.equal(editor.field('Pickup / responsible adult').props.value, 'Coach Chen');
  assert.equal(editor.field('What to bring').props.value, 'Water and cleats');
  assert.deepEqual(submitted, []); await editor.save(); assert.equal(submitted.length, 1);
  assert.equal(submitted[0].responsible, 'Coach Chen'); assert.equal(submitted[0].items, 'Water and cleats');
  assert.equal(submitted[0].notes, source); assert.deepEqual(draft, before);
});

test('an omitted document date stays blank and cannot save until explicitly chosen', async () => {
  const draft = parseDocumentText('Title: Coach meeting\nTime: 4-5 PM\nResponsible adult: Coach Chen\nBring: Water and cleats').draft;
  const result = handoff(draft), submitted = [];
  assert.equal(calendar.dateKey(result.date), '2026-12-14');
  const editor = editorFor(result, async event => { submitted.push(event); return false; });
  assert.equal(editor.field('Start date').props.value, ''); await editor.save(); assert.equal(submitted.length, 0);
  assert.ok(editor.field('Start date').props.error);
  editor.field('Start date').props.onChangeText('2026-12-20'); await editor.save();
  assert.equal(submitted.length, 1); assert.equal(submitted[0].startDate, '2026-12-20');
  assert.equal(submitted[0].responsible, 'Coach Chen'); assert.equal(submitted[0].items, 'Water and cleats');
});

test('omitted clocks remain blank, while explicitly all-day documents can be saved', async () => {
  const submitted = [];
  const editor = editorFor(handoff(parseDocumentText('Title: Appointment\nDate: 2026-12-20').draft), async event => { submitted.push(event); });
  assert.equal(editor.field('Starts').props.value, ''); assert.equal(editor.field('Ends').props.value, '');
  await editor.save(); assert.equal(submitted.length, 0); assert.ok(editor.field('Starts').props.error);
  const allDay = editorFor(handoff(parseDocumentText('Title: Family day\nDate: 2026-12-20\nAll day').draft), async event => { submitted.push(event); });
  await allDay.save(); assert.equal(submitted.length, 1); assert.equal(submitted[0].allDay, true);
});

test('a read-only or busy calendar cannot open or navigate an imported draft', () => {
  const draft = parseDocumentText('Title: Soccer\nDate: 2026-12-20\nAll day').draft;
  for (const options of [{ canWrite: false }, { busy: true }]) {
    const result = handoff(draft, options); assert.equal(result.accepted, false); assert.equal(result.sheet, null);
    assert.equal(calendar.dateKey(result.date), '2026-12-14');
  }
});
