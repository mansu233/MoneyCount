// Single place to set the app version. Bump this on every release:
// it updates the Settings screen, the lock screen and the service-worker cache.
var APP_VERSION = '1.4.1';

// The service worker also loads this file, where there is no `document`.
if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
        document.querySelectorAll('[data-app-version]').forEach(function (el) {
            el.textContent = 'v' + APP_VERSION;
        });
    });
}
