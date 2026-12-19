// MoneyCount full history for Loans and Wealth & Assets:
// Original / Paid / Remaining summaries, a timeline with a running balance, and proper forms
// (date picker) in place of the old pop-up boxes.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const can = k => !window.MC || !MC.can || MC.can(k);
    const iso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const nice = v => { try { if (typeof formatDateNice === 'function') return formatDateNice(v); } catch (e) { /* ignore */ } const d = new Date(v + 'T00:00:00'); return isNaN(d) ? v : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
    const who = () => (window.MC && MC.name) || '';
    const r2 = n => Math.round(Number(n) * 100) / 100;
    const sheet = (t, h) => window.mcOpenSheet && mcOpenSheet(t, h);
    const closeSheet = () => window.mcCloseSheet && mcCloseSheet();
    const redraw = () => { if (typeof renderAll === 'function') renderAll(); };
    const findLoan = id => (S().loans || []).find(l => String(l.id) === String(id));
    const findAsset = id => (S().wealth || []).find(w => String(w.id) === String(id));
    const OUT = 'color:#ff5b6e', IN = 'color:#39ff78';
    const shareBtn = (k, id) => (window.mcCanShare && mcCanShare()) ? '<button class="fbtn" style="margin:0 0 8px" data-sh="' + k + '" data-id="' + id + '">📤 Share as text</button> ' : '';

    // ---------- loans ----------
    function loanStats(l) {
        const orig = Number(l.originalAmount !== undefined ? l.originalAmount : l.amount);
        let paid = 0, interest = 0;
        (l.history || []).forEach(h => { if (h.kind === 'interest') interest += Number(h.amount); else paid += Number(h.amount); });
        return { orig, paid: r2(paid), interest: r2(interest), rem: Number(l.amount !== undefined ? l.amount : orig) };
    }
    function loanRows(l) {
        const st = loanStats(l); let bal = st.orig;
        const rows = [{ date: l.dateAdded ? nice(l.dateAdded) : '', label: l.type === 'taken' ? 'Loan taken' : 'Loan given', amt: st.orig, sign: '', bal: r2(bal), kind: 'open' }];
        (l.history || []).forEach(h => {
            const it = h.kind === 'interest'; bal += it ? Number(h.amount) : -Number(h.amount);
            rows.push({ id: h.id, date: h.date, label: it ? 'Interest added' : (l.type === 'taken' ? 'Payment made' : 'Payment received'), note: h.note, by: h.by, amt: h.amount, sign: it ? '+' : '−', bal: r2(bal), kind: it ? 'interest' : 'payment' });
        });
        return rows;
    }
    function loanPanel(l) {
        const st = loanStats(l), manage = can('loansManage');
        const pct = Math.min(100, Math.round(st.paid / Math.max(1, st.orig + st.interest) * 100));
        const rows = loanRows(l).map(r => '<div class="due-row"><div><b>' + esc(r.label) + '</b><div class="sub-text" style="font-size:.78rem">' + esc(r.date) + (r.note && r.kind !== 'open' ? ' · ' + esc(r.note) : '') + (r.by ? ' · ' + esc(r.by) : '') + '</div></div>' +
            '<div style="text-align:right"><b style="' + (r.kind === 'open' ? '' : r.kind === 'interest' ? OUT : IN) + '">' + (r.sign ? r.sign : '') + esc(money(r.amt)) + '</b><div class="sub-text" style="font-size:.75rem">Balance ' + esc(money(r.bal)) + '</div>' +
            (manage && r.kind !== 'open' ? '<button class="fbtn" style="margin:4px 4px 0 0" data-hf="edit-lentry" data-id="' + l.id + '" data-eid="' + r.id + '">✏️</button><button class="fbtn bad" style="margin-top:4px" data-hf="del-loan" data-id="' + l.id + '" data-eid="' + r.id + '">✕</button>' : '') + '</div></div>').join('');
        sheet(l.name + ' · ' + (l.type === 'taken' ? 'Loan taken' : 'Loan given'),
            '<div class="hf-sum"><div><small>Original</small><b>' + esc(money(st.orig)) + '</b></div><div><small>Paid</small><b style="' + IN + '">' + esc(money(st.paid)) + '</b></div><div><small>Remaining</small><b style="color:#00e5ff">' + esc(money(st.rem)) + '</b></div></div>' +
            '<div class="hs-bar"><i style="width:' + pct + '%"></i></div><div class="sub-text" style="margin-bottom:8px">' + pct + '% paid' + (st.interest ? ' · interest added ' + esc(money(st.interest)) : '') + (l.interestRate ? ' · ' + esc(l.interestRate) + '% per year' : '') + (l.dueDate ? ' · due ' + esc(nice(l.dueDate)) : '') + '</div>' +
            shareBtn('loan', l.id) + (manage ? '<button class="fbtn" style="margin:0 0 8px" data-hf="edit-loan" data-id="' + l.id + '">✏️ Edit loan</button> ' : '') + (manage && st.rem > 0 ? '<button class="bw-btn" data-hf="pay" data-id="' + l.id + '">+ Add payment</button>' : '') + rows);
    }
    function payForm(l) {
        const st = loanStats(l);
        sheet('Add payment · ' + l.name, '<div class="fform"><div class="sub-text">Remaining balance: <b>' + esc(money(st.rem)) + '</b></div>' +
            '<label>Amount</label><input id="hp-amt" type="number" inputmode="decimal" placeholder="0.00">' +
            '<label>Date</label><input id="hp-date" type="date" value="' + iso() + '">' +
            '<label>Note (optional)</label><input id="hp-note" placeholder="e.g. Cash, Bank transfer, Monthly EMI">' +
            '<button class="bw-btn" data-hf="save-pay" data-id="' + l.id + '">Save payment</button><button class="bw-btn outline" data-hf="back-loan" data-id="' + l.id + '">Cancel</button></div>');
    }

    // ---------- wealth ----------
    function wealthStats(w) {
        const ch = (w.history || []).reduce((s, h) => s + Number(h.amount || 0), 0), cur = Number(w.value || 0), open = r2(cur - ch);
        return { open, cur, ch: r2(ch), pct: open ? ch / open * 100 : null };
    }
    function wealthRows(w) {
        const st = wealthStats(w); let val = st.open;
        const rows = [{ date: w.dateAdded ? nice(w.dateAdded) : '', label: 'Opening value', amt: st.open, val: r2(val), kind: 'open' }];
        (w.history || []).forEach(h => { val += Number(h.amount || 0); rows.push({ id: h.id, date: h.date, label: Number(h.amount) >= 0 ? 'Value increased' : 'Value decreased', note: h.note, by: h.by, amt: Number(h.amount), val: r2(val), kind: 'change' }); });
        return rows;
    }
    function spark(vals) {
        if (vals.length < 2) return '';
        const W = 300, H = 70, mn = Math.min(...vals), mx = Math.max(...vals), span = mx - mn || 1;
        const pts = vals.map((v, i) => [Math.round(i / (vals.length - 1) * (W - 20) + 10), Math.round(H - 10 - (v - mn) / span * (H - 20))]);
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="filter:drop-shadow(0 0 4px #00e5ff88);margin:6px 0"><polyline fill="none" stroke="#00e5ff" stroke-width="2.5" stroke-linejoin="round" points="' + pts.map(p => p.join(',')).join(' ') + '"/>' +
            pts.map(p => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3" fill="#39ff78"/>').join('') + '</svg>';
    }
    function wealthPanel(w) {
        const st = wealthStats(w), manage = can('wealthManage'), rs = wealthRows(w);
        const rows = rs.map(r => '<div class="due-row"><div><b>' + esc(r.label) + '</b><div class="sub-text" style="font-size:.78rem">' + esc(r.date) + (r.note ? ' · ' + esc(r.note) : '') + (r.by ? ' · ' + esc(r.by) : '') + '</div></div>' +
            '<div style="text-align:right"><b style="' + (r.kind === 'open' ? '' : r.amt >= 0 ? IN : OUT) + '">' + (r.kind === 'open' ? '' : r.amt >= 0 ? '+' : '−') + esc(money(Math.abs(r.amt))) + '</b><div class="sub-text" style="font-size:.75rem">Value ' + esc(money(r.val)) + '</div>' +
            (manage && r.kind !== 'open' ? '<button class="fbtn" style="margin:4px 4px 0 0" data-hf="edit-aentry" data-id="' + w.id + '" data-eid="' + r.id + '">✏️</button><button class="fbtn bad" style="margin-top:4px" data-hf="del-asset" data-id="' + w.id + '" data-eid="' + r.id + '">✕</button>' : '') + '</div></div>').join('');
        const chTxt = (st.ch >= 0 ? '+' : '−') + money(Math.abs(st.ch)) + (st.pct != null ? ' (' + (st.ch >= 0 ? '+' : '−') + Math.abs(st.pct).toFixed(1) + '%)' : '');
        sheet(w.name + ' · Asset',
            '<div class="hf-sum"><div><small>Opening</small><b>' + esc(money(st.open)) + '</b></div><div><small>Current</small><b style="color:#00e5ff">' + esc(money(st.cur)) + '</b></div><div><small>Change</small><b style="' + (st.ch >= 0 ? IN : OUT) + '">' + esc(chTxt) + '</b></div></div>' +
            spark(rs.map(r => r.val)) + shareBtn('asset', w.id) + (manage ? '<button class="fbtn" style="margin:0 0 8px" data-hf="edit-asset" data-id="' + w.id + '">✏️ Edit asset</button> ' : '') + (manage ? '<button class="bw-btn" data-hf="upd" data-id="' + w.id + '">+ Update value</button>' : '') + rows);
    }
    function updForm(w) {
        sheet('Update value · ' + w.name, '<div class="fform"><div class="sub-text">Current value: <b>' + esc(money(w.value)) + '</b></div>' +
            '<label>What happened?</label><select id="hw-dir" style="width:100%;padding:10px;font-family:inherit"><option value="1">Value increased (+)</option><option value="-1">Value decreased (−)</option></select>' +
            '<label>Amount</label><input id="hw-amt" type="number" inputmode="decimal" placeholder="0.00">' +
            '<label>Date</label><input id="hw-date" type="date" value="' + iso() + '">' +
            '<label>Note (optional)</label><input id="hw-note" placeholder="e.g. Valuation appreciation, Deposit, Dividend">' +
            '<button class="bw-btn" data-hf="save-upd" data-id="' + w.id + '">Save update</button><button class="bw-btn outline" data-hf="back-asset" data-id="' + w.id + '">Cancel</button></div>');
    }

    // ---------- take over the old pop-up buttons ----------
    document.addEventListener('click', e => {
        const t = e.target; if (!t || !t.classList || !S()) return;
        if (t.classList.contains('pay-loan-btn')) {
            e.stopPropagation(); e.preventDefault();
            const l = findLoan(t.dataset.id); if (!l) return;
            if (!can('loansManage')) { alert('You do not have permission to add loan payments.'); return; }
            payForm(l);
        } else if (t.classList.contains('update-wealth-btn')) {
            e.stopPropagation(); e.preventDefault();
            const w = findAsset(t.dataset.id); if (!w) return;
            if (!can('wealthManage')) { alert('You do not have permission to update assets.'); return; }
            updForm(w);
        }
    }, true);

    // ---------- panel actions ----------
    document.addEventListener('click', e => {
        const el = e.target.closest('[data-hf]'); if (!el || !S()) return;
        const act = el.dataset.hf, id = el.dataset.id, s = S();
        if (act === 'loan') { const l = findLoan(id); if (l) loanPanel(l); }
        else if (act === 'asset') { const w = findAsset(id); if (w) wealthPanel(w); }
        else if (act === 'back-loan') { const l = findLoan(id); if (l) loanPanel(l); else closeSheet(); }
        else if (act === 'back-asset') { const w = findAsset(id); if (w) wealthPanel(w); else closeSheet(); }
        else if (act === 'pay') { const l = findLoan(id); if (l) payForm(l); }
        else if (act === 'upd') { const w = findAsset(id); if (w) updForm(w); }
        else if (act === 'save-pay') {
            const l = findLoan(id); if (!l) return; const st = loanStats(l), amt = Number($('hp-amt').value);
            if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            if (amt > st.rem + 0.001) { alert('Payment amount cannot exceed the remaining loan balance.'); return; }
            const d = $('hp-date').value || iso();
            if (!l.history) l.history = [];
            l.history.push({ id: Date.now(), amount: amt, date: nice(d), iso: d, note: ($('hp-note').value || '').trim() || 'Payment', kind: 'payment', by: who() });
            l.amount = r2(st.rem - amt); saveState(); redraw(); loanPanel(l);
        } else if (act === 'save-upd') {
            const w = findAsset(id); if (!w) return; const amt = Number($('hw-amt').value);
            if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            const ch = amt * Number($('hw-dir').value), d = $('hw-date').value || iso();
            if (!w.history) w.history = [];
            w.history.push({ id: Date.now(), amount: ch, date: nice(d), iso: d, note: ($('hw-note').value || '').trim() || 'Asset Update', by: who() });
            w.value = r2(Number(w.value || 0) + ch); saveState(); redraw(); wealthPanel(w);
        } else if (act === 'edit-loan') { const l = findLoan(id); if (l && can('loansManage')) editLoanForm(l);
        } else if (act === 'edit-asset') { const w = findAsset(id); if (w && can('wealthManage')) editAssetForm(w);
        } else if (act === 'edit-lentry') { const l = findLoan(id), h = l && entryOf(l, el.dataset.eid); if (h && can('loansManage')) editLoanEntryForm(l, h);
        } else if (act === 'edit-aentry') { const w = findAsset(id), h = w && entryOf(w, el.dataset.eid); if (h && can('wealthManage')) editAssetEntryForm(w, h);
        } else if (act === 'save-loan') {
            const l = findLoan(id); if (!l || !can('loansManage')) return; const st = loanStats(l);
            const name = ($('el-name').value || '').trim(), amt = Number($('el-amt').value);
            if (!name || !(amt > 0)) { alert('Please enter a name and a valid original amount.'); return; }
            const rem = r2(amt + st.interest - st.paid);
            if (rem < 0) { alert('The original amount is too low: the payments already made are more than this.'); return; }
            l.name = name; l.type = $('el-type').value; l.originalAmount = amt; l.amount = rem; l.interestRate = Number($('el-rate').value) || 0;
            l.dateAdded = $('el-date').value || l.dateAdded; if ($('el-due').value) l.dueDate = $('el-due').value; else delete l.dueDate;
            saveState(); redraw(); loanPanel(l);
        } else if (act === 'save-asset') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const st = wealthStats(w);
            const name = ($('ea-name').value || '').trim(), open = Number($('ea-open').value);
            if (!name || !(open > 0)) { alert('Please enter a name and a valid opening value.'); return; }
            w.name = name; w.value = r2(open + st.ch); w.dateAdded = $('ea-date').value || w.dateAdded;
            saveState(); redraw(); wealthPanel(w);
        } else if (act === 'save-lentry') {
            const l = findLoan(id), h = l && entryOf(l, el.dataset.eid); if (!h || !can('loansManage')) return;
            const amt = Number($('ee-amt').value); if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            const it = h.kind === 'interest', delta = it ? amt - Number(h.amount) : Number(h.amount) - amt, rem = r2(Number(l.amount || 0) + delta);
            if (rem < 0) { alert('That would make the remaining balance negative.'); return; }
            const d = $('ee-date').value || iso(); h.amount = amt; h.date = nice(d); h.iso = d; h.note = ($('ee-note').value || '').trim(); l.amount = rem;
            saveState(); redraw(); loanPanel(l);
        } else if (act === 'save-aentry') {
            const w = findAsset(id), h = w && entryOf(w, el.dataset.eid); if (!h || !can('wealthManage')) return;
            const amt = Number($('ee-amt').value); if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            const nch = amt * Number($('ee-dir').value), d = $('ee-date').value || iso();
            w.value = r2(Number(w.value || 0) + nch - Number(h.amount || 0)); h.amount = nch; h.date = nice(d); h.iso = d; h.note = ($('ee-note').value || '').trim() || 'Asset Update';
            saveState(); redraw(); wealthPanel(w);
        } else if (act === 'del-loan') {
            const l = findLoan(id); if (!l || !can('loansManage')) return; const i = (l.history || []).findIndex(h => String(h.id) === el.dataset.eid); if (i < 0) return;
            const h = l.history[i], it = h.kind === 'interest';
            if (!confirm(it ? 'Delete this interest of ' + money(h.amount) + '? It will be subtracted from the remaining balance.' : 'Delete the payment of ' + money(h.amount) + '? It will be added back to the remaining balance.')) return;
            l.amount = r2(Number(l.amount || 0) + (it ? -Number(h.amount) : Number(h.amount))); l.history.splice(i, 1); saveState(); redraw(); loanPanel(l);
        } else if (act === 'del-asset') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const i = (w.history || []).findIndex(h => String(h.id) === el.dataset.eid); if (i < 0) return;
            const h = w.history[i];
            if (!confirm('Delete this record of ' + money(h.amount) + '? It will reverse its effect on the asset value.')) return;
            w.value = r2(Number(w.value || 0) - Number(h.amount)); w.history.splice(i, 1); saveState(); redraw(); wealthPanel(w);
        }
    });

    // ---------- summaries on the cards ----------
    function decorate() {
        const s = S(); if (!s) return;
        document.querySelectorAll('#full-loans-list .list-item, #dashboard-loans-list .list-item').forEach(row => {
            if (row.dataset.hs) return;
            const b = row.querySelector('.delete-loan-btn'); const l = b && findLoan(b.dataset.id); const head = row.querySelector(':scope > div'); if (!l || !head) return;
            row.dataset.hs = '1'; const st = loanStats(l), pct = Math.min(100, Math.round(st.paid / Math.max(1, st.orig + st.interest) * 100));
            const d = document.createElement('div'); d.className = 'hs';
            d.innerHTML = 'Original <b>' + esc(money(st.orig)) + '</b> · Paid <b style="' + IN + '">' + esc(money(st.paid)) + '</b> · Remaining <b style="color:#00e5ff">' + esc(money(st.rem)) + '</b><div class="hs-bar"><i style="width:' + pct + '%"></i></div>' +
                '<button class="fbtn" data-hf="loan" data-id="' + l.id + '">Full history (' + (1 + (l.history || []).length) + ')</button> ' + (can('loansManage') ? '<button class="fbtn" data-hf="edit-loan" data-id="' + l.id + '">✏️ Edit</button>' : '');
            head.insertAdjacentElement('afterend', d);
        });
        document.querySelectorAll('#full-wealth-list .list-item, #dashboard-wealth-list .list-item').forEach(row => {
            if (row.dataset.hs) return;
            const b = row.querySelector('.update-wealth-btn'); const w = b && findAsset(b.dataset.id); const head = row.querySelector('div'); if (!w || !head) return;
            row.dataset.hs = '1'; const st = wealthStats(w);
            const d = document.createElement('div'); d.className = 'hs';
            d.innerHTML = 'Opening <b>' + esc(money(st.open)) + '</b> · Current <b style="color:#00e5ff">' + esc(money(st.cur)) + '</b> · Change <b style="' + (st.ch >= 0 ? IN : OUT) + '">' + (st.ch >= 0 ? '+' : '−') + esc(money(Math.abs(st.ch))) + (st.pct != null ? ' (' + Math.abs(st.pct).toFixed(1) + '%)' : '') + '</b>' +
                '<br><button class="fbtn" data-hf="asset" data-id="' + w.id + '">Full history (' + (1 + (w.history || []).length) + ')</button> ' + (can('wealthManage') ? '<button class="fbtn" data-hf="edit-asset" data-id="' + w.id + '">✏️ Edit</button>' : '');
            head.parentNode.insertBefore(d, head.nextSibling);
        });
    }
    ['renderLoansList', 'renderWealthList'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () { const r = o.apply(this, arguments); try { decorate(); } catch (e) { console.error(fn, e); } return r; };
    });

    // ---------- edit forms ----------
    const toIso = v => { if (/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return v; const d = new Date(v); return isNaN(d) ? iso() : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const cancelBtn = (back, id) => '<button class="bw-btn outline" data-hf="' + back + '" data-id="' + id + '">Cancel</button>';
    function editLoanForm(l) {
        const st = loanStats(l);
        sheet('Edit loan · ' + l.name, '<div class="fform"><label>Name / person</label><input id="el-name" value="' + esc(l.name) + '">' +
            '<label>Type</label><select id="el-type" style="width:100%;padding:10px;font-family:inherit"><option value="taken"' + (l.type === 'taken' ? ' selected' : '') + '>Loan taken (I owe)</option><option value="given"' + (l.type === 'given' ? ' selected' : '') + '>Loan given (owed to me)</option></select>' +
            '<label>Original amount</label><input id="el-amt" type="number" inputmode="decimal" value="' + esc(st.orig) + '">' +
            '<label>Annual interest % (0 = none; only affects future months)</label><input id="el-rate" type="number" inputmode="decimal" step="0.01" value="' + esc(l.interestRate || 0) + '">' +
            '<label>Start date</label><input id="el-date" type="date" value="' + esc(l.dateAdded || iso()) + '">' +
            '<label>Due date (optional)</label><input id="el-due" type="date" value="' + esc(l.dueDate || '') + '">' +
            '<button class="bw-btn" data-hf="save-loan" data-id="' + l.id + '">Save changes</button>' + cancelBtn('back-loan', l.id) + '</div>');
    }
    function editAssetForm(w) {
        const st = wealthStats(w);
        sheet('Edit asset · ' + w.name, '<div class="fform"><label>Name</label><input id="ea-name" value="' + esc(w.name) + '">' +
            '<label>Opening value (the current value follows: opening + all changes)</label><input id="ea-open" type="number" inputmode="decimal" value="' + esc(st.open) + '">' +
            '<label>Start date</label><input id="ea-date" type="date" value="' + esc(w.dateAdded || iso()) + '">' +
            '<button class="bw-btn" data-hf="save-asset" data-id="' + w.id + '">Save changes</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function editLoanEntryForm(l, h) {
        const it = h.kind === 'interest';
        sheet('Edit ' + (it ? 'interest' : 'payment') + ' · ' + l.name, '<div class="fform"><label>Amount</label><input id="ee-amt" type="number" inputmode="decimal" value="' + esc(h.amount) + '">' +
            '<label>Date</label><input id="ee-date" type="date" value="' + esc(toIso(h.iso || h.date)) + '"><label>Note</label><input id="ee-note" value="' + esc(h.note || '') + '">' +
            '<button class="bw-btn" data-hf="save-lentry" data-id="' + l.id + '" data-eid="' + h.id + '">Save changes</button>' + cancelBtn('back-loan', l.id) + '</div>');
    }
    function editAssetEntryForm(w, h) {
        const a = Number(h.amount || 0);
        sheet('Edit entry · ' + w.name, '<div class="fform"><label>What happened?</label><select id="ee-dir" style="width:100%;padding:10px;font-family:inherit"><option value="1"' + (a >= 0 ? ' selected' : '') + '>Value increased (+)</option><option value="-1"' + (a < 0 ? ' selected' : '') + '>Value decreased (−)</option></select>' +
            '<label>Amount</label><input id="ee-amt" type="number" inputmode="decimal" value="' + esc(Math.abs(a)) + '"><label>Date</label><input id="ee-date" type="date" value="' + esc(toIso(h.iso || h.date)) + '">' +
            '<label>Note</label><input id="ee-note" value="' + esc(h.note || '') + '">' +
            '<button class="bw-btn" data-hf="save-aentry" data-id="' + w.id + '" data-eid="' + h.id + '">Save changes</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    const entryOf = (item, eid) => (item.history || []).find(h => String(h.id) === String(eid));

    window.mcLoanStats = loanStats; window.mcLoanRows = loanRows; window.mcWealthStats = wealthStats; window.mcWealthRows = wealthRows;
    try { decorate(); } catch (e) { /* next render completes it */ }
})();
