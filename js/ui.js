import { state } from './state.js';

export function renderTotals() {
    const totalAccounts = state.accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const totalWealth = state.wealth.reduce((sum, w) => sum + Number(w.value || 0), 0);
    const totalLoans = state.loans.reduce((sum, l) => sum + Number(l.amount || 0), 0);
    const netWorth = totalAccounts + totalWealth - totalLoans;

    let container = document.getElementById('dashboard-totals');
    if (!container) {
        const main = document.getElementById('dashboard-content');
        if (main) {
            container = document.createElement('div');
            container.id = 'dashboard-totals';
            main.prepend(container);
        }
    }

    if (container) {
        container.innerHTML = `
            <div style="background:#f4f4f4; padding:15px; margin-bottom:15px; border-radius:8px; border:1px solid #ddd;">
                <div style="font-size: 1.2em; font-weight: bold; margin-bottom: 5px;">Net Worth: ₹${netWorth.toFixed(2)}</div>
                <div style="font-size: 0.9em; color: #555;">
                    Accounts: ₹${totalAccounts.toFixed(2)} | Assets: ₹${totalWealth.toFixed(2)} | Debts: ₹${totalLoans.toFixed(2)}
                </div>
            </div>
        `;
    }
}

export function renderAccounts() {
    const container = document.getElementById('accounts-list');
    if (!container) return;

    let data = state.accounts;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(a => a.name.toLowerCase().includes(q) || a.balance.toString().includes(q));
    }

    const countEl = document.getElementById('account-count');
    if (countEl) countEl.innerText = `${state.accounts.length} accounts`;

    let displayData = state.showAll.accounts ? data : data.slice(0, 5);

    container.innerHTML = displayData.map(acc => `
        <div class="list-item" style="display: flex; justify-content: space-between; align-items: center; padding: 5px 0;">
            <div><strong>${acc.name}</strong></div>
            <div style="display: flex; align-items: center; gap: 10px;">
                <span>₹${Number(acc.balance).toFixed(2)}</span>
                <button class="delete-acc-btn" data-id="${acc.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;">×</button>
            </div>
        </div>
    `).join('') || '<p>No accounts found.</p>';
}

export function renderTransactions() {
    const container = document.getElementById('transactions-list');
    if (!container) return;

    let data = state.transactions;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(t => 
            (t.note && t.note.toLowerCase().includes(q)) || 
            (t.date && t.date.toLowerCase().includes(q)) ||
            (t.category && t.category.toLowerCase().includes(q)) ||
            (t.amount && t.amount.toString().includes(q))
        );
    }

    const countEl = document.getElementById('tx-count');
    if (countEl) countEl.innerText = `${state.transactions.length} records`;

    let displayData = state.showAll.transactions ? data : data.slice(0, 5);

    container.innerHTML = displayData.map((t) => {
        let accountDetailText = '';
        if (t.type === 'transfer') {
            const fromAcc = state.accounts.find(a => a.id == t.fromAccountId);
            const toAcc = state.accounts.find(a => a.id == t.toAccountId);
            accountDetailText = `[Transfer: ${fromAcc ? fromAcc.name : '?'} → ${toAcc ? toAcc.name : '?'}]`;
        } else {
            const acc = state.accounts.find(a => a.id == t.accountId);
            accountDetailText = `[${acc ? acc.name : 'General'}]`;
        }

        const sign = t.type === 'income' ? '+' : t.type === 'expense' ? '-' : '';
        const color = t.type === 'income' ? 'green' : t.type === 'expense' ? 'red' : 'blue';

        return `
            <div class="list-item" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #eee;">
                <div>
                    <strong>${formatDayMD(t.date)}</strong> <span style="font-size:0.8em; color:#666;">${accountDetailText}</span><br>
                    <span style="font-size:0.85em; background:#eee; padding:1px 4px; border-radius:3px;">${t.category || 'General'}</span> 
                    <span>${t.note || ''}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <span style="color:${color}; font-weight:bold;">${sign}₹${Number(t.amount).toFixed(2)}</span>
                    <button class="delete-tx-btn" data-id="${t.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;">×</button>
                </div>
            </div>
        `;
    }).join('') || '<p>No transactions found.</p>';
}

export function renderWealth() {
    const container = document.getElementById('wealth-list');
    if (!container) return;

    let data = state.wealth;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(w => w.name.toLowerCase().includes(q) || w.value.toString().includes(q));
    }

    let displayData = state.showAll.wealth ? data : data.slice(0, 5);

    container.innerHTML = displayData.map(w => `
        <div class="list-item" style="display: flex; justify-content: space-between; align-items: center; padding: 5px 0;">
            <div><strong>${w.name}</strong></div>
            <div style="display: flex; align-items: center; gap: 10px;">
                <span>₹${Number(w.value).toFixed(2)}</span>
                <button class="delete-wealth-btn" data-id="${w.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;">×</button>
            </div>
        </div>
    `).join('') || '<p>No wealth entries recorded.</p>';
}

export function renderLoans() {
    const container = document.getElementById('loans-list');
    if (!container) return;

    let data = state.loans;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(l => l.name.toLowerCase().includes(q) || l.amount.toString().includes(q));
    }

    let displayData = state.showAll.loans ? data : data.slice(0, 5);

    container.innerHTML = displayData.map(l => `
        <div class="list-item" style="display: flex; justify-content: space-between; align-items: center; padding: 5px 0;">
            <div><strong>${l.name}</strong> <span style="font-size:0.8em; color:#666;">(${l.type})</span></div>
            <div style="display: flex; align-items: center; gap: 10px;">
                <span>₹${Number(l.amount).toFixed(2)}</span>
                <button class="delete-loan-btn" data-id="${l.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;">×</button>
            </div>
        </div>
    `).join('') || '<p>No active loans.</p>';
}

export function populateAccountDropdowns() {
    const select = document.getElementById('tx-account');
    if (select) {
        select.innerHTML = state.accounts.map(a => `<option value="${a.id}">${a.name} (₹${a.balance})</option>`).join('');
    }
}

export function renderAll() {
    renderTotals();
    renderAccounts();
    renderTransactions();
    renderWealth();
    renderLoans();
    populateAccountDropdowns();
}
