// MoneyCount auto lock: after 1 minute with no touch, scroll or key press, sign out (once data is synced).
(function () {
    'use strict';
    const IDLE = 60000;
    let last = Date.now(), busy = false;
    const touch = () => { last = Date.now(); };
    ['touchstart', 'pointerdown', 'pointermove', 'scroll', 'wheel', 'keydown', 'click'].forEach(e => document.addEventListener(e, touch, { capture: true, passive: true }));
    function check() {
        if (busy || Date.now() - last < IDLE) return;
        let u = null; try { u = firebase.auth().currentUser; } catch (e) { /* not ready */ }
        if (!u) return;
        if (window.MC && MC.pending > 0) return; // wait until everything is synced
        busy = true;
        firebase.auth().signOut().then(() => location.reload()).catch(() => { busy = false; });
    }
    setInterval(check, 5000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    // sync status shown in Settings
    setInterval(() => { const s = document.getElementById('set-sync'), b = document.getElementById('sync-badge'); if (s && b) s.textContent = (b.style.display === 'none' ? 'Local only' : b.textContent.replace('●', '').trim()); }, 2000);
})();
