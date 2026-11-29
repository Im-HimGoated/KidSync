import React, { useEffect, useMemo, useRef, useState } from 'react';
import FamilyProfiles from '../family/FamilyProfiles';
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Bell, CalendarDays, Check, ChevronRight, Inbox, Link2, MailPlus, MessageCircle, RefreshCw, ShieldCheck, UserRound, UsersRound, X } from 'lucide-react-native';
import sharing from '../../../shared/backend/mobile-sharing';
import coordination from '../../../shared/backend/mobile-coordination';
import calendarTools from '../lib/calendar';
import homeModel from '../home/model';
import familyAsync from '../family/async-flow';
import pickupRequests from '../family/pickup-requests';
import familyRefresh from '../family/foreground-refresh';
import schedules from '../../../shared/backend/schedules';
import { Button, ChoiceRow, Field, IconButton, Sheet, useCalendarUi, SectionLayout, SectionLayoutMenu, CollapsibleSection } from '../calendar/ui';
import { useAppearance, useThemeStyles } from '../ui/AppearanceContext';

export const familyCopy = {
  en: {
    title: 'Family', subtitle: 'People, permissions and pickups in one place.', people: 'People', inbox: 'Inbox', pickups: 'Pickups', summaryPerson: 'person', summaryPeople: 'people', summaryPending: 'pending', summaryHandoffs: 'handoffs', refresh: 'Refresh family access',
    calendar: 'Calendar', owner: 'Owner', you: 'You', members: 'Calendar access', membersBody: 'Invite trusted adults and choose exactly what they can do.',
    invite: 'Invite someone', email: 'Email address', note: 'Optional note', noteHint: 'For example, School pickups and practice updates',
    role: 'Permission', viewer: 'Viewer', commenter: 'Commenter', editor: 'Editor', pending: 'Pending', active: 'Active', declined: 'Declined', banned: 'Blocked',
    viewerHint: 'Can view the calendar', commenterHint: 'Can view and comment', editorHint: 'Can edit when using a supported editor',
    sendInvite: 'Create invitation', inviteCreated: 'Invitation created', inviteHonesty: 'KidsSync adds it to their Inbox. It does not send an email automatically.',
    shareLink: 'Share invitation link', shared: 'Share sheet opened', shareFailed: 'Could not open the share sheet. The invitation is still in their KidsSync Inbox.',
    noMembers: 'No one else has access yet.', memberDetails: 'Access details', saveRole: 'Save permission', remove: 'Remove access', removeConfirm: 'Remove this person from the calendar?', keep: 'Keep access',
    incoming: 'Calendar invitations', incomingBody: 'Accept an invitation before its calendar or pickup requests appear.', noInvites: 'No calendar invitations right now.',
    accept: 'Accept', decline: 'Decline', openShared: 'Open shared calendar', openCalendar: 'View in Calendar', from: 'From', invitationNote: 'Note',
    sharedCalendar: 'Shared calendar', readOnly: 'Viewer access is read-only.', canComment: 'You can view and comment on this calendar.', editorActive: 'Edits require a supported, verified write connection on this device. Without one, this calendar stays read-only.',
    upcoming: 'Upcoming plans', noUpcoming: 'No upcoming plans in this shared calendar.', comments: 'Calendar comments', comment: 'Write a comment', commentHint: 'Keep the whole family updated', sendComment: 'Post comment', noComments: 'No comments yet.', commentsUnavailable: 'Comments could not be loaded. Refresh and try again.',
    handoff: 'Family Handoff Center', handoffBody: 'Ask an accepted calendar member to confirm a pickup.', noPickupEvents: 'No upcoming activities need a handoff.',
    assign: 'Assign pickup', assignTo: 'Responsible adult', request: 'Request confirmation', requestAgain: 'Request again', reassign: 'Request a different adult', awaiting: 'Awaiting confirmation', accepted: 'Accepted', pickupDeclined: 'Declined', cancelled: 'Cancelled', unassigned: 'Not assigned',
    yourRequests: 'Your pickup requests', requestsBody: 'Confirm or decline requests assigned to you.', noRequests: 'No pickup requests need your response.', pickupAccept: 'I can do it', pickupDecline: 'I cannot',
    pickupUnavailable: 'Could not verify pickup assignments for this calendar.', incomingPickupUnavailable: 'Some of your pickup requests could not be checked.', retryPickups: 'Refresh pickups', showOtherPlans: 'Show other plans', hideOtherPlans: 'Hide other plans', pickupPlanUnavailable: 'This plan is no longer available for pickup.',
    requestSent: 'Pickup request sent.', responseAccepted: 'Pickup confirmed.', responseDeclined: 'Pickup declined.',
    loadFailed: 'Family access could not be fully loaded. Check your connection and refresh.', sharedLoadFailed: 'Some shared calendars could not be loaded. Open an invitation to try again.', saveFailed: 'That change was not confirmed. Refresh and try again.',
    familyDetails: 'Family details', familyDetailsBody: 'Manage child profiles and calendar comments.', openComments: 'Open calendar comments', ownerCommentHint: 'Use this thread for updates tied to your family calendar.', manageProfiles: 'Manage family profiles',
    discardProfiles: 'Discard profile changes?', profilesUnsaved: 'Your family profile changes have not been saved.', keepEditing: 'Keep editing', discardChanges: 'Discard changes',
    close: 'Close', saving: 'Saving…', web: 'Open web calendar', family: 'Family', allDay: 'All day', notAvailable: 'Unavailable',
  },
  zh: {
    title: '家庭', subtitle: '统一管理成员、权限与接送。', people: '成员', inbox: '收件箱', pickups: '接送', summaryPerson: '位成员', summaryPeople: '位成员', summaryPending: '项待处理', summaryHandoffs: '项接送', refresh: '刷新家庭权限', calendar: '日历', owner: '所有者', you: '你',
    members: '日历权限', membersBody: '邀请信任的成人，并明确选择他们可以做什么。', invite: '邀请成员', email: '邮箱地址', note: '备注（选填）', noteHint: '例如：负责学校接送和训练更新',
    role: '权限', viewer: '查看者', commenter: '评论者', editor: '编辑者', pending: '待接受', active: '已加入', declined: '已拒绝', banned: '已屏蔽',
    viewerHint: '可以查看日历', commenterHint: '可以查看和评论', editorHint: '可在支持的编辑器中修改', sendInvite: '创建邀请', inviteCreated: '邀请已创建', inviteHonesty: '邀请会显示在对方的 KidsSync 收件箱中，不会自动发送电子邮件。',
    shareLink: '共享邀请链接', shared: '已打开共享菜单', shareFailed: '无法打开共享菜单。邀请仍会显示在对方的 KidsSync 收件箱中。', noMembers: '尚未与其他人共享。', memberDetails: '权限详情', saveRole: '保存权限', remove: '移除权限', removeConfirm: '从日历中移除此成员？', keep: '保留权限',
    incoming: '日历邀请', incomingBody: '接受邀请后才能查看日历和接送请求。', noInvites: '目前没有日历邀请。', accept: '接受', decline: '拒绝', openShared: '打开共享日历', openCalendar: '在日历中查看', from: '来自', invitationNote: '备注',
    sharedCalendar: '共享日历', readOnly: '查看者权限为只读。', canComment: '你可以查看并评论此日历。', editorActive: '编辑需要此设备具备受支持且已验证的写入连接，否则此日历保持只读。', upcoming: '即将开始', noUpcoming: '此共享日历暂无即将开始的安排。', comments: '日历评论', comment: '写评论', commentHint: '让全家了解最新情况', sendComment: '发布评论', noComments: '暂无评论。', commentsUnavailable: '无法加载评论，请刷新重试。',
    handoff: '家庭交接中心', handoffBody: '请已接受邀请的日历成员确认接送。', noPickupEvents: '近期没有需要交接的活动。',
    assign: '安排接送', assignTo: '负责人', request: '请求确认', requestAgain: '重新发送请求', reassign: '请求其他成人接送', awaiting: '等待确认', accepted: '已接受', pickupDeclined: '已拒绝', cancelled: '已取消', unassigned: '未安排',
    yourRequests: '你的接送请求', requestsBody: '确认或拒绝分配给你的接送请求。', noRequests: '目前没有需要回复的接送请求。', pickupAccept: '我可以', pickupDecline: '我无法接送',
    pickupUnavailable: '无法核实此日历的接送安排。', incomingPickupUnavailable: '部分接送请求无法查看。', retryPickups: '刷新接送安排', showOtherPlans: '显示其他安排', hideOtherPlans: '隐藏其他安排', pickupPlanUnavailable: '无法再为此日程安排接送。',
    requestSent: '已发送接送请求。', responseAccepted: '已确认接送。', responseDeclined: '已拒绝接送。',
    loadFailed: '无法完整加载家庭权限，请检查网络后刷新。', sharedLoadFailed: '部分共享日历无法加载。请打开邀请重试。', saveFailed: '服务器未确认此更改，请刷新重试。',
    familyDetails: '家庭资料', familyDetailsBody: '管理孩子资料及日历评论。', openComments: '打开日历评论', ownerCommentHint: '使用此讨论串记录与家庭日历相关的更新。', manageProfiles: '管理家庭资料',
    discardProfiles: '放弃资料更改？', profilesUnsaved: '你的家庭资料更改尚未保存。', keepEditing: '继续编辑', discardChanges: '放弃更改',
    close: '关闭', saving: '保存中…', web: '打开网页日历', family: '全家', allDay: '全天', notAvailable: '不可用',
  },
};

const roleOptions = (t) => [
  { value: 'viewer', label: t.viewer }, { value: 'commenter', label: t.commenter }, { value: 'editor', label: t.editor },
];
const statusLabel = (status, t) => ({ pending: t.pending, active: t.active, declined: t.declined, banned: t.banned,
  accepted: t.accepted, cancelled: t.cancelled }[status] || t.notAvailable);
const safeArray = value => Array.isArray(value) ? value : [];
const sameEmail = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const dateLabel = (value, language) => {
  const date = calendarTools.parseDateKey(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : value;
};
const timeLabel = (event, language, t) => event.allDay ? t.allDay : calendarTools.formatTime(event.start, language) || t.allDay;
const pickupStatusLabel = (status, t) => status === 'pending' ? t.awaiting : status === 'declined' ? t.pickupDeclined : statusLabel(status, t);
const pickupKey = (eventId, date) => JSON.stringify([String(eventId), date]);

function pickupPlans(events, kids, pickups, now) {
  const lookup = new Map(pickups.filter(pickup => pickup.status !== 'cancelled')
    .map(pickup => [pickupKey(pickup.event_id, pickup.occurrence_date), pickup]));
  const relevant = homeModel.upcomingOccurrences(events, now, 14)
    .filter(item => item.event.id != null && item.event.status !== 'cancelled' && !item.event.isBuiltInHoliday
      && homeModel.eventIsStillRelevant(item, now));
  return relevant.map(occurrence => {
    const pickup = lookup.get(pickupKey(occurrence.event.id, occurrence.dateKey));
    return { occurrence, pickup, needsAttention: !!pickup || homeModel.needsHandoff(occurrence.event, kids) };
  });
}

function Badge({ children, tone = 'neutral' }) {
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  return <View style={[s.badge, tone === 'good' && s.badgeGood, tone === 'warn' && s.badgeWarn]}><Text style={[s.badgeText, tone === 'good' && s.badgeGoodText, tone === 'warn' && s.badgeWarnText]}>{children}</Text></View>;
}

function SectionHeading({ icon: Icon, title, body, action, actionLabel, actionDisabled }) {
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  return <View style={s.sectionHeading}><View style={s.sectionIcon}><Icon size={19} color={colors.primary} /></View><View style={s.flex}><Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>{!!body && <Text style={s.body}>{body}</Text>}</View>{!!action && <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} accessibilityState={{ disabled: actionDisabled }} disabled={actionDisabled} onPress={action} style={({ pressed }) => [s.sectionAction, (pressed || actionDisabled) && s.pressed]}><MailPlus size={17} color={colors.primary} /><Text style={s.sectionActionText}>{actionLabel}</Text></Pressable>}</View>;
}

function EmptyState({ icon: Icon, title, body }) {
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  return <View style={s.emptyState}><View style={s.emptyIcon}><Icon size={20} color={colors.primary} /></View><View style={s.flex}><Text style={s.emptyTitle}>{title}</Text>{!!body && <Text style={s.body}>{body}</Text>}</View></View>;
}

function EventLine({ event, occurrenceDate, language, t, trailing, onPress }) {
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  const content = <><View style={s.eventIcon}><Text style={s.eventEmoji}>{event.icon || '📅'}</Text></View><View style={s.flex}><Text numberOfLines={1} style={s.rowTitle}>{event.title || t.calendar}</Text><Text numberOfLines={1} style={s.body}>{dateLabel(occurrenceDate, language)} · {timeLabel(event, language, t)}</Text></View>{trailing}{onPress && <ChevronRight size={18} color={colors.muted} />}</>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.eventLine, pressed && s.pressed]}>{content}</Pressable> : <View style={s.eventLine}>{content}</View>;
}

export default function FamilyScreen({ language = 'en', client, user, calendars = [], calendar, onSelectCalendar,
  onOpenWebsite, onOpenSharedCalendar, onOpenOwnerComments, onPendingCount, onOwnerPickups, onSaveProfiles, tabRequest }) {
  const t = familyCopy[String(language).startsWith('zh') ? 'zh' : 'en'];
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  const { u } = useCalendarUi();
  const [tab, setTab] = useState('people'), [members, setMembers] = useState([]), [invitations, setInvitations] = useState([]);
  const [ownerPickupState, setOwnerPickupState] = useState(null), [sharedContexts, setSharedContexts] = useState([]);
  const [loading, setLoading] = useState(true), [refreshing, setRefreshing] = useState(false), [busy, setBusy] = useState('');
  const [error, setError] = useState(''), [incomingPickupError, setIncomingPickupError] = useState(false), [notice, setNotice] = useState('');
  const [showOtherPlans, setShowOtherPlans] = useState(false);
  const [sheet, setSheet] = useState(null), [sheetError, setSheetError] = useState(''), [removeConfirm, setRemoveConfirm] = useState(false);
  const [profilesDirty, setProfilesDirty] = useState(false), [discardProfiles, setDiscardProfiles] = useState(false);
  const [invite, setInvite] = useState({ email: '', role: 'viewer', note: '' }), [createdInvite, setCreatedInvite] = useState(null);
  const [memberRole, setMemberRole] = useState('viewer'), [assignee, setAssignee] = useState('');
  const [comments, setComments] = useState([]), [comment, setComment] = useState(''), [commentsError, setCommentsError] = useState(false), [commentsLoading, setCommentsLoading] = useState(false);
  const request = useRef(0), mutation = useRef(false), mounted = useRef(true), handledTabRequest = useRef(0), accountScope = useRef('');
  const calendarScope = useRef('');
  const commentRequests = useRef(familyAsync.createLatestRequestGuard());
  const openingShared = useRef(false);
  const incomingCurrent = useRef(null), quietRefresh = useRef(null), quietRefreshAllowed = useRef(false), profileSheet = useRef(null);
  profileSheet.current = sheet;
  const account = { id: user?.id || '', email: user?.email || '' };
  accountScope.current = `${account.id}:${account.email}`;
  const ownerScope = JSON.stringify([account.id, account.email, calendar?.id]);
  calendarScope.current = ownerScope;
  const [clockMinute, setClockMinute] = useState(() => Math.floor(Date.now() / 60000));
  const now = useMemo(() => new Date(clockMinute * 60000), [clockMinute]);
  const today = calendarTools.dateKey(now), rangeEnd = calendarTools.dateKey(calendarTools.addDays(now, 30));
  const ownerCalendar = calendar ? { ...calendar, ownerId: user?.id } : null;
  const ownerEvents = safeArray(calendar?.data?.activities);
  const ownerPickupCurrent = ownerPickupState?.scope === ownerScope;
  const ownerPickupUnavailable = ownerPickupCurrent && ownerPickupState.status === 'error';
  const ownerPickupReady = ownerPickupCurrent && ownerPickupState.status === 'ready';
  const ownerPickups = ownerPickupCurrent ? ownerPickupState.rows : [];
  const upcoming = useMemo(() => pickupPlans(ownerEvents, safeArray(calendar?.data?.kids), ownerPickups, now),
    [calendar?.data, ownerPickupCurrent ? ownerPickupState.rows : null, now]);
  const pickupMembers = useMemo(() => [{ email: account.email, label: `${account.email} · ${t.you}` }, ...members
    .filter(member => member.status === 'active').map(member => ({ email: member.member_email, label: member.member_email }))]
    .filter((item, index, all) => item.email && all.findIndex(other => sameEmail(other.email, item.email)) === index), [members, account.email, t.you]);
  const activePickupPlan = sheet?.type === 'pickup' && sheet.ownerScope === ownerScope
    ? upcoming.find(item => item.occurrence.key === sheet.occurrence.key) : null;
  const activePickup = activePickupPlan?.pickup;
  const alreadyRequested = activePickup && ['pending', 'accepted'].includes(activePickup.status) && sameEmail(activePickup.assignee_email, assignee);
  const canAssignPickup = !!activePickupPlan && ownerPickupReady && !busy && !refreshing
    && !alreadyRequested && pickupMembers.some(item => sameEmail(item.email, assignee));

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; }; }, []);
  useEffect(() => {
    let timer;
    function update() {
      const time = Date.now();
      setClockMinute(Math.floor(time / 60000));
      timer = setTimeout(update, 60000 - (time % 60000));
    }
    function setAppState(state) {
      clearTimeout(timer);
      if (state === 'active') update();
    }
    setAppState(AppState.currentState || 'active');
    const listener = AppState.addEventListener('change', setAppState);
    return () => { clearTimeout(timer); listener.remove(); };
  }, []);

  useEffect(() => {
    if (!tabRequest || tabRequest.id <= handledTabRequest.current) return;
    // Preserve any unsaved sheet or in-flight server action. The same request
    // is reconsidered when the sheet closes and busy returns to idle.
    if (sheet || busy) return;
    handledTabRequest.current = tabRequest.id;
    setTab(tabRequest.tab);
  }, [tabRequest, sheet, busy]);

  useEffect(() => {
    commentRequests.current.invalidate();
    setCommentsLoading(false);
    setShowOtherPlans(false);
  }, [account.id, account.email, calendar?.id]);

  async function loadSharedContext(invitation) {
    const sharedCalendar = await sharing.readMemberCalendar(client, account, invitation.id);
    let pickups = [], pickupUnavailable = false;
    try { pickups = await coordination.listCalendarPickups(client, account, sharedCalendar, { startDate: today, endDate: rangeEnd }); }
    catch { pickupUnavailable = true; }
    return { invitation, role: sharedCalendar.role, calendar: sharedCalendar, pickups, pickupUnavailable };
  }

  async function load({ pull = false, quiet = false } = {}) {
    if (!mounted.current || calendarScope.current !== ownerScope) return;
    const ticket = ++request.current;
    if (pull) setRefreshing(true); else if (!quiet) setLoading(true);
    if (!quiet) setError('');
    const memberRequest = ownerCalendar ? sharing.listCalendarMembers(client, account, ownerCalendar.id) : Promise.resolve([]);
    const ownerPickupRequest = ownerCalendar ? coordination.listCalendarPickups(client, account, ownerCalendar, { startDate: today, endDate: rangeEnd }) : Promise.resolve([]);
    const [memberResult, invitationResult, pickupResult] = await Promise.allSettled([
      memberRequest, sharing.listCalendarInvitations(client, account), ownerPickupRequest,
    ]);
    if (!mounted.current || ticket !== request.current || calendarScope.current !== ownerScope) return;
    const nextMembers = memberResult.status === 'fulfilled' ? memberResult.value : [];
    const nextInvitations = invitationResult.status === 'fulfilled' ? invitationResult.value : [];
    const nextOwnerPickups = pickupResult.status === 'fulfilled' ? pickupResult.value : [];
    setMembers(nextMembers); setInvitations(nextInvitations);
    setOwnerPickupState({ scope: ownerScope, rows: nextOwnerPickups, status: pickupResult.status === 'fulfilled' ? 'ready' : 'error' });
    if (ownerCalendar) {
      onOwnerPickups?.({ ownerId: account.id, calendarId: ownerCalendar.id, rows: pickupResult.status === 'fulfilled' ? nextOwnerPickups : undefined });
    }
    if (memberResult.status === 'rejected' || invitationResult.status === 'rejected') setError(t.loadFailed);
    const active = nextInvitations.filter(item => item.status === 'active');
    const contextResults = await Promise.allSettled(active.map(loadSharedContext));
    if (!mounted.current || ticket !== request.current || calendarScope.current !== ownerScope) return;
    const contexts = contextResults.filter(item => item.status === 'fulfilled').map(item => item.value);
    setSharedContexts(contexts);
    setIncomingPickupError(invitationResult.status === 'rejected' || pickupResult.status === 'rejected'
      || contextResults.some(item => item.status === 'rejected') || contexts.some(context => context.pickupUnavailable));
    if (contextResults.some(item => item.status === 'rejected')) setError(t.sharedLoadFailed);
    if (memberResult.status === 'fulfilled' && invitationResult.status === 'fulfilled'
      && contextResults.every(item => item.status === 'fulfilled')) setError('');
    setLoading(false); setRefreshing(false);
  }

  quietRefresh.current = () => load({ quiet: true });
  quietRefreshAllowed.current = !!account.id && !!account.email && !loading && !refreshing && !busy && !sheet;
  useEffect(() => familyRefresh.startForegroundRefresh({
    refresh: () => quietRefresh.current?.(),
    canRefresh: () => mounted.current && quietRefreshAllowed.current && !mutation.current
      && (AppState.currentState || 'active') === 'active',
  }), [ownerScope, today]);

  useEffect(() => {
    if (!account.id || !account.email) return;
    void load();
    const listener = AppState.addEventListener('change', next => {
      if (next === 'active') void load({ pull: true });
    });
    return () => listener.remove();
  }, [ownerScope, today]);

  async function run(key, work, success) {
    if (busy || mutation.current) return;
    mutation.current = true;
    const sheetAtStart = sheet;
    setBusy(key); setSheetError(''); setError(''); setNotice('');
    try { const result = await work(); if (!mounted.current) return; await success?.(result); return result; }
    catch (failure) {
      if (mounted.current) {
        const message = failure?.code === 'PICKUP_UNAVAILABLE' ? t.pickupPlanUnavailable : t.saveFailed;
        if (sheetAtStart) setSheetError(message);
        else setError(message);
      }
      return null;
    }
    finally { mutation.current = false; if (mounted.current) setBusy(''); }
  }

  async function createInvitation() {
    await run('invite', () => sharing.inviteCalendarMember(client, account, ownerCalendar, invite), async saved => {
      setCreatedInvite(saved); setNotice(t.inviteCreated); await load();
    });
  }

  async function shareInvitation() {
    if (!createdInvite) return;
    try {
      const url = sharing.buildInvitationUrl('https://kid-sync-delta.vercel.app/', createdInvite);
      await Share.share({ title: `${createdInvite.calendar_name} · KidsSync`, message: `${createdInvite.calendar_name} · KidsSync\n${url}`, url });
      setNotice(t.shared);
    } catch { setNotice(t.shareFailed); }
  }

  async function respondInvitation(invitation, status) {
    await run(`invite-${invitation.id}`, () => sharing.respondCalendarInvitation(client, account, invitation.id, status), async () => { dismissSheet(); await load(); });
  }

  async function saveMember() {
    await run(`member-${sheet.member.id}`, () => sharing.changeCalendarMemberRole(client, account, ownerCalendar.id, sheet.member.id, memberRole), async () => { dismissSheet(); await load(); });
  }

  async function removeMember() {
    await run(`member-${sheet.member.id}`, () => sharing.revokeCalendarMember(client, account, ownerCalendar.id, sheet.member.id), async () => { dismissSheet(); await load(); });
  }

  async function assignPickup() {
    if (!canAssignPickup || calendarScope.current !== ownerScope) return;
    const { occurrence } = activePickupPlan;
    await run(`pickup-${occurrence.key}`, () => coordination.assignCalendarPickup(client, account, ownerCalendar, {
      eventId: String(occurrence.event.id), date: occurrence.dateKey, email: assignee,
    }), async () => { dismissSheet(); setNotice(t.requestSent); await load({ pull: true }); });
  }

  async function answerPickup(pickup, status) {
    const actorScope = `${account.id}:${account.email}`, scope = ownerScope;
    const current = incomingCurrent.current;
    if (!mounted.current || current?.actorScope !== actorScope || calendarScope.current !== scope) return;
    const pending = current.requests.find(item => item.pickup.id === pickup?.id
      && item.pickup.owner_id === pickup.owner_id && item.pickup.calendar_id === pickup.calendar_id);
    if (!pending?.event || pending.pickup.updated_at !== pickup.updated_at) {
      if (sheet) setSheetError(t.pickupPlanUnavailable); else setError(t.pickupPlanUnavailable);
      return;
    }
    await run(`pickup-${pickup.id}`, () => pickupRequests.respondToCurrentPickup({
      pickup: pending.pickup, status,
      isCurrent: () => mounted.current && accountScope.current === actorScope && calendarScope.current === scope,
      readCalendar: async () => {
        if (pickup.owner_id === account.id) {
          const row = await schedules.readSchedule(client, account.id);
          const target = schedules.calendarEntries(row?.schedule).find(item => item.id === pickup.calendar_id);
          return target ? { ...target, ownerId: account.id } : null;
        }
        const context = sharedContexts.find(item => item.calendar.id === pickup.calendar_id
          && item.calendar.ownerId === pickup.owner_id);
        return context ? sharing.readMemberCalendar(client, account, context.invitation.id) : null;
      },
      respond: (request, response) => coordination.respondCalendarPickup(client, account, request, response),
    }), async () => {
      dismissSheet();
      setNotice(status === 'accepted' ? t.responseAccepted : t.responseDeclined);
      await load({ pull: true });
    });
  }

  function commentScope(context) {
    const ownerId = context.calendar?.ownerId || context.calendar?.owner_id || account.id;
    return `${accountScope.current}:${ownerId}:${context.calendar?.id || ''}`;
  }

  function presentSheet(next) {
    commentRequests.current.invalidate();
    setCommentsLoading(false);
    setProfilesDirty(false); setDiscardProfiles(false);
    setSheet(next);
  }

  function dismissSheet() {
    commentRequests.current.invalidate();
    setCommentsLoading(false);
    setProfilesDirty(false); setDiscardProfiles(false);
    setSheet(null); setSheetError(''); setRemoveConfirm(false);
  }

  function requestDismissSheet() {
    if (busy || mutation.current) return;
    if (sheet?.type === 'profiles' && profilesDirty) setDiscardProfiles(true);
    else dismissSheet();
  }

  async function presentCommentsSheet(type, context) {
    presentSheet({ type, context });
    const actorScope = accountScope.current, scope = commentScope(context), token = commentRequests.current.begin(scope);
    setComments([]); setComment(''); setCommentsError(false); setSheetError(''); setCommentsLoading(true);
    try {
      const loadedComments = await sharing.listCalendarComments(client, account, context.calendar);
      if (mounted.current && accountScope.current === actorScope && commentRequests.current.isCurrent(token, scope)) setComments(loadedComments);
    } catch {
      if (mounted.current && accountScope.current === actorScope && commentRequests.current.isCurrent(token, scope)) setCommentsError(true);
    } finally {
      if (mounted.current && commentRequests.current.isCurrent(token, scope)) setCommentsLoading(false);
    }
  }

  async function openShared(invitation) {
    if (busy || openingShared.current || invitation?.status !== 'active') return;
    const actorScope = `${account.id}:${account.email}`;
    if (onOpenSharedCalendar) {
      // Begin the parent navigation immediately. Its request guard must cover
      // every network wait so Home/tab navigation can cancel a delayed open.
      openingShared.current = true; setBusy(`shared-${invitation.id}`); setError(''); setNotice('');
      try { await onOpenSharedCalendar(familyAsync.sharedCalendarTarget(invitation)); }
      catch { if (mounted.current && accountScope.current === actorScope) setError(t.sharedLoadFailed); }
      finally { openingShared.current = false; if (mounted.current && accountScope.current === actorScope) setBusy(''); }
      return;
    }
    setBusy(`shared-${invitation.id}`); setError(''); setNotice('');
    const existingContext = sharedContexts.find(item => item.invitation.id === invitation.id);
    const result = await familyAsync.openSharedContext({
      existingContext,
      loadContext: () => loadSharedContext(invitation),
      isCurrent: () => mounted.current && accountScope.current === actorScope,
      onOpened: context => setSharedContexts(items => [...items.filter(item => item.invitation.id !== invitation.id), context]),
      onError: () => setError(t.sharedLoadFailed),
    });
    if (!mounted.current) return;
    if (accountScope.current !== actorScope) { setBusy(''); return; }
    setBusy('');
    if (result.status === 'opened') await presentCommentsSheet('shared', result.context);
  }

  async function openOwnerComments() {
    if (!ownerCalendar) return;
    if (onOpenOwnerComments) { await run('open-owner-comments', () => onOpenOwnerComments(ownerCalendar)); return; }
    const context = {
      role: 'owner', pickups: [],
      calendar: { ...ownerCalendar, ownerEmail: account.email, data: { kids: safeArray(calendar?.data?.kids), activities: ownerEvents } },
    };
    await presentCommentsSheet('comments', context);
  }

  async function saveProfiles(changes) {
    if (typeof onSaveProfiles !== 'function' || !ownerCalendar || busy || mutation.current) return false;
    const sheetAtStart = sheet, scope = sheetAtStart?.ownerScope;
    const current = () => mounted.current && profileSheet.current === sheetAtStart
      && calendarScope.current === scope && sheetAtStart?.calendarId === ownerCalendar.id;
    const stale = () => { const error = new Error('Reopen profiles for the selected calendar.'); error.code = 'STALE_SCOPE'; return error; };
    if (sheetAtStart?.type !== 'profiles' || scope !== ownerScope || !current()) throw stale();
    mutation.current = true;
    setBusy('profiles');
    try {
      await onSaveProfiles(sheetAtStart.calendarId, changes);
      if (!current()) throw stale();
      setProfilesDirty(false); setDiscardProfiles(false); setSheet(null);
    } finally { mutation.current = false; if (mounted.current) setBusy(''); }
  }

  function beginInvite() {
    setInvite({ email: '', role: 'viewer', note: '' });
    setCreatedInvite(null); setSheetError(''); setNotice('');
    presentSheet({ type: 'invite' });
  }

  async function postComment() {
    const context = sheet?.context;
    if (!context) return;
    const contextId = context.invitation?.id || `owner-${context.calendar.id}`;
    await run(`comment-${contextId}`, () => sharing.addCalendarComment(client, account, context.calendar, { body: comment }), saved => {
      setComments(items => [...items, saved]); setComment('');
    });
  }

  async function openSharedInCalendar(context) {
    if (!onOpenSharedCalendar || !context) return;
    const opened = await run(`shared-${context.invitation.id}`, () => onOpenSharedCalendar(context));
    if (opened) dismissSheet();
  }

  const incomingPickups = [...ownerPickups.map(pickup => ({ pickup, calendar: ownerCalendar, events: ownerEvents })),
    ...sharedContexts.flatMap(context => context.pickups.map(pickup => ({ pickup, calendar: context.calendar, events: context.calendar.data.activities })))]
    .filter(item => item.pickup.status === 'pending' && sameEmail(item.pickup.assignee_email, account.email))
    .map(item => ({ ...item, event: pickupRequests.resolvePickupEvent(item.events, item.pickup) }));
  incomingCurrent.current = { actorScope: `${account.id}:${account.email}`, requests: incomingPickups };
  const inboxPending = invitations.filter(item => item.status === 'pending').length + incomingPickups.filter(item => item.event).length;
  useEffect(() => { onPendingCount?.(inboxPending); }, [inboxPending, onPendingCount]);
  const peopleCount = members.filter(item => item.status === 'active').length + 1;
  const handoffCount = upcoming.filter(item => item.needsAttention).length;
  const visiblePickupPlans = showOtherPlans ? upcoming : upcoming.filter(item => item.needsAttention);

  return <SectionLayout language={language} showControls={false} revealKey={JSON.stringify([tabRequest?.id, tab, ownerScope])}><View style={s.page}>
    <View style={s.header}><View style={s.flex}><Text accessibilityRole="header" style={s.title}>{t.title}</Text><Text style={s.body}>{t.subtitle}</Text></View><View style={u.row}><SectionLayoutMenu disabled={!!busy} /><IconButton icon={RefreshCw} label={t.refresh} onPress={() => load({ pull: true })} disabled={refreshing || !!busy} /></View></View>
    {calendars.length > 1 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.calendars}>{calendars.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected: item.id === calendar?.id }} onPress={() => onSelectCalendar?.(item.id)} style={[s.calendarChip, item.id === calendar?.id && s.calendarSelected]}><Text numberOfLines={1} style={[s.calendarText, item.id === calendar?.id && s.calendarTextSelected]}>{item.name}</Text></Pressable>)}</ScrollView>}
    {!loading && <Text style={s.overview}>{peopleCount} {peopleCount === 1 ? t.summaryPerson : t.summaryPeople}
      {!incomingPickupError && ` · ${inboxPending} ${t.summaryPending}`}{ownerPickupReady && ` · ${handoffCount} ${t.summaryHandoffs}`}</Text>}
    <View accessibilityRole="tablist" style={s.tabs}>{[
      ['people', t.people, UsersRound, 0], ['inbox', t.inbox, Inbox, inboxPending], ['pickups', t.pickups, Bell, 0],
    ].map(([value, label, Icon, count]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[s.tab, tab === value && s.tabSelected]}><View><Icon size={17} color={tab === value ? colors.onPrimary : colors.muted} />{!!count && <View style={[s.tabBadge, tab === value && s.tabBadgeSelected]}><Text style={[s.tabBadgeText, tab === value && s.tabBadgeTextSelected]}>{count > 9 ? '9+' : count}</Text></View>}</View><Text style={[s.tabText, tab === value && s.tabTextSelected]}>{label}</Text></Pressable>)}</View>
    <ScrollView style={s.scroll} contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load({ pull: true })} tintColor={colors.primary} />}>
      {!!error && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
      {!!notice && <Text accessibilityRole="status" style={s.notice}>{notice}</Text>}
      {loading ? <ActivityIndicator color={colors.primary} style={s.loader} /> : tab === 'people' ? <>
        <CollapsibleSection id="members" title={t.members}>
        {ownerCalendar && <Button secondary icon={MailPlus} onPress={beginInvite} disabled={!!busy}>{t.invite}</Button>}
        <View style={s.personRow}><View style={s.avatar}><UserRound size={19} color={colors.primary} /></View><View style={s.flex}><Text style={s.rowTitle}>{account.email}</Text><Text style={s.body}>{t.you}</Text></View><Badge tone="good">{t.owner}</Badge></View>
        {members.length ? members.map(member => <Pressable key={member.id} accessibilityRole="button" onPress={() => { setMemberRole(member.role); setRemoveConfirm(false); setSheetError(''); presentSheet({ type: 'member', member }); }} style={({ pressed }) => [s.personRow, pressed && s.pressed]}><View style={s.avatar}><UserRound size={19} color={colors.primary} /></View><View style={s.flex}><Text numberOfLines={1} style={s.rowTitle}>{member.member_email}</Text><Text style={s.body}>{statusLabel(member.status, t)}</Text></View><Badge tone={member.status === 'active' ? 'good' : 'warn'}>{t[member.role] || member.role}</Badge><ChevronRight size={18} color={colors.muted} /></Pressable>) : <EmptyState icon={UsersRound} title={t.noMembers} />}
        </CollapsibleSection>
        <CollapsibleSection id="profiles" title={t.familyDetails}>
        <Button secondary icon={MessageCircle} onPress={openOwnerComments} disabled={!ownerCalendar}>{t.openComments}</Button>
        {!!onSaveProfiles && <Button secondary icon={UsersRound} disabled={!ownerCalendar || !!busy}
          onPress={() => presentSheet({ type: 'profiles', original: safeArray(calendar?.data?.kids), ownerScope, calendarId: ownerCalendar.id })}>{t.manageProfiles}</Button>}
        </CollapsibleSection>
      </> : tab === 'inbox' ? <>
        {incomingPickupError && <><Text accessibilityRole="alert" style={u.error}>{t.incomingPickupUnavailable}</Text><Button secondary onPress={() => load({ pull: true })} disabled={refreshing || !!busy}>{t.retryPickups}</Button></>}
        <CollapsibleSection id="requests" title={t.yourRequests}>

        {incomingPickups.length ? incomingPickups.map(({ pickup, calendar: pickupCalendar, event }) => {
          return <View key={pickup.id} style={s.request}><Text style={s.rowTitle}>{event?.title || pickupCalendar?.name || t.pickups}</Text><Text style={s.body}>{dateLabel(pickup.occurrence_date, language)} · {pickupCalendar?.name}</Text>{event ? <View style={s.actions}><Button secondary disabled={!!busy} onPress={() => answerPickup(pickup, 'declined')}>{t.pickupDecline}</Button><Button disabled={!!busy} onPress={() => answerPickup(pickup, 'accepted')}>{t.pickupAccept}</Button></View> : <Text style={u.error}>{t.pickupPlanUnavailable}</Text>}</View>;
        }) : !incomingPickupError && <EmptyState icon={Bell} title={t.noRequests} />}
        </CollapsibleSection>
        <CollapsibleSection id="invites" title={t.incoming}>
        {invitations.length ? invitations.map(invitation => <View key={invitation.id} style={s.invitation}><View style={s.rowTop}><View style={s.flex}><Text style={s.rowTitle}>{invitation.calendar_name}</Text><Text style={s.body}>{t.from}: {invitation.owner_email}</Text></View><Badge tone={invitation.status === 'active' ? 'good' : 'warn'}>{t[invitation.role] || invitation.role}</Badge></View>{!!invitation.invitation_note && <Text style={s.note}>{t.invitationNote}: {invitation.invitation_note}</Text>}{invitation.status === 'pending' ? <View style={s.actions}><Button secondary disabled={!!busy} onPress={() => respondInvitation(invitation, 'declined')}>{t.decline}</Button><Button disabled={!!busy} onPress={() => respondInvitation(invitation, 'active')}>{t.accept}</Button></View> : <Button secondary icon={CalendarDays} onPress={() => openShared(invitation)}>{t.openShared}</Button>}</View>) : <EmptyState icon={Inbox} title={t.noInvites} />}
        </CollapsibleSection>
      </> : <>
        {ownerPickupUnavailable && <><Text accessibilityRole="alert" style={u.error}>{t.pickupUnavailable}</Text><Button secondary onPress={() => load({ pull: true })} disabled={refreshing || !!busy}>{t.retryPickups}</Button></>}
        <CollapsibleSection id="handoffs" title={t.handoff}>

        {ownerPickupReady && <>
          {visiblePickupPlans.length ? visiblePickupPlans.map(({ occurrence, pickup }) => {
            const mine = pickup && sameEmail(pickup.assignee_email, account.email);
            const trailing = pickup ? <Badge tone={pickup.status === 'accepted' ? 'good' : 'warn'}>{pickupStatusLabel(pickup.status, t)}</Badge> : <Badge>{t.unassigned}</Badge>;
            return <View key={occurrence.key}><EventLine event={occurrence.event} occurrenceDate={occurrence.dateKey} language={language} t={t} trailing={trailing} onPress={() => {
              if (busy || refreshing) return;
              setAssignee(pickup?.assignee_email || pickupMembers[0]?.email || ''); setSheetError('');
              presentSheet({ type: 'pickup', occurrence, ownerScope });
            }} />{mine && pickup.status === 'pending' && <View style={s.inlineActions}><Pressable accessibilityRole="button" disabled={!!busy} onPress={() => answerPickup(pickup, 'declined')} style={s.textButton}><Text style={s.textButtonLabel}>{t.pickupDecline}</Text></Pressable><Pressable accessibilityRole="button" disabled={!!busy} onPress={() => answerPickup(pickup, 'accepted')} style={s.textButton}><Text style={s.textButtonLabel}>{t.pickupAccept}</Text></Pressable></View>}</View>;
          }) : <EmptyState icon={UsersRound} title={t.noPickupEvents} />}
          {upcoming.length > handoffCount && <Button secondary onPress={() => setShowOtherPlans(previous => !previous)}>{showOtherPlans ? t.hideOtherPlans : t.showOtherPlans}</Button>}
        </>}
        </CollapsibleSection>
      </>}
    </ScrollView>

    {!!sheet && <Sheet title={discardProfiles ? t.discardProfiles : sheet.type === 'profiles' ? t.manageProfiles : sheet.type === 'invite' ? t.invite : sheet.type === 'member' ? t.memberDetails : sheet.type === 'pickup' ? t.assign : sheet.type === 'comments' ? t.comments : t.sharedCalendar} closeLabel={t.close} busy={!!busy} onClose={requestDismissSheet}>
      {discardProfiles && <View style={s.sheetContent}><Text style={s.body}>{t.profilesUnsaved}</Text><Button onPress={() => setDiscardProfiles(false)}>{t.keepEditing}</Button><Button danger onPress={dismissSheet}>{t.discardChanges}</Button></View>}
      {sheet.type === 'profiles' && <View style={{ flexShrink: 1, display: discardProfiles ? 'none' : 'flex' }} accessibilityElementsHidden={discardProfiles} importantForAccessibility={discardProfiles ? 'no-hide-descendants' : 'auto'}><FamilyProfiles original={sheet.original} language={language} busy={!!busy} onSave={saveProfiles} onDirtyChange={setProfilesDirty} /></View>}
      {sheet.type === 'invite' && <ScrollView contentContainerStyle={s.sheetContent} keyboardShouldPersistTaps="handled">
        <Field label={t.email} value={invite.email} onChangeText={value => setInvite(values => ({ ...values, email: value }))} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" maxLength={254} editable={!busy && !createdInvite} />
        <Text style={u.label}>{t.role}</Text><ChoiceRow label={t.role} value={invite.role} disabled={!!busy || !!createdInvite} onChange={value => setInvite(values => ({ ...values, role: value }))} options={roleOptions(t)} />
        <Text style={s.roleHint}>{invite.role === 'viewer' ? t.viewerHint : invite.role === 'commenter' ? t.commenterHint : t.editorHint}</Text>
        <Field label={t.note} value={invite.note} onChangeText={value => setInvite(values => ({ ...values, note: value }))} placeholder={t.noteHint} multiline maxLength={500} editable={!busy && !createdInvite} />
        <Text style={s.honesty}>{t.inviteHonesty}</Text>{!!sheetError && <Text accessibilityRole="alert" style={u.error}>{sheetError}</Text>}
        {!createdInvite ? <Button icon={MailPlus} disabled={!!busy || !invite.email.trim()} onPress={createInvitation}>{busy ? t.saving : t.sendInvite}</Button> : <><View style={s.success}><Check size={20} color={colors.success} /><Text style={s.successText}>{t.inviteCreated}</Text></View><Button icon={Link2} onPress={shareInvitation}>{t.shareLink}</Button></>}
      </ScrollView>}
      {sheet.type === 'member' && <View style={s.sheetContent}><Text style={s.rowTitle}>{sheet.member.member_email}</Text><Text style={u.label}>{t.role}</Text><ChoiceRow label={t.role} value={memberRole} disabled={!!busy} onChange={setMemberRole} options={roleOptions(t)} /><Text style={s.roleHint}>{memberRole === 'viewer' ? t.viewerHint : memberRole === 'commenter' ? t.commenterHint : t.editorHint}</Text>{!!sheetError && <Text accessibilityRole="alert" style={u.error}>{sheetError}</Text>}<Button disabled={!!busy || memberRole === sheet.member.role} onPress={saveMember}>{busy ? t.saving : t.saveRole}</Button>{removeConfirm ? <View style={s.confirm}><Text style={s.rowTitle}>{t.removeConfirm}</Text><View style={s.actions}><Button secondary disabled={!!busy} onPress={() => setRemoveConfirm(false)}>{t.keep}</Button><Button danger disabled={!!busy} onPress={removeMember}>{t.remove}</Button></View></View> : <Button danger secondary icon={X} disabled={!!busy} onPress={() => setRemoveConfirm(true)}>{t.remove}</Button>}</View>}
      {sheet.type === 'pickup' && <ScrollView contentContainerStyle={s.sheetContent}>
        <EventLine event={sheet.occurrence.event} occurrenceDate={sheet.occurrence.dateKey} language={language} t={t} />
        {activePickup && <Text style={s.body}>{pickupStatusLabel(activePickup.status, t)} · {activePickup.assignee_email}</Text>}
        <Text style={u.label}>{t.assignTo}</Text><View style={s.assignees}>{pickupMembers.map(person => <Pressable key={person.email} accessibilityRole="radio" accessibilityState={{ checked: sameEmail(person.email, assignee), disabled: !!busy }} disabled={!!busy} onPress={() => setAssignee(person.email)} style={[s.assignee, sameEmail(person.email, assignee) && s.assigneeSelected]}><View style={s.flex}><Text style={s.rowTitle}>{person.label}</Text></View>{sameEmail(person.email, assignee) && <Check size={19} color={colors.primary} />}</Pressable>)}</View>
        {ownerPickupUnavailable && <Text accessibilityRole="alert" style={u.error}>{t.pickupUnavailable}</Text>}
        {!activePickupPlan && ownerPickupReady && <Text accessibilityRole="alert" style={u.error}>{t.pickupPlanUnavailable}</Text>}
        {!!sheetError && <Text accessibilityRole="alert" style={u.error}>{sheetError}</Text>}
        <Button disabled={!canAssignPickup}
          onPress={assignPickup}>{busy ? t.saving : activePickup?.status === 'declined' ? t.requestAgain : activePickup ? t.reassign : t.request}</Button>
      </ScrollView>}
      {sheet.type === 'shared' && <SharedCalendarContent language={language} t={t} context={sheet.context} comments={comments} commentsLoading={commentsLoading} commentsError={commentsError} comment={comment} setComment={setComment} busy={!!busy} error={sheetError} onPost={postComment} onWebsite={onOpenWebsite} onCalendar={onOpenSharedCalendar ? openSharedInCalendar : null} onPickup={answerPickup} account={account} />}
      {sheet.type === 'comments' && <SharedCalendarContent language={language} t={t} context={sheet.context} comments={comments} commentsLoading={commentsLoading} commentsError={commentsError} comment={comment} setComment={setComment} busy={!!busy} error={sheetError} onPost={postComment} account={account} />}
    </Sheet>}
  </View></SectionLayout>;
}

function SharedCalendarContent({ language, t, context, comments, commentsLoading, commentsError, comment, setComment, busy, error, onPost, onWebsite, onCalendar, onPickup, account }) {
  const { colors } = useAppearance(), s = useThemeStyles(createStyles);
  const { u } = useCalendarUi();
  const today = calendarTools.parseDateKey(calendarTools.dateKey(new Date()));
  const role = context.role || context.invitation?.role || 'viewer';
  const activities = safeArray(context.calendar?.data?.activities);
  const occurrences = homeModel.upcomingOccurrences(activities, today, 30).filter(item => item.event.status !== 'cancelled').slice(0, 20);
  const canComment = ['owner', 'commenter', 'editor'].includes(role);
  const capability = role === 'owner' ? t.ownerCommentHint : role === 'viewer' ? t.readOnly : role === 'commenter' ? t.canComment : t.editorActive;
  const myPickups = safeArray(context.pickups).filter(item => item.status === 'pending' && sameEmail(item.assignee_email, account.email));
  return <ScrollView contentContainerStyle={s.sheetContent} keyboardShouldPersistTaps="handled">
    <View style={s.rowTop}><View style={s.flex}><Text style={s.sharedTitle}>{context.calendar.name}</Text><Text style={s.body}>{role === 'owner' ? account.email : `${t.from}: ${context.calendar.ownerEmail}`}</Text></View><Badge tone="good">{t[role]}</Badge></View>
    <Text style={s.capability}>{capability}</Text>
    {!!onCalendar && <Button icon={CalendarDays} disabled={busy} onPress={() => onCalendar(context)}>{t.openCalendar}</Button>}
    {!!onWebsite && <Button secondary onPress={onWebsite}>{t.web}</Button>}
    {context.pickupUnavailable && <Text accessibilityRole="alert" style={u.error}>{t.incomingPickupUnavailable}</Text>}
    {myPickups.length > 0 && !!onPickup && <><Text style={s.sheetHeading}>{t.yourRequests}</Text>{myPickups.map(pickup => { const event = pickupRequests.resolvePickupEvent(activities, pickup); return <View key={pickup.id} style={s.request}><Text style={s.rowTitle}>{event?.title || t.pickups}</Text><Text style={s.body}>{dateLabel(pickup.occurrence_date, language)}</Text>{event ? <View style={s.actions}><Button secondary disabled={busy} onPress={() => onPickup(pickup, 'declined')}>{t.pickupDecline}</Button><Button disabled={busy} onPress={() => onPickup(pickup, 'accepted')}>{t.pickupAccept}</Button></View> : <Text style={u.error}>{t.pickupPlanUnavailable}</Text>}</View>; })}</>}
    <Text style={s.sheetHeading}>{t.upcoming}</Text>{occurrences.length ? occurrences.map(item => <EventLine key={item.key} event={item.event} occurrenceDate={item.dateKey} language={language} t={t} />) : <Text style={s.empty}>{t.noUpcoming}</Text>}
    <Text style={s.sheetHeading}>{t.comments}</Text>{commentsLoading ? <ActivityIndicator color={colors.primary} style={s.commentLoader} /> : commentsError ? <Text style={u.error}>{t.commentsUnavailable}</Text> : comments.length ? comments.map(item => <View key={item.id} style={s.comment}><Text style={s.rowTitle}>{item.author_email}</Text><Text style={s.commentBody}>{item.body}</Text></View>) : <Text style={s.empty}>{t.noComments}</Text>}
    {canComment && <><Field label={t.comment} value={comment} onChangeText={setComment} placeholder={t.commentHint} multiline maxLength={1000} editable={!busy} />{!!error && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}<Button icon={MessageCircle} disabled={busy || !comment.trim()} onPress={onPost}>{busy ? t.saving : t.sendComment}</Button></>}
  </ScrollView>;
}

function createStyles(colors) { return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page }, flex: { flex: 1, minWidth: 0 }, pressed: { opacity: 0.55 },
  header: { minHeight: 62, paddingHorizontal: 17, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line }, title: { color: colors.ink, fontSize: 22, fontWeight: '700' }, body: { color: colors.muted, fontSize: 12, lineHeight: 18 }, overview: { color: colors.muted, fontSize: 11, lineHeight: 16, fontWeight: '600', paddingHorizontal: 18, paddingTop: 9 },
  calendars: { paddingHorizontal: 16, paddingVertical: 9, gap: 8 }, calendarChip: { minHeight: 40, maxWidth: 180, justifyContent: 'center', paddingHorizontal: 13, borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: colors.surface }, calendarSelected: { borderColor: colors.primary, backgroundColor: colors.primarySoft }, calendarText: { color: colors.ink, fontSize: 13, fontWeight: '600' }, calendarTextSelected: { color: colors.primary },
  tabs: { marginHorizontal: 16, marginVertical: 9, minHeight: 45, flexDirection: 'row', backgroundColor: colors.surfaceRaised, borderRadius: 8, padding: 3, gap: 3 }, tab: { flex: 1, minHeight: 39, borderRadius: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 }, tabSelected: { backgroundColor: colors.primary }, tabText: { color: colors.muted, fontSize: 11, fontWeight: '700' }, tabTextSelected: { color: colors.onPrimary },
  tabBadge: { position: 'absolute', top: -7, right: -9, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.error }, tabBadgeSelected: { backgroundColor: colors.surface }, tabBadgeText: { color: colors.white, fontSize: 9, fontWeight: '700' }, tabBadgeTextSelected: { color: colors.error },
  scroll: { flex: 1 }, content: { padding: 17, paddingBottom: 32, gap: 12 }, loader: { margin: 30 }, notice: { color: colors.success, backgroundColor: colors.successSoft, borderRadius: 8, padding: 11, fontSize: 12, lineHeight: 18 },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 6, marginBottom: 3 }, sectionIcon: { width: 35, height: 35, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '700', lineHeight: 22 }, sectionAction: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, borderRadius: 8, backgroundColor: colors.primarySoft }, sectionActionText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  personRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 11 }, avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }, rowTitle: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '700' }, rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  badge: { minHeight: 24, maxWidth: 100, borderRadius: 8, backgroundColor: colors.surfaceRaised, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }, badgeText: { color: colors.muted, fontSize: 10, fontWeight: '700' }, badgeGood: { backgroundColor: colors.successSoft }, badgeGoodText: { color: colors.success }, badgeWarn: { backgroundColor: colors.warningSoft }, badgeWarnText: { color: colors.warning },
  empty: { color: colors.muted, fontSize: 13, lineHeight: 20, paddingVertical: 16, textAlign: 'center' }, emptyState: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13, borderTopWidth: 1, borderTopColor: colors.line }, emptyIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft }, emptyTitle: { color: colors.ink, fontSize: 13, lineHeight: 19, fontWeight: '700' }, invitation: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 14, gap: 10 }, note: { color: colors.ink, fontSize: 12, lineHeight: 19, backgroundColor: colors.surface, padding: 10, borderRadius: 8 }, actions: { flexDirection: 'row', gap: 8, alignItems: 'center' }, request: { borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: 12, gap: 9, backgroundColor: colors.surface },
  eventLine: { minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 9, borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10 }, eventIcon: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }, eventEmoji: { fontSize: 17 }, inlineActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingBottom: 8 }, textButton: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 10 }, textButtonLabel: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  sheetContent: { paddingHorizontal: 19, paddingTop: 6, paddingBottom: 30, gap: 14 }, roleHint: { color: colors.muted, fontSize: 12, lineHeight: 18 }, honesty: { color: colors.muted, fontSize: 12, lineHeight: 19, borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: 10 }, success: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.successSoft, borderRadius: 8, padding: 11 }, successText: { color: colors.success, fontSize: 13, fontWeight: '700' }, confirm: { gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  assignees: { borderTopWidth: 1, borderTopColor: colors.line }, assignee: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingHorizontal: 8 }, assigneeSelected: { backgroundColor: colors.primarySoft }, sharedTitle: { color: colors.ink, fontSize: 20, lineHeight: 26, fontWeight: '700' }, capability: { color: colors.muted, fontSize: 13, lineHeight: 21, backgroundColor: colors.primarySoft, borderRadius: 8, padding: 11 }, sheetHeading: { color: colors.ink, fontSize: 16, lineHeight: 22, fontWeight: '700', marginTop: 8 }, commentLoader: { minHeight: 48 }, comment: { borderTopWidth: 1, borderTopColor: colors.line, paddingVertical: 10, gap: 3 }, commentBody: { color: colors.muted, fontSize: 13, lineHeight: 20 },
}); }
