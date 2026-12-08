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

  return unavailable;
}
