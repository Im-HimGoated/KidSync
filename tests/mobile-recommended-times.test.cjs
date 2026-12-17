const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { recommendTimes } = require('../mobile/src/calendar/recommended-times');
const kids = [{ id: 'sam-id', name: 'Sam' }, { id: 'alex-id', name: 'Alex' }];
const day = '2026-12-21';
const base = { date: day, start: '16:00', end: '17:00', child: 'Sam', attendees: ['all'], recurrence: 'none' };
const now = new Date(2026, 11, 16, 12);
const event = extra => ({ id: 'busy', title: 'Saved plan', startDate: day, start: '16:00', end: '17:00', child: 'Sam', recurrence: 'none', ...extra });
const suggest = (form = {}, events = [], options = {}) => recommendTimes({ form: { ...base, ...form }, events, kids, now, ...options });
const contains = (result, start) => result.slots.some(slot => slot.start === start);
const minute = value => value.split(':').map(Number).reduce((h, m) => h * 60 + m);

test('suggestions preserve custom duration, stay on the selected date and never mutate inputs', () => {
  const form = Object.freeze({ ...base, end: '16:45' }), events = Object.freeze([Object.freeze(event({ start: '08:00', end: '09:00' }))]);
  const before = JSON.stringify({ form, events });
  const result = recommendTimes({ form, events, kids, now });
  assert.equal(result.duration, 45); assert.equal(result.slots.length, 3);
  assert.ok(result.slots.every(slot => slot.date === day && minute(slot.end) - minute(slot.start) === 45));
  assert.deepEqual(result.slots.map(slot => slot.start), [...result.slots.map(slot => slot.start)].sort());
  assert.equal(JSON.stringify({ form, events }), before);
});

test('person IDs and names resolve consistently; individual all-attendees defaults stay individual', () => {
  assert.equal(contains(suggest({ child: 'sam-id' }, [event({ child: 'sam-id' })]), '16:00'), false);
  assert.equal(contains(suggest({}, [event({ child: 'alex-id', attendees: ['all'] })]), '16:00'), true);
  assert.equal(contains(suggest({ attendees: ['alex-id'] }, [event({ child: 'Alex' })]), '16:00'), false);
  assert.equal(contains(suggest({}, [event({ child: 'alex-id', attendees: ['sam-id'] })]), '16:00'), false);
});

test('family plans and explicit named subsets use the same availability semantics as the selected people', () => {
  assert.equal(contains(suggest({}, [event({ child: '__family__' })]), '16:00'), false);
  assert.equal(contains(suggest({}, [event({ child: '__family__', attendees: ['alex-id'] })]), '16:00'), true);
  assert.equal(contains(suggest({ child: '__family__' }, [event({ child: 'Alex' })]), '16:00'), false);
  assert.equal(contains(suggest({}, [event({ child: 'Family', attendees: ['alex-id'] })]), '16:00'), true);
  const familyNamedKid = [{ id: 'f', name: 'Family' }, ...kids];
  assert.equal(contains(suggest({}, [event({ child: 'Family' })], { kids: familyNamedKid }), '16:00'), true);
});

test('recurrence intervals and excluded occurrences are honored', () => {
  const weekly = event({ startDate: '2026-12-07', recurrence: 'weekly', repeatDays: [1], repeatInterval: 2 });
  assert.equal(contains(suggest({}, [weekly]), '16:00'), false);
  assert.equal(contains(suggest({}, [{ ...weekly, excludedDates: [day] }]), '16:00'), true);
  assert.equal(contains(suggest({ date: '2026-12-14' }, [weekly], { now: new Date(2026, 11, 1) }), '16:00'), true);
});

test('saved all-day plans, trips and malformed occupied clocks fail conservatively', () => {
  for (const busy of [event({ allDay: true }), event({ eventType: 'trip' }), event({ start: 'broken' }), event({ eventType: 'holiday', allDay: true })]) {
    assert.equal(suggest({}, [busy]).slots.length, 0);
  }
  for (const ignored of [event({ status: 'cancelled', allDay: true }), event({ isBuiltInHoliday: true, allDay: true }), event({ externalBusy: false, allDay: true })]) {
    assert.equal(suggest({}, [ignored]).slots.length, 3);
  }
  assert.equal(contains(suggest({}, [event({ status: 'tentative' })]), '16:00'), false);
});

test('travel and buffers from both the saved activity and draft reserve space', () => {
  const result = suggest({ start: '17:00', end: '18:00', bufferBeforeMinutes: 15 }, [event({ bufferAfterMinutes: 30 })]);
  assert.equal(contains(result, '17:00'), false);
  for (const slot of result.slots) assert.ok(minute(slot.end) <= 16 * 60 || minute(slot.start) - 15 >= 17 * 60 + 30);
  assert.equal(suggest({ start: '15:00', end: '16:00', bufferAfterMinutes: 15 }, [event()], { earliest: 15 * 60, latest: 16 * 60 }).slots.length, 0);
});

test('neighboring-day travel can block late times on the selected date', () => {
  const tomorrow = event({ startDate: '2026-12-22', start: '00:00', end: '01:00', travelMinutes: 120, bufferBeforeMinutes: 120 });
  assert.equal(suggest({ start: '21:00', end: '22:00' }, [tomorrow], { earliest: 21 * 60, latest: 22 * 60 }).slots.length, 0);
});

test('multi-day and overlapping repeated occurrences reserve their actual displayed-day segments', () => {
  const overnight = event({ startDate: '2026-12-20', endDate: day, start: '23:00', end: '08:30' });
  const result = suggest({ start: '07:00', end: '07:45' }, [overnight], { earliest: 7 * 60, latest: 10 * 60 });
  assert.ok(result.slots.length > 0); assert.ok(result.slots.every(slot => minute(slot.start) >= 8 * 60 + 30));
  const overlapping = event({ startDate: '2026-12-19', endDate: '2026-12-22', start: '16:00', end: '17:00', recurrence: 'daily' });
  assert.equal(suggest({}, [overlapping]).slots.length, 0);
});

test('unknown selected people require correction and unknown busy references never establish a free slot', () => {
  assert.equal(suggest({ child: 'missing-profile' }).reason, 'people');
  assert.equal(suggest({}, [event({ child: 'missing-profile', allDay: true })]).slots.length, 0);
});

test('today excludes elapsed times and past dates remain available for manual entry only', () => {
  const result = suggest({}, [], { now: new Date(2026, 11, 21, 16, 7) });
  assert.ok(result.slots.every(slot => minute(slot.start) >= 16 * 60 + 15));
  assert.equal(suggest({}, [], { now: new Date(2026, 11, 22) }).reason, 'past');
});

test('invalid or missing clocks and explicit multi-day drafts are never silently given default times', () => {
  for (const form of [{ start: '', end: '' }, { start: '16:00', end: '' }, { start: '25:00' }, { start: '17:00', end: '16:00' }]) {
    assert.equal(suggest(form).reason, 'time'); assert.equal(suggest(form).slots.length, 0);
  }
  assert.equal(suggest({ date: '2026-02-30' }).reason, 'date');
  assert.equal(suggest({ allDay: true }).reason, 'allDay');
  assert.equal(suggest({ endDate: '2026-12-22' }).reason, 'multiDay');
  assert.equal(suggest({ eventType: 'trip' }).reason, 'multiDay');
  assert.equal(suggest({ status: 'cancelled' }).reason, 'cancelled');
});

test('long custom durations remain intact, and a narrow opening returns fewer than three suggestions', () => {
  const long = suggest({ start: '08:00', end: '15:00' });
  assert.equal(long.duration, 420); assert.ok(long.slots.every(slot => minute(slot.end) - minute(slot.start) === 420));
  const only = suggest({}, [], { earliest: 16 * 60, latest: 17 * 60 });
  assert.deepEqual(only.slots, [{ date: day, start: '16:00', end: '17:00' }]);
  assert.equal(suggest({}, [event()], { earliest: 16 * 60, latest: 17 * 60 }).reason, 'full');
});

test('excluding an original numeric ID does not exclude another event, and unavailable input stays unavailable', () => {
  assert.equal(contains(suggest({}, [event({ id: 0 })], { originalId: 0 }), '16:00'), true);
  assert.equal(contains(suggest({}, [event({ id: 1 })], { originalId: 0 }), '16:00'), false);
  assert.equal(suggest({}, null).reason, 'unavailable');
});

test('DST gaps and transitions never produce a false wall-clock duration', () => {
  const helper = require.resolve('../mobile/src/calendar/recommended-times');
  const script = `const h=require(${JSON.stringify(helper)});const out=['2027-03-14','2027-11-07'].map(date=>h.recommendTimes({form:{date,start:'01:00',end:'02:00',child:'__family__'},earliest:0,latest:240,now:new Date(2027,2,1)}).slots.map(s=>{const a=new Date(s.date+'T'+s.start+':00'),b=new Date(s.date+'T'+s.end+':00');return {start:s.start,end:s.end,duration:(b-a)/60000}}));console.log(JSON.stringify(out));`;
  const output = JSON.parse(execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: 'America/Los_Angeles' }, encoding: 'utf8' }));
  assert.ok(output.every(slots => slots.length > 0));
  assert.ok(output.flat().every(slot => slot.duration === 60));
  assert.ok(output[0].every(slot => !slot.start.startsWith('02:') && !slot.end.startsWith('02:')));
});
