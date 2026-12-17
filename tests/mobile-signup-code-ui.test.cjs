const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

// Exercise SignUpScreen's real handlers with a local hook host. No mail, real
// credentials or network services are used in these tests.
const mobile = path.resolve(__dirname, '../mobile');
const installed = path.join(mobile, 'node_modules/.pnpm');
function dependency(name) {
  const folder = fs.readdirSync(installed).find(value => value.startsWith(name.replace('/', '+') + '@'));
  return require(path.join(installed, folder, 'node_modules', name));
}
const filename = path.join(mobile, 'src/screens/SignUpScreen.js');
const { code } = dependency('@babel/core').transformSync(fs.readFileSync(filename, 'utf8'), {
  filename, babelrc: false, configFile: false,
  plugins: [[dependency('@babel/plugin-transform-react-jsx'), { runtime: 'automatic' }], dependency('@babel/plugin-transform-modules-commonjs')]
});
const address = 'parent+new@example.test';
const confirmLabel = 'Verify and open Calendar';
const codeLabel = 'Confirmation code';
const testTime = 1_730_000_000_000;
function find(node, matches) {
  if (!node || typeof node !== 'object') return null;
  if (matches(node)) return node.props;
  for (const child of [node.props?.children].flat(Infinity)) {
    const found = find(child, matches);
    if (found) return found;
  }
  return null;
}
function mount(t, overrides = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: testTime });
  const cells = [], effects = [], listeners = {};
  let cursor;
  const hooks = {
    useState(initial) {
      const cell = cells[cursor++] ||= { value: typeof initial === 'function' ? initial() : initial };
      return [cell.value, next => { cell.value = typeof next === 'function' ? next(cell.value) : next; }];
    },
    useRef(initial) { return cells[cursor++] ||= { current: initial }; },
    useEffect(effect, deps) {
      const index = cursor++, prev = cells[index];
      if (!prev || deps.some((item, i) => item !== prev.deps[i])) {
        effects.push(() => { prev?.cleanup?.(); cells[index] = { deps, cleanup: effect() }; });
      }
    }
  };
  const events = { currentState: 'active', addEventListener(key, fn) {
    listeners[key] = fn;
    return { remove() { delete listeners[key]; } };
  } };
  const mocks = {
    react: hooks,
    'react-native': {
      KeyboardAvoidingView: 'KeyboardAvoidingView', View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable',
      ScrollView: 'ScrollView', ActivityIndicator: 'Spinner', StyleSheet: { create: value => value }, Platform: { OS: 'ios' },
      AppState: events, Linking: events, Keyboard: { dismiss() {} }
    },
    'lucide-react-native': { ArrowLeft: 'Left', ArrowRight: 'Right', CircleAlert: 'Alert', Eye: 'Eye', EyeOff: 'EyeOff' },
    '../ui/AppearanceContext': { useAppearance: () => ({ colors: {} }), useThemeStyles: create => create({}) }
  };
  const screen = new Module(filename, module);
  screen.filename = filename; screen.paths = Module._nodeModulePaths(path.dirname(filename));
  const load = screen.require.bind(screen);
  screen.require = name => mocks[name] || load(name);
  screen._compile(code, filename);
  const props = {
    email: address, language: 'en', busy: false, error: '',
    onEmailChange(value) { props.email = value; props.error = ''; },
    onClearCodeError() { props.error = ''; },
    onCreateAccount: async () => ({ email: address, status: 'confirmation', usesSignupCode: true }),
    ...overrides
  };
  const render = () => {
    cursor = 0;
    const tree = screen.exports.default(props);
    for (const effect of effects.splice(0)) effect();
    return tree;
  };
  const text = label => node => node.type === 'Text' && node.props.children === label;
  const field = label => find(render(), node => node.type === 'TextInput' && node.props.accessibilityLabel === label);
  const button = label => find(render(), node => node.type === 'Pressable' && find(node, text(label)));
  t.after(() => { for (const cell of cells) cell?.cleanup?.(); });
  return { field, button, props, listeners, has: label => !!find(render(), text(label)), cells, copy: screen.exports.signUpCopy,
    async create() {
      for (const label of ['Password', 'Confirm password']) field(label).onChangeText('example-pass-123');
      await button('Create account').onPress();
      render();
    }
  };
}

for (const fromExpoGo of [false, true]) test(`a fresh ${fromExpoGo ? 'Expo Go' : 'standalone'} signup waits for a code without a password retry`, async t => {
  const verify = t.mock.fn(async () => 'signedIn'), signIn = t.mock.fn();
  const app = mount(t, { fromExpoGo, onVerifySignupCode: verify, onConfirmSignIn: signIn });
  await app.create();
  assert.ok(app.has(address));
  assert.ok(app.has('Deleted your account? Restart signup with the same email. Already confirmed? Sign in below.'));
  assert.ok(!app.button('I’ve confirmed my email — sign in'));
  assert.equal(app.field('Password'), null);
  assert.ok(!app.cells.some(cell => cell.value === 'example-pass-123'));
  assert.equal(app.field(codeLabel).textContentType, 'oneTimeCode');
  assert.equal(app.field(codeLabel).autoComplete, 'one-time-code');
  assert.equal(app.field(codeLabel).placeholder, '8-digit code from email');
  app.listeners.change('background'); app.listeners.change('active');
  app.listeners.url({ url: 'com.kidssync.app://sign-in' });
  t.mock.timers.tick(120000);
  assert.equal(signIn.mock.callCount(), 0);
  app.field(codeLabel).onChangeText(' 0048-2156 ');
  assert.equal(app.field(codeLabel).value, '00482156');
  assert.equal(verify.mock.callCount(), 0);
  await app.button(confirmLabel).onPress();
  assert.deepEqual(verify.mock.calls[0].arguments, [address, '00482156']);
  assert.equal(app.field(codeLabel).value, '');
});

test('malformed codes stay local, edits clear errors and submit races are guarded', async t => {
  let finish;
  const verify = t.mock.fn(() => new Promise(resolve => { finish = resolve; }));
  const app = mount(t, { initialCodeEmail: address, onVerifySignupCode: verify });
  for (const bad of ['', '123456', '1234567', '123a4567', '123456789', '1234567890']) {
    app.field(codeLabel).onChangeText(bad);
    await app.field(codeLabel).onSubmitEditing();
    assert.ok(app.has('Enter the 8-digit code from your email.'));
  }
  assert.equal(verify.mock.callCount(), 0);
  app.field(codeLabel).onChangeText('00123456');
  const submit = app.button(confirmLabel).onPress, pending = submit();
  await submit();
  assert.equal(verify.mock.callCount(), 1);
  assert.deepEqual(verify.mock.calls[0].arguments, [address, '00123456']);
  app.props.busy = true;
  assert.equal(app.field(codeLabel).editable, false);
  assert.equal(app.button('Send a new code').disabled, true);
  finish('codeInvalid'); await pending;
  app.props.busy = false; app.props.error = 'Try the latest code.';
  assert.ok(app.has(app.props.error));
  app.field(codeLabel).onChangeText('00001234');
  assert.ok(!app.has('Try the latest code.'));
});

test('resend cools down, guards duplicate taps and replaces the input only on success', async t => {
  const resend = t.mock.fn(async () => 'sent');
  const app = mount(t, { onResendSignupCode: resend });
  await app.create();
  assert.equal(app.button('Resend in 60s').disabled, true);
  t.mock.timers.tick(59000);
  await app.button('Resend in 1s').onPress();
  assert.equal(resend.mock.callCount(), 0);
  t.mock.timers.tick(1000);
  app.field(codeLabel).onChangeText('00000004');
  const send = app.button('Send a new code').onPress;
  await Promise.all([send(), send()]); await send();
  assert.equal(resend.mock.callCount(), 1);
  assert.deepEqual(resend.mock.calls[0].arguments, [address]);
  assert.equal(app.field(codeLabel).value, '');
  assert.ok(app.has('If another code arrives, use the latest one.'));
  assert.ok(app.button('Resend in 60s').disabled);
  t.mock.timers.tick(60000);
  app.field(codeLabel).onChangeText('12777982');
  app.props.onResendSignupCode = async () => { throw Error('private service response'); };
  await app.button('Send a new code').onPress();
  assert.ok(app.has('Couldn’t send a new code. Please try again.'));
  assert.equal(app.field(codeLabel).value, '12777982');
});

test('a fresh signup rate-limited on resend keeps its code and starts another 60-second wait', async t => {
  const send = t.mock.fn(async () => 'rateLimited');
  const app = mount(t, { onResendSignupCode: send });
  await app.create();
  app.field(codeLabel).onChangeText('00223344');
  t.mock.timers.tick(60000);
  const resend = app.button('Send a new code').onPress;
  await resend();
  assert.equal(app.button('Resend in 60s').disabled, true);
  assert.ok(app.has(app.copy.en.rateLimited));
  assert.equal(app.field(codeLabel).value, '00223344');
  assert.ok(!app.has(app.copy.en.resent));
  t.mock.timers.tick(59999);
  await resend();
  assert.equal(send.mock.callCount(), 1);
  t.mock.timers.tick(1);
  assert.equal(app.button('Send a new code').disabled, false);
});

test('a restored signup resumes the original send cooldown and never starts a new one on mount', async t => {
  const send = t.mock.fn(async () => 'sent');
  const app = mount(t, { initialCodeEmail: address, initialCodeSentAt: testTime - 42000, onResendSignupCode: send });
  const resend = app.button('Resend in 18s');
  assert.equal(resend.disabled, true);
  t.mock.timers.tick(17000);
  await resend.onPress();
  assert.equal(send.mock.callCount(), 0);
  t.mock.timers.tick(1000);
  await app.button('Send a new code').onPress();
  assert.deepEqual(send.mock.calls[0].arguments, [address]);
  assert.equal(app.button('Resend in 60s').disabled, true);
});

test('a restored signup past cooldown can resend immediately, and an HTTP 429 cannot erase its digits', async t => {
  const app = mount(t, { initialCodeEmail: address, initialCodeSentAt: testTime - 60001,
    onResendSignupCode: async () => { throw Object.assign(new Error('private details'), { status: 429 }); } });
  app.field(codeLabel).onChangeText('00418765');
  await app.button('Send a new code').onPress();
  assert.ok(app.has(app.copy.en.rateLimited));
  assert.equal(app.field(codeLabel).value, '00418765');
  assert.equal(app.button('Resend in 60s').disabled, true);
});

test('both locales explain wrong or expired codes and verification throttling also pauses resend', async t => {
  const app = mount(t, { initialCodeEmail: address, onVerifySignupCode: async () => 'rateLimited' });
  assert.match(app.copy.en.codeExpired, /incorrect or expired/);
  assert.match(app.copy.zh.codeExpired, /不正确或已过期/);
  app.field(codeLabel).onChangeText('00001234');
  await app.button(confirmLabel).onPress();
  assert.equal(app.button('Resend in 60s').disabled, true);
  assert.equal(app.field(codeLabel).value, '00001234');
});

test('restoring a code screen uses the pending email for Chinese password fallback', async t => {
  const signIn = t.mock.fn(), resend = t.mock.fn();
  const app = mount(t, { language: 'zh', email: 'other@example.test', initialCodeEmail: address, onSignIn: signIn, onResendSignupCode: resend });
  assert.ok(app.has('如果已删除账户，请用原邮箱重新注册。邮箱已验证？请在下方登录。'));
  assert.ok(app.button('更改邮箱或重新注册'));
  assert.equal(app.field('邮箱验证码').placeholder, '邮件中的 8 位数字验证码');
  app.field('邮箱验证码').onChangeText('000013');
  await app.button('验证并打开日历').onPress();
  assert.ok(app.has('请输入邮件中的 8 位数字验证码。'));
  assert.ok(app.button('验证并打开日历'));
  const send = app.button('重新发送验证码').onPress;
  app.button('手动输入密码登录').onPress();
  assert.equal(signIn.mock.callCount(), 1);
  assert.equal(app.props.email, address);
  assert.equal(app.field('邮箱验证码').value, '');
  await send();
  assert.equal(resend.mock.callCount(), 0);
});

test('switching email clears the pending address, digits and stale button handlers', async t => {
  const discard = t.mock.fn(), verify = t.mock.fn(), resend = t.mock.fn();
  const app = mount(t, { initialCodeEmail: address, onDiscardPending: discard, onVerifySignupCode: verify, onResendSignupCode: resend });
  app.field(codeLabel).onChangeText('00143466');
  const send = app.button('Send a new code').onPress, submit = app.button(confirmLabel).onPress;
  app.button('Change email or restart').onPress();
  assert.deepEqual(discard.mock.calls[0].arguments, [address]);
  assert.equal(app.field(codeLabel), null);
  assert.equal(app.field('Email address').value, address);
  app.field('Email address').onChangeText('changed@example.test');
  assert.equal(app.field('Email address').value, 'changed@example.test');
  assert.equal(app.field('Password').value, '');
  await send(); await submit();
  assert.equal(resend.mock.callCount() + verify.mock.callCount(), 0);
});

test('restarting signup with the same email submits a fresh registration and retires the old controls', async t => {
  const create = t.mock.fn(async () => ({ email: address, status: 'confirmation', usesSignupCode: true }));
  const verify = t.mock.fn(async () => 'signedIn'), resend = t.mock.fn();
  const app = mount(t, { initialCodeEmail: address, onCreateAccount: create, onVerifySignupCode: verify, onResendSignupCode: resend });
  app.field(codeLabel).onChangeText('00009999');
  const restart = app.button('Change email or restart').onPress;
  const oldVerify = app.button(confirmLabel).onPress, oldResend = app.button('Send a new code').onPress;
  restart();
  assert.equal(app.field('Email address').value, address);
  assert.equal(app.field('Password').value, '');
  assert.equal(create.mock.callCount() + resend.mock.callCount(), 0);
  await app.create();
  assert.equal(create.mock.callCount(), 1);
  assert.equal(app.field(codeLabel).value, '');
  t.mock.timers.tick(61000);
  await oldVerify(); await oldResend(); restart();
  assert.equal(verify.mock.callCount() + resend.mock.callCount(), 0);
  app.field(codeLabel).onChangeText('00008888');
  await app.button(confirmLabel).onPress();
  assert.deepEqual(verify.mock.calls[0].arguments, [address, '00008888']);
});

test('an older link-only response still offers its existing manual sign-in action', async t => {
  const signIn = t.mock.fn(async () => 'signedIn');
  const app = mount(t, { onCreateAccount: async () => ({ status: 'confirmation', email: address }), onConfirmSignIn: signIn });
  await app.create();
  assert.equal(app.field(codeLabel), null);
  await app.button('I’ve confirmed my email — sign in').onPress();
  assert.deepEqual(signIn.mock.calls[0].arguments, [address, 'example-pass-123', false]);
});

test('Gmail spelling warnings block both submit paths until an explicit choice and a new submission', async t => {
  const requests = [];
  const app = mount(t, { onCreateAccount: async () => { requests.push(app.props.email); } });
  const corrected = 'Family.Parent+test@gmail.com';
  for (const domain of ['gmai.com', 'gmial.com', 'GMal.com', 'gmail.con']) {
    const before = requests.length, typed = ' Family.Parent+test@' + domain + ' ';
    app.field('Email address').onChangeText(typed);
    await app.create();
    await app.field('Confirm password').onSubmitEditing();
    assert.equal(requests.length, before);
    assert.equal(app.field('Email address').value, typed);
    assert.ok(app.has('Did you mean ' + corrected + '?'));
    app.button('Use gmail.com').onPress();
    assert.equal(app.field('Email address').value, corrected);
    assert.equal(app.button('Use gmail.com'), null);
    assert.equal(requests.length, before);
    await app.button('Create account').onPress();
    assert.equal(requests.length, before + 1);
    assert.equal(requests[before], corrected);
  }
});

test('keeping the original address applies to that entry only and ignores unrelated domains', async t => {
  const requests = [];
  const app = mount(t, { onCreateAccount: async () => { requests.push(app.props.email); } });
  const original = 'recipient@gmai.com';
  app.field('Email address').onChangeText(original);
  app.button('Keep my address').onPress();
  assert.equal(requests.length, 0);
  assert.equal(app.button('Use gmail.com'), null);
  await app.create();
  assert.deepEqual(requests, [original]);
  for (const value of ['recipient@gmai.com.au', 'recipient@sub.gmai.com', 'recipient@gmail.com']) {
    app.field('Email address').onChangeText(value);
    assert.equal(app.button('Keep my address'), null);
  }
  app.field('Email address').onChangeText(original);
  await app.button('Create account').onPress();
  assert.ok(app.button('Keep my address'));
  assert.deepEqual(requests, [original]);
});

test('a restored mistyped address cannot resend without a choice or transfer a code to the correction', async t => {
  const discard = t.mock.fn(), resend = t.mock.fn(), verify = t.mock.fn();
  const app = mount(t, { initialCodeEmail: 'care@gmial.com', language: 'zh',
    onDiscardPending: discard, onResendSignupCode: resend, onVerifySignupCode: verify });
  assert.ok(app.has('你想输入的是 care@gmail.com 吗？'));
  assert.ok(app.button('保留原地址'));
  await app.button('重新发送验证码').onPress();
  app.field('邮箱验证码').onChangeText('00001234');
  const oldSubmit = app.button('验证并打开日历').onPress;
  app.button('改用 gmail.com').onPress();
  await oldSubmit();
  assert.equal(resend.mock.callCount() + verify.mock.callCount(), 0);
  assert.deepEqual(discard.mock.calls[0].arguments, ['care@gmial.com']);
  assert.equal(app.field('邮箱地址').value, 'care@gmail.com');
  assert.equal(app.field('邮箱验证码'), null);
});
