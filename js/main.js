let state = {
    accounts: JSON.parse(localStorage.getItem('manskit_accounts')) || [{ id: 1, name: 'Cash', balance: 0 }],
    transactions: JSON.parse(localStorage.getItem('manskit_tx')) || [],
    wealth: JSON.parse(localStorage.getItem('manskit_wealth')) || [],
    loans: JSON.parse(localStorage.getItem('manskit_loans')) || [],
    incomeCategories: JSON.parse(localStorage.getItem('manskit_income_cats')) || ['Salary', 'Freelance', 'Investment', 'Other Income'],
    expenseCategories: JSON.parse(localStorage.getItem('manskit_expense_cats')) || ['Food', 'Bills', 'Shopping', 'Personal', 'General'],
    recurringRules: JSON.parse(localStorage.getItem('manskit_recurring')) || [],
    budgets: JSON.parse(localStorage.getItem('manskit_budgets')) || {},
    showAll: { accounts: false, transactions: false, wealth: false, loans: false },
    searchQuery: '',
    searchFilterType: 'all',
    editingTxId: null,
    editingAccId: null
};

function saveState() {
    localStorage.setItem('manskit_accounts', JSON.stringify(state.accounts));
    localStorage.setItem('manskit_tx', JSON.stringify(state.transactions));
    localStorage.setItem('manskit_wealth', JSON.stringify(state.wealth));
    localStorage.setItem('manskit_loans', JSON.stringify(state.loans));
    localStorage.setItem('manskit_income_cats', JSON.stringify(state.incomeCategories));
    localStorage.setItem('manskit_expense_cats', JSON.stringify(state.expenseCategories));
    localStorage.setItem('manskit_recurring', JSON.stringify(state.recurringRules));
    localStorage.setItem('manskit_budgets', JSON.stringify(state.budgets));
}

// Formats a number using the Indian numbering system (e.g. 500000 -> ₹5,00,000.00)
function formatMoney(amount) {
    const num = Number(amount) || 0;
    const sign = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    const formatted = abs.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${sign}₹${formatted}`;
}

// Capitalizes the first letter of every word, regardless of how the user typed it
function toTitleCase(str) {
    return str.replace(/(^|\s)([a-z])/g, (match, sep, letter) => sep + letter.toUpperCase());
}

// Wires up an input/textarea so its value is auto-capitalized (first letter of each word) as the user types
function attachAutoCapitalize(el) {
    if (!el) return;
    el.addEventListener('input', () => {
        const cursorPos = el.selectionStart;
        const oldValue = el.value;
        const newValue = toTitleCase(oldValue);
        if (newValue !== oldValue) {
            el.value = newValue;
            if (cursorPos !== null) el.setSelectionRange(cursorPos, cursorPos);
        }
    });
}

// Switches the visible full-screen page and updates bottom nav highlighting
function showPage(pageName) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active-page'));
    const target = document.getElementById(`page-${pageName}`);
    if (target) target.classList.add('active-page');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-page') === pageName);
    });

    window.scrollTo(0, 0);
}

// ---- Date helpers (all operate in local time to avoid UTC off-by-one-day bugs) ----

// Converts a Date object to a "YYYY-MM-DD" string using local date parts
function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

// Adds one interval (daily/weekly/monthly/yearly) to an ISO "YYYY-MM-DD" string, returns a new ISO string.
// Monthly/yearly snap to the last valid day of the target month instead of overflowing (e.g. Jan 31 -> Feb 28, not Mar 3).
function addInterval(isoStr, frequency) {
    const [y, m, d] = isoStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    switch (frequency) {
        case 'daily': date.setDate(date.getDate() + 1); break;
        case 'weekly': date.setDate(date.getDate() + 7); break;
        case 'monthly': {
            const targetMonthIdx = ((date.getMonth() + 1) % 12 + 12) % 12;
            date.setMonth(date.getMonth() + 1);
            if (date.getMonth() !== targetMonthIdx) date.setDate(0);
            break;
        }
        case 'yearly': {
            const targetMonthIdx = date.getMonth();
            date.setFullYear(date.getFullYear() + 1);
            if (date.getMonth() !== targetMonthIdx) date.setDate(0);
            break;
        }
    }
    return toISODate(date);
}

// Formats an ISO "YYYY-MM-DD" string as a friendly display date, e.g. "10 Sep 2026"
// day + month-day, e.g. "Tue 12-22" (year added only for other years)
function formatDayMD(isoStr) {
    const [y, m, d] = String(isoStr).slice(0, 10).split('-').map(Number);
    const date = new Date(y, m - 1, d); if (isNaN(date)) return isoStr;
    const p = n => String(n).padStart(2, '0');
    return date.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + p(m) + '-' + p(d) + (y !== new Date().getFullYear() ? ' ' + y : '');
}
function formatDateNice(isoStr) {
    const [y, m, d] = isoStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Returns a "YYYY-MM" key for whatever date-ish value is thrown at it (Date object or parseable string).
// Used to bucket transactions by calendar month for budgets. Returns null if unparseable.
function getMonthKey(value) {
    const d = new Date(value);
    if (isNaN(d)) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function verifyAndDelete(itemName) {
    const randomCode = Math.floor(100 + Math.random() * 900).toString();
    const userEntered = prompt(
        `⚠️ SECURITY CHECK\n\nTo confirm deletion of "${itemName}", please enter these 3 digits: [ ${randomCode} ]`
    );
    return userEntered === randomCode;
}

// One-time cleanup: older versions of this app stored a transaction's date either as the raw
// "YYYY-MM-DDTHH:mm" value straight from the old date-time picker (showing up as e.g. "T18:54"
// in the list), or as a friendly date *with* a time attached. Transactions only ever show a date
// now, so this normalizes every stored date down to a clean date-only string.
function migrateLegacyDates() {
    let changed = false;
    state.transactions.forEach(t => {
        if (!t.date) return;
        const parsed = new Date(t.date);
        if (!isNaN(parsed)) {
            const dateOnly = formatDateNice(toISODate(parsed));
            if (t.date !== dateOnly) {
                t.date = dateOnly;
                changed = true;
            }
        }
    });
    if (changed) saveState();
}

// One-time cleanup: wealth/loan items created before the "date added" field existed have no
// dateAdded, so it never shows on their card. Since every item's id is a Date.now() timestamp
// from when it was actually created, that's a genuinely accurate stand-in — backfill from it.
function migrateMissingWealthLoanDates() {
    let changed = false;

    state.wealth.forEach(w => {
        if (!w.dateAdded) {
            w.dateAdded = toISODate(new Date(w.id));
            changed = true;
        }
    });

    state.loans.forEach(l => {
        if (!l.dateAdded) {
            l.dateAdded = toISODate(new Date(l.id));
            changed = true;
        }
        if (!l.lastAccrualDate) {
            l.lastAccrualDate = l.dateAdded;
            changed = true;
        }
    });

    if (changed) saveState();
}

function renderAll() {
    renderTotals();
    renderAccounts();
    renderTransactionsList('dashboard-tx-list', 5, null);
    renderTransactionsList('full-tx-list', null, 'full-tx-count');
    renderWealthList('dashboard-wealth-list', 3);
    renderWealthList('full-wealth-list', null);
    renderLoansList('dashboard-loans-list', 3);
    renderLoansList('full-loans-list', null);
    populateDropdowns();
    renderCategoriesModal();
    renderRecurringModal();
    renderBudgetsModal();
}

// ---- Recurring transactions ----

// Checks every recurring rule and generates any transactions that have come due,
// catching up on multiple missed periods if the app wasn't opened for a while.
function processRecurringTransactions() {
    if (!state.recurringRules || state.recurringRules.length === 0) return;
    const todayISO = toISODate(new Date());
    let generated = false;

    state.recurringRules.forEach(rule => {
        let safety = 0;
        while (rule.nextDueDate && rule.nextDueDate <= todayISO && safety < 60) {
            const newTx = {
                id: Date.now() + Math.floor(Math.random() * 100000),
                date: formatDateNice(rule.nextDueDate),
                note: `${rule.note} (Recurring)`,
                amount: rule.amount,
                type: rule.type
            };

            if (rule.type === 'transfer') {
                newTx.fromAccountId = rule.fromAccountId;
                newTx.toAccountId = rule.toAccountId;
                newTx.category = 'Transfer';
                const fromAcc = state.accounts.find(a => a.id === rule.fromAccountId);
                const toAcc = state.accounts.find(a => a.id === rule.toAccountId);
                if (fromAcc) fromAcc.balance -= rule.amount;
                if (toAcc) toAcc.balance += rule.amount;
            } else {
                newTx.accountId = rule.accountId;
                newTx.category = rule.category;
                const acc = state.accounts.find(a => a.id === rule.accountId);
                if (acc) {
                    if (rule.type === 'income') acc.balance += rule.amount;
                    else if (rule.type === 'expense') acc.balance -= rule.amount;
                }
            }

            state.transactions.push(newTx);
            rule.nextDueDate = addInterval(rule.nextDueDate, rule.frequency);
            generated = true;
            safety++;
        }
    });

    if (generated) saveState();
}

function renderRecurringModal() {
    const container = document.getElementById('recurring-list');
    if (!container) return;
    const rules = state.recurringRules || [];

    container.innerHTML = rules.map(r => {
        let target = '';
        if (r.type === 'transfer') {
            const fromAcc = state.accounts.find(a => a.id === r.fromAccountId);
            const toAcc = state.accounts.find(a => a.id === r.toAccountId);
            target = `${fromAcc ? fromAcc.name : '?'} → ${toAcc ? toAcc.name : '?'}`;
        } else {
            const acc = state.accounts.find(a => a.id === r.accountId);
            target = acc ? acc.name : 'General';
        }
        const sign = r.type === 'income' ? '+' : r.type === 'expense' ? '-' : '';
        const freqLabel = r.frequency.charAt(0).toUpperCase() + r.frequency.slice(1);

        return `
            <div class="list-item" style="padding:8px 0; border-bottom:1px solid #eee;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <strong>${r.note}</strong> <span style="font-size:0.8em; color:#666;">(${target})</span><br>
                        <span style="font-size:0.85em;">${sign}${formatMoney(r.amount)} — ${freqLabel}</span><br>
                        <span style="font-size:0.8em; color:#666;">Next: ${formatDateNice(r.nextDueDate)}</span>
                    </div>
                    <button class="delete-recurring-btn" data-id="${r.id}" style="background:none; border:1px solid #000; padding:2px 6px; cursor:pointer;" title="Stop this recurring transaction">×</button>
                </div>
            </div>
        `;
    }).join('') || '<p>No recurring transactions set up.</p>';
}

// ---- Loan interest auto-accrual ----

// Walks each interest-bearing loan forward month by month from its last accrual date,
// compounding monthly interest onto the outstanding balance and logging each accrual.
function processLoanInterestAccrual() {
    if (!state.loans || state.loans.length === 0) return;
    const todayISO = toISODate(new Date());
    let changed = false;

    state.loans.forEach(loan => {
        if (!loan.interestRate || loan.interestRate <= 0) return;
        if (!loan.lastAccrualDate) {
            loan.lastAccrualDate = todayISO;
            return;
        }

        let safety = 0;
        while (safety < 600) {
            const nextAccrualDate = addInterval(loan.lastAccrualDate, 'monthly');
            if (nextAccrualDate > todayISO) break;

            const monthlyInterest = Math.round(Number(loan.amount || 0) * (loan.interestRate / 100 / 12) * 100) / 100;
            if (monthlyInterest > 0) {
                if (!loan.history) loan.history = [];
                loan.amount = Number(loan.amount || 0) + monthlyInterest;
                loan.history.push({
                    id: Date.now() + Math.floor(Math.random() * 100000),
                    amount: monthlyInterest,
                    date: formatDateNice(nextAccrualDate),
                    note: 'Interest Accrued (auto)',
                    kind: 'interest'
                });
                changed = true;
            }
            loan.lastAccrualDate = nextAccrualDate;
            safety++;
        }
    });

    if (changed) saveState();
}

// ---- Budgets ----

function renderBudgetsModal() {
    const container = document.getElementById('budgets-list');
    if (!container) return;

    const currentMonthKey = getMonthKey(new Date());
    const spendByCategory = {};
    state.transactions.forEach(t => {
        if (t.type === 'expense' && getMonthKey(t.date) === currentMonthKey) {
            spendByCategory[t.category] = (spendByCategory[t.category] || 0) + Number(t.amount || 0);
        }
    });

    container.innerHTML = state.expenseCategories.map(cat => {
        const limit = (state.budgets && state.budgets[cat]) || 0;
        const spent = spendByCategory[cat] || 0;
        const pct = limit > 0 ? Math.min(100, (spent / limit) * 100) : 0;
        const isOver = limit > 0 && spent > limit;
        const barColor = isOver ? '#ff3b30' : (pct > 80 ? '#ff9500' : '#000');

        return `
            <div style="padding:10px 0; border-bottom:1px solid #eee;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                    <strong>${cat}</strong>
                    <button class="set-budget-btn" data-cat="${cat}" style="background:#f4f4f4; border:1px solid #000; padding:2px 6px; cursor:pointer; font-size:0.75em;">${limit > 0 ? 'Edit Limit' : 'Set Limit'}</button>
                </div>
                ${limit > 0 ? `
                    <div class="budget-bar-track">
                        <div class="budget-bar-fill" style="width:${pct}%; background:${barColor};"></div>
                    </div>
                    <div style="font-size:0.8em; color:${isOver ? '#ff3b30' : '#555'}; margin-top:3px;">
                        ${formatMoney(spent)} of ${formatMoney(limit)} spent this month${isOver ? ' — ⚠️ Over budget!' : ''}
                    </div>
                ` : `<div style="font-size:0.8em; color:#999;">No limit set</div>`}
            </div>
        `;
    }).join('') || '<p>No expense categories yet. Add one first in Categories.</p>';
}

function renderTotals() {
    const totalAccounts = state.accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const totalWealth = state.wealth.reduce((sum, w) => sum + Number(w.value || 0), 0);
    
    let totalDebts = 0;
    let totalReceivables = 0;

    state.loans.forEach(l => {
        const amt = Number(l.amount !== undefined ? l.amount : l.originalAmount || 0);
        if (l.type === 'taken') {
            totalDebts += amt;
        } else if (l.type === 'given') {
            totalReceivables += amt;
        }
    });

    const netWorth = totalAccounts + totalWealth + totalReceivables - totalDebts;

    let container = document.getElementById('dashboard-totals');
    if (!container) {
        const main = document.getElementById('page-dashboard');
        if (main) {
            container = document.createElement('div');
            container.id = 'dashboard-totals';
            main.prepend(container);
        }
    }

    if (container) {
        container.innerHTML = `
            <div style="background:#f4f4f4; padding:15px; margin-bottom:15px; border-radius:8px; border:1px solid #ddd;">
                <div style="font-size: 1.2em; font-weight: bold; margin-bottom: 5px;">Net Worth: ${formatMoney(netWorth)}</div>
                <div style="font-size: 0.9em; color: #555;">
                    Accounts: ${formatMoney(totalAccounts)} | Assets: ${formatMoney(totalWealth)} | Receivables: ${formatMoney(totalReceivables)} | Debts: ${formatMoney(totalDebts)}
                </div>
            </div>
        `;
    }
}

function renderAccounts() {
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
                <span>${formatMoney(acc.balance)}</span>
                <button class="edit-acc-btn" data-id="${acc.id}" style="background:#f4f4f4; border:1px solid #000; padding: 2px 6px; cursor:pointer; font-size:0.8em;" title="Edit account">✏️</button>
                <button class="delete-acc-btn" data-id="${acc.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;">×</button>
            </div>
        </div>
    `).join('') || '<p>No accounts found.</p>';
}

// Renders a transaction list into any container. `limit` caps how many are shown
// (null/undefined = show all). `countElId`, if given, is updated with the record count.
// Returns an epoch-ms sort key for a date-like value, falling back to an id-based
// timestamp (Date.now() at creation time) when the date string can't be parsed.
function getSortKey(dateStr, fallbackId) {
    const d = new Date(dateStr);
    if (!isNaN(d)) return d.getTime();
    return Number(fallbackId) || 0;
}

// Merges regular transactions with loan history (payments + interest) into a single
// date-sorted feed. Wealth updates are intentionally excluded — they're valuation changes,
// not money movements, so they stay on the Wealth page only.
function buildUnifiedFeed() {
    const feed = [];

    state.transactions.forEach(t => {
        feed.push({ source: 'transaction', id: t.id, sortKey: getSortKey(t.date, t.id), data: t });
    });

    state.loans.forEach(loan => {
        (loan.history || []).forEach(h => {
            feed.push({ source: 'loan', id: h.id, sortKey: getSortKey(h.date, h.id), data: h, loanName: loan.name });
        });
    });

    feed.sort((a, b) => b.sortKey - a.sortKey);
    return feed;
}

function renderTransactionsList(containerId, limit, countElId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let feed = buildUnifiedFeed();

    if (state.searchFilterType && state.searchFilterType !== 'all') {
        // Loan/wealth entries don't have an income/expense/transfer type, so a specific filter hides them
        feed = feed.filter(item => item.source === 'transaction' && item.data.type === state.searchFilterType);
    }

    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        feed = feed.filter(item => {
            const h = item.data;
            const label = item.source === 'loan' ? item.loanName : item.data.category;
            return (h.note && h.note.toLowerCase().includes(q)) ||
                (h.date && h.date.toLowerCase().includes(q)) ||
                (label && label.toLowerCase().includes(q)) ||
                (h.amount && h.amount.toString().includes(q));
        });
    }

    if (containerId === 'full-tx-list' && state.monthFilter && state.monthFilter !== 'all') {
        feed = feed.filter(i => { const d = new Date(i.data.date); return !isNaN(d) && (String(state.monthFilter).length === 4 ? String(d.getFullYear()) === String(state.monthFilter) : (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')) === state.monthFilter); });
    }
    if (containerId === 'full-tx-list') { state._txTotal = feed.length; limit = state.txShown || 20; }

    const countEl = document.getElementById(countElId) || document.getElementById('tx-count');
    if (countEl) countEl.innerText = `${feed.length} records`;

    let displayData = limit ? feed.slice(0, limit) : feed;

    container.innerHTML = displayData.map((item) => {
        if (item.source === 'transaction') {
            const t = item.data;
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
                <div class="list-item" data-sk="${item.sortKey}" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #eee;">
                    <div>
                        <strong>${formatDayMD(t.date)}</strong> <span style="font-size:0.8em; color:#666;">${accountDetailText}</span><br>
                        <span style="font-size:0.85em; background:#eee; padding:1px 4px; border-radius:3px;">${t.category || 'General'}</span> 
                        <span>${t.note || ''}</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span style="color:${color}; font-weight:bold; margin-right:4px;">${sign}${formatMoney(t.amount)}</span>
                        <button class="edit-tx-btn" data-id="${t.id}" style="background:#f4f4f4; border:1px solid #000; padding: 2px 6px; cursor:pointer; font-size:0.8em;" title="Edit transaction">✏️</button>
                        <button class="delete-tx-btn" data-id="${t.id}" style="background:none; border:1px solid #000; padding: 2px 6px; cursor:pointer;" title="Delete single transaction">×</button>
                    </div>
                </div>
            `;
        }

        // Loan history entry (payment or interest accrual)
        const h = item.data;
        const isInterest = h.kind === 'interest';
        const sign = isInterest ? '+' : '-';
        const color = isInterest ? '#ff3b30' : 'green';
        const tag = isInterest ? 'Loan Interest' : 'Loan Payment';

        return `
            <div class="list-item" data-sk="${item.sortKey}" style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #eee;">
                <div>
                    <strong>${h.date}</strong> <span style="font-size:0.8em; color:#666;">[🏦 ${item.loanName}]</span><br>
                    <span style="font-size:0.85em; background:#eee; padding:1px 4px; border-radius:3px;">${tag}</span> 
                    <span>${h.note || ''}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                    <span style="color:${color}; font-weight:bold; margin-right:4px;">${sign}${formatMoney(h.amount)}</span>
                    <button class="goto-loans-btn" style="background:#f4f4f4; border:1px solid #000; padding: 2px 6px; cursor:pointer; font-size:0.8em;" title="Manage in Loans">→</button>
                </div>
            </div>
        `;
    }).join('') || '<p>No transactions found.</p>';
}

function renderWealthList(containerId, limit) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let data = state.wealth;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(w => w.name.toLowerCase().includes(q) || w.value.toString().includes(q));
    }
    data = data.slice().reverse();
    let displayData = limit ? data.slice(0, limit) : data;
    container.innerHTML = displayData.map(w => {
        let historyHtml = '';
        if (w.history && w.history.length > 0) {
            historyHtml = `
                <div style="margin-top: 6px; padding-left: 10px; border-left: 2px solid #ccc; font-size: 0.8em; color: #555;">
                    <strong>Asset History:</strong>
                    ${w.history.map(h => {
                        const sign = h.amount >= 0 ? '+' : '';
                        const color = h.amount >= 0 ? 'green' : 'red';
                        return `
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3px;">
                                <span>📅 ${h.date} — ${h.note} (<strong style="color:${color};">${sign}${formatMoney(h.amount)}</strong>)</span>
                                <button class="delete-wealth-history-btn" data-wealth-id="${w.id}" data-history-id="${h.id}" style="background:none; border:1px solid #888; padding: 0 4px; cursor:pointer; font-size:0.8em;" title="Delete this entry">×</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }

        return `
            <div class="list-item" style="padding: 8px 0; border-bottom: 1px solid #eee;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <strong>${w.name}</strong>${w.dateAdded ? ` <span style="font-size:0.75em; color:#888;">(Added: ${formatDayMD(w.dateAdded)})</span>` : ''}<br>
                        <span style="font-size:0.85em;">Current Value: <strong>${formatMoney(w.value)}</strong></span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <button class="update-wealth-btn fbtn" data-id="${w.id}">+ Update</button>
                        <button class="delete-wealth-btn" data-id="${w.id}" style="background:none; border:1px solid #ff5c7a; color:#ff5c7a; padding: 2px 8px; margin-left:10px; cursor:pointer;" title="Delete asset">×</button>
                    </div>
                </div>
                ${historyHtml}
            </div>
        `;
    }).join('') || '<p>No wealth entries recorded.</p>';
}

function renderLoansList(containerId, limit) {
    const container = document.getElementById(containerId);
    if (!container) return;
    let data = state.loans;
    if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        data = data.filter(l => l.name.toLowerCase().includes(q) || l.amount.toString().includes(q));
    }
    data = data.slice().reverse();
    let displayData = limit ? data.slice(0, limit) : data;
    container.innerHTML = displayData.map(l => {
        const currentAmount = l.amount !== undefined ? l.amount : l.originalAmount;
        const interestText = l.interestRate ? ` | Interest: ${l.interestRate}%` : '';
        
        let historyHtml = '';
        if (l.history && l.history.length > 0) {
            historyHtml = `
                <div style="margin-top: 6px; padding-left: 10px; border-left: 2px solid #ccc; font-size: 0.8em; color: #555;">
                    <strong>Payment History:</strong>
                    ${l.history.map(h => {
                        const isInterest = h.kind === 'interest';
                        const sign = isInterest ? '+' : '-';
                        const color = isInterest ? '#ff3b30' : 'green';
                        return `
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:3px;">
                                <span>📅 ${h.date} — ${h.note} (<strong style="color:${color};">${sign}${formatMoney(h.amount)}</strong>)</span>
                                <button class="delete-loan-payment-btn" data-loan-id="${l.id}" data-payment-id="${h.id}" style="background:none; border:1px solid #888; padding: 0 4px; cursor:pointer; font-size:0.8em;" title="Delete this entry">×</button>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
        }

        return `
            <div class="list-item" style="padding: 8px 0; border-bottom: 1px solid #eee;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div style="flex:1; min-width:0;">
                        <strong>${l.emoji || '👤'} ${l.name}</strong> <span style="font-size:0.8em; font-weight:bold; color:${l.type === 'given' ? '#39ff78' : '#ffb020'};">(${l.type === 'given' ? 'Given' : 'Taken'}${interestText})</span>${l.dateAdded ? ` <span style="font-size:0.75em; color:#888;">(Since: ${formatDayMD(l.dateAdded)})</span>` : ''}
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <button class="pay-loan-btn fbtn ${l.type === 'given' ? 'ok' : ''}" data-id="${l.id}">${l.type === 'given' ? '+ Received' : '+ Paid'}</button>
                        <button class="delete-loan-btn" data-id="${l.id}" style="background:none; border:1px solid #ff5c7a; color:#ff5c7a; padding: 2px 8px; margin-left:10px; cursor:pointer;" title="Delete entire loan">×</button>
                    </div>
                </div>
                ${historyHtml}
            </div>
        `;
    }).join('') || '<p>No active loans.</p>';
}

function populateDropdowns() {
    const accountSelect = document.getElementById('tx-account');
    if (accountSelect) {
        accountSelect.innerHTML = state.accounts.map(a => `<option value="${a.id}">${a.name} (${formatMoney(a.balance)})</option>`).join('');
    }
    updateCategoryDropdown();
}

function updateCategoryDropdown() {
    const type = document.getElementById('tx-type')?.value;
    const categorySelect = document.getElementById('tx-category');
    if (!categorySelect) return;

    let list = type === 'income' ? state.incomeCategories : state.expenseCategories;
    categorySelect.innerHTML = list.map(c => `<option value="${c}">${c}</option>`).join('');
}

function renderCategoriesModal() {
    const incomeContainer = document.getElementById('income-categories-list');
    const expenseContainer = document.getElementById('expense-categories-list');

    if (incomeContainer) {
        incomeContainer.innerHTML = state.incomeCategories.map((c, index) => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 0; border-bottom:1px solid #eee;">
                <span>${c}</span>
                <button class="del-income-cat" data-index="${index}" style="background:none; border:1px solid #000; padding:0 5px; cursor:pointer;">×</button>
            </div>
        `).join('') || '<p style="font-size:0.85em; color:#666;">No income categories</p>';
    }

    if (expenseContainer) {
        expenseContainer.innerHTML = state.expenseCategories.map((c, index) => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 0; border-bottom:1px solid #eee;">
                <span>${c}</span>
                <button class="del-expense-cat" data-index="${index}" style="background:none; border:1px solid #000; padding:0 5px; cursor:pointer;">×</button>
            </div>
        `).join('') || '<p style="font-size:0.85em; color:#666;">No expense categories</p>';
    }
}

function generateFinancialReport() {
    const totalAccounts = state.accounts.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const totalWealth = state.wealth.reduce((sum, w) => sum + Number(w.value || 0), 0);
    
    let totalDebts = 0;
    let totalReceivables = 0;
    state.loans.forEach(l => {
        const amt = Number(l.amount !== undefined ? l.amount : l.originalAmount || 0);
        if (l.type === 'taken') totalDebts += amt;
        else if (l.type === 'given') totalReceivables += amt;
    });
    
    let totalIncome = 0;
    let totalExpense = 0;
    
    state.transactions.forEach(t => {
        if (t.type === 'income') totalIncome += Number(t.amount || 0);
        if (t.type === 'expense') totalExpense += Number(t.amount || 0);
    });

    const container = document.getElementById('report-summary-content');
    if (container) {
        container.innerHTML = `
            <p><strong>Total Income:</strong> ${formatMoney(totalIncome)}</p>
            <p><strong>Total Expenses:</strong> ${formatMoney(totalExpense)}</p>
            <p><strong>Net Balance (Accounts):</strong> ${formatMoney(totalAccounts)}</p>
            <p><strong>Total Assets:</strong> ${formatMoney(totalWealth)}</p>
            <p><strong>Total Receivables (Loans Given):</strong> ${formatMoney(totalReceivables)}</p>
            <p><strong>Total Liabilities/Debts (Loans Taken):</strong> ${formatMoney(totalDebts)}</p>
            <hr style="margin:10px 0;">
            <p><strong>Net Worth:</strong> ${formatMoney(totalAccounts + totalWealth + totalReceivables - totalDebts)}</p>
        `;
    }
}

// ---- PWA install prompt (registered at top level to catch early browser events) ----
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('install-app-btn');
    if (btn) btn.style.display = 'block';
});

window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const btn = document.getElementById('install-app-btn');
    if (btn) btn.style.display = 'none';
});

document.addEventListener('DOMContentLoaded', () => {
    migrateLegacyDates();
    migrateMissingWealthLoanDates();
    processRecurringTransactions();
    processLoanInterestAccrual();
    renderAll();

    // ---- Lock screen ----
    const unlockBtn = document.getElementById('unlock-btn');
    const lockPassInput = document.getElementById('lock-pass-input');
    const lockError = document.getElementById('lock-error');

    function attemptUnlock() {
        const stored = localStorage.getItem('manskit_lock_password');
        const entered = lockPassInput ? lockPassInput.value : '';
        if (stored && entered === stored) {
            document.documentElement.classList.remove('app-locked');
            if (lockPassInput) lockPassInput.value = '';
            if (lockError) lockError.innerText = '';
        } else {
            if (lockError) lockError.innerText = 'Incorrect password. Please try again.';
            if (lockPassInput) { lockPassInput.value = ''; lockPassInput.focus(); }
        }
    }

    if (unlockBtn) unlockBtn.addEventListener('click', attemptUnlock);
    if (lockPassInput) {
        lockPassInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') attemptUnlock();
        });
    }

    // "Forgot Password?" — since this is an offline app with no server, there's no automated
    // OTP email. Instead, a recovery code (shown once, when the password is first set) can be
    // entered here to reset the password. If a recovery email was given, the code can also be
    // sent via the device's own mail app (mailto:) at setup time, for safekeeping.
    const forgotPassBtn = document.getElementById('forgot-pass-btn');
    if (forgotPassBtn) {
        forgotPassBtn.addEventListener('click', () => {
            const storedCode = localStorage.getItem('manskit_recovery_code');
            if (!storedCode) {
                alert("No recovery code was set up for this app. If you can't remember your password, go to Settings > Danger Zone > Clear All Data to start fresh (this erases everything).");
                return;
            }
            const entered = prompt('Enter your recovery code (shown to you when you first set your password):');
            if (entered === null) return;

            if (entered.trim().toUpperCase() === storedCode) {
                const newPass = prompt('Recovery code correct! Enter a new password:');
                if (newPass) {
                    localStorage.setItem('manskit_lock_password', newPass);
                    document.documentElement.classList.remove('app-locked');
                    if (lockError) lockError.innerText = '';
                    alert('Password reset. You are now unlocked.');
                }
            } else {
                alert('Incorrect recovery code.');
            }
        });
    }

    // ---- Settings: password lock setup ----
    const lockToggle = document.getElementById('setting-lock-toggle');
    const passwordSetupBox = document.getElementById('password-setup-box');
    const setNewPasswordInput = document.getElementById('set-new-password');
    const recoveryEmailInput = document.getElementById('recovery-email-input');
    const savePassBtn = document.getElementById('save-pass-btn');
    const lockStatusText = document.getElementById('lock-status-text');

    function syncLockSettingsUI() {
        const hasPassword = !!localStorage.getItem('manskit_lock_password');
        if (lockToggle) lockToggle.checked = hasPassword;
        if (passwordSetupBox) passwordSetupBox.style.display = hasPassword ? 'block' : 'none';
        if (setNewPasswordInput) setNewPasswordInput.placeholder = hasPassword ? 'Change Password' : 'Set Password';
        if (recoveryEmailInput) recoveryEmailInput.value = localStorage.getItem('manskit_recovery_email') || '';
        if (lockStatusText) lockStatusText.innerText = hasPassword ? 'Password lock is currently ON.' : '';
    }

    if (lockToggle) {
        lockToggle.addEventListener('change', () => {
            const hasPassword = !!localStorage.getItem('manskit_lock_password');
            if (lockToggle.checked) {
                if (passwordSetupBox) passwordSetupBox.style.display = 'block';
            } else if (hasPassword) {
                if (confirm('Remove password lock from this app?')) {
                    localStorage.removeItem('manskit_lock_password');
                    localStorage.removeItem('manskit_recovery_code');
                    localStorage.removeItem('manskit_recovery_email');
                    document.documentElement.classList.remove('app-locked');
                    syncLockSettingsUI();
                } else {
                    lockToggle.checked = true;
                }
            } else {
                if (passwordSetupBox) passwordSetupBox.style.display = 'none';
            }
        });
    }

    if (savePassBtn) {
        savePassBtn.addEventListener('click', () => {
            const val = setNewPasswordInput ? setNewPasswordInput.value : '';
            if (!val) {
                alert('Please enter a password.');
                return;
            }

            const recoveryEmail = recoveryEmailInput ? recoveryEmailInput.value.trim() : '';
            const recoveryCode = Math.random().toString(36).slice(2, 10).toUpperCase();

            localStorage.setItem('manskit_lock_password', val);
            localStorage.setItem('manskit_recovery_code', recoveryCode);
            if (recoveryEmail) {
                localStorage.setItem('manskit_recovery_email', recoveryEmail);
            } else {
                localStorage.removeItem('manskit_recovery_email');
            }

            if (setNewPasswordInput) setNewPasswordInput.value = '';

            alert(`Password saved.\n\nYour recovery code is: ${recoveryCode}\n\nWrite this down or email it to yourself now — it's the only way back in if you forget your password. There's no server involved, so MANSKIT can't reset it any other way.`);

            if (recoveryEmail) {
                if (confirm("Email this recovery code to yourself now using your device's mail app?")) {
                    const subject = encodeURIComponent('Your MANSKIT Recovery Code');
                    const body = encodeURIComponent(`Your MANSKIT app recovery code is: ${recoveryCode}\n\nKeep this safe — you'll need it if you ever forget your MANSKIT password. This code can't be recovered any other way.`);
                    window.location.href = `mailto:${recoveryEmail}?subject=${subject}&body=${body}`;
                }
            }

            syncLockSettingsUI();
        });
    }

    // ---- Settings: Danger Zone — clear all data ----
    const clearAllDataBtn = document.getElementById('clear-all-data-btn');
    if (clearAllDataBtn) {
        clearAllDataBtn.addEventListener('click', () => {
            const storedPassword = localStorage.getItem('manskit_lock_password');

            if (storedPassword) {
                const entered = prompt('Enter your security password to confirm wiping all data:');
                if (entered === null) return;
                if (entered !== storedPassword) {
                    alert('Incorrect password. Data was NOT cleared.');
                    return;
                }
            } else if (!verifyAndDelete('ALL APP DATA (accounts, transactions, wealth, loans, categories, budgets)')) {
                alert('Verification code incorrect or cancelled. Data was NOT cleared.');
                return;
            }

            if (!confirm('Final warning: this permanently erases EVERYTHING in MANSKIT on this device. This cannot be undone. Continue?')) {
                return;
            }

            [
                'manskit_accounts', 'manskit_tx', 'manskit_wealth', 'manskit_loans',
                'manskit_income_cats', 'manskit_expense_cats', 'manskit_recurring', 'manskit_budgets',
                'manskit_lock_password', 'manskit_recovery_code', 'manskit_recovery_email'
            ].forEach(key => localStorage.removeItem(key));

            alert('All data has been cleared. The app will now reload.');
            window.location.reload();
        });
    }

    // ---- PWA install button ----
    const installBtn = document.getElementById('install-app-btn');
    if (installBtn) {
        const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
        if (isIOS && !isStandalone) installBtn.style.display = 'block';

        installBtn.addEventListener('click', async () => {
            if (deferredInstallPrompt) {
                deferredInstallPrompt.prompt();
                await deferredInstallPrompt.userChoice;
                deferredInstallPrompt = null;
                installBtn.style.display = 'none';
            } else if (isIOS) {
                alert('To install MANSKIT: tap the Share icon in Safari, then "Add to Home Screen".');
            } else {
                alert("Installation isn't available right now — it may already be installed, or your browser doesn't support it here.");
            }
        });
    }

    // Auto-capitalize the first letter of every word in free-text fields
    ['tx-note', 'acc-name', 'wealth-name', 'loan-name', 'new-cat-name'].forEach(id => {
        attachAutoCapitalize(document.getElementById(id));
    });

    const searchInput = document.getElementById('global-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.searchQuery = e.target.value;
            renderAll();
        });
    }

    const searchFilterSelect = document.getElementById('search-filter-type');
    if (searchFilterSelect) {
        searchFilterSelect.addEventListener('change', (e) => {
            state.searchFilterType = e.target.value;
            renderAll();
        });
    }

    document.querySelectorAll('[data-modal]').forEach(btn => {
        btn.addEventListener('click', () => {
            const modalId = btn.getAttribute('data-modal');
            const modal = document.getElementById(modalId);
            if (modal) modal.style.display = 'flex';
            
            if (modalId === 'add-tx-modal') {
                if (!state.editingTxId) {
                    const dateInput = document.getElementById('tx-date');
                    if (dateInput) {
                        dateInput.value = toISODate(new Date());
                    }
                    document.getElementById('tx-note').value = '';
                    document.getElementById('tx-amount').value = '';
                    document.getElementById('tx-type').value = 'expense';
                    const recurringSelect = document.getElementById('tx-recurring');
                    if (recurringSelect) recurringSelect.value = 'none';
                    const recurringBox = document.getElementById('recurring-box');
                    if (recurringBox) recurringBox.style.display = 'block';
                    const txModalTitle = document.getElementById('tx-modal-title');
                    if (txModalTitle) txModalTitle.innerText = 'Add Transaction';
                }
                populateDropdowns();
                updateTransactionFormUI();
            } else if (modalId === 'report-modal') {
                generateFinancialReport();
            } else if (modalId === 'categories-modal') {
                renderCategoriesModal();
            } else if (modalId === 'settings-modal') {
                syncLockSettingsUI();
            } else if (modalId === 'recurring-modal') {
                renderRecurringModal();
            } else if (modalId === 'budgets-modal') {
                renderBudgetsModal();
            } else if (modalId === 'add-account-modal') {
                state.editingAccId = null;
                document.getElementById('acc-name').value = '';
                document.getElementById('acc-balance').value = '';
                document.getElementById('account-modal-title').innerText = 'Add Account';
                document.getElementById('save-acc-btn').innerText = 'Save Account';
            } else if (modalId === 'add-wealth-modal') {
                const wealthDateInput = document.getElementById('wealth-date');
                if (wealthDateInput && !wealthDateInput.value) wealthDateInput.value = toISODate(new Date());
            } else if (modalId === 'add-loan-modal') {
                const loanDateInput = document.getElementById('loan-date');
                if (loanDateInput && !loanDateInput.value) loanDateInput.value = toISODate(new Date());
            }
        });
    });

    const nowDateBtn = document.getElementById('now-date-btn');
    if (nowDateBtn) {
        nowDateBtn.addEventListener('click', () => {
            const dateInput = document.getElementById('tx-date');
            if (dateInput) {
                dateInput.value = toISODate(new Date());
            }
        });
    }

    document.querySelectorAll('.closeModal').forEach(btn => {
        btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-target');
            const modal = document.getElementById(target);
            if (modal) modal.style.display = 'none';
            if (target === 'add-tx-modal') {
                state.editingTxId = null;
                const txModalTitle = document.getElementById('tx-modal-title');
                if (txModalTitle) txModalTitle.innerText = 'Add Transaction';
                const recurringBox = document.getElementById('recurring-box');
                if (recurringBox) recurringBox.style.display = 'block';
            }
            if (target === 'add-account-modal') {
                state.editingAccId = null;
                document.getElementById('account-modal-title').innerText = 'Add Account';
                document.getElementById('save-acc-btn').innerText = 'Save Account';
            }
        });
    });

    const typeSelect = document.getElementById('tx-type');
    if (typeSelect) {
        typeSelect.addEventListener('change', () => {
            updateCategoryDropdown();
            updateTransactionFormUI();
        });
    }

    function updateTransactionFormUI() {
        const type = document.getElementById('tx-type')?.value;
        const singleAccountBox = document.getElementById('single-account-box');
        const categoryBox = document.getElementById('category-box');
        const transferContainer = document.getElementById('transfer-accounts-container');

        if (type === 'transfer') {
            if (singleAccountBox) singleAccountBox.style.display = 'none';
            if (categoryBox) categoryBox.style.display = 'none';
            if (transferContainer) {
                transferContainer.style.display = 'block';
                const optionsHtml = state.accounts.map(a => `<option value="${a.id}">${a.name} (${formatMoney(a.balance)})</option>`).join('');
                document.getElementById('transfer-from-account').innerHTML = optionsHtml;
                document.getElementById('transfer-to-account').innerHTML = optionsHtml;
            }
        } else {
            if (singleAccountBox) singleAccountBox.style.display = 'block';
            if (categoryBox) categoryBox.style.display = 'block';
            if (transferContainer) transferContainer.style.display = 'none';
        }
    }

    document.querySelectorAll('[data-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
            const section = btn.getAttribute('data-toggle');
            state.showAll[section] = !state.showAll[section];
            renderAll();
        });
    });

    // Page navigation (bottom nav + "View All" links + back buttons)
    document.querySelectorAll('[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
            showPage(btn.getAttribute('data-page'));
        });
    });

    const saveTxBtn = document.getElementById('save-tx-btn');
    if (saveTxBtn) {
        saveTxBtn.addEventListener('click', () => {
            const dateInputVal = document.getElementById('tx-date').value.trim();
            const date = dateInputVal ? formatDateNice(dateInputVal) : formatDateNice(toISODate(new Date()));
            
            const note = document.getElementById('tx-note').value || 'Transaction';
            const amount = parseFloat(document.getElementById('tx-amount').value) || 0;
            const type = document.getElementById('tx-type').value;

            if (amount <= 0) {
                alert('Please enter a valid amount.');
                return;
            }

            if (state.editingTxId) {
                const oldTx = state.transactions.find(t => t.id === state.editingTxId);
                if (oldTx) {
                    if (oldTx.type === 'transfer') {
                        const oldFromAcc = state.accounts.find(a => a.id === oldTx.fromAccountId);
                        const oldToAcc = state.accounts.find(a => a.id === oldTx.toAccountId);
                        if (oldFromAcc) oldFromAcc.balance += oldTx.amount;
                        if (oldToAcc) oldToAcc.balance -= oldTx.amount;
                    } else {
                        const oldAcc = state.accounts.find(a => a.id === oldTx.accountId);
                        if (oldAcc) {
                            if (oldTx.type === 'income') oldAcc.balance -= oldTx.amount;
                            else if (oldTx.type === 'expense') oldAcc.balance += oldTx.amount;
                        }
                    }
                }
            }

            let txId = state.editingTxId ? state.editingTxId : Date.now();
            let newTx = { id: txId, date, note, amount, type };

            if (type === 'transfer') {
                const fromAccId = parseInt(document.getElementById('transfer-from-account').value);
                const toAccId = parseInt(document.getElementById('transfer-to-account').value);
                
                if (fromAccId === toAccId) {
                    alert('Cannot transfer funds to the same account!');
                    return;
                }

                const fromAcc = state.accounts.find(a => a.id === fromAccId);
                const toAcc = state.accounts.find(a => a.id === toAccId);
                if (fromAcc && toAcc) {
                    fromAcc.balance -= amount;
                    toAcc.balance += amount;
                }
                newTx.fromAccountId = fromAccId;
                newTx.toAccountId = toAccId;
                newTx.category = 'Transfer';
            } else {
                const category = document.getElementById('tx-category').value || 'General';
                const accountId = parseInt(document.getElementById('tx-account').value);
                const account = state.accounts.find(a => a.id === accountId);
                if (account) {
                    if (type === 'income') account.balance += amount;
                    else if (type === 'expense') account.balance -= amount;
                }
                newTx.accountId = accountId;
                newTx.category = category;
            }

            const wasEditing = !!state.editingTxId;

            if (state.editingTxId) {
                const index = state.transactions.findIndex(t => t.id === state.editingTxId);
                if (index !== -1) {
                    state.transactions[index] = newTx;
                }
                state.editingTxId = null;
            } else {
                state.transactions.push(newTx);
            }

            // Set up a recurring rule if the user picked a repeat frequency on a brand-new transaction
            if (!wasEditing) {
                const recurringFreq = document.getElementById('tx-recurring')?.value;
                if (recurringFreq && recurringFreq !== 'none') {
                    const rule = {
                        id: Date.now() + 1,
                        note,
                        amount,
                        type,
                        category: newTx.category,
                        accountId: newTx.accountId,
                        fromAccountId: newTx.fromAccountId,
                        toAccountId: newTx.toAccountId,
                        frequency: recurringFreq,
                        nextDueDate: addInterval(toISODate(new Date()), recurringFreq)
                    };
                    state.recurringRules.push(rule);
                }
            }

            // Budget alert: warn if this expense pushed the category over its monthly limit
            if (type === 'expense' && state.budgets && state.budgets[newTx.category]) {
                const limit = state.budgets[newTx.category];
                const monthKey = getMonthKey(new Date());
                const spent = state.transactions
                    .filter(t => t.type === 'expense' && t.category === newTx.category && getMonthKey(t.date) === monthKey)
                    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
                if (spent > limit) {
                    alert(`⚠️ Budget Alert: You've exceeded your monthly limit for "${newTx.category}" (${formatMoney(spent)} of ${formatMoney(limit)}).`);
                }
            }

            saveState();
            renderAll();
            
            document.getElementById('add-tx-modal').style.display = 'none';
            document.getElementById('tx-note').value = '';
            document.getElementById('tx-amount').value = '';
            const txModalTitle = document.getElementById('tx-modal-title');
            if (txModalTitle) txModalTitle.innerText = 'Add Transaction';
            const recurringBox = document.getElementById('recurring-box');
            if (recurringBox) recurringBox.style.display = 'block';
        });
    }

    const saveCatBtn = document.getElementById('save-cat-btn');
    if (saveCatBtn) {
        saveCatBtn.addEventListener('click', () => {
            const name = document.getElementById('new-cat-name').value.trim();
            const type = document.getElementById('new-cat-type').value;
            if (name) {
                if (type === 'income') {
                    if (!state.incomeCategories.includes(name)) state.incomeCategories.push(name);
                } else {
                    if (!state.expenseCategories.includes(name)) state.expenseCategories.push(name);
                }
                saveState();
                renderAll();
                document.getElementById('new-cat-name').value = '';
            }
        });
    }

    const categoriesModalContent = document.getElementById('categories-modal');
    if (categoriesModalContent) {
        categoriesModalContent.addEventListener('click', (e) => {
            if (e.target.classList.contains('del-income-cat')) {
                const index = parseInt(e.target.getAttribute('data-index'));
                state.incomeCategories.splice(index, 1);
                saveState();
                renderAll();
            } else if (e.target.classList.contains('del-expense-cat')) {
                const index = parseInt(e.target.getAttribute('data-index'));
                state.expenseCategories.splice(index, 1);
                saveState();
                renderAll();
            }
        });
    }

    // ---- Budgets modal ----
    document.getElementById('budgets-modal')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('set-budget-btn')) {
            const cat = e.target.getAttribute('data-cat');
            const current = (state.budgets && state.budgets[cat]) || '';
            const input = prompt(`Set monthly budget limit for "${cat}" (₹). Enter 0 to remove the limit:`, current || '');
            if (input === null) return;

            const val = parseFloat(input);
            if (isNaN(val) || val < 0) {
                alert('Please enter a valid amount.');
                return;
            }

            if (!state.budgets) state.budgets = {};
            if (val === 0) {
                delete state.budgets[cat];
            } else {
                state.budgets[cat] = val;
            }
            saveState();
            renderBudgetsModal();
        }
    });

    // ---- Recurring modal ----
    document.getElementById('recurring-modal')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-recurring-btn')) {
            const id = parseInt(e.target.getAttribute('data-id'));
            if (confirm('Stop this recurring transaction? Past transactions it already created will not be removed.')) {
                state.recurringRules = state.recurringRules.filter(r => r.id !== id);
                saveState();
                renderRecurringModal();
            }
        }
    });

    const saveAccBtn = document.getElementById('save-acc-btn');
    if (saveAccBtn) {
        saveAccBtn.addEventListener('click', () => {
            const name = document.getElementById('acc-name').value;
            const balance = parseFloat(document.getElementById('acc-balance').value) || 0;
            if (name) {
                if (state.editingAccId) {
                    const acc = state.accounts.find(a => a.id === state.editingAccId);
                    if (acc) {
                        acc.name = name;
                        acc.balance = balance;
                    }
                    state.editingAccId = null;
                } else {
                    state.accounts.push({ id: Date.now(), name, balance });
                }
                saveState();
                renderAll();
                document.getElementById('add-account-modal').style.display = 'none';
                document.getElementById('acc-name').value = '';
                document.getElementById('acc-balance').value = '';
                document.getElementById('account-modal-title').innerText = 'Add Account';
                saveAccBtn.innerText = 'Save Account';
            }
        });
    }

    const saveWealthBtn = document.getElementById('save-wealth-btn');
    if (saveWealthBtn) {
        saveWealthBtn.addEventListener('click', () => {
            const name = document.getElementById('wealth-name').value.trim();
            const value = parseFloat(document.getElementById('wealth-value').value) || 0;
            if (!name || value <= 0) {
                alert('Please enter valid asset details.');
                return;
            }
            const dateInputVal = document.getElementById('wealth-date')?.value;
            const dateAdded = dateInputVal || toISODate(new Date());

            state.wealth.push({ 
                id: Date.now(), 
                name, 
                value,
                dateAdded,
                ...((document.getElementById('wealth-kind') || {}).value === 'fund' ? { kind: 'fund', invested: parseFloat((document.getElementById('wealth-invested') || {}).value) || value } : {}),
                history: []
            });
            saveState();
            renderAll();
            document.getElementById('add-wealth-modal').style.display = 'none';
            document.getElementById('wealth-name').value = '';
            document.getElementById('wealth-value').value = '';
        });
    }

    function onWealthListClick(e) {
        const id = parseInt(e.target.getAttribute('data-id'));

        if (e.target.classList.contains('update-wealth-btn')) {
            const wealthItem = state.wealth.find(w => w.id === id);
            if (!wealthItem) return;

            const changeInput = prompt(`Enter value change amount for "${wealthItem.name}" (Use negative for decrease, e.g., -500 or 1000):`);
            const changeAmount = parseFloat(changeInput);

            if (isNaN(changeAmount) || changeAmount === 0) {
                if (changeInput !== null) alert('Please enter a valid non-zero amount.');
                return;
            }

            const note = prompt('Enter a note or remarks (e.g., Valuation Appreciation, Deposit, Dividend):') || 'Asset Update';
            const date = prompt('Enter date (e.g. DD-MM-YYYY or leave blank for today):', new Date().toLocaleDateString()) || new Date().toLocaleDateString();

            if (!wealthItem.history) wealthItem.history = [];
            wealthItem.history.push({
                id: Date.now(),
                amount: changeAmount,
                date: date,
                note: note
            });

            wealthItem.value = Number(wealthItem.value || 0) + changeAmount;
            saveState();
            renderAll();
        }

        if (e.target.classList.contains('delete-wealth-history-btn')) {
            const wealthId = parseInt(e.target.getAttribute('data-wealth-id'));
            const historyId = parseInt(e.target.getAttribute('data-history-id'));
            const wealthItem = state.wealth.find(w => w.id === wealthId);

            if (wealthItem && wealthItem.history) {
                const index = wealthItem.history.findIndex(h => h.id === historyId);
                if (index !== -1) {
                    const removed = wealthItem.history[index];
                    if (confirm(`Delete record of ${formatMoney(removed.amount)} (${removed.note})? This will reverse its effect on the asset value.`)) {
                        wealthItem.value = Number(wealthItem.value || 0) - removed.amount;
                        wealthItem.history.splice(index, 1);
                        saveState();
                        renderAll();
                    }
                }
            }
        }

        if (e.target.classList.contains('delete-wealth-btn')) {
            const wealthItem = state.wealth.find(w => w.id === id);
            if (wealthItem && !verifyAndDelete(`Asset: ${wealthItem.name}`)) {
                alert('Verification code incorrect or cancelled. Deletion aborted.');
                return;
            }

            state.wealth = state.wealth.filter(w => w.id !== id);
            saveState();
            renderAll();
        }
    }
    document.getElementById('dashboard-wealth-list')?.addEventListener('click', onWealthListClick);
    document.getElementById('full-wealth-list')?.addEventListener('click', onWealthListClick);

    const saveLoanBtn = document.getElementById('save-loan-btn');
    if (saveLoanBtn) {
        saveLoanBtn.addEventListener('click', () => {
            const name = document.getElementById('loan-name').value.trim();
            const amount = parseFloat(document.getElementById('loan-amount').value) || 0;
            const type = document.getElementById('loan-type').value;
            
            if (!name || amount <= 0) {
                alert('Please enter valid loan details.');
                return;
            }

            const interestInput = prompt('Enter Annual Interest Rate % (Enter 0 if no interest):', '0');
            const interestRate = parseFloat(interestInput) || 0;

            if (interestRate > 0) {
                const monthlyRate = interestRate / 12;
                alert(`This loan will automatically accrue interest on the outstanding balance every month (${interestRate}% per year ≈ ${monthlyRate.toFixed(2)}% per month), compounding on top of any unpaid balance. You'll see each accrual logged in the loan's history.`);
            }

            const dateInputVal = document.getElementById('loan-date')?.value;
            const dateAdded = dateInputVal || toISODate(new Date());

            state.loans.push({ 
                emoji: document.getElementById('loan-emoji')?.value || '👤',
                id: Date.now(), 
                name, 
                originalAmount: amount, 
                amount: amount, 
                type,
                interestRate,
                dateAdded,
                lastAccrualDate: dateAdded,
                history: []
            });

            saveState();
            renderAll();
            document.getElementById('add-loan-modal').style.display = 'none';
            document.getElementById('loan-name').value = '';
            document.getElementById('loan-amount').value = '';
        });
    }

    function onLoansListClick(e) {
        const id = parseInt(e.target.getAttribute('data-id'));
        
        if (e.target.classList.contains('pay-loan-btn')) {
            const loan = state.loans.find(l => l.id === id);
            if (!loan) return;

            const currentRemaining = loan.amount !== undefined ? loan.amount : loan.originalAmount;
            const paymentInput = prompt(`Enter payment/return amount for "${loan.name}" (Current remaining: ${formatMoney(currentRemaining)}):`);
            const paymentAmount = parseFloat(paymentInput);

            if (isNaN(paymentAmount) || paymentAmount <= 0) {
                if (paymentInput !== null) alert('Please enter a valid amount.');
                return;
            }

            if (paymentAmount > currentRemaining) {
                alert('Payment amount cannot exceed the remaining loan balance.');
                return;
            }

            const paymentNote = prompt('Enter a note or remarks (e.g., Bank Transfer, Cash, Monthly EMI):') || 'Payment';
            const paymentDate = prompt('Enter date (e.g. DD-MM-YYYY or leave blank for today):', new Date().toLocaleDateString()) || new Date().toLocaleDateString();

            if (!loan.history) loan.history = [];
            loan.history.push({
                id: Date.now(),
                amount: paymentAmount,
                date: paymentDate,
                note: paymentNote,
                kind: 'payment'
            });

            loan.amount = currentRemaining - paymentAmount;
            saveState();
            renderAll();
        }

        if (e.target.classList.contains('delete-loan-payment-btn')) {
            const loanId = parseInt(e.target.getAttribute('data-loan-id'));
            const paymentId = parseInt(e.target.getAttribute('data-payment-id'));
            const loan = state.loans.find(l => l.id === loanId);

            if (loan && loan.history) {
                const paymentIndex = loan.history.findIndex(h => h.id === paymentId);
                if (paymentIndex !== -1) {
                    const removedEntry = loan.history[paymentIndex];
                    const isInterest = removedEntry.kind === 'interest';
                    const confirmMsg = isInterest
                        ? `Delete this interest accrual of ${formatMoney(removedEntry.amount)}? This amount will be subtracted from the loan's remaining balance.`
                        : `Delete payment of ${formatMoney(removedEntry.amount)} (${removedEntry.note})? This amount will be added back to the loan remaining balance.`;

                    if (confirm(confirmMsg)) {
                        if (isInterest) {
                            loan.amount = Number(loan.amount || 0) - Number(removedEntry.amount);
                        } else {
                            loan.amount = Number(loan.amount || 0) + Number(removedEntry.amount);
                        }
                        loan.history.splice(paymentIndex, 1);
                        saveState();
                        renderAll();
                    }
                }
            }
        }

        if (e.target.classList.contains('delete-loan-btn')) {
            const loan = state.loans.find(l => l.id === id);
            
            if (loan && !verifyAndDelete(`Loan: ${loan.name}`)) {
                alert('Verification code incorrect or cancelled. Deletion aborted.');
                return;
            }

            state.loans = state.loans.filter(l => l.id !== id);
            saveState();
            renderAll();
        }
    }
    document.getElementById('dashboard-loans-list')?.addEventListener('click', onLoansListClick);
    document.getElementById('full-loans-list')?.addEventListener('click', onLoansListClick);

    document.getElementById('accounts-list')?.addEventListener('click', (e) => {
        if (e.target.classList.contains('edit-acc-btn')) {
            const id = parseInt(e.target.getAttribute('data-id'));
            const acc = state.accounts.find(a => a.id === id);
            if (!acc) return;

            state.editingAccId = acc.id;
            document.getElementById('acc-name').value = acc.name;
            document.getElementById('acc-balance').value = acc.balance;
            document.getElementById('account-modal-title').innerText = 'Edit Account';
            document.getElementById('save-acc-btn').innerText = 'Update Account';

            const modal = document.getElementById('add-account-modal');
            if (modal) modal.style.display = 'flex';
            return;
        }

        if (e.target.classList.contains('delete-acc-btn')) {
            const id = parseInt(e.target.getAttribute('data-id'));
            const acc = state.accounts.find(a => a.id === id);
            
            if (acc && !verifyAndDelete(`Account: ${acc.name} (and all its transactions)`)) {
                alert('Verification code incorrect or cancelled. Deletion aborted.');
                return;
            }

            state.accounts = state.accounts.filter(a => a.id !== id);
            state.transactions = state.transactions.filter(t => 
                t.accountId !== id && t.fromAccountId !== id && t.toAccountId !== id
            );

            saveState();
            renderAll();
        }
    });

    function onTransactionsListClick(e) {
        const id = parseInt(e.target.getAttribute('data-id'));

        if (e.target.classList.contains('goto-loans-btn')) {
            document.querySelectorAll('.modal').forEach(m => { m.style.display = 'none'; });
            showPage('loans');
            return;
        }

        if (e.target.classList.contains('goto-wealth-btn')) {
            document.querySelectorAll('.modal').forEach(m => { m.style.display = 'none'; });
            showPage('wealth');
            return;
        }

        if (e.target.classList.contains('edit-tx-btn')) {
            const tx = state.transactions.find(t => t.id === id);
            if (!tx) return;

            state.editingTxId = tx.id;

            const parsedDate = tx.date ? new Date(tx.date) : null;
            document.getElementById('tx-date').value = (parsedDate && !isNaN(parsedDate)) ? toISODate(parsedDate) : '';
            document.getElementById('tx-note').value = tx.note || '';
            document.getElementById('tx-amount').value = tx.amount || '';
            document.getElementById('tx-type').value = tx.type || 'expense';

            const txModalTitle = document.getElementById('tx-modal-title');
            if (txModalTitle) txModalTitle.innerText = 'Edit Transaction';
            const recurringBox = document.getElementById('recurring-box');
            if (recurringBox) recurringBox.style.display = 'none';

            populateDropdowns();
            updateTransactionFormUI();

            if (tx.type === 'transfer') {
                if (tx.fromAccountId) document.getElementById('transfer-from-account').value = tx.fromAccountId;
                if (tx.toAccountId) document.getElementById('transfer-to-account').value = tx.toAccountId;
            } else {
                if (tx.accountId) document.getElementById('tx-account').value = tx.accountId;
                if (tx.category) document.getElementById('tx-category').value = tx.category;
            }

            const modal = document.getElementById('add-tx-modal');
            if (modal) modal.style.display = 'flex';
            return;
        }

        if (e.target.classList.contains('delete-tx-btn')) {
            const tx = state.transactions.find(t => t.id === id);
            const description = tx ? (tx.note || tx.category || 'Transaction') : 'Record';
            
            if (!verifyAndDelete(description)) {
                alert('Verification code incorrect or cancelled. Deletion aborted.');
                return;
            }

            if (tx) {
                if (tx.type === 'transfer') {
                    const fromAcc = state.accounts.find(a => a.id === tx.fromAccountId);
                    const toAcc = state.accounts.find(a => a.id === tx.toAccountId);
                    if (fromAcc) fromAcc.balance += tx.amount;
                    if (toAcc) toAcc.balance -= tx.amount;
                } else {
                    const acc = state.accounts.find(a => a.id === tx.accountId);
                    if (acc) {
                        if (tx.type === 'income') acc.balance -= tx.amount;
                        else if (tx.type === 'expense') acc.balance += tx.amount;
                    }
                }
            }
            state.transactions = state.transactions.filter(t => t.id !== id);
            saveState();
            renderAll();
        }
    }
    document.getElementById('dashboard-tx-list')?.addEventListener('click', onTransactionsListClick);
    document.getElementById('full-tx-list')?.addEventListener('click', onTransactionsListClick);

    const localBackupBtn = document.getElementById('local-backup-btn');
    if (localBackupBtn) {
        localBackupBtn.addEventListener('click', () => {
            const backupData = {
                accounts: state.accounts,
                transactions: state.transactions,
                wealth: state.wealth,
                loans: state.loans,
                incomeCategories: state.incomeCategories,
                expenseCategories: state.expenseCategories,
                recurringRules: state.recurringRules,
                budgets: state.budgets
            };

            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupData, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", `manskit_backup_${new Date().toISOString().slice(0, 10)}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
        });
    }

    const triggerRestoreBtn = document.getElementById('trigger-restore-btn');
    const restoreFileInput = document.getElementById('restore-file-input');
    if (triggerRestoreBtn && restoreFileInput) {
        triggerRestoreBtn.addEventListener('click', () => {
            restoreFileInput.click();
        });

        restoreFileInput.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = function(event) {
                try {
                    const importedData = JSON.parse(event.target.result);
                    if (confirm("⚠️ Restoring will overwrite your current app data with the backup file. Are you sure you want to proceed?")) {
                        if (importedData.accounts) state.accounts = importedData.accounts;
                        if (importedData.transactions) state.transactions = importedData.transactions;
                        if (importedData.wealth) state.wealth = importedData.wealth;
                        if (importedData.loans) state.loans = importedData.loans;
                        if (importedData.incomeCategories) state.incomeCategories = importedData.incomeCategories;
                        if (importedData.expenseCategories) state.expenseCategories = importedData.expenseCategories;
                        if (importedData.recurringRules) state.recurringRules = importedData.recurringRules;
                        if (importedData.budgets) state.budgets = importedData.budgets;

                        saveState();
                        renderAll();
                        alert("Backup restored successfully!");
                        
                        const backupModal = document.getElementById('backup-modal');
                        if (backupModal) backupModal.style.display = 'none';
                    }
                } catch (err) {
                    alert("Invalid backup file format or corrupted file.");
                    console.error(err);
                }
            };
            reader.readAsText(file);
        });
    }

    // ---- CSV exports ----
    function downloadCSV(filename, rows) {
        const csvContent = rows.map(row => row.map(field => {
            const str = String(field ?? '');
            if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                return '"' + str.replace(/"/g, '""') + '"';
            }
            return str;
        }).join(',')).join('\r\n');

        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    document.getElementById('export-tx-csv-btn')?.addEventListener('click', () => {
        const rows = [['Date', 'Type', 'Category', 'Account', 'Note', 'Amount (₹)']];
        state.transactions.forEach(t => {
            let accountLabel = '';
            if (t.type === 'transfer') {
                const fromAcc = state.accounts.find(a => a.id === t.fromAccountId);
                const toAcc = state.accounts.find(a => a.id === t.toAccountId);
                accountLabel = `${fromAcc ? fromAcc.name : '?'} → ${toAcc ? toAcc.name : '?'}`;
            } else {
                const acc = state.accounts.find(a => a.id === t.accountId);
                accountLabel = acc ? acc.name : 'General';
            }
            rows.push([t.date, t.type, t.category || '', accountLabel, t.note || '', Number(t.amount || 0).toFixed(2)]);
        });
        downloadCSV(`manskit_transactions_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    });

    document.getElementById('export-accounts-csv-btn')?.addEventListener('click', () => {
        const rows = [['Account Name', 'Balance (₹)']];
        state.accounts.forEach(a => rows.push([a.name, Number(a.balance || 0).toFixed(2)]));
        downloadCSV(`manskit_accounts_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    });

    document.getElementById('export-wealth-csv-btn')?.addEventListener('click', () => {
        const rows = [['Asset Name', 'Current Value (₹)', 'History Date', 'History Note', 'History Amount (₹)']];
        state.wealth.forEach(w => {
            if (w.history && w.history.length > 0) {
                w.history.forEach((h, i) => {
                    rows.push([i === 0 ? w.name : '', i === 0 ? Number(w.value || 0).toFixed(2) : '', h.date, h.note, Number(h.amount || 0).toFixed(2)]);
                });
            } else {
                rows.push([w.name, Number(w.value || 0).toFixed(2), '', '', '']);
            }
        });
        downloadCSV(`manskit_wealth_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    });

    document.getElementById('export-loans-csv-btn')?.addEventListener('click', () => {
        const rows = [['Loan Name', 'Type', 'Remaining Amount (₹)', 'Interest Rate (%)', 'History Date', 'History Note', 'History Amount (₹)']];
        state.loans.forEach(l => {
            const currentAmount = l.amount !== undefined ? l.amount : l.originalAmount;
            if (l.history && l.history.length > 0) {
                l.history.forEach((h, i) => {
                    rows.push([
                        i === 0 ? l.name : '', i === 0 ? l.type : '', i === 0 ? Number(currentAmount || 0).toFixed(2) : '',
                        i === 0 ? l.interestRate || 0 : '', h.date, h.note, Number(h.amount || 0).toFixed(2)
                    ]);
                });
            } else {
                rows.push([l.name, l.type, Number(currentAmount || 0).toFixed(2), l.interestRate || 0, '', '', '']);
            }
        });
        downloadCSV(`manskit_loans_${new Date().toISOString().slice(0, 10)}.csv`, rows);
    });
});
