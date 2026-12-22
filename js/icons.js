// MoneyCount neon icons: icons for account / income / expense / transfer / assets / loans,
// plus an icon picker for accounts and categories. DOM-enhances the lists after each render.
(function () {
    'use strict';
    const P = {
        wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z M3 7l3-3h11v3 M16 14h2',
        bank: 'M3 10l9-6 9 6 M5 10v8 M9 10v8 M15 10v8 M19 10v8 M3 20h18',
        card: 'M3 6h18v12H3z M3 10h18 M7 15h4',
        coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
        up: 'M12 19V5 M5 12l7-7 7 7',
        down: 'M12 5v14 M19 12l-7 7-7-7',
        swap: 'M4 8h14 M14 4l4 4-4 4 M20 16H6 M10 12l-4 4 4 4',
        gem: 'M6 4h12l4 6-10 11L2 10z M2 10h20 M9 4l-2 6 5 11 5-11-2-6',
        loan: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h7',
        food: 'M7 3v8 M5 3v5a2 2 0 0 0 4 0V3 M7 11v10 M17 3c-2 2-2 6 0 8v10',
        car: 'M3 14l2-6h14l2 6v5H3z M3 14h18 M7 17h.01 M17 17h.01',
        home: 'M3 11l9-8 9 8 M5 10v10h14V10 M10 20v-6h4v6',
        bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',
        bag: 'M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
        person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c0-4 4-6 8-6s8 2 8 6',
        work: 'M3 8h18v12H3z M9 8V5h6v3 M3 13h18',
        chart: 'M3 17l6-6 4 4 8-9 M15 6h6v6',
        gift: 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-1-4-6-4-5 0 M12 7c1-4 6-4 5 0',
        heart: 'M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z',
        phone: 'M8 3h8v18H8z M11 18h2',
        plane: 'M2 14l20-8-8 16-3-7z',
        book: 'M4 5h7v14H4z M13 5h7v14h-7z',
        tools: 'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3z',
        coffee: 'M4 8h12v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z M16 10h2a2 2 0 0 1 0 4h-2 M7 3v2 M11 3v2',
        cart: 'M3 4h3l2 12h10l2-8H7 M9 20h.01 M17 20h.01',
        icecream: 'M7 11a5 5 0 0 1 10 0z M7 11l5 11 5-11',
        star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.2 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
        dots: 'M5 12h.01 M12 12h.01 M19 12h.01'
    };
    const COL = { up: '#39ff78', down: '#ff5b6e', swap: '#00e5ff', gem: '#b388ff', loan: '#ffb020' };
    const PICK = ['wallet', 'bank', 'card', 'coin', 'food', 'coffee', 'icecream', 'cart', 'bag', 'car', 'home', 'bill', 'person', 'work', 'chart', 'gift', 'heart', 'phone', 'plane', 'book', 'tools', 'gem', 'star', 'dots'];
    const CYCLE = ['#00e5ff', '#39ff78', '#ffb020', '#ff5b6e', '#b388ff', '#ff7ad9'];
    const hue = n => { let h = 0; String(n).split('').forEach(ch => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; }); return CYCLE[h % CYCLE.length]; };

    function ico(name, color, size) {
        const d = (P[name] || P.dots).split(' M').map((s, i) => (i ? 'M' : '') + s).map(s => `<path d="${s}"/>`).join('');
        color = color || '#00e5ff'; size = size || 18;
        return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;filter:drop-shadow(0 0 3px ${color})">${d}</svg>`;
    }
    const RULES = [[/cash|wallet/i, 'wallet'], [/bank|saving|current/i, 'bank'], [/card|visa|master/i, 'card'],
        [/food|grocer|restaurant|meal|snack/i, 'food'], [/coffee|tea|cafe/i, 'coffee'], [/ice ?cream|dessert/i, 'icecream'],
        [/fuel|petrol|diesel|car|vehicle|transport|taxi/i, 'car'], [/rent|home|house/i, 'home'], [/bill|electric|water|utilit|internet/i, 'bill'],
        [/shop|cloth|market/i, 'bag'], [/salary|wage|job|business|sales/i, 'work'], [/invest|stock|profit|interest/i, 'chart'],
        [/gift|donat|charity/i, 'gift'], [/health|medic|doctor|pharm/i, 'heart'], [/phone|mobile|recharge/i, 'phone'],
        [/travel|trip|flight|hotel/i, 'plane'], [/school|study|book|fee/i, 'book'], [/repair|maint|tool/i, 'tools'], [/personal/i, 'person']];
    const guess = (name, fallback) => { for (const [re, k] of RULES) if (re.test(name || '')) return k; return fallback; };

    const S = () => (typeof state !== 'undefined' ? state : null);
    const can = k => !window.MC || !MC.can || MC.can(k);
    function icons() {
        const s = S(); if (!s) return {};
        if (!s.categoryIcons) { try { s.categoryIcons = JSON.parse(localStorage.getItem('manskit_cat_icons')) || {}; } catch (e) { s.categoryIcons = {}; } }
        return s.categoryIcons;
    }
    const accIcon = a => a.icon || guess(a.name, 'wallet');
    const catIcon = c => icons()[c] || guess(c, null);
    const typeIcon = t => t === 'income' ? ['up', COL.up] : t === 'expense' ? ['down', COL.down] : ['swap', COL.swap];

    function enhance() {
        const s = S(); if (!s) return;
        // section headers
        document.querySelectorAll('.section-header h2, .page-header h2').forEach(h => {
            if (h.dataset.ico) return;
            if (/^[\u2190-\uFFFF\u{1F000}-\u{1FFFF}]/u.test(h.textContent.trim())) { h.dataset.ico = '1'; return; }
            const t = h.textContent.toUpperCase();
            const k = /ACCOUNT/.test(t) ? ['wallet', '#00e5ff'] : /TRANSACTION/.test(t) ? ['swap', COL.swap] : /WEALTH|ASSET/.test(t) ? ['gem', COL.gem] : /LOAN/.test(t) ? ['loan', COL.loan] : null;
            if (k) { h.dataset.ico = '1'; h.insertAdjacentHTML('afterbegin', ico(k[0], k[1], 17) + ' '); }
        });
        // accounts
        document.querySelectorAll('#accounts-list .list-item').forEach(row => {
            const b = row.querySelector('.edit-acc-btn'); const a = b && s.accounts.find(x => String(x.id) === b.dataset.id);
            const box = row.querySelector('div'); if (!a || !box || row.dataset.ico) return;
            row.dataset.ico = '1'; const k = accIcon(a);
            box.insertAdjacentHTML('afterbegin', `<span class="mc-ico-btn" data-acc="${a.id}" title="Change icon">${ico(k, hue(a.name), 20)}</span>`);
        });
        // transactions
        document.querySelectorAll('#dashboard-tx-list .list-item, #full-tx-list .list-item').forEach(row => {
            const b = row.querySelector('.delete-tx-btn'); const t = b && s.transactions.find(x => String(x.id) === b.dataset.id);
            const box = row.querySelector('div'); if (!t || !box || row.dataset.ico) return;
            row.dataset.ico = '1'; const [tk, tc] = typeIcon(t.type);
            const ck = t.type === 'transfer' ? null : catIcon(t.category);
            box.insertAdjacentHTML('afterbegin', `<span style="margin-right:6px">${ico(ck || tk, ck ? hue(t.category) : tc, 20)}</span>`);
        });
        // category manager
        [['income-categories-list', 'incomeCategories'], ['expense-categories-list', 'expenseCategories']].forEach(([id, key]) => {
            const box = document.getElementById(id); if (!box) return;
            box.querySelectorAll('span').forEach((sp, i) => {
                const name = (s[key] || [])[i]; if (name == null || sp.querySelector('svg')) return;
                const k = icons()[name] || guess(name, 'dots');
                sp.insertAdjacentHTML('afterbegin', `<span class="mc-ico-btn" data-cat="${encodeURIComponent(name)}" title="Change icon">${ico(k, hue(name), 18)}</span> `);
            });
        });
    }

    // ---- picker ----
    const css = document.createElement('style');
    css.textContent = '.mc-ico-btn{cursor:pointer;display:inline-flex;vertical-align:middle;margin-right:6px}' +
        '#mc-ico-pick{position:fixed;inset:0;z-index:6000;background:rgba(3,5,15,.88);display:none;align-items:center;justify-content:center;padding:16px}' +
        '#mc-ico-pick .box{background:#0d1230;border:1px solid #00e5ff;border-radius:16px;padding:14px;box-shadow:0 0 18px #00e5ff44;max-width:340px;width:100%}' +
        '#mc-ico-pick .grid{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:10px 0}' +
        '#mc-ico-pick .it{display:flex;justify-content:center;padding:8px;border:1px solid #00e5ff33;border-radius:10px;cursor:pointer;background:#070916}';
    document.head.appendChild(css);
    const pick = document.createElement('div'); pick.id = 'mc-ico-pick'; document.body.appendChild(pick);
    function openPicker(title, onPick) {
        pick.innerHTML = `<div class="box"><div style="color:#00e5ff;font-weight:bold">${title}</div><div class="grid">` +
            PICK.map(k => `<div class="it" data-k="${k}">${ico(k, hue(k), 22)}</div>`).join('') +
            '</div><button class="bw-btn" data-k="">Automatic</button><button class="bw-btn outline" data-x="1">Cancel</button></div>';
        pick.style.display = 'flex';
        pick.onclick = e => {
            const it = e.target.closest('[data-k],[data-x]'); if (!it && e.target !== pick) return;
            if (it && it.dataset.k !== undefined) onPick(it.dataset.k || null);
            pick.style.display = 'none';
        };
    }
    document.addEventListener('click', e => {
        const b = e.target.closest('.mc-ico-btn'); if (!b) return;
        const s = S(); if (!s) return;
        if (b.dataset.acc) {
            if (!can('acctManage')) return;
            const a = s.accounts.find(x => String(x.id) === b.dataset.acc); if (!a) return;
            openPicker('Account icon', k => { if (k) a.icon = k; else delete a.icon; saveState(); renderAll(); });
        } else if (b.dataset.cat) {
            if (!can('catsManage')) return;
            const name = decodeURIComponent(b.dataset.cat);
            openPicker('Category icon', k => {
                const m = icons(); if (k) m[name] = k; else delete m[name];
                try { localStorage.setItem('manskit_cat_icons', JSON.stringify(m)); } catch (x) { /* ignore */ }
                saveState(); renderAll();
            });
        }
    });

    ['renderAll', 'renderAccounts', 'renderTransactionsList', 'renderCategoriesModal'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () { const r = o.apply(this, arguments); try { enhance(); } catch (e) { console.error(fn, e); } return r; };
    });
    try { enhance(); } catch (e) { /* app not ready; next render will draw icons */ }
})();
