const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');

test('help is clearly reachable from desktop and mobile navigation', () => {
  assert.match(html, /sidebar-nav-item[^>]*data-sidebar-action="help"[\s\S]*?data-i18n="sidebar\.help">Help<\/span>/);
  assert.match(html, /sidebar-help-button[^>]*data-sidebar-action="help"[\s\S]*?class="sidebar-help-label"[^>]*>Help<\/span>/);
  assert.match(html, /mobile-menu-item[^>]*data-sidebar-action="help"[^>]*data-i18n="sidebar\.help"/);
  assert.match(html, /if \(action === "help"\) \{\s*openSidebarHelp\(\);/);
});

test('main navigation also keeps settings easy to find', () => {
  assert.match(html, /sidebar-nav-item[^>]*data-sidebar-action="settings"[\s\S]*?data-i18n="sidebar\.settings">Settings<\/span>/);
});

test('help answers the four most common getting-started questions', () => {
  assert.match(html, /id="sidebarHelpQuestionsTitle"[^>]*data-i18n="sidebar\.questionsTitle"/);
  for (const key of ['questionAdd', 'questionEdit', 'questionSave', 'questionShare']) {
    assert.match(html, new RegExp(`data-i18n="sidebar\\.${key}"`));
  }
  assert.match(html, /"sidebar\.questionsTitle": "Common questions"/);
  assert.match(html, /"sidebar\.questionsTitle": "常见问题"/);
});

test('the public abuse-report link opens an addressed email with a report subject', () => {
  const help = html.match(/<dialog[^>]*id="sidebarHelpDialog">([\s\S]*?)<\/dialog>/);
  assert.ok(help && help[1].includes('href="/support.html#report-abuse"'), 'Help links to reporting instructions');
  const support = readFileSync(resolve(__dirname, '../support.html'), 'utf8');
  const section = support.match(/<section id="report-abuse">([\s\S]*?)<\/section>/);
  assert.ok(section, 'A direct link can take a reporter to the reporting instructions');
  const reportLink = section[1].match(/href="(mailto:[^"]+)"/);
  assert.ok(reportLink, 'Reporting is available without signing in');
  const report = new URL(reportLink[1]);
  assert.equal(report.pathname, 'andrewsun710@gmail.com');
  assert.equal(report.searchParams.get('subject'), 'KidsSync abuse report');
});

test('owner and shared comment reports include only an optional comment reference', () => {
  const start = html.indexOf('    function renderCalendarComments(');
  const end = html.indexOf('    async function fetchCalendarComments(', start);
  assert.ok(start >= 0 && end > start);
  const lists = { ownerCommentList: {}, sharedCommentList: {} };
  const render = vm.runInNewContext(html.slice(start, end) + '\nrenderCalendarComments', {
    document: { getElementById: id => lists[id] },
    escapeHtml: text => String(text).replaceAll('&', '&amp;').replaceAll('"', '&quot;'),
    commentDateLabel: () => 'Today', t: key => key
  });
  const id = 'ead608e5-55e1-403f-861b-ce61b6459ad4';
  for (const target of Object.keys(lists)) {
    for (const reference of [id, '', 'other&bcc=someone@example.org']) {
      render(target, [{ id: reference, author_email: 'caregiver@example.org', body: 'Private pickup address' }]);
      const link = new URL(lists[target].innerHTML.match(/class="calendar-comment-report" href="([^"]+)"/)[1]);
      assert.equal(link.protocol, 'mailto:');
      assert.equal(link.pathname, 'andrewsun710@gmail.com');
      assert.deepEqual([...link.searchParams], [['subject', reference === id
        ? 'KidsSync abuse report (comment ' + id + ')' : 'KidsSync abuse report']]);
    }
  }
});
