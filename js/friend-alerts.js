/** Demandes d'ami reçues : pastille sur le bouton Amis. */

import { getSocialUser, isSocialConfigured, loadFriends } from './social.js';

let incoming = [];

/** Reporte l'état connu sur l'écran affiché. */
export function paintFriendAlerts() {
  const count = incoming.length;
  document.querySelectorAll('[data-friend-badge]').forEach((badge) => {
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.hidden = !count;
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
