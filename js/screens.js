// MoneyCount multi-screen layout: Home overview, Accounts, Transactions filters, Wealth/Loans switch,
// slide-up sheet, floating buttons and the Auto / Desktop / Mobile view switch.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const can = k => !window.MC || !MC.can || MC.can(k);
    const $ = id => document.getElementById(id);
    const pad = n => String(n).padStart(2, '0');
    const key = d => { const x = new Date(d); return isNaN(x) ? null : x.getFullYear() + '-' + pad(x.getMonth() + 1); };
    const curKey = () => key(new Date());

    // ---------- view switch: Auto / Desktop / Mobile ----------
    const MODES = ['auto', 'desktop', 'mobile'], LABEL = { auto: 'A', desktop: '🖥️', mobile: '📱' };
    let mode = 'auto'; try { mode = localStorage.getItem('mc_view') || 'auto'; } catch (e) { /* ignore */ }
    if (!MODES.includes(mode)) mode = 'auto';
    document.documentElement.dataset.view = mode;
    const vp = document.querySelector('meta[name="viewport"]');
    if (vp && mode === 'desktop' && window.screen.width < 900) vp.setAttribute('content', 'width=1100');
    function setToggle() { const b = $('view-toggle'); if (b) b.textContent = LABEL[mode]; }
    document.addEventListener('click', e => {
        if (!e.target.closest('#view-toggle')) return;
        mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
        try { localStorage.setItem('mc_view', mode); } catch (x) { /* ignore */ }
        location.reload();
    });

    // ---------- slide-up sheet ----------
    const sheet = document.createElement('div'); sheet.id = 'mc-sheet'; document.body.appendChild(sheet);
    function openSheet(title, html) {
        sheet.innerHTML = '<div class="sheet"><div class="bar"><span>' + esc(title) + '</span><button class="bw-btn" id="mc-sheet-x" style="margin:0;width:auto;padding:6px 14px">✕ Close</button></div><div class="body">' + html + '</div></div>';
        sheet.classList.add('open');
    }
    const closeSheet = () => sheet.classList.remove('open');
    window.mcOpenSheet = openSheet; window.mcCloseSheet = closeSheet;
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('#mc-sheet-x')) closeSheet(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

    // ---------- Home overview ----------
    function glance() {
        const s = S(); if (!s) return;
        const now = curKey(); let inc = 0, exp = 0;
        (s.transactions || []).forEach(t => { if (t.deleted || key(t.date) !== now) return; const a = Number(t.amount) || 0; if (t.type === 'income') inc += a; else if (t.type === 'expense') exp += a; });
        const gm = $('glance-month');
        if (gm) gm.innerHTML = can('reportsView') ? '<div class="g-title"><span>THIS MONTH</span><a data-go="insights">Insights →</a></div><div class="g-row">' +
            '<div class="g-card" data-go="insights"><small>Income</small><b style="color:#39ff78">' + esc(money(inc)) + '</b></div>' +
            '<div class="g-card" data-go="insights"><small>Expense</small><b style="color:#ff5b6e">' + esc(money(exp)) + '</b></div>' +
            '<div class="g-card" data-go="insights"><small>Net</small><b style="color:' + (inc - exp >= 0 ? '#00e5ff' : '#ff5b6e') + '">' + esc(money(inc - exp)) + '</b></div></div>' : '';
        const ga = $('glance-accounts');
        if (ga) ga.innerHTML = '<div class="g-title"><span>MONEY ACCOUNTS</span><a data-go="accounts">All accounts →</a></div><div class="g-tiles">' +
            (s.accounts || []).slice(0, 8).map(a => '<div class="g-tile" data-go="accounts"><small>' + esc(a.name) + '</small><b>' + esc(money(a.balance)) + '</b></div>').join('') + '</div>';
        let given = 0, taken = 0;
        (s.loans || []).forEach(l => { const v = Number(l.amount !== undefined ? l.amount : l.originalAmount || 0); if (l.type === 'taken') taken += v; else if (l.type === 'given') given += v; });
        const wealth = (s.wealth || []).reduce((t, w) => t + Number(w.value || 0), 0);
        const gw = $('glance-wl');
        if (gw) gw.innerHTML = '<div class="g-wl"><div class="g-card w" data-go="wealth"><small>Wealth &amp; assets</small><b>' + esc(money(wealth)) + '</b></div>' +
            '<div class="g-card l" data-go="loans"><small>Loans: given / taken</small><b><span style="color:#39ff78">' + esc(money(given)) + '</span> / <span style="color:#ff5b6e">' + esc(money(taken)) + '</span></b></div></div>';
        const tot = $('accounts-total');
        if (tot) tot.textContent = 'Total  ' + money((s.accounts || []).reduce((t, a) => t + Number(a.balance || 0), 0));
    }

    // ---------- move existing blocks to their own screens ----------
    function place() {
        const al = $('accounts-list'), ah = $('accounts-host');
        if (al && ah && al.parentNode !== ah) ah.appendChild(al);
        const ch = $('mc-charts'), ih = $('insights-host');
        if (ch && ih && ch.parentNode !== ih) ih.appendChild(ch);
        const s = S(); if (s) { s.showAll = s.showAll || {}; s.showAll.accounts = true; }
    }

    // ---------- Transactions controls ----------
    function txBar() {
        const list = $('full-tx-list'); if (!list || $('mc-txbar')) return;
        const s = S(); if (!s) return;
        if (!s.monthFilter) s.monthFilter = curKey();
        const yrs = [...new Set((s.transactions || []).map(t => new Date(t.date).getFullYear()).filter(y => !isNaN(y)))]; const cy = new Date().getFullYear(); if (!yrs.includes(cy)) yrs.push(cy); yrs.sort((a, b) => b - a);
        const opts = ['<option value="all"' + (s.monthFilter === 'all' ? ' selected' : '') + '>All time</option>'].concat(yrs.map(y => '<option value="' + y + '"' + (String(y) === s.monthFilter ? ' selected' : '') + '>' + (y === cy ? 'This year · ' + y : 'Year ' + y) + '</option>')); const d = new Date();
        for (let i = 0; i < 12; i++) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); const k = x.getFullYear() + '-' + pad(x.getMonth() + 1); opts.push('<option value="' + k + '"' + (k === s.monthFilter ? ' selected' : '') + '>' + x.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) + '</option>'); }
        const bar = document.createElement('div'); bar.id = 'mc-txbar'; bar.className = 'mc-txbar';
        bar.innerHTML = '<div class="row"><input id="tx-search" type="text" placeholder="Search notes, dates, amounts..."><select id="tx-month">' + opts.join('') + '</select></div>' +
            '<div class="mc-chips">' + [['all', 'All'], ['income', 'Income'], ['expense', 'Expense'], ['transfer', 'Transfer']].map(([k, l]) => '<button data-f="' + k + '"' + ((s.searchFilterType || 'all') === k ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>';
        list.parentNode.insertBefore(bar, list);
        const more = document.createElement('button'); more.id = 'tx-more'; more.className = 'bw-btn mc-more'; more.style.display = 'none';
        list.parentNode.insertBefore(more, list.nextSibling);
        const rerender = () => { s.txShown = 20; if (typeof renderAll === 'function') renderAll(); };
        bar.querySelector('#tx-search').addEventListener('input', e => { s.searchQuery = e.target.value; const g = $('global-search'); if (g) g.value = e.target.value; rerender(); });
        bar.querySelector('#tx-month').addEventListener('change', e => { s.monthFilter = e.target.value; rerender(); });
        bar.querySelector('.mc-chips').addEventListener('click', e => {
            const b = e.target.closest('button[data-f]'); if (!b) return;
            s.searchFilterType = b.dataset.f; const sel = $('search-filter-type'); if (sel) sel.value = b.dataset.f;
            bar.querySelectorAll('.mc-chips button').forEach(x => x.classList.toggle('on', x === b)); rerender();
        });
        more.addEventListener('click', () => { s.txShown = (s.txShown || 20) + 20; renderTransactionsList('full-tx-list', null, 'full-tx-count'); });
    }
    function dayLabel(sk) {
        const d = new Date(Number(sk)); if (isNaN(d)) return '';
        const t = new Date(); t.setHours(0, 0, 0, 0); const y = new Date(t); y.setDate(t.getDate() - 1);
        const x = new Date(d); x.setHours(0, 0, 0, 0);
        return x.getTime() === t.getTime() ? 'TODAY' : x.getTime() === y.getTime() ? 'YESTERDAY' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase();
    }
    function decorateTx() {
        const list = $('full-tx-list'), s = S(); if (!list || !s) return;
        list.querySelectorAll('.mc-dh').forEach(h => h.remove());
        let last = null;
        list.querySelectorAll('.list-item[data-sk]').forEach(row => {
            const l = dayLabel(row.dataset.sk);
            if (l !== last) { last = l; const h = document.createElement('div'); h.className = 'mc-dh'; h.textContent = l; list.insertBefore(h, row); }
        });
        const more = $('tx-more'); if (!more) return;
        const left = (s._txTotal || 0) - (s.txShown || 20);
        more.style.display = left > 0 ? '' : 'none'; more.textContent = 'Load more (' + left + ' left)';
    }

    // ---------- Wealth: collapse each asset's history ----------
    function decorateWealth() {
        document.querySelectorAll('#full-wealth-list .list-item').forEach(row => {
            if (row.dataset.hist) return; row.dataset.hist = '1';
            const h = row.querySelector('div[style*="border-left: 2px solid #ccc"]'); if (!h) return;
            h.style.display = 'none';
            const b = document.createElement('button'); b.className = 'mc-hist-btn'; b.textContent = 'History ▾';
            h.parentNode.insertBefore(b, h);
        });
    }
    document.addEventListener('click', e => {
        const hb = e.target.closest('.mc-hist-btn');
        if (hb) { const h = hb.nextElementSibling; const open = h.style.display === 'none'; h.style.display = open ? '' : 'none'; hb.textContent = open ? 'History ▴' : 'History ▾'; return; }
        const go = e.target.closest('[data-go]');
        if (go && typeof showPage === 'function') { showPage(go.dataset.go); return; }
        // account details sheet
        const row = e.target.closest('#accounts-list .list-item');
        if (row && !e.target.closest('button')) {
            const b = row.querySelector('.edit-acc-btn'); const s = S(); if (!b || !s) return;
            const acc = (s.accounts || []).find(a => String(a.id) === b.dataset.id); if (!acc) return;
            const txs = (s.transactions || []).filter(t => !t.deleted && (String(t.accountId) === String(acc.id) || String(t.fromAccountId) === String(acc.id) || String(t.toAccountId) === String(acc.id)))
                .sort((a, b2) => (new Date(b2.date) - new Date(a.date))).slice(0, 60);
            openSheet(acc.name + '  ·  ' + money(acc.balance), (window.mcCanShare && mcCanShare() ? '<button class="fbtn" style="margin-bottom:8px" data-sh="acct" data-id="' + acc.id + '">📤 Share as text</button>' : '') + (txs.length ? txs.map(t => {
                const out = t.type === 'expense' || (t.type === 'transfer' && String(t.fromAccountId) === String(acc.id));
                const col = t.type === 'transfer' ? '#00e5ff' : out ? '#ff5b6e' : '#39ff78';
                return '<div class="list-item" style="display:flex;justify-content:space-between;gap:8px;padding:10px 12px"><div><b>' + esc(t.category || (t.type === 'transfer' ? 'Transfer' : 'General')) + '</b><div class="sub-text">' + esc(t.date) + ' · ' + esc(t.note || '') + '</div></div><b style="color:' + col + '">' + (out ? '-' : '+') + esc(money(t.amount)) + '</b></div>';
            }).join('') : '<p class="sub-text">No transactions for this account yet.</p>'));
        }
    });

    // ---------- Wealth | Loans switch ----------
    function seg() {
        ['wealth', 'loans'].forEach(p => {
            const page = $('page-' + p); if (!page || page.querySelector('.mc-seg')) return;
            const d = document.createElement('div'); d.className = 'mc-seg';
            d.innerHTML = '<button data-go="wealth">💰 Wealth &amp; Assets</button><button data-go="loans">📄 Loans &amp; Debts</button>';
            const hdr = page.querySelector('.page-header'); hdr.parentNode.insertBefore(d, hdr.nextSibling);
        });
    }
    function markPage(p) {
        const top = $('fab-top'); if (top) top.style.display = 'none';
        const add = $('fab-add'); if (add) add.style.display = (p === 'dashboard' || p === 'transactions' || p === 'accounts') && can('txAdd') ? 'block' : 'none';
    }

    // ---------- floating buttons ----------
    function fabs() {
        const add = document.createElement('button'); add.id = 'fab-add'; add.className = 'mc-fab'; add.textContent = '+'; add.title = 'Add transaction';
        const top = document.createElement('button'); top.id = 'fab-top'; top.className = 'mc-fab'; top.textContent = '↑'; top.title = 'Back to top';
        document.body.appendChild(top); document.body.appendChild(add);
        add.addEventListener('click', () => { const o = document.querySelector('.sec-tx [data-modal="add-tx-modal"]'); if (o) o.click(); });
        top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
        window.addEventListener('scroll', () => { top.style.display = window.scrollY > 500 ? 'block' : 'none'; }, { passive: true });
    }

    function moreBtn() {
        if ($('more-btn')) return;
        const host = document.querySelector('.header-actions'); if (!host) return;
        const b = document.createElement('button'); b.className = 'icon-btn'; b.id = 'more-btn'; b.title = 'Menu'; b.textContent = '☰'; b.setAttribute('data-go', 'more');
        host.insertBefore(b, host.firstChild);
    }
    function quickSettings() {
        const more = $('page-more'); if (!more) return;
        let q = $('mc-qs');
        if (!q) {
            q = document.createElement('div'); q.id = 'mc-qs'; q.className = 'mc-qs';
            q.innerHTML = '<div><span>Theme (light / dark)</span><span id="qs-theme"></span></div><div><span>View: Auto / Desktop / Mobile</span><span id="qs-view"></span></div><div><span>Font</span><span><select id="qs-font"><option value="">Default</option><option value="clean">Clean</option><option value="serif">Serif</option><option value="rounded">Rounded</option></select></span></div>';
            setTimeout(() => { const f = $('qs-font'); if (!f) return; f.value = document.documentElement.dataset.font || ''; f.onchange = () => { try { localStorage.setItem('mc_font', f.value); } catch (e) { /* ignore */ } if (f.value) document.documentElement.dataset.font = f.value; else delete document.documentElement.dataset.font; }; }, 0);
            const hdr = more.querySelector('.page-header'); hdr.parentNode.insertBefore(q, hdr.nextSibling);
        }
        const vt = $('view-toggle'), th = $('theme-toggle');
        if (vt && vt.parentNode.id !== 'qs-view') $('qs-view').appendChild(vt);
        if (th && th.parentNode.id !== 'qs-theme') $('qs-theme').appendChild(th);
    }

    function glanceYear() {
        const s = S(), gm = $('glance-month'); if (!s || !gm) return;
        let el = $('glance-year'); if (!el) { el = document.createElement('div'); el.id = 'glance-year'; gm.parentNode.insertBefore(el, gm.nextSibling); }
        if (!can('reportsView')) { el.innerHTML = ''; return; }
        const cyr = new Date().getFullYear(); let yi = 0, ye = 0;
        (s.transactions || []).forEach(t => { if (t.deleted) return; const d = new Date(t.date); if (isNaN(d) || d.getFullYear() !== cyr) return; const a = Number(t.amount) || 0; if (t.type === 'income') yi += a; else if (t.type === 'expense') ye += a; });
        el.innerHTML = '<div class="g-card" data-go="insights" style="display:flex;justify-content:space-between;align-items:center;gap:8px;text-align:left;flex-wrap:wrap"><span>📅 <b>' + cyr + '</b> so far</span><span style="font-size:.8rem"><span style="color:#39ff78">↑ ' + esc(money(yi)) + '</span> &nbsp; <span style="color:#ff5b6e">↓ ' + esc(money(ye)) + '</span> &nbsp; <b style="color:' + (yi - ye >= 0 ? '#00e5ff' : '#ff5b6e') + '">= ' + esc(money(yi - ye)) + '</b></span></div>';
    }
    function refresh() { place(); glance(); glanceYear(); txBar(); decorateTx(); decorateWealth(); moreBtn(); quickSettings(); setToggle(); }

    ['renderAll', 'renderTransactionsList', 'renderWealthList', 'showPage'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () {
            const r = o.apply(this, arguments);
            try { if (fn === 'showPage') markPage(arguments[0]); else refresh(); } catch (e) { console.error(fn, e); }
            return r;
        };
    });
    fabs();
    try { refresh(); markPage('dashboard'); } catch (e) { /* next render completes it */ }
})();
