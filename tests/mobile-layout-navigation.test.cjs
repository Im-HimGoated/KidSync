const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const mobile = path.resolve(__dirname, '../mobile');
const React = require(path.join(mobile, 'node_modules/react'));
function dependency(name) {
  const folder = fs.readdirSync(path.join(mobile, 'node_modules/.pnpm')).find(value => value.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(mobile, 'node_modules/.pnpm', folder, 'node_modules', name));
}
const babel = dependency('@babel/core');
const theme = require('../mobile/src/ui/theme').createTheme({ mode: 'dark' });
let host;
const hooks = { ...React,
  useState(initial) { const owner = host, index = owner.cursor++; const cell = owner.cells[index] ||= { value: typeof initial === 'function' ? initial() : initial };
    return [cell.value, next => { cell.value = typeof next === 'function' ? next(cell.value) : next; }]; },
  useRef(initial) { return host.cells[host.cursor++] ||= { current: initial }; },
  useMemo: fn => fn(), useCallback: fn => fn, useEffect() {}, useLayoutEffect() {},
};
const ui = { Button: 'Button', ChoiceRow: 'ChoiceRow', Field: 'Field', IconButton: 'IconButton', Sheet: 'Sheet',
  SectionLayout: 'SectionLayout', SectionLayoutMenu: 'SectionLayoutMenu', SectionLayoutActions: 'SectionLayoutActions', CollapsibleSection: 'CollapsibleSection',
  useCalendarUi: () => ({ ...theme, u: {} }), personColor: () => theme.palettes.blue };
function compile(relative) {
  const filename = path.join(mobile, 'src', relative), oldLoad = Module._load;
  Module._load = function (request, parent) {
    if (parent?.filename !== filename) return oldLoad.apply(this, arguments);
    if (request === 'react') return hooks;
    if (request === 'react-native') return { ActivityIndicator: 'Spinner', Pressable: 'Pressable', ScrollView: 'ScrollView', RefreshControl: 'RefreshControl', Text: 'Text', TextInput: 'TextInput', View: 'View', Switch: 'Switch',
      StyleSheet: { create: x => x }, Share: { share: async () => {} }, Linking: { openURL: async () => assert.fail('Layout must not navigate to a website') } };
    if (request === 'lucide-react-native') return new Proxy({}, { get: (_v, key) => key === '__esModule' ? false : String(key) });
    if (['../calendar/ui', './ui'].includes(request)) return ui;
    if (request === '../ui/AppearanceContext' || request === './AppearanceContext') return { useAppearance: () => theme, useThemeStyles: fn => fn(theme.colors) };
    const stubs = {
      './ActivityEditor': { ActivityEditor: 'ActivityEditor', ActivityDetails: 'ActivityDetails' },
      './CalendarViews': { CalendarViewPicker: 'ViewPicker', DateStrip: 'DateStrip', FullMonthPage: 'FullMonthPage', WeekGrid: 'WeekGrid' },
      './PlanningTools': { __esModule: true, default: 'PlanningTools', planningCopy: { en: {}, zh: {} } },
      '../ui/CalendarToolbox': { __esModule: true, default: 'CalendarToolbox', toolboxCopy: { en: { title: 'Calendar tools' }, zh: { title: '日历工具' } } },
      '../ui/CalendarComments': { __esModule: true, default: 'CalendarComments', calendarCommentsCopy: { en: {}, zh: {} } },
      './DocumentImport': { __esModule: true, default: 'DocumentImport', documentCopy: { en: {}, zh: {} } },
      './CalendarFiles': { __esModule: true, default: 'CalendarFiles', calendarFilesAvailable: false },
    };
    if (stubs[request]) return stubs[request];
    if (['./ActivityLists', './CalendarRecords', './QuickAdd', './FamilyPoll', './FamilyTime', '../family/FamilyProfiles'].includes(request)) return request;
    return oldLoad.apply(this, arguments);
  };
  try {
    const compiled = new Module(filename, module); compiled.filename = filename; compiled.paths = Module._nodeModulePaths(path.dirname(filename));
    compiled._compile(babel.transformSync(fs.readFileSync(filename, 'utf8'), { filename, babelrc: false, configFile: false,
      plugins: [[dependency('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], dependency('@babel/plugin-transform-modules-commonjs')] }).code, filename);
    return compiled.exports;
  } finally { Module._load = oldLoad; }
}
const Family = compile('screens/FamilyScreen.js').default;
const Calendar = compile('calendar/CalendarScreen.js').default;
const Toolbox = compile('ui/CalendarToolbox.js').default;
function render(component, props, owner = { cells: [] }) { host = owner; owner.cursor = 0; return { tree: component(props), owner }; }
function find(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  return [...(predicate(tree) ? [tree] : []), ...[tree.props?.children].flat(Infinity).flatMap(child => find(child, predicate))];
}
const type = (tree, name) => find(tree, node => node.type === name);
const calendar = { id: 'family', name: 'Morgan family', data: { kids: [], activities: [] } };
const account = { id: 'owner', email: 'owner@demo.example' };

test('Family keeps section restoration beside its header without a permanent controls bar', () => {
  const screen = render(Family, { account, client: {}, calendar, calendars: [calendar] });
  assert.equal(screen.tree.type, 'SectionLayout');
  assert.equal(screen.tree.props.showControls, false);
  assert.equal(type(screen.tree, 'SectionLayoutMenu').length, 1);
  assert.equal(type(screen.tree, 'SectionLayoutMenu')[0].props.disabled, false);
  assert.ok(type(screen.tree, 'IconButton').some(node => node.props.label === 'Refresh family access'));
});

test('Calendar tools expose presentation actions and close the current tools sheet after applying them', () => {
  let writes = 0;
  const props = { userId: account.id, account, client: {}, calendars: [calendar], calendarId: calendar.id,
    initialDate: '2026-12-14', preferences: { view: 'day' }, onSchedule() { writes++; } };
  const accountElement = Calendar(props);
  let screen = render(accountElement.type, accountElement.props);
  assert.equal(screen.tree.props.showControls, false);
  const tools = type(screen.tree, 'IconButton').find(node => node.props.label === 'Calendar tools');
  assert.ok(tools); tools.props.onPress();
  screen = render(accountElement.type, accountElement.props, screen.owner);
  const toolbox = type(screen.tree, 'CalendarToolbox')[0]; assert.ok(toolbox);
  const content = render(Toolbox, toolbox.props);
  const actions = type(content.tree, 'SectionLayoutActions')[0];
  assert.equal(actions.props.title, 'Screen layout');
  assert.equal(actions.props.disabled, false);
  actions.props.onApplied();
  screen = render(accountElement.type, accountElement.props, screen.owner);
  assert.equal(type(screen.tree, 'CalendarToolbox').length, 0);
  assert.equal(writes, 0, 'changing presentation must not save calendar data');
});

test('Layout actions are disabled while a tool is opening so they cannot dismiss a replacement screen', async () => {
  let resolve, closed = 0;
  const pending = new Promise(r => { resolve = r; });
  const props = { embedded: true, onClose: () => { closed++; }, onTool: () => pending, nativeAvailability: { 'quick-add': true } };
  let screen = render(Toolbox, props);
  const quickAdd = find(screen.tree, node => node.props?.accessibilityLabel === 'Quick Add')[0];
  assert.ok(quickAdd); const operation = quickAdd.props.onPress();
  screen = render(Toolbox, props, screen.owner);
  assert.equal(type(screen.tree, 'SectionLayoutActions')[0].props.disabled, true);
  resolve(true); await operation;
  screen = render(Toolbox, props, screen.owner);
  assert.equal(type(screen.tree, 'SectionLayoutActions')[0].props.disabled, false);
  assert.equal(closed, 0);
});

test('Chinese calendar tools label their layout actions without changing navigation intents', () => {
  const screen = render(Toolbox, { language: 'zh', embedded: true });
  assert.equal(type(screen.tree, 'SectionLayoutActions')[0].props.title, '屏幕布局');
});
