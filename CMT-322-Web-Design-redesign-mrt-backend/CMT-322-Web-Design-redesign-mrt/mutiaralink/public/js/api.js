/* =========================================================
   Shared helpers used by every page.
   Text from the database is only ever added with textContent
   (see h() below), so it can never run as HTML or script.
   ========================================================= */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const byId = id => document.getElementById(id);
const getParam = name => new URLSearchParams(window.location.search).get(name);

// Build an element: h('p', { class: 'meta' }, 'text', otherElement)
function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === false || value == null) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return node;
}

// '2026-11-02' -> '2 Nov 2026'  (short: '2 Nov')
function formatDate(iso, short) {
  const [year, month, day] = iso.split('-');
  return Number(day) + ' ' + MONTHS[Number(month) - 1] + (short ? '' : ' ' + year);
}

// Call the server. Every change carries a fresh CSRF token.
async function api(path, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (method !== 'GET') {
    const { token } = await (await fetch('/api/csrf-token')).json();
    options.headers['x-csrf-token'] = token;
  }
  if (body instanceof FormData) options.body = body;
  else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch('/api' + path, options);
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error((data && data.error) || 'Something went wrong. Try again.');
    error.status = response.status;
    error.fields = (data && data.fields) || {};
    throw error;
  }
  return data;
}

// Show a message in an element, or hide it when the message is empty
function showMessage(id, message) {
  byId(id).textContent = message || '';
  byId(id).hidden = !message;
}

const TICKET_STEPS = ['Submitted', 'Under review', 'In progress', 'Resolved'];
const TICKET_MARK = { 'Submitted': 's-submitted', 'Under review': 's-review', 'In progress': 's-progress', 'Resolved': 's-resolved' };
const mark = (cls, text) => h('span', { class: 'status ' + cls }, text);
const statusTag = status => mark(TICKET_MARK[status], status);

function noticeTags(notice) {
  return [
    notice.priority === 'urgent' && notice.status !== 'Completed' ? mark('s-urgent', 'Urgent') : null,
    mark('s-' + notice.status.toLowerCase(), notice.status)
  ].filter(Boolean);
}

// The numbered warning triangle used for closures
function triangle(number, extra = '') {
  const svg = (tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  const icon = svg('svg', { class: ('tri ' + extra).trim(), viewBox: '0 0 36 32', 'aria-hidden': 'true' });
  const text = svg('text', { x: 18, y: 26, 'text-anchor': 'middle' });
  text.textContent = number;
  icon.append(svg('path', { d: 'M18 2L34 30H2z' }), text);
  return icon;
}

// Is this closure in force today? (Malaysia time)
function isWeekendToday() {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kuala_Lumpur', weekday: 'short' }).format(new Date());
  return day === 'Sat' || day === 'Sun';
}
function closureState(c) {
  if (c.status === 'Upcoming') return { label: 'Starts ' + formatDate(c.startDate, true), cls: 's-upcoming', closedNow: false };
  if (c.weekendsOnly && !isWeekendToday()) return { label: 'Closed on weekends', cls: 's-active', closedNow: false };
  return { label: c.weekendsOnly ? 'Closed this weekend' : 'Closed now', cls: 's-active', closedNow: true };
}
const closureDates = c => (c.weekendsOnly ? 'Weekends, ' : '') + formatDate(c.startDate, true) + ' to ' + formatDate(c.endDate, true);

/* ---------- Sign in / sign out in the blue bar ---------- */
let currentUser = null;
const userReady = api('/auth/me').then(d => d.user).catch(() => null).then(user => {
  currentUser = user;
  const box = byId('account');
  if (!box || !user) return user;
  const link = (href, text) => h('a', { href }, text);
  const out = h('button', { type: 'button', onclick: async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = 'index.html';
  } }, 'Log out');
  box.replaceChildren(
    h('span', { class: 'util-signed' }, 'Signed in as ' + user.name),
    user.role === 'public' ? link('my-reports.html', 'My reports') : link('dashboard.html', 'Dashboard'),
    ...(user.role === 'admin' ? [link('users.html', 'Users')] : []),
    out);
  return user;
});
