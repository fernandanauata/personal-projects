import { useEffect, useState } from 'preact/hooks';

const preferenceKey = 'fernandanauata.stitchcounter.keepScreenAwake';

export function useScreenWakeLock() {
  const [enabled, setEnabled] = useState(() => {
    try {
      return localStorage.getItem(preferenceKey) !== 'off';
    } catch {
      return true;
    }
  });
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
      cancelRequest = () => {
        cancelled = true;
        release();
      };

      async function acquire() {
        try {
          lock = await navigator.wakeLock.request('screen');
          if (cancelled || document.visibilityState !== 'visible') {
            release();
            return;
          }
          lock.addEventListener('release', () => {
            if (!cancelled && document.visibilityState === 'visible') setUnavailable(true);
          }, { once: true });
          setUnavailable(lock.released);
        } catch {
          if (!cancelled) setUnavailable(true);
        }
      }

      void acquire();
    }

    document.addEventListener('visibilitychange', updateLock);
    updateLock();
    return () => {
      document.removeEventListener('visibilitychange', updateLock);
      cancelRequest?.();
    };
  }, [enabled]);

  function setPreference(next: boolean) {
    setUnavailable(false);
    setEnabled(next);
    try {
      localStorage.setItem(preferenceKey, next ? 'on' : 'off');
    } catch {
      // The toggle still works for this visit if browser storage is blocked.
    }
  }

  return { enabled, unavailable, setPreference };
}
