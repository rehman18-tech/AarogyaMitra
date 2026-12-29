// AarogyaMitra PWA registration & honest install UX (Android Chrome + iPhone Safari instructions).
(function () {
  let deferredPrompt = null;
  const isStandalone = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent || '');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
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
  window.mitraInstallPwa = () => {
    if (deferredPrompt) deferredPrompt.prompt();
    else showIosInstructions();
  };
  void origRender;
})();
