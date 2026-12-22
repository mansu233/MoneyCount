// Shows today's day and date (e.g. "Tue 22-12") at the top of the Home screen.
(function () {
    'use strict';
    function draw() {
        const page = document.getElementById('page-dashboard'); if (!page) return;
        let el = document.getElementById('mc-today');
        if (!el) { el = document.createElement('div'); el.id = 'mc-today'; el.style.cssText = 'font-size:1rem;font-weight:bold;color:#00e5ff;letter-spacing:.5px;margin:2px 4px 10px'; page.insertBefore(el, page.firstChild); }
        const d = new Date(), p = n => String(n).padStart(2, '0');
        const t = '📅 ' + d.toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + p(d.getDate()) + '-' + p(d.getMonth() + 1);
        if (el.textContent !== t) el.textContent = t;
    }
    draw(); setInterval(draw, 30000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
})();
