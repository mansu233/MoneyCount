// MoneyCount monthly summary: income, spending, saved, change vs last month, top categories.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const pad = n => String(n).padStart(2, '0'), key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
    const shift = (k, n) => { const [y, m] = k.split('-').map(Number); return key(new Date(y, m - 1 + n, 1)); };
    const label = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); };
    let ym = key(new Date());
    function calc(k) {
        let inc = 0, exp = 0, n = 0, big = null; const cat = {};
        ((S() || {}).transactions || []).forEach(t => {
            if (t.deleted) return; const d = new Date(t.date); if (isNaN(d) || key(d) !== k) return; const a = Number(t.amount) || 0;
            if (t.type === 'income') inc += a;
            else if (t.type === 'expense') { exp += a; n++; const c = t.category || 'Other'; cat[c] = (cat[c] || 0) + a; if (!big || a > big.a) big = { a, note: t.note || t.description || c }; }
        });
        return { inc, exp, n, big, cat };
    }
    const row = (a, b, c) => '<div class="due-row"><div>' + a + '</div><b' + (c ? ' style="color:' + c + '"' : '') + '>' + b + '</b></div>';
    function open() {
        if (!window.mcOpenSheet || !S()) return;
        const m = calc(ym), p = calc(shift(ym, -1)), saved = m.inc - m.exp, now = key(new Date());
        const rate = m.inc > 0 ? Math.round(saved / m.inc * 100) + '% of income' : '';
        const chg = p.exp > 0 ? (m.exp >= p.exp ? '▲ ' : '▼ ') + Math.abs(Math.round((m.exp - p.exp) / p.exp * 100)) + '% vs ' + label(shift(ym, -1)) : 'No spending last month';
        const cats = Object.entries(m.cat).sort((a, b) => b[1] - a[1]).slice(0, 5);
        let h = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px"><button class="fbtn" data-ms="prev">◀</button><b>' + esc(label(ym)) + '</b><button class="fbtn" data-ms="next"' + (ym >= now ? ' disabled style="opacity:.4"' : '') + '>▶</button></div>';
        h += row('Income', esc(money(m.inc)), '#39ff78') + row('Spent', esc(money(m.exp)), '#ff5c7a') + row('Saved' + (rate ? ' <small>(' + rate + ')</small>' : ''), esc(money(saved)), saved >= 0 ? '#00e5ff' : '#ff5c7a');
        h += '<div class="sub-text" style="margin:8px 0">Spending: ' + esc(chg) + ' · ' + m.n + ' expense' + (m.n === 1 ? '' : 's') + (m.big ? ' · biggest ' + esc(money(m.big.a)) + ' (' + esc(m.big.note) + ')' : '') + '</div>';
        h += cats.length ? '<b>Top categories</b>' + cats.map(([c, v]) => '<div style="margin:6px 0"><div style="display:flex;justify-content:space-between"><span>' + esc(c) + '</span><span>' + esc(money(v)) + ' · ' + Math.round(v / m.exp * 100) + '%</span></div><div style="height:6px;border-radius:3px;background:#1a2145"><div style="height:6px;border-radius:3px;background:#00e5ff;width:' + Math.round(v / m.exp * 100) + '%"></div></div></div>').join('') : '<p class="sub-text">No expenses recorded this month.</p>';
        mcOpenSheet('Monthly summary', h);
    }
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('[data-ms]'); if (!b) return;
        if (b.dataset.ms === 'open') ym = key(new Date()); else if (b.dataset.ms === 'prev') ym = shift(ym, -1); else if (b.dataset.ms === 'next' && ym < key(new Date())) ym = shift(ym, 1);
        open();
    });
    function addButton() {
        const g = document.getElementById('glance-year'); if (!g || document.getElementById('mc-msbtn')) return;
        if (typeof can === 'function' && !can('reportsView')) return;
        const b = document.createElement('button'); b.id = 'mc-msbtn'; b.className = 'bw-btn outline'; b.dataset.ms = 'open'; b.textContent = '📊 Monthly summary';
        g.parentNode.insertBefore(b, g.nextSibling);
    }
    new MutationObserver(addButton).observe(document.body, { childList: true, subtree: true }); addButton();
})();
