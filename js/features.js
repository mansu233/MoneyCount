// MoneyCount extras: Trash with restore, due reminders, savings goals, sync status badge, light theme.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const can = k => !window.MC || !MC.can || MC.can(k);
    const cloud = () => !!(window.MC && MC.uid);
    const isoToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const daysTo = iso => { if (!iso) return null; const a = Date.parse(iso + 'T00:00:00'), b = Date.parse(isoToday() + 'T00:00:00'); return isNaN(a) ? null : Math.round((a - b) / 86400000); };
    const niceDate = iso => { const d = new Date(iso + 'T00:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
    const sheet = (t, h) => window.mcOpenSheet && mcOpenSheet(t, h);
    const closeSheet = () => window.mcCloseSheet && mcCloseSheet();
    const refreshAll = () => { if (typeof renderAll === 'function') renderAll(); };

    // ---------- 5. light theme ----------
    let theme = 'dark'; try { theme = localStorage.getItem('mc_theme') || 'dark'; } catch (e) { /* ignore */ }
    document.documentElement.dataset.theme = theme;
    function themeBtn() {
        const vt = $('view-toggle'); if (!vt || $('theme-toggle')) return;
        const b = document.createElement('button'); b.className = 'icon-btn'; b.id = 'theme-toggle'; b.title = 'Light / dark theme';
        b.textContent = theme === 'light' ? '🌙' : '☀️';
        b.addEventListener('click', () => {
            theme = theme === 'light' ? 'dark' : 'light';
            document.documentElement.dataset.theme = theme; b.textContent = theme === 'light' ? '🌙' : '☀️';
            try { localStorage.setItem('mc_theme', theme); } catch (e) { /* ignore */ }
        });
        vt.parentNode.insertBefore(b, vt);
    }

    // ---------- 4. sync status badge ----------
    function badge() {
        let b = $('sync-badge');
        if (!b) {
            const sub = $('app-subtitle'); const host = sub ? sub.parentNode : document.querySelector('.app-header');
            if (!host) return; b = document.createElement('span'); b.id = 'sync-badge'; b.className = 'sync-badge'; host.appendChild(b);
        }
        if (!cloud()) { b.style.display = 'none'; return; }
        b.style.display = '';
        const pend = MC.pending || 0;
        if (!navigator.onLine) { b.className = 'sync-badge off'; b.textContent = '● Offline' + (pend ? ' · ' + pend + ' waiting' : ''); }
        else if (pend > 0) { b.className = 'sync-badge wait'; b.textContent = '● Waiting'; }
        else { b.className = 'sync-badge ok'; b.textContent = '● Synced'; }
    }
    ['online', 'offline', 'mc-sync'].forEach(ev => window.addEventListener(ev, badge));
    setInterval(badge, 4000);

    // ---------- 3. savings goals ----------
    function goals() {
        const s = S(); if (!s) return [];
        if (!s.goals) { try { s.goals = JSON.parse(localStorage.getItem('manskit_goals')) || []; } catch (e) { s.goals = []; } }
        return s.goals;
    }
    const origSave = window.saveState;
    if (typeof origSave === 'function') window.saveState = function () {
        const r = origSave.apply(this, arguments);
        try { localStorage.setItem('manskit_goals', JSON.stringify((S() || {}).goals || [])); } catch (e) { /* ignore */ }
        return r;
    };
    function ring(p, color, size) {
        const R = 26, C = 2 * Math.PI * R, d = C * Math.min(1, Math.max(0, p));
        return '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '" style="flex:none"><circle cx="32" cy="32" r="' + R + '" fill="none" stroke="#1a2145" stroke-width="7"/>' +
            '<circle cx="32" cy="32" r="' + R + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round" stroke-dasharray="' + d + ' ' + (C - d) + '" transform="rotate(-90 32 32)" style="filter:drop-shadow(0 0 4px ' + color + ')"/>' +
            '<text x="32" y="36" text-anchor="middle" fill="#e8f6ff" font-size="14" font-weight="bold">' + Math.round(p * 100) + '%</text></svg>';
    }
    const pct = g => (Number(g.target) > 0 ? Number(g.saved || 0) / Number(g.target) : 0);
    const gcolor = g => pct(g) >= 1 ? '#ffb020' : '#39ff78';
    function goalNeed(g) {
        const left = Number(g.target) - Number(g.saved || 0);
        if (left <= 0) return '🎉 Goal reached';
        const dl = daysTo(g.deadline);
        if (dl == null) return money(left) + ' to go';
        if (dl < 0) return money(left) + ' to go · deadline passed';
        const months = Math.max(1, dl / 30);
        return money(left) + ' to go · ' + dl + ' days left · about ' + money(left / months) + ' / month';
    }
    function renderGoals() {
        const list = $('goals-list'); if (!list) return;
        const gs = goals(); const manage = can('goalsManage');
        const nb = $('goal-new'); if (nb) nb.style.display = manage ? '' : 'none';
        if (!can('goalsView')) { list.innerHTML = '<p class="sub-text">You do not have access to savings goals.</p>'; return; }
        list.innerHTML = gs.length ? gs.map(g => '<div class="goal-card">' + ring(pct(g), gcolor(g), 72) + '<div class="info"><b>🎯 ' + esc(g.name) + '</b><small>' + esc(money(g.saved || 0)) + ' of ' + esc(money(g.target)) + '</small><small>' + esc(goalNeed(g)) + '</small>' +
            '<div class="btns">' + (manage ? '<button data-fa="add" data-id="' + g.id + '">+ Add money</button>' : '') + '<button data-fa="detail" data-id="' + g.id + '">Details</button></div></div></div>').join('')
            : '<p class="sub-text">No savings goals yet.' + (manage ? ' Tap “New goal” to start one.' : '') + '</p>';
    }
    function glanceGoals() {
        const host = document.querySelector('.sec-glance'); if (!host) return;
        let el = $('glance-goals'); if (!el) { el = document.createElement('div'); el.id = 'glance-goals'; host.appendChild(el); }
        const gs = goals().filter(g => pct(g) < 1).slice(0, 3);
        if (!can('goalsView') || !goals().length) { el.innerHTML = ''; return; }
        el.innerHTML = '<div class="g-title"><span>SAVINGS GOALS</span><a data-go="goals">All goals →</a></div><div class="g-tiles">' +
            (gs.length ? gs : goals().slice(0, 3)).map(g => '<div class="g-tile" data-go="goals"><div class="g-ring-mini">' + ring(pct(g), gcolor(g), 46) + '<div><small>' + esc(g.name) + '</small><b>' + esc(money(g.saved || 0)) + '</b></div></div></div>').join('') + '</div>';
    }
    function goalForm(g) {
        sheet(g ? 'Edit goal' : 'New savings goal',
            '<div class="fform"><label>Goal name</label><input id="gf-name" value="' + esc(g ? g.name : '') + '" placeholder="e.g. New delivery van">' +
            '<label>Target amount</label><input id="gf-target" type="number" inputmode="decimal" value="' + esc(g ? g.target : '') + '">' +
            '<label>Already saved</label><input id="gf-saved" type="number" inputmode="decimal" value="' + esc(g ? (g.saved || 0) : 0) + '">' +
            '<label>Deadline (optional)</label><input id="gf-dl" type="date" value="' + esc(g ? (g.deadline || '') : '') + '">' +
            '<button class="bw-btn" data-fa="save-goal" data-id="' + esc(g ? g.id : '') + '">Save goal</button><button class="bw-btn outline" data-fa="cancel">Cancel</button></div>');
    }
    function moneyForm(g) {
        sheet('Add money · ' + g.name, '<div class="fform"><label>Amount (use a minus sign to take money out)</label><input id="gm-amt" type="number" inputmode="decimal" placeholder="0.00"><label>Note (optional)</label><input id="gm-note"><button class="bw-btn" data-fa="save-money" data-id="' + g.id + '">Save</button><button class="bw-btn outline" data-fa="cancel">Cancel</button></div>');
    }
    function goalDetail(g) {
        const h = (g.history || []).slice().reverse().map(x => '<div class="due-row"><span>' + esc(niceDate(x.date) || x.date) + (x.note ? ' · ' + esc(x.note) : '') + (x.by ? ' · ' + esc(x.by) : '') + '</span><b style="color:' + (x.amount >= 0 ? '#39ff78' : '#ff5b6e') + '">' + (x.amount >= 0 ? '+' : '') + esc(money(x.amount)) + '</b></div>').join('');
        const manage = can('goalsManage');
        sheet(g.name, '<div class="g-ring-mini" style="margin-bottom:8px">' + ring(pct(g), gcolor(g), 84) + '<div><b>' + esc(money(g.saved || 0)) + ' / ' + esc(money(g.target)) + '</b><small class="sub-text" style="display:block">' + esc(goalNeed(g)) + (g.deadline ? '<br>Deadline: ' + esc(niceDate(g.deadline)) : '') + '</small></div></div>' +
            (manage ? '<div style="display:flex;gap:8px;margin:8px 0"><button class="fbtn" data-fa="edit" data-id="' + g.id + '">✏️ Edit</button><button class="fbtn bad" data-fa="del-goal" data-id="' + g.id + '">Delete (moves to Trash)</button></div>' : '') +
            '<div class="sub-text" style="margin:8px 0 2px">History</div>' + (h || '<p class="sub-text">No additions yet.</p>'));
    }

    // ---------- 2. due reminders ----------
    const lead = f => f === 'weekly' ? 2 : 7;
    const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    function occ(r, k) {
        const s = new Date(r.date + 'T00:00:00');
        if (r.freq === 'weekly') return ymd(new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7 * k));
        if (r.freq === 'once') return r.date;
        const m = s.getMonth() + k * (r.freq === 'yearly' ? 12 : 1), last = new Date(s.getFullYear(), m + 1, 0);
        return ymd(new Date(last.getFullYear(), last.getMonth(), Math.min(Number(r.day) || s.getDate(), last.getDate())));
    }
    // the date to remind about now, or null when there is nothing to show
    function current(r, history, since) {
        if (!r || !r.date) return null;
        const paid = k => {
            const D = occ(r, k); if (r.ack && r.ack >= D) return true;
            const from = Date.parse(D + 'T00:00:00') - lead(r.freq) * 864e5, to = r.freq === 'once' ? Infinity : Date.parse(occ(r, k + 1) + 'T00:00:00') - lead(r.freq) * 864e5;
            return (history || []).some(h => { if (!(h.type === 'deposit' || (!h.type && Number(h.amount) > 0 && h.note !== 'Starting amount'))) return false; const t = Date.parse(String(h.iso || h.date).slice(0, 10) + 'T00:00:00'); return t >= from && t < to; });
        };
        if (r.freq === 'once') return paid(0) ? null : r.date;
        let k = 0; while (k < 3000 && (occ(r, k) < isoToday() || (since && occ(r, k) < since))) k++;
        if (k > 0 && !(since && occ(r, k - 1) < since) && daysTo(occ(r, k)) > lead(r.freq) && !paid(k - 1)) return occ(r, k - 1);
        return paid(k) ? occ(r, k + 1) : occ(r, k);
    }
    // older fund reminders only saved a day of the month
    function fundRem(w) {
        const r = w.reminder; if (!r) return null; if (r.date) return r;
        if (!(Number(r.day) > 0)) return null;
        const b = new Date((w.dateAdded || isoToday()).slice(0, 10) + 'T00:00:00');
        return { date: occ({ date: ymd(new Date(b.getFullYear(), b.getMonth(), 1)), day: r.day, freq: 'monthly' }, 0), day: r.day, freq: 'monthly', amount: r.amount, ack: r.ack };
    }
    function target(kind, id) {
        const s = S(); return ((kind === 'loan' ? s.loans : kind === 'goal' ? goals() : s.wealth) || []).find(x => String(x.id) === String(id));
    }
    const loanRem = l => l.dueDate ? { date: l.dueDate, freq: l.repeat || 'once', ack: l.remindAck, amount: l.remindAmount } : null;
    function dueItems(window_) {
        const s = S(); if (!s) return [];
        const out = [];
        const add = (r, o, history, since) => { const date = current(r, history, since), d = date ? daysTo(date) : null; if (d != null && d <= (window_ || lead(r.freq))) out.push(Object.assign({ d, date, freq: r.freq }, o)); };
        (s.recurringRules || []).forEach(r => { const d = daysTo(r.nextDueDate); if (d != null && d <= (window_ || 7)) out.push({ d, kind: 'bill', name: r.note || r.category || 'Recurring bill', amount: r.amount, type: r.type, date: r.nextDueDate }); });
        (s.loans || []).forEach(l => { const r = loanRem(l); if (r) add(r, { kind: 'loan', id: l.id, name: l.name, amount: r.amount || (l.amount !== undefined ? l.amount : l.originalAmount), type: l.type }); });
        (s.wealth || []).forEach(w => {
            const fund = w.kind === 'fund', r = fund ? fundRem(w) : w.reminder; if (!r) return;
            add(r, { kind: fund ? 'fund' : 'asset', id: w.id, fundId: w.id, name: w.name, amount: r.amount }, fund ? w.history : [], w.reminder.date ? '' : w.dateAdded);
        });
        goals().forEach(g => { if (g.reminder) add(g.reminder, { kind: 'goal', id: g.id, name: g.name, amount: g.reminder.amount }, g.history); });
        return out.sort((a, b) => a.d - b.d);
    }
    const options = (list, sel) => list.map(f => '<option value="' + f + '"' + (f === sel ? ' selected' : '') + '>' + f[0].toUpperCase() + f.slice(1) + '</option>').join('');
    function remForm(kind, x) {
        const r = (kind === 'loan' ? loanRem(x) : x.kind === 'fund' ? fundRem(x) : x.reminder) || {}, at = ' data-kind="' + kind + '" data-id="' + x.id + '"';
        sheet('Reminder · ' + x.name, '<div class="fform"><label>Amount (optional, only shown)</label><input id="rm-amt" type="number" inputmode="decimal" value="' + esc(r.amount || '') + '"><label>First date</label><input id="rm-date" type="date" value="' + esc(r.date || '') + '"><label>Repeat</label><select id="rm-freq">' + options(kind === 'loan' ? ['once', 'weekly', 'monthly', 'yearly'] : ['weekly', 'monthly', 'yearly', 'once'], r.freq || (kind === 'loan' ? 'once' : 'monthly')) + '</select><button class="bw-btn" data-fa="save-rem"' + at + '>Save</button>' + (r.date ? '<button class="bw-btn outline" data-fa="clear-rem"' + at + '>Remove reminder</button>' : '') + '<button class="bw-btn outline" data-fa="cancel">Cancel</button></div>');
    }
    function remButton(after, kind, x) {
        const r = x.reminder, b = document.createElement('button');
        b.className = 'fbtn'; b.style.margin = '6px 0 0'; b.dataset.fa = 'rem'; b.dataset.kind = kind; b.dataset.id = x.id;
        const nx = x.kind === 'fund' ? window.MCRem.fundNext(x) : current(r, x.history); b.textContent = r ? '⏰ ' + niceDate(nx || r.date) : '⏰';
        after.parentNode.appendChild(b);
    }
    function decorateReminders() {
        document.querySelectorAll('#goals-list [data-fa="detail"]').forEach(el => { const g = target('goal', el.dataset.id); if (g && can('goalsManage') && !el.parentNode.querySelector('[data-fa="rem"]')) remButton(el, 'goal', g); });
        document.querySelectorAll('#full-wealth-list .update-wealth-btn').forEach(el => { const w = target('asset', el.dataset.id), row = el.closest('.list-item'); if (!w || !row || row.querySelector('[data-fa="rem"]')) return; if (w.kind !== 'fund') { remButton(row.appendChild(document.createElement('span')), 'asset', w); return; } const hs = row.querySelector('.hs'); const bar = hs && hs.lastElementChild; if (bar && bar.lastElementChild) remButton(bar.lastElementChild, 'asset', w); });
    }
    window.MCRem = { fundRem, fundNext: w => { const r = fundRem(w); return (r && (current(r, w.history, w.reminder.date ? '' : w.dateAdded) || r.date)) || ''; } };
    const dueText = d => d < 0 ? 'Overdue by ' + (-d) + (d === -1 ? ' day' : ' days') : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : 'Due in ' + d + ' days';
    const dueLine = it => it.kind === 'fund' ? '📈 Deposit to ' + it.name : (it.kind === 'loan' ? (it.type === 'given' ? '💸 Collect from ' : '🏦 Pay to ') : it.kind === 'goal' ? '🎯 Save for ' : it.kind === 'asset' ? '💰 ' : '🔁 ') + it.name;
    function glanceDue() {
        const host = document.querySelector('.sec-glance'); if (!host) return;
        let el = $('glance-due'); if (!el) { el = document.createElement('div'); el.id = 'glance-due'; host.insertBefore(el, host.firstChild); }
        const items = dueItems();
        if (!items.length) { el.innerHTML = '<button class="bw-btn outline" data-fa="due-list">📅 Upcoming payments</button>'; return; }
        const late = items.some(i => i.d < 0);
        el.innerHTML = '<div class="due-banner ' + (late ? 'late' : '') + '" data-fa="due-list"><b>⏰ ' + items.length + (items.length === 1 ? ' reminder' : ' reminders') + (late ? ' · overdue or due soon' : ' due soon') + '</b>' +
            items.slice(0, 2).map(i => '<small>' + esc(dueLine(i)) + ' · ' + esc(money(i.amount)) + ' · ' + esc(niceDate(i.date)) + ' · ' + esc(dueText(i.d)) + '</small>').join('') + (items.length > 2 ? '<small>+ ' + (items.length - 2) + ' more</small>' : '') + '</div>';
    }
    // opens a ready-filled Google Calendar event; the person taps Save there
    function calLink(i) {
        const d = i.date.replace(/-/g, ''), n = new Date(i.date + 'T00:00:00'); n.setDate(n.getDate() + 1);
        const day = Number(i.date.slice(8)), freq = i.kind === 'bill' ? '' : i.freq;
        let rule = { weekly: 'RRULE:FREQ=WEEKLY', monthly: 'RRULE:FREQ=MONTHLY', yearly: 'RRULE:FREQ=YEARLY' }[freq] || '';
        if (freq === 'monthly' && day > 28) rule += ';BYMONTHDAY=' + Array.from({ length: day - 27 }, (_, k) => 28 + k).join(',') + ';BYSETPOS=-1';
        return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(dueLine(i) + ' ' + money(i.amount)) + '&dates=' + d + '/' + ymd(n).replace(/-/g, '') + (rule ? '&recur=' + encodeURIComponent(rule) : '');
    }
    // every date in the next 30 days, so weekly reminders count each time
    function upcoming() {
        const out = [];
        dueItems(30).forEach(i => {
            out.push(i);
            if (i.freq !== 'weekly' || i.kind === 'bill') return;
            for (let k = 1; k < 5; k++) { const date = occ({ date: i.date, freq: 'weekly' }, k), d = daysTo(date); if (d <= 30) out.push(Object.assign({}, i, { date, d, extra: true })); }
        });
        return out.sort((a, b) => a.d - b.d);
    }
    const incoming = i => (i.kind === 'loan' && i.type === 'given') || (i.kind === 'bill' && i.type === 'income');
    function dueSheet() {
        const items = upcoming(), sum = list => list.reduce((t, i) => t + (Number(i.amount) || 0), 0);
        const pay = sum(items.filter(i => !incoming(i) && !(i.kind === 'asset' && i.freq === 'once'))), get = sum(items.filter(incoming));
        const head = items.length ? '<div class="due-row"><div>To pay</div><b>' + esc(money(pay)) + '</b></div>' + (get ? '<div class="due-row"><div>To receive</div><b>' + esc(money(get)) + '</b></div>' : '') : '';
        const row = i => '<div class="due-row ' + (i.d < 0 ? 'late' : '') + '"><div>' + esc(dueLine(i)) + '<div class="d">' + esc(dueText(i.d)) + ' · ' + esc(niceDate(i.date)) + '</div>' + (i.extra ? '' : '<a class="fbtn" style="display:inline-block;margin-top:4px;text-decoration:none" target="_blank" rel="noopener" href="' + esc(calLink(i)) + '">📅 Add to calendar</a>') + '</div><div style="text-align:right"><b>' + esc(money(i.amount)) + '</b>' + (i.extra || i.kind === 'bill' ? '' : i.kind === 'fund' ? '<br><button class="fbtn ok" style="margin-top:4px" data-hf="quick-dep" data-id="' + i.fundId + '">Record deposit</button>' : '<br><button class="fbtn" style="margin-top:4px" data-fa="paid" data-kind="' + i.kind + '" data-id="' + i.id + '" data-date="' + i.date + '">Mark as paid</button>') + '</div></div>';
        sheet('Upcoming payments (30 days)', items.length ? head + items.map(row).join('') : '<p>Nothing due in the next 30 days.</p>');
    }
    let dt = 0; new MutationObserver(() => { clearTimeout(dt); dt = setTimeout(() => { try { decorateLoans(); decorateReminders(); } catch (e) { /* not ready */ } }, 60); }).observe(document.body, { childList: true, subtree: true });
    function decorateLoans() {
        document.querySelectorAll('#full-loans-list .list-item, #dashboard-loans-list .list-item').forEach(row => {
            const hs = row.querySelector('.hs'); if (row.dataset.due || !hs) return; row.dataset.due = '1';
            const del = row.querySelector('.delete-loan-btn'); const s = S(); if (!del || !s) return;
            const l = (s.loans || []).find(x => String(x.id) === del.dataset.id); if (!l) return;
            const next = l.dueDate ? current(loanRem(l)) || l.dueDate : ''; const d = daysTo(next); const manage = can('loansManage');
            if (!manage && !l.dueDate) return;
            const b = document.createElement('button'); b.className = 'fbtn'; b.dataset.fa = 'loan-due'; b.dataset.id = l.id;
            b.textContent = l.dueDate ? '⏰ ' + niceDate(next) + (d != null && d < 0 ? ' (overdue)' : '') : '⏰';
            if (!manage) b.disabled = true;
            hs.appendChild(b);
        });
    }
    function loanDueForm(l) {
        sheet('Due date · ' + l.name, '<div class="fform"><label>When is this due?</label><input id="ld-date" type="date" value="' + esc(l.dueDate || '') + '"><button class="bw-btn" data-fa="save-due" data-id="' + l.id + '">Save</button>' + (l.dueDate ? '<button class="bw-btn outline" data-fa="clear-due" data-id="' + l.id + '">Remove due date</button>' : '') + '<button class="bw-btn outline" data-fa="cancel">Cancel</button></div>');
    }

    // ---------- 1. trash ----------
    const ICON = { transactions: '💳', accounts: '🏦', wealth: '💰', loans: '📄', recurring: '🔁', goals: '🎯', notices: '📢' };
    function trashTitle(it) {
        const d = it.data || {};
        if (it.col === 'transactions') return (d.category || d.type || 'Transaction') + ' · ' + money(d.amount) + ' · ' + (d.date || '');
        if (it.col === 'notices') return d.title || 'Notice';
        if (it.col === 'recurring') return (d.note || d.category || 'Recurring') + ' · ' + money(d.amount);
        if (it.col === 'loans') return (d.name || 'Loan') + ' · ' + money(d.amount !== undefined ? d.amount : d.originalAmount);
        return d.name || it.col;
    }
    let trashItems = [];
    function renderTrash() {
        const list = $('trash-list'); if (!list) return;
        if (!(window.MC && MC.isAdmin && MC.isAdmin())) { list.innerHTML = '<p class="sub-text">Trash is available to the admin when connected to the company books.</p>'; return; }
        list.innerHTML = trashItems.length ? trashItems.map((it, i) => '<div class="trash-row"><div>' + (ICON[it.col] || '') + ' ' + esc(trashTitle(it)) + '<small>Deleted' + (it.by ? ' by ' + esc(it.by) : '') + (it.at ? ' · ' + esc(new Date(it.at).toLocaleString('en-GB')) : '') + '</small></div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="fbtn ok" data-fa="restore" data-i="' + i + '">Restore</button><button class="fbtn bad" data-fa="purge" data-i="' + i + '">Delete forever</button></div></div>').join('') : '<p class="sub-text">Trash is empty.</p>';
    }
    function loadTrash() {
        const list = $('trash-list'); if (!list) return;
        if (!(window.MC && MC.trashList)) { renderTrash(); return; }
        list.innerHTML = '<p class="sub-text">Loading…</p>';
        MC.trashList().then(items => { trashItems = items; renderTrash(); }).catch(e => { console.error(e); list.innerHTML = '<p class="sub-text">Could not load the Trash. Check your connection.</p>'; });
    }

    // ---------- pages + More tiles ----------
    function build() {
        const more = $('page-more'); if (!more) return;
        if (!$('page-goals')) {
            const g = document.createElement('main'); g.id = 'page-goals'; g.className = 'page';
            g.innerHTML = '<div class="page-header"><h2>🎯 Savings Goals</h2><button class="back-btn" data-go="more">← More</button></div><div class="inline-actions"><button class="bw-btn" id="goal-new" data-fa="new-goal">+ New goal</button></div><div id="goals-list"></div>';
            more.parentNode.insertBefore(g, more.nextSibling);
        }
        if (!$('page-trash')) {
            const t = document.createElement('main'); t.id = 'page-trash'; t.className = 'page';
            t.innerHTML = '<div class="page-header"><h2>🗑️ Trash</h2><button class="back-btn" data-go="more">← More</button></div><p class="sub-text">Deleted entries stay here until you restore them or delete them forever.</p><div id="trash-list"></div>';
            more.parentNode.insertBefore(t, more.nextSibling);
        }
        const grid = more.querySelector('.grid-menu');
        if (grid && !$('tile-goals')) {
            const a = document.createElement('button'); a.className = 'bw-btn'; a.id = 'tile-goals'; a.dataset.go = 'goals'; a.textContent = '🎯 Savings Goals'; grid.appendChild(a);
            const b = document.createElement('button'); b.className = 'bw-btn'; b.id = 'tile-trash'; b.dataset.go = 'trash'; b.textContent = '🗑️ Trash'; grid.appendChild(b);
        }
        const tt = $('tile-trash'); if (tt) tt.style.display = (window.MC && MC.isAdmin && MC.isAdmin()) ? '' : 'none';
    }

    // ---------- clicks ----------
    document.addEventListener('click', e => {
        const el = e.target.closest('[data-fa]'); if (!el) return;
        const s = S(); if (!s) return; const act = el.dataset.fa, id = el.dataset.id;
        if (act === 'cancel') { closeSheet(); return; }
        const g = id ? goals().find(x => String(x.id) === id) : null;
        if (act === 'new-goal') { if (can('goalsManage')) goalForm(null); }
        else if (act === 'edit' && g) goalForm(g);
        else if (act === 'add' && g) moneyForm(g);
        else if (act === 'detail' && g) goalDetail(g);
        else if (act === 'save-goal') {
            const name = ($('gf-name').value || '').trim(), target = Number($('gf-target').value), saved = Number($('gf-saved').value || 0), dl = $('gf-dl').value || '';
            if (!name || !(target > 0)) { alert('Please enter a goal name and a target amount.'); return; }
            const cur = id ? goals().find(x => String(x.id) === id) : null;
            if (cur) { cur.name = name; cur.target = target; cur.saved = saved; cur.deadline = dl; }
            else goals().push({ id: Date.now(), name, target, saved, deadline: dl, history: saved ? [{ id: Date.now() + 1, date: isoToday(), amount: saved, note: 'Starting amount', by: (window.MC && MC.name) || '' }] : [] });
            saveState(); closeSheet(); refreshAll(); renderGoals();
        } else if (act === 'save-money' && g) {
            const amt = Number($('gm-amt').value); if (!amt) { alert('Enter an amount.'); return; }
            g.saved = Math.max(0, Number(g.saved || 0) + amt); g.history = (g.history || []).concat([{ id: Date.now(), date: isoToday(), amount: amt, note: ($('gm-note').value || '').trim(), by: (window.MC && MC.name) || '' }]);
            saveState(); closeSheet(); refreshAll(); renderGoals();
        } else if (act === 'del-goal' && g) {
            if (confirm('Delete this goal? The admin can restore it from Trash.')) { s.goals = goals().filter(x => x !== g); saveState(); closeSheet(); refreshAll(); renderGoals(); }
        } else if (act === 'due-list') dueSheet();
        else if (act === 'loan-due') { const l = (s.loans || []).find(x => String(x.id) === id); if (l && can('loansManage')) remForm('loan', l); }
        else if (act === 'rem') { const x = target(el.dataset.kind, id); if (x) remForm(el.dataset.kind, x); }
        else if (act === 'save-rem' || act === 'clear-rem' || act === 'paid') {
            const kind = el.dataset.kind, x = target(kind, id); if (!x || (kind === 'loan' && !can('loansManage'))) return;
            if (act === 'paid') { if (kind === 'loan') x.remindAck = el.dataset.date; else x.reminder.ack = el.dataset.date; }
            else if (act === 'clear-rem') { if (kind === 'loan') { delete x.dueDate; delete x.repeat; delete x.remindAck; delete x.remindAmount; } else delete x.reminder; }
            else {
                const date = $('rm-date').value, freq = $('rm-freq').value, amount = Number($('rm-amt').value) || 0; if (!date) { alert('Pick a date.'); return; }
                if (kind === 'loan') { x.dueDate = date; x.repeat = freq; x.remindAmount = amount; delete x.remindAck; } else x.reminder = { date, freq, amount };
            }
            saveState(); closeSheet(); refreshAll(); renderGoals(); decorateReminders(); if (act === 'paid') dueSheet();
        } else if (act === 'save-due' || act === 'clear-due') {
            const l = (s.loans || []).find(x => String(x.id) === id); if (!l) return;
            if (act === 'clear-due') delete l.dueDate; else { const v = $('ld-date').value; if (!v) { alert('Pick a date.'); return; } l.dueDate = v; }
            saveState(); closeSheet(); refreshAll();
        } else if (act === 'restore' || act === 'purge') {
            const it = trashItems[Number(el.dataset.i)]; if (!it) return;
            if (act === 'purge' && !confirm('Delete this entry forever? This cannot be undone.')) return;
            el.disabled = true;
            (act === 'restore' ? MC.trashRestore(it.col, it.id) : MC.trashPurge(it.col, it.id)).then(() => { trashItems.splice(trashItems.indexOf(it), 1); renderTrash(); }).catch(err => { console.error(err); alert('Could not do that. Check your connection and permissions.'); el.disabled = false; });
        }
    });

    function refresh() { build(); themeBtn(); badge(); glanceGoals(); glanceDue(); decorateLoans(); renderGoals(); decorateReminders(); }
    ['renderAll', 'renderLoansList', 'renderWealthList', 'showPage'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () {
            const r = o.apply(this, arguments);
            try {
                if (fn === 'showPage') { build(); if (arguments[0] === 'goals') renderGoals(); if (arguments[0] === 'trash') loadTrash(); decorateReminders(); }
                else refresh();
            } catch (e) { console.error(fn, e); }
            return r;
        };
    });
    try { refresh(); } catch (e) { /* next render completes it */ }
})();
