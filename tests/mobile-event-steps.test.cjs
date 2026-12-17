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
  if (!element || typeof element !== 'object' || element.props?.accessibilityElementsHidden) return null;
  if (predicate(element)) return element;
  for (const child of [element.props?.children].flat(Infinity)) { const found = find(child, predicate); if (found) return found; }
  return null;
}
function mount(props = {}) {
  const state = { cursor: 0, cells: [] }, saved = [];
  const body = ActivityEditor({ date: '2026-12-14', onSave: async event => { saved.push(event); }, ...props });
  let currentProps = body.props;
  const render = nextProps => { if (nextProps) currentProps = { ...currentProps, ...nextProps }; host = state; state.cursor = 0; return body.type(currentProps); };
  const button = label => find(render(), n => n.type === 'Button' && n.props.children === label);
  const field = label => find(render(), n => n.type === 'Field' && n.props.label === label);
  return { render, saved, button, field,
    step: () => find(render(), n => n.props?.accessibilityRole === 'progressbar')?.props.accessibilityValue.now,
    change(label, value) { const input = field(label); assert.ok(input, `Visible input: ${label}`); input.props.onChangeText(value); },
    press(label) { const b = button(label); assert.ok(b, `Visible button: ${label}`); return b.props.onPress(); },
    edit(label) { const b = find(render(), n => n.type === 'Button' && n.props.label === label); assert.ok(b); b.props.onPress(); },
  };
}

test('creation reveals one step at a time, retains the draft on Back and saves only from Review', async () => {
  const app = mount();
  assert.equal(app.step(), 1); assert.ok(app.field('Activity title'));
  assert.equal(app.field('Start date'), null); assert.equal(app.button('Save activity'), null);
  app.press('Next'); assert.equal(app.step(), 1); assert.equal(app.saved.length, 0);
  app.change('Activity title', 'Soccer practice'); app.press('Next');
  assert.equal(app.step(), 2); assert.equal(app.field('Activity title'), null); assert.ok(app.field('Start date'));
  app.change('Starts', '16:00'); app.change('Ends', '17:00'); app.press('Next');
  assert.equal(app.step(), 3); assert.equal(app.field('Starts'), null);
  app.change('Pickup / responsible adult', 'Coach Chen'); app.change('What to bring', 'Water and cleats');
  app.change('Location', 'Riverside Field'); app.change('Notes', 'Meet by the gate');
  app.press('Back'); assert.equal(app.step(), 2); assert.equal(app.field('Starts').props.value, '16:00');
  app.press('Back'); assert.equal(app.field('Activity title').props.value, 'Soccer practice');
  app.press('Next'); app.press('Next');
  assert.equal(app.field('What to bring').props.value, 'Water and cleats');
  app.press('Next'); assert.equal(app.step(), 4); assert.equal(app.field('Activity title'), null);
  for (const value of ['Soccer practice', 'Coach Chen', 'Water and cleats', 'Riverside Field', 'Meet by the gate']) {
    assert.ok(find(app.render(), n => n.type === 'Text' && n.props.children === value), value);
  }
  assert.equal(app.saved.length, 0); assert.equal(app.button('Next'), null);
  app.edit('Edit: Details'); assert.equal(app.step(), 3);
  app.change('Pickup / responsible adult', 'Coach Lee'); app.press('Next');
  await app.press('Save activity');
  assert.equal(app.saved.length, 1); assert.equal(app.saved[0].responsible, 'Coach Lee');
  assert.equal(app.saved[0].items, 'Water and cleats'); assert.equal(app.saved[0].start, '16:00');
});

test('an imported blank date is required at the timing step and no data is submitted by Next', () => {
  const app = mount({ copyDraft: { title: 'Imported practice', responsible: 'Coach Chen', items: 'Water', start: '16:00', end: '17:00' }, initialDraft: { startDate: '', start: '16:00', end: '17:00' } });
  app.press('Next'); assert.equal(app.step(), 2); assert.equal(app.field('Start date').props.value, '');
  app.press('Next'); assert.equal(app.step(), 2); assert.equal(app.field('Start date').props.error, 'Choose a start date.');
  assert.equal(app.saved.length, 0); app.change('Start date', '2026-12-20'); app.press('Next');
  assert.equal(app.step(), 3); assert.equal(app.field('Pickup / responsible adult').props.value, 'Coach Chen');
});

test('a later option that needs a missing date returns to its step instead of hiding the error', () => {
  const app = mount(); app.change('Activity title', 'Family trip'); app.press('Next'); app.press('Next');
  const toggle = find(app.render(), n => n.type === 'Pressable' && typeof n.props.accessibilityState?.expanded === 'boolean'); toggle.props.onPress();
  find(app.render(), n => n.props?.label === 'Event type').props.onChange('trip');
  app.press('Next'); assert.equal(app.step(), 2); assert.ok(app.field('End date (optional)').props.error);
  assert.equal(app.saved.length, 0);
});

test('Chinese creation uses the same steps and keeps logistics through final Save', async () => {
  const app = mount({ language: 'zh' });
  assert.equal(app.step(), 1); app.change('活动标题', '足球训练'); app.press('下一步');
  assert.equal(app.step(), 2); app.press('下一步'); app.change('接送／负责人', '陈教练'); app.change('需要携带', '水壶');
  app.press('下一步'); assert.equal(app.step(), 4); assert.equal(app.saved.length, 0);
  await app.press('保存活动'); assert.equal(app.saved[0].responsible, '陈教练'); assert.equal(app.saved[0].items, '水壶');
});

test('disabled creation cannot advance and existing activity editing keeps direct Save', async () => {
  const blocked = mount({ disabled: true }); assert.equal(blocked.button('Next').props.disabled, true);
  blocked.press('Next'); assert.equal(blocked.step(), 1); assert.equal(blocked.saved.length, 0);
  const edit = mount({ event: { id: 'existing', title: 'Lesson', startDate: '2026-12-14', start: '16:00', end: '17:00', recurrence: 'none' } });
  assert.equal(edit.step(), undefined); assert.ok(edit.button('Save activity')); await edit.press('Save activity');
  assert.equal(edit.saved[0].id, 'existing');
});

function all(node, predicate, found = []) {
  if (!node || typeof node !== 'object' || node.props?.accessibilityElementsHidden) return found;
  if (predicate(node)) found.push(node);
  for (const child of [node.props?.children].flat(Infinity)) all(child, predicate, found);
  return found;
}
const suggested = (app, prefix = 'Recommended times:') => all(app.render(), node => node.type === 'Pressable' && node.props.accessibilityLabel?.startsWith(prefix));

test('recommended times apply only on tap, preserve a custom duration and logistics, and stay in the timing step', async () => {
  const app = mount({ date: '2027-01-18', copyDraft: { title: 'Practice', startDate: '2027-01-18', start: '16:00', end: '16:45', child: '__family__', responsible: 'Coach Chen', items: 'Water and cleats', recurrence: 'weekly', repeatDays: [1] } });
  assert.equal(suggested(app).length, 0); app.press('Next');
  const choices = suggested(app); assert.equal(choices.length, 3);
  assert.equal(app.field('Starts').props.value, '16:00'); assert.equal(app.saved.length, 0);
  assert.ok(find(app.render(), node => node.type === 'Text' && node.props.children === 'Repeating dates need a separate check.'));
  choices[0].props.onPress(); assert.equal(app.step(), 2); assert.equal(app.saved.length, 0);
  assert.equal(app.field('Starts').props.value, '15:00'); assert.equal(app.field('Ends').props.value, '15:45');
  assert.equal(suggested(app).filter(choice => choice.props.accessibilityState.selected).length, 1);
  app.press('Next'); assert.equal(app.field('Pickup / responsible adult').props.value, 'Coach Chen');
  app.press('Back'); assert.equal(app.field('Starts').props.value, '15:00');
  app.press('Next'); app.press('Next'); assert.equal(app.saved.length, 0);
  await app.press('Save activity'); assert.equal(app.saved[0].start, '15:00'); assert.equal(app.saved[0].end, '15:45');
  assert.equal(app.saved[0].responsible, 'Coach Chen'); assert.equal(app.saved[0].items, 'Water and cleats');
});

test('a stale recommendation cannot apply after a calendar update or date change', () => {
  const app = mount({ date: '2027-01-18' }); app.change('Activity title', 'Plan'); app.press('Next');
  const previous = suggested(app)[0].props.onPress;
  app.render({ events: [{ id: 'new-busy', startDate: '2027-01-18', child: '__family__', allDay: true }] });
  previous(); assert.equal(app.field('Starts').props.value, '08:00'); assert.equal(suggested(app).length, 0);
  assert.ok(find(app.render(), node => node.type === 'Text' && node.props.children === 'Availability changed. Choose an updated time.'));
  app.render({ events: [] }); const oldDateChoice = suggested(app)[0].props.onPress;
  app.change('Start date', '2027-01-19'); app.render(); oldDateChoice();
  assert.equal(app.field('Start date').props.value, '2027-01-19'); assert.equal(app.field('Starts').props.value, '08:00'); assert.equal(app.saved.length, 0);
});

test('missing clocks require manual input and Chinese time suggestions retain the same explicit choice flow', () => {
  const missing = mount({ date: '2027-01-18', initialDraft: { start: '', end: '' } }); missing.change('Activity title', 'Imported'); missing.press('Next');
  assert.equal(suggested(missing).length, 0);
  assert.ok(find(missing.render(), node => node.type === 'Text' && node.props.children === 'Enter valid start and end times to see suggestions.'));
  assert.equal(missing.field('Starts').props.value, '');
  const app = mount({ date: '2027-01-18', language: 'zh' }); app.change('活动标题', '足球训练'); app.press('下一步');
  const choices = suggested(app, '推荐时段:'); assert.equal(choices.length, 3);
  assert.ok(choices.every(choice => choice.props.accessibilityLabel.includes('60 分钟')));
  choices[0].props.onPress(); assert.equal(app.step(), 2); assert.equal(app.saved.length, 0);
  assert.ok(find(app.render(), node => node.type === 'Text' && node.props.children === '时间已更新，保存前请核对安排。'));
});
