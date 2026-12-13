// MoneyCount Notices board: admin (and members the admin allows) post notices / reminders,
// everyone with access reads them, sees who has read them, and can add short replies.
(function () {
    'use strict';
    const S = () => (typeof state !== 'undefined' ? state : null);
    const $ = id => document.getElementById(id);
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const cloud = () => !!(window.MC && MC.uid);
    const can = k => cloud() && MC.can && MC.can(k);
    const me = () => (window.MC && MC.uid) || '';
    const isoToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const sheet = (t, h) => window.mcOpenSheet && mcOpenSheet(t, h);
    const closeSheet = () => window.mcCloseSheet && mcCloseSheet();

    function data() {
        const s = S(); if (!s) return null;
        if (!s.notices) {
            let d = {}; try { d = JSON.parse(localStorage.getItem('manskit_notice_data')) || {}; } catch (e) { d = {}; }
            s.notices = d.n || []; s.noticeReplies = d.r || []; s.noticeReads = d.d || [];
        }
        return s;
    }
    const origSave = window.saveState;
    if (typeof origSave === 'function') window.saveState = function () {
        const r = origSave.apply(this, arguments);
        try { const s = S(); if (s && s.notices) localStorage.setItem('manskit_notice_data', JSON.stringify({ n: s.notices, r: s.noticeReplies, d: s.noticeReads })); } catch (e) { /* ignore */ }
        return r;
    };

    const readBy = n => (data().noticeReads || []).filter(r => r.noticeId === String(n.id));
    const isRead = n => String(n.uid) === me() || readBy(n).some(r => r.uid === me());
    const unread = () => data().notices.filter(n => !isRead(n));
    const repliesOf = n => (data().noticeReplies || []).filter(r => r.noticeId === String(n.id));
    const canEdit = n => cloud() && (MC.isAdmin() || (can('noticesPost') && String(n.uid) === me()));
    let freshIds = new Set();

    function markRead(list) {
        const s = data(); let changed = false;
        list.forEach(n => {
            if (isRead(n)) return;
            s.noticeReads.push({ id: n.id + '_' + me(), noticeId: String(n.id), uid: me(), name: MC.name || '', at: Date.now() });
            changed = true;
        });
        if (changed) { saveState(); }
    }

    // ---------- page + More tile ----------
    function build() {
        const more = $('page-more'); if (!more) return;
        if (!$('page-notices')) {
            const g = document.createElement('main'); g.id = 'page-notices'; g.className = 'page';
            g.innerHTML = '<div class="page-header"><h2>📢 Notices</h2><button class="back-btn" data-go="more">← More</button></div>' +
                '<div class="inline-actions"><button class="bw-btn" id="notice-new" data-na="new">+ New notice</button></div><div id="notices-list"></div>';
            more.parentNode.insertBefore(g, more.nextSibling);
        }
        const grid = more.querySelector('.grid-menu');
        if (grid && !$('tile-notices')) { const a = document.createElement('button'); a.className = 'bw-btn'; a.id = 'tile-notices'; a.dataset.go = 'notices'; grid.appendChild(a); }
        const t = $('tile-notices');
        if (t) { t.style.display = cloud() && can('noticesView') ? '' : 'none'; const u = cloud() && data() ? unread().length : 0; t.textContent = '📢 Notices' + (u ? ' (' + u + ' new)' : ''); }
    }

    function renderList() {
        const list = $('notices-list'); if (!list) return;
        const nb = $('notice-new'); if (nb) nb.style.display = can('noticesPost') ? '' : 'none';
        if (!cloud()) { list.innerHTML = '<p class="sub-text">Notices are available when you are signed in to the company books.</p>'; return; }
        if (!can('noticesView')) { list.innerHTML = '<p class="sub-text">You do not have access to notices. Ask the admin to turn on “View notices &amp; reply”.</p>'; return; }
        const ns = data().notices.slice().sort((a, b) => (b.priority === 'urgent') - (a.priority === 'urgent') || b.at - a.at);
        list.innerHTML = ns.length ? ns.map(n => {
            const body = String(n.body || ''); const rc = repliesOf(n).length, seen = readBy(n).length;
            return '<div class="goal-card notice ' + (n.priority === 'urgent' ? 'urgent' : '') + '" data-na="open" data-id="' + n.id + '" style="cursor:pointer;display:block">' +
                '<div><b>' + (n.priority === 'urgent' ? '🚨 ' : '📢 ') + esc(n.title) + '</b>' + (freshIds.has(String(n.id)) ? ' <span class="mc-pill">NEW</span>' : '') + '</div>' +
                '<div style="margin:4px 0;white-space:pre-wrap">' + esc(body.length > 160 ? body.slice(0, 160) + '…' : body) + '</div>' +
                '<small style="color:#8fa3c9">' + esc(n.byName || 'Admin') + ' · ' + esc(when(n.at)) + (n.remindOn ? ' · ⏰ ' + esc(n.remindOn) : '') + ' · 👁 ' + seen + ' · 💬 ' + rc + '</small></div>';
        }).join('') : '<p class="sub-text">No notices yet.' + (can('noticesPost') ? ' Tap “New notice” to post one.' : '') + '</p>';
    }

    function glance() {
        const host = document.querySelector('.sec-glance'); if (!host) return;
        let el = $('glance-notices'); if (!el) { el = document.createElement('div'); el.id = 'glance-notices'; host.insertBefore(el, host.firstChild); }
        if (!cloud() || !can('noticesView') || !data()) { el.innerHTML = ''; return; }
        const today = isoToday();
        const items = data().notices.filter(n => !isRead(n) || n.remindOn === today).sort((a, b) => (b.priority === 'urgent') - (a.priority === 'urgent') || b.at - a.at);
        if (!items.length) { el.innerHTML = ''; return; }
        const urgent = items.some(n => n.priority === 'urgent');
        el.innerHTML = '<div class="due-banner ' + (urgent ? 'late' : '') + '" data-go="notices"><b>📢 ' + items.length + (items.length === 1 ? ' notice' : ' notices') + (items.some(n => n.remindOn === today) ? ' · reminder today' : ' · new') + '</b>' +
            items.slice(0, 2).map(n => '<small>' + (n.priority === 'urgent' ? '🚨 ' : '') + esc(n.title) + ' — ' + esc(n.byName || 'Admin') + '</small>').join('') + (items.length > 2 ? '<small>+ ' + (items.length - 2) + ' more</small>' : '') + '</div>';
    }

    // ---------- sheets ----------
    function form(n) {
        sheet(n ? 'Edit notice' : 'New notice', '<div class="fform"><label>Title</label><input id="nf-title" maxlength="80" value="' + esc(n ? n.title : '') + '" placeholder="e.g. Submit all receipts by Friday">' +
            '<label>Message</label><textarea id="nf-body" rows="5" maxlength="1000" style="width:100%;padding:10px;box-sizing:border-box;font-family:inherit">' + esc(n ? n.body : '') + '</textarea>' +
            '<label>Priority</label><select id="nf-pri" style="width:100%;padding:10px;font-family:inherit"><option value="normal"' + (n && n.priority !== 'urgent' ? ' selected' : '') + '>Normal</option><option value="urgent"' + (n && n.priority === 'urgent' ? ' selected' : '') + '>🚨 Urgent</option></select>' +
            '<label>Remind everyone on (optional)</label><input id="nf-rem" type="date" value="' + esc(n ? (n.remindOn || '') : '') + '">' +
            '<button class="bw-btn" data-na="save" data-id="' + esc(n ? n.id : '') + '">' + (n ? 'Save changes' : 'Post notice') + '</button><button class="bw-btn outline" data-na="cancel">Cancel</button></div>');
    }
    function detail(n) {
        const seen = readBy(n).map(r => r.name || 'Member');
        const reps = repliesOf(n).sort((a, b) => a.at - b.at).map(r => '<div class="due-row"><div><b>' + esc(r.name || 'Member') + '</b> <small style="color:#8fa3c9">' + esc(when(r.at)) + '</small><div style="white-space:pre-wrap">' + esc(r.text) + '</div></div></div>').join('');
        sheet(n.title, '<div style="white-space:pre-wrap;margin-bottom:8px">' + esc(n.body) + '</div>' +
            '<small style="color:#8fa3c9;display:block">' + esc(n.byName || 'Admin') + ' · ' + esc(when(n.at)) + (n.remindOn ? ' · ⏰ reminder ' + esc(n.remindOn) : '') + '</small>' +
            '<small style="color:#8fa3c9;display:block;margin:4px 0">👁 Seen by ' + (seen.length ? esc(seen.join(', ')) : 'nobody yet') + '</small>' +
            (canEdit(n) ? '<div style="display:flex;gap:8px;margin:8px 0"><button class="fbtn" data-na="edit" data-id="' + n.id + '">✏️ Edit</button><button class="fbtn bad" data-na="del" data-id="' + n.id + '">Delete</button></div>' : '') +
            '<div class="sub-text" style="margin:10px 0 2px">Replies</div>' + (reps || '<p class="sub-text">No replies yet.</p>') +
            '<div class="fform"><input id="nr-text" maxlength="200" placeholder="Write a short reply…"><button class="bw-btn" data-na="reply" data-id="' + n.id + '">Send reply</button></div>');
    }

    document.addEventListener('click', e => {
        const el = e.target.closest('[data-na]'); if (!el || !data()) return;
        const act = el.dataset.na, id = el.dataset.id; const s = data();
        const n = id ? s.notices.find(x => String(x.id) === id) : null;
        if (act === 'cancel') { closeSheet(); }
        else if (act === 'new') { if (can('noticesPost')) form(null); }
        else if (act === 'open' && n) { markRead([n]); freshIds.delete(String(n.id)); detail(n); }
        else if (act === 'edit' && n && canEdit(n)) form(n);
        else if (act === 'save') {
            const title = ($('nf-title').value || '').trim(), body = ($('nf-body').value || '').trim();
            if (!title) { alert('Please enter a title.'); return; }
            const cur = id ? s.notices.find(x => String(x.id) === id) : null;
            if (cur) { cur.title = title; cur.body = body; cur.priority = $('nf-pri').value; cur.remindOn = $('nf-rem').value || ''; }
            else { const nn = { id: Date.now(), title, body, priority: $('nf-pri').value, remindOn: $('nf-rem').value || '', uid: me(), byName: MC.name || (MC.isAdmin() ? 'Admin' : 'Member'), at: Date.now() }; s.notices.push(nn); }
            saveState(); closeSheet(); if (typeof renderAll === 'function') renderAll(); renderList();
        } else if (act === 'reply' && n) {
            const text = ($('nr-text').value || '').trim(); if (!text) return;
            s.noticeReplies.push({ id: Date.now(), noticeId: String(n.id), uid: me(), name: MC.name || '', text, at: Date.now() });
            saveState(); detail(n); renderList();
        } else if (act === 'del' && n && canEdit(n)) {
            if (confirm('Delete this notice? The admin can restore it from Trash.')) { s.notices = s.notices.filter(x => x !== n); saveState(); closeSheet(); if (typeof renderAll === 'function') renderAll(); renderList(); }
        }
    });

    function refresh() { if (!data()) return; build(); glance(); renderList(); }
    ['renderAll', 'showPage'].forEach(fn => {
        const o = window[fn]; if (typeof o !== 'function') return;
        window[fn] = function () {
            const r = o.apply(this, arguments);
            try {
                if (fn === 'showPage') {
                    build();
                    if (arguments[0] === 'notices' && data() && cloud() && can('noticesView')) { freshIds = new Set(unread().map(n => String(n.id))); markRead(data().notices); }
                    renderList();
                } else refresh();
            } catch (e) { console.error(fn, e); }
            return r;
        };
    });
    try { refresh(); } catch (e) { /* next render completes it */ }
})();
