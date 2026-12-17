import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isRunningInExpoGo } from 'expo';
import {
  ActivityIndicator, AppState, Image,
  Dimensions, Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { CalendarDays, CircleUserRound, Home, UsersRound } from 'lucide-react-native';
import { supabase } from './lib/supabase';
import schedules from '../../shared/backend/schedules';
import WelcomeScreen from './screens/WelcomeScreen';
import SignInScreen, { signInCopy } from './screens/SignInScreen';
import SignUpScreen, { signUpCopy } from './screens/SignUpScreen';
import signUpHelpers from './lib/sign-up';
import { createPendingSignupStore } from './lib/pending-signup';
import signInHelpers from './lib/sign-in';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OnboardingScreen from './screens/OnboardingScreen';
import preferences from './lib/preferences';
import nativeTrial from './lib/native-trial';
import useNativeTrial from './lib/use-native-trial';
import TrialCalendarScreen, { trialCopy } from './screens/TrialCalendarScreen';
import PersonalizeCalendarScreen from './screens/PersonalizeCalendarScreen';
import trialImport from '../../shared/backend/claim-native-trial';
import mobileCalendar from '../../shared/backend/mobile-calendar';
import mobileSettings from '../../shared/backend/mobile-settings';
import CalendarScreen from './calendar/CalendarScreen';
import phoneAccess from './lib/phone-access';
import HomeScreen from './screens/HomeScreen';
import FamilyScreen from './screens/FamilyScreen';
import AccountSettings, { AccountDeletionReceipt } from './ui/AccountSettings';
import accountDeletion from './lib/account-deletion';
import useDeviceLanguage from './ui/use-device-language';
import useScheduleSync from './lib/use-schedule-sync';
import SyncStatus from './ui/SyncStatus';
import WeeklyBrief from './ui/WeeklyBrief';
import { AppearanceProvider, useAppearance } from './ui/AppearanceContext';
import useLocalReminders, { cancelRemindersForAccount } from './lib/use-local-reminders';
import PreviewDraftReview from './ui/PreviewDraftReview';
import calendarTools from './lib/calendar';
import sharedCalendar from '../../shared/backend/mobile-shared-calendar';
import sharedSession from './lib/shared-calendar-session';

const preferenceStore = preferences.createPreferenceStore(AsyncStorage);
const pendingSignups = createPendingSignupStore(AsyncStorage);

const copy = {
  en: {
    signIn: 'Sign in', email: 'Email', password: 'Password', signOut: 'Sign out',
    calendar: 'Calendar', empty: 'No activities yet', noCalendar: 'No calendars yet',
    loading: 'Loading your calendar', live: 'Live', connecting: 'Connecting',
    failed: 'Could not sync. Pull down to retry.', account: 'Create or recover an account',
    allDay: 'All day', recurring: 'Repeats', noTime: 'Time not set',
    readOnly: 'Your family calendar', noDate: 'Date not set', authFailed: 'Sign-in failed. Please try again.',
    back: 'Back to welcome', linkFailed: 'Could not open KidsSync. Please try again.',
    setupSaved: 'Your setup choices are saved for this account on this device.',
    setupFailed: 'Could not finish saving your setup choices.', retrySetup: 'Retry saving choices',
    trialReady: 'Your preview plans are still on this device.', trialSave: 'Save preview to my account', trialPersonalize: 'Make your calendar yours',
    trialSaved: 'Your preview was saved as a separate account calendar.', trialSaving: 'Saving preview…', trialBack: 'Back to your calendar profile',
    trialDraft: 'Review unfinished preview plan',
    trialSaveFailed: 'Could not save the preview to your account. Your plans are still on this device; retry when connected.',
    trialConflict: 'Your account calendar changed. Retry to save alongside its latest plans.',
    trialMarkFailed: 'The calendar is saved to your account, but this device could not mark it complete. Retrying is safe and will not create a duplicate.',
    home: 'Home', family: 'Family', account: 'You', accountA11y: 'Account', accountSettings: 'Calendar preferences', close: 'Close', signedInAs: 'Signed in as'
  },
  zh: {
    signIn: '\u767b\u5f55', email: '\u90ae\u7bb1', password: '\u5bc6\u7801', signOut: '\u9000\u51fa',
    calendar: '\u65e5\u5386', empty: '\u6682\u65e0\u6d3b\u52a8', noCalendar: '\u6682\u65e0\u65e5\u5386',
    loading: '\u6b63\u5728\u52a0\u8f7d\u65e5\u5386', live: '\u5b9e\u65f6\u540c\u6b65', connecting: '\u6b63\u5728\u8fde\u63a5',
    failed: '\u540c\u6b65\u5931\u8d25\uff0c\u8bf7\u4e0b\u62c9\u91cd\u8bd5\u3002',
    account: '\u521b\u5efa\u6216\u627e\u56de\u8d26\u6237', allDay: '\u5168\u5929',
    recurring: '\u91cd\u590d', noTime: '\u672a\u8bbe\u7f6e\u65f6\u95f4', readOnly: '家庭日历',
    noDate: '\u672a\u8bbe\u7f6e\u65e5\u671f', authFailed: '\u767b\u5f55\u5931\u8d25\uff0c\u8bf7\u91cd\u8bd5\u3002',
    back: '\u8fd4\u56de\u6b22\u8fce\u9875', linkFailed: '\u65e0\u6cd5\u6253\u5f00 KidsSync\uff0c\u8bf7\u91cd\u8bd5\u3002',
    setupSaved: '设置选择已为此账户保存在此设备上。',
    setupFailed: '无法完成保存设置选择。', retrySetup: '重试保存选择',
    trialReady: '体验日程仍保存在此设备上。', trialSave: '将体验日历保存到账户', trialPersonalize: '让日历更适合你',
    trialSaved: '体验日历已单独保存在你的账户中。', trialSaving: '正在保存体验日历…', trialBack: '返回日历个人资料',
    trialDraft: '查看未完成的体验计划',
    trialSaveFailed: '无法将体验日历保存到账户。计划仍在此设备上，请联网后重试。',
    trialConflict: '账户日历已更改。请重试，在最新安排旁保存体验日历。',
    trialMarkFailed: '日历已保存到账户，但此设备无法标记为完成。可以安全重试，不会重复创建。',
    home: '首页', family: '家庭', account: '我的', accountA11y: '账户', accountSettings: '日历偏好', close: '关闭', signedInAs: '当前账户'
  }
};

function BottomNavigation({ language, active, onChange, familyPendingCount = 0 }) {
  const t = copy[language], { colors } = useAppearance();
  return <View accessibilityRole="tablist" style={[styles.bottomNav, { backgroundColor: colors.surface, borderTopColor: colors.line }]}>
    {[{ key: 'home', label: t.home, icon: Home }, { key: 'calendar', label: t.calendar, icon: CalendarDays },
      { key: 'family', label: t.family, icon: UsersRound, count: familyPendingCount },
      { key: 'account', label: t.account, accessibilityLabel: t.accountA11y, icon: CircleUserRound }].map(item => {
      const Icon = item.icon, selected = active === item.key;
      const accessibilityLabel = item.count
        ? `${item.accessibilityLabel || item.label}, ${language === 'zh' ? `${item.count} 项待处理` : `${item.count} pending`}`
        : item.accessibilityLabel || item.label;
      return <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={accessibilityLabel}
        onPress={() => onChange(item.key)} style={({ pressed }) => [styles.bottomTab, pressed && { opacity: 0.55 }]}>
        <View accessible={false} importantForAccessibility="no" style={[styles.bottomIcon, selected && styles.bottomIndicator, selected && { backgroundColor: colors.primarySoft }]}>
          <Icon size={21} color={selected ? colors.primary : colors.muted} strokeWidth={selected ? 2.4 : 1.8} />
          {!!item.count && <View style={[styles.bottomBadge, { backgroundColor: colors.error, borderColor: colors.surface }]}><Text style={styles.bottomBadgeText}>{item.count > 9 ? '9+' : item.count}</Text></View>}
        </View>
        <Text style={[styles.bottomTabText, { color: selected ? colors.primary : colors.muted }, selected && styles.bottomTabTextSelected]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

function Workspace() {
  const [language, setLanguage] = useDeviceLanguage();
  const t = copy[language];
  const fromExpoGo = Platform.OS !== 'web' && isRunningInExpoGo();
  const [session, setSession] = useState(null);
  const [booting, setBooting] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const authRequest = useRef(false);
  const calendarAfterSignup = useRef(null);
  const [error, setError] = useState('');
  const [calendarId, setCalendarId] = useState(null);
  const [calendarOwnerId, setCalendarOwnerId] = useState(null);
  const [sharedSource, setSharedSource] = useState(null);
  const [sharedAccess, setSharedAccess] = useState(null);
  const [entryScreen, setEntryScreen] = useState('welcome');
  const [signInLinkRequested, setSignInLinkRequested] = useState(false);
  const [signInFromSignUp, setSignInFromSignUp] = useState(false);
  const [startupSignup, setStartupSignup] = useState(Platform.OS === 'web' ? null : undefined);
  const pendingSignup = useRef(null);
  const [workspaceView, setWorkspaceView] = useState('home');
  const [familyPendingCount, setFamilyPendingCount] = useState(0);
  const [familyTabRequest, setFamilyTabRequest] = useState(null);
  const [pickupSnapshot, setPickupSnapshot] = useState(null);
  const [calendarFocusDate, setCalendarFocusDate] = useState(null);
  const [calendarFocusTime, setCalendarFocusTime] = useState(null);
  const [calendarFocusRequest, setCalendarFocusRequest] = useState(0);
  const [calendarActionRequest, setCalendarActionRequest] = useState(null);
  const calendarActionId = useRef(0);
  const [calendarCommentsRequest, setCalendarCommentsRequest] = useState(null);
  const commentsRequestId = useRef(0);
  const [accountOpen, setAccountOpen] = useState(false);
  const [deletionReceipt, setDeletionReceipt] = useState(null), [deletionRecovery, setDeletionRecovery] = useState(true);
  const deletionRequest = useRef(false);
  const deletionRecoveryQueue = useRef([]);
  const [previewDraftOpen, setPreviewDraftOpen] = useState(false);
  const [syncReviewOpen, setSyncReviewOpen] = useState(false);
  const [onboardingInitial, setOnboardingInitial] = useState(null);
  const [pendingSetup, setPendingSetup] = useState(null);
  const [preferencesUser, setPreferencesUser] = useState(null);
  const [preferenceError, setPreferenceError] = useState(false);
  const [preferenceAttempt, setPreferenceAttempt] = useState(0);
  const [accountPreferences, setAccountPreferences] = useState(null);
  const [guestPreferences, setGuestPreferences] = useState(preferences.DEFAULTS);
  const [accountSetup, setAccountSetup] = useState(false);
  const saveSetupDraft = useCallback(draft => session?.user.id && accountSetup
    ? preferenceStore.saveDraftForUser(session.user.id, draft) : preferenceStore.saveDraft(draft), [session?.user.id, accountSetup]);
  const trial = useNativeTrial(!booting && !session && entryScreen === 'trial');
  const [trialAuthIntent, setTrialAuthIntent] = useState(false), [trialSetupReturn, setTrialSetupReturn] = useState(false);
  const [trialReturnScreen, setTrialReturnScreen] = useState('welcome');
  const [trialSaving, setTrialSaving] = useState(false), [trialImportError, setTrialImportError] = useState('');
  const importRequest = useRef(false), accountScope = useRef(null), sharedRequest = useRef(0), sharedScope = useRef('');
  const displayScope = useRef(null);
  const clearSharedCalendar = useCallback(() => {
    sharedRequest.current += 1;
    sharedScope.current = '';
    setSharedSource(null); setSharedAccess(null);
    setCalendarCommentsRequest(null);
  }, []);
  const requestCalendarFocus = useCallback((value = new Date(), time = null) => {
    const requested = value instanceof Date ? value : calendarTools.parseDateKey(value);
    const target = requested instanceof Date && Number.isFinite(requested.getTime()) ? requested : new Date();
    setCalendarFocusDate(calendarTools.dateKey(target));
    setCalendarFocusTime(typeof time === 'string' ? time : null);
    setCalendarFocusRequest(current => current + 1);
  }, []);
  accountScope.current = session?.user.id || null;
  useEffect(() => {
    let active = true;
    if (typeof AsyncStorage.getAllKeys !== 'function') { setDeletionRecovery(false); return; }
    accountDeletion.pendingCleanup(AsyncStorage).then(ids => {
      if (active && ids.length) {
        deletionRecoveryQueue.current = ids;
        setDeletionReceipt({ userId: ids[0], needsCleanup: true, busy: false });
      }
    }).catch(() => { if (active) setError(t.failed); }).finally(() => { if (active) setDeletionRecovery(false); });
    return () => { active = false; };
  }, []);
  const ownerSync = useScheduleSync({ client: supabase, userId: session?.user.id });
  const ownerActivityActions = useMemo(() => ({
    ...mobileCalendar,
    saveActivity: (_client, _userId, id, event, { original } = {}) => ownerSync.saveActivity(id, event, { original }),
    deleteActivity: (_client, _userId, id, eventId, { original } = {}) => ownerSync.deleteActivity(id, eventId, { original }),
  }), [ownerSync.saveActivity, ownerSync.deleteActivity]);
  async function updateOwnerCalendar(method, id, request) {
    const actor = session?.user.id;
    if (!actor) throw new Error('Sign in first');
    const state = await ownerSync.refresh();
    if (accountScope.current !== actor || state?.pendingCount) throw new Error('Calendar is not ready');
    if (request?.isCurrent && !request.isCurrent()) {
      const failure = new Error('This calendar is no longer open.'); failure.code = 'STALE_SCOPE'; throw failure;
    }
    const row = await method(supabase, actor, id, request);
    if (accountScope.current === actor && (!request?.isCurrent || request.isCurrent())) await ownerSync.acceptConfirmed(row);
    return row;
  }
  const confirmedOwnerEntries = useMemo(() => ownerSync.userId === session?.user.id && ownerSync.confirmedRow?.schedule
    ? schedules.calendarEntries(ownerSync.confirmedRow.schedule) : [], [ownerSync.userId, ownerSync.confirmedRow, session?.user.id]);
  const remindersReady = ownerSync.userId === session?.user.id && ownerSync.loaded && !!ownerSync.confirmedRow
    && !['CONNECTING', 'CACHED', 'OFFLINE', 'AUTH_REQUIRED', 'STORAGE_ERROR', 'ERROR'].includes(ownerSync.status);
  const openReminderTarget = useCallback(target => {
    const userId = session?.user.id;
    if (!userId || accountScope.current !== userId || !target?.calendarId || !target?.eventId) return false;
    const selected = confirmedOwnerEntries.find(item => item.id === target.calendarId);
    const event = selected?.data?.activities?.find(item => String(item?.id) === String(target.eventId));
    const date = calendarTools.parseDateKey(target.date);
    if (!event || !Number.isFinite(date.getTime()) || calendarTools.dateKey(date) !== target.date) return false;
    clearSharedCalendar();
    setCalendarId(selected.id); setCalendarOwnerId(userId); requestCalendarFocus(target.date, event.allDay ? null : event.start); setWorkspaceView('calendar');
    return true;
  }, [session?.user.id, confirmedOwnerEntries, clearSharedCalendar, requestCalendarFocus]);
  const reminders = useLocalReminders({ userId: session?.user.id, calendars: confirmedOwnerEntries,
    ready: remindersReady, language, onNavigate: openReminderTarget });
  const actorId = session?.user.id || null;
  const actorSharedSource = sharedSession.forActor(sharedSource, actorId);
  const actorSharedAccess = sharedSession.forActor(sharedAccess, actorId);
  const sharedKey = actorSharedAccess && actorId
    ? JSON.stringify([actorId, actorSharedAccess.ownerId, actorSharedAccess.calendarId]) : '';
  sharedScope.current = sharedKey;
  const sharedActivityActions = useMemo(() => {
    if (!actorSharedSource || !actorSharedAccess || !actorId || !sharedKey) return null;
    try {
      return sharedCalendar.createSharedCalendarAdapter({ client: supabase, account: session.user, calendar: actorSharedSource,
        isCurrent: () => accountScope.current === actorId && sharedScope.current === sharedKey });
    } catch { return null; }
  }, [actorId, session?.user.email, actorSharedSource?.id, actorSharedSource?.ownerId,
    actorSharedSource?.invitation?.id, actorSharedAccess?.calendarId, actorSharedAccess?.ownerId, sharedKey]);

  const selectOwnerCalendar = useCallback(id => {
    clearSharedCalendar();
    setCalendarId(id); setCalendarOwnerId(session?.user.id || null);
  }, [session?.user.id, clearSharedCalendar]);

  const openSharedCalendar = useCallback(async context => {
    const account = session?.user, calendar = context?.calendar, invitation = context?.invitation;
    if (!account?.id || !account.email || !calendar?.id || !calendar.ownerId || !invitation?.id) {
      throw new Error('Choose an accepted shared calendar.');
    }
    const source = sharedSession.attachActor({ id: calendar.id, ownerId: calendar.ownerId, name: calendar.name, invitation }, account.id);
    const ticket = ++sharedRequest.current;
    const access = await sharedCalendar.readSharedCalendar(supabase, account, source, {
      isCurrent: () => accountScope.current === account.id && sharedRequest.current === ticket,
    });
    if (accountScope.current !== account.id || sharedRequest.current !== ticket) return false;
    setError('');
    setSharedSource(source); setSharedAccess(sharedSession.attachActor(access, account.id));
    setCalendarCommentsRequest(null);
    setCalendarId(access.calendarId); setCalendarOwnerId(access.ownerId);
    setCalendarActionRequest(null);
    requestCalendarFocus(); setWorkspaceView('calendar');
    return true;
  }, [session?.user.id, session?.user.email, requestCalendarFocus]);

  const refreshSharedCalendar = useCallback(async () => {
    const account = session?.user, source = actorSharedSource;
    if (!account?.id || !source || sharedScope.current !== sharedKey) {
      const failure = new Error('This shared calendar is no longer open.'); failure.code = 'STALE_SCOPE'; throw failure;
    }
    const ticket = ++sharedRequest.current;
    try {
      const access = await sharedCalendar.readSharedCalendar(supabase, account, source, {
        isCurrent: () => accountScope.current === account.id && sharedRequest.current === ticket && sharedScope.current === sharedKey,
      });
      if (accountScope.current !== account.id || sharedRequest.current !== ticket || sharedScope.current !== sharedKey) return null;
      setSharedAccess(sharedSession.attachActor(access, account.id));
      return access;
    } catch (failure) {
      if (accountScope.current === account.id && sharedRequest.current === ticket && sharedScope.current === sharedKey) {
        if (sharedSession.isRevoked(failure)) {
          sharedRequest.current += 1;
          setSharedSource(null); setSharedAccess(null);
          setCalendarId(null); setCalendarOwnerId(account.id); setWorkspaceView('family');
          setError(failure.message || t.failed);
        } else {
          setSharedAccess(current => sharedSession.forActor(current, account.id)
            ? { ...current, canWrite: false, stale: true } : current);
        }
      }
      throw failure;
    }
  }, [session?.user.id, session?.user.email, actorSharedSource, sharedKey, t.failed]);

  const acceptSharedSchedule = useCallback(async result => {
    if (!result || !actorId || accountScope.current !== actorId || !sharedKey || sharedScope.current !== sharedKey
      || result.ownerId !== actorSharedAccess?.ownerId || result.calendarId !== actorSharedAccess?.calendarId) return false;
    setSharedAccess(sharedSession.attachActor(result, actorId));
    return true;
  }, [actorId, sharedKey, actorSharedAccess?.ownerId, actorSharedAccess?.calendarId]);

  useEffect(() => {
    if (!sharedKey) return undefined;
    const catchUp = () => {
      if (AppState.currentState === 'active') void refreshSharedCalendar().catch(() => {});
    };
    const listener = AppState.addEventListener('change', next => { if (next === 'active') catchUp(); });
    const interval = setInterval(catchUp, 5000);
    return () => { listener.remove(); clearInterval(interval); };
  }, [sharedKey, refreshSharedCalendar]);

  useEffect(() => {
    if (!session && entryScreen === 'trial' && trial.data?.elapsedMs >= nativeTrial.LIMIT_MS) setEntryScreen('personalize');
  }, [session, entryScreen, trial.data?.elapsedMs]);

  async function beginTrial({ personalize = false, returnTo = 'welcome' } = {}) {
    const data = await trial.start();
    try { setGuestPreferences(await preferenceStore.readPending() || preferences.DEFAULTS); }
    catch { setGuestPreferences(preferences.DEFAULTS); }
    if (!data) return;
    if (data.claimedBy || data.claimOwner) { await beginSignIn(); return; }
    setError(''); setTrialImportError(''); setTrialAuthIntent(false);
    setTrialReturnScreen(returnTo);
    setEntryScreen(personalize || data.elapsedMs >= nativeTrial.LIMIT_MS ? 'personalize' : 'trial');
  }

  async function configureTrial(profile) {
    if (!await trial.saveProfile(profile, false)) return;
    setTrialSetupReturn(true);
    await beginSetup();
  }

  async function returnFromPersonalize(profile) {
    const data = await trial.saveProfileDraft(profile);
    if (!data) return;
    setTrialAuthIntent(false);
    setEntryScreen(session ? 'welcome' : data.elapsedMs >= nativeTrial.LIMIT_MS ? trialReturnScreen : 'trial');
  }

  async function continueTrial(view, profile) {
    const data = await trial.saveProfile(profile, view === 'signup');
    if (!data) return false;
    if (session) return saveTrialToAccount(data);
    setTrialAuthIntent(true);
    if (view === 'signin') await beginSignIn();
    else await beginCreateAccount();
    return true;
  }

  async function saveTrialToAccount(data = trial.data) {
    const userId = session?.user.id;
    if (!userId || !data || importRequest.current) return false;
    importRequest.current = true; setTrialSaving(true); setTrialImportError('');
    try {
      const reserved = await trial.reserveClaim(userId);
      if (!reserved || accountScope.current !== userId) return false;
      const result = await trialImport.claimNativeTrial(supabase, userId, reserved);
      // Bind the local backup even if the signed-in account changed while the
      // successful request was in flight. UI changes still require the old scope.
      const marked = await trial.markClaimed(userId, result.calendarId);
      if (accountScope.current !== userId) return false;
      await ownerSync.acceptConfirmed(result);
      if (accountScope.current !== userId) return false;
      clearSharedCalendar();
      setCalendarId(result.calendarId);
      setCalendarOwnerId(userId);
      requestCalendarFocus();
      setWorkspaceView('calendar');
      void ownerSync.refresh();
      if (!marked) { setTrialImportError(t.trialMarkFailed); return false; }
      setTrialAuthIntent(false); setEntryScreen('welcome');
      return true;
    } catch (failure) {
      if (accountScope.current === userId) setTrialImportError(failure.code === 'CONFLICT' ? t.trialConflict : t.trialSaveFailed);
      return false;
    } finally { importRequest.current = false; setTrialSaving(false); }
  }

  useEffect(() => {
    let active = true;
    let authChanged = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      authChanged = true;
      if (active) {
        if (accountScope.current && accountScope.current !== next?.user.id) {
          setAccountSetup(false); setTrialSetupReturn(false); setOnboardingInitial(null); setEntryScreen('welcome');
        }
        setSession(next); setBooting(false); if (!next) { setPendingSetup(null); setAccountSetup(false); } }
    });
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!active || authChanged) return;
      setSession(data.session);
      if (authError) setError(authError.message);
      setBooting(false);
    }).catch(() => { if (active) { setError(copy.en.authFailed); setBooting(false); } });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    const userId = session?.user.id;
    setPreferencesUser(null); setAccountPreferences(null); setPreferenceError(false);
    if (!userId) return;
    (async () => {
      try {
        const saved = pendingSetup ? await preferenceStore.adoptPending(userId, pendingSetup) : await preferenceStore.readForUser(userId);
        if (!active) return;
        setPreferencesUser(saved ? userId : null);
        setAccountPreferences({ userId, value: saved || preferences.DEFAULTS });
        if (pendingSetup) setPendingSetup(null);
      } catch {
        if (!active) return;
        setAccountPreferences({ userId, value: preferences.DEFAULTS });
        setPreferenceError(true);
      }
    })();
    return () => { active = false; };
  }, [session?.user.id, pendingSetup, preferenceAttempt]);

  async function openAccountPreferences(source) {
    const userId = session?.user.id;
    if (!userId) return false;
    const fromSettings = source === 'settings';
    try {
      const draft = await preferenceStore.readDraftForUser(userId);
      const saved = draft ? null : await preferenceStore.readForUser(userId);
      if (accountScope.current !== userId) return false;
      const answers = saved || preferences.DEFAULTS;
      setOnboardingInitial(draft || { answers, step: 4, review: true, choice: answers.reminders });
      setAccountSetup(true); setTrialSetupReturn(false); setError(''); setEntryScreen('onboarding');
      if (fromSettings) setAccountOpen(false);
      return true;
    } catch {
      if (!fromSettings && accountScope.current === userId) setPreferenceError(true);
      return false;
    }
  }

  async function beginSetup() {
    setAccountSetup(false);
    try {
      const draft = await preferenceStore.readDraft();
      const saved = draft ? null : await preferenceStore.readPending();
      setOnboardingInitial(draft || (saved ? { answers: saved, step: 4, review: true, choice: saved.reminders } : null));
    }
    catch { setOnboardingInitial(null); }
    setError(''); setEntryScreen('onboarding');
  }

  async function beginSignIn(fromSignUp = false, isCurrent = () => true) {
    const pending = await preferenceStore.readPending().catch(() => null);
    if (!isCurrent()) return;
    setPendingSetup(pending);
    setSignInFromSignUp(fromSignUp === true);
    setPassword(''); setError(''); setEntryScreen('signin');
  }

  function forgetPendingSignup() {
    const previous = pendingSignup.current;
    pendingSignup.current = null;
    if (previous) void pendingSignups.clear(previous).catch(() => {});
  }

  function changeSignInEmail(value) {
    if (pendingSignup.current && pendingSignup.current.email !== value.trim().toLowerCase()) forgetPendingSignup();
    setEmail(value); setError('');
  }

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    pendingSignups.read().catch(() => null).then(saved => {
      if (active) setStartupSignup(saved);
    });
    return () => { active = false; };
  }, []);

  // The website's return button only opens the app. The account session is
  // established here by password sign-in, never by trusting a URL parameter.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const open = url => {
      if (active && url === 'com.kidssync.app://sign-in') setSignInLinkRequested(true);
    };
    const subscription = Linking.addEventListener('url', event => open(event.url));
    Linking.getInitialURL().then(open).catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (booting || deletionRecovery || startupSignup === undefined || (!signInLinkRequested && !startupSignup)) return;
    if (session || deletionReceipt || entryScreen !== 'welcome') {
      if (startupSignup && (session || deletionReceipt)) void pendingSignups.clear(startupSignup).catch(() => {});
      setStartupSignup(null);
      setSignInLinkRequested(false);
      return;
    }
    // Restart on the same verification step without restoring a secret.
    // Older link-based receipts continue to the password screen.
    if (startupSignup) {
      pendingSignup.current = startupSignup;
      setEmail(startupSignup.email);
      if (startupSignup.method === 'code') {
        let current = true;
        preferenceStore.readPending().catch(() => null).then(setup => {
          if (!current) return;
          setPendingSetup(setup); setPassword(''); setError('');
          setStartupSignup(null); setSignInLinkRequested(false); setEntryScreen('signup');
        });
        return () => { current = false; };
      }
    }
    let active = true;
    void beginSignIn(false, () => active).finally(() => {
      if (active) { setStartupSignup(null); setSignInLinkRequested(false); }
    });
    return () => { active = false; };
  }, [signInLinkRequested, startupSignup, booting, deletionRecovery, session, deletionReceipt, entryScreen]);

  useEffect(() => {
    if (session?.user.id) forgetPendingSignup();
  }, [session?.user.id]);

  async function beginCreateAccount() {
    forgetPendingSignup();
    try { setPendingSetup(await preferenceStore.readPending()); }
    catch { setPendingSetup(null); }
    setPassword(''); setError(''); setEntryScreen('signup');
  }

  async function completeSetup(answers) {
    if (accountSetup && session?.user.id) {
      const userId = session.user.id;
      await preferenceStore.saveForUser(userId, answers);
      if (accountScope.current !== userId) return;
      setAccountPreferences({ userId, value: preferences.normalizePreferences(answers) });
      setPreferencesUser(userId); setPreferenceError(false); setAccountSetup(false); setEntryScreen('welcome');
      return;
    }
    await preferenceStore.savePending(answers);
    setGuestPreferences(preferences.normalizePreferences(answers));
    if (trialSetupReturn) {
      setTrialSetupReturn(false); setPendingSetup(answers); setEntryScreen('personalize');
      return;
    }
    setPendingSetup(answers); setPassword(''); setError(''); setEntryScreen('signup');
  }

  useEffect(() => {
    setCalendarId(null);
    setCalendarOwnerId(session?.user.id || null);
    setSharedSource(null);
    setSharedAccess(null);
    sharedRequest.current += 1;
    const confirmedSignup = calendarAfterSignup.current && calendarAfterSignup.current === session?.user.email?.toLowerCase();
    setWorkspaceView(confirmedSignup ? 'calendar' : 'home');
    calendarAfterSignup.current = null;
    setFamilyPendingCount(0);
    setFamilyTabRequest(null);
    setPickupSnapshot(null);
    setCalendarFocusDate(null);
    setCalendarFocusTime(null);
    setCalendarFocusRequest(0);
    setCalendarActionRequest(null);
    setCalendarCommentsRequest(null); commentsRequestId.current = 0;
    setAccountOpen(false);
    setPreviewDraftOpen(false);
    setSyncReviewOpen(false);
    setError('');
    if (!session?.user.id) { supabase.auth.stopAutoRefresh(); return; }
    setEntryScreen('welcome');
    const foreground = next => {
      if (next === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    };
    foreground(AppState.currentState);
    const listener = AppState.addEventListener('change', foreground);
    return () => {
      listener.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, [session?.user.id]);

  async function signIn(accountEmail = email, accountPassword = password, { afterSignup = false, automatic = false } = {}) {
    if (authRequest.current) return 'busy';
    authRequest.current = true;
    calendarAfterSignup.current = afterSignup ? accountEmail.trim().toLowerCase() : null;
    setBusy(true); setError('');
    try {
      await signInHelpers.authenticate(supabase, accountEmail, accountPassword);
      setPassword('');
      return 'signedIn';
    } catch (authError) {
      calendarAfterSignup.current = null;
      const key = signInHelpers.signInErrorKey(authError);
      if (!automatic || key !== 'emailNotConfirmed') setError(signInCopy[language][key]);
      return key;
    }
    finally { authRequest.current = false; setBusy(false); }
  }

  async function createAccount(newPassword, confirmation) {
    if (authRequest.current) return null;
    authRequest.current = true;
    setBusy(true); setError('');
    try {
      const result = await signUpHelpers.createAccount(supabase, email, newPassword, confirmation, fromExpoGo);
      if (result.status === 'confirmation' && result.automaticSignIn !== false && Platform.OS !== 'web') {
        pendingSignup.current = await pendingSignups.remember(result.email, result.usesSignupCode ? 'code' : undefined).catch(() => null);
      }
      return result;
    } catch (authError) {
      setError(signUpCopy[language][signUpHelpers.signUpErrorKey(authError)]);
      return null;
    } finally { authRequest.current = false; setBusy(false); }
  }

  async function finishSignup(address, code, resend = false) {
    if (authRequest.current || session || entryScreen !== 'signup'
      || address.trim().toLowerCase() !== email.trim().toLowerCase()) return 'busy';
    authRequest.current = true;
    setBusy(true); setError('');
    try {
      if (resend) {
        await signUpHelpers.resendSignupCode(supabase, address);
        if (Platform.OS !== 'web') pendingSignup.current = await pendingSignups.remember(address, 'code').catch(() => null);
        return 'sent';
      }
      calendarAfterSignup.current = address.trim().toLowerCase();
      await signUpHelpers.verifySignupCode(supabase, address, code);
      setPassword('');
      return 'signedIn';
    } catch (err) {
      calendarAfterSignup.current = null;
      const key = signUpHelpers.signupCodeErrorKey(err, resend);
      setError(signUpCopy[language][key]);
      return key;
    } finally { authRequest.current = false; setBusy(false); }
  }

  async function recoverPassword() {
    if (authRequest.current) return false;
    authRequest.current = true;
    setBusy(true); setError('');
    try {
      await signInHelpers.requestPasswordReset(supabase, email);
      return true;
    } catch (authError) {
      setError(signInCopy[language][signInHelpers.signInErrorKey(authError)]);
      return false;
    } finally { authRequest.current = false; setBusy(false); }
  }

  async function openWebsite() {
    setError('');
    try { await Linking.openURL('https://kid-sync-delta.vercel.app/'); return true; }
    catch { setError(t.linkFailed); return false; }
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) { setError(signOutError.message); return false; }
    setAccountOpen(false);
    return true;
  }

  async function cleanDeletedAccount(userId) {
    let needsCleanup = false;
    try { await accountDeletion.forgetAccount(AsyncStorage, userId, { cancelReminders: cancelRemindersForAccount }); }
    catch { needsCleanup = true; }
    try {
      const cached = await supabase.auth.getSession();
      if (cached.error) throw cached.error;
      if (cached.data?.session?.user?.id === userId && (!accountScope.current || accountScope.current === userId)) {
        const result = await supabase.auth.signOut({ scope: 'local' });
        if (result.error) throw result.error;
      }
    } catch { needsCleanup = true; }
    if (accountScope.current === userId) {
      setSession(null); setAccountOpen(false); setEntryScreen('welcome'); setPassword(''); setError('');
    }
    if (!needsCleanup) {
      try { await accountDeletion.finishCleanup(AsyncStorage, userId); } catch { needsCleanup = true; }
    }
    const showReceipt = !accountScope.current || accountScope.current === userId;
    setDeletionReceipt(previous => showReceipt || previous?.userId === userId ? { userId, needsCleanup, busy: false } : previous);
    if (showReceipt) {
      setAccountOpen(false);
      try { if (typeof trial.reload === 'function') await trial.reload(); } catch { /* Backend deletion remains confirmed. */ }
    }
    return { deleted: true, needsCleanup };
  }

  async function deleteAccount(request) {
    const userId = session?.user.id;
    if (!userId || deletionRequest.current) throw Object.assign(new Error('Account unavailable'), { code: 'STALE_SCOPE' });
    deletionRequest.current = true;
    try {
      await accountDeletion.deleteAccount(supabase, userId, { ...request, isCurrent: () => accountScope.current === userId });
      // Keep a receipt of a confirmed deletion so a failed local cleanup can
      // be retried after reopening. No password or authentication token is saved.
      try { await accountDeletion.rememberDeletedAccount(AsyncStorage, userId); } catch { /* Still attempt every cleanup step. */ }
      return await cleanDeletedAccount(userId);
    } finally { deletionRequest.current = false; }
  }

  async function retryDeletionCleanup() {
    if (!deletionReceipt || deletionRequest.current) return;
    deletionRequest.current = true;
    const userId = deletionReceipt.userId;
    setDeletionReceipt(value => ({ ...value, busy: true }));
    try { await cleanDeletedAccount(userId); }
    finally {
      deletionRequest.current = false;
      setDeletionReceipt(value => value?.userId === userId ? { ...value, busy: false } : value);
    }
  }

  function closeDeletionReceipt() {
    if (deletionReceipt?.busy || deletionRequest.current) return;
    // Each confirmed account is offered once in this session. A dismissed or
    // failed cleanup keeps its persistent marker for a later retry.
    const queue = deletionRecoveryQueue.current;
    if (queue.length && queue[0] !== deletionReceipt?.userId) return;
    if (queue.length) queue.shift();
    const nextUserId = queue[0];
    setDeletionReceipt(nextUserId ? { userId: nextUserId, needsCleanup: true, busy: false } : null);
  }

  const syncCurrent = ownerSync.userId === session?.user.id;
  const snapshot = syncCurrent ? ownerSync.row?.schedule : null;
  const loaded = syncCurrent && ownerSync.loaded;
  const status = syncCurrent ? ownerSync.status : 'CONNECTING';
  const syncError = syncCurrent && ownerSync.error ? t.failed : '';
  const calendars = schedules.calendarEntries(snapshot);
  const calendar = calendars.find(item => item.id === calendarId) || calendars[0];
  const pickups = pickupSnapshot?.ownerId === session?.user.id && pickupSnapshot?.calendarId === calendar?.id
    ? pickupSnapshot?.rows : undefined;
  function openFamilyTab(tab, id = calendar?.id) {
    selectOwnerCalendar(id || null);
    setCalendarActionRequest(null);
    setFamilyTabRequest(previous => ({ tab, id: (previous?.id || 0) + 1 }));
    setWorkspaceView('family');
  }
  const sharedEntry = actorSharedAccess?.calendar;
  const calendarEntries = sharedEntry ? [...calendars, sharedEntry] : calendars;
  const selectedCalendarId = calendarId || calendar?.id || null;
  const selectedCalendarOwnerId = calendarOwnerId || session?.user.id || null;
  const sharedSelected = !!sharedEntry && selectedCalendarOwnerId === actorSharedAccess.ownerId && selectedCalendarId === actorSharedAccess.calendarId;
  const activePreferences = preferences.forAccount(accountPreferences, session?.user.id);
  const selectedCalendar = calendarEntries.find(item => item.id === selectedCalendarId
    && (item.ownerId || session?.user.id) === selectedCalendarOwnerId) || calendar;
  const calendarPreferences = mobileSettings.mergeDisplayPreferences(activePreferences, selectedCalendar?.data);
  const displayScopeKey = JSON.stringify([session?.user.id, selectedCalendarOwnerId, selectedCalendar?.id]);
  if (displayScope.current?.key !== displayScopeKey) displayScope.current = { key: displayScopeKey };
  const displayTicket = displayScope.current;
  const displayAvailable = !!calendar && !sharedSelected && loaded && status === 'SUBSCRIBED' && !ownerSync.pendingCount;
  async function saveDisplaySettings(request) {
    const actor = session?.user.id, id = calendar?.id;
    const isCurrent = () => accountScope.current === actor && displayScope.current === displayTicket;
    if (!displayAvailable || !id || !isCurrent()) {
      const failure = new Error('This calendar is not ready.'); failure.code = 'STALE_SCOPE'; throw failure;
    }
    try {
      return await updateOwnerCalendar(mobileSettings.saveCalendarSettings, id, { ...request, isCurrent });
    } catch (failure) {
      if (isCurrent()) void ownerSync.refresh();
      throw failure;
    }
  }
  const briefCached = ['OFFLINE', 'ERROR', 'STORAGE_ERROR'].includes(status);
  const hasPlans = Array.isArray(calendar?.data?.activities) && calendar.data.activities.some(event => event && !event.isBuiltInHoliday && event.status !== 'cancelled');
  const briefReady = hasPlans && loaded && accountPreferences?.userId === session?.user.id
    && (status === 'SUBSCRIBED' || (!!snapshot && (briefCached || status === 'PENDING' || status === 'CONFLICT')));
  const openOwnerCalendar = (date, time) => {
    setCalendarActionRequest(null);
    selectOwnerCalendar(calendar?.id || null);
    requestCalendarFocus(date, time);
    setWorkspaceView('calendar');
  };
  const homePlanAction = calendar && status !== 'AUTH_REQUIRED' ? 'new'
    : loaded && status === 'SUBSCRIBED' ? 'create' : null;
  function openHomeCalendarAction(type, date, time, eventId) {
    openOwnerCalendar(date, time);
    setCalendarActionRequest({ id: ++calendarActionId.current, ownerId: session.user.id,
      calendarId: calendar?.id ?? null, type, date, eventId });
  }
  const trialData = trial.data;
  const trialProfile = trialData?.profile;
  const hasPreviewToKeep = trialData && (trialData.events.length > 0 || trialData.draft || trialData.claimOwner || trialData.claimedBy
    || trialProfile?.name || trialProfile?.calendarName || trialProfile?.description
    || (trialProfile?.icon && trialProfile.icon !== nativeTrial.ICONS[0]));
  const accountPreview = session?.user.id && hasPreviewToKeep
    && (!trialData.claimOwner || trialData.claimOwner === session.user.id)
    && (!trialData.claimedBy || trialData.claimedBy === session.user.id) ? trialData : null;
  const finishingSignup = pendingSignup.current?.expiresAt > Date.now() && pendingSignup.current.email === email.trim().toLowerCase();

  return <AppearanceProvider accountId={session?.user.id || null}>{appearance => <SafeAreaView style={[styles.page, { backgroundColor: appearance.colors.page }]}>
    <View style={[styles.appHeader, session && styles.signedInHeader, { backgroundColor: appearance.colors.surface, borderBottomColor: appearance.colors.line }]}>
      <View style={styles.brand}>
        <Image source={require('../../assets/kidssync-app-icon-192.png')} style={[styles.logo, session && styles.signedInLogo]} />
        <Text style={[styles.title, session && styles.signedInTitle, { color: appearance.colors.ink }]}>KidsSync</Text>
      </View>
      {!session && <View style={styles.headerActions}><Pressable accessibilityRole="button" accessibilityLabel={language === 'en' ? 'Switch to Chinese' : 'Switch to English'}
          onPress={() => setLanguage(language === 'en' ? 'zh' : 'en')} style={styles.languageButton}>
          <Text style={[styles.languageText, { color: appearance.colors.primary }]}>{language === 'en' ? '\u4e2d\u6587' : 'EN'}</Text>
        </Pressable></View>}
    </View>
    {booting || deletionRecovery || startupSignup === undefined ? <ActivityIndicator accessibilityLabel={t.loading} color={appearance.colors.primary} style={styles.loader} /> : deletionReceipt ?
      <AccountDeletionReceipt language={language} {...deletionReceipt} onRetry={retryDeletionCleanup} onClose={closeDeletionReceipt} /> : entryScreen === 'personalize' && trial.data && !trial.data.claimedBy ?
      <PersonalizeCalendarScreen language={language} data={trial.data} signedIn={!!session} error={trial.error || (trialImportError ? 'saveFailed' : '')}
        onContinue={continueTrial} onPreferences={configureTrial} onBack={returnFromPersonalize} /> : !session && entryScreen === 'trial' && trial.data ?
      <TrialCalendarScreen language={language} data={trial.data} preferences={guestPreferences} error={trial.error} onSave={trial.saveEvent} onDraft={trial.saveDraft}
        onDelete={trial.removeEvent} onRetry={trial.reload} onPersonalize={() => setEntryScreen('personalize')}
        backLabel={trialReturnScreen === 'signup' ? signInCopy[language].backToCreate : undefined}
        onBack={() => setEntryScreen(trialReturnScreen)} /> : !session && entryScreen === 'welcome' ?
      <WelcomeScreen language={language} onSignIn={beginSignIn}
        onGetStarted={() => beginTrial()} onSetPreferences={beginSetup} onPersonalize={() => beginTrial({ personalize: true })} onOpenWebsite={openWebsite}
        error={error || (trial.error ? trialCopy[language][trial.error] || trialCopy[language].saveFailed : '')} /> : entryScreen === 'onboarding' && (!session || trialSetupReturn || accountSetup) ?
      <OnboardingScreen language={language} initialDraft={onboardingInitial} onDraftChange={saveSetupDraft} onComplete={completeSetup} returnToCalendar={trialSetupReturn || accountSetup}
        onBack={() => { setEntryScreen(trialSetupReturn ? 'personalize' : 'welcome'); setTrialSetupReturn(false); setAccountSetup(false); }} /> : !session && entryScreen === 'signup' ?
      <SignUpScreen language={language} email={email} fromExpoGo={fromExpoGo} onDiscardPending={forgetPendingSignup} hasPreferences={!!pendingSetup} busy={busy} error={error || (trial.error ? trialCopy[language][trial.error] || trialCopy[language].saveFailed : '')} backLabel={trialAuthIntent ? t.trialBack : undefined}
        onEmailChange={value => { setEmail(value); setError(''); }} onCreateAccount={createAccount}
        initialCodeEmail={finishingSignup && pendingSignup.current.method === 'code' ? email : ''}
        initialCodeSentAt={finishingSignup && pendingSignup.current.method === 'code'
          ? pendingSignup.current.expiresAt - 60 * 60 * 1000 : undefined}
        onClearCodeError={() => setError('')} onVerifySignupCode={(address, code) => finishSignup(address, code)}
        onResendSignupCode={address => finishSignup(address, null, true)}
        onConfirmSignIn={(address, secret, automatic) => signIn(address, secret, { afterSignup: true, automatic })}
        onSignIn={() => beginSignIn(true)} onPreview={() => beginTrial({ returnTo: 'signup' })} onBack={trialAuthIntent ? () => setEntryScreen('personalize') : pendingSetup ? beginSetup : beginSignIn} /> : !session ?
      <SignInScreen language={language} email={email} password={password} finishingSignup={finishingSignup} busy={busy} error={error}
        backLabel={trialAuthIntent ? t.trialBack : signInFromSignUp ? signInCopy[language].backToCreate : undefined}
        onEmailChange={changeSignInEmail}
        onPasswordChange={value => { setPassword(value); setError(''); }}
        onSignIn={() => signIn(email, password, { afterSignup: finishingSignup })} onCreateAccount={beginCreateAccount} onGetStarted={beginSetup} onOpenWebsite={openWebsite} onRecover={recoverPassword}
        onBack={() => {
          const returningToCode = signInFromSignUp && finishingSignup && pendingSignup.current.method === 'code';
          if (!returningToCode) forgetPendingSignup();
          setError(''); setPassword('');
          setEntryScreen(returningToCode ? 'signup' : trialAuthIntent ? 'personalize' : signInFromSignUp ? 'signup' : 'welcome');
        }} /> : <View style={styles.content}>
        {!!error && <Text accessibilityRole="alert" style={[styles.error, { color: appearance.colors.error }]}>{error === 'sync' ? t.failed : error}</Text>}
        <SyncStatus key={session.user.id} sync={ownerSync} language={language} reviewOpen={syncReviewOpen} onReviewOpenChange={setSyncReviewOpen} />
        {accountPreview && <View style={[styles.trialNotice, { backgroundColor: appearance.colors.successSoft, borderColor: appearance.colors.line }]}>
          <Text style={[styles.secondary, { color: appearance.colors.muted }]}>{trial.data.claimedBy ? t.trialSaved : t.trialReady}</Text>
          {!trial.data.claimedBy && <Pressable accessibilityRole="button" disabled={trialSaving} style={styles.button}
            onPress={() => { if (trial.data.profile.calendarName) saveTrialToAccount(); else setEntryScreen('personalize'); }}>
            <Text style={[styles.link, { color: appearance.colors.primary }]}>{trialSaving ? t.trialSaving : trial.data.profile.calendarName ? t.trialSave : t.trialPersonalize}</Text>
          </Pressable>}
          {!!accountPreview.draft && <Pressable accessibilityRole="button" style={styles.button} onPress={() => setPreviewDraftOpen(true)}><Text style={[styles.link, { color: appearance.colors.primary }]}>{t.trialDraft}</Text></Pressable>}
          {!!trialImportError && <Text accessibilityRole="alert" style={[styles.error, { color: appearance.colors.error }]}>{trialImportError}</Text>}
        </View>}
        {preferenceError && <View style={{ paddingHorizontal: 16 }}><Text accessibilityRole="alert" style={[styles.error, { color: appearance.colors.error }]}>{t.setupFailed}</Text>
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => setPreferenceAttempt(value => value + 1)}><Text style={[styles.link, { color: appearance.colors.primary }]}>{t.retrySetup}</Text></Pressable></View>}
        <View style={styles.workspace}>
          <View style={[styles.workspaceScreen, workspaceView !== 'home' && styles.hiddenScreen]}>
            <HomeScreen language={language} userId={session.user.id} accountEmail={session.user.email} client={supabase}
              active={workspaceView === 'home'} calendars={calendars} calendar={calendar} loading={!loaded}
              error={syncError} onRefresh={ownerSync.refresh}
              onSelectCalendar={selectOwnerCalendar} onPreferences={openAccountPreferences}
              pickups={pickups} onOpenPickups={() => openFamilyTab('pickups')}
              planAction={homePlanAction} onStartPlan={homePlanAction ? () => openHomeCalendarAction(homePlanAction) : undefined}
              onOpenCalendar={openOwnerCalendar} onOpenFamily={() => setWorkspaceView('family')}
              onOpenHistory={() => openHomeCalendarAction('history')}
              onOpenDate={(date, time, eventId) => eventId != null
                ? openHomeCalendarAction('details', date, time, eventId) : openOwnerCalendar(date, time)} />
          </View>
          <View style={[styles.workspaceScreen, workspaceView !== 'calendar' && styles.hiddenScreen]}>
            <CalendarScreen key={session.user.id} language={language} userId={session.user.id} account={session.user} client={supabase}
              calendars={calendarEntries} calendarId={selectedCalendarId} calendarOwnerId={selectedCalendarOwnerId}
              preferences={calendarPreferences} loading={!loaded}
              actionRequest={workspaceView === 'calendar' ? calendarActionRequest : null}
              focusDate={calendarFocusDate} focusTime={calendarFocusTime} focusRequest={calendarFocusRequest} commentsRequest={calendarCommentsRequest} syncStatus={status} error={sharedSelected ? '' : syncError} onRefresh={ownerSync.refresh}
              onSelectCalendar={(id, item) => {
                if (!item?.ownerId || item.ownerId === session.user.id) selectOwnerCalendar(id);
                else { setCalendarId(id); setCalendarOwnerId(item.ownerId); }
              }}
              onPreferences={openAccountPreferences} activityActions={ownerActivityActions}
              onRestoreSnapshot={(id, request) => updateOwnerCalendar(mobileCalendar.restoreCalendarSnapshot, id, request)}
              onSavePreset={(id, request) => updateOwnerCalendar(mobileCalendar.saveCalendarPreset, id, request)}
              onRenameCalendar={(id, request) => updateOwnerCalendar(mobileCalendar.renameCalendar, id, request)}
              onDeleteCalendar={(id, request) => updateOwnerCalendar(mobileCalendar.deleteCalendar, id, request)}
              onImportActivities={(id, events) => updateOwnerCalendar(mobileCalendar.importActivities, id, events)}
              onShareCalendar={sharedSelected ? undefined : active => {
                if (!active || !calendars.some(item => item.id === active.id)) return;
                openFamilyTab('people', active.id);
              }}
              sharedAccess={sharedSelected ? actorSharedAccess : null} sharedActivityActions={sharedSelected ? sharedActivityActions : null}
              onSharedSchedule={acceptSharedSchedule} onSharedRefresh={refreshSharedCalendar}
              onSchedule={async row => {
                if (accountScope.current !== session.user.id) return;
                if (!row?.pending) await ownerSync.acceptConfirmed(row);
                void ownerSync.refresh();
              }} />
          </View>
          <View style={[styles.workspaceScreen, workspaceView !== 'family' && styles.hiddenScreen]}>
            <FamilyScreen key={session.user.id} language={language} client={supabase} user={session.user}
              calendars={calendars} calendar={calendar} onSelectCalendar={selectOwnerCalendar}
              onSaveProfiles={(id, changes) => updateOwnerCalendar(mobileCalendar.saveFamilyProfiles, id, changes)}
              tabRequest={familyTabRequest}
              onOwnerPickups={setPickupSnapshot}
              onOpenOwnerComments={target => {
                if (accountScope.current !== session.user.id || (target?.ownerId && target.ownerId !== session.user.id)) return false;
                const selected = calendars.find(item => item.id === target?.id);
                if (!selected) return false;
                setCalendarActionRequest(null);
                selectOwnerCalendar(selected.id); setWorkspaceView('calendar');
                setCalendarCommentsRequest({ id: ++commentsRequestId.current, ownerId: session.user.id, calendarId: selected.id });
                return true;
              }}
              onOpenWebsite={openWebsite} onOpenSharedCalendar={openSharedCalendar} onPendingCount={setFamilyPendingCount} />
          </View>
        </View>
        <BottomNavigation language={language} active={accountOpen ? 'account' : workspaceView} onChange={view => {
          if (view === 'account') { setAccountOpen(true); return; }
          if (view === 'home') selectOwnerCalendar(calendar?.id || null);
          else sharedRequest.current += 1;
          if (view !== 'calendar') setCalendarActionRequest(null);
          setWorkspaceView(view);
        }} familyPendingCount={familyPendingCount} />
        <WeeklyBrief key={`weekly-brief:${session.user.id}`} userId={session.user.id} language={language} calendar={calendar}
          active={workspaceView === 'home' && !accountOpen && !previewDraftOpen && !syncReviewOpen && status !== 'AUTH_REQUIRED'}
          ready={briefReady} cached={briefCached} firstDay={activePreferences.week === 'sunday' ? 0 : 1} onOpenCalendar={openOwnerCalendar} />
      </View>}
    {session && accountOpen && <AccountSettings key={session.user.id} language={language} email={session.user.email || ''} onClose={() => setAccountOpen(false)}
      calendarDisplay={{ scope: displayScopeKey, calendar: sharedSelected ? null : calendar, preferences: activePreferences, available: displayAvailable, onSave: saveDisplaySettings }}
      onCheckDeletion={() => accountDeletion.availability(supabase, session.user.id, { isCurrent: () => accountScope.current === session.user.id })}
      onDeleteAccount={deleteAccount}
      onPreferences={() => openAccountPreferences('settings')} reminders={reminders} onSignOut={signOut} onLanguage={setLanguage} onWebsite={openWebsite} />}
    {previewDraftOpen && accountPreview?.draft && <PreviewDraftReview key={session.user.id} language={language} draft={accountPreview.draft} onClose={() => setPreviewDraftOpen(false)} />}
  </SafeAreaView>}</AppearanceProvider>;
}

function PhoneWorkspace() {
  const window = useWindowDimensions();
  const screen = Dimensions.get('screen');
  const [language, setLanguage] = useDeviceLanguage(), [linkFailed, setLinkFailed] = useState(false);
  const browser = Platform.OS === 'web' ? globalThis.navigator : null;
  const isDevelopment = typeof __DEV__ !== 'undefined' && __DEV__;
  const developmentPreviewRequested = Platform.OS === 'web' && isDevelopment
    && new URLSearchParams(globalThis.location?.search || '').get('phonePreview') === '1';
  const access = phoneAccess.getPhoneAccess({ platform: Platform.OS, screen, window,
    isPad: Platform.OS === 'ios' ? Platform.isPad : undefined,
    interfaceIdiom: Platform.isTV ? 'tv' : Platform.isVision ? 'vision' : undefined,
    userAgent: browser?.userAgent, maxTouchPoints: browser?.maxTouchPoints,
    userAgentMobile: browser?.userAgentData?.mobile,
    pointerCoarse: Platform.OS === 'web' && globalThis.matchMedia?.('(pointer: coarse)').matches,
    isDevelopment, developmentPreviewRequested });
  if (access.canAccess) return <Workspace />;
  const zh = language === 'zh';
  return <SafeAreaView style={[styles.page, styles.phoneGate]}>
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => setLanguage(zh ? 'en' : 'zh')}>
      <Text style={styles.link}>{zh ? 'EN' : '中文'}</Text>
    </Pressable>
    <Image source={require('../../assets/kidssync-app-icon-192.png')} style={{ width: 52, height: 52 }} />
    <Text accessibilityRole="header" style={styles.heading}>{zh ? '在手机上打开 KidsSync' : 'Open KidsSync on your phone'}</Text>
    <Text style={styles.secondary}>{zh ? '此应用体验适用于 iPhone 和 Android 手机。请在其他设备上使用网页日历。' : 'This app experience is for iPhone and Android phones. Use the web calendar on other devices.'}</Text>
    <Pressable accessibilityRole="link" style={styles.gatePrimary} onPress={async () => {
      try { await Linking.openURL('https://kid-sync-delta.vercel.app/'); setLinkFailed(false); }
      catch { setLinkFailed(true); }
    }}><Text style={{ color: '#ffffff', fontSize: 16 }}>{zh ? '打开网页日历' : 'Open web calendar'}</Text></Pressable>
    {linkFailed && <Text accessibilityRole="alert" style={styles.error}>{zh ? '无法打开网页，请重试。' : 'Could not open the website. Please try again.'}</Text>}
    {isDevelopment && Platform.OS === 'web' && <Text style={styles.secondary}>{zh ? '开发预览：在地址后添加 ?phonePreview=1，并使用手机宽度的窗口。' : 'Development preview: add ?phonePreview=1 to the address and use a phone-width window.'}</Text>}
  </SafeAreaView>;
}

export default function App() {
  return <SafeAreaProvider style={styles.previewCanvas}><PhoneWorkspace /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  // Keep browser previews at a phone width; native screens use the full device width.
  phoneGate: { padding: 24, gap: 20, justifyContent: 'center', alignItems: 'flex-start' },
  gatePrimary: { minHeight: 48, borderRadius: 9, backgroundColor: '#235b47', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 12 },
  previewCanvas: Platform.select({ web: { backgroundColor: '#e8eef1' }, default: {} }),
  page: { flex: 1, backgroundColor: '#f7fafb', ...Platform.select({
    web: { width: '100%', maxWidth: 390, alignSelf: 'center' }
  }) },
  appHeader: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8, gap: 10, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#dce6e8' },
  signedInHeader: { minHeight: 48, paddingVertical: 5 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 34, height: 34 },
  signedInLogo: { width: 28, height: 28 },
  title: { fontSize: 20, fontWeight: '700', color: '#172b3a' },
  signedInTitle: { fontSize: 18 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  languageButton: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8 },
  languageText: { color: '#17649b', fontSize: 14, fontWeight: '600' },
  heading: { fontSize: 24, fontWeight: '700', color: '#172b3a' },
  label: { fontSize: 16, color: '#172b3a' },
  button: { minHeight: 44, minWidth: 44, padding: 10, justifyContent: 'center' },
  link: { color: '#17649b', fontSize: 16 },
  error: { color: '#a12632', paddingHorizontal: 16, fontSize: 16 },
  loader: { margin: 32 },
  content: { flex: 1 },
  workspace: { flex: 1 }, workspaceScreen: { flex: 1 }, hiddenScreen: { display: 'none' },
  bottomNav: { minHeight: 62, flexDirection: 'row', alignItems: 'stretch', borderTopWidth: 1, paddingHorizontal: 16, paddingVertical: 4 },
  bottomTab: { flex: 1, minWidth: 0, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 3 },
  bottomIcon: { width: 54, minHeight: 30, alignItems: 'center', justifyContent: 'center' },
  bottomIndicator: { borderRadius: 15 },
  bottomBadge: { position: 'absolute', top: -5, right: -8, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#b42332', borderWidth: 2, borderColor: '#ffffff' },
  bottomBadgeText: { color: '#ffffff', fontSize: 9, lineHeight: 11, fontWeight: '700' },
  bottomTabText: { fontSize: 11, fontWeight: '600', textAlign: 'center' }, bottomTabTextSelected: { fontWeight: '700' },
  trialNotice: { padding: 14, marginHorizontal: 16, marginBottom: 12, borderWidth: 1, borderColor: '#cfe0d4', borderRadius: 10, backgroundColor: '#f0f7f1' },
  flex: { flexShrink: 1, gap: 4 },
  secondary: { color: '#4c626e', fontSize: 15, lineHeight: 22 },
  calendars: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, gap: 8 },
  calendar: { minHeight: 44, justifyContent: 'center', padding: 10, borderRadius: 6, borderWidth: 1, borderColor: '#c5d2da' },
  selected: { backgroundColor: '#dceefa', borderColor: '#17649b' },
  list: { padding: 16, paddingBottom: 32, gap: 12 },
  event: { paddingVertical: 16, gap: 4, borderBottomWidth: 1, borderBottomColor: '#d7e1e7' },
  eventTitle: { fontSize: 18, fontWeight: '600', color: '#172b3a' }
});
