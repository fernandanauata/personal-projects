// Registers the offline worker and reports when a newer build has taken over this page.
export function watchForUpdates(workerUrl: string, onReady: () => void) {
  if (!('serviceWorker' in navigator)) return;
  const container = navigator.serviceWorker;
  // The first install also changes the controller; only a replacement means an update.
  const hadController = Boolean(container.controller);
  container.addEventListener('controllerchange', () => {
    if (hadController) onReady();
  });
  container.register(workerUrl, { updateViaCache: 'none' }).then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => undefined);
    });
  }).catch((error) => {
    console.error('Could not enable offline use', error);
  });
}
