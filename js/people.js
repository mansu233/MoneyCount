// Accounts page: money total (accounts + to receive) and People & Banks cards built from loans.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const money = n => (typeof formatMoney === 'function') ? formatMoney(n) : '₹' + Number(n).toFixed(2);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const rem = l => Number(l.amount !== undefined ? l.amount : l.originalAmount || 0);
    const G = '#39ff78', O = '#ffb020';
    let sig = '';
    function groups(s) {
        const m = {};
        (s.loans || []).forEach(l => { if (rem(l) <= 0) return; const k = String(l.name || '').trim().toLowerCase(); (m[k] = m[k] || { name: String(l.name || '').trim(), emoji: l.emoji || '👤', loans: [], net: 0 }).loans.push(l); m[k].net += (l.type === 'given' ? 1 : -1) * rem(l); if (l.emoji) m[k].emoji = l.emoji; });
        return Object.keys(m).map(k => Object.assign({ key: k }, m[k])).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    }
    function render() {
        const host = document.getElementById('people-host'), s = S(); if (!host || !s) return;
        const inc = (() => { try { return localStorage.getItem('mc_loans_in_acc') === '1'; } catch (e) { return false; } })();
        const acc0 = (s.accounts || []).reduce((t, x) => t + Number(x.balance || 0), 0);
        let g0 = 0, p0 = 0; (s.loans || []).forEach(l => { if (l.type === 'given') g0 += rem(l); else if (l.type === 'taken') p0 += rem(l); });
        const tot = document.getElementById('accounts-total'), topText = 'Total money ' + money(inc ? acc0 : acc0 - g0 + p0);
        if (tot && tot.textContent !== topText) tot.textContent = topText;
        const next = JSON.stringify([s.loans, (s.accounts || []).map(a => a.balance), inc]); if (next === sig && host.innerHTML) return; sig = next;
        const acc = (s.accounts || []).reduce((t, a) => t + Number(a.balance || 0), 0);
        let get = 0, pay = 0; (s.loans || []).forEach(l => { if (l.type === 'given') get += rem(l); else if (l.type === 'taken') pay += rem(l); });
        const phys = inc ? acc : acc - get + pay;
        const row = (a, b, c, bold) => '<div style="display:flex;justify-content:space-between;padding:4px 0' + (bold ? ';border-top:1px solid #1d2b55;margin-top:4px;font-size:1.1rem' : '') + '"><span>' + a + '</span><b' + (c ? ' style="color:' + c + '"' : '') + '>' + esc(money(b)) + '</b></div>';
        let h = '<div class="list-item" style="display:block;padding:12px;margin:12px 0;border:1px solid var(--line);border-radius:10px;background:var(--panel)">' +
            row('Accounts (recorded)', acc) + row('− Money lent out (loans given)', get, G) + row('+ Money borrowed (loans taken)', pay, O) + row('Total money', phys, '#00e5ff', true) +
            '<div style="font-size:.75rem;color:#8ea0c8;margin:2px 0 6px">' + (inc ? 'Loans are already in your accounts, so this equals Accounts.' : 'Accounts − money lent out + money borrowed. Loans do not change your account balances.') + '</div>' +
            '<label style="font-size:.85rem;display:flex;gap:8px;align-items:center"><input type="checkbox" data-lk="inacc"' + (inc ? ' checked' : '') + '> My accounts already include loan money</label>' + '</div>';
        const g = groups(s);
        h += '<h3 style="margin:14px 4px 8px">People &amp; Banks</h3>' + (g.length ? g.map(p => '<div class="list-item" data-ppl="' + esc(p.key) + '" style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;margin-bottom:10px;border:1px solid var(--line);border-left:3px solid ' + (p.net >= 0 ? G : O) + ';border-radius:10px;background:var(--panel);cursor:pointer"><span><span style="font-size:1.4rem">' + esc(p.emoji) + '</span> <b>' + esc(p.name) + '</b><br><small style="color:#8ea0c8">' + (p.net >= 0 ? 'owes you' : 'you owe') + (p.loans.length > 1 ? ' · ' + p.loans.length + ' loans' : '') + '</small></span><b style="color:' + (p.net >= 0 ? G : O) + '">' + esc(money(Math.abs(p.net))) + '</b></div>').join('') : '<p class="sub-text" style="margin:4px">No open loans.</p>');
        host.innerHTML = h;
    }
    document.addEventListener('change', e => { if (e.target && e.target.dataset && e.target.dataset.lk === 'inacc') { try { localStorage.setItem('mc_loans_in_acc', e.target.checked ? '1' : '0'); } catch (x) { /* ignore */ } sig = ''; render(); } });
    document.addEventListener('click', e => {
        const c = e.target.closest && e.target.closest('[data-ppl]'); if (!c || !window.mcOpenSheet) return;
        const p = groups(S()).find(x => x.key === c.dataset.ppl); if (!p) return;
        mcOpenSheet(p.emoji + ' ' + p.name, p.loans.map(l => '<div class="due-row"><div>' + (l.type === 'given' ? 'Given to them' : 'Taken from them') + '<div class="d">' + esc(window.formatDayMD && l.dateAdded ? formatDayMD(l.dateAdded) : (l.dateAdded || '')) + '</div></div><b style="color:' + (l.type === 'given' ? G : O) + '">' + esc(money(rem(l))) + '</b></div>').join(''));
    });
    let t = 0; new MutationObserver(() => { clearTimeout(t); t = setTimeout(() => { try { render(); } catch (e) { /* not ready */ } }, 120); }).observe(document.body, { childList: true, subtree: true });
    setInterval(() => { try { render(); } catch (e) { /* not ready */ } }, 2000); render();
})();
