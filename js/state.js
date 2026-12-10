export let state = {
    accounts: JSON.parse(localStorage.getItem('manskit_accounts')) || [{ id: 1, name: 'Cash', balance: 0 }],
    transactions: JSON.parse(localStorage.getItem('manskit_tx')) || [],
    wealth: JSON.parse(localStorage.getItem('manskit_wealth')) || [],
    loans: JSON.parse(localStorage.getItem('manskit_loans')) || [],
    categories: JSON.parse(localStorage.getItem('manskit_cats')) || ['Food', 'Bills', 'Shopping', 'Personal', 'General'],
    settings: JSON.parse(localStorage.getItem('manskit_settings')) || { lockEnabled: false, password: '' },
    showAll: { accounts: false, transactions: false, wealth: false, loans: false },
    searchQuery: ''
};

export function saveState() {
    localStorage.setItem('manskit_accounts', JSON.stringify(state.accounts));
    localStorage.setItem('manskit_tx', JSON.stringify(state.transactions));
    localStorage.setItem('manskit_wealth', JSON.stringify(state.wealth));
    localStorage.setItem('manskit_loans', JSON.stringify(state.loans));
    localStorage.setItem('manskit_cats', JSON.stringify(state.categories));
    localStorage.setItem('manskit_settings', JSON.stringify(state.settings));
}
