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
            '<div class="hf-sum"><div><small>Original</small><b>' + esc(money(st.orig)) + '</b></div><div><small>' + (l.type === 'given' ? 'Received' : 'Paid') + '</small><b style="' + IN + '">' + esc(money(st.paid)) + '</b></div><div><small>Remaining</small><b style="color:#00e5ff">' + esc(money(st.rem)) + '</b></div></div>' +
            '<div class="hs-bar"><i style="width:' + pct + '%"></i></div><div class="sub-text" style="margin-bottom:8px">' + pct + '% paid' + (st.interest ? ' · interest added ' + esc(money(st.interest)) : '') + (l.interestRate ? ' · ' + esc(l.interestRate) + '% per year' : '') + (l.dueDate ? ' · due ' + esc(nice(l.dueDate)) : '') + '</div>' +
            shareBtn('loan', l.id) + (manage ? '<button class="fbtn" style="margin:0 0 8px" data-hf="edit-loan" data-id="' + l.id + '">✏️ Edit loan</button> ' : '') + (manage && st.rem > 0 ? '<button class="bw-btn" data-hf="pay" data-id="' + l.id + '">' + (l.type === 'given' ? '+ Add received' : '+ Add paid') + '</button>' : '') + rows);
    }
    function payForm(l) {
        const st = loanStats(l);
        sheet((l.type === 'given' ? 'Payment received · ' : 'Payment made · ') + l.name, '<div class="fform"><div class="sub-text">Remaining balance: <b>' + esc(money(st.rem)) + '</b></div>' +
            '<label>Amount</label><input id="hp-amt" type="number" inputmode="decimal" placeholder="0.00">' +
            '<label>Date</label><input id="hp-date" type="date" value="' + iso() + '">' +
            '<label>Note (optional)</label><input id="hp-note" placeholder="e.g. Cash, Bank transfer, Monthly EMI">' +
            '<button class="bw-btn" data-hf="save-pay" data-id="' + l.id + '">' + (l.type === 'given' ? 'Save received' : 'Save payment') + '</button><button class="bw-btn outline" data-hf="back-loan" data-id="' + l.id + '">Cancel</button></div>');
    }

    // ---------- wealth ----------
    function wealthStats(w) {
        const ch = (w.history || []).reduce((s, h) => s + Number(h.amount || 0), 0), cur = Number(w.value || 0), open = r2(cur - ch);
        return { open, cur, ch: r2(ch), pct: open ? ch / open * 100 : null };
    }
    function wealthRows(w) {
        if (w.kind === 'fund') return fundRows(w);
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
        if (w.kind === 'fund') return fundPanel(w);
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
            if (w.kind === 'fund') fundActions(w); else updForm(w);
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
        } else if (act === 'fund-act') { const w = findAsset(id); if (w) fundActions(w);
        } else if (act === 'fund-dep') { const w = findAsset(id); if (w && can('wealthManage')) depForm(w);
        } else if (act === 'fund-val') { const w = findAsset(id); if (w && can('wealthManage')) valForm(w);
        } else if (act === 'fund-wd') { const w = findAsset(id); if (w && can('wealthManage')) wdForm(w);
        } else if (act === 'save-fdep') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const amt = Number($('fd-amt').value);
            if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            fundDeposit(w, amt, $('fd-date').value || iso(), ($('fd-note').value || '').trim() || 'Monthly deposit'); saveState(); redraw(); fundPanel(w);
        } else if (act === 'save-fval') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const nv = Number($('fv-amt').value);
            if (!(nv >= 0) || $('fv-amt').value === '') { alert('Please enter the current total value.'); return; }
            const ch = r2(nv - Number(w.value || 0)); if (!ch) { alert('That is the same as the current value, so nothing changed.'); return; }
            const d = $('fv-date').value || iso(); if (!w.history) w.history = [];
            w.history.push({ id: Date.now(), type: 'value', amount: ch, inv: 0, date: nice(d), iso: d, note: ($('fv-note').value || '').trim() || 'Value update', by: who() });
            w.value = r2(nv); saveState(); redraw(); fundPanel(w);
        } else if (act === 'save-fwd') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const amt = Number($('fw-amt').value), cur = Number(w.value || 0);
            if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            if (amt > cur + 0.001) { alert('You cannot withdraw more than the current value.'); return; }
            const red = cur > 0 ? r2(Number(w.invested || 0) * (amt / cur)) : 0, d = $('fw-date').value || iso(); if (!w.history) w.history = [];
            w.history.push({ id: Date.now(), type: 'withdraw', amount: -amt, inv: -red, date: nice(d), iso: d, note: ($('fw-note').value || '').trim() || 'Withdrawal', by: who() });
            lockRate(w); w.invested = r2(Number(w.invested || 0) - red); applyRate(w); saveState(); redraw(); fundPanel(w);
        } else if (act === 'quick-dep') {
            const w = findAsset(id); if (!w || !can('wealthManage') || !w.reminder) return;
            fundDeposit(w, Number(w.reminder.amount), iso(), 'Monthly deposit'); saveState(); closeSheet(); redraw(); alert('Deposit of ' + money(w.reminder.amount) + ' recorded in ' + w.name + '.');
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
            l.name = name; l.emoji = $('el-emoji').value; l.type = $('el-type').value; l.originalAmount = amt; l.amount = rem; l.interestRate = Number($('el-rate').value) || 0;
            l.dateAdded = $('el-date').value || l.dateAdded; if ($('el-due').value) l.dueDate = $('el-due').value; else delete l.dueDate;
            saveState(); redraw(); loanPanel(l);
        } else if (act === 'save-asset') {
            const w = findAsset(id); if (!w || !can('wealthManage')) return; const st = wealthStats(w);
            const name = ($('ea-name').value || '').trim(), open = Number($('ea-open').value);
            const fund = $('ea-kind').value === 'fund', rEl = $('ea-rate'), rate = Number(rEl.value);
            if (fund && (rEl.value === '' || (rEl.value !== rEl.defaultValue && !(rate >= -100 && rate <= 100)))) { alert('Please enter a return % from -100 to 100.'); return; }
            if (!name || (!fund && !(open > 0))) { alert('Please enter a name and a valid opening value.'); return; }
            w.name = name; if (!fund) w.value = r2(open + st.ch); w.dateAdded = $('ea-date').value || w.dateAdded;
            if ($('ea-kind').value === 'fund') {
                w.kind = 'fund'; w.invested = r2(Number($('ea-inv').value) || 0);
                if (rEl.value !== rEl.defaultValue) { w.rate = rate; w.rateDate = iso(); } else w.rate = Number(rEl.dataset.exact);
                applyRate(w);
                const ra = Number($('ea-ramt').value), rEl2 = $('ea-rday'), rd = rEl2.value === rEl2.defaultValue && w.reminder ? w.reminder.day : Number(rEl2.value.slice(8));
                if (ra > 0 && rd > 0) w.reminder = { amount: ra, day: rd, date: $('ea-rday').value, freq: $('ea-rfreq').value, ack: w.reminder && w.reminder.ack }; else delete w.reminder;
            } else { delete w.kind; if (w.invested !== undefined) delete w.reminder; delete w.invested; delete w.rate; delete w.rateDate; }
            saveState(); redraw(); wealthPanel(w);
        } else if (act === 'save-lentry') {
            const l = findLoan(id), h = l && entryOf(l, el.dataset.eid); if (!h || !can('loansManage')) return;
            const amt = Number($('ee-amt').value); if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            const it = h.kind === 'interest', delta = it ? amt - Number(h.amount) : Number(h.amount) - amt, rem = r2(Number(l.amount || 0) + delta);
            if (rem < 0) { alert('That would make the remaining balance negative.'); return; }
            const d = $('ee-date').value || iso(); h.amount = amt; h.date = nice(d); h.iso = d; h.note = ($('ee-note').value || '').trim(); l.amount = rem;
            saveState(); redraw(); loanPanel(l);
        } else if (act === 'save-aentry' && (findAsset(id) || {}).kind === 'fund') { const w = findAsset(id); saveFundEntry(w, entryOf(w, el.dataset.eid));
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
        } else if (act === 'del-asset' && (findAsset(id) || {}).kind === 'fund') { const w = findAsset(id); delFundEntry(w, el.dataset.eid);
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
            d.innerHTML = 'Original <b>' + esc(money(st.orig)) + '</b> · ' + (l.type === 'given' ? 'Received' : 'Paid') + ' <b style="' + IN + '">' + esc(money(st.paid)) + '</b> · Remaining <b style="color:#00e5ff">' + esc(money(st.rem)) + '</b><div class="hs-bar"><i style="width:' + pct + '%"></i></div>' +
                '<button class="fbtn" data-hf="loan" data-id="' + l.id + '">Full history (' + (1 + (l.history || []).length) + ')</button> ' + (can('loansManage') ? '<button class="fbtn" data-hf="edit-loan" data-id="' + l.id + '">✏️ Edit</button>' : '');
            head.insertAdjacentElement('afterend', d);
        });
        document.querySelectorAll('#full-wealth-list .list-item, #dashboard-wealth-list .list-item').forEach(row => {
            if (row.dataset.hs) return;
            const b = row.querySelector('.update-wealth-btn'); const w = b && findAsset(b.dataset.id); const head = row.querySelector('div'); if (!w || !head) return;
            row.dataset.hs = '1'; if (w.kind === 'fund') { b.style.display = 'none'; const sp = head.querySelector('span[style*="0.85em"]'); if (sp) sp.style.display = 'none'; fundCard(head, w); return; } const st = wealthStats(w);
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
            '<label>Picture (person or bank)</label><select id="el-emoji" style="width:100%;padding:10px;font-family:inherit">' + ['👤', '👨', '👩', '🧑‍💼', '🏦', '🏪', '🏢', '🤝'].map(e => '<option' + ((l.emoji || '👤') === e ? ' selected' : '') + '>' + e + '</option>').join('') + '</select>' +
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
            '<div id="ea-openbox" style="' + (w.kind === 'fund' ? 'display:none' : '') + '"><label>Opening value (the current value follows: opening + all changes)</label><input id="ea-open" type="number" inputmode="decimal" value="' + esc(st.open) + '"></div>' +
            '<label>Start date</label><input id="ea-date" type="date" value="' + esc(w.dateAdded || iso()) + '">' +
            '<label>Type</label><select id="ea-kind" style="width:100%;padding:10px;font-family:inherit"><option value="regular"' + (w.kind === 'fund' ? '' : ' selected') + '>Regular asset</option><option value="fund"' + (w.kind === 'fund' ? ' selected' : '') + '>Investment / mutual fund</option></select>' +
            '<div id="ea-fund" style="' + (w.kind === 'fund' ? '' : 'display:none') + '"><label>Total invested so far</label><input id="ea-inv" type="number" inputmode="decimal" value="' + esc(w.kind === 'fund' ? (w.invested || 0) : wealthStats(w).cur) + '">' +
            '<label>Return % (-100 to 100)</label><input id="ea-rate" type="number" inputmode="text" step="0.01" value="' + r2(rateOf(w)) + '" data-exact="' + rateOf(w) + '"><div id="ea-prev" class="sub-text">New current value: ' + esc(money(w.kind === 'fund' ? w.value : st.cur)) + '</div>' + (w.rateDate ? '<div class="sub-text">% last changed ' + esc(window.formatDayMD ? formatDayMD(w.rateDate) : nice(w.rateDate)) + '</div>' : '') +
            '<label>Deposit amount (optional, for reminders)</label><input id="ea-ramt" type="number" inputmode="decimal" value="' + esc((w.reminder && w.reminder.amount) || '') + '">' +
            '<label>Reminder date (weekly shows 2 days before; others 7)</label><input id="ea-rday" type="date" value="' + remDate(w) + '"><label>Repeat</label><select id="ea-rfreq">' + ['weekly', 'monthly', 'yearly'].map(f => '<option value="' + f + '"' + (((w.reminder && w.reminder.freq) || 'monthly') === f ? ' selected' : '') + '>' + f[0].toUpperCase() + f.slice(1) + '</option>').join('') + '</select></div>' +
            '<button class="bw-btn" data-hf="save-asset" data-id="' + w.id + '">Save changes</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function editLoanEntryForm(l, h) {
        const it = h.kind === 'interest';
        sheet('Edit ' + (it ? 'interest' : 'payment') + ' · ' + l.name, '<div class="fform"><label>Amount</label><input id="ee-amt" type="number" inputmode="decimal" value="' + esc(h.amount) + '">' +
            '<label>Date</label><input id="ee-date" type="date" value="' + esc(toIso(h.iso || h.date)) + '"><label>Note</label><input id="ee-note" value="' + esc(h.note || '') + '">' +
            '<button class="bw-btn" data-hf="save-lentry" data-id="' + l.id + '" data-eid="' + h.id + '">Save changes</button>' + cancelBtn('back-loan', l.id) + '</div>');
    }
    function editAssetEntryForm(w, h) {
        if (w.kind === 'fund') return fundEntryForm(w, h);
        const a = Number(h.amount || 0);
        sheet('Edit entry · ' + w.name, '<div class="fform"><label>What happened?</label><select id="ee-dir" style="width:100%;padding:10px;font-family:inherit"><option value="1"' + (a >= 0 ? ' selected' : '') + '>Value increased (+)</option><option value="-1"' + (a < 0 ? ' selected' : '') + '>Value decreased (−)</option></select>' +
            '<label>Amount</label><input id="ee-amt" type="number" inputmode="decimal" value="' + esc(Math.abs(a)) + '"><label>Date</label><input id="ee-date" type="date" value="' + esc(toIso(h.iso || h.date)) + '">' +
            '<label>Note</label><input id="ee-note" value="' + esc(h.note || '') + '">' +
            '<button class="bw-btn" data-hf="save-aentry" data-id="' + w.id + '" data-eid="' + h.id + '">Save changes</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    const entryOf = (item, eid) => (item.history || []).find(h => String(h.id) === String(eid));


    // ---------- investment / mutual fund assets ----------
    const AMBER = 'color:#ffb020', CYAN = 'color:#00e5ff';
    function fundStats(w) { const inv = Number(w.invested || 0), cur = Number(w.value || 0), pr = r2(cur - inv); return { inv, cur, profit: pr, pct: inv > 0 ? pr / inv * 100 : null }; }
    // current value = invested + return % of invested
    const rateOf = w => w.rate != null ? Number(w.rate) : Number(w.invested) > 0 ? (Number(w.value || 0) / Number(w.invested) - 1) * 100 : 0;
    const lockRate = w => { if (w.rate == null) w.rate = rateOf(w); };
    const worth = (inv, rate) => r2(Number(inv || 0) * (1 + rate / 100));
    const applyRate = w => { w.value = worth(w.invested, w.rate); };
    const rateText = w => 'Return ' + r2(rateOf(w)) + '%' + (w.rateDate ? ', updated ' + (window.formatDayMD ? formatDayMD(w.rateDate) : nice(w.rateDate)) : '');
    const remDate = w => window.MCRem.fundNext(w);
    function preview() {
        const r = $('ea-rate'), p = $('ea-prev'); if (!r || !p) return;
        const n = Number(r.value);
        p.textContent = r.value === '' || !(n >= -100 && n <= 100) ? 'Enter a % from -100 to 100' : 'New current value: ' + money(worth($('ea-inv').value, r.value === r.defaultValue ? Number(r.dataset.exact) : n));
    }
    document.addEventListener('input', e => { if (e.target && (e.target.id === 'ea-rate' || e.target.id === 'ea-inv')) preview(); });
    function fundRows(w) {
        const sumA = (w.history || []).reduce((s, h) => s + Number(h.amount || 0), 0), sumI = (w.history || []).reduce((s, h) => s + Number(h.inv || 0), 0);
        let val = r2(Number(w.value || 0) - sumA), inv = r2(Number(w.invested || 0) - sumI);
        const rows = [{ date: w.dateAdded ? nice(w.dateAdded) : '', label: 'Opening', amt: val, val, inv, kind: 'open' }];
        (w.history || []).forEach(h => {
            val = r2(val + Number(h.amount || 0)); inv = r2(inv + Number(h.inv || 0));
            const ty = h.type === 'deposit' ? 'deposit' : h.type === 'withdraw' ? 'withdraw' : 'value';
            rows.push({ id: h.id, date: h.date, label: ty === 'deposit' ? 'Deposit' : ty === 'withdraw' ? 'Withdrawal' : 'Value update', note: h.note, by: h.by, amt: Number(h.amount || 0), val, inv, kind: 'change', ftype: ty });
        });
        if (w.kind !== 'fund' || w.rate == null) return rows;
        return rows.filter(r => r.kind === 'open' || r.ftype !== 'value').map(r => { const v = worth(r.inv, w.rate); return Object.assign(r, { val: v }, r.kind === 'open' ? { amt: v } : {}); });
    }
    function spark2(a, b) {
        if (a.length < 2) return '';
        const W = 300, H = 80, all = a.concat(b), mn = Math.min(...all), mx = Math.max(...all), span = mx - mn || 1;
        const pts = arr => arr.map((v, i) => Math.round(i / (arr.length - 1) * (W - 20) + 10) + ',' + Math.round(H - 10 - (v - mn) / span * (H - 20))).join(' ');
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="margin:6px 0"><polyline fill="none" stroke="#39ff78" stroke-width="2" stroke-dasharray="5 4" points="' + pts(b) + '"/><polyline fill="none" stroke="#00e5ff" stroke-width="2.5" stroke-linejoin="round" style="filter:drop-shadow(0 0 4px #00e5ff88)" points="' + pts(a) + '"/></svg>' +
            '<div class="sub-text" style="font-size:.75rem"><span style="color:#00e5ff">━ Current value</span> &nbsp; <span style="color:#39ff78">┅ Invested</span></div>';
    }
    function fundPanel(w) {
        const st = fundStats(w), manage = can('wealthManage'), rs = fundRows(w), pc = st.pct != null ? ' (' + (st.profit >= 0 ? '+' : '−') + Math.abs(st.pct).toFixed(1) + '%)' : '';
        const rows = rs.map(r => {
            const col = r.kind === 'open' ? '' : r.ftype === 'deposit' ? IN : r.ftype === 'withdraw' ? AMBER : (r.amt >= 0 ? CYAN : OUT);
            const sign = r.kind === 'open' ? '' : (r.amt >= 0 ? '+' : '−');
            return '<div class="due-row"><div><b>' + esc(r.label) + '</b><div class="sub-text" style="font-size:.78rem">' + esc(r.date) + (r.note && r.kind !== 'open' ? ' · ' + esc(r.note) : '') + (r.by ? ' · ' + esc(r.by) : '') + '</div></div>' +
                '<div style="text-align:right"><b style="' + col + '">' + sign + esc(money(Math.abs(r.amt))) + '</b><div class="sub-text" style="font-size:.72rem">Value ' + esc(money(r.val)) + ' · Invested ' + esc(money(r.inv)) + '</div>' +
                (manage && r.kind !== 'open' ? '<button class="fbtn" style="margin:4px 4px 0 0" data-hf="edit-aentry" data-id="' + w.id + '" data-eid="' + r.id + '">✏️</button><button class="fbtn bad" style="margin-top:4px" data-hf="del-asset" data-id="' + w.id + '" data-eid="' + r.id + '">✕</button>' : '') + '</div></div>';
        }).join('');
        sheet(w.name + ' · Investment',
            '<div class="hf-sum"><div><small>Invested</small><b>' + esc(money(st.inv)) + '</b></div><div><small>Current value</small><b style="color:#00e5ff">' + esc(money(st.cur)) + '</b></div><div><small>Profit / loss</small><b style="' + (st.profit >= 0 ? IN : OUT) + '">' + (st.profit >= 0 ? '+' : '−') + esc(money(Math.abs(st.profit))) + esc(pc) + '</b></div></div>' +
            (w.rate == null ? yearGainLine(w) : '') + '<div class="sub-text" style="margin-bottom:6px">' + esc(rateText(w)) + '</div>' + (w.reminder ? '<div class="sub-text" style="margin-bottom:6px">⏰ Deposit ' + esc(money(w.reminder.amount)) + ' · ' + esc(w.reminder.freq || 'monthly') + ', next ' + esc(nice(window.MCRem ? window.MCRem.fundNext(w) : '')) + '</div>' : '') +
            spark2(rs.map(r => r.val), rs.map(r => r.inv)) +
            (window.mcCanShare && mcCanShare() ? '<button class="fbtn" style="margin:0 0 8px" data-sh="asset" data-id="' + w.id + '">📤 Share as text</button> ' : '') +
            (manage ? '<button class="fbtn" style="margin:0 0 8px" data-hf="edit-asset" data-id="' + w.id + '">✏️ Edit</button>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px"><button class="bw-btn" style="margin:0" data-hf="fund-dep" data-id="' + w.id + '">+ Deposit</button><button class="bw-btn outline" style="margin:0" data-hf="fund-wd" data-id="' + w.id + '">Withdraw</button></div>' : '') + rows);
    }
    function yearGainLine(w) {
        const gain = y => (w.history || []).reduce((s, h) => { if (h.type === 'deposit' || h.type === 'withdraw') return s; const d = new Date(h.iso || h.date); return !isNaN(d) && d.getFullYear() === y ? s + Number(h.amount || 0) : s; }, 0);
        const cy = new Date().getFullYear(), g = gain(cy), p = gain(cy - 1), f = n => (n >= 0 ? '+' : '−') + money(Math.abs(n));
        if (!g && !p) return '';
        return '<div class="sub-text" style="margin-bottom:6px">📅 Value gain from updates: <b style="' + (g >= 0 ? IN : OUT) + '">' + cy + ' ' + esc(f(g)) + '</b>' + (p ? ' · ' + (cy - 1) + ' ' + esc(f(p)) : '') + '</div>';
    }
    function fundActions(w) {
        sheet(w.name, '<div class="fform"><button class="bw-btn" data-hf="fund-dep" data-id="' + w.id + '">+ Deposit (money I added)</button><button class="bw-btn outline" data-hf="fund-wd" data-id="' + w.id + '">Withdraw (money I took out)</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function fundDeposit(w, amt, d, note) {
        if (!w.history) w.history = [];
        w.history.push({ id: Date.now(), type: 'deposit', amount: amt, inv: amt, date: nice(d), iso: d, note, by: who() });
        lockRate(w); w.invested = r2(Number(w.invested || 0) + amt); applyRate(w);
    }
    function depForm(w) {
        sheet('Deposit · ' + w.name, '<div class="fform"><label>Amount deposited</label><input id="fd-amt" type="number" inputmode="decimal" value="' + esc((w.reminder && w.reminder.amount) || '') + '" placeholder="0.00">' +
            '<label>Date</label><input id="fd-date" type="date" value="' + iso() + '"><label>Note (optional)</label><input id="fd-note" placeholder="Monthly deposit">' +
            '<button class="bw-btn" data-hf="save-fdep" data-id="' + w.id + '">Save deposit</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function valForm(w) {
        sheet('Update value · ' + w.name, '<div class="fform"><div class="sub-text">Type the fund’s <b>current total value</b> from your statement. The app works out the gain or loss.</div>' +
            '<label>Current total value</label><input id="fv-amt" type="number" inputmode="decimal" value="' + esc(w.value) + '"><label>Date</label><input id="fv-date" type="date" value="' + iso() + '">' +
            '<label>Note (optional)</label><input id="fv-note" placeholder="Value update"><button class="bw-btn" data-hf="save-fval" data-id="' + w.id + '">Save value</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function wdForm(w) {
        sheet('Withdraw · ' + w.name, '<div class="fform"><div class="sub-text">Current value: <b>' + esc(money(w.value)) + '</b>. The amount invested goes down in proportion, so your profit stays correct.</div>' +
            '<label>Amount withdrawn</label><input id="fw-amt" type="number" inputmode="decimal" placeholder="0.00"><label>Date</label><input id="fw-date" type="date" value="' + iso() + '">' +
            '<label>Note (optional)</label><input id="fw-note" placeholder="Withdrawal"><button class="bw-btn" data-hf="save-fwd" data-id="' + w.id + '">Save withdrawal</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function fundEntryForm(w, h) {
        const dep = h.type === 'deposit';
        sheet('Edit entry · ' + w.name, '<div class="fform">' + (dep ? '<label>Amount</label><input id="ee-amt" type="number" inputmode="decimal" value="' + esc(h.amount) + '">' : '<div class="sub-text">The amount of this entry can’t be changed. Delete it and add a new one if it is wrong. You can edit the date and note.</div>') +
            '<label>Date</label><input id="ee-date" type="date" value="' + esc(toIso(h.iso || h.date)) + '"><label>Note</label><input id="ee-note" value="' + esc(h.note || '') + '">' +
            '<button class="bw-btn" data-hf="save-aentry" data-id="' + w.id + '" data-eid="' + h.id + '">Save changes</button>' + cancelBtn('back-asset', w.id) + '</div>');
    }
    function saveFundEntry(w, h) {
        if (!w || !h || !can('wealthManage')) return;
        if (h.type === 'deposit') {
            const amt = Number($('ee-amt').value); if (!(amt > 0)) { alert('Please enter a valid amount.'); return; }
            const delta = amt - Number(h.amount); lockRate(w); w.invested = r2(Number(w.invested || 0) + delta); applyRate(w); h.amount = amt; h.inv = amt;
        }
        const d = $('ee-date').value || iso(); h.date = nice(d); h.iso = d; h.note = ($('ee-note').value || '').trim() || h.note;
        saveState(); redraw(); fundPanel(w);
    }
    function delFundEntry(w, eid) {
        if (!w || !can('wealthManage')) return; const i = (w.history || []).findIndex(h => String(h.id) === String(eid)); if (i < 0) return; const h = w.history[i];
        if (!confirm('Delete this entry of ' + money(Math.abs(h.amount)) + '? The value and invested amounts go back.')) return;
        lockRate(w); w.invested = r2(Number(w.invested || 0) - Number(h.inv || 0)); applyRate(w); w.history.splice(i, 1);
        saveState(); redraw(); fundPanel(w);
    }
    function fundCard(head, w) {
        const st = fundStats(w), pc = st.pct != null ? ' (' + (st.profit >= 0 ? '+' : '−') + Math.abs(st.pct).toFixed(1) + '%)' : '', manage = can('wealthManage');
        const d = document.createElement('div'); d.className = 'hs';
        d.innerHTML = '<div style="color:#cfe9ff;font-weight:bold;margin-top:4px">' + esc(rateText(w)) + '</div><div>📈 Invested <b>' + esc(money(st.inv)) + '</b></div><div>Current <b style="color:#00e5ff">' + esc(money(st.cur)) + '</b></div><div>Profit/Loss <b style="' + (st.profit >= 0 ? IN : OUT) + '">' + (st.profit >= 0 ? '+' : '−') + esc(money(Math.abs(st.profit))) + esc(pc) + '</b></div><div style="margin-top:6px">' +
            (manage ? '<button class="fbtn ok" data-hf="fund-dep" data-id="' + w.id + '">+ Deposit</button> ' : '') +
            '<button class="fbtn" data-hf="asset" data-id="' + w.id + '">Full history (' + (1 + (w.history || []).length) + ')</button> ' + (manage ? '<button class="fbtn" data-hf="edit-asset" data-id="' + w.id + '">✏️ Edit</button>' : '') + '</div>';
        head.parentNode.insertBefore(d, head.nextSibling);
    }
    window.mcFundStats = fundStats; window.mcFundRows = fundRows;
    document.addEventListener('change', e => { if (e.target && e.target.id === 'ea-kind') { const b = $('ea-fund'); if (b) b.style.display = e.target.value === 'fund' ? '' : 'none'; const o = $('ea-openbox'); if (o) o.style.display = e.target.value === 'fund' ? 'none' : ''; preview(); } });

    // add-asset modal: type + invested amount
    function wealthModal() {
        const val = $('wealth-value'); if (!val || $('wealth-kind')) return;
        const box = document.createElement('div');
        box.innerHTML = '<label class="form-label" style="display:block;margin-top:8px">Type</label><select id="wealth-kind" style="width:100%;padding:10px;font-family:inherit"><option value="regular">Regular asset</option><option value="fund">Investment / mutual fund</option></select>' +
            '<div id="wealth-fund-box" style="display:none"><label class="form-label" style="display:block;margin-top:8px">Total invested so far</label><input type="number" id="wealth-invested" placeholder="Amount you have put in" style="width:100%;box-sizing:border-box"></div>';
        val.parentNode.insertBefore(box, val.nextSibling);
        $('wealth-kind').addEventListener('change', e => { $('wealth-fund-box').style.display = e.target.value === 'fund' ? '' : 'none'; });
    }
    document.addEventListener('click', e => { if (e.target.closest('[data-modal="add-wealth-modal"]')) { wealthModal(); const k = $('wealth-kind'); if (k) { k.value = 'regular'; $('wealth-fund-box').style.display = 'none'; const i = $('wealth-invested'); if (i) i.value = ''; } } }, true);
    wealthModal();

    window.mcLoanStats = loanStats; window.mcLoanRows = loanRows; window.mcWealthStats = wealthStats; window.mcWealthRows = wealthRows;
    try { decorate(); } catch (e) { /* next render completes it */ }
})();
