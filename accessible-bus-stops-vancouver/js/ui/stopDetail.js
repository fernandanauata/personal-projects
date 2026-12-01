import { isAccessible, accessibilityLabel, splitStopName, scheduleUrl } from '../stops.js';
import { escapeHtml, accessibilityGlyph } from '../util.js';
import { formatDistance } from '../geo.js';

const STOP_TYPES = {
  bus: 'Bus stop',
  skytrain: 'SkyTrain platform',
  seabus: 'SeaBus terminal',
  'west-coast-express': 'West Coast Express platform',
};

export function createStopDetail(root, { onClose }) {
  // app.js calls render() on every state change, including ones with
  // nothing to do with the detail panel (e.g. hovering a different list
  // row while this stop stays selected) — without this guard, each of
  // those would rebuild the panel's innerHTML and steal focus back to
  // the close button mid-interaction.
  let lastStopId = null;

  root.addEventListener('click', (event) => {
    if (event.target.closest('#detail-close')) onClose();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') onClose();
  });

  function render(stop, { distanceM } = {}) {
    if ((stop?.id ?? null) === lastStopId) return;
    lastStopId = stop?.id ?? null;

    if (!stop) {
      root.hidden = true;
      root.innerHTML = '';
      return;
    }

    const { direction, place } = splitStopName(stop.name);
    const accessible = isAccessible(stop);

    root.hidden = false;
    root.innerHTML = `
      <button type="button" id="detail-close" class="detail-close" aria-label="Close stop details">&times;</button>
      <h2 class="detail-title">${direction ? `<span class="detail-direction">${direction}</span> ` : ''}${escapeHtml(place)}</h2>
      <p class="detail-badge ${accessible ? 'is-accessible' : 'is-limited'}">
        <span aria-hidden="true">${accessibilityGlyph(accessible)}</span> ${accessibilityLabel(stop)}
      </p>
      ${distanceM != null ? `<p class="detail-distance">${formatDistance(distanceM)} away</p>` : ''}
      <dl class="detail-facts">
        ${stop.code ? `<div><dt>Stop number</dt><dd>${escapeHtml(stop.code)}</dd></div>` : ''}
        <div><dt>Location</dt><dd>${stop.lat.toFixed(5)}, ${stop.lon.toFixed(5)}</dd></div>
        ${stop.zone ? `<div><dt>Fare zone</dt><dd>${escapeHtml(stop.zone)}</dd></div>` : ''}
        <div><dt>Type</dt><dd>${STOP_TYPES[stop.mode] ?? 'Transit stop'}</dd></div>
      </dl>
      ${stop.routes.length ? `
        <h3 class="detail-subhead">Routes served</h3>
        <ul class="detail-routes">${stop.routes.map((route) => `<li>${escapeHtml(route)}</li>`).join('')}</ul>
      ` : ''}
      <div class="detail-departures">
        <p class="detail-departures__list">Scheduled departures are temporarily unavailable.</p>
      </div>
      <a class="detail-link" href="${escapeHtml(scheduleUrl(stop))}" target="_blank" rel="noopener noreferrer">
        View schedule on TransLink <span aria-hidden="true">↗</span>
      </a>
    `;
    root.querySelector('#detail-close').focus();
  }

  return { render };
}
