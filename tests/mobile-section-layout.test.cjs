const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const mobile = path.resolve(__dirname, '../mobile');
const React = require(path.join(mobile, 'node_modules/react'));
function dependency(name) {
  const folder = fs.readdirSync(path.join(mobile, 'node_modules/.pnpm')).find(value => value.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(mobile, 'node_modules/.pnpm', folder, 'node_modules', name));
}
const babel = dependency('@babel/core');
const theme = require('../mobile/src/ui/theme').createTheme({ mode: 'dark' });
let host, context, keyboardDismissals = 0;
const hooks = { ...React, createContext: () => ({ Provider: 'Provider' }), useContext: () => context,
  useState(initial) {
    const owner = host, i = owner.cursor++;
    const cell = owner.cells[i] ||= { value: typeof initial === 'function' ? initial() : initial };
    return [cell.value, next => { cell.value = typeof next === 'function' ? next(cell.value) : next; }];
  },
  useRef(value) { const i = host.cursor++; return host.cells[i] ||= { current: value }; },
  useMemo: callback => callback(),
  useEffect(callback, deps) {
    const i = host.cursor++, old = host.cells[i];
    if (!old || deps.some((value, index) => value !== old.deps[index])) {
      host.cells[i] = { deps }; host.effects.push(callback);
    }
  },
};
const filename = path.join(mobile, 'src/calendar/ui.js'), previousLoad = Module._load;
Module._load = function (request, parent) {
  if (parent?.filename !== filename) return previousLoad.apply(this, arguments);
  if (request === 'react') return hooks;
  if (request === 'react-native') return { View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: value => value }, Keyboard: { dismiss() { keyboardDismissals++; } } };
  if (request === 'react-native-safe-area-context') return { SafeAreaView: 'SafeAreaView' };
  if (request === 'lucide-react-native') return { ChevronDown: 'ChevronDown', ChevronUp: 'ChevronUp', X: 'X' };
  if (request === '../ui/AppearanceContext') return { useAppearance: () => theme };
  return previousLoad.apply(this, arguments);
};
let ui;
try {
  const compiled = new Module(filename, module); compiled.filename = filename; compiled.paths = Module._nodeModulePaths(path.dirname(filename));
  compiled._compile(babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, configFile: false, babelrc: false,
    plugins: [[dependency('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], dependency('@babel/plugin-transform-modules-commonjs')] }).code, filename);
  ui = compiled.exports;
} finally { Module._load = previousLoad; }
function render(component, props, owner = { cells: [] }) {
  host = owner; owner.cursor = 0; owner.effects = [];
  let tree = component(props); owner.effects.forEach(effect => effect());
  host = owner; owner.cursor = 0; owner.effects = []; tree = component(props);
  return { tree, owner };
}
function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  return [...(predicate(tree) ? [tree] : []), ...[tree.props?.children].flat(Infinity).flatMap(child => find(child, predicate))];
}
function fixture(language = 'en') {
  let layout, section;
  const draft = React.createElement('TextInput', { value: 'Water; shin guards', onChangeText() {} });
  const props = { language, revealKey: 1, children: draft };
  const sectionProps = { id: 'packing', title: language === 'zh' ? '物品清单' : 'Packing', defaultCollapsed: true, children: draft };
  function refresh() {
    layout = render(ui.SectionLayout, props, layout?.owner); context = layout.tree.props.value;
    section = render(ui.CollapsibleSection, sectionProps, section?.owner);
  }
  refresh();
  return { props, draft, refresh, get layout() { return layout.tree; }, get section() { return section.tree; } };
}
const buttons = tree => find(tree, node => node.props?.accessibilityRole === 'button');
const body = tree => find(tree, node => Object.hasOwn(node.props || {}, 'accessibilityElementsHidden'))[0];
test('minimize/restore retains the same mounted draft, removes its space and hides its accessibility descendants', () => {
  const f = fixture();
  const dismissedBefore = keyboardDismissals;
  assert.equal(body(f.section).props.children, f.draft);
  assert.deepEqual(body(f.section).props.style, { display: 'none' });
  assert.equal(body(f.section).props.importantForAccessibility, 'no-hide-descendants');
  const header = buttons(f.section)[0];
  assert.equal(header.props.accessibilityLabel, 'Expand Packing');
  assert.equal(header.props.style({ pressed: false }).minHeight, 44);
  header.props.onPress(); f.refresh();
  assert.equal(body(f.section).props.style, undefined);
  assert.equal(body(f.section).props.children, f.draft);
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, true);
  buttons(f.section)[0].props.onPress(); f.refresh();
  assert.equal(body(f.section).props.children.props.value, 'Water; shin guards');
  assert.equal(keyboardDismissals, dismissedBefore + 1, 'minimizing closes the keyboard without clearing input');
});
test('Expand all overrides defaults and individual choices; Minimize all also affects later sections', () => {
  const f = fixture();
  buttons(f.layout)[1].props.onPress(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, true);
  buttons(f.layout)[0].props.onPress(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, false);
  const later = render(ui.CollapsibleSection, { id: 'later', title: 'Upcoming', children: 'Plans' });
  assert.equal(buttons(later.tree)[0].props.accessibilityState.expanded, false);
  buttons(f.section)[0].props.onPress(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, true);
  assert.equal(buttons(f.layout).length, 2, 'restore controls remain outside hidden sections');
});
test('external navigation reveals minimized targets without resetting during ordinary renders', () => {
  const f = fixture(); buttons(f.layout)[0].props.onPress(); f.refresh(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, false);
  f.props.revealKey = 2; f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, true);
});
test('Chinese controls and dark appearance use readable theme colors', () => {
  const f = fixture('zh');
  assert.equal(buttons(f.section)[0].props.accessibilityLabel, '展开 物品清单');
  assert.equal(find(f.section, node => node.type === 'Text')[0].props.style.color, theme.colors.ink);
  assert.deepEqual(buttons(f.layout).map(button => button.props.children.props.children), ['全部收起', '全部展开']);
});

test('a sharing failure arriving after Minimize all remains outside minimized Home tools', async () => {
  const filename = path.join(mobile, 'src/screens/HomeScreen.js');
  let rejectShare;
  const pending = new Promise((_resolve, reject) => { rejectShare = reject; });
  const previous = Module._load;
  Module._load = function (request, parent) {
    if (parent?.filename !== filename) return previous.apply(this, arguments);
    if (request === 'react') return { ...hooks, useEffect() {} };
    if (request === 'react-native') return { View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView', StyleSheet: { create: value => value }, Share: { share: () => pending } };
    if (request === 'lucide-react-native') return new Proxy({}, { get: (_value, key) => key === '__esModule' ? false : String(key) });
    if (request === '@react-native-async-storage/async-storage') return { getItem: async () => null, setItem: async () => {} };
    if (request === '../ui/AppearanceContext') return { useAppearance: () => theme, useThemeStyles: factory => factory(theme.colors) };
    if (request === '../calendar/ui') return { Button: 'Button', IconButton: 'IconButton', SectionLayout: 'SectionLayout', CollapsibleSection: 'CollapsibleSection' };
    return previous.apply(this, arguments);
  };
  let Home;
  try {
    const compiled = new Module(filename, module); compiled.filename = filename; compiled.paths = Module._nodeModulePaths(path.dirname(filename));
    compiled._compile(babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, configFile: false, babelrc: false,
      plugins: [[dependency('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], dependency('@babel/plugin-transform-modules-commonjs')] }).code, filename);
    Home = compiled.exports.default;
  } finally { Module._load = previous; }
  const props = { userId: 'qa', calendar: { id: 'family', name: 'Family', data: { kids: [], activities: [] } } };
  let screen = render(Home, props);
  const share = buttons(screen.tree).find(node => find(node, child => child.type === 'Text' && child.props.children === 'Share today').length);
  assert.ok(share); const operation = share.props.onPress();
  const f = fixture(); buttons(f.layout)[0].props.onPress(); f.refresh();
  assert.equal(body(f.section).props.accessibilityElementsHidden, true);
  rejectShare(new Error('Share sheet unavailable')); await operation;
  screen = render(Home, props, screen.owner);
  const alerts = find(screen.tree, node => node.props?.accessibilityRole === 'alert');
  assert.ok(alerts.some(node => node.props.children === 'Could not open the share sheet.'));
  const sections = find(screen.tree, node => node.type === 'CollapsibleSection');
  assert.ok(sections.every(section => !find(section, node => node.props?.accessibilityRole === 'alert').length));
});

test('layout actions work with the global bar hidden and close their containing menu after applying', () => {
  const f = fixture(); f.props.showControls = false; f.refresh();
  assert.equal(buttons(f.layout).length, 0);
  let applied = 0;
  const actionProps = { title: 'Screen layout', onApplied: () => { applied++; } };
  let actions = render(ui.SectionLayoutActions, actionProps);
  assert.ok(find(actions.tree, node => node.props?.accessibilityRole === 'header' && node.props.children === 'Screen layout').length);
  const dismissedBefore = keyboardDismissals;
  buttons(actions.tree)[0].props.onPress(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, false);
  assert.equal(applied, 1); assert.equal(keyboardDismissals, dismissedBefore + 1);
  actions = render(ui.SectionLayoutActions, actionProps, actions.owner);
  buttons(actions.tree)[1].props.onPress(); f.refresh();
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, true);
  assert.equal(applied, 2); assert.equal(keyboardDismissals, dismissedBefore + 1);
});
test('layout menu opens, applies an action, and closes without losing access to restore', () => {
  const f = fixture('zh');
  let menu = render(ui.SectionLayoutMenu, {});
  const trigger = find(menu.tree, node => node.type === ui.IconButton)[0];
  assert.equal(trigger.props.label, '屏幕布局');
  assert.equal(find(menu.tree, node => node.type === ui.Sheet)[0].props.visible, false);
  trigger.props.onPress(); menu = render(ui.SectionLayoutMenu, {}, menu.owner);
  assert.equal(find(menu.tree, node => node.type === ui.Sheet)[0].props.visible, true);
  const content = find(menu.tree, node => node.type === ui.SectionLayoutActions)[0];
  const actions = render(ui.SectionLayoutActions, content.props);
  buttons(actions.tree)[0].props.onPress(); f.refresh();
  menu = render(ui.SectionLayoutMenu, {}, menu.owner);
  assert.equal(find(menu.tree, node => node.type === ui.Sheet)[0].props.visible, false);
  assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, false);
  assert.ok(find(menu.tree, node => node.type === ui.IconButton)[0]);
});
test('disabled layout controls cannot change presentation, and controls outside a layout render nothing', () => {
  const f = fixture(); let applied = false;
  const actions = render(ui.SectionLayoutActions, { disabled: true, onApplied: () => { applied = true; } });
  for (const button of buttons(actions.tree)) {
    assert.equal(button.props.disabled, true); button.props.onPress();
  }
  f.refresh(); assert.equal(buttons(f.section)[0].props.accessibilityState.expanded, false); assert.equal(applied, false);
  context = null;
  assert.equal(render(ui.SectionLayoutActions, { title: 'Screen layout' }).tree, null);
  assert.equal(render(ui.SectionLayoutMenu, {}).tree, null);
});
