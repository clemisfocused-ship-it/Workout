/** Demandes d'ami reçues : pastille, carte sur l'accueil et message dans l'app. */

import { getSocialUser, isSocialConfigured, loadFriends } from './social.js';
import { escapeHtml, icon, toast } from './ui.js';

const SEEN_KEY = 'workout-friend-seen';
let incoming = [];

function nameOf(entry) {
  return entry?.profile?.name || 'Quelqu’un';
}

/** Reporte l'état connu sur l'écran affiché. */
export function paintFriendAlerts() {
  const count = incoming.length;
  document.querySelectorAll('[data-friend-badge]').forEach((badge) => {
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.hidden = !count;
  });
  document.querySelectorAll('[data-friend-alert]').forEach((slot) => {
    slot.innerHTML = count
      ? `<a class="cv-friend-alert" href="#/friends">
          <span class="cv-friend-alert-icon">${icon('users', { size: 22 })}</span>
          <span class="cv-friend-alert-text">
            <strong>${escapeHtml(count > 1 ? `${count} demandes d’ami` : `${nameOf(incoming[0])} veut t’ajouter`)}</strong>
            <span>Touche pour répondre</span>
          </span>
          ${icon('chevronRight', { size: 20, strokeWidth: 2.2 })}
        </a>`
      : '';
  });
}

export async function refreshFriendAlerts() {
  if (!isSocialConfigured() || !getSocialUser()) {
    incoming = [];
    paintFriendAlerts();
    return;
  }
  try {
    incoming = (await loadFriends()).incoming;
  } catch {
    return;
  }
  const seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'));
  const fresh = incoming.filter((entry) => !seen.has(entry.id));
  if (fresh.length && !window.location.hash.startsWith('#/friends')) {
    toast(`${nameOf(fresh[0])} veut t’ajouter en ami.`, { tone: 'success' });
  }
  localStorage.setItem(SEEN_KEY, JSON.stringify(incoming.map((entry) => entry.id)));
  paintFriendAlerts();
}

export function startFriendAlerts() {
  const check = () => {
    if (document.visibilityState === 'visible') refreshFriendAlerts();
  };
  document.addEventListener('visibilitychange', check);
  window.setInterval(check, 60000);
  check();
}
