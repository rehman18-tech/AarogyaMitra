// AarogyaMitra PWA registration & honest install UX (Android Chrome + iPhone Safari instructions).
(function () {
  let deferredPrompt = null;
  const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        // Restore existing push subscription silently on reload & re-scope to active patient
        if ('PushManager' in window && Notification?.permission === 'granted') {
          const existing = await reg.pushManager.getSubscription();
          if (existing) {
            const pid = window.mitraActivePatientId || localStorage.mitraDemoPatientId || 'AM-2048';
            const lang = (document.documentElement.lang || 'en').slice(0, 2);
            fetch('/api/push/subscribe', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ patientId: pid, subscription: existing.toJSON(), lang }),
            }).catch(() => {});
          }
        }
      } catch {}
    });
  }

  // Online / offline subtle banner (never fakes AI or emergency actions)
  function updateNetBanner() {
    let b = document.getElementById('mitra-net-banner');
    if (navigator.onLine) {
      b?.remove();
      return;
    }
    if (!b) {
      b = document.createElement('div');
      b.id = 'mitra-net-banner';
      b.style.cssText = 'position:sticky;top:0;z-index:950;padding:10px 14px;background:#ba302c;color:#fff;font:700 14px/1.3 system-ui,sans-serif;text-align:center';
      b.innerHTML = 'You are offline. Call <a href="tel:112" style="color:#fff;text-decoration:underline">112</a> or <a href="tel:108" style="color:#fff;text-decoration:underline">108</a> directly for emergencies.';
      document.body.prepend(b);
    }
  }
  window.addEventListener('online', updateNetBanner);
  window.addEventListener('offline', updateNetBanner);

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    injectInstallBtn();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    document.getElementById('mitra-install-btn')?.remove();
  });

  function showIosInstructions() {
    if (typeof show !== 'function') {
      alert('To install AarogyaMitra on iPhone: tap the Share button in Safari, then tap "Add to Home Screen".');
      return;
    }
    show(
      'Install AarogyaMitra',
      '<p><b>On iPhone / iPad (Safari):</b></p><ol style="text-align:left;line-height:1.65;padding-left:20px"><li>Tap the <b>Share</b> button at the bottom of Safari.</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b> in the top corner.</li></ol><p class="muted" style="font-size:13px">On Android Chrome, use the Install prompt or browser menu → Install app.</p><button type="button" class="primary" data-act="close">Got it</button>'
    );
  }

  function injectInstallBtn() {
    if (isStandalone()) return;
    const foot = document.getElementById('foot');
    if (!foot || document.getElementById('mitra-install-btn')) return;
    const b = document.createElement('button');
    b.id = 'mitra-install-btn';
    b.type = 'button';
    b.className = 'soft';
    b.style.cssText = 'min-height:42px;padding:6px 14px;border-radius:999px;font-size:13px;font-weight:700';
    b.textContent = 'Install AarogyaMitra';
    b.onclick = async () => {
      if (deferredPrompt) {
        try {
          deferredPrompt.prompt();
          const res = await deferredPrompt.userChoice;
          if (res?.outcome === 'accepted') b.remove();
        } catch {}
        deferredPrompt = null;
      } else if (isIos()) {
        showIosInstructions();
      } else {
        showIosInstructions();
      }
    };
    foot.appendChild(b);
  }

  const origRender = window.render;
  document.addEventListener('DOMContentLoaded', () => {
    updateNetBanner();
    setTimeout(injectInstallBtn, 600);
  });
  window.addEventListener('hashchange', () => setTimeout(injectInstallBtn, 200));
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const out = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) out[i] = rawData.charCodeAt(i);
    return out;
  }

  window.mitraSubscribeWebPush = async (patientId = 'AM-2048', lang = 'en') => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return { ok: false, message: 'Background push is not supported by this browser (use installed PWA on Android/iOS 16.4+).' };
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      return { ok: false, message: 'Notification permission denied. Foreground in-app reminders still work.' };
    }
    const st = await (await fetch('/api/push/status', { cache: 'no-store' })).json();
    if (!st.configured || !st.publicKey) {
      return { ok: true, configured: false, message: 'Browser alerts enabled! (VAPID keys not configured on this server yet for closed-app push.)' };
    }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(st.publicKey),
    });
    const res = await fetch('/api/push/subscribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patientId, subscription: sub.toJSON(), lang }),
    });
    if (!res.ok) return { ok: false, message: 'Could not save push subscription on server.' };
    return { ok: true, configured: true, message: 'Background notifications enabled for this device!' };
  };

  window.mitraInstallPwa = () => {
    if (deferredPrompt) deferredPrompt.prompt();
    else showIosInstructions();
  };
  void origRender;
})();
