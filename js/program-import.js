/** Import d'un programme (PDF, photo ou texte) : analyse par le serveur (Gemini), puis création locale. */

import { PUSH_CONFIG } from './config.js';
import { restLabelFor, TEMPLATE_ICONS } from './templates.js';

const MAX_BYTES = 12 * 1024 * 1024;
const UNIT = { 'weight-reps': 'reps', reps: 'reps', duration: 's', 'weight-distance': 'm' };

function uid(prefix) {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsDataURL(file);
  });
}

function mimeOf(file) {
  if (file.type) return file.type;
  const ext = file.name.split('.').pop().toLowerCase();
  return { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' }[ext] || '';
}

/** { file } ou { text } → programme brut renvoyé par le serveur. */
export async function analyzeProgram({ file, text }) {
  const server = (PUSH_CONFIG.serverUrl || '').replace(/\/+$/, '');
  if (!server) throw new Error('Serveur non configuré.');
  let body;
  if (file) {
    if (file.size > MAX_BYTES) throw new Error('Fichier trop lourd (12 Mo max).');
    body = { data: await fileToBase64(file), mimeType: mimeOf(file) };
  } else {
    body = { text: String(text || '').trim() };
    if (body.text.length < 20) throw new Error('Colle un peu plus de texte.');
  }
  let response;
  try {
    response = await fetch(`${server}/api/import-program`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(PUSH_CONFIG.apiKey ? { 'x-api-key': PUSH_CONFIG.apiKey } : {}) },
      body: JSON.stringify(body),
      // Le serveur gratuit peut mettre ~1 min à se réveiller, puis l'analyse prend quelques secondes.
      signal: AbortSignal.timeout(150_000),
    });
  } catch {
    throw new Error('Pas de réponse du serveur. Vérifie ta connexion et réessaie.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.ok) throw new Error(payload.message || 'Analyse impossible.');
  return payload.program;
}

/** Programme brut → { program, templates, exercises } prêts à enregistrer. */
export function buildImport(raw, existingTemplates = []) {
  const programId = uid('prog');
  const used = new Set(existingTemplates.map((t) => t.code));
  const order = existingTemplates.length;
  const nextCode = () => {
    for (let i = 0; i < 26; i += 1) {
      const letter = String.fromCharCode(65 + i);
      if (!used.has(letter)) return used.add(letter), letter;
    }
    const code = String(used.size + 1);
    used.add(code);
    return code;
  };
  const exercises = [];
  const templates = raw.seances.slice(0, 7).map((seance, index) => {
    const exerciseIds = seance.exercises.map((e) => {
      const name = e.name.trim();
      const exercise = {
        id: uid('ex'),
        name,
        shortName: name.length > 26 ? `${name.slice(0, 25).trim()}…` : name,
        tracking: e.tracking,
        setsMin: e.sets,
        setsMax: e.sets,
        repsMin: e.repsMin,
        repsMax: e.repsMax,
        repsUnit: UNIT[e.tracking] || 'reps',
        per: e.perSide && UNIT[e.tracking] === 'reps' ? 'côté' : null,
        restSec: e.restSec,
        restLabel: restLabelFor(e.restSec),
        weightStep: 2.5,
        cue: e.cue || '',
        custom: true,
      };
      exercises.push(exercise);
      return exercise.id;
    });
    return {
      id: uid('s'),
      code: nextCode(),
      name: seance.name,
      icon: TEMPLATE_ICONS.includes(seance.icon) ? seance.icon : 'dumbbell',
      focus: [],
      warmup: '',
      note: '',
      custom: true,
      programId,
      order: order + index,
      exerciseIds,
    };
  });
  return {
    program: { id: programId, name: raw.programName, perWeek: raw.perWeek },
    templates,
    exercises,
  };
}
