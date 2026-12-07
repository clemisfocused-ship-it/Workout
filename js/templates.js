/** Séances du programme : ordre de rotation, icônes, estimation de durée. */

import { icon } from './ui.js';

export const TEMPLATE_ICONS = [
  'dumbbell', 'barbell', 'kettlebell', 'pullup', 'lunge',
  'biceps', 'abs', 'lightning', 'flame', 'heart', 'pulse',
  'bike', 'swim', 'rowing', 'jumpRope', 'boxing', 'yoga',
  'mountain', 'mapPin', 'target', 'timer', 'trophy', 'star',
  'sun', 'moon',
];

/** Ordre des icônes par défaut des 3 séances d'origine. */
const DEFAULT_ICONS = ['dumbbell', 'pullup', 'lunge'];

/* --------------------------------------------------------------------------
 * Programmes (splits) : chaque séance appartient à un programme ; un seul
 * programme est actif à la fois et c'est lui qui s'affiche sur l'accueil.
 * ------------------------------------------------------------------------ */

export const DEFAULT_PROGRAM_ID = 'default';
export const MAX_TEMPLATES_PER_PROGRAM = 7;

export function programIdOf(template) {
  return template?.programId || DEFAULT_PROGRAM_ID;
}

export function templatesOfProgram(templatesOrMap, programId) {
  return orderedTemplates(templatesOrMap).filter((t) => programIdOf(t) === programId);
}

/** Séances dans l'ordre de la rotation (champ `order`, sinon le code A, B, C…). */
export function orderedTemplates(templatesOrMap) {
  const list = Array.isArray(templatesOrMap) ? templatesOrMap : Object.values(templatesOrMap || {});
  // Séances d'origine enregistrées avant l'éditeur : pas de champ `order`,
  // leur lettre (A, B, C…) donne la position.
  const position = (t) => {
    if (Number.isFinite(t.order)) return t.order;
    const code = String(t.code || '');
    return /^[A-Z]$/.test(code) ? code.charCodeAt(0) - 65 : 1000;
  };
  return [...list].sort((a, b) => {
    const oa = position(a);
    const ob = position(b);
    if (oa !== ob) return oa - ob;
    return String(a.code || a.id).localeCompare(String(b.code || b.id));
  });
}

export function templateIconName(template, index = 0) {
  if (template?.icon && TEMPLATE_ICONS.includes(template.icon)) return template.icon;
  return DEFAULT_ICONS[index % DEFAULT_ICONS.length];
}

export function iconGlyph(name, large = true) {
  return name === 'dumbbell'
    ? icon('dumbbell', { size: large ? 40 : 30, filled: true })
    : icon(name, { size: large ? 34 : 26, strokeWidth: 2 });
}

export function templateGlyph(template, index = 0, large = true) {
  return iconGlyph(templateIconName(template, index), large);
}

/** Durée estimée : séries × (temps d'effort ~40 s + repos), arrondie à 5 min. */
export function estimateMinutes(template, exercisesById) {
  let seconds = 6 * 60; // échauffement rapide
  for (const id of template?.exerciseIds || []) {
    const exercise = exercisesById[id];
    if (!exercise) continue;
    const sets = Number(exercise.setsMax || exercise.setsMin) || 3;
    seconds += sets * (40 + (Number(exercise.restSec) || 90));
  }
  return Math.max(10, Math.round(seconds / 300) * 5);
}

export function totalSets(template, exercisesById) {
  return (template?.exerciseIds || []).reduce(
    (sum, id) => sum + (Number(exercisesById[id]?.setsMax || exercisesById[id]?.setsMin) || 0),
    0,
  );
}

export function restLabelFor(seconds) {
  const s = Math.round(Number(seconds) || 0);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return rest ? `${m} min ${String(rest).padStart(2, '0')}` : `${m} min`;
}

export function targetLabel(exercise) {
  const sets = exercise.setsMin === exercise.setsMax ? String(exercise.setsMax) : `${exercise.setsMin}–${exercise.setsMax}`;
  const range = exercise.repsMin === exercise.repsMax ? String(exercise.repsMin) : `${exercise.repsMin}–${exercise.repsMax}`;
  if (exercise.tracking === 'duration') return `${sets} × ${range} s`;
  if (exercise.repsUnit === 'm' || exercise.tracking === 'weight-distance') return `${sets} × ${range} m`;
  return `${sets} × ${range}${exercise.per ? ` / ${exercise.per}` : ''}`;
}
