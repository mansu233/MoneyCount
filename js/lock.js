// MoneyCount app lock: 4-digit PIN (privacy lock on this device). Re-locks after 30 s in the background.
(function () {
    'use strict';
    const KEY = 'mc_lock', AWAY = 30000;
    let hiddenAt = 0, fails = 0, until = 0;
    const get = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
    async function hash(pin, salt) {
        const s = salt + ':' + pin;
        if (window.crypto && crypto.subtle) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
        let h = 5381; for (const c of s) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h);
    }
    const css = document.createElement('style');
    css.textContent = '#mc-lock{position:fixed;inset:0;z-index:99999;background:#070916;color:#e8f6ff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}#mc-lock .dots{font-size:2rem;letter-spacing:10px;min-height:2.4rem}#mc-lock .pad{display:grid;grid-template-columns:repeat(3,72px);gap:12px}#mc-lock button{background:transparent;color:#00e5ff;border:1px solid #00e5ff;border-radius:50%;height:72px;font-size:1.5rem}#mc-lock .pad .sm{border:none;font-size:.8rem;border-radius:8px}#mc-lock .msg{color:#ff5c7a;min-height:1.2rem;font-size:.9rem}';
    document.head.appendChild(css);
    // cb(pin) returns an error text to show, or null to finish and close
    function showPad(title, cb, opt) {
        opt = opt || {}; const old = document.getElementById('mc-lock'); if (old) old.remove();
        const o = document.createElement('div'); o.id = 'mc-lock'; let pin = '', busy = false;
        o.innerHTML = '<div style="font-size:1.1rem">' + title + '</div><div class="dots"></div><div class="msg"></div><div class="pad">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => '<button data-k="' + n + '">' + n + '</button>').join('') + '<button class="sm" data-k="x">' + (opt.forgot ? 'Forgot?' : opt.cancel ? 'Cancel' : '') + '</button><button data-k="0">0</button><button class="sm" data-k="b">⌫</button></div>';
        const dots = o.querySelector('.dots'), msg = o.querySelector('.msg'), draw = () => { dots.textContent = '●'.repeat(pin.length) + '○'.repeat(4 - pin.length); }; draw();
        o.onclick = async e => {
            const k = e.target.dataset && e.target.dataset.k; if (!k || busy) return;
            if (k === 'x') { if (opt.forgot) { if (confirm('Forgot PIN? This signs you out of this device. You can sign in again with your account password.')) { try { localStorage.removeItem(KEY); } catch (x) { /* ignore */ } try { await firebase.auth().signOut(); } catch (x) { /* ignore */ } location.reload(); } } else if (opt.cancel) o.remove(); return; }
            if (k === 'b') pin = pin.slice(0, -1); else if (pin.length < 4) pin += k; draw();
            if (pin.length === 4) { busy = true; const r = await cb(pin); busy = false; if (r === null) { o.remove(); return; } msg.textContent = r; pin = ''; draw(); }
        };
        document.body.appendChild(o);
    }
    function unlock() {
        const l = get(); if (!l) return;
        showPad('Enter PIN', async pin => {
            if (Date.now() < until) return 'Too many tries. Wait ' + Math.ceil((until - Date.now()) / 1000) + ' s';
            if (await hash(pin, l.salt) === l.hash) { fails = 0; return null; }
            if (++fails >= 5) { fails = 0; until = Date.now() + 30000; return 'Too many tries. Wait 30 s'; }
            return 'Wrong PIN';
        }, { forgot: true });
    }
    const verify = next => { const l = get(); showPad('Current PIN', async pin => (await hash(pin, l.salt) === l.hash) ? (setTimeout(next, 0), null) : 'Wrong PIN', { cancel: true }); };
    function setNew() {
        showPad('New PIN (4 digits)', first => { setTimeout(() => showPad('Confirm PIN', async second => {
            if (first !== second) return 'PINs do not match';
            const salt = Math.random().toString(36).slice(2); try { localStorage.setItem(KEY, JSON.stringify({ salt, hash: await hash(first, salt) })); } catch (e) { return 'Could not save PIN'; }
            setTimeout(draw, 0); return null;
        }, { cancel: true }), 0); return null; }, { cancel: true });
    }
    function draw() {
        const q = document.getElementById('mc-qs'); if (!q) return;
        let r = document.getElementById('qs-lock'); if (!r) { r = document.createElement('div'); r.id = 'qs-lock'; q.appendChild(r); }
        const on = !!get(), sig = on ? '1' : '0'; if (r.dataset.sig === sig) return; r.dataset.sig = sig;
        r.innerHTML = '<span>App lock (PIN)</span><span>' + (on ? '<button class="icon-btn" data-lk="change">Change</button> <button class="icon-btn" data-lk="off">Remove</button>' : '<button class="icon-btn" data-lk="on">Set PIN</button>') + '</span>';
    }
    document.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('[data-lk]'); if (!b) return;
        if (b.dataset.lk === 'on') setNew(); else if (b.dataset.lk === 'change') verify(setNew); else verify(() => { try { localStorage.removeItem(KEY); } catch (x) { /* ignore */ } draw(); });
    });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) hiddenAt = Date.now();
        else if (get() && hiddenAt && Date.now() - hiddenAt > AWAY && !document.getElementById('mc-lock')) unlock();
    });
    new MutationObserver(draw).observe(document.body, { childList: true, subtree: true });
    unlock(); draw();
})();
