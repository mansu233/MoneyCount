// ============================================================================
// MoneyCount Cloud — shared company books with admin control.
//
// Loads after main.js and the Firebase scripts. It:
//  1. shows a login / company gate before the app,
//  2. lets an admin create the company, invite members, approve them and set
//     what each member may do (new members start with NO access),
//  3. keeps accounts, transactions, wealth, loans, budgets, categories and
//     recurring rules in one shared Firestore organization (offline-capable),
//  4. leaves main.js untouched: it hooks saveState() and rebuilds `state`
//     from the cloud whenever data changes.
// If Firebase is not configured the app simply runs local-only as before.
// Server-side enforcement lives in firestore.rules.
// ============================================================================
(function () {
    'use strict';
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) return;

    const auth = firebase.auth();
    const db = firebase.firestore();
    const FV = firebase.firestore.FieldValue;
    try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) { /* ignore */ }

    const MC = window.MC = { uid: null, email: '', orgId: null, orgName: '', role: null, status: null, perms: {}, name: '' };
    const isAdmin = () => MC.role === 'admin' && MC.status === 'active';
    const P = k => isAdmin() || MC.perms[k] === true;
    const L = k => isAdmin() ? 'all' : (MC.perms[k] || 'none');
    MC.isAdmin = isAdmin; MC.can = P; MC.level = L;

    // ---------- helpers ----------
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const r2 = n => Math.round(n * 100) / 100;
    const enc = encodeURIComponent;
    const META = ['updatedAt', 'updatedBy', 'deleted', 'createdBy', 'accountIds'];
    const strip = o => { const c = {}; for (const k in o) if (!META.includes(k)) c[k] = o[k]; return c; };
    const stable = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x))
        ? Object.keys(x).sort().reduce((a, y) => (a[y] = x[y], a), {}) : x);
    const clean = o => JSON.parse(JSON.stringify(o)); // drops undefined (Firestore rejects it)
    const orgDoc = () => db.collection('orgs').doc(MC.orgId);
    let lastErrAt = 0;
    function onWriteErr(e) {
        console.error(e);
        if (e && e.code === 'permission-denied' && Date.now() - lastErrAt > 3000) {
            lastErrAt = Date.now();
            alert('That change is not allowed for your role. It has been undone.');
        }
    }

    // ---------- hooks into main.js ----------
    const origSave = window.saveState;
    const origRec = window.processRecurringTransactions;
    const origAccrual = window.processLoanInterestAccrual;
    let applying = false, genAllowed = false;
    window.saveState = function () { origSave.apply(this, arguments); if (!applying && sync.on) pushAll(); };
    // Auto-generators run on the admin's device only, so members never create duplicates.
    window.processRecurringTransactions = function () { if (genAllowed && origRec) return origRec.apply(this, arguments); };
    window.processLoanInterestAccrual = function () { if (genAllowed && origAccrual) return origAccrual.apply(this, arguments); };

    // ---------- collections ----------
    function effects(txs) {
        const m = {};
        (txs || []).forEach(t => {
            const a = Number(t.amount) || 0;
            if (t.type === 'transfer') { m[t.fromAccountId] = (m[t.fromAccountId] || 0) - a; m[t.toAccountId] = (m[t.toAccountId] || 0) + a; }
            else if (t.type === 'income') m[t.accountId] = (m[t.accountId] || 0) + a;
            else if (t.type === 'expense') m[t.accountId] = (m[t.accountId] || 0) - a;
        });
        return m;
    }
    const arrLocal = key => () => (state[key] || []).map(x => {
        if (x.id == null) x.id = Date.now() + Math.floor(Math.random() * 100000);
        return { id: String(x.id), data: x };
    });
    let eff = {};
    const COLS = [
        { name: 'accounts', view: () => P('acctView'), write: () => P('acctManage'), local: arrLocal('accounts'),
          toDoc: a => { const d = strip(a); delete d.balance; d.base = r2((Number(a.balance) || 0) - (eff[a.id] || 0)); return d; } },
        { name: 'transactions', view: () => P('txView'), write: () => P('txAdd') || L('txEdit') !== 'none' || L('txDelete') !== 'none',
          local: arrLocal('transactions'),
          toDoc: t => Object.assign(strip(t), { accountIds: (t.type === 'transfer' ? [t.fromAccountId, t.toAccountId] : [t.accountId]).filter(x => x != null) }) },
        { name: 'wealth', view: () => P('wealthView'), write: () => P('wealthManage'), local: arrLocal('wealth'), toDoc: strip },
        { name: 'loans', view: () => P('loansView'), write: () => P('loansManage'), local: arrLocal('loans'), toDoc: strip },
        { name: 'goals', view: () => P('goalsView'), write: () => P('goalsManage'), local: arrLocal('goals'), toDoc: strip },
        { name: 'notices', view: () => P('noticesView'), write: () => P('noticesPost'), local: arrLocal('notices'), toDoc: strip },
        { name: 'noticeReplies', view: () => P('noticesView'), write: () => P('noticesView'), local: arrLocal('noticeReplies'), toDoc: strip },
        { name: 'noticeReads', view: () => P('noticesView'), write: () => P('noticesView'), local: arrLocal('noticeReads'), toDoc: strip },
        { name: 'recurring', view: () => P('budgetsView'), write: () => P('budgetsManage'), local: arrLocal('recurringRules'), toDoc: strip },
        { name: 'budgets', view: () => P('budgetsView'), write: () => P('budgetsManage'),
          local: () => Object.entries(state.budgets || {}).map(([c, l]) => ({ id: enc(c), data: { cat: c, limit: Number(l) } })), toDoc: strip },
        { name: 'categories', view: () => true, write: () => P('catsManage'),
          local: () => []
              .concat((state.incomeCategories || []).map((n, i) => ({ id: 'income:' + enc(n), data: Object.assign({ kind: 'income', name: n, ord: i }, ((state.categoryIcons || {})[n]) ? { icon: state.categoryIcons[n] } : {}) })))
              .concat((state.expenseCategories || []).map((n, i) => ({ id: 'expense:' + enc(n), data: Object.assign({ kind: 'expense', name: n, ord: i }, ((state.categoryIcons || {})[n]) ? { icon: state.categoryIcons[n] } : {}) }))),
          toDoc: strip }
    ];
    const colRef = n => orgDoc().collection(n);

    // ---------- sync engine ----------
    const sync = { on: false, unsubs: [], loaded: 0, first: {}, maps: {}, errs: {} };

    function startSync() {
        stopSync();
        sync.loaded = 0; sync.first = {}; sync.maps = {}; sync.errs = {};
        COLS.forEach(c => {
            const done = () => { if (!sync.first[c.name]) { sync.first[c.name] = 1; sync.loaded++; } onData(); };
            if (!c.view()) { sync.maps[c.name] = new Map(); done(); return; }
            sync.unsubs.push(colRef(c.name).onSnapshot(
                snap => { sync.maps[c.name] = new Map(snap.docs.map(d => [d.id, d.data()])); done(); },
                err => { sync.errs[c.name] = err.code || err.message; console.error(c.name, err); sync.maps[c.name] = new Map(); done(); }));
        });
    }
    function stopSync() { sync.unsubs.forEach(u => u()); sync.unsubs = []; sync.on = false; genAllowed = false; }

    function onData() {
        if (sync.loaded < COLS.length) return;
        if (!sync.on) { firstAttach(); } else { rebuildAll(); }
    }

    function firstAttach() {
        const key = 'mc_attached_' + MC.uid + '_' + MC.orgId;
        if (!localStorage.getItem(key)) {
            // keep a safety copy of whatever this phone had before joining the shared books
            const bk = {};
            Object.keys(localStorage).filter(k => k.indexOf('manskit_') === 0).forEach(k => bk[k] = localStorage.getItem(k));
            localStorage.setItem('mc_local_backup_' + Date.now(), JSON.stringify(bk));
            const remoteEmpty = COLS.every(c => (sync.maps[c.name] || new Map()).size === 0);
            const hasLocal = (state.transactions || []).length || (state.wealth || []).length || (state.loans || []).length ||
                (state.accounts || []).some(a => Number(a.balance));
            localStorage.setItem(key, '1');
            if (isAdmin() && remoteEmpty && hasLocal &&
                confirm('Upload the data already on this phone into the shared company books?\n\nOK = upload it\nCancel = start with empty books (a backup copy stays on this phone)')) {
                sync.on = true; pushAll();
            } else { sync.on = true; rebuildAll(); }
        } else { sync.on = true; rebuildAll(); }
        if (isAdmin()) { genAllowed = true; if (origRec) origRec(); if (origAccrual) origAccrual(); }
        hideGate();
    }

    function rebuildAll() {
        const M = n => Array.from((sync.maps[n] || new Map()).values()).filter(d => !d.deleted);
        const byId = (a, b) => Number(a.id) - Number(b.id);
        applying = true;
        try {
            state.transactions = M('transactions').map(strip).sort(byId);
            const e = effects(state.transactions);
            state.accounts = M('accounts').map(d => { const o = strip(d); const base = Number(o.base) || 0; delete o.base; o.balance = r2(base + (e[o.id] || 0)); return o; }).sort(byId);
            state.wealth = M('wealth').map(strip).sort(byId);
            state.loans = M('loans').map(strip).sort(byId);
            state.goals = M('goals').map(strip).sort(byId);
            state.notices = M('notices').map(strip).sort(byId);
            state.noticeReplies = M('noticeReplies').map(strip).sort(byId);
            state.noticeReads = M('noticeReads').map(strip);
            try { localStorage.setItem('manskit_notice_data', JSON.stringify({ n: state.notices, r: state.noticeReplies, d: state.noticeReads })); } catch (x) { /* ignore */ }
            try { localStorage.setItem('manskit_goals', JSON.stringify(state.goals)); } catch (x) { /* ignore */ }
            state.recurringRules = M('recurring').map(strip).sort(byId);
            const b = {}; M('budgets').forEach(d => { b[d.cat] = d.limit; }); state.budgets = b;
            const cats = k => M('categories').filter(d => d.kind === k).sort((x, y) => (x.ord || 0) - (y.ord || 0)).map(d => d.name);
            state.incomeCategories = cats('income'); state.expenseCategories = cats('expense');
            const ci = {}; M('categories').forEach(d => { if (d.icon) ci[d.name] = d.icon; }); state.categoryIcons = ci;
            try { localStorage.setItem('manskit_cat_icons', JSON.stringify(ci)); } catch (x) { /* ignore */ }
            origSave();
        } finally { applying = false; }
        if (typeof renderAll === 'function') renderAll();
    }

    function pushAll() {
        if (!sync.on || sync.loaded < COLS.length) return;
        eff = effects(state.transactions);
        let revert = false;
        COLS.forEach(c => {
            const remote = sync.maps[c.name] || new Map();
            const seen = new Set(), ops = [];
            c.local().forEach(({ id, data }) => {
                seen.add(id);
                const doc = clean(c.toDoc(data)); const r = remote.get(id);
                if (r && !r.deleted && stable(strip(r)) === stable(strip(doc))) return;
                ops.push({ id, set: Object.assign({}, doc, { deleted: false, updatedAt: FV.serverTimestamp(), updatedBy: MC.uid }, r ? {} : { createdBy: MC.uid }) });
            });
            remote.forEach((r, id) => { if (!r.deleted && !seen.has(id)) ops.push({ id, set: { deleted: true, updatedAt: FV.serverTimestamp(), updatedBy: MC.uid } }); });
            if (!ops.length) return;
            if (!c.write()) { revert = true; return; }
            ops.forEach(o => colRef(c.name).doc(o.id).set(o.set, { merge: true }).catch(onWriteErr));
            track();
        });
        if (revert) { alert('You do not have permission to change that. It has been undone.'); rebuildAll(); }
    }


    // ---------- sync status + trash (used by features.js) ----------
    MC.pending = 0;
    const fire = () => { try { window.dispatchEvent(new Event('mc-sync')); } catch (e) { /* ignore */ } };
    function track() {
        MC.pending++; fire();
        db.waitForPendingWrites().then(() => { MC.pending = Math.max(0, MC.pending - 1); fire(); }).catch(() => {});
    }
    const TRASH_COLS = ['transactions', 'accounts', 'wealth', 'loans', 'recurring', 'goals', 'notices'];
    MC.trashList = async function () {
        if (!isAdmin()) return [];
        const names = {};
        try { (await orgDoc().collection('members').get()).forEach(d => { names[d.id] = d.data().name || d.data().email || d.id; }); } catch (e) { /* ignore */ }
        const out = [];
        for (const n of TRASH_COLS) {
            const snap = await colRef(n).where('deleted', '==', true).get();
            snap.forEach(d => { const x = d.data(); out.push({ col: n, id: d.id, data: x, by: names[x.updatedBy] || '', at: x.updatedAt && x.updatedAt.toDate ? x.updatedAt.toDate().getTime() : 0 }); });
        }
        return out.sort((a, b) => b.at - a.at);
    };
    MC.trashRestore = (col, id) => colRef(col).doc(id).set({ deleted: false, updatedAt: FV.serverTimestamp(), updatedBy: MC.uid }, { merge: true });
    MC.trashPurge = (col, id) => colRef(col).doc(id).delete();

    // ---------- login / company gate ----------
    const css = document.createElement('style');
    css.textContent = `
    #mc-gate,#mc-panel{position:fixed;inset:0;z-index:5000;background:#070916;display:none;align-items:center;justify-content:center;padding:16px;color:#e8f6ff;overflow-y:auto}
    #mc-panel{z-index:4000;align-items:flex-start;background:#070916f2}
    .mc-card{width:100%;max-width:420px;background:#0d1230;border:1px solid #00e5ff66;border-radius:16px;padding:18px;box-shadow:0 0 24px #00e5ff33;margin:auto}
    .mc-card h2{margin:0 0 6px;color:#00e5ff;font-size:1.2rem} .mc-card h3{margin:14px 0 6px;color:#39ff78;font-size:1rem}
    .mc-card input,.mc-card select{width:100%;padding:10px;margin:5px 0;border-radius:8px;border:1px solid #00e5ff66;background:#070916;color:#fff;font-size:1rem}
    .mc-btn{width:100%;padding:10px;margin-top:8px;border-radius:10px;border:1px solid #39ff78;background:transparent;color:#39ff78;font-weight:bold;cursor:pointer;box-shadow:0 0 10px #39ff7855}
    .mc-btn.alt{border-color:#00e5ff;color:#00e5ff;box-shadow:0 0 10px #00e5ff55} .mc-btn.bad{border-color:#ff5b6e;color:#ff5b6e;box-shadow:none}
    .mc-btn.sm{width:auto;padding:6px 10px;margin:4px 4px 0 0;font-size:.8rem}
    .mc-err{color:#ff5b6e;font-size:.85rem;min-height:1.2em;margin-top:6px} .mc-sub{font-size:.8rem;opacity:.7}
    .mc-mem{border:1px solid #00e5ff44;border-radius:10px;padding:10px;margin:8px 0}
    .mc-pill{font-size:.7rem;padding:2px 8px;border-radius:99px;border:1px solid #39ff78;margin-left:6px}
    .mc-pill.pending{border-color:#ffb020;color:#ffb020} .mc-pill.suspended{border-color:#ff5b6e;color:#ff5b6e}
    .mc-perm{display:flex;align-items:center;gap:8px;font-size:.85rem;margin:4px 0} .mc-perm input{width:auto;margin:0} .mc-perm select{width:auto;padding:3px}
    .mc-code{font-size:1.5rem;letter-spacing:4px;color:#39ff78;text-align:center;margin:8px 0}`;
    document.head.appendChild(css);
    const gate = document.createElement('div'); gate.id = 'mc-gate'; document.body.appendChild(gate);
    const panel = document.createElement('div'); panel.id = 'mc-panel'; document.body.appendChild(panel);
    const $ = id => document.getElementById(id);
    const card = (inner) => { gate.style.display = 'flex'; gate.innerHTML = '<div class="mc-card"><h2>💠 MoneyCount</h2>' + inner + '</div>'; };
    const hideGate = () => { gate.style.display = 'none'; refreshChrome(); };
    const err = m => { const e = $('mc-err'); if (e) e.textContent = m || ''; };
    const signOutBtn = '<button class="mc-btn bad" id="mc-signout">Sign out</button>';
    const bindSignOut = () => { const b = $('mc-signout'); if (b) b.onclick = doSignOut; };
    function doSignOut() {
        stopSync();
        ['manskit_accounts', 'manskit_tx', 'manskit_wealth', 'manskit_loans', 'manskit_income_cats', 'manskit_expense_cats', 'manskit_recurring', 'manskit_budgets']
            .forEach(k => localStorage.removeItem(k)); // shared data must not stay on a signed-out phone
        auth.signOut().then(() => location.reload());
    }

    function showAuth() {
        card(`<div class="mc-sub">Sign in to your company books</div>
          <input id="mc-email" type="email" placeholder="Email" autocomplete="username">
          <div style="position:relative"><input id="mc-pass" type="password" placeholder="Password (6+ characters)" autocomplete="current-password" style="padding-right:46px;box-sizing:border-box"><button type="button" id="mc-eye" title="Show / hide password" style="position:absolute;right:6px;top:6px;background:none;border:none;color:#00e5ff;font-size:1.2rem;cursor:pointer;padding:4px 8px">👁</button></div>
          <input id="mc-pass2" type="password" placeholder="Confirm password" autocomplete="new-password" style="display:none">
          <div class="mc-err" id="mc-err"></div>
          <button class="mc-btn" id="mc-login">Log in</button>
          <button class="mc-btn alt" id="mc-signup">Create account</button>
          <button class="mc-btn alt" id="mc-forgot" style="border-color:transparent;box-shadow:none;font-weight:normal">Forgot password?</button>
          <div class="mc-sub" style="text-align:center;margin-top:8px">v${esc(window.APP_VERSION || '')}</div>`);
        const cred = () => [$('mc-email').value.trim(), $('mc-pass').value];
        $('mc-eye').onclick = () => { const show = $('mc-pass').type === 'password'; ['mc-pass', 'mc-pass2'].forEach(i => { $(i).type = show ? 'text' : 'password'; }); $('mc-eye').textContent = show ? '🙈' : '👁'; };
        $('mc-login').onclick = () => { const [e, p] = cred(); $('mc-pass2').style.display = 'none'; if (!e || !p) return err('Enter email and password.'); err('Signing in…'); auth.signInWithEmailAndPassword(e, p).catch(x => err(x.message)); };
        $('mc-signup').onclick = () => {
            const [e, p] = cred(), c2 = $('mc-pass2');
            if (c2.style.display === 'none') {
                if (!e || p.length < 6) return err('Enter an email and a password of 6+ characters.');
                c2.style.display = ''; c2.focus(); return err('Type the password again to confirm, then tap Create account.');
            }
            if (p !== c2.value) return err('The two passwords do not match.');
            err('Creating account…'); auth.createUserWithEmailAndPassword(e, p).catch(x => err(x.message));
        };
        $('mc-forgot').onclick = () => { const [e] = cred(); if (!e) return err('Enter your email first.'); auth.sendPasswordResetEmail(e).then(() => err('Reset link sent — check your inbox.')).catch(x => err(x.message)); };
    }

    function showChoose(msg) {
        card(`<div class="mc-sub">Signed in as ${esc(MC.email)}</div>${msg ? '<div class="mc-err">' + esc(msg) + '</div>' : ''}
          <h3>Join a company</h3>
          <input id="mc-jname" placeholder="Your name">
          <input id="mc-jcode" placeholder="Invite code" autocapitalize="characters">
          <button class="mc-btn" id="mc-join">Request to join</button>
          <h3>Or start new company books (you become the admin)</h3>
          <input id="mc-cname" placeholder="Company / books name">
          <input id="mc-aname" placeholder="Your name">
          <button class="mc-btn alt" id="mc-create">Create company</button>
          <div class="mc-err" id="mc-err"></div>${signOutBtn}`);
        bindSignOut();
        $('mc-join').onclick = joinOrg; $('mc-create').onclick = createOrg;
    }

    function newCode() {
        const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
        const a = new Uint32Array(8); crypto.getRandomValues(a); a.forEach(n => s += abc[n % abc.length]); return s;
    }
    async function createOrg() {
        const cname = $('mc-cname').value.trim(), name = $('mc-aname').value.trim();
        if (!cname || !name) return err('Enter the company name and your name.');
        err('Creating…');
        try {
            const ref = db.collection('orgs').doc();
            await ref.set({ name: cname, adminUid: MC.uid, createdAt: FV.serverTimestamp() });
            const code = newCode();
            await db.collection('invites').doc(code).set({ orgId: ref.id, active: true, createdAt: FV.serverTimestamp() });
            await ref.collection('members').doc(MC.uid).set({ role: 'admin', status: 'active', perms: {}, name, email: MC.email, inviteCode: code, createdAt: FV.serverTimestamp() });
            await db.collection('users').doc(MC.uid).set({ orgId: ref.id });
        } catch (e) { err(e.message); }
    }
    async function joinOrg() {
        const code = $('mc-jcode').value.trim().toUpperCase(), name = $('mc-jname').value.trim();
        if (!code || !name) return err('Enter your name and the invite code.');
        err('Checking code…');
        try {
            const inv = await db.collection('invites').doc(code).get();
            if (!inv.exists || inv.data().active !== true) return err('That invite code is not valid.');
            const orgId = inv.data().orgId;
            await db.collection('orgs').doc(orgId).collection('members').doc(MC.uid)
                .set({ role: 'member', status: 'pending', perms: {}, name, email: MC.email, inviteCode: code, createdAt: FV.serverTimestamp() });
            await db.collection('users').doc(MC.uid).set({ orgId });
        } catch (e) { err(e.code === 'permission-denied' ? 'Could not join with that code.' : e.message); }
    }
    const showPending = () => { card(`<h3>⏳ Waiting for approval</h3><p class="mc-sub">Your request was sent. The admin must approve you and choose what you can do. This screen updates by itself.</p>${signOutBtn}`); bindSignOut(); };
    const showBlocked = () => { card(`<h3>⛔ Access paused</h3><p class="mc-sub">The admin has suspended your access.</p>${signOutBtn}`); bindSignOut(); };

    // ---------- session / membership ----------
    const unsubs = {};
    function teardownOrg() { stopSync(); ['member', 'org', 'members'].forEach(k => { if (unsubs[k]) { unsubs[k](); unsubs[k] = null; } }); MC.orgId = null; MC.role = null; MC.status = null; MC.perms = {}; }
    let permSig = '';
    function listenMember() {
        unsubs.member = orgDoc().collection('members').doc(MC.uid).onSnapshot(s => {
            if (!s.exists) { stopSync(); MC.status = 'none'; db.collection('users').doc(MC.uid).delete().catch(() => {}); return; }
            const m = s.data();
            MC.role = m.role; MC.status = m.status; MC.perms = m.perms || {}; MC.name = m.name || '';
            if (m.status === 'pending') { stopSync(); showPending(); }
            else if (m.status === 'suspended') { stopSync(); showBlocked(); }
            else if (m.status === 'active') {
                const sig = stable(MC.perms) + MC.role;
                if (!unsubs.org) unsubs.org = orgDoc().onSnapshot(o => { if (o.exists) { MC.orgName = o.data().name; refreshChrome(); } }, () => {});
                if (!sync.on || sig !== permSig) { permSig = sig; startSync(); }
                if (isAdmin() && !unsubs.members) listenMembers();
                refreshChrome();
            }
        }, e => console.error(e));
    }
    auth.onAuthStateChanged(user => {
        teardownOrg(); if (unsubs.user) { unsubs.user(); unsubs.user = null; }
        if (!user) { MC.uid = null; showAuth(); return; }
        MC.uid = user.uid; MC.email = user.email || '';
        card('<p class="mc-sub">Loading…</p>');
        unsubs.user = db.collection('users').doc(user.uid).onSnapshot(s => {
            if (!s.exists) { teardownOrg(); showChoose(MC.status === 'none' ? 'Your access to the previous company was removed.' : ''); return; }
            if (s.data().orgId !== MC.orgId) { teardownOrg(); MC.orgId = s.data().orgId; permSig = ''; listenMember(); }
        }, e => card('<p class="mc-err">' + esc(e.message) + '</p>' + signOutBtn));
    });

    // ---------- header button + account / admin panel ----------
    function refreshChrome() {
        const sub = $('app-subtitle'); if (sub && MC.orgName) sub.textContent = MC.orgName;
        if (!$('mc-account-btn')) {
            const host = document.querySelector('.header-actions');
            if (host) { const b = document.createElement('button'); b.className = 'icon-btn'; b.id = 'mc-account-btn'; b.textContent = '👤'; b.style.marginRight = '6px'; b.onclick = openPanel; host.insertBefore(b, host.firstChild); }
        }
    }
    const PERMS = [
        ['txView', 'View transactions'], ['txAdd', 'Add transactions'], ['txEdit', 'Edit transactions', 'lvl'], ['txDelete', 'Delete transactions', 'lvl'],
        ['acctView', 'View accounts'], ['acctManage', 'Add / edit accounts & icons'], ['loansView', 'View loans'], ['loansManage', 'Manage loans'],
        ['wealthView', 'View wealth'], ['wealthManage', 'Manage wealth'], ['budgetsView', 'View budgets & recurring'], ['budgetsManage', 'Manage budgets & recurring'],
        ['goalsView', 'View savings goals'], ['goalsManage', 'Manage savings goals'], ['noticesView', 'View notices & reply'], ['noticesPost', 'Post notices'], ['catsManage', 'Manage categories & icons'], ['reportsView', 'View reports'], ['exportData', 'Export / backup']
    ];
    const ALLV = { txView: true, acctView: true, loansView: true, wealthView: true, budgetsView: true, reportsView: true, goalsView: true, noticesView: true };
    const PRESETS = {
        none: {}, view: Object.assign({ txEdit: 'none', txDelete: 'none' }, ALLV),
        staff: Object.assign({ txAdd: true, txEdit: 'own', txDelete: 'none' }, ALLV),
        full: Object.assign({ txAdd: true, txEdit: 'all', txDelete: 'all', acctManage: true, loansManage: true, wealthManage: true, budgetsManage: true, catsManage: true, goalsManage: true, noticesPost: true, exportData: true }, ALLV)
    };
    let members = [], openSet = new Set(), panelOpen = false, inviteCode = '';
    function listenMembers() {
        unsubs.members = orgDoc().collection('members').onSnapshot(s => {
            members = s.docs.map(d => Object.assign({ uid: d.id }, d.data()));
            const me = members.find(m => m.uid === MC.uid); if (me) inviteCode = me.inviteCode || '';
            if (panelOpen) renderPanel();
        }, e => console.error(e));
    }
    function syncInfo() {
        const n = Object.keys(sync.maps).map(k => k + ' ' + (sync.maps[k] ? sync.maps[k].size : 0)).join(' · ');
        const e = Object.entries(sync.errs || {}).map(([k, v]) => k + ': ' + v).join(', ');
        return '<div class="mc-sub">Synced: ' + esc(n || 'nothing yet') + '</div>' + (e ? '<div class="mc-err">Problems → ' + esc(e) + '</div>' : '');
    }
    function openPanel() { panelOpen = true; panel.style.display = 'flex'; renderPanel(); }
    function renderPanel() {
        let h = `<div class="mc-card"><h2>👤 ${esc(MC.orgName || 'Account')}</h2>
          <div class="mc-sub">${esc(MC.name)} · ${esc(MC.email)} · ${isAdmin() ? 'Admin' : 'Member'} · v${esc(window.APP_VERSION || '')}</div>${syncInfo()}`;
        if (isAdmin()) {
            h += `<h3>Company name</h3><input id="mc-org-name" value="${esc(MC.orgName)}" maxlength="60"><button class="mc-btn alt sm" data-act="rename">Save name</button>`;
            h += `<h3>Invite code</h3><div class="mc-code">${esc(inviteCode || '—')}</div>
              <button class="mc-btn alt sm" data-act="copy">Copy</button><button class="mc-btn alt sm" data-act="newcode">New code</button>
              <div class="mc-sub">Share the code. Anyone who joins starts with no access until you approve them.</div><h3>Members</h3>`;
            members.filter(m => m.uid !== MC.uid).sort((a, b) => (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1)).forEach(m => {
                const p = m.perms || {};
                h += `<div class="mc-mem" data-uid="${esc(m.uid)}"><b>${esc(m.name)}</b><span class="mc-pill ${esc(m.status)}">${esc(m.status)}</span>
                  <div class="mc-sub">${esc(m.email)}</div>
                  ${m.status !== 'active' ? '<button class="mc-btn sm" data-act="approve">Approve</button>' : '<button class="mc-btn bad sm" data-act="suspend">Suspend</button>'}
                  <button class="mc-btn bad sm" data-act="remove">Remove</button>
                  <details data-uid="${esc(m.uid)}" ${openSet.has(m.uid) ? 'open' : ''}><summary>Permissions</summary>
                    <button class="mc-btn alt sm" data-act="preset" data-p="none">No access</button><button class="mc-btn alt sm" data-act="preset" data-p="view">View only</button>
                    <button class="mc-btn alt sm" data-act="preset" data-p="staff">Staff</button><button class="mc-btn alt sm" data-act="preset" data-p="full">Full</button>`;
                PERMS.forEach(([k, label, kind]) => {
                    h += kind === 'lvl'
                        ? `<div class="mc-perm"><select data-perm="${k}">${['none', 'own', 'all'].map(v => `<option value="${v}" ${(p[k] || 'none') === v ? 'selected' : ''}>${v === 'own' ? 'own only' : v}</option>`).join('')}</select> ${label}</div>`
                        : `<div class="mc-perm"><input type="checkbox" data-perm="${k}" ${p[k] === true ? 'checked' : ''}> ${label}</div>`;
                });
                h += '</details></div>';
            });
            if (members.length <= 1) h += '<div class="mc-sub">No members yet.</div>';
        }
        h += `<button class="mc-btn alt" data-act="close">Close</button>${signOutBtn}<div class="mc-err" id="mc-err"></div></div>`;
        panel.innerHTML = h; bindSignOut();
    }
    panel.addEventListener('toggle', e => { const d = e.target; if (d.tagName === 'DETAILS') { d.open ? openSet.add(d.dataset.uid) : openSet.delete(d.dataset.uid); } }, true);
    panel.addEventListener('click', async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act, uid = (b.closest('[data-uid]') || {}).dataset ? b.closest('[data-uid]').dataset.uid : null;
        const mref = id => orgDoc().collection('members').doc(id);
        try {
            if (act === 'close') { panelOpen = false; panel.style.display = 'none'; }
            else if (act === 'copy') { await navigator.clipboard.writeText(inviteCode); err('Code copied.'); }
            else if (act === 'newcode') {
                const code = newCode();
                await db.collection('invites').doc(code).set({ orgId: MC.orgId, active: true, createdAt: FV.serverTimestamp() });
                if (inviteCode) await db.collection('invites').doc(inviteCode).update({ active: false }).catch(() => {});
                await mref(MC.uid).update({ inviteCode: code });
            }
            else if (act === 'rename') {
                const v = ($('mc-org-name').value || '').trim();
                if (!v) { err('Please enter a company name.'); return; }
                await orgDoc().update({ name: v }); MC.orgName = v; refreshChrome(); renderPanel(); err('Company name saved.');
            }
            else if (act === 'approve') await mref(uid).update({ status: 'active' });
            else if (act === 'suspend') await mref(uid).update({ status: 'suspended' });
            else if (act === 'remove') { if (confirm('Remove this member? They lose all access.')) await mref(uid).delete(); }
            else if (act === 'preset') await mref(uid).update({ perms: PRESETS[b.dataset.p] });
        } catch (x) { err(x.message); }
    });
    panel.addEventListener('change', async e => {
        const el = e.target; if (!el.dataset.perm) return;
        const uid = el.closest('[data-uid]').dataset.uid;
        const val = el.type === 'checkbox' ? el.checked : el.value;
        try { await orgDoc().collection('members').doc(uid).update({ ['perms.' + el.dataset.perm]: val }); } catch (x) { err(x.message); }
    });
})();
