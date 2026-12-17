import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState, Keyboard, Pressable, ScrollView, StyleSheet, Switch, Text, View, useWindowDimensions
} from 'react-native';
import {
  Bell, CalendarDays, Check, Clock3, Copy, Flag, MapPin, NotebookPen, Package,
  Pencil, Repeat2, Trash2, UserRound, Users
} from 'lucide-react-native';
import calendar from '../lib/calendar';
import model from './model';
import options from './event-options';
import recommendedTimes from './recommended-times';
import { Button, Field } from './ui';
import { useAppearance } from '../ui/AppearanceContext';

function useEditorStyles() {
  const { colors } = useAppearance();
  const s = useMemo(() => createStyles(colors), [colors]);
  return { colors, s };
}

const COPY = {
  en: {
    steps: ['Activity', 'Date & time', 'Details', 'Review'], next: 'Next', back: 'Back',
    stepCount: 'Step {step} of 4', stepHints: ['Start with a name and who’s going.', 'Choose when this activity happens.', 'Add a location, responsible adult, and anything to bring.', 'Check your plan. Nothing is saved until you tap Save activity.'],
    editSection: 'Edit',
    recommended: 'Recommended times', recommendationScope: 'Based on this date in this calendar. Tap a time to use it.',
    recommendationRepeat: 'Repeating dates need a separate check.', recommendationApplied: 'Time updated. Review your plan before saving.',
    recommendationChanged: 'Availability changed. Choose an updated time.', recommendationEmpty: 'No matching times between 7 AM and 10 PM. You can still enter a time.',
    recommendationMinutes: '{count} min', recommendationDate: 'Choose a date to see suggested times.',
    recommendationTime: 'Enter valid start and end times to see suggestions.', recommendationMultiDay: 'Use manual times for multi-day plans.',
    recommendationPeople: 'Choose who’s going to see suggested times.', recommendationPast: 'For past dates, enter your time manually.', recommendationUnavailable: 'Suggested times are unavailable. You can enter a time manually.',
    title: 'Activity title', titleHint: 'For example, soccer practice', person: 'Who’s going?', family: 'Everyone',
    date: 'Start date', endDate: 'End date (optional)', dateHint: 'YYYY-MM-DD', allDay: 'All day', start: 'Starts', end: 'Ends',
    timeHint: 'Use 24-hour times, for example 15:30.', location: 'Location', placeHint: 'Address or place name',
    responsible: 'Pickup / responsible adult', adultHint: 'For example, Dad', items: 'What to bring', itemsHint: 'Water bottle, cleats, or anything else',
    notes: 'Notes', notesHint: 'Anything else to remember', importance: 'Importance', low: 'Low', normal: 'Normal', high: 'High',
    reminder: 'Reminder preference', noReminder: 'None', atStart: 'At the start', before10: '10 min before', before30: '30 min before',
    reminderHint: 'Reminder preferences are saved with this activity. Phone notifications depend on your settings and permission.',
    repeats: 'Repeats', none: 'Does not repeat', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly',
    every: 'Every', dayUnit: 'days', weekUnit: 'weeks', monthUnit: 'months', yearUnit: 'years', through: 'Through',
    interval: 'Repeat every', intervalHint: '1–12', weekdays: 'Days of the week', until: 'Repeat until (optional)',
    seriesHint: 'Changes apply to the whole repeating activity.', cancel: 'Cancel', save: 'Save activity', saving: 'Saving…',
    occurrenceHint: 'You’re editing one occurrence. Other dates in this repeating activity stay as planned.',
    overlapping: 'More than one occurrence covers this date. Choose the occurrence to change after tapping Edit or Delete.',
    edit: 'Edit activity', delete: 'Delete activity', deleting: 'Deleting…', deleteTitle: 'Delete this activity?',
    deleteBody: 'This removes the entire activity and its repeating dates. Other activities are kept.', keep: 'Keep activity',
    confirmDelete: 'Yes, delete activity', readOnly: 'This activity is managed by its source and can’t be edited here.',
    noTime: 'Time not set', noDate: 'Date not set', cancelled: 'Cancelled', when: 'When', seriesStart: 'Repeating series starts',
    where: 'Where', who: 'Who’s going', adult: 'Responsible adult', notAssigned: 'Not assigned', supplies: 'What to bring',
    validation: 'Please check the highlighted details.', failed: 'Could not save. Please try again.', deleteFailed: 'Could not delete. Please try again.',
    errors: {
      titleRequired: 'Enter an activity title.', dateRequired: 'Choose a start date.', dateInvalid: 'Use a valid date as YYYY-MM-DD.',
      endDateInvalid: 'Use a valid end date as YYYY-MM-DD.', endDateBeforeStart: 'End date must be on or after the start date.',
      endDateRequired: 'Choose an end date for this activity.', startTimeRequired: 'Enter a start time.', startTimeInvalid: 'Use a valid 24-hour time, such as 09:00.',
      endTimeRequired: 'Enter an end time.', endTimeInvalid: 'Use a valid 24-hour time, such as 10:00.', endAfterStart: 'End time must follow the start time.',
      childInvalid: 'Choose a family member.', recurrenceInvalid: 'Choose a repeat option.', repeatIntervalInvalid: 'Use a whole number from 1 to 12.',
      repeatUntilInvalid: 'Use a valid date as YYYY-MM-DD.', repeatUntilBeforeStart: 'Repeat-until date must be on or after the start date.',
      repeatDaysRequired: 'Choose at least one weekday.', eventReadOnly: 'This source activity can’t be edited here.',
      responsibleTooLong: 'Use 60 characters or fewer.', responsibleInvalid: 'Use 60 characters or fewer.',
      itemsTooLong: 'Use 160 characters or fewer.', itemsInvalid: 'Use 160 characters or fewer.',
      importanceInvalid: 'Choose low, normal, or high importance.', reminderInvalid: 'Choose a reminder option.'
    }
  },
  zh: {
    steps: ['活动', '日期与时间', '详情', '核对'], next: '下一步', back: '上一步',
    stepCount: '第 {step} 步，共 4 步', stepHints: ['先填写活动名称并选择参与家人。', '选择活动日期与时间。', '补充地点、负责人及需要携带的物品。', '请核对安排。点击“保存活动”后才会保存。'],
    editSection: '修改',
    recommended: '推荐时段', recommendationScope: '根据此日历中当天的安排提供建议，点击时段即可使用。',
    recommendationRepeat: '重复活动的其他日期仍需单独核对。', recommendationApplied: '时间已更新，保存前请核对安排。',
    recommendationChanged: '空闲时间已更改，请选择更新后的时段。', recommendationEmpty: '早上 7 点至晚上 10 点没有符合条件的时段，仍可手动输入时间。',
    recommendationMinutes: '{count} 分钟', recommendationDate: '请选择日期以查看推荐时段。',
    recommendationTime: '请输入有效的开始和结束时间以查看推荐时段。', recommendationMultiDay: '多日活动请手动设置时间。',
    recommendationPeople: '请选择参与家人以查看推荐时段。', recommendationPast: '过去日期的活动请手动输入时间。', recommendationUnavailable: '暂时无法推荐时段，你仍可手动输入时间。',
    title: '活动标题', titleHint: '例如：足球练习', person: '参与家人', family: '所有人',
    date: '开始日期', endDate: '结束日期（可选）', dateHint: 'YYYY-MM-DD', allDay: '全天', start: '开始时间', end: '结束时间',
    timeHint: '请使用 24 小时制，例如 15:30。', location: '地点', placeHint: '地址或地点名称',
    responsible: '接送／负责人', adultHint: '例如：爸爸', items: '需要携带', itemsHint: '水壶、球鞋或其他物品',
    notes: '备注', notesHint: '补充活动详情', importance: '重要程度', low: '低', normal: '普通', high: '高',
    reminder: '提醒偏好', noReminder: '无', atStart: '开始时', before10: '提前 10 分钟', before30: '提前 30 分钟',
    reminderHint: '提醒偏好会随此活动保存。手机通知取决于你的设置与授权。',
    repeats: '重复', none: '不重复', daily: '每天', weekly: '每周', monthly: '每月', yearly: '每年',
    every: '每', dayUnit: '天', weekUnit: '周', monthUnit: '个月', yearUnit: '年', through: '截止',
    interval: '重复间隔', intervalHint: '1–12', weekdays: '每周日期', until: '重复截止日期（可选）',
    seriesHint: '修改将应用于整项重复活动。', cancel: '取消', save: '保存活动', saving: '保存中…',
    occurrenceHint: '你正在编辑单次活动，重复活动的其他日期保持原安排。',
    overlapping: '此日期有多次重叠的重复活动。点击编辑或删除后，请选择要修改的那一次。',
    edit: '编辑活动', delete: '删除活动', deleting: '删除中…', deleteTitle: '删除这项活动？',
    deleteBody: '将删除整项活动及其重复日期，保留其他活动。', keep: '保留活动',
    confirmDelete: '确认删除活动', readOnly: '这项活动由来源管理，无法在此编辑。',
    noTime: '时间待定', noDate: '日期待定', cancelled: '已取消', when: '时间', seriesStart: '重复活动开始日期',
    where: '地点', who: '参与家人', adult: '负责人', notAssigned: '尚未安排', supplies: '需要携带',
    validation: '请检查标出的活动详情。', failed: '保存失败，请重试。', deleteFailed: '删除失败，请重试。',
    errors: {
      titleRequired: '请填写活动标题。', dateRequired: '请选择开始日期。', dateInvalid: '请输入有效日期，格式为 YYYY-MM-DD。',
      endDateInvalid: '请输入有效的结束日期，格式为 YYYY-MM-DD。', endDateBeforeStart: '结束日期不能早于开始日期。',
      endDateRequired: '请填写这项活动的结束日期。', startTimeRequired: '请填写开始时间。', startTimeInvalid: '请输入有效的 24 小时时间，例如 09:00。',
      endTimeRequired: '请填写结束时间。', endTimeInvalid: '请输入有效的 24 小时时间，例如 10:00。', endAfterStart: '结束时间须晚于开始时间。',
      childInvalid: '请选择参与家人。', recurrenceInvalid: '请选择重复选项。', repeatIntervalInvalid: '请输入 1 至 12 的整数。',
      repeatUntilInvalid: '请输入有效日期，格式为 YYYY-MM-DD。', repeatUntilBeforeStart: '截止日期不能早于开始日期。',
      repeatDaysRequired: '请至少选择一天。', eventReadOnly: '无法在此编辑来自其他来源的活动。',
      responsibleTooLong: '请使用不超过 60 个字符。', responsibleInvalid: '请使用不超过 60 个字符。',
      itemsTooLong: '请使用不超过 160 个字符。', itemsInvalid: '请使用不超过 160 个字符。',
      importanceInvalid: '请选择低、普通或高重要程度。', reminderInvalid: '请选择提醒选项。'
    }
  }
};

const text = value => typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
const repeated = model.isRecurringActivity;
const readOnlyEvent = event => !!(event?.externalSource || event?.isBuiltInHoliday);
const reminderKey = value => value == null ? 'none' : String(value);
const reminderNumber = value => value === 'none' ? null : Number(value);
const optionCopy = {
  en: { more: 'Event options', shortcuts: 'Event shortcuts', duplicate: 'Duplicate', type: 'Event type', color: 'Color', icon: 'Icon',
    attendees: 'Attendees', status: 'Status', travel: 'Travel time before', noTravel: 'None',
    duration: 'Event length', minutes: 'min', conflict: 'Schedule conflict', optionInvalid: 'Choose an available option.', iconInvalid: 'Enter an emoji or short icon.',
    before: 'Buffer before (minutes)', after: 'Buffer after (minutes)', bufferInvalid: 'Enter a whole number from 0 to 120.',
    activity: 'Activity', trip: 'Trip', deadline: 'Deadline', birthday: 'Birthday', holiday: 'Holiday',
    confirmed: 'Confirmed', tentative: 'Tentative', cancelled: 'Cancelled', school: 'School', sports: 'Sports', bedtime: 'Bedtime', chores: 'Chores',
    colors: ['By activity', 'Red', 'Yellow', 'Purple', 'Coral', 'Green', 'Orange', 'Teal', 'Gray', 'Indigo', 'Cyan', 'Brown'] },
  zh: { more: '活动选项', shortcuts: '活动快捷模板', duplicate: '复制', type: '活动类型', color: '颜色', icon: '图标',
    attendees: '参与者', status: '状态', travel: '活动前的交通时间', noTravel: '无',
    duration: '活动时长', minutes: '分钟', conflict: '日程冲突', optionInvalid: '请选择可用选项。', iconInvalid: '请输入表情或简短图标。',
    before: '活动前缓冲时间（分钟）', after: '活动后缓冲时间（分钟）', bufferInvalid: '请输入 0 到 120 的整数。',
    activity: '活动', trip: '旅行', deadline: '截止日期', birthday: '生日', holiday: '节日',
    confirmed: '已确认', tentative: '待定', cancelled: '已取消', school: '上学', sports: '体育', bedtime: '睡觉', chores: '家务',
    colors: ['按活动', '红色', '黄色', '紫色', '珊瑚色', '绿色', '橙色', '蓝绿色', '灰色', '靛蓝色', '青色', '棕色'] },
};
const eventOptions = ['eventType', 'icon', 'color', 'attendees', 'status', 'travelMinutes', 'bufferBeforeMinutes', 'bufferAfterMinutes'];

function FormChoices({ label, options, value, onChange, disabled, error, onLayout, wrap = false }) {
  const { colors, s } = useEditorStyles();
  const choices = options.map(option => <Pressable key={String(option.value)} accessibilityRole="button" accessibilityLabel={`${label}: ${option.label}`}
    accessibilityState={{ selected: value === option.value, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(option.value)}
    style={({ pressed }) => [s.choice, wrap && s.wrappedChoice, value === option.value && s.choiceSelected, (pressed || disabled) && s.dim]}>
    <Text style={[s.choiceText, wrap && s.wrappedChoiceText, value === option.value && s.choiceSelectedText]}>{option.label}</Text>
  </Pressable>);
  return <View onLayout={onLayout} style={s.choiceGroup}>
    <Text style={s.label}>{label}</Text>
    {wrap ? <View style={s.choiceGrid}>{choices}</View>
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.choiceList} keyboardShouldPersistTaps="handled">{choices}</ScrollView>}
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
}

function dateText(value, language, fallback) {
  const date = value instanceof Date ? value : calendar.parseDateKey(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', {
    weekday: 'long', month: 'short', day: 'numeric', year: 'numeric'
  }) : fallback;
}

function dateIdentity(value) { return value instanceof Date ? calendar.dateKey(value) : text(value); }

export function ActivityEditor(props) {
  return <EditorBody key={`${props.event?.id ?? 'new'}:${dateIdentity(props.date)}`} {...props} />;
}

function EditorBody({ event = null, date, initialDraft, copyDraft, kids = [], events = [], preferences, language = 'en', busy, disabled = false, error, onSave, onCancel, onDirtyChange, scope }) {
  const { colors, s } = useEditorStyles();
  const { height } = useWindowDimensions();
  const t = COPY[language] || COPY.en;
  const extra = optionCopy[language] || optionCopy.en;
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [step, setStep] = useState(0);
  const wizard = !event;
  const [recommendationVersion, setRecommendationVersion] = useState(0);
  const [recommendationNotice, setRecommendationNotice] = useState('');
  const [form, setForm] = useState(() => {
    const seed = !event && initialDraft && typeof initialDraft === 'object' && !Array.isArray(initialDraft) ? initialDraft : null;
    const seededDate = typeof seed?.startDate === 'string' && Number.isFinite(calendar.parseDateKey(seed.startDate).getTime()) ? seed.startDate : date;
    const initial = model.initialEventForm(event || copyDraft, seededDate, preferences);
    // A proposed window seeds a new form; it is never an existing activity or
    // a source of IDs, recurrence or other activity metadata.
    if (seed) for (const [source, target] of [['startDate', 'date'], ['endDate', 'endDate'], ['start', 'start'], ['end', 'end']]) {
      if (typeof seed[source] === 'string') initial[target] = seed[source];
    }
    return initial;
  });
  const initialForm = useRef(form);
  const conflicts = useMemo(() => options.conflictingEvents(form, events, event?.id), [form, events, event?.id]);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const touched = useRef(new Set());
  const generatedEndDate = useRef(null), templateValues = useRef({});
  const draftIdentity = useRef(null);
  const active = useRef(true), request = useRef(false), scroll = useRef(null);
  const inputs = useRef({}), positions = useRef({}), pendingError = useRef(null);
  const readOnly = readOnlyEvent(event), locked = !!busy || saving || readOnly || disabled;
  const recommendationInput = useRef(null);
  recommendationInput.current = { form, events, kids, originalId: event?.id, locked, wizard, step };
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { onDirtyChange?.(model.eventFormChanged(initialForm.current, form)); }, [form, onDirtyChange]);

  const profiles = (Array.isArray(kids) ? kids : []).filter(kid => kid && typeof kid.name === 'string' && kid.name.trim());
  const matched = profiles.find(kid => kid.name === form.child || String(kid.id) === String(form.child));
  const childValue = matched?.name || form.child || '__family__';
  const people = [{ value: '__family__', label: t.family }, ...profiles.map(kid => ({ value: kid.name, label: kid.name }))];
  if (!people.some(option => option.value === childValue)) people.push({ value: childValue, label: text(childValue) });
  const weekNames = language === 'zh' ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const importance = ['low', 'normal', 'high'].map(value => ({ value, label: t[value] }));
  if (form.importance && !importance.some(option => option.value === form.importance)) importance.push({ value: form.importance, label: text(form.importance) });
  const reminderOptions = [{ value: 'none', label: t.noReminder }, { value: '0', label: t.atStart }, { value: '10', label: t.before10 }, { value: '30', label: t.before30 }];
  const currentReminder = reminderKey(form.reminderMinutes);
  if (!reminderOptions.some(option => option.value === currentReminder)) reminderOptions.push({ value: currentReminder, label: language === 'zh' ? `提前 ${currentReminder} 分钟` : `${currentReminder} min before` });
  const recommendations = useMemo(() => recommendedTimes.recommendTimes({ form, events, kids, originalId: event?.id }),
    [form, events, kids, event?.id, recommendationVersion, step]);
  useEffect(() => {
    if (!wizard || step !== 1) return;
    const refresh = () => setRecommendationVersion(value => value + 1);
    const timer = setInterval(refresh, 60000);
    timer?.unref?.();
    const subscription = AppState?.addEventListener?.('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); subscription?.remove(); };
  }, [wizard, step]);
  const recommendationContext = recommendations.duration ? [
    calendar.parseDateKey(form.date).toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric' }),
    t.recommendationMinutes.replace('{count}', recommendations.duration),
    recommendations.people?.map(name => name === '__family__' ? t.family : name).join(', '),
  ].filter(Boolean).join(' · ') : '';
  const recommendationReason = ({ date: t.recommendationDate, time: t.recommendationTime, people: t.recommendationPeople,
    multiDay: t.recommendationMultiDay, past: t.recommendationPast, full: t.recommendationEmpty })[recommendations.reason] || t.recommendationUnavailable;

  const fieldError = key => errors[key] ? t.errors[errors[key]] || extra[errors[key]] || t.validation : '';
  const position = key => layout => {
    positions.current[key] = layout.nativeEvent.layout.y;
    if (pendingError.current === key) revealField(key);
  };
  const field = key => ({ inputRef: input => { inputs.current[key] = input; }, onLayout: position(key) });

  function revealField(key) {
    const reveal = () => {
      if (!active.current || pendingError.current !== key || !Number.isFinite(positions.current[key])) return;
      pendingError.current = null;
      scroll.current?.scrollTo({ y: Math.max(0, positions.current[key] - 12), animated: true });
      inputs.current[key]?.focus();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(reveal);
    else reveal();
  }

  function fieldStep(key) {
    if (['title', 'child'].includes(key)) return 0;
    if (['date', 'endDate', 'start', 'end', 'recurrence', 'repeatInterval', 'repeatDays', 'repeatUntil'].includes(key)) return 1;
    return 2;
  }

  function goStep(value) {
    if (locked) return;
    Keyboard.dismiss();
    pendingError.current = null;
    setStep(value);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function nextStep() {
    if (locked || step >= 3) return;
    let checked;
    try { checked = model.buildCalendarEvent(event, form, kids, preferences); }
    catch { checked = { errors: { event: 'eventReadOnly' } }; }
    const relevant = Object.fromEntries(Object.entries(checked.errors || {}).filter(([key]) => step === 2 || fieldStep(key) === step));
    setErrors(relevant);
    if (Object.keys(relevant).length) {
      if (eventOptions.some(key => relevant[key])) setOptionsOpen(true);
      revealError(relevant);
      return;
    }
    goStep(step + 1);
  }

  function revealError(nextErrors) {
    const first = ['title', 'child', 'date', 'endDate', 'start', 'end', 'location', 'responsible', 'items', 'notes',
      'importance', 'reminderMinutes', 'recurrence', 'repeatInterval', 'repeatDays', 'repeatUntil',
      ...eventOptions].find(key => nextErrors[key]);
    pendingError.current = first || null;
    if (wizard && first && fieldStep(first) !== step) {
      Keyboard.dismiss();
      setStep(fieldStep(first));
      scroll.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    // A newly opened More options section must finish layout before scrolling.
    if (first && (!eventOptions.includes(first) || optionsOpen)) revealField(first);
  }

  function change(key, value) {
    if (locked) return;
    pendingError.current = null;
    setRecommendationNotice('');
    delete templateValues.current[key];
    if (['endDate', 'eventType'].includes(key)) generatedEndDate.current = null;
    touched.current.add(key);
    setForm(previous => ({ ...previous, [key]: value }));
    setErrors(previous => { const next = { ...previous }; delete next[key]; return next; });
    setFailure('');
  }

  function changeRecurrence(value) {
    if (locked) return;
    const anchor = calendar.parseDateKey(form.date);
    change('recurrence', value);
    if (value === 'weekly' && !form.repeatDays?.length && Number.isFinite(anchor.getTime())) change('repeatDays', [anchor.getDay()]);
  }

  function applyTemplate(key) {
    if (locked) return;
    const template = options.templates[key];
    const anchor = calendar.parseDateKey(form.date);
    const defaults = model.initialEventForm(null, form.date, preferences);
    const suppliedWindow = { date: 'startDate', endDate: 'endDate', start: 'start', end: 'end' };
    Object.entries({ title: extra[key], items: '', eventType: 'activity', allDay: false,
      endDate: key === 'trip' ? form.date : '', repeatInterval: '1', repeatUntil: '',
      repeatDays: [Number.isFinite(anchor.getTime()) ? anchor.getDay() : 1], ...template })
      .forEach(([name, value]) => {
        const same = previous => JSON.stringify(form[name]) === JSON.stringify(previous);
        const wasSeeded = Object.prototype.hasOwnProperty.call(templateValues.current, name) && same(templateValues.current[name]);
        const supplied = typeof initialDraft?.[suppliedWindow[name]] === 'string';
        if (!wasSeeded && (copyDraft || supplied || touched.current.has(name) || !same(defaults[name]))) return;
        change(name, value);
        templateValues.current[name] = value;
        if (name === 'endDate') generatedEndDate.current = value;
      });
  }

  function setDuration(minutes) {
    if (locked) return;
    const start = model.timeMinutes(form.start);
    if (start === null || !Number.isFinite(calendar.parseDateKey(form.date).getTime())) return;
    const end = start + minutes;
    const endDate = end >= 1440 ? calendar.dateKey(calendar.addDays(calendar.parseDateKey(form.date), 1)) : '';
    const managed = !form.endDate || generatedEndDate.current === form.endDate;
    change('end', `${String(Math.floor(end / 60) % 24).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`);
    // A duration may update a date supplied by either shortcut.
    if (managed) {
      const nextDate = endDate || (form.eventType === 'trip' ? form.date : '');
      change('endDate', nextDate);
      generatedEndDate.current = nextDate;
    }
  }

  function applyRecommendedTime(slot) {
    const latest = recommendationInput.current;
    if (latest.locked || !latest.wizard || latest.step !== 1) return;
    const fresh = recommendedTimes.recommendTimes(latest);
    if (!fresh.slots.some(value => value.date === slot.date && value.start === slot.start && value.end === slot.end)) {
      setRecommendationVersion(value => value + 1);
      setRecommendationNotice('changed');
      return;
    }
    Keyboard.dismiss();
    change('start', slot.start); change('end', slot.end);
    generatedEndDate.current = null;
    setRecommendationNotice('applied');
  }

  function toggleAttendee(name) {
    const selected = form.attendees || [];
    const next = selected.includes(name) ? selected.filter(item => item !== name) : [...selected.filter(item => item !== 'all'), name];
    change('attendees', name === 'all' || !next.length ? ['all'] : next);
  }

  async function save() {
    if (locked || request.current || typeof onSave !== 'function' || (wizard && step !== 3)) return;
    request.current = true;
    const submission = { ...form };
    if (!event && draftIdentity.current !== null) submission.id = draftIdentity.current;
    if (scope === 'occurrence') Object.assign(submission, { recurrence: 'none', repeatInterval: 1, repeatDays: [], repeatUntil: '' });
    // Preserve existing metadata, including legacy values the current choices do
    // not expose. The model receives only metadata the person actually changed.
    if (event) for (const key of ['responsible', 'items', 'importance', 'reminderMinutes']) {
      if (!touched.current.has(key) || form[key] === initialForm.current[key]) delete submission[key];
    }
    if (event) for (const key of eventOptions) {
      if (!touched.current.has(key)) delete submission[key];
    }
    if (!touched.current.has('eventType') && touched.current.has('endDate') && ['activity', 'trip'].includes(form.eventType)
      && (!form.endDate || !form.start || !form.end || form.end > form.start)) {
      submission.eventType = form.endDate ? 'trip' : 'activity';
    }
    let result;
    try { result = model.buildCalendarEvent(event, submission, kids, preferences); }
    catch { result = { event: null, errors: { event: 'eventReadOnly' } }; }
    setErrors(result.errors || {});
    if (!result.event) {
      request.current = false;
      if (eventOptions.some(key => result.errors?.[key])) setOptionsOpen(true);
      revealError(result.errors || {});
      return;
    }
    if (!event && draftIdentity.current === null) draftIdentity.current = result.event.id;
    setSaving(true); setFailure('');
    try {
      const saved = await onSave(result.event, { original: event });
      if (active.current && saved === false) setFailure(t.failed);
    } catch { if (active.current) setFailure(t.failed); }
    finally { request.current = false; if (active.current) setSaving(false); }
  }

  const inputProps = { editable: !locked, autoCorrect: false };
  const sectionProps = page => ({
    style: wizard && step !== page ? { display: 'none' } : undefined,
    accessibilityElementsHidden: wizard && step !== page,
    importantForAccessibility: wizard && step !== page ? 'no-hide-descendants' : 'auto',
    onLayout: () => { if (pendingError.current && (!wizard || step === page)) revealField(pendingError.current); },
  });
  const reviewLine = (label, value) => value ? <View key={label} style={s.reviewLine}><Text style={s.detailLabel}>{label}</Text><Text selectable style={s.detailValue}>{value}</Text></View> : null;
  const reviewCard = (page, lines) => <View style={s.reviewCard}><View style={s.reviewCardHeading}><Text style={s.reviewTitle}>{t.steps[page]}</Text><Button secondary disabled={locked} onPress={() => goStep(page)} label={`${t.editSection}: ${t.steps[page]}`}>{t.editSection}</Button></View>{lines}</View>;
  return <View style={[s.panel, wizard && { height: Math.min(height * 0.78, 720) }]}>
    {wizard && <View style={s.stepHeader}>
      <Text accessibilityLiveRegion="polite" style={s.detailLabel}>{t.stepCount.replace('{step}', step + 1)}</Text>
      <View accessibilityRole="progressbar" accessibilityLabel={t.steps[step]} accessibilityValue={{ min: 1, max: 4, now: step + 1 }} style={s.stepTrack}>{t.steps.map((name, index) => <View key={name} style={[s.stepSegment, index <= step && { backgroundColor: colors.primary }]} />)}</View>
      <Text accessibilityRole="header" style={s.stepTitle}>{t.steps[step]}</Text><Text style={s.detailSecondary}>{t.stepHints[step]}</Text>
    </View>}
    <ScrollView ref={scroll} style={[s.scroll, wizard && { flex: 1 }]} contentContainerStyle={s.formContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      {(repeated(event) || scope === 'occurrence') && <View style={s.notice}><Repeat2 color={colors.primary} size={18} /><Text style={s.noticeText}>{scope === 'occurrence' ? t.occurrenceHint : t.seriesHint}</Text></View>}
      {readOnly && <Text accessibilityRole="alert" style={s.error}>{t.readOnly}</Text>}
      {!!(Object.keys(errors).length > 0 || error || failure) && <View style={s.errorBox}><Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error || failure || t.validation}</Text></View>}
      <View {...sectionProps(0)}>
      <Field label={t.title} value={text(form.title)} onChangeText={value => change('title', value)} error={fieldError('title')} placeholder={t.titleHint} autoCapitalize="sentences" {...field('title')} {...inputProps} />
      {!event && !copyDraft && <FormChoices wrap label={extra.shortcuts} options={Object.keys(options.templates).map(value => ({ value, label: `${options.templates[value].icon} ${extra[value]}` }))} disabled={locked} onChange={applyTemplate} />}
      <FormChoices label={t.person} options={people} value={childValue} disabled={locked} error={fieldError('child')} onChange={value => change('child', value)} onLayout={position('child')} />
      </View>
      <View {...sectionProps(1)}>
      <Field label={t.date} value={text(form.date)} onChangeText={value => change('date', value)} error={fieldError('date')} placeholder={t.dateHint} maxLength={10} autoCapitalize="none" {...field('date')} {...inputProps} />
      <Field label={t.endDate} value={text(form.endDate)} onChangeText={value => change('endDate', value)} error={fieldError('endDate')} placeholder={t.dateHint} maxLength={10} autoCapitalize="none" {...field('endDate')} {...inputProps} />
      <View style={s.toggleRow}><Text style={s.toggleLabel}>{t.allDay}</Text><Switch accessibilityLabel={t.allDay} value={!!form.allDay} disabled={locked} onValueChange={value => change('allDay', value)} trackColor={{ false: colors.line, true: colors.primary }} thumbColor={colors.onPrimary} /></View>
      {!form.allDay && <><View style={s.timeRow} onLayout={layout => { position('start')(layout); position('end')(layout); }}><View style={s.flex}><Field label={t.start} value={text(form.start)} onChangeText={value => change('start', value)} error={fieldError('start')} placeholder="09:00" maxLength={5} inputRef={input => { inputs.current.start = input; }} {...inputProps} /></View><View style={s.flex}><Field label={t.end} value={text(form.end)} onChangeText={value => change('end', value)} error={fieldError('end')} placeholder="10:00" maxLength={5} inputRef={input => { inputs.current.end = input; }} {...inputProps} /></View></View><Text style={s.hint}>{t.timeHint}</Text></>}
      {!form.allDay && model.timeMinutes(form.start) !== null && <FormChoices label={extra.duration}
        options={[15, 30, 60, 90].map(value => ({ value, label: `${value} ${extra.minutes}` }))} disabled={locked} onChange={setDuration} />}
      {wizard && !form.allDay && form.status !== 'cancelled' && <View style={s.recommendations}>
        <Text accessibilityRole="header" style={s.reviewTitle}>{t.recommended}</Text>
        {!!recommendationContext && <Text style={s.detailSecondary}>{recommendationContext}</Text>}
        {recommendations.slots.length ? <>
          <View style={s.recommendationChoices}>{recommendations.slots.map(slot => {
            const selected = form.start === slot.start && form.end === slot.end;
            const range = `${calendar.formatTime(slot.start, language)} – ${calendar.formatTime(slot.end, language)}`;
            return <Pressable key={`${slot.date}:${slot.start}`} accessibilityRole="button"
              accessibilityLabel={`${t.recommended}: ${range}. ${recommendationContext}`}
              accessibilityState={{ selected, disabled: locked }} disabled={locked} onPress={() => applyRecommendedTime(slot)}
              style={({ pressed }) => [s.recommendationChoice, selected && s.recommendationSelected, (pressed || locked) && s.dim]}>
              <Clock3 size={18} color={colors.primary} aria-hidden={true} /><Text style={s.recommendationRange}>{range}</Text>
              {selected && <Check size={18} color={colors.primary} aria-hidden={true} />}
            </Pressable>;
          })}</View>
          <Text style={s.detailSecondary}>{t.recommendationScope}</Text>
          {form.recurrence && form.recurrence !== 'none' && <Text style={s.detailSecondary}>{t.recommendationRepeat}</Text>}
        </> : <Text style={s.detailSecondary}>{recommendationReason}</Text>}
        {!!recommendationNotice && <Text accessibilityLiveRegion="polite" style={s.recommendationStatus}>{recommendationNotice === 'applied' ? t.recommendationApplied : t.recommendationChanged}</Text>}
      </View>}
      {!!conflicts.length && <View style={s.notice}><Text accessibilityLiveRegion="polite" style={s.noticeText}>
        {extra.conflict} · {conflicts.slice(0, 3).map(item => text(item.title) || t.title).join(', ')}
      </Text></View>}
      {scope !== 'occurrence' && <FormChoices label={t.repeats} options={['none', 'daily', 'weekly', 'monthly', 'yearly'].map(value => ({ value, label: t[value] }))} value={form.recurrence || 'none'} disabled={locked} error={fieldError('recurrence')} onChange={changeRecurrence} onLayout={position('recurrence')} />}
      {scope !== 'occurrence' && form.recurrence && form.recurrence !== 'none' && <>
        <Field label={t.interval} value={text(form.repeatInterval)} onChangeText={value => change('repeatInterval', value)} error={fieldError('repeatInterval')} keyboardType="number-pad" maxLength={2} placeholder={t.intervalHint} {...field('repeatInterval')} {...inputProps} />
        {form.recurrence === 'weekly' && <View style={s.choiceGroup} onLayout={position('repeatDays')}><Text style={s.label}>{t.weekdays}</Text><View style={s.weekdays}>{[1, 2, 3, 4, 5, 6, 0].map(day => {
          const selected = Array.isArray(form.repeatDays) && form.repeatDays.includes(day);
          return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={weekNames[day]} accessibilityState={{ checked: selected, disabled: locked }} disabled={locked}
            onPress={() => change('repeatDays', selected ? form.repeatDays.filter(value => value !== day) : [...(form.repeatDays || []), day])} style={[s.weekday, selected && s.choiceSelected]}>
            <Text style={[s.choiceText, selected && s.choiceSelectedText]}>{weekNames[day]}</Text>
          </Pressable>;
        })}</View>{!!errors.repeatDays && <Text accessibilityRole="alert" style={s.error}>{fieldError('repeatDays')}</Text>}</View>}
        <Field label={t.until} value={text(form.repeatUntil)} onChangeText={value => change('repeatUntil', value)} error={fieldError('repeatUntil')} placeholder={t.dateHint} maxLength={10} autoCapitalize="none" {...field('repeatUntil')} {...inputProps} />
      </>}
      </View>
      <View {...sectionProps(2)}>
      <Field label={t.location} value={text(form.location)} onChangeText={value => change('location', value)} placeholder={t.placeHint} {...field('location')} {...inputProps} />
      <Field label={t.responsible} value={text(form.responsible)} onChangeText={value => change('responsible', value)} error={fieldError('responsible')} placeholder={t.adultHint} maxLength={60} {...field('responsible')} {...inputProps} />
      <Field label={t.items} value={text(form.items)} onChangeText={value => change('items', value)} error={fieldError('items')} placeholder={t.itemsHint} maxLength={160} {...field('items')} {...inputProps} />
      <Field label={t.notes} value={text(form.notes)} onChangeText={value => change('notes', value)} multiline placeholder={t.notesHint} {...field('notes')} {...inputProps} />
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: optionsOpen }} style={s.toggleRow} onPress={() => setOptionsOpen(value => !value)}>
        <Text style={s.label}>{extra.more}</Text><Text style={s.label}>{optionsOpen ? '−' : '+'}</Text>
      </Pressable>
      {optionsOpen && <>
        <FormChoices label={extra.type} options={options.types.map(value => ({ value, label: extra[value] }))}
          value={form.eventType} disabled={locked} error={fieldError('eventType')} onChange={value => change('eventType', value)} onLayout={position('eventType')} />
        <FormChoices label={extra.status} options={options.statuses.map(value => ({ value, label: extra[value] }))}
          value={form.status} disabled={locked} error={fieldError('status')} onChange={value => change('status', value)} onLayout={position('status')} />
        <FormChoices label={extra.travel} options={options.travelTimes.map(value => ({ value, label: value ? `${value} ${extra.minutes}` : extra.noTravel }))}
          value={form.travelMinutes} disabled={locked} error={fieldError('travelMinutes')} onChange={value => change('travelMinutes', value)} onLayout={position('travelMinutes')} />
        {[['bufferBeforeMinutes', extra.before], ['bufferAfterMinutes', extra.after]].map(([key, label]) =>
          <Field key={key} label={label} value={form[key]} onChangeText={value => change(key, value)} error={fieldError(key)}
            keyboardType="number-pad" maxLength={3} {...field(key)} {...inputProps} />)}
        <Text style={s.label}>{extra.color}</Text>
        <View onLayout={position('color')} style={s.optionWrap}>{options.colorIds.map((id, index) => <Pressable key={id} accessibilityRole="radio"
          accessibilityLabel={extra.colors[index]} accessibilityState={{ checked: form.color === id, disabled: locked }} disabled={locked}
          onPress={() => change('color', id)} style={s.swatchButton}>
          <View style={[s.swatch, { borderColor: options.colors[id][0], backgroundColor: form.color === id ? options.colors[id][0] : colors.surface }]} />
        </Pressable>)}</View>
        {!!errors.color && <Text accessibilityRole="alert" style={s.error}>{fieldError('color')}</Text>}
        <FormChoices label={extra.icon} options={options.icons.map(value => ({ value, label: value }))}
          value={form.icon} disabled={locked} onChange={value => change('icon', value)} />
        <Field label={extra.icon} value={text(form.icon)} onChangeText={value => change('icon', value)} error={fieldError('icon')} maxLength={12} {...field('icon')} {...inputProps} />
        <Text style={s.label}>{extra.attendees}</Text>
        <View onLayout={position('attendees')} style={s.optionWrap}>{[{ name: 'all', label: t.family }, ...profiles.filter(person => person.name !== 'all').map(person => ({ name: person.name, label: person.name }))].map(({ name, label }) => {
          const checked = form.attendees.includes(name);
          return <Pressable key={name} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: locked }} disabled={locked}
            onPress={() => toggleAttendee(name)} style={[s.choice, checked && s.choiceSelected]}>
            <Text style={[s.choiceText, checked && s.choiceSelectedText]}>{label}</Text>
          </Pressable>;
        })}</View>
        {!!errors.attendees && <Text accessibilityRole="alert" style={s.error}>{fieldError('attendees')}</Text>}
      </>}
      <FormChoices label={t.importance} options={importance} value={form.importance || 'normal'} disabled={locked} error={fieldError('importance')} onChange={value => change('importance', value)} onLayout={position('importance')} />
      <FormChoices label={t.reminder} options={reminderOptions} value={currentReminder} disabled={locked} error={fieldError('reminderMinutes')} onChange={value => change('reminderMinutes', reminderNumber(value))} onLayout={position('reminderMinutes')} />
      <Text style={s.hint}>{t.reminderHint}</Text>
      </View>
      {wizard && step === 3 && <View style={s.reviewCards}>
        {reviewCard(0, <>{reviewLine(t.title, text(form.title))}{reviewLine(t.person, childValue === '__family__' ? t.family : text(childValue))}</>)}
        {reviewCard(1, <>{reviewLine(t.when, `${dateText(form.date, language, t.noDate)}\n${form.allDay ? t.allDay : `${calendar.formatTime(form.start, language)} – ${calendar.formatTime(form.end, language)}`}`)}{reviewLine(t.endDate, form.endDate ? dateText(form.endDate, language, t.noDate) : '')}{form.recurrence !== 'none' && reviewLine(t.repeats, t[form.recurrence])}{form.recurrence !== 'none' && <>{reviewLine(t.interval, text(form.repeatInterval))}{form.recurrence === 'weekly' && reviewLine(t.weekdays, (form.repeatDays || []).map(day => weekNames[day]).join(', '))}{reviewLine(t.until, form.repeatUntil)}</>}</>)}
        {reviewCard(2, <>{reviewLine(t.location, form.location)}{reviewLine(t.responsible, form.responsible || t.notAssigned)}{reviewLine(t.items, form.items)}{reviewLine(t.notes, form.notes)}{form.importance !== 'normal' && reviewLine(t.importance, t[form.importance] || text(form.importance))}{currentReminder !== 'none' && reviewLine(t.reminder, reminderOptions.find(item => item.value === currentReminder)?.label)}{form.eventType !== 'activity' && reviewLine(extra.type, extra[form.eventType])}{form.status !== 'confirmed' && reviewLine(extra.status, extra[form.status])}{(touched.current.has('icon') || copyDraft?.icon) && reviewLine(extra.icon, form.icon)}{form.color !== 'default' && reviewLine(extra.color, extra.colors[options.colorIds.indexOf(form.color)])}{form.attendees?.some(name => name !== 'all') && reviewLine(extra.attendees, form.attendees.map(name => name === 'all' ? t.family : name).join(', '))}{!!Number(form.travelMinutes) && reviewLine(extra.travel, `${form.travelMinutes} ${extra.minutes}`)}{!!Number(form.bufferBeforeMinutes) && reviewLine(extra.before, text(form.bufferBeforeMinutes))}{!!Number(form.bufferAfterMinutes) && reviewLine(extra.after, text(form.bufferAfterMinutes))}</>)}
      </View>}
    </ScrollView>
    <View style={s.footer}><Button secondary disabled={!!busy || saving} onPress={wizard && step > 0 ? () => goStep(step - 1) : onCancel} style={s.cancelButton}>{wizard && step > 0 ? t.back : t.cancel}</Button><Button disabled={locked || typeof onSave !== 'function'} onPress={wizard && step < 3 ? nextStep : save} style={s.saveButton}>{saving || busy ? t.saving : wizard && step < 3 ? t.next : t.save}</Button></View>
  </View>;
}

function DetailRow({ icon: Icon, label, children }) {
  const { colors, s } = useEditorStyles();
  return <View style={s.detailRow}><View style={s.detailIcon}><Icon size={20} color={colors.primary} /></View><View style={s.detailCopy}><Text style={s.detailLabel}>{label}</Text>{typeof children === 'string' ? <Text style={s.detailValue}>{children}</Text> : children}</View></View>;
}

export function ActivityDetails({ event, occurrenceDate, occurrenceStartDate, kids = [], language = 'en', canEdit, busy, onEdit, onDuplicate, onDelete, onDeleteRequest }) {
  const { colors, s } = useEditorStyles();
  const t = COPY[language] || COPY.en;
  const activity = event || {}, editable = !!canEdit && !readOnlyEvent(activity);
  const extra = optionCopy[language] || optionCopy.en;
  const attendeeNames = Array.isArray(activity.attendees) ? activity.attendees.map(text).filter(value => value && value !== 'all') : [];
  const [confirmDelete, setConfirmDelete] = useState(false), [deleting, setDeleting] = useState(false), [failure, setFailure] = useState('');
  const scroll = useRef(null), active = useRef(true), deletingRequest = useRef(false), identity = useRef(activity.id);
  identity.current = activity.id;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => { setConfirmDelete(false); setFailure(''); }, [activity.id]);
  const profiles = calendar.kidsForEvent(activity, kids);
  const family = !activity.child || activity.child === '__family__';
  const childLabel = family ? t.family : profiles.map(kid => text(kid.name)).filter(Boolean).join(' · ') || text(activity.child) || t.family;
  const time = activity.allDay ? t.allDay : calendar.formatTime(activity.start, language)
    ? `${calendar.formatTime(activity.start, language)}${calendar.formatTime(activity.end, language) ? ` – ${calendar.formatTime(activity.end, language)}` : ''}` : t.noTime;
  const chosenDate = occurrenceDate || activity.startDate;
  const occurrences = calendar.occurrencesForDate(activity, chosenDate).filter(item => !occurrenceStartDate || item.startDate === occurrenceStartDate);
  const occurrence = occurrences.length === 1 ? occurrences[0] : null;
  const reminder = text(activity.reminderMinutes);
  const reminderLabel = !reminder ? t.noReminder : Number(reminder) === 0 ? t.atStart
    : language === 'zh' ? `提前 ${reminder} 分钟` : `${reminder} min before`;
  const weekdayNames = language === 'zh' ? ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const repeatInterval = Number(activity.repeatInterval) || 1;
  const repeatUnit = ({ daily: t.dayUnit, weekly: t.weekUnit, monthly: t.monthUnit, yearly: t.yearUnit })[activity.recurrence];
  const recurrenceLabel = repeatInterval > 1 && repeatUnit
    ? `${t.every} ${repeatInterval} ${repeatUnit}` : ['none', 'daily', 'weekly', 'monthly', 'yearly'].includes(activity.recurrence)
      ? t[activity.recurrence] : text(activity.day) ? t.weekly : text(activity.recurrence);
  const repeatDays = Array.isArray(activity.repeatDays) ? [...new Set(activity.repeatDays.map(Number))]
    .filter(day => Number.isInteger(day) && day >= 0 && day < 7).map(day => weekdayNames[day]).join(' · ') : '';

  async function remove() {
    if (deletingRequest.current || busy || !editable || typeof onDelete !== 'function') return;
    deletingRequest.current = true; setDeleting(true); setFailure('');
    const id = activity.id;
    try { const result = await onDelete(activity); if (active.current && identity.current === id && result === false) setFailure(t.deleteFailed); }
    catch { if (active.current && identity.current === id) setFailure(t.deleteFailed); }
    finally { deletingRequest.current = false; if (active.current && identity.current === id) setDeleting(false); }
  }

  return <View style={s.panel}>
    <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={s.detailContent}>
      <View style={s.detailHeading}><Text style={s.eventIcon} accessible={false}>{text(activity.icon) || '📅'}</Text><View style={s.flex}><Text style={s.detailPerson}>{childLabel}</Text><Text accessibilityRole="header" style={s.eventTitle}>{text(activity.title) || t.title}</Text></View></View>
      {activity.status === 'cancelled' && <View style={s.cancelled}><Text style={s.cancelledText}>{t.cancelled}</Text></View>}
      <DetailRow icon={CalendarDays} label={t.when}><Text style={s.detailValue}>{dateText(occurrence?.startDate || chosenDate, language, t.noDate)}</Text>{!!(occurrence?.endDate || (!repeated(activity) && activity.endDate)) && (occurrence?.endDate || activity.endDate) !== (occurrence?.startDate || activity.startDate) && <Text style={s.detailSecondary}>– {dateText(occurrence?.endDate || activity.endDate, language, t.noDate)}</Text>}<Text style={s.detailSecondary}>{time}</Text>{occurrences.length > 1 && <Text style={s.detailSecondary}>{t.overlapping}</Text>}</DetailRow>
      {repeated(activity) && !!activity.startDate && !!chosenDate && chosenDate !== activity.startDate && <Text style={s.seriesDate}>{t.seriesStart}: {dateText(activity.startDate, language, t.noDate)}</Text>}
      <DetailRow icon={Users} label={t.who}>{childLabel}</DetailRow>
      {!!attendeeNames.length && <DetailRow icon={Users} label={extra.attendees}>{attendeeNames.join(', ')}</DetailRow>}
      {activity.status === 'tentative' && <DetailRow icon={Flag} label={extra.status}>{extra.tentative}</DetailRow>}
      {options.types.includes(activity.eventType) && activity.eventType !== 'activity' &&
        <DetailRow icon={CalendarDays} label={extra.type}>{extra[activity.eventType]}</DetailRow>}
      {Number(activity.travelMinutes) > 0 && <DetailRow icon={MapPin} label={extra.travel}>{`${activity.travelMinutes} ${extra.minutes}`}</DetailRow>}
      {Number(activity.bufferBeforeMinutes) > 0 && <DetailRow icon={Clock3} label={extra.before}>{String(activity.bufferBeforeMinutes)}</DetailRow>}
      {Number(activity.bufferAfterMinutes) > 0 && <DetailRow icon={Clock3} label={extra.after}>{String(activity.bufferAfterMinutes)}</DetailRow>}
      {!!text(activity.location) && <DetailRow icon={MapPin} label={t.where}>{text(activity.location)}</DetailRow>}
      <DetailRow icon={UserRound} label={t.adult}>{text(activity.responsible) || t.notAssigned}</DetailRow>
      {!!text(activity.items) && <DetailRow icon={Package} label={t.supplies}>{text(activity.items)}</DetailRow>}
      <DetailRow icon={Flag} label={t.importance}>{['low', 'normal', 'high'].includes(activity.importance) ? t[activity.importance] : text(activity.importance) || t.normal}</DetailRow>
      {repeated(activity) && <DetailRow icon={Repeat2} label={t.repeats}><Text style={s.detailValue}>{recurrenceLabel}</Text>
        {activity.recurrence === 'weekly' && !!repeatDays && <Text style={s.detailSecondary}>{repeatDays}</Text>}
        {!!activity.repeatUntil && <Text style={s.detailSecondary}>{t.through}: {dateText(activity.repeatUntil, language, t.noDate)}</Text>}
      </DetailRow>}
      {Object.prototype.hasOwnProperty.call(activity, 'reminderMinutes') && <DetailRow icon={Bell} label={t.reminder}><Text style={s.detailValue}>{reminderLabel}</Text><Text style={s.detailSecondary}>{t.reminderHint}</Text></DetailRow>}
      {!!text(activity.notes) && <DetailRow icon={NotebookPen} label={t.notes}>{text(activity.notes)}</DetailRow>}
      {readOnlyEvent(activity) && <Text style={s.detailSecondary}>{t.readOnly}</Text>}
      {!!failure && <Text accessibilityRole="alert" style={s.error}>{failure}</Text>}
      {editable && confirmDelete && <View style={s.deleteConfirm} onLayout={() => scroll.current?.scrollToEnd({ animated: true })}>
        <Text style={s.deleteTitle}>{t.deleteTitle}</Text><Text style={s.detailSecondary}>{t.deleteBody}</Text>
        <Button secondary disabled={!!busy || deleting} onPress={() => setConfirmDelete(false)}>{t.keep}</Button>
        <Button danger disabled={!!busy || deleting} onPress={remove}>{deleting || busy ? t.deleting : t.confirmDelete}</Button>
      </View>}
    </ScrollView>
    {editable && <><View style={s.footer}><Button secondary icon={Pencil} disabled={!!busy || deleting || typeof onEdit !== 'function'} onPress={() => onEdit(activity)} style={s.saveButton}>{t.edit}</Button><Button danger icon={Trash2} disabled={!!busy || deleting || typeof onDelete !== 'function'} onPress={() => onDeleteRequest ? onDeleteRequest(activity) : setConfirmDelete(true)} style={s.saveButton}>{t.delete}</Button></View>
      {!!onDuplicate && <Button secondary icon={Copy} disabled={!!busy || deleting} onPress={() => onDuplicate(activity)}>{(optionCopy[language] || optionCopy.en).duplicate}</Button>}
    </>}
  </View>;
}

const createStyles = colors => StyleSheet.create({
  recommendations: { borderWidth: 1, borderColor: colors.line, borderRadius: 15, padding: 14, gap: 8, backgroundColor: colors.surface, marginBottom: 18 },
  recommendationChoices: { gap: 7 }, recommendationChoice: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  recommendationSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft }, recommendationRange: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 21, fontWeight: '600' }, recommendationStatus: { color: colors.primary, fontSize: 13, lineHeight: 20 },
  stepHeader: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 7 },
  stepTrack: { flexDirection: 'row', gap: 5, marginBottom: 5 }, stepSegment: { height: 4, flex: 1, borderRadius: 3, backgroundColor: colors.line },
  stepTitle: { fontSize: 22, lineHeight: 29, fontWeight: '700', color: colors.ink },
  reviewCards: { gap: 12 }, reviewCard: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 12 },
  reviewCardHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }, reviewTitle: { fontSize: 16, fontWeight: '600', color: colors.ink, flexShrink: 1 }, reviewLine: { gap: 4 },
  panel: { flexShrink: 1 }, scroll: { flexShrink: 1 }, flex: { flex: 1, minWidth: 0 }, formContent: { paddingHorizontal: 20, paddingTop: 7, paddingBottom: 22 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' }, choiceGroup: { gap: 9, marginBottom: 19 }, choiceList: { flexDirection: 'row', gap: 8, paddingBottom: 3 },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 7, marginBottom: 16 },
  swatchButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 29, height: 29, borderRadius: 15, borderWidth: 4 },
  choice: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.input, justifyContent: 'center', alignItems: 'center' },
  choiceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, wrappedChoice: { flexGrow: 1, flexBasis: '45%', minWidth: 0, maxWidth: '100%' }, wrappedChoiceText: { flexShrink: 1, textAlign: 'center' },
  choiceSelected: { backgroundColor: colors.primary, borderColor: colors.primary }, choiceText: { color: colors.ink, fontSize: 13, fontWeight: '600' }, choiceSelectedText: { color: colors.onPrimary }, dim: { opacity: 0.5 },
  toggleRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }, toggleLabel: { fontSize: 15, fontWeight: '600', color: colors.ink }, timeRow: { flexDirection: 'row', gap: 12 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: -7, marginBottom: 19 }, weekdays: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 }, weekday: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.input },
  footer: { flexDirection: 'row', gap: 10, padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, flexShrink: 0 }, cancelButton: { flex: 1 }, saveButton: { flex: 2 },
  notice: { flexDirection: 'row', gap: 9, borderRadius: 12, padding: 12, backgroundColor: colors.primarySoft, marginBottom: 16 }, noticeText: { flex: 1, color: colors.primary, fontSize: 13, lineHeight: 20 }, error: { color: colors.error, fontSize: 13, lineHeight: 20 }, errorBox: { padding: 12, backgroundColor: colors.errorSoft, borderRadius: 12, marginBottom: 17 },
  detailContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }, detailHeading: { flexDirection: 'row', gap: 14, alignItems: 'center', padding: 17, borderRadius: 17, backgroundColor: colors.primarySoft, marginBottom: 8 }, eventIcon: { fontSize: 31 }, detailPerson: { fontSize: 13, fontWeight: '600', color: colors.success, marginBottom: 5 }, eventTitle: { fontSize: 23, lineHeight: 30, fontWeight: '700', color: colors.ink },
  detailRow: { flexDirection: 'row', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.line }, detailIcon: { width: 23, paddingTop: 2 }, detailCopy: { flex: 1, gap: 5 }, detailLabel: { color: colors.muted, fontSize: 13 }, detailValue: { color: colors.ink, fontSize: 15, lineHeight: 23 }, detailSecondary: { color: colors.muted, fontSize: 13, lineHeight: 21 }, seriesDate: { color: colors.primary, fontSize: 13, lineHeight: 20, paddingLeft: 35, marginTop: 8 },
  cancelled: { alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.errorSoft, marginTop: 9 }, cancelledText: { color: colors.error, fontSize: 13, fontWeight: '600' },
  deleteConfirm: { padding: 16, gap: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.error, backgroundColor: colors.errorSoft, marginTop: 20 }, deleteTitle: { fontSize: 17, fontWeight: '700', color: colors.error }
});
