import React, { useEffect, useRef, useState } from 'react';
import { useAppearance, useThemeStyles } from '../ui/AppearanceContext';
import { ActivityIndicator, AppState, Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeft, ArrowRight, CircleAlert, Eye, EyeOff } from 'lucide-react-native';
import signUp from '../lib/sign-up';
import { watchConfirmation } from '../lib/confirmation-watch';
import { privacyPolicyUrl } from '../lib/website-tools';

export const signUpCopy = {
  en: {
    review: 'Review answers', back: 'Back to sign in', saved: 'Setup answers saved on this device.', preview: 'Preview the calendar first', previewHint: '10 minutes without an account',
    heading: 'Create your account', privacy: 'Privacy policy', privacyFailed: 'Couldn’t open the privacy policy. Tap to try again.',
    email: 'Email address', emailPlaceholder: 'name@example.com', password: 'Password', passwordPlaceholder: 'Create a password',
    confirmation: 'Confirm password', confirmationPlaceholder: 'Re-enter your password', passwordHint: 'Use at least 8 characters.',
    create: 'Create account', creating: 'Creating account…',
    returning: 'Already have an account?', signIn: 'Sign in', show: 'Show password', hide: 'Hide password',
    showConfirmation: 'Show confirmation password', hideConfirmation: 'Hide confirmation password',
    emailRequired: 'Enter your email address.', emailInvalid: 'Enter a valid email address.', passwordRequired: 'Create a password.',
    passwordShort: 'Use at least 8 characters.', confirmationRequired: 'Re-enter your password.', passwordMismatch: 'The passwords do not match.',
    weakPassword: 'Choose a stronger password. Try a longer password with letters, numbers and symbols.',
    alreadyRegistered: 'This email is already registered. Sign in below, or use Forgot password on the sign-in screen.',
    signupDisabled: 'Account creation is currently unavailable. Please try again later.',
    rateLimited: 'Too many attempts. Please wait a little and try again.', connectionFailed: 'Could not connect. Check your internet connection and try again.',
    authFailed: 'Could not create your account. Please try again.',
    checkEmail: 'Check your email', confirmationIntro: 'Open the confirmation link in your email, then come back to KidsSync.',
    nativeConfirmationIntro: 'Confirm your email, then return to KidsSync. This screen will check your confirmation and open Calendar.',
    expoConfirmationIntro: 'Confirm your email and tap Open Expo Go if prompted. If the project list appears, choose KidsSync. This screen will check your confirmation and open Calendar.',
    confirmSignIn: 'I’ve confirmed my email — sign in', signingIn: 'Signing in…', passwordSignIn: 'Sign in with a password',
    confirmationExisting: 'If you already have an account, use your existing password. Check spam if you’re waiting for a new account email.',
    changeEmail: 'Use a different email'
  },
  zh: {
    review: '核对答案', back: '返回登录', saved: '设置答案已保存在此设备上。', preview: '先体验日历', previewHint: '无需账户，体验 10 分钟',
    heading: '创建你的账户', privacy: '隐私政策', privacyFailed: '无法打开隐私政策。请点按重试。',
    email: '邮箱地址', emailPlaceholder: 'name@example.com', password: '密码', passwordPlaceholder: '创建密码',
    confirmation: '确认密码', confirmationPlaceholder: '再次输入密码', passwordHint: '请至少使用 8 个字符。',
    create: '创建账户', creating: '正在创建账户…',
    returning: '已有账户？', signIn: '登录', show: '显示密码', hide: '隐藏密码',
    showConfirmation: '显示确认密码', hideConfirmation: '隐藏确认密码',
    emailRequired: '请输入邮箱地址。', emailInvalid: '请输入有效的邮箱地址。', passwordRequired: '请创建密码。',
    passwordShort: '请至少使用 8 个字符。', confirmationRequired: '请再次输入密码。', passwordMismatch: '两次输入的密码不一致。',
    weakPassword: '请选择更强的密码，尝试使用更长的字母、数字和符号组合。',
    alreadyRegistered: '此邮箱已注册，请在下方登录，或在登录页面选择忘记密码。',
    signupDisabled: '暂时无法创建账户，请稍后重试。',
    rateLimited: '尝试次数过多，请稍后重试。', connectionFailed: '无法连接，请检查网络后重试。',
    authFailed: '无法创建账户，请重试。',
    checkEmail: '请查收邮件', confirmationIntro: '打开邮件中的确认链接，然后回到 KidsSync。',
    nativeConfirmationIntro: '确认邮箱后回到 KidsSync。此页面将检查确认状态，然后打开日历。',
    expoConfirmationIntro: '确认邮箱后，如有提示，请轻点“打开 Expo Go”。如果出现项目列表，请选择 KidsSync。此页面将检查确认状态，然后打开日历。',
    confirmSignIn: '已确认邮箱，登录应用', signingIn: '正在登录…', passwordSignIn: '手动输入密码登录',
    confirmationExisting: '如果已有账户，请使用原密码登录。若在等新账户的确认邮件，请检查垃圾邮件。',
    changeEmail: '使用其他邮箱'
  }
};

export default function SignUpScreen({ language, email, fromExpoGo, onEmailChange, onCreateAccount, onConfirmSignIn, onDiscardPending, onSignIn, onPreview, onBack, backLabel, hasPreferences, busy, error }) {
  const t = signUpCopy[language] || signUpCopy.en;
  const [privacyFailed, setPrivacyFailed] = useState(false);
  const { colors } = useAppearance(), styles = useThemeStyles(createStyles);
  const emailRef = useRef(null), passwordRef = useRef(null), confirmationRef = useRef(null), scroll = useRef(null), submitting = useRef(false);
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false), [showConfirmation, setShowConfirmation] = useState(false);
  const [touched, setTouched] = useState({}), [focused, setFocused] = useState(null);
  const [confirmationEmail, setConfirmationEmail] = useState('');
  const pendingCheck = useRef(null);
  const confirmSignIn = useRef(onConfirmSignIn);
  confirmSignIn.current = onConfirmSignIn;
  const errors = signUp.validateSignUp(email, password, confirmation);

  useEffect(() => {
    let backgrounded = AppState.currentState === 'background';
    const state = AppState.addEventListener('change', next => {
      if (next === 'background') backgrounded = true;
      if (next === 'active' && backgrounded) {
        backgrounded = false;
        pendingCheck.current?.resume();
      }
    });
    const links = Platform.OS === 'web' ? null : Linking.addEventListener('url', event => {
      if (event.url === 'com.kidssync.app://sign-in') pendingCheck.current?.resume();
    });
    return () => { state.remove(); links?.remove(); pendingCheck.current?.cancel(); pendingCheck.current = null; };
  }, []);

  async function submit() {
    if (busy || submitting.current) return;
    setTouched({ email: true, password: true, confirmation: true });
    if (errors.email) { emailRef.current?.focus(); return; }
    if (errors.password) { passwordRef.current?.focus(); return; }
    if (errors.confirmation) { confirmationRef.current?.focus(); return; }
    Keyboard.dismiss();
    submitting.current = true;
    const check = watchConfirmation(() => AppState.currentState === 'active');
    pendingCheck.current?.cancel();
    pendingCheck.current = check;
    try {
      const result = await onCreateAccount(password, confirmation);
      if (result?.status === 'confirmation' && pendingCheck.current === check) {
        // Only this mounted submission retains the password while waiting.
        setConfirmationEmail(result.email); setPassword(''); setConfirmation('');
        setShowPassword(false); setShowConfirmation(false); setTouched({});
        scroll.current?.scrollTo({ y: 0, animated: false });
        check.ready(automatic => confirmSignIn.current(result.email, password, automatic),
          Platform.OS !== 'web' && result.automaticSignIn !== false);
      } else check.cancel();
    } finally { submitting.current = false; }
  }

  function fieldError(key) {
    return touched[key] && errors[key] ? <Text accessibilityRole="alert" style={styles.fieldError}>{t[errors[key]]}</Text> : null;
  }

  function discardPending() {
    pendingCheck.current?.cancel();
    if (confirmationEmail) onDiscardPending?.(confirmationEmail);
    setConfirmationEmail('');
  }

  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} style={styles.scroller} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.scroll}>
      <View style={styles.inner}>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => { discardPending(); onBack(); }} style={styles.back}>
          <ArrowLeft size={18} color={colors.primary} aria-hidden={true} /><Text style={styles.link}>{backLabel || (hasPreferences ? t.review : t.back)}</Text>
        </Pressable>
        <View style={styles.main}>
          <Text accessibilityRole="header" style={styles.heading}>{confirmationEmail ? t.checkEmail : t.heading}</Text>
          {hasPreferences && <Text style={styles.savedText}>{t.saved}</Text>}
          {confirmationEmail ? <View style={styles.confirmation} accessibilityLiveRegion="polite">
            <Text style={styles.emailValue}>{confirmationEmail}</Text>
            <Text style={styles.secondary}>{fromExpoGo ? t.expoConfirmationIntro : Platform.OS === 'web' ? t.confirmationIntro : t.nativeConfirmationIntro}</Text>
            {!!error && <View accessibilityRole="alert" style={styles.errorRow}><CircleAlert size={18} color={colors.error} aria-hidden={true} /><Text style={styles.error}>{error}</Text></View>}
            <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy, busy }}
              onPress={() => pendingCheck.current?.manual()}
              style={({ pressed }) => [styles.primary, (pressed || busy) && styles.pressed]}>
              <Text style={styles.primaryText}>{busy ? t.signingIn : t.confirmSignIn}</Text>
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <ArrowRight size={20} color={colors.onPrimary} aria-hidden={true} />}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => { pendingCheck.current?.cancel(); onEmailChange(confirmationEmail); onSignIn(); }} style={styles.textButton}><Text style={styles.link}>{t.passwordSignIn}</Text></Pressable>
            <Text style={styles.secondary}>{t.confirmationExisting}</Text>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.textButton} onPress={() => { discardPending(); onEmailChange(email); }}><Text style={styles.link}>{t.changeEmail}</Text></Pressable>
          </View> : <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.label}>{t.email}</Text>
              <TextInput placeholderTextColor={colors.muted} selectionColor={colors.primary} ref={emailRef} value={email} onChangeText={onEmailChange} accessibilityLabel={t.email}
                accessibilityHint={touched.email && errors.email ? t[errors.email] : undefined}
                placeholder={t.emailPlaceholder} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
                autoComplete="email" textContentType="emailAddress" editable={!busy} returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()} onFocus={() => setFocused('email')}
                onBlur={() => { setFocused(null); setTouched(value => ({ ...value, email: true })); }}
                style={[styles.input, styles.emailInput, focused === 'email' && styles.focused, touched.email && errors.email && styles.invalid]} />
              {fieldError('email')}
            </View>
            {[['password', password, setPassword, passwordRef, showPassword, setShowPassword], ['confirmation', confirmation, setConfirmation, confirmationRef, showConfirmation, setShowConfirmation]].map(([key, value, update, ref, show, toggle]) => <View key={key} style={styles.field}>
              <Text style={styles.label}>{t[key]}</Text>
              <View style={[styles.inputRow, focused === key && styles.focused, touched[key] && errors[key] && styles.invalid]}>
                <TextInput placeholderTextColor={colors.muted} selectionColor={colors.primary} ref={ref} value={value} onChangeText={update} accessibilityLabel={t[key]}
                  accessibilityHint={touched[key] && errors[key] ? t[errors[key]] : key === 'password' ? t.passwordHint : undefined}
                  placeholder={key === 'password' ? t.passwordPlaceholder : t.confirmationPlaceholder}
                  secureTextEntry={!show} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} editable={!busy}
                  returnKeyType={key === 'password' ? 'next' : 'go'} onSubmitEditing={key === 'password' ? () => confirmationRef.current?.focus() : submit}
                  onFocus={() => setFocused(key)} onBlur={() => { setFocused(null); setTouched(previous => ({ ...previous, [key]: true })); }} style={styles.input} />
                <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ selected: show }}
                  accessibilityLabel={key === 'password' ? show ? t.hide : t.show : show ? t.hideConfirmation : t.showConfirmation}
                  onPress={() => toggle(previous => !previous)} style={styles.eye}>
                  {show ? <EyeOff size={20} color={colors.muted} aria-hidden={true} /> : <Eye size={20} color={colors.muted} aria-hidden={true} />}
                </Pressable>
              </View>
              {key === 'password' && !fieldError(key) && <Text style={styles.hint}>{t.passwordHint}</Text>}
              {fieldError(key)}
            </View>)}
            {!!error && <View accessibilityRole="alert" style={styles.errorRow}><CircleAlert size={18} color={colors.error} aria-hidden={true} /><Text style={styles.error}>{error}</Text></View>}
            <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy, busy }} onPress={submit}
              style={({ pressed }) => [styles.primary, (pressed || busy) && styles.pressed]}>
              <Text style={styles.primaryText}>{busy ? t.creating : t.create}</Text>
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <ArrowRight size={20} color={colors.onPrimary} aria-hidden={true} />}
            </Pressable>
            {!!onPreview && <Pressable accessibilityRole="button" accessibilityLabel={t.preview} accessibilityHint={t.previewHint} disabled={busy} onPress={onPreview} style={styles.preview}><Text style={styles.link}>{t.preview}</Text><Text style={styles.note}>{t.previewHint}</Text></Pressable>}
          </View>}
        </View>
        {!confirmationEmail && <View style={styles.returning}>
          <Text style={styles.secondary}>{t.returning}</Text><Pressable accessibilityRole="button" disabled={busy} onPress={onSignIn} style={styles.textButton}><Text style={styles.signIn}>{t.signIn}</Text></Pressable>
        </View>}
        <Pressable accessibilityRole="link" disabled={busy} style={[styles.textButton, { alignSelf: 'center' }]}
          onPress={async () => {
            setPrivacyFailed(false);
            try { await Linking.openURL(privacyPolicyUrl); } catch { setPrivacyFailed(true); }
          }}><Text style={styles.link}>{t.privacy}</Text></Pressable>
        {privacyFailed && <Text accessibilityRole="alert" style={styles.note}>{t.privacyFailed}</Text>}
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function createStyles(colors) { return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface }, scroller: { flex: 1 }, scroll: { flexGrow: 1, alignItems: 'center' },
  inner: { width: '100%', maxWidth: 420, flexGrow: 1, paddingHorizontal: 24, paddingBottom: 16 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, alignSelf: 'flex-start' },
  main: { paddingTop: 8, paddingBottom: 8 },
  savedText: { color: colors.success, fontSize: 13, lineHeight: 19, marginTop: 5 },
  heading: { fontSize: 29, lineHeight: 36, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 },
  form: { marginTop: 18, gap: 14 }, field: { gap: 6 }, label: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  inputRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, minHeight: 50, color: colors.ink, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12 },
  emailInput: { flex: 0, borderWidth: 1, borderColor: colors.line, borderRadius: 13 }, focused: { borderColor: colors.primary, backgroundColor: colors.inputFocused }, invalid: { borderColor: colors.error },
  eye: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' }, hint: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  primary: { minHeight: 54, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center', padding: 14, backgroundColor: colors.primary, borderRadius: 13, marginTop: 6 },
  primaryText: { color: colors.onPrimary, fontSize: 17, lineHeight: 23, fontWeight: '600', flexShrink: 1 }, pressed: { opacity: 0.7 },
  preview: { minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8 },
  note: { color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: 'center' }, returning: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, justifyContent: 'center', alignItems: 'center' },
  textButton: { minWidth: 44, minHeight: 44, justifyContent: 'center', paddingHorizontal: 3 }, link: { color: colors.primary, fontSize: 14, lineHeight: 21, fontWeight: '500' },
  signIn: { color: colors.primary, fontSize: 15, lineHeight: 22, fontWeight: '600', textDecorationLine: 'underline' }, secondary: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  fieldError: { color: colors.error, fontSize: 13, lineHeight: 19 }, errorRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' }, error: { flex: 1, color: colors.error, fontSize: 14, lineHeight: 21 },
  confirmation: { marginTop: 18, gap: 10, alignItems: 'flex-start' }, emailValue: { fontSize: 17, lineHeight: 25, fontWeight: '600', color: colors.ink, alignSelf: 'stretch' }
}); }
