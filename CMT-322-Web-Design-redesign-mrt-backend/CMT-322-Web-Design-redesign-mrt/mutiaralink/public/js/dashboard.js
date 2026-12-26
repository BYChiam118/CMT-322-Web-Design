/* ---------- STAFF DASHBOARD (dashboard.html) ----------
   Project team and admin can change things. Government agencies can only read. */
async function setupDashboardPage() {
  const user = await userReady;
  if (!user) { window.location.href = 'login.html?next=/dashboard.html'; return; }
  const canEdit = user.role !== 'agency';
  let tickets = [];
  let members = [];
  let statusFilter = 'All';
  let openId = null;
  let editingId = null;

  /* ----- Tickets ----- */
  async function loadTickets() {
    tickets = await api('/staff/feedback');
    renderTickets();
    const summary = await api('/reports/summary');
    const group = (title, rows) => h('div', {}, h('strong', {}, title),
      h('ul', {}, rows.map(r => h('li', {}, `${r.label}: ${r.count}`))));
    byId('summary').replaceChildren(group('By status', summary.byStatus),
      group('By category', summary.byCategory), group('By area', summary.byArea));
  }

  function renderTickets() {
    byId('chips').replaceChildren(...['All', ...TICKET_STEPS].map(option => {
      const on = option === statusFilter;
      const count = tickets.filter(t => option === 'All' || t.status === option).length;
      return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on),
        onclick: () => { statusFilter = option; renderTickets(); } }, `${option} (${count})`);
    }));
    const shown = tickets.filter(t => statusFilter === 'All' || t.status === statusFilter);
    byId('tcount').textContent = `${statusFilter === 'All' ? 'All tickets' : statusFilter}: ${shown.length}, newest first`;
    byId('rows').replaceChildren(...shown.map(t => h('tr', {},
      cell('Ticket', h('button', { type: 'button', class: 'linklike mono', onclick: () => openTicket(t.id) }, t.ticketId)),
      cell('About', t.category), cell('Part of route', t.area || 'Not sure'), cell('Status', statusTag(t.status)),
      cell('Assigned to', t.assigneeName || '-'), cell('Sent', formatDate(t.dateSubmitted)))));
  }

  async function openTicket(id) {
    showTicket(await api('/staff/feedback/' + id));
    byId('detail').focus({ preventScroll: true });
    byId('detail').scrollIntoView({ behavior: 'smooth' });
  }

  function showTicket(t) {
    openId = t.id;
    byId('detail').hidden = false;
    byId('d-title').textContent = 'Ticket ' + t.ticketId;
    const facts = [['About', t.category], ['Where', [t.location, t.area].filter(Boolean).join(', ') || 'Not given'],
      ['Happened', t.occurredAt || 'Not given'], ['Description', t.description]];
    if ('contactName' in t) facts.push(['Name', t.contactName || 'Not given'], ['Email', t.contactEmail || 'Not given']);
    byId('d-facts').replaceChildren(...facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
    byId('d-photo').hidden = !t.hasPhoto;
    if (t.hasPhoto) byId('d-photo').href = `/api/staff/feedback/${t.id}/photo`;
    byId('d-replies').replaceChildren(...replyItems(t.responses));
    byId('d-status').value = t.status;
    byId('d-assignee').value = t.assignedTo || '';
  }

  async function act(work) {
    showMessage('d-error', '');
    try { showTicket(await work()); await loadTickets(); }
    catch (err) { showMessage('d-error', err.message); }
  }

  /* ----- Notices ----- */
  const form = byId('notice-form');
  const field = name => form.elements[name];
  const PLAIN = ['title', 'type', 'priority', 'areaId', 'roads', 'startDate', 'endDate', 'hours', 'summary', 'details', 'action'];
  const toggleClosure = () => { byId('closure-fields').hidden = !field('hasClosure').checked; };

  function resetForm() {
    editingId = null;
    form.reset();
    toggleClosure();
    byId('notice-heading').textContent = 'Publish a notice';
    byId('publish').textContent = 'Publish notice';
    byId('cancel-edit').hidden = true;
  }

  function editNotice(n) {
    resetForm();
    editingId = n.id;
    PLAIN.forEach(name => { field(name).value = n[name]; });
    field('hasClosure').checked = Boolean(n.closure);
    if (n.closure) {
      field('road').value = n.closure.road;
      field('detourRoute').value = n.closure.detourRoute;
      field('accessInfo').value = n.closure.accessInfo;
      field('weekendsOnly').checked = n.closure.weekendsOnly;
    }
    toggleClosure();
    byId('notice-heading').textContent = 'Edit notice';
    byId('publish').textContent = 'Save changes';
    byId('cancel-edit').hidden = false;
    form.scrollIntoView({ behavior: 'smooth' });
  }

  async function loadNotices() {
    const notices = await api('/notices');
    byId('notice-rows').replaceChildren(...notices.map(n => h('tr', {},
      h('td', {}, h('a', { href: 'notice.html?id=' + n.id }, n.title)),
      h('td', {}, mark('s-' + n.status.toLowerCase(), n.status)),
      h('td', {}, canEdit ? h('button', { type: 'button', class: 'btn btn-secondary', onclick: () => editNotice(n) }, 'Edit') : null, ' ',
        user.role === 'admin' ? h('button', { type: 'button', class: 'btn btn-secondary', onclick: async () => {
          if (!window.confirm('Delete "' + n.title + '"? This cannot be undone.')) return;
          await api('/notices/' + n.id, { method: 'DELETE' });
          if (editingId === n.id) resetForm();
          loadNotices();
        } }, 'Delete') : null))));
  }

  /* ----- Set up ----- */
  if (canEdit) {
    const [areas, staff] = await Promise.all([api('/areas'), api('/staff/members')]);
    members = staff;
    field('areaId').replaceChildren(...areas.map(a => h('option', { value: a.id }, `${a.name}: ${a.roads}`)));
    byId('d-assignee').append(...members.map(m => h('option', { value: m.id }, m.name)));

    field('hasClosure').addEventListener('change', toggleClosure);
    byId('cancel-edit').addEventListener('click', resetForm);
    byId('update-form').addEventListener('submit', e => {
      e.preventDefault();
      act(() => api('/staff/feedback/' + openId, { method: 'PATCH',
        body: { status: byId('d-status').value, assignedTo: Number(byId('d-assignee').value) || null } }));
    });
    byId('reply-form').addEventListener('submit', e => {
      e.preventDefault();
      act(async () => {
        const t = await api(`/staff/feedback/${openId}/responses`, { method: 'POST', body: { message: byId('d-message').value } });
        byId('d-message').value = '';
        return t;
      });
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      showMessage('form-error', '');
      showMessage('published', '');
      const body = Object.fromEntries(PLAIN.map(name => [name, field(name).value]));
      body.areaId = Number(body.areaId);
      body.closure = field('hasClosure').checked ? {
        road: field('road').value, detourRoute: field('detourRoute').value,
        accessInfo: field('accessInfo').value, weekendsOnly: field('weekendsOnly').checked
      } : null;
      try {
        const saved = await api(editingId ? '/notices/' + editingId : '/notices', { method: editingId ? 'PATCH' : 'POST', body });
        showMessage('published', `Saved: ${saved.title}`);
        resetForm();
        loadNotices();
      } catch (err) { showMessage('form-error', err.message); }
    });
  } else {
    document.querySelectorAll('[data-edit]').forEach(node => { node.hidden = true; });
    byId('dash').classList.add('read-only');
  }
  await Promise.all([loadTickets(), loadNotices()]);
}
