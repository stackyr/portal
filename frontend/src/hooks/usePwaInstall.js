import { useCallback, useEffect, useState } from 'react';

let globalDeferredPrompt = null;
const promptListeners = new Set();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    globalDeferredPrompt = e;
    promptListeners.forEach((cb) => cb(e));
  });

  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    promptListeners.forEach((cb) => cb(null));
  });
}

function checkStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
}

function detectIos() {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState(() => globalDeferredPrompt);
  const [isInstalled, setIsInstalled] = useState(() => checkStandalone());
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    const syncPrompt = (evt) => setDeferredPrompt(evt);
    promptListeners.add(syncPrompt);

    const onInstalled = () => {
      globalDeferredPrompt = null;
      setDeferredPrompt(null);
      setIsInstalled(true);
      setGuideOpen(false);
    };
    window.addEventListener('appinstalled', onInstalled);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMqChange = () => setIsInstalled(checkStandalone());
    mq?.addEventListener?.('change', onMqChange);

    return () => {
      promptListeners.delete(syncPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', onMqChange);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    const evt = globalDeferredPrompt || deferredPrompt;
    if (evt) {
      await evt.prompt();
      const choice = await evt.userChoice.catch(() => null);
      if (choice?.outcome === 'accepted') {
        globalDeferredPrompt = null;
        setDeferredPrompt(null);
        setIsInstalled(true);
        return { outcome: 'accepted' };
      }
      return { outcome: choice?.outcome || 'dismissed' };
    }
    setGuideOpen(true);
    return { outcome: 'guide' };
  }, [deferredPrompt]);

  return {
    canInstallNative: Boolean(deferredPrompt),
    isIos: detectIos(),
    isInstalled,
    guideOpen,
    setGuideOpen,
    triggerInstall,
  };
}
