// One polite live region for the whole app. It is mounted before any message exists,
// because screen readers often miss text that arrives together with its region.
let region: HTMLElement | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

export function mountAnnouncer(doc: Document = document) {
  region = doc.createElement('p');
  region.className = 'sr-only';
  region.setAttribute('role', 'status');
  doc.body.append(region);
}

/** Speaks a message. Emptying the region first lets the same message be spoken twice. */
export function announce(message: string) {
  const target = region;
  if (!target) return;
  clearTimeout(timer);
  target.textContent = '';
  timer = setTimeout(() => { target.textContent = message; }, 100);
}
