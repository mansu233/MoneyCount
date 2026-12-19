// MoneyCount: share statements as plain text (WhatsApp-friendly) for proof.
// Loans, assets, accounts, and a general income/expense statement with search + period filters.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const nice = v => { try { if (typeof formatDateNice === 'function') return formatDateNice(v); } catch (e) { /* ignore */ } return v; };
    const can = () => !window.MC || !MC.can || MC.can('exportData');
    window.mcCanShare = can;
    const sheet = (t, h) => window.mcOpenSheet && mcOpenSheet(t, h);
    const org = () => (window.MC && MC.orgName) || 'MoneyCount';
    const who = () => (window.MC && MC.name) || '';
    const pad = n => String(n).padStart(2, '0');
    const mkey = d => { const x = new Date(d); return isNaN(x) ? null : x.getFullYear() + '-' + pad(x.getMonth() + 1); };
    const stamp = () => new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    function ref() { const d = new Date(); return 'MC-' + String(d.getFullYear()).slice(2) + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
    const foot = () => ['', 'Generated ' + stamp() + (who() ? ' by ' + who() : ''), 'Ref: ' + ref(), 'Statement from MoneyCount · ' + org()];
    const acctName = id => { const a = ((S() || {}).accounts || []).find(x => String(x.id) === String(id)); return a ? a.name : ''; };

    // ---------- section builders ----------
    function loanLines(l) {
        const st = mcLoanStats(l), rows = mcLoanRows(l);
        const L = ['*Loan statement: ' + l.name + '*', l.type === 'taken' ? 'Type: Loan taken (money borrowed)' : 'Type: Loan given (money owed to you)'];
        if (l.dateAdded) L.push('Since: ' + nice(l.dateAdded));
        if (l.dueDate) L.push('Due date: ' + nice(l.dueDate));
        L.push('Original amount: ' + money(st.orig), 'Paid so far: ' + money(st.paid));
        if (st.interest) L.push('Interest added: ' + money(st.interest));
        L.push('Remaining: ' + money(st.rem), '', 'History:');
        rows.forEach((r, i) => L.push((i + 1) + ') ' + (r.date || '') + ' - ' + r.label + ' ' + (r.sign || '') + money(r.amt) + (r.note && r.kind !== 'open' ? ' (' + r.note + ')' : '') + (r.by ? ' by ' + r.by : '') + ' | balance ' + money(r.bal)));
        return L;
    }
    function fundLines(w) {
        const st = mcFundStats(w), rows = mcFundRows(w), sg = n => (n >= 0 ? '+' : '-') + money(Math.abs(n));
        const L = ['*Investment statement: ' + w.name + '*', 'Total invested: ' + money(st.inv), 'Current value: ' + money(st.cur), 'Profit / loss: ' + sg(st.profit) + (st.pct != null ? ' (' + (st.profit >= 0 ? '+' : '-') + Math.abs(st.pct).toFixed(1) + '%)' : '')];
        if (w.reminder) L.push('Monthly deposit: ' + money(w.reminder.amount) + ' on day ' + w.reminder.day);
        L.push('', 'History:');
        rows.forEach((r, i) => L.push((i + 1) + ') ' + (r.date || '') + ' - ' + r.label + (r.kind === 'open' ? ' ' + money(r.amt) : ' ' + sg(r.amt)) + (r.note && r.kind !== 'open' ? ' (' + r.note + ')' : '') + (r.by ? ' by ' + r.by : '') + ' | value ' + money(r.val) + ', invested ' + money(r.inv)));
        return L;
    }
    function assetLines(w) {
        if (w.kind === 'fund') return fundLines(w);
        const st = mcWealthStats(w), rows = mcWealthRows(w);
        const L = ['*Asset statement: ' + w.name + '*', 'Opening value: ' + money(st.open), 'Current value: ' + money(st.cur), 'Total change: ' + (st.ch >= 0 ? '+' : '-') + money(Math.abs(st.ch)) + (st.pct != null ? ' (' + (st.ch >= 0 ? '+' : '-') + Math.abs(st.pct).toFixed(1) + '%)' : ''), '', 'History:'];
        rows.forEach((r, i) => L.push((i + 1) + ') ' + (r.date || '') + ' - ' + r.label + (r.kind === 'open' ? ' ' + money(r.amt) : ' ' + (r.amt >= 0 ? '+' : '-') + money(Math.abs(r.amt))) + (r.note ? ' (' + r.note + ')' : '') + (r.by ? ' by ' + r.by : '') + ' | value ' + money(r.val)));
        return L;
    }
    function txFilter(o) {
        const s = S(); const q = (o.q || '').trim().toLowerCase(); const now = new Date(), cur = mkey(now), last = mkey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
        const from = o.from ? new Date(o.from + 'T00:00:00') : null, to = o.to ? new Date(o.to + 'T23:59:59') : null;
        return (s.transactions || []).filter(t => {
            if (t.deleted) return false;
            if (o.acct && !(String(t.accountId) === String(o.acct) || String(t.fromAccountId) === String(o.acct) || String(t.toAccountId) === String(o.acct))) return false;
            if (o.type && o.type !== 'all' && t.type !== o.type) return false;
            const k = mkey(t.date), d = new Date(t.date);
            if (o.per === 'this' && k !== cur) return false;
            if (o.per === 'last' && k !== last) return false;
            if (o.per === 'year' && d.getFullYear() !== now.getFullYear()) return false;
            if (o.per === 'lastyear' && d.getFullYear() !== now.getFullYear() - 1) return false;
            if (o.per === 'custom') { if (isNaN(d)) return false; if (from && d < from) return false; if (to && d > to) return false; }
            if (q) {
                const hay = [t.note, t.category, t.date, String(t.amount), acctName(t.accountId), acctName(t.fromAccountId), acctName(t.toAccountId)].join(' ').toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        }).sort((a, b) => new Date(a.date) - new Date(b.date));
    }
    function txLines(list) {
        let inc = 0, exp = 0; const L = [];
        list.forEach((t, i) => {
            const a = Number(t.amount) || 0;
            if (t.type === 'income') inc += a; else if (t.type === 'expense') exp += a;
            const kind = t.type === 'income' ? 'Income' : t.type === 'expense' ? 'Expense' : 'Transfer';
            const acct = t.type === 'transfer' ? acctName(t.fromAccountId) + ' -> ' + acctName(t.toAccountId) : acctName(t.accountId);
            L.push((i + 1) + ') ' + t.date + ' - ' + kind + (t.category ? ' ' + t.category : '') + (t.note ? ': ' + t.note : '') + ' | ' + (t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '') + money(a) + (acct ? ' [' + acct + ']' : ''));
        });
        return { L, inc, exp };
    }
    function perLabel(o) {
        if (o.per === 'this') return 'This month'; if (o.per === 'last') return 'Last month'; if (o.per === 'year') return 'This year (' + new Date().getFullYear() + ')'; if (o.per === 'lastyear') return 'Last year (' + (new Date().getFullYear() - 1) + ')';
        if (o.per === 'custom') return (o.from || 'start') + ' to ' + (o.to || 'today'); return 'All time';
    }
    function build(o) {
        const s = S(); const q = (o.q || '').trim();
        const L = ['*MoneyCount statement*', org()];
        if (o.acctName) L.push('Account: ' + o.acctName);
        L.push(q ? 'Search: "' + q + '"' : 'All records', 'Period: ' + perLabel(o) + ' | Type: ' + (o.type && o.type !== 'all' ? o.type : 'all'));
        if (o.inclLoans) {
            const loans = (s.loans || []).filter(l => !q || String(l.name || '').toLowerCase().includes(q.toLowerCase()));
            L.push('');
            if (!loans.length) L.push('(No loans match.)');
            loans.forEach((l, i) => { if (i) L.push(''); L.push(...loanLines(l)); });
        }
        if (o.inclTx) {
            const list = txFilter(o), r = txLines(list);
            L.push('', '*Income & expenses* (' + list.length + ' entries)');
            if (list.length) L.push(...r.L, '', 'Total income: ' + money(r.inc), 'Total expense: ' + money(r.exp), 'Net: ' + (r.inc - r.exp >= 0 ? '' : '-') + money(Math.abs(r.inc - r.exp)));
            else L.push('(No entries match.)');
        }
        return L.concat(foot()).join('\n');
    }

    // ---------- sheets ----------
    function preview(title, text) {
        sheet(title, '<textarea id="sh-text" class="sh-text" rows="14">' + esc(text) + '</textarea>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="bw-btn" data-sh="send" style="flex:1">📤 Share</button><button class="bw-btn" data-sh="copy" style="flex:1">📋 Copy</button><button class="bw-btn" data-sh="txt" style="flex:1">💾 Save .txt</button></div>' +
            '<p class="sub-text" style="margin-top:8px">You can edit the text above before sending. Statements show what the app holds right now.</p>');
    }
    function form(pre) {
        pre = pre || {};
        const s = S(); let per = pre.per || 'this', from = pre.from || '', to = pre.to || '';
        sheet('Share statement as text',
            '<div class="fform"><label>Search a person or word (name in a loan, or in notes / category / account)</label><input id="sh-q" value="' + esc(pre.q || '') + '" placeholder="e.g. Ali">' +
            '<label>Type</label><select id="sh-type" style="width:100%;padding:10px;font-family:inherit">' + [['all', 'All'], ['income', 'Income'], ['expense', 'Expense'], ['transfer', 'Transfer']].map(([k, l]) => '<option value="' + k + '"' + ((pre.type || 'all') === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
            '<label>Period</label><select id="sh-per" style="width:100%;padding:10px;font-family:inherit">' + [['this', 'This month'], ['last', 'Last month'], ['year', 'This year'], ['lastyear', 'Last year'], ['all', 'All time'], ['custom', 'Custom dates']].map(([k, l]) => '<option value="' + k + '"' + (per === k ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>' +
            '<div id="sh-range" style="' + (per === 'custom' ? '' : 'display:none') + '"><label>From</label><input id="sh-from" type="date" value="' + esc(from) + '"><label>To</label><input id="sh-to" type="date" value="' + esc(to) + '"></div>' +
            '<label style="display:block;margin-top:8px"><input type="checkbox" id="sh-loans" style="width:auto"' + (pre.inclLoans === false ? '' : ' checked') + '> Include loans (matching the name)</label>' +
            '<label style="display:block"><input type="checkbox" id="sh-tx" style="width:auto" checked> Include income &amp; expenses</label>' +
            '<button class="bw-btn" data-sh="build">Create statement</button><button class="bw-btn outline" data-sh="cancel">Cancel</button></div>');
    }

    // ---------- actions ----------
    function toast(msg) { alert(msg); }
    async function copy(text) {
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall through */ }
        const ta = $('sh-text'); if (ta) { ta.select(); try { return document.execCommand('copy'); } catch (x) { return false; } } return false;
    }
    document.addEventListener('change', e => { if (e.target && e.target.id === 'sh-per') { const r = $('sh-range'); if (r) r.style.display = e.target.value === 'custom' ? '' : 'none'; } });
    document.addEventListener('click', async e => {
        const el = e.target.closest('[data-sh]'); if (!el || !S()) return;
        const act = el.dataset.sh, id = el.dataset.id, s = S();
        if (!can() && act !== 'cancel') { toast('You do not have permission to share statements. Ask the admin to turn on “Export / backup”.'); return; }
        if (act === 'cancel') { window.mcCloseSheet && mcCloseSheet(); }
        else if (act === 'loan') { const l = (s.loans || []).find(x => String(x.id) === id); if (l) preview('Statement · ' + l.name, loanLines(l).concat(foot()).join('\n')); }
        else if (act === 'asset') { const w = (s.wealth || []).find(x => String(x.id) === id); if (w) preview('Statement · ' + w.name, assetLines(w).concat(foot()).join('\n')); }
        else if (act === 'acct') { const a = (s.accounts || []).find(x => String(x.id) === id); if (a) preview('Statement · ' + a.name, build({ acct: a.id, acctName: a.name, per: 'all', type: 'all', inclTx: true, inclLoans: false })); }
        else if (act === 'form') form({ inclLoans: true });
        else if (act === 'tx') {
            const mf = s.monthFilter, pre = { q: s.searchQuery || '', type: s.searchFilterType || 'all', inclLoans: !!(s.searchQuery) };
            const now = new Date(), cur = mkey(now), last = mkey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
            if (/^\d{4}$/.test(mf || '')) { pre.per = Number(mf) === now.getFullYear() ? 'year' : Number(mf) === now.getFullYear() - 1 ? 'lastyear' : 'custom'; if (pre.per === 'custom') { pre.from = mf + '-01-01'; pre.to = mf + '-12-31'; } }
            else if (!mf || mf === 'all') pre.per = 'all'; else if (mf === cur) pre.per = 'this'; else if (mf === last) pre.per = 'last';
            else { const [y, m] = mf.split('-').map(Number); pre.per = 'custom'; pre.from = mf + '-01'; pre.to = mf + '-' + pad(new Date(y, m, 0).getDate()); }
            form(pre);
        } else if (act === 'build') {
            const o = { q: $('sh-q').value, type: $('sh-type').value, per: $('sh-per').value, from: $('sh-from').value, to: $('sh-to').value, inclLoans: $('sh-loans').checked, inclTx: $('sh-tx').checked };
            if (!o.inclLoans && !o.inclTx) { toast('Tick at least one: loans or income & expenses.'); return; }
            preview('Statement preview', build(o));
        } else if (act === 'send') {
            const text = $('sh-text').value;
            if (navigator.share) { try { await navigator.share({ title: 'MoneyCount statement', text }); } catch (x) { /* cancelled */ } }
            else if (await copy(text)) toast('Sharing is not available in this browser, so the text was copied. Paste it into WhatsApp or SMS.');
            else toast('Could not share or copy. Please select the text and copy it manually.');
        } else if (act === 'copy') { toast((await copy($('sh-text').value)) ? 'Copied.' : 'Could not copy. Please select the text and copy it manually.'); }
        else if (act === 'txt') {
            const blob = new Blob([$('sh-text').value], { type: 'text/plain' }), a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = 'MoneyCount-statement-' + new Date().toISOString().slice(0, 10) + '.txt'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
    });

    // ---------- entry points: Transactions bar button + More tile ----------
    function refresh() {
        const bar = $('mc-txbar');
        if (bar && !$('tx-share')) { const b = document.createElement('button'); b.id = 'tx-share'; b.className = 'fbtn'; b.dataset.sh = 'tx'; b.textContent = '📤 Share as text'; bar.appendChild(b); }
        const sb = $('tx-share'); if (sb) sb.style.display = can() ? '' : 'none';
        const grid = document.querySelector('#page-more .grid-menu');
        if (grid) {
            let t = $('tile-share'); if (!t) { t = document.createElement('button'); t.className = 'bw-btn'; t.id = 'tile-share'; t.dataset.sh = 'form'; t.textContent = '📤 Share Statement'; grid.appendChild(t); }
            t.style.display = can() ? '' : 'none';
        }
    }
    ['renderAll', 'showPage'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () { const r = o.apply(this, arguments); try { refresh(); } catch (e) { console.error(fn, e); } return r; };
    });
    try { refresh(); } catch (e) { /* next render completes it */ }
})();
