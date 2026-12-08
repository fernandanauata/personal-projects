import { useEffect, useState } from 'preact/hooks';

export function useScreenWakeLock(enabled: boolean) {
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!enabled) return;

    let cancelRequest: (() => void) | undefined;

    function updateLock() {
      if (document.visibilityState !== 'visible') {
        cancelRequest?.();
        cancelRequest = undefined;
        return;
      }
      if (cancelRequest) return;

      let cancelled = false;
      let lock: WakeLockSentinel | undefined;
      const release = () => {
        if (lock && !lock.released) void lock.release().catch(() => {});
      };
      const cancel = () => {
        cancelled = true;
        release();
      };
      cancelRequest = cancel;

      async function acquire() {
        try {
          lock = await navigator.wakeLock.request('screen');
          if (cancelled || document.visibilityState !== 'visible') {
            release();
            return;
          }
          lock.addEventListener('release', () => {
            if (cancelled || cancelRequest !== cancel) return;
            cancelRequest = undefined;
            if (document.visibilityState === 'visible') setUnavailable(true);
          }, { once: true });
          if (lock.released) cancelRequest = undefined;
          setUnavailable(lock.released);
        } catch {
          if (cancelled) return;
          cancelRequest = undefined;
          setUnavailable(true);
        }
      }

      void acquire();
    }

    document.addEventListener('visibilitychange', updateLock);
    window.addEventListener('focus', updateLock);
    window.addEventListener('pageshow', updateLock);
    updateLock();
    return () => {
      document.removeEventListener('visibilitychange', updateLock);
      window.removeEventListener('focus', updateLock);
      window.removeEventListener('pageshow', updateLock);
      cancelRequest?.();
    };
  }, [enabled]);

  return unavailable;
}
