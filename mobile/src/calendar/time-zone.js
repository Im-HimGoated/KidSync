function calendarTimeZone(date, language = 'en', timeZone) {
  const selected = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const locale = String(language).startsWith('zh') ? 'zh-CN' : 'en-US';
  const options = timeZone ? { timeZone } : {};
  let label = locale === 'zh-CN' ? '本地时间' : 'Local time';
  let offset;
  for (const timeZoneName of ['longGeneric', 'long']) {
    try {
      const formatter = new Intl.DateTimeFormat(locale, { ...options, timeZoneName });
      const name = formatter.formatToParts(selected).find(part => part.type === 'timeZoneName')?.value;
      if (name) label = name;
      if (['UTC', 'Etc/UTC', 'Etc/GMT'].includes(formatter.resolvedOptions().timeZone)) label = 'UTC';
      break;
    } catch { /* Older devices can fall back to the localized long name. */ }
  }
  if (!/^(?:UTC|GMT)(?:$|[+−-])/.test(label)) {
    if (locale === 'zh-CN' && !label.endsWith('时间')) label += '时间';
    if (locale === 'en-US' && !/\btime$/i.test(label)) label += ' Time';
  }
  // iOS can accept longOffset but return bare GMT for a non-UTC local zone.
  // The local Date offset is authoritative for the phone's displayed hours.
  if (timeZone) {
    try {
      offset = new Intl.DateTimeFormat('en-US', { ...options, timeZoneName: 'longOffset' })
        .formatToParts(selected).find(part => part.type === 'timeZoneName')?.value.replace(/^GMT/, 'UTC');
    } catch { /* The local date still provides an accurate numeric fallback. */ }
  }
  if (!offset) {
    const minutes = -selected.getTimezoneOffset();
    offset = `UTC${minutes < 0 ? '−' : '+'}${String(Math.floor(Math.abs(minutes) / 60)).padStart(2, '0')}:${String(Math.abs(minutes) % 60).padStart(2, '0')}`;
  }
  return { label, offset };
}

module.exports = { calendarTimeZone };
