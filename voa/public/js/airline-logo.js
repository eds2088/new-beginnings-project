// Airline logos (feature 40). Uses the provider's airline_logo (offer.logo /
// segment.logo); when it is missing or fails to load, a colored badge with the
// airline initials is shown instead (deterministic color per airline).
// The initials are drawn by CSS (::before + data-i), so they never pollute the
// card text used by filters / tests. A single capturing 'error' listener
// removes broken <img> elements (installed by installLogoFallback()).
import { esc } from './util.js';
import { initials, hue, safeLogo } from './lib/offers-core.js';

/** Logo badge HTML for an airline name + optional logo URL. size: 'md' | 'sm'. */
export function logoBadge(name, url, size = 'md') {
  const n = String(name || '').split(/\s*\/\s*/)[0];
  const src = safeLogo(url);
  return `<span class="al-logo al-${size}" data-i="${esc(initials(n))}" style="--al-h:${hue(n)}" aria-hidden="true">${src ? `<img class="al-img" src="${esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`;
}

/** Logo for an offer card (first operating airline). */
export function logoHtml(o) {
  const seg = o?.segments?.[0];
  return logoBadge(seg?.airline || o?.airline, o?.logo || seg?.logo, 'md');
}

let installed = false;
export function installLogoFallback() {
  if (installed) return;
  installed = true;
  document.addEventListener('error', e => {
    const img = e.target;
    if (img instanceof HTMLImageElement && img.classList.contains('al-img')) img.remove();
  }, true);
}
