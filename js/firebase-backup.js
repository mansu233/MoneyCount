// ============================================================================
// Cloud Backup (Firebase) — optional. Requires js/firebase-config.js to be filled
// in with your own Firebase project's credentials (see FIREBASE_SETUP.md).
//
// How it works: signing up/logging in with email + password gives you a stable
// identity you can use on any device. "Backup Now" writes your entire app state
// to a Firestore document tied to your account (backups/{your-uid}). "Restore
// from Cloud" reads it back — handy for moving to a new phone or recovering
// after clearing browser data.
//
// This file relies on `state`, `saveState`, and `renderAll` from js/main.js,
// so it must be loaded after main.js.
// ============================================================================

(function () {
    function isFirebaseConfigured() {
        return typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length > 0;
    }

    document.addEventListener('DOMContentLoaded', () => {
        const authBox = document.getElementById('firebase-auth-box');
        const loggedInBox = document.getElementById('firebase-logged-in-box');
        const statusText = document.getElementById('firebase-status-text');
        const userEmailText = document.getElementById('firebase-user-email');
        const lastBackupText = document.getElementById('firebase-last-backup-text');

        function setStatus(msg, isError) {
            if (!statusText) return;
            statusText.innerText = msg;
            statusText.style.color = isError ? '#ff3b30' : '#0a7d00';
        }

        if (!isFirebaseConfigured()) {
            if (authBox) authBox.style.display = 'none';
            if (loggedInBox) loggedInBox.style.display = 'none';
            setStatus("Cloud backup isn't set up yet — add your Firebase project config to js/firebase-config.js (see FIREBASE_SETUP.md).", false);
            if (statusText) statusText.style.color = '#ff9500';
            return;
        }

        const auth = firebase.auth();
        const db = firebase.firestore();

        // Shows when this account's cloud backup was last updated, so before you hit "Backup
        // Now" or "Restore" on a given device, you can see whether the cloud copy is newer or
        // older than what's in front of you — important once more than one device is involved.
        function refreshLastBackupTime() {
            const user = auth.currentUser;
            if (!user || !lastBackupText) return;
            lastBackupText.innerText = 'Checking last backup time...';
            db.collection('backups').doc(user.uid).get()
                .then(doc => {
                    if (doc.exists && doc.data().updatedAt && doc.data().updatedAt.toDate) {
                        lastBackupText.innerText = `Last cloud backup: ${doc.data().updatedAt.toDate().toLocaleString()}`;
                    } else {
                        lastBackupText.innerText = 'No cloud backup yet for this account.';
                    }
                })
                .catch(() => { lastBackupText.innerText = ''; });
        }

        auth.onAuthStateChanged(user => {
            if (user) {
                if (authBox) authBox.style.display = 'none';
                if (loggedInBox) loggedInBox.style.display = 'block';
                if (userEmailText) userEmailText.innerText = user.email;
                setStatus('', false);
                refreshLastBackupTime();
            } else {
                if (authBox) authBox.style.display = 'block';
                if (loggedInBox) loggedInBox.style.display = 'none';
            }
        });

        document.getElementById('firebase-signup-btn')?.addEventListener('click', () => {
            const email = document.getElementById('firebase-email').value.trim();
            const password = document.getElementById('firebase-password').value;
            if (!email || !password) { setStatus('Enter an email and password.', true); return; }
            if (password.length < 6) { setStatus('Password must be at least 6 characters.', true); return; }

            setStatus('Creating account...', false);
            auth.createUserWithEmailAndPassword(email, password)
                .then(() => setStatus('Account created — you are now logged in!', false))
                .catch(err => setStatus(err.message, true));
        });

        document.getElementById('firebase-login-btn')?.addEventListener('click', () => {
            const email = document.getElementById('firebase-email').value.trim();
            const password = document.getElementById('firebase-password').value;
            if (!email || !password) { setStatus('Enter an email and password.', true); return; }

            setStatus('Logging in...', false);
            auth.signInWithEmailAndPassword(email, password)
                .then(() => setStatus('Logged in!', false))
                .catch(err => setStatus(err.message, true));
        });

        // Firebase's own built-in password reset — sends a real email automatically,
        // no server setup needed on our end. Useful when logging in from a second
        // device and the password doesn't match what's remembered.
        document.getElementById('firebase-forgot-btn')?.addEventListener('click', () => {
            const email = document.getElementById('firebase-email').value.trim();
            if (!email) {
                setStatus('Enter your email above first, then tap "Forgot Password?" again.', true);
                return;
            }
            if (!confirm(`Send a password reset link to ${email}?`)) return;

            setStatus('Sending reset email...', false);
            auth.sendPasswordResetEmail(email)
                .then(() => setStatus(`✅ Reset email sent to ${email} — check your inbox (and spam folder).`, false))
                .catch(err => setStatus(err.message, true));
        });

        document.getElementById('firebase-logout-btn')?.addEventListener('click', () => {
            auth.signOut().then(() => setStatus('Logged out.', false));
        });

        document.getElementById('firebase-backup-btn')?.addEventListener('click', () => {
            const user = auth.currentUser;
            if (!user) { setStatus('Please log in first.', true); return; }

            const backupData = {
                accounts: state.accounts,
                transactions: state.transactions,
                wealth: state.wealth,
                loans: state.loans,
                incomeCategories: state.incomeCategories,
                expenseCategories: state.expenseCategories,
                recurringRules: state.recurringRules,
                budgets: state.budgets,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            setStatus('Backing up to the cloud...', false);
            db.collection('backups').doc(user.uid).set(backupData)
                .then(() => {
                    setStatus('✅ Backed up to the cloud!', false);
                    refreshLastBackupTime();
                })
                .catch(err => setStatus(err.message, true));
        });

        document.getElementById('firebase-restore-btn')?.addEventListener('click', () => {
            const user = auth.currentUser;
            if (!user) { setStatus('Please log in first.', true); return; }

            setStatus('Checking for a cloud backup...', false);
            db.collection('backups').doc(user.uid).get()
                .then(doc => {
                    if (!doc.exists) {
                        setStatus('No cloud backup found for this account yet.', true);
                        return;
                    }
                    if (!confirm('⚠️ This will overwrite your current app data with your cloud backup. Continue?')) {
                        setStatus('', false);
                        return;
                    }

                    const data = doc.data();
                    if (data.accounts) state.accounts = data.accounts;
                    if (data.transactions) state.transactions = data.transactions;
                    if (data.wealth) state.wealth = data.wealth;
                    if (data.loans) state.loans = data.loans;
                    if (data.incomeCategories) state.incomeCategories = data.incomeCategories;
                    if (data.expenseCategories) state.expenseCategories = data.expenseCategories;
                    if (data.recurringRules) state.recurringRules = data.recurringRules;
                    if (data.budgets) state.budgets = data.budgets;

                    saveState();
                    renderAll();
                    setStatus('✅ Restored from cloud backup!', false);

                    if (data.updatedAt && data.updatedAt.toDate && lastBackupText) {
                        lastBackupText.innerText = `Last cloud backup: ${data.updatedAt.toDate().toLocaleString()}`;
                    }
                })
                .catch(err => setStatus(err.message, true));
        });
    });
})();
