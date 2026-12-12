// MoneyCount dashboard charts: this-month summary, spending donut, 6-month income vs expense bars.
// Pure inline SVG (no libraries, works offline). Hooks renderAll() so it refreshes with the app.
(function () {
    'use strict';
    const COLORS = ['#00e5ff', '#39ff78', '#ffb020', '#ff5b6e', '#b388ff', '#ff7ad9', '#8fa3c9'];
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const short = n => { n = Math.abs(n); return n >= 1e7 ? (n / 1e7).toFixed(1) + 'Cr' : n >= 1e5 ? (n / 1e5).toFixed(1) + 'L' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)); };
    const mkey = d => { const x = new Date(d); return isNaN(x) ? null : x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); };

    function allowed() { return !window.MC || !MC.can || MC.can('reportsView'); }

    function ensureBox() {
        let box = document.getElementById('mc-charts');
        if (box) return box;
        const page = document.getElementById('page-dashboard'); if (!page) return null;
        box = document.createElement('section'); box.id = 'mc-charts'; box.className = 'dashboard-section';
        page.insertBefore(box, page.firstChild);
        return box;
    }

    function donut(items, total) {
        const R = 40, C = 2 * Math.PI * R; let off = 0, segs = '';
        items.forEach((it, i) => {
            const len = C * it.value / total;
            segs += `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"/>`;
            off += len;
        });
        return `<svg viewBox="0 0 120 120" width="150" height="150" style="filter:drop-shadow(0 0 5px #00e5ff77);flex:none">
            <circle cx="60" cy="60" r="${R}" fill="none" stroke="#1a2145" stroke-width="16"/>${segs}
            <text x="60" y="57" text-anchor="middle" fill="#8fa3c9" font-size="7">SPENT</text>
            <text x="60" y="69" text-anchor="middle" fill="#e8f6ff" font-size="9" font-weight="bold">${esc(short(total))}</text></svg>`;
    }

    function bars(months) {
        const max = Math.max(1, ...months.map(m => Math.max(m.inc, m.exp)));
        const W = 300, H = 120, bw = 14, gap = (W - months.length * bw * 2) / (months.length + 1); let x = gap, out = '';
        months.forEach(m => {
            const hi = Math.round(m.inc / max * 90), he = Math.round(m.exp / max * 90);
            out += `<rect x="${x}" y="${100 - hi}" width="${bw}" height="${hi}" rx="3" fill="#39ff78"/>
                    <rect x="${x + bw + 2}" y="${100 - he}" width="${bw}" height="${he}" rx="3" fill="#ff5b6e"/>
                    <text x="${x + bw}" y="113" text-anchor="middle" fill="#8fa3c9" font-size="9">${esc(m.label)}</text>`;
            x += bw * 2 + gap;
        });
        return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="filter:drop-shadow(0 0 4px #00e5ff44)"><line x1="0" y1="100" x2="${W}" y2="100" stroke="#00e5ff44"/>${out}</svg>`;
    }

    function renderCharts() {
        const box = ensureBox(); if (!box) return;
        if (!allowed()) { box.style.display = 'none'; return; }
        box.style.display = '';
        const txs = ((typeof state !== 'undefined' && state.transactions) || []).filter(t => !t.deleted && (t.type === 'income' || t.type === 'expense'));
        const now = new Date(), months = [];
        for (let i = 5; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            months.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: d.toLocaleDateString('en-IN', { month: 'short' }), inc: 0, exp: 0 });
        }
        const cur = months[5].key, byCat = {};
        txs.forEach(t => {
            const k = mkey(t.date), m = months.find(x => x.key === k); if (!m) return;
            const a = Number(t.amount) || 0;
            if (t.type === 'income') m.inc += a; else m.exp += a;
            if (t.type === 'expense' && k === cur) byCat[t.category || 'Other'] = (byCat[t.category || 'Other'] || 0) + a;
        });
        const mm = months[5], net = mm.inc - mm.exp;
        let items = Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
        if (items.length > 6) { const rest = items.slice(5).reduce((s, x) => s + x.value, 0); items = items.slice(0, 5).concat({ name: 'Others', value: rest }); }
        const total = items.reduce((s, x) => s + x.value, 0);

        box.innerHTML = `
            <div class="section-header"><h2>THIS MONTH</h2><span>${esc(now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }))}</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;text-align:center;margin-bottom:12px">
                <div class="list-item" style="display:block"><div class="sub-text">Income</div><b style="color:#39ff78;text-shadow:0 0 6px #39ff7877">${esc(money(mm.inc))}</b></div>
                <div class="list-item" style="display:block"><div class="sub-text">Expense</div><b style="color:#ff5b6e;text-shadow:0 0 6px #ff5b6e77">${esc(money(mm.exp))}</b></div>
                <div class="list-item" style="display:block"><div class="sub-text">Net</div><b style="color:${net >= 0 ? '#00e5ff' : '#ff5b6e'};text-shadow:0 0 6px currentColor">${esc(money(net))}</b></div>
            </div>
            <div class="list-item" style="display:block">
                <div class="sub-text" style="margin-bottom:6px">Spending by category</div>
                ${total > 0 ? `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${donut(items, total)}
                    <div style="flex:1;min-width:130px;font-size:.8rem">${items.map((it, i) => `<div style="display:flex;justify-content:space-between;gap:6px;margin:3px 0"><span><span style="color:${COLORS[i % COLORS.length]}">●</span> ${esc(it.name)}</span><span>${Math.round(it.value / total * 100)}%</span></div>`).join('')}</div></div>`
                    : '<div class="sub-text">No expenses this month yet.</div>'}
            </div>
            <div class="list-item" style="display:block;margin-top:8px">
                <div class="sub-text" style="margin-bottom:4px">Last 6 months <span style="color:#39ff78">■ income</span> <span style="color:#ff5b6e">■ expense</span></div>
                ${bars(months)}
            </div>`;
    }

    const orig = window.renderAll;
    if (typeof orig === 'function') {
        window.renderAll = function () { const r = orig.apply(this, arguments); try { renderCharts(); } catch (e) { console.error(e); } return r; };
    }
    window.renderCharts = renderCharts;
    try { renderCharts(); } catch (e) { /* app not ready yet; the next renderAll will draw it */ }
})();
