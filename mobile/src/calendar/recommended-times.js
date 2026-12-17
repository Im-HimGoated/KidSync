const calendar = require('../lib/calendar');
const scheduler = require('../../../assets/smart-scheduling');

const FAMILY = '__family__';
const legacyFamily = new Set(['Family', 'Everyone', '全家', '所有人']);
function personAliases(kids) {
  const aliases = new Map();
  for (const kid of Array.isArray(kids) ? kids : []) {
    if (!kid || typeof kid.name !== 'string' || !kid.name.trim()) continue;
    aliases.set(kid.name, kid.name);
    if (kid.id != null) aliases.set(String(kid.id), kid.name);
  }
  return aliases;
}
function normalizePeople(event, aliases) {
  const child = event.child ?? event.childId;
  const references = Array.isArray(child) ? child : [child];
  const names = references.filter(value => value != null && value !== '' && value !== FAMILY && !(legacyFamily.has(String(value)) && !aliases.has(String(value)))).map(value => aliases.get(String(value)));
  const attendees = (Array.isArray(event.attendees) ? event.attendees : [])
    .filter(value => value !== 'all' && value !== FAMILY).map(value => aliases.get(String(value)));
  // Unknown references cannot establish that a person is free.
  if (names.includes(undefined) || attendees.includes(undefined)) return { ...event, child: FAMILY, attendees: [], unknownPeople: true };
  const named = [...new Set([...names, ...attendees])];
  return { ...event, child: names.length === 1 ? names[0] : FAMILY, attendees: named };
}
function blockedIntervals(events, day, people, aliases, originalId) {
  const blocked = [];
  for (const offset of [-1, 0, 1]) {
    const date = calendar.addDays(day, offset);
    for (const event of calendar.eventsForDate(events, date)) {
      if ((originalId != null && String(event.id) === String(originalId)) || event.isBuiltInHoliday
        || event.status === 'cancelled' || event.externalBusy === false) continue;
      const normalized = normalizePeople(event, aliases);
      if (!scheduler.affectsPeople(normalized, people)) continue;
      for (const occurrence of calendar.occurrencesForDate(event, date)) {
        const segment = calendar.daySegment(event, date, occurrence.startDate);
        if (event.allDay || event.eventType === 'trip' || !segment) {
          blocked.push([offset * 1440, (offset + 1) * 1440]);
          continue;
        }
        const before = segment.continuesBefore ? 0 : scheduler.bufferMinutes(event.travelMinutes) + scheduler.bufferMinutes(event.bufferBeforeMinutes);
        const after = segment.continuesAfter ? 0 : scheduler.bufferMinutes(event.bufferAfterMinutes);
        blocked.push([offset * 1440 + segment.start - before, offset * 1440 + segment.end + after]);
      }
    }
  }
  return blocked;
}
function validWallTime(day, minute) {
  const value = new Date(day);
  value.setHours(Math.floor(minute / 60), minute % 60, 0, 0);
  return value.getHours() === Math.floor(minute / 60) && value.getMinutes() === minute % 60 ? value : null;
}
/** Suggestions cover one displayed date in the loaded KidsSync calendar only.
 * The caller applies a selected time explicitly and still reviews before Save.
 */
function recommendTimes({ form = {}, events = [], kids = [], originalId = null,
  now = new Date(), earliest = 7 * 60, latest = 22 * 60 } = {}) {
  const empty = reason => ({ reason, duration: null, slots: [] });
  const day = calendar.parseDateKey(form.date);
  if (!Number.isFinite(day.getTime())) return empty('date');
  if (form.allDay) return empty('allDay');
  if (form.eventType === 'trip' || (form.endDate && form.endDate !== form.date)) return empty('multiDay');
  if (form.status === 'cancelled') return empty('cancelled');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()) || !Array.isArray(events)) return empty('unavailable');
  if (calendar.dateSerial(day) < calendar.dateSerial(now)) return empty('past');
  if (!Number.isInteger(earliest) || !Number.isInteger(latest) || earliest < 0 || latest > 1439 || latest <= earliest) return empty('unavailable');
  const start = scheduler.clock(form.start), end = scheduler.clock(form.end);
  const duration = start !== null && end !== null ? end - start : NaN;
  if (!Number.isInteger(duration) || duration < 1 || duration >= 1440 || (start >= 1440 || end >= 1440)) return empty('time');
  const aliases = personAliases(kids), normalized = normalizePeople(form, aliases);
  if (normalized.unknownPeople) return empty('people');
  const named = [...new Set([normalized.child !== FAMILY ? normalized.child : null, ...normalized.attendees].filter(Boolean))];
  const people = named.length ? named : [FAMILY];
  const blocked = blockedIntervals(events, day, people, aliases, originalId);
  const before = scheduler.bufferMinutes(form.travelMinutes) + scheduler.bufferMinutes(form.bufferBeforeMinutes);
  const after = scheduler.bufferMinutes(form.bufferAfterMinutes);
  const anchor = start !== null && start < 1440 ? start : 16 * 60;
  const candidates = [];
  for (let minute = Math.ceil(earliest / 15) * 15; minute + duration <= latest; minute += 15) {
    const from = validWallTime(day, minute), to = validWallTime(day, minute + duration);
    if (!from || !to || from < now || (to - from) / 60000 !== duration
      || !scheduler.roomFor(minute, minute + duration, blocked, before, after)) continue;
    candidates.push({ minute, distance: Math.abs(minute - anchor) });
  }
  candidates.sort((a, b) => a.distance - b.distance || (a.minute < anchor) - (b.minute < anchor) || a.minute - b.minute);
  const selected = [];
  for (const candidate of candidates) {
    if (selected.every(other => Math.abs(other.minute - candidate.minute) >= Math.max(60, duration))) selected.push(candidate);
    if (selected.length === 3) break;
  }
  return { reason: selected.length ? '' : 'full', duration, people,
    slots: selected.sort((a, b) => a.minute - b.minute).map(value => ({ date: form.date,
      start: scheduler.clockString(value.minute), end: scheduler.clockString(value.minute + duration) })) };
}
module.exports = { recommendTimes };
