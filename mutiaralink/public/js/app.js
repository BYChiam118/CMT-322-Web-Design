/* =========================================================
   MutiaraLink: page behaviour.
   <body data-page="..."> picks which setup function runs.
   All data comes from the server through api() in api.js.
   ========================================================= */

const AREAS = [
  { name: 'All' },
  { name: 'North section', roads: 'Jalan Magazine, Gat Lebuh Cecil' },
  { name: 'Middle section', roads: 'Jalan Sultan Azlan Shah, Jalan Tengah' },
  { name: 'South section', roads: 'Jalan Kampung Relau, Jalan Tun Dr Awang' }
];

/* ---------- HOME (index.html) ---------- */
async function setupHomePage() {
  const [closures, notices] = await Promise.all([api('/closures'), api('/notices')]);
  const main = closures.find(c => closureState(c).closedNow && c.priority === 'urgent')
    || closures.find(c => closureState(c).closedNow);

  byId('today').replaceChildren(...(main ? [
    h('div', { class: 'marks-row' }, main.priority === 'urgent' ? mark('s-urgent', 'Urgent') : null,
      mark('s-active', closureState(main).label)),
    h('h1', {}, `Closed today: ${main.road}, until ${formatDate(main.endDate, true)}.`),
    h('p', { class: 'detour' }, 'Detour: ' + main.detourRoute),
    h('p', { class: 'more' }, main.accessInfo),
    h('div', { class: 'actions' },
      h('a', { class: 'btn btn-light', href: 'map.html?closure=' + main.id }, 'See it on the closure map'),
      h('a', { class: 'btn btn-ghost-light', href: 'notice.html?id=' + main.noticeId }, 'Read the notice'))
  ] : [
    h('h1', {}, 'No road closures in force today.'),
    h('div', { class: 'actions' }, h('a', { class: 'btn btn-light', href: 'notices.html' }, 'See all notices'))
  ]));

  const rest = closures.filter(c => c !== main);
  byId('month-section').hidden = rest.length === 0;
  byId('month').replaceChildren(...rest.map(c => h('article', { class: 'card closure-card reveal' },
    triangle(c.mapNo || '!'),
    h('div', { class: 'marks-row' }, mark(closureState(c).cls, closureState(c).label)),
    h('h3', {}, h('a', { href: 'map.html?closure=' + c.id }, c.road)),
    h('p', { class: 'meta' }, closureDates(c)),
    h('p', { class: 'via' }, 'Detour: ' + c.detourRoute),
    h('p', {}, c.accessInfo))));

  const others = notices.filter(n => !n.closure && n.status !== 'Completed').slice(0, 3);
  byId('others').replaceChildren(...others.map(n => h('article', { class: 'card reveal' },
    h('div', { class: 'marks-row' }, noticeTags(n), h('span', { class: 'meta' }, `${n.type}, ${n.area}`)),
    h('h3', {}, h('a', { href: 'notice.html?id=' + n.id }, n.title)),
    h('p', { class: 'meta' }, n.summary))));

  if (window.revealCards) window.revealCards(document.querySelectorAll('#month .reveal, #others .reveal'));
}

/* ---------- NOTICES (notices.html) ---------- */
async function setupNoticesPage() {
  const EMPTY = { area: 'All', status: 'All', type: 'All', q: '' };
  const STATUSES = ['All', 'Active', 'Upcoming', 'Completed'];
  // Filters are kept in the address (#area=...), so a filtered list can be shared
  const fromHash = new URLSearchParams(window.location.hash.slice(1));
  const filters = { ...EMPTY };
  if (AREAS.some(a => a.name === fromHash.get('area'))) filters.area = fromHash.get('area');
  if (STATUSES.includes(fromHash.get('status'))) filters.status = fromHash.get('status');
  if ([...byId('type').options].some(o => o.value === fromHash.get('type'))) filters.type = fromHash.get('type');
  filters.q = (fromHash.get('q') || '').slice(0, 100);
  let latest = 0; // ignore answers that arrive after a newer request
  const total = (await api('/notices')).length;

  const chip = (key, value, ...label) => h('button', { type: 'button', class: 'chip', 'data-key': key, 'data-value': value,
    onclick: () => { filters[key] = value; render(); } }, ...label);
  byId('chips').replaceChildren(...AREAS.map(a =>
    chip('area', a.name, a.name, a.roads ? h('span', { class: 'chip-sub' }, a.roads) : null)));
  byId('status-chips').replaceChildren(...STATUSES.map(s => chip('status', s, s)));

  const row = n => h('li', { class: 'notice-row' },
    h('div', { class: 'when' },
      h('strong', {}, formatDate(n.startDate), h('br'), 'to ' + formatDate(n.endDate)),
      h('span', { class: 'meta' }, n.hours)),
    h('div', { class: 'body' },
      h('h2', {}, h('a', { href: 'notice.html?id=' + n.id }, n.title)),
      h('div', { class: 'marks-row' }, noticeTags(n), h('span', { class: 'meta' }, `${n.type}, ${n.area}`)),
      h('p', {}, n.summary),
      n.closure ? h('p', { class: 'via' }, 'Detour: ' + n.closure.detourRoute) : null,
      n.closure && n.status !== 'Completed' ? h('p', { class: 'links' },
        h('a', { class: 'map-link', href: 'map.html?closure=' + n.closure.id },
          n.closure.mapNo ? [triangle(n.closure.mapNo, 'tri-sm'), `See closure ${n.closure.mapNo} on the map`]
            : 'See it on the closure map')) : null));

  async function render() {
    document.querySelectorAll('.chip[data-key]').forEach(button =>
      button.setAttribute('aria-pressed', String(filters[button.dataset.key] === button.dataset.value)));
    byId('type').value = filters.type;
    if (byId('q').value !== filters.q) byId('q').value = filters.q;

    const changed = Object.keys(EMPTY).filter(key => filters[key] !== EMPTY[key]);
    byId('clear').hidden = changed.length === 0;
    const chosen = changed.filter(key => key !== 'q').length;
    byId('filter-count').textContent = chosen ? ` (${chosen} on)` : '';
    const hash = new URLSearchParams(changed.map(key => [key, filters[key]])).toString();
    window.history.replaceState(null, '', hash ? '#' + hash : window.location.pathname);

    const request = ++latest;
    const shown = await api('/notices?' + new URLSearchParams(filters));
    if (request !== latest) return;
    const noun = shown.length === 1 ? ' notice' : ' notices';
    byId('count').textContent = changed.length ? `Showing ${shown.length} of ${total} notices` : `Showing all ${shown.length}${noun}`;
    byId('list').replaceChildren(...shown.map(row));
    byId('list').hidden = shown.length === 0;
    byId('empty').hidden = shown.length > 0;
  }

  const clear = () => { Object.assign(filters, EMPTY); render(); byId('q').focus(); };
  byId('clear').addEventListener('click', clear);
  byId('clear-empty').addEventListener('click', clear);
  byId('filters').addEventListener('submit', e => e.preventDefault());
  byId('type').addEventListener('change', e => { filters.type = e.target.value; render(); });
  byId('q').addEventListener('input', e => { filters.q = e.target.value; render(); });
  // On small screens the filters start folded so the notices are in view
  if (window.matchMedia('(max-width: 700px)').matches && filters.area === 'All' && filters.status === 'All' && filters.type === 'All') {
    byId('filter-more').removeAttribute('open');
  }
  await render();
}

/* ---------- NOTICE DETAILS (notice.html?id=3) ---------- */
async function setupNoticePage() {
  let notice;
  try {
    notice = await api('/notices/' + encodeURIComponent(getParam('id') || '0'));
  } catch (err) {
    if (err.status !== 404 && err.status !== 400) throw err;
    document.title = 'Notice not found: MutiaraLink';
    byId('notfound').hidden = false;
    return;
  }
  document.title = notice.title + ': MutiaraLink';
  byId('tags').replaceChildren(...noticeTags(notice), h('span', { class: 'meta' }, notice.type));
  byId('title').textContent = notice.title;
  byId('action').textContent = notice.action;
  byId('details').textContent = notice.details;
  byId('f-roads').textContent = notice.roads;
  byId('f-dates').textContent = formatDate(notice.startDate) + ' to ' + formatDate(notice.endDate);
  byId('f-hours').textContent = notice.hours;
  byId('f-area').textContent = notice.area;
  byId('f-updated').textContent = formatDate(notice.updated);
  if (notice.closure) showMessage('via', 'Detour: ' + notice.closure.detourRoute);
  if (notice.closure && notice.status !== 'Completed') {
    byId('map-link').href = 'map.html?closure=' + notice.closure.id;
    if (notice.closure.mapNo) byId('map-link').textContent = `See closure ${notice.closure.mapNo} on the map`;
  } else byId('map-link').hidden = true;
  byId('notice').hidden = false;
}

/* ---------- CLOSURE MAP (map.html?closure=2) ---------- */
// Where each numbered mark sits on the fixed drawing
const DRAWING = {
  1: { road: 't-jsas', detour: 't-tengah', view: '40 262 380 186' },
  2: { road: 't-mag', detour: 't-glc', view: '40 28 380 166' },
  3: { road: 't-tda', detour: 't-relau', view: '40 492 380 150' }
};

async function setupMapPage() {
  const [closures, notices] = await Promise.all([api('/closures'), api('/notices')]);
  if (notices.length) byId('updated').textContent = formatDate(notices.map(n => n.updated).sort().pop());

  const now = closures.filter(c => closureState(c).closedNow).length;
  byId('map-lead').textContent = closures.length
    ? `${closures.length} closure${closures.length === 1 ? '' : 's'} on the route, ${now} closed now. Pick one to see its detour.`
    : 'There are no current or upcoming road closures.';

  // Only closures that exist stay on the drawing
  Object.keys(DRAWING).forEach(no => {
    const c = closures.find(item => item.mapNo === Number(no));
    const group = byId('dwg-' + no);
    group.toggleAttribute('hidden', !c);
    if (!c) return;
    group.classList.toggle('is-upcoming', c.status === 'Upcoming');
    group.setAttribute('tabindex', '0');
    group.setAttribute('role', 'button');
    group.setAttribute('aria-label', `Show closure ${no}, ${c.road}`);
    group.addEventListener('click', () => show(c, true));
    group.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(c, true); }
    });
  });
  if (!closures.length) return;

  const buttons = closures.map(c => h('button', { type: 'button', class: 'pick', onclick: () => show(c, true) },
    triangle(c.mapNo || '!'),
    h('strong', {}, c.road),
    h('span', {}, closureDates(c) + (c.mapNo ? '' : ', not on the drawing')),
    mark(closureState(c).cls, closureState(c).label)));
  byId('closures').replaceChildren(...buttons.map(button => h('li', {}, button)));

  function show(c, announce) {
    const state = closureState(c);
    byId('selected').hidden = false;
    byId('sel-status').className = 'status ' + state.cls;
    byId('sel-status').textContent = state.label;
    byId('sel-road').textContent = c.road;
    byId('sel-when').textContent = `${closureDates(c)}. ${c.hours}.`;
    byId('sel-detour').textContent = 'Detour: ' + c.detourRoute;
    byId('sel-how').textContent = c.accessInfo;
    byId('sel-link').href = 'notice.html?id=' + c.noticeId;
    byId('sel-report').href = 'feedback.html?closure=' + c.id;
    buttons.forEach((button, i) => button.setAttribute('aria-current', String(closures[i] === c)));

    const place = DRAWING[c.mapNo];
    byId('inset').toggleAttribute('hidden', !place);
    if (place) byId('inset').setAttribute('viewBox', place.view);
    Object.entries(DRAWING).forEach(([no, item]) => {
      const on = Number(no) === c.mapNo;
      byId('dwg-' + no).classList.toggle('is-selected', on);
      byId('dwg-' + no).classList.toggle('is-dim', !on);
      byId(item.road).classList.toggle('lbl-closed', on);
      byId(item.detour).classList.toggle('lbl-detour', on);
    });
    if (announce) {
      byId('sel-announce').textContent = `Showing ${c.road}. ${state.label}. Detour: ${c.detourRoute}`;
      window.history.replaceState(null, '', '?closure=' + c.id);
    }
  }

  show(closures.find(c => c.id === Number(getParam('closure'))) || closures[0], false);
}

/* ---------- REPORT A PROBLEM (feedback.html) ---------- */
async function setupFeedbackPage() {
  const form = byId('form');
  const CHECKED = [{ input: 'cat', field: 'category', error: 'cat-err' }, { input: 'desc', field: 'description', error: 'desc-err' }];

  const areas = await api('/areas');
  byId('area').append(...areas.map(a => h('option', { value: a.id }, `${a.name.replace(' section', '')}: ${a.roads}`)));

  // "Report a problem here" on the map fills in the closure
  if (getParam('closure')) {
    const c = (await api('/closures')).find(item => item.id === Number(getParam('closure')));
    if (c) { byId('cat').value = 'Road closure'; byId('area').value = c.areaId; byId('loc').value = c.road; }
  }

  byId('cat').addEventListener('change', () => { byId('safety-note').hidden = byId('cat').value !== 'Safety'; });
  const photoChanged = () => {
    const file = byId('photo').files[0];
    byId('photo-name').textContent = file ? file.name : 'No photo chosen';
    byId('photo-btn').textContent = file ? 'Choose a different photo' : 'Choose a photo';
  };
  byId('photo').addEventListener('change', photoChanged);

  function showErrors(fields) {
    CHECKED.forEach(({ input, field, error }) => {
      byId(error).hidden = !fields[field];
      if (fields[field]) {
        byId(input).setAttribute('aria-invalid', 'true');
        byId(input).setAttribute('aria-describedby', error);
      } else {
        byId(input).removeAttribute('aria-invalid');
        byId(input).removeAttribute('aria-describedby');
      }
    });
    const first = CHECKED.find(item => fields[item.field]);
    if (first) byId(first.input).focus();
    return Boolean(first);
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    showMessage('form-error', '');
    if (showErrors({ category: !byId('cat').value, description: !byId('desc').value.trim() })) return;

    byId('send').disabled = true;
    try {
      const data = new FormData(form);
      if (!byId('photo').files.length) data.delete('photo');
      const { ticketId } = await api('/feedback', { method: 'POST', body: data });
      byId('new-id').textContent = ticketId;
      byId('track-new').href = 'track.html?tid=' + ticketId;
      byId('qr').src = `/api/feedback/track/${ticketId}/qr`;
      byId('form-view').hidden = true;
      byId('done-view').hidden = false;
      byId('done-h').focus();
    } catch (err) {
      showErrors(err.fields || {});
      showMessage('form-error', err.message);
    } finally {
      byId('send').disabled = false;
    }
  });

  byId('again').addEventListener('click', () => {
    form.reset();
    photoChanged();
    byId('safety-note').hidden = true;
    byId('done-view').hidden = true;
    byId('form-view').hidden = false;
    byId('cat').focus();
  });
}

/* ---------- TRACK A TICKET (track.html?tid=MUT-7K3QF9) ---------- */
function progressSteps(ticket) {
  const reached = TICKET_STEPS.indexOf(ticket.status);
  return TICKET_STEPS.map((step, i) => {
    const state = i < reached || (i === reached && step === 'Resolved') ? 'done' : i === reached ? 'now' : 'next';
    const event = [...ticket.events].reverse().find(e => e.status === step);
    let when = 'Not yet';
    if (i <= reached) when = event ? formatDate(event.date) : '-';
    if (state === 'now' && event) when = 'Since ' + when;
    return h('li', { class: state, 'aria-current': i === reached ? 'step' : null }, h('strong', {}, step), h('span', {}, when));
  });
}

const replyItems = list => list.length
  ? list.map(r => h('li', {}, h('p', { class: 'meta' }, 'Project team, ' + formatDate(r.date)), h('p', {}, r.message)))
  : [h('li', {}, h('p', {}, 'No replies yet. Replies from staff will appear here.'))];

function setupTrackPage() {
  // Accept "7k3qf9", "mut7k3qf9" or "MUT-7K3QF9"
  function cleanTicketNumber(text) {
    let value = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (value.length > 6 && value.startsWith('MUT')) value = value.slice(3);
    return value ? 'MUT-' + value : '';
  }

  async function showTicket() {
    const id = cleanTicketNumber(byId('tid').value);
    if (!id) return;
    byId('tid').value = id;
    showMessage('track-error', '');
    byId('result').hidden = true;
    byId('notfound').hidden = true;
    try {
      const ticket = await api('/feedback/track/' + encodeURIComponent(id));
      byId('r-id').textContent = ticket.ticketId;
      byId('r-status').className = 'status ' + TICKET_MARK[ticket.status];
      byId('r-status').textContent = ticket.status;
      byId('r-steps').replaceChildren(...progressSteps(ticket));
      byId('r-about').textContent = ticket.category;
      byId('r-where').textContent = [ticket.location, ticket.area].filter(Boolean).join(', ') || 'No location given';
      byId('r-sent').textContent = formatDate(ticket.dateSubmitted);
      byId('r-replies').replaceChildren(...replyItems(ticket.responses));
      byId('r-qr').src = `/api/feedback/track/${ticket.ticketId}/qr`;
      byId('announce').textContent = `Ticket ${ticket.ticketId}: ${ticket.status}.`;
      byId('result').hidden = false;
    } catch (err) {
      if (err.status !== 404) return showMessage('track-error', err.message);
      byId('nf-id').textContent = id;
      byId('announce').textContent = 'No ticket with the number ' + id + '.';
      byId('notfound').hidden = false;
    }
  }

  userReady.then(user => { byId('back-staff').hidden = !user || user.role === 'public'; });
  byId('lookup').addEventListener('submit', event => { event.preventDefault(); showTicket(); });
  if (getParam('tid')) { byId('tid').value = getParam('tid'); showTicket(); }
}

/* ---------- SIGN IN and REGISTER ---------- */
function setupAuthPage(kind) {
  byId('auth-form').addEventListener('submit', async event => {
    event.preventDefault();
    showMessage('form-error', '');
    try {
      const { user } = await api('/auth/' + kind, { method: 'POST', body: Object.fromEntries(new FormData(event.target)) });
      // Only follow "next" to one of our own pages
      const next = getParam('next');
      window.location.href = next && /^\/[a-z-]+\.html$/.test(next) ? next
        : user.role === 'public' ? 'my-reports.html' : 'dashboard.html';
    } catch (err) {
      showMessage('form-error', err.message);
    }
  });
}

/* ---------- MY REPORTS (public users) ---------- */
const cell = (label, ...content) => h('td', { 'data-label': label }, ...content);

async function setupMyReportsPage() {
  const reports = await api('/me/feedback');
  byId('empty').hidden = reports.length > 0;
  byId('rows').replaceChildren(...reports.map(f => h('tr', {},
    cell('Ticket', h('a', { class: 'mono', href: 'track.html?tid=' + f.ticketId }, f.ticketId)),
    cell('About', f.category), cell('Part of route', f.area || 'Not sure'),
    cell('Status', statusTag(f.status)), cell('Sent', formatDate(f.dateSubmitted)))));
}

/* ---------- USERS (admin) ---------- */
function setupUsersPage() {
  const ROLES = { public: 'Public user', project_team: 'Project team', agency: 'Government agency', admin: 'Admin' };

  async function render() {
    await userReady;
    const users = await api('/admin/users');
    byId('rows').replaceChildren(...users.map(u => h('tr', {},
      h('td', {}, u.name), h('td', {}, u.email), h('td', {}, ROLES[u.role]),
      h('td', {}, u.isActive ? 'Active' : 'Disabled'),
      h('td', {}, currentUser && u.id === currentUser.id ? 'You'
        : h('button', { type: 'button', class: 'btn btn-secondary', onclick: async () => {
          try {
            await api('/admin/users/' + u.id, { method: 'PATCH', body: { isActive: !u.isActive } });
            render();
          } catch (err) { showMessage('form-error', err.message); }
        } }, u.isActive ? 'Disable' : 'Enable')))));
  }

  byId('user-form').addEventListener('submit', async event => {
    event.preventDefault();
    showMessage('form-error', '');
    try {
      await api('/admin/users', { method: 'POST', body: Object.fromEntries(new FormData(event.target)) });
      event.target.reset();
      render();
    } catch (err) { showMessage('form-error', err.message); }
  });
  return render();
}

/* ---------- Run the setup for the current page ---------- */
const PAGES = {
  home: setupHomePage, notices: setupNoticesPage, notice: setupNoticePage, map: setupMapPage,
  feedback: setupFeedbackPage, track: setupTrackPage, dashboard: () => setupDashboardPage(),
  login: () => setupAuthPage('login'), register: () => setupAuthPage('register'),
  myreports: setupMyReportsPage, users: setupUsersPage
};
const setup = PAGES[document.body.dataset.page];
if (setup) Promise.resolve().then(setup).catch(err => {
  console.error(err);
  document.querySelector('main').prepend(h('p', { class: 'wrap error', role: 'alert' }, err.message));
});
