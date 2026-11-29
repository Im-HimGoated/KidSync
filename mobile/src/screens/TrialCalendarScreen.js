import React, { useRef, useState } from 'react';
import { useAppearance, useThemeStyles } from '../ui/AppearanceContext';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from 'lucide-react-native';
import trial from '../lib/native-trial';
import trialEditor from '../lib/trial-editor';
import calendar from '../lib/calendar';
import model from '../calendar/model';
import getCalendarCopy from '../calendar/copy';
import { CalendarViewPicker, DateStrip, MonthGrid, WeekGrid } from '../calendar/CalendarViews';
import { Button } from '../calendar/ui';

export const trialCopy = {
  en: {
    title: 'Your calendar', preview: 'Device-only preview', left: 'left', back: 'Back to welcome', today: 'Today',
    previous: 'Previous day', next: 'Next day', add: 'Add event', edit: 'Edit event', viewDay: 'View day', noDayEvents: 'Nothing planned for this day.', empty: 'Nothing planned here yet.',
    emptyBody: 'Add an activity, pickup, or other plan for this day.',
    firstTitle: 'Who are you planning for?', firstBody: 'Start with a child, or make a plan for the whole family.',
    addChild: 'Add a child', familyFirst: 'Whole family', childName: "Child's name", childPlaceholder: 'Name',
    childRequired: "Enter a child's name.", childNext: 'Next: add an activity', firstActivity: 'Add your first activity',
    firstStep: 'Step 1 of 2', secondStep: 'Step 2 of 2', forLabel: 'For', moreDetails: 'More details', lessDetails: 'Fewer details',
    personalize: 'Make your calendar yours', local: 'Saved on this device · Not shared or synced yet',
    titleLabel: 'Event name', date: 'Date (YYYY-MM-DD)', start: 'Start time (HH:MM)', end: 'End time (HH:MM)',
    allDay: 'All day', person: 'For (optional)', family: 'Whole family', location: 'Location (optional)', pickup: 'Pickup adult (optional)', pickupDetail: 'Pickup', bringDetail: 'Bring',
    bring: 'What to bring (optional)', save: 'Save event', saving: 'Saving…', cancel: 'Close event editor', remove: 'Delete event',
    confirmDelete: 'Delete this event?', keep: 'Keep event', deleteYes: 'Yes, delete', resume: 'Resume unfinished event',
    titleRequired: 'Give this event a name.', dateInvalid: 'Enter a real date, such as 2026-10-23.',
    timeInvalid: 'Use 24-hour time, such as 01:30 or 15:00.', endInvalid: 'End time must be after start time. For an overnight plan, add a separate event for the next day.',
    saveFailed: 'Could not save on this device. Your draft is still here; please retry.', loadFailed: 'Could not load your saved preview. Retry without clearing your device data.',
    eventLimit: 'This preview supports up to 100 events.', eventMissing: 'This event is no longer available. Close the editor and try again.',
    expired: 'Your preview is complete. Make this calendar yours to keep your plans.', alreadyClaimed: 'Sign in to the account that saved this preview.',
    clockFailed: 'Could not save the timer. Your plans are safe; continue with personalization.', retry: 'Retry', draftNote: 'Edits are kept as a draft when you close this form.', dateHint: 'All 24 hours are available, including early-morning plans.',
    unfinished: 'Keep your unfinished event?', unfinishedBody: 'You have an event draft. Resume it, or replace it to start the event you selected.',
    replaceDraft: 'Replace draft', keepDraft: 'Keep draft and go back', validation: 'Check the highlighted event details.', opening: 'Opening event…'
  },
  zh: {
    title: '你的日历', preview: '仅此设备上的体验', left: '剩余', back: '返回欢迎页', today: '今天',
    previous: '前一天', next: '后一天', add: '添加日程', edit: '编辑日程', viewDay: '查看当天', noDayEvents: '这一天还没有安排。', empty: '这里还没有安排。',
    emptyBody: '为这一天添加活动、接送或其他安排。',
    firstTitle: '你在为谁安排？', firstBody: '先添加孩子，或为全家安排活动。',
    addChild: '添加孩子', familyFirst: '全家人', childName: '孩子的名字', childPlaceholder: '名字',
    childRequired: '请输入孩子的名字。', childNext: '下一步：添加活动', firstActivity: '添加第一个活动',
    firstStep: '第 1 步，共 2 步', secondStep: '第 2 步，共 2 步', forLabel: '参与者', moreDetails: '更多详情', lessDetails: '收起详情',
    personalize: '让日历更适合你', local: '已保存在此设备 · 尚未共享或同步',
    titleLabel: '日程名称', date: '日期（YYYY-MM-DD）', start: '开始时间（HH:MM）', end: '结束时间（HH:MM）',
    allDay: '全天', person: '参与者（选填）', family: '全家人', location: '地点（选填）', pickup: '接送成人（选填）', pickupDetail: '接送', bringDetail: '携带',
    bring: '携带物品（选填）', save: '保存日程', saving: '正在保存…', cancel: '关闭日程编辑', remove: '删除日程',
    confirmDelete: '删除此日程？', keep: '保留日程', deleteYes: '确认删除', resume: '继续未完成的日程',
    titleRequired: '请填写日程名称。', dateInvalid: '请输入真实日期，例如 2026-10-23。',
    timeInvalid: '请使用 24 小时格式，例如 01:30 或 15:00。', endInvalid: '结束时间应晚于开始时间。跨夜计划请为第二天另加一项日程。',
    saveFailed: '无法保存在此设备上，草稿仍保留，请重试。', loadFailed: '无法加载已保存的体验日程，请重试，不要清除此设备的数据。',
    eventLimit: '体验最多支持 100 项日程。', eventMissing: '此日程已不可用，请关闭编辑后重试。',
    expired: '体验已完成。让这个日历属于你，保留你的计划。', alreadyClaimed: '请登录保存此体验日历的账户。',
    clockFailed: '无法保存计时。计划仍在，请继续个性化设置。', retry: '重试', draftNote: '关闭表单时，修改会作为草稿保留。', dateHint: '支持全天 24 小时，包括清晨的计划。',
    unfinished: '保留未完成的日程？', unfinishedBody: '你有一份日程草稿。可以继续编辑，或用刚才选择的日程替换它。',
    replaceDraft: '替换草稿', keepDraft: '保留草稿并返回', validation: '请检查标出的日程详情。', opening: '正在打开日程…'
  }
};

function displayDate(key, language) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', weekday: 'short' });
}

export default function TrialCalendarScreen({ language, data, preferences, error, onSave, onDraft, onDelete, onRetry, onPersonalize, onBack, backLabel }) {
  const t = trialCopy[language] || trialCopy.en;
  const calendarCopy = getCalendarCopy(language), display = model.normalizeDisplayPreferences(preferences);
  const { colors } = useAppearance(), styles = useThemeStyles(createStyles);
  const [date, setDate] = useState(trial.dateKey());
  const [view, setView] = useState(display.view);
  const [focusedHour, setFocusedHour] = useState(display.initialHour);
  const [focusRequest, setFocusRequest] = useState(0);
  const [editor, setEditor] = useState(null), [saving, setSaving] = useState(false), [deleting, setDeleting] = useState(null);
  const [pendingEditor, setPendingEditor] = useState(null), [opening, setOpening] = useState(false), [localError, setLocalError] = useState(false);
  const [childPrompt, setChildPrompt] = useState(false), [childName, setChildName] = useState(''), [childError, setChildError] = useState(false);
  const savingRef = useRef(false), openingRef = useRef(false);
  const selected = calendar.parseDateKey(date);
  const events = model.sortAgenda(calendar.eventsForDate(data.events, selected), selected);
  const selectedCount = language === 'zh' ? `${events.length} 项活动` : `${events.length} ${events.length === 1 ? 'activity' : 'activities'}`;
  const visibleDates = view === 'week'
    ? Array.from({ length: 7 }, (_, index) => calendar.addDays(model.startOfDisplayWeek(selected, display.firstDay), index))
    : view === 'month' ? model.displayMonthDays(selected, display.firstDay) : [selected];
  const visibleHasEvents = visibleDates.some(day => calendar.eventsForDate(data.events, day).length > 0);
  const expired = data.elapsedMs >= trial.LIMIT_MS;
  const locked = saving || opening || expired;
  const selectDate = value => setDate(calendar.dateKey(value));
  function openDay(value, hour = focusedHour) {
    selectDate(value);
    setFocusedHour(hour);
    setView('day');
  }
  function goToday() {
    const now = new Date();
    selectDate(now);
    setFocusedHour(now.getHours() + now.getMinutes() / 60);
    setFocusRequest(value => value + 1);
  }
  async function persistEditor(values) {
    if (savingRef.current || openingRef.current || expired) return false;
    openingRef.current = true; setOpening(true); setLocalError(false);
    try { if (await onDraft(values)) { setEditor(values); setPendingEditor(null); return true; } }
    catch { setLocalError(true); }
    finally { openingRef.current = false; setOpening(false); }
    return false;
  }
  async function startFirstPlan(child = '') {
    const saved = await persistEditor({ ...trial.defaultEvent(date, preferences), child });
    if (saved) { setChildPrompt(false); setChildError(false); }
  }
  function addFirstChild() {
    const name = childName.trim();
    if (!name) { setChildError(true); return; }
    return startFirstPlan(name);
  }
  async function openEditor(event = null) {
    if (savingRef.current || openingRef.current || expired) return;
    const request = trialEditor.editorRequest(data.draft, event, date, preferences);
    if (request.mode === 'resume') { setEditor(request.values); return; }
    if (request.mode === 'confirm') { setPendingEditor(request.values); return; }
    await persistEditor(request.values);
  }
  async function save(values) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true); setLocalError(false);
    try { if (await onSave(values, values.id || undefined)) {
      setDate(values.startDate); setEditor(null);
      if (!data.events.length && !values.id) setView('week');
    } }
    catch { setLocalError(true); }
    finally { savingRef.current = false; setSaving(false); }
  }
  async function remove(id) {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true); setLocalError(false);
    try { if (await onDelete(id)) setDeleting(null); }
    catch { setLocalError(true); }
    finally { savingRef.current = false; setSaving(false); }
  }
  return <View style={styles.screen}>
    <View style={styles.top}>
      <Pressable accessibilityRole="button" accessibilityLabel={backLabel || t.back} disabled={saving || opening} onPress={onBack} style={styles.iconButton}><ArrowLeft size={20} color={colors.primary} /></Pressable>
      <View style={styles.flex}><Text accessibilityRole="header" style={styles.heading}>{data.profile.calendarName ? `${data.profile.icon} ${data.profile.calendarName}` : t.title}</Text><Text style={styles.caption}>{t.preview}</Text></View>
      <Text style={styles.clock}>{trial.remainingLabel(data.elapsedMs)} {t.left}</Text>
    </View>
    <View style={styles.dateNav}>
      <Pressable accessibilityRole="button" accessibilityLabel={calendarCopy.previousPeriod[view]} onPress={() => selectDate(model.movePeriod(selected, view, -1))} style={styles.iconButton}><ChevronLeft size={20} color={colors.primary} /></Pressable>
      <View style={styles.flex}><Text style={styles.date}>{displayDate(date, language)}</Text></View>
      <Pressable accessibilityRole="button" onPress={goToday} style={styles.textButton}><Text style={styles.link}>{t.today}</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={calendarCopy.nextPeriod[view]} onPress={() => selectDate(model.movePeriod(selected, view, 1))} style={styles.iconButton}><ChevronRight size={20} color={colors.primary} /></Pressable>
    </View>
    <View style={styles.viewPicker}><CalendarViewPicker view={view} language={language} onChange={setView} /></View>
    <ScrollView nestedScrollEnabled contentContainerStyle={styles.list} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      {!!(error || localError) && <View style={styles.notice}><Text accessibilityRole="alert" style={styles.error}>{t[error] || t.saveFailed}</Text><Pressable accessibilityRole="button" disabled={saving || opening} onPress={() => { setLocalError(false); onRetry(); }} style={styles.textButton}><Text style={styles.link}>{t.retry}</Text></Pressable></View>}
      {data.draft && <Pressable accessibilityRole="button" disabled={locked} onPress={() => setEditor(data.draft)} style={styles.resume}><Pencil size={16} color={colors.primary} /><Text style={styles.link}>{t.resume}</Text></Pressable>}
      {view === 'month' ? <MonthGrid date={selected} firstDay={display.firstDay} events={data.events} language={language} onDate={selectDate} />
        : view !== 'week' && <DateStrip date={selected} firstDay={display.firstDay} events={data.events} language={language} compact onDate={selectDate} />}
      {view === 'month' && <View style={styles.monthAgendaHead}>
        <View style={styles.flex}><Text accessibilityRole="header" style={styles.monthAgendaTitle}>{displayDate(date, language)}</Text><Text style={styles.monthAgendaCount}>{selectedCount}</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.viewDay}: ${displayDate(date, language)}`} onPress={() => openDay(selected)} style={styles.monthDayButton}><Text style={styles.link}>{t.viewDay}</Text><ChevronRight size={16} color={colors.primary} /></Pressable>
      </View>}
      {(view === 'day' || view === 'week') && <WeekGrid key={focusRequest} date={selected} dayOnly={view === 'day'}
        firstDay={display.firstDay} initialHour={focusedHour} events={data.events} language={language} onDate={selectDate}
        onOpenDay={openDay} onEvent={openEditor} />}
      {!visibleHasEvents && (data.events.length === 0 && !data.draft && !expired
        ? <View style={styles.empty}><CalendarDays size={36} color={colors.primary} /><Text style={styles.emptyStep}>{t.firstStep}</Text>
          <Text style={styles.emptyTitle}>{t.firstTitle}</Text><Text style={[styles.secondary, styles.emptyBody]}>{t.firstBody}</Text>
          <Button style={styles.emptyAction} disabled={opening} onPress={() => { setChildName(''); setChildError(false); setChildPrompt(true); }}>{t.addChild}</Button>
          <Button style={styles.emptyAction} secondary disabled={opening} onPress={() => startFirstPlan()}>{t.familyFirst}</Button>
        </View>
        : <View style={styles.empty}><CalendarDays size={36} color={colors.primary} /><Text style={styles.emptyTitle}>{t.empty}</Text><Text style={[styles.secondary, styles.emptyBody]}>{t.emptyBody}</Text></View>)}
      {view === 'month' && visibleHasEvents && !events.length && <Text style={styles.monthEmpty}>{t.noDayEvents}</Text>}
      {events.map(event => <View key={event.id} style={[styles.event, event.child && styles.childEvent]}>
        <View style={styles.eventTop}><View style={styles.flex}><Text style={styles.time}>{event.allDay ? t.allDay : `${event.start}–${event.end}`}</Text><Text style={styles.eventTitle}>{event.title}</Text><Text style={styles.secondary}>{event.child || t.family}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.edit}: ${event.title}`} disabled={locked} onPress={() => openEditor(event)} style={styles.iconButton}><Pencil size={18} color={colors.primary} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.remove}: ${event.title}`} disabled={locked} onPress={() => setDeleting(event.id)} style={styles.iconButton}><Trash2 size={18} color={colors.error} /></Pressable></View>
        {!!event.location && <Text style={styles.detail}>{event.location}</Text>}
        {!!event.responsible && <Text style={styles.detail}>{t.pickupDetail}: {event.responsible}</Text>}
        {!!event.items && <Text style={styles.detail}>{t.bringDetail}: {event.items}</Text>}
        {deleting === event.id && <View style={styles.deleteConfirm}><Text style={styles.error}>{t.confirmDelete}</Text><View style={styles.row}><Pressable accessibilityRole="button" disabled={saving} onPress={() => setDeleting(null)} style={styles.textButton}><Text style={styles.link}>{t.keep}</Text></Pressable><Pressable accessibilityRole="button" disabled={saving} onPress={() => remove(event.id)} style={styles.textButton}><Text style={styles.error}>{t.deleteYes}</Text></Pressable></View></View>}
      </View>)}
      <Text style={styles.local}>{t.local}</Text>
    </ScrollView>
    <View style={styles.footer}>
      {(data.events.length > 0 || data.draft) && <Pressable accessibilityRole="button" accessibilityState={{ disabled: locked, busy: opening }} disabled={locked} onPress={() => openEditor()} style={[styles.primary, locked && { opacity: 0.5 }]}>{opening ? <ActivityIndicator color={colors.onPrimary} /> : <Plus size={19} color={colors.onPrimary} />}<Text style={styles.primaryText}>{opening ? t.opening : t.add}</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={saving || opening} onPress={onPersonalize} style={styles.personalize}><Text style={styles.link}>{t.personalize}</Text><ArrowRight size={17} color={colors.primary} /></Pressable>
    </View>
    <Modal visible={childPrompt} animationType="slide" onRequestClose={() => { if (!opening) setChildPrompt(false); }}>
      <SafeAreaView accessibilityViewIsModal style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.top}><View style={styles.flex}><Text style={styles.emptyStep}>{t.firstStep}</Text><Text accessibilityRole="header" style={styles.heading}>{t.firstTitle}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={t.cancel} disabled={opening} onPress={() => setChildPrompt(false)} style={styles.iconButton}><X size={22} color={colors.primary} /></Pressable></View>
          <View style={styles.firstForm}><Text style={styles.label}>{t.childName}</Text>
            <TextInput accessibilityLabel={t.childName} value={childName} maxLength={50} autoFocus autoCapitalize="words" autoCorrect={false}
              placeholder={t.childPlaceholder} placeholderTextColor={colors.muted} selectionColor={colors.primary}
              onChangeText={value => { setChildName(value); setChildError(false); }} onSubmitEditing={addFirstChild}
              returnKeyType="next" editable={!opening} style={[styles.input, childError && styles.invalid]} />
            {childError && <Text accessibilityRole="alert" style={styles.error}>{t.childRequired}</Text>}
            {(error || localError) && <Text accessibilityRole="alert" style={styles.error}>{t[error] || t.saveFailed}</Text>}
          </View>
          <View style={styles.footer}><Button disabled={opening} onPress={addFirstChild}>{opening ? t.opening : t.childNext}</Button></View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    {!!(pendingEditor || editor) && <Modal visible animationType="none" onRequestClose={() => {
      if (!savingRef.current && !openingRef.current) { setPendingEditor(null); setEditor(null); }
    }}><SafeAreaView accessibilityViewIsModal style={styles.screen}>
      {pendingEditor ? <>
        <View style={styles.top}><Text accessibilityRole="header" style={[styles.heading, styles.flex]}>{t.unfinished}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={t.keepDraft} disabled={opening} style={styles.iconButton} onPress={() => setPendingEditor(null)}><X size={22} color={colors.primary} /></Pressable></View>
        <ScrollView contentContainerStyle={styles.form}><Text style={styles.secondary}>{t.unfinishedBody}</Text>
          {!!data.draft?.title && <Text style={styles.eventTitle}>{data.draft.title}</Text>}
          {!!(error || localError) && <Text accessibilityRole="alert" style={styles.error}>{t[error] || t.saveFailed}</Text>}
          <Button disabled={opening || expired} onPress={() => { setEditor(data.draft); setPendingEditor(null); }}>{t.resume}</Button>
          <Button secondary danger disabled={opening || expired} onPress={() => persistEditor(pendingEditor)}>{t.replaceDraft}</Button>
          <Button secondary disabled={opening} onPress={() => setPendingEditor(null)}>{t.keepDraft}</Button>
        </ScrollView>
      </> : <EventEditor key={editor.id || 'new'} language={language} initial={editor} firstPlan={!data.events.length && !editor.id} busy={saving} error={error || (localError ? 'saveFailed' : '')} onChange={onDraft} onSave={save} onClose={() => { if (!savingRef.current) setEditor(null); }} />}
    </SafeAreaView></Modal>}
  </View>;
}

function EventEditor({ language, initial, firstPlan = false, busy, error, onChange, onSave, onClose }) {
  const t = trialCopy[language] || trialCopy.en;
  const { colors } = useAppearance(), styles = useThemeStyles(createStyles);
  const [values, setValues] = useState(initial), [touched, setTouched] = useState(false);
  const [moreOpen, setMoreOpen] = useState(!firstPlan || !!(initial.location || initial.responsible || initial.items));
  const fieldRefs = useRef({}), positions = useRef({}), scroll = useRef(null);
  const errors = trial.eventErrors(values);
  function update(key, value) { if (busy) return; const next = { ...values, [key]: value }; setValues(next); onChange(next); }
  function submit() {
    if (busy) return;
    setTouched(true);
    const first = Object.keys(errors)[0];
    if (first) { scroll.current?.scrollTo({ y: Math.max(0, (positions.current[first] || 0) - 12), animated: false }); fieldRefs.current[first]?.focus(); return; }
    Keyboard.dismiss(); onSave(values);
  }
  const fields = [['title', t.titleLabel, 100], ['startDate', t.date, 10], ...(!values.allDay ? [['start', t.start, 5], ['end', t.end, 5]] : []),
    ...(moreOpen ? [['child', t.person, 50], ['location', t.location, 160], ['responsible', t.pickup, 80], ['items', t.bring, 300]] : [])];
  return <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.top}><View style={styles.flex}>{firstPlan && <Text style={styles.emptyStep}>{t.secondStep}</Text>}
          <Text accessibilityRole="header" style={styles.heading}>{initial.id ? t.edit : firstPlan ? t.firstActivity : t.add}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={t.cancel} disabled={busy} onPress={onClose} style={styles.iconButton}><X size={22} color={colors.primary} /></Pressable></View>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.form}>
          <Text style={styles.secondary}>{firstPlan ? `${t.forLabel}: ${values.child || t.family}` : t.dateHint}</Text>
          {touched && !!Object.keys(errors).length && <Text accessibilityRole="alert" style={styles.error}>{t.validation}</Text>}
          <View style={styles.switchRow}><Text style={styles.label}>{t.allDay}</Text><Switch trackColor={{ false: colors.strongLine, true: colors.primary }} thumbColor={colors.surface} ios_backgroundColor={colors.line} accessibilityLabel={t.allDay} disabled={busy} value={values.allDay} onValueChange={value => update('allDay', value)} /></View>
          {fields.map(([key, label, maxLength], index) => <View key={key} style={styles.field} onLayout={event => { positions.current[key] = event.nativeEvent.layout.y; }}>
            <Text style={styles.label}>{label}</Text><TextInput placeholderTextColor={colors.muted} selectionColor={colors.primary} ref={node => { fieldRefs.current[key] = node; }} accessibilityLabel={label} value={values[key] || ''} maxLength={maxLength}
              autoCapitalize={['startDate', 'start', 'end'].includes(key) ? 'none' : 'sentences'} autoCorrect={!['startDate', 'start', 'end'].includes(key)}
              keyboardType={['startDate', 'start', 'end'].includes(key) ? 'numbers-and-punctuation' : 'default'} returnKeyType={key === 'items' ? 'default' : 'next'}
              onSubmitEditing={() => fieldRefs.current[fields[index + 1]?.[0]]?.focus()} blurOnSubmit={false}
              onChangeText={value => update(key, value)} placeholder={key === 'child' ? t.family : undefined}
              multiline={key === 'items'} editable={!busy} style={[styles.input, touched && errors[key] && styles.invalid]} />
            {touched && errors[key] && <Text accessibilityRole="alert" style={styles.error}>{t[errors[key]]}</Text>}
          </View>)}
          {firstPlan && <Pressable accessibilityRole="button" accessibilityState={{ expanded: moreOpen }} onPress={() => setMoreOpen(value => !value)} style={styles.moreButton}>
            <Text style={styles.link}>{moreOpen ? t.lessDetails : t.moreDetails}</Text><ChevronRight size={17} color={colors.primary} style={moreOpen && styles.moreExpanded} />
          </Pressable>}
          <Text style={styles.local}>{t.draftNote}</Text>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{t[error] || t.saveFailed}</Text>}
        </ScrollView>
        <View style={styles.footer}><Pressable accessibilityRole="button" accessibilityState={{ disabled: !!busy, busy: !!busy }} disabled={busy} onPress={submit} style={[styles.primary, busy && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.primaryText}>{t.save}</Text>}
        </Pressable></View>
  </KeyboardAvoidingView>;
}

function createStyles(colors, palettes) { return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface }, top: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  flex: { flex: 1, minWidth: 0 }, heading: { color: colors.ink, fontSize: 22, lineHeight: 29, fontWeight: '700' }, caption: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  clock: { color: colors.primary, fontSize: 12, fontVariant: ['tabular-nums'], backgroundColor: colors.primarySoft, padding: 9, borderRadius: 8 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, textButton: { minWidth: 44, minHeight: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  dateNav: { paddingHorizontal: 8, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.surface2 }, date: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  viewPicker: { paddingHorizontal: 16, paddingTop: 10 },
  list: { padding: 16, gap: 12, flexGrow: 1 }, empty: { paddingVertical: 34, alignItems: 'center', gap: 14 }, emptyTitle: { textAlign: 'center', fontSize: 22, lineHeight: 29, color: colors.ink, fontWeight: '600' },
  emptyStep: { color: colors.primary, fontSize: 12, lineHeight: 18, fontWeight: '700' }, emptyBody: { textAlign: 'center' },
  emptyAction: { width: '100%', maxWidth: 300 }, firstForm: { flex: 1, padding: 20, gap: 9 },
  monthAgendaHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
  monthAgendaTitle: { color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  monthAgendaCount: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  monthDayButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6 },
  monthEmpty: { color: colors.muted, fontSize: 14, lineHeight: 20, paddingVertical: 16 },
  secondary: { color: colors.muted, fontSize: 14, lineHeight: 22 }, local: { fontSize: 11, lineHeight: 18, color: colors.muted, textAlign: 'center', marginTop: 10 },
  event: { borderWidth: 1, borderColor: colors.line, borderLeftWidth: 4, borderLeftColor: palettes.green.line, borderRadius: 12, padding: 13, backgroundColor: palettes.green.soft, gap: 5 },
  childEvent: { backgroundColor: palettes.blue.soft, borderColor: palettes.blue.line, borderLeftColor: palettes.blue.line }, eventTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 }, time: { color: colors.ink, fontSize: 12, fontWeight: '600' },
  eventTitle: { color: colors.ink, fontSize: 18, lineHeight: 24, fontWeight: '700', marginTop: 5 }, detail: { color: colors.muted, fontSize: 12, lineHeight: 19 },
  footer: { flexShrink: 0, paddingHorizontal: 16, paddingVertical: 10, gap: 4, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  primary: { minHeight: 50, borderRadius: 11, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, primaryText: { color: colors.onPrimary, fontSize: 16, fontWeight: '600' },
  personalize: { minHeight: 44, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }, link: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  notice: { padding: 12, borderRadius: 8, backgroundColor: colors.errorSoft }, error: { color: colors.error, fontSize: 12, lineHeight: 19 }, resume: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
  deleteConfirm: { marginTop: 8, borderTopWidth: 1, borderColor: colors.line, paddingTop: 10 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  form: { padding: 20, gap: 18 }, field: { gap: 7 }, label: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, color: colors.ink, fontSize: 16, backgroundColor: colors.surface },
  invalid: { borderColor: colors.error }, switchRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  moreButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.line },
  moreExpanded: { transform: [{ rotate: '90deg' }] }
}); }
