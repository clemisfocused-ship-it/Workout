/**
 * Configuration WORKOUT.
 * Remplir PUSH_CONFIG après avoir déployé le petit serveur du dossier /server.
 * Tant que ces valeurs sont vides, l'app l'indique clairement : aucun faux
 * réglage « notifications activées » n'est affiché.
 */

export const APP_VERSION = '1.0.0';
export const APP_NAME = 'WORKOUT';

export const PUSH_CONFIG = {
  // Exemple : 'https://workout-push.onrender.com'
  serverUrl: '',
  // Clé publique VAPID (commence par « B »)
  vapidPublicKey: '',
  // Facultatif : si une clé API est définie côté serveur.
  apiKey: '',
};
