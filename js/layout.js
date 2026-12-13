// MoneyCount layout helpers: quick Income / Expense / Transfer buttons on Home.
(function () {
    'use strict';
    const allowed = k => !window.MC || !MC.can || MC.can(k);
    function build() {
        if (document.getElementById('mc-quick')) return;
        const anchor = document.querySelector('.sec-accounts'); if (!anchor) return;
        const q = document.createElement('div'); q.id = 'mc-quick'; q.className = 'mc-quick';
        q.innerHTML = '<button class="q-in" data-t="income">＋ Income</button><button class="q-ex" data-t="expense">－ Expense</button><button class="q-tr" data-t="transfer">⇄ Transfer</button>';
        anchor.parentNode.insertBefore(q, anchor);
        q.addEventListener('click', e => {
            const b = e.target.closest('button[data-t]'); if (!b) return;
            const open = document.querySelector('.sec-tx [data-modal="add-tx-modal"]'); if (!open) return;
            open.click();
            const sel = document.getElementById('tx-type');
            if (sel) { sel.value = b.dataset.t; sel.dispatchEvent(new Event('change')); }
        });
    }
    function refresh() { build(); const q = document.getElementById('mc-quick'); if (q) q.style.display = allowed('txAdd') ? '' : 'none'; }
    const o = window.renderAll;
    if (typeof o === 'function') window.renderAll = function () { const r = o.apply(this, arguments); try { refresh(); } catch (e) { console.error(e); } return r; };
    try { refresh(); } catch (e) { /* page not ready; next render builds it */ }
})();
