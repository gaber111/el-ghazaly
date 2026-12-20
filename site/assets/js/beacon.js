/* Storefront visitor beacons. Nothing here may affect the page:
   every step is wrapped, nothing is awaited by page code, and a failed
   or missing endpoint is ignored. Honours Do Not Track by sending nothing. */
(function () {
  'use strict';
  try {
    var ENDPOINT = 'https://el-ghazaly-admin.pages.dev/api/analytics/hit';
    var KEY = 'gz_vid';
    var BEAT_MS = 60000;
    var SLOW_MS = 300000;

    var dnt = navigator.doNotTrack || window.doNotTrack || navigator.msDoNotTrack;
    if (dnt === '1' || dnt === 'yes' || dnt === true) return;

    var vid = '';
    try { vid = localStorage.getItem(KEY) || ''; } catch (e) {}
    if (!vid) {
      try {
        vid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
          : 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      } catch (e) {
        vid = 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      }
      try { localStorage.setItem(KEY, vid); } catch (e) {}
    }

    var ref = '';
    try { ref = document.referrer ? (new URL(document.referrer)).hostname : ''; } catch (e) { ref = ''; }

    function payload(event) {
      return JSON.stringify({ vid: vid, path: location.pathname, ref: ref, event: event });
    }

    function send(event) {
      try {
        var body = payload(event);
        // text/plain keeps the beacon a simple cross-origin request: no preflight,
        // so it is not dropped when the collector has no OPTIONS handler.
        if (navigator.sendBeacon) {
          var ok = navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
          if (ok) return;
        }
        if (window.fetch) {
          fetch(ENDPOINT, {
            method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true,
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: body
          })['catch'](function () {});
        }
      } catch (e) {}
    }

    var timer = null, beats = 0;
    function beat() {
      if (document.hidden) return;
      send('beat');
      beats++;
      // a tab left open for hours must not keep writing one row a minute:
      // after the first hour, one beat every five minutes keeps it visible for a live count
      if (beats === 60) { stop(); start(SLOW_MS); }
    }
    function start(ms) {
      if (timer || document.hidden) return;
      timer = setInterval(beat, ms || BEAT_MS);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }

    send('page');

    try {
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stop();
        else { send('beat'); start(); }
      }, false);
      window.addEventListener('pagehide', stop, false);
      window.addEventListener('pageshow', start, false);
    } catch (e) {}

    start();
  } catch (e) {}
})();
