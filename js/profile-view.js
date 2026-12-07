/** Fiche profil complète (la mienne ou celle d'un ami) : bannière importée (facultative), totaux, records, dernières séances. */

import { compactDuration } from './format.js';
import { escapeHtml, icon } from './ui.js';

export function hasBanner(value) {
  return typeof value === 'string' && value.startsWith('data:image/');
}

const WEIGHT_TRACKING = new Set(['weight-reps', 'weight-distance']);

/** Résumé partageable : jamais les séances complètes, seulement records et dernières séances. */
export function summarizeSessions(sessions) {
  const best = new Map();
  for (const session of sessions) {
    for (const exercise of session.exercises || []) {
      if (!WEIGHT_TRACKING.has(exercise.tracking)) continue;
      for (const set of exercise.sets || []) {
        const weight = Number(set.weight) || 0;
        if (weight <= 0) continue;
        const key = exercise.exerciseId || exercise.name;
        const current = best.get(key);
        const reps = Number(set.reps) || 0;
        if (!current || weight > current.w || (weight === current.w && reps > current.r)) {
          best.set(key, { n: String(exercise.shortName || exercise.name || '').slice(0, 40), w: weight, r: reps || null, d: session.finishedAt });
        }
      }
    }
  }
  const records = [...best.values()].sort((a, b) => b.w - a.w).slice(0, 6);
  const recent = sessions.slice(0, 5).map((session) => ({
    n: String(session.templateName || 'Séance').slice(0, 50),
    d: session.finishedAt,
    s: Math.round(Number(session.durationSec) || 0),
    v: (session.exercises || []).reduce((sum, exercise) => sum + (exercise.sets || []).length, 0),
    x: (session.exercises || []).length,
  }));
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const week = sessions.filter((session) => new Date(session.finishedAt).getTime() >= weekAgo).length;
  return { records, recent, week };
}

function formatKgValue(value) {
  return `${String(Math.round(value * 10) / 10).replace('.', ',')} kg`;
}

function relativeDay(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const days = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (days <= 0) return 'Aujourd’hui';
  if (days === 1) return 'Hier';
  if (days < 7) return `Il y a ${days} jours`;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date).replace('.', '');
}

/**
 * p : { name, quote, photo, banner, total_sessions, total_seconds, total_sets, week_sessions, records, recent }
 */
export function profileViewHtml(p, { avatar, emptyQuote = '' } = {}) {
  const sessions = Number(p.total_sessions) || 0;
  const records = Array.isArray(p.records) ? p.records : [];
  const recent = Array.isArray(p.recent) ? p.recent : [];
  const banner = hasBanner(p.banner);
  return `<article class="cv-pf ${banner ? 'has-banner' : ''}">
    ${banner ? `<div class="cv-pf-banner"><img src="${escapeHtml(p.banner)}" alt="" /></div>` : ''}
    <div class="cv-pf-id">
      <div class="cv-pf-avatar">${avatar}</div>
      <h3 class="cv-pf-name">${escapeHtml(p.name || 'Sans pseudo')}</h3>
      ${p.quote ? `<p class="cv-pf-quote">« ${escapeHtml(p.quote)} »</p>` : emptyQuote ? `<p class="cv-pf-empty">${escapeHtml(emptyQuote)}</p>` : ''}
    </div>
    <div class="cv-pf-stats">
      <div><strong class="tnum">${sessions}</strong><span>séance${sessions > 1 ? 's' : ''}</span></div>
      <div><strong class="tnum">${escapeHtml(p.total_seconds ? compactDuration(p.total_seconds) : '0min')}</strong><span>d’entraînement</span></div>
      <div><strong class="tnum">${Number(p.week_sessions) || 0}</strong><span>cette semaine</span></div>
    </div>
    <section class="cv-pf-block">
      <h4>${icon('trophy', { size: 18, strokeWidth: 1.9 })} Records</h4>
      ${
        records.length
          ? `<ul class="cv-pf-records">${records
              .map(
                (r) => `<li><span>${escapeHtml(r.n)}</span><strong class="tnum">${formatKgValue(r.w)}${r.r ? ` <em>× ${r.r}</em>` : ''}</strong></li>`,
              )
              .join('')}</ul>`
          : '<p class="cv-pf-none">Pas encore de record.</p>'
      }
    </section>
    <section class="cv-pf-block">
      <h4>${icon('clock', { size: 18, strokeWidth: 1.9 })} Dernières séances</h4>
      ${
        recent.length
          ? `<ul class="cv-pf-recent">${recent
              .map(
                (s) => `<li>
                  <span class="cv-pf-recent-icon">${icon('dumbbell', { size: 20, filled: true })}</span>
                  <span class="cv-pf-recent-main"><strong>${escapeHtml(s.n)}</strong><span>${escapeHtml(relativeDay(s.d))} · ${escapeHtml(compactDuration(s.s))} · ${s.v} série${s.v > 1 ? 's' : ''}</span></span>
                </li>`,
              )
              .join('')}</ul>`
          : '<p class="cv-pf-none">Aucune séance pour l’instant.</p>'
      }
    </section>
  </article>`;
}
