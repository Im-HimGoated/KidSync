const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { calendarTimeZone } = require('../mobile/src/calendar/time-zone');

test('Pacific calendar labels stay friendly while the offset follows daylight saving time', () => {
  const winter = calendarTimeZone(new Date('2026-11-28T12:00:00Z'), 'en', 'America/Los_Angeles');
  const summer = calendarTimeZone(new Date('2026-07-28T12:00:00Z'), 'en', 'America/Los_Angeles');
  assert.equal(winter.label, 'Pacific Time');
  assert.equal(summer.label, 'Pacific Time');
  assert.equal(winter.offset, 'UTC-08:00');
  assert.equal(summer.offset, 'UTC-07:00');
});

test('calendar time zones handle fractional offsets and localized names', () => {
  const date = new Date('2026-11-28T12:00:00Z');
  assert.equal(calendarTimeZone(date, 'en', 'Asia/Kolkata').offset, 'UTC+05:30');
  assert.equal(calendarTimeZone(date, 'en', 'Asia/Kathmandu').offset, 'UTC+05:45');
  const chinese = calendarTimeZone(date, 'zh', 'America/Los_Angeles');
  assert.match(chinese.label, /太平洋/);
  assert.equal(chinese.offset, 'UTC-08:00');
});

test('UTC has a compact label and unsupported zones fall back safely', () => {
  assert.equal(calendarTimeZone(new Date(), 'en', 'UTC').label, 'UTC');
  const fallback = calendarTimeZone(new Date('2026-11-28T12:00:00Z'), 'en', 'Invalid/Zone');
  assert.equal(fallback.label, 'Local time');
  assert.match(fallback.offset, /^UTC[+−]\d{2}:\d{2}$/);
});

test('native iOS abbreviated names and unsupported longOffset do not mislabel local Pacific time as UTC', () => {
  const context = { module: { exports: {} }, Date, Intl: { DateTimeFormat: class {
    constructor(locale, options) { this.locale = locale; this.options = options; }
    formatToParts() { return [{ type: 'timeZoneName', value: this.options.timeZoneName === 'longOffset'
      ? 'GMT' : this.locale === 'zh-CN' ? '北美太平洋' : 'Pacific' }]; }
    resolvedOptions() { return { timeZone: 'America/Los_Angeles' }; }
  } } };
  vm.runInNewContext(fs.readFileSync(require.resolve('../mobile/src/calendar/time-zone'), 'utf8'), context);
  const date = new Date('2026-11-28T12:00:00Z');
  date.getTimezoneOffset = () => 480;
  const local = context.module.exports.calendarTimeZone(date, 'en');
  assert.equal(local.label, 'Pacific Time');
  assert.equal(local.offset, 'UTC−08:00');
  assert.equal(context.module.exports.calendarTimeZone(date, 'zh').label, '北美太平洋时间');
  date.getTimezoneOffset = () => 420;
  assert.equal(context.module.exports.calendarTimeZone(date, 'en').offset, 'UTC−07:00');
});
