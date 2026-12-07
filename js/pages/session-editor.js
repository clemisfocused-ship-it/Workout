/** Créer ou modifier une séance : nom, icône, exercices (séries, objectif, repos). */

import { deleteTemplate, getActiveDraft, getProgram, getPrograms, saveTemplate } from '../db.js';
import { goBack, navigate } from '../nav.js';
import {
  TEMPLATE_ICONS,
  estimateMinutes,
  iconGlyph,
  MAX_TEMPLATES_PER_PROGRAM,
  orderedTemplates,
  templatesOfProgram,
  restLabelFor,
  targetLabel,
  templateIconName,
} from '../templates.js';
import { confirmDialog, escapeHtml, icon, openSheet, toast } from '../ui.js';

const TRACKING = [
  { id: 'weight-reps', label: 'Poids + reps', unit: 'reps', target: 'Répétitions' },
  { id: 'reps', label: 'Reps seules', unit: 'reps', target: 'Répétitions' },
  { id: 'duration', label: 'Durée', unit: 's', target: 'Secondes' },
  { id: 'weight-distance', label: 'Poids + distance', unit: 'm', target: 'Mètres' },
];

const REST_OPTIONS = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

function uid(prefix) {
  const random = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${random[0].toString(36)}${random[1].toString(36)}`;
}

function nextCode(templates) {
  const used = new Set(templates.map((t) => t.code));
  for (let i = 0; i < 26; i += 1) {
    const letter = String.fromCharCode(65 + i);
    if (!used.has(letter)) return letter;
  }
  return String(templates.length + 1);
}

function clampInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/* -------------------------------------------------------------------------- */

function exerciseRow(exercise, index, count) {
  return `<div class="cv-ed-ex">
    <button type="button" class="cv-ed-ex-main" data-edit-ex="${index}" aria-label="Modifier ${escapeHtml(exercise.name)}">
      <span class="cv-ed-ex-index tnum">${String(index + 1).padStart(2, '0')}</span>
      <span class="cv-ed-ex-text">
        <strong>${escapeHtml(exercise.name)}</strong>
        <span>${escapeHtml(targetLabel(exercise))} · repos ${escapeHtml(restLabelFor(exercise.restSec))}</span>
      </span>
    </button>
    <div class="cv-prog-move">
      <button type="button" class="cv-prog-arrow" data-move-ex="${index}" data-dir="-1" aria-label="Monter" ${index === 0 ? 'disabled' : ''}>${icon('chevronDown', { size: 17, strokeWidth: 2.2, className: 'is-up' })}</button>
      <button type="button" class="cv-prog-arrow" data-move-ex="${index}" data-dir="1" aria-label="Descendre" ${index === count - 1 ? 'disabled' : ''}>${icon('chevronDown', { size: 17, strokeWidth: 2.2 })}</button>
    </div>
  </div>`;
}

function pageHtml(state) {
  const { template, exercises, isNew } = state;
  const list = template.exerciseIds.map((id) => exercises[id]).filter(Boolean);
  const chosenIcon = templateIconName(template, state.index);
  return `<section class="page-enter cv-planning cv-editor">
    <header class="cv-plan-head">
      <button type="button" class="cv-icon-plain" data-back aria-label="Retour">${icon('arrowLeft', { size: 26, strokeWidth: 2.2 })}</button>
      <h1>${isNew ? 'Nouvelle séance' : 'Modifier'}</h1>
    </header>

    <section class="cv-plan-card">
      <label class="form-label" for="ed-name">Nom de la séance</label>
      <input class="input" id="ed-name" maxlength="40" placeholder="Ex. Haut du corps" value="${escapeHtml(template.name)}" data-name />
      <span class="form-label" style="margin-top:16px">Icône</span>
      <div class="cv-ed-icons" role="radiogroup" aria-label="Icône">
        ${TEMPLATE_ICONS.map(
          (name) => `<button type="button" class="cv-ed-icon ${name === chosenIcon ? 'is-on' : ''}" data-icon="${name}" role="radio" aria-checked="${name === chosenIcon}" aria-label="Icône ${name}">${iconGlyph(name, false)}</button>`,
        ).join('')}
      </div>
    </section>

    <section class="cv-plan-card">
      <div class="cv-plan-card-head">
        <h2>Exercices</h2>
        <span>${list.length ? `${list.length} · ≈ ${estimateMinutes(template, exercises)} min` : ''}</span>
      </div>
      ${
        list.length
          ? `<div class="cv-ed-list">${list.map((exercise, index) => exerciseRow(exercise, index, list.length)).join('')}</div>`
          : '<p class="cv-plan-note" style="margin:0 0 4px">Ajoute au moins un exercice.</p>'
      }
      <button type="button" class="button button-secondary button-block cv-ed-add" data-add-ex>${icon('plus', { size: 17, strokeWidth: 2.2 })} Ajouter un exercice</button>
    </section>

    <button type="button" class="cv-cta" data-save>${icon('check', { size: 20, strokeWidth: 2.4 })} Enregistrer la séance</button>
    ${isNew ? '' : '<button type="button" class="text-button cv-friend-delete cv-prog-restore" data-delete>Supprimer la séance</button>'}
  </section>`;
}

/* -------------------------------------------------------------------------- */

function exerciseForm(exercise, { inSession }) {
  const tracking = TRACKING.find((t) => t.id === exercise.tracking) || TRACKING[0];
  const rest = REST_OPTIONS.includes(exercise.restSec) ? exercise.restSec : REST_OPTIONS.reduce((a, b) => (Math.abs(b - exercise.restSec) < Math.abs(a - exercise.restSec) ? b : a));
  return `<div class="cv-ex-form">
    <label class="form-label" for="ex-name">Nom de l’exercice</label>
    <input class="input" id="ex-name" maxlength="60" placeholder="Ex. Développé couché" value="${escapeHtml(exercise.name)}" data-f="name" />

    <span class="form-label">Ce que tu notes</span>
    <div class="cv-ex-seg" role="radiogroup">
      ${TRACKING.map((t) => `<button type="button" class="${t.id === tracking.id ? 'is-on' : ''}" data-tracking="${t.id}" role="radio" aria-checked="${t.id === tracking.id}">${t.label}</button>`).join('')}
    </div>

    <div class="cv-ex-grid">
      <label><span class="form-label">Séries</span><input class="input tnum" type="number" inputmode="numeric" min="1" max="10" value="${exercise.setsMax}" data-f="sets" /></label>
      <label><span class="form-label" data-target-label>${tracking.target} min</span><input class="input tnum" type="number" inputmode="numeric" min="1" max="999" value="${exercise.repsMin}" data-f="min" /></label>
      <label><span class="form-label" data-target-label-max>${tracking.target} max</span><input class="input tnum" type="number" inputmode="numeric" min="1" max="999" value="${exercise.repsMax}" data-f="max" /></label>
    </div>

    <label class="cv-ex-check" ${tracking.unit === 'reps' ? '' : 'hidden'} data-per-row>
      <input type="checkbox" data-f="per" ${exercise.per ? 'checked' : ''} /> <span>Par côté (chaque bras / jambe)</span>
    </label>

    <label class="form-label" for="ex-rest">Repos entre les séries</label>
    <select class="input" id="ex-rest" data-f="rest">
      ${REST_OPTIONS.map((s) => `<option value="${s}" ${s === rest ? 'selected' : ''}>${restLabelFor(s)}</option>`).join('')}
    </select>

    <label class="form-label" for="ex-cue">Consigne <span class="cv-ex-optional">(facultatif)</span></label>
    <textarea class="textarea" id="ex-cue" maxlength="240" placeholder="Ex. Contrôle la descente, garde le dos droit." data-f="cue">${escapeHtml(exercise.cue || '')}</textarea>
    ${inSession ? '<p class="form-hint">Les changements s’appliquent à cet exercice partout dans ton programme. Ton historique est conservé.</p>' : ''}
  </div>`;
}

function readExerciseForm(wrapper, base, trackingId) {
  const get = (f) => wrapper.querySelector(`[data-f="${f}"]`);
  const tracking = TRACKING.find((t) => t.id === trackingId) || TRACKING[0];
  const name = get('name').value.trim();
  if (!name) throw new Error('Donne un nom à l’exercice.');
  const sets = clampInt(get('sets').value, 1, 10, 3);
  let min = clampInt(get('min').value, 1, 999, 8);
  let max = clampInt(get('max').value, 1, 999, min);
  if (max < min) [min, max] = [max, min];
  const restSec = Number(get('rest').value) || 90;
  const setsChanged = sets !== base.setsMax;
  return {
    ...base,
    name,
    shortName: name.length > 26 ? `${name.slice(0, 25).trim()}…` : name,
    tracking: tracking.id,
    setsMin: setsChanged ? sets : Math.min(base.setsMin ?? sets, sets),
    setsMax: sets,
    repsMin: min,
    repsMax: max,
    repsUnit: tracking.unit,
    per: tracking.unit === 'reps' && get('per').checked ? 'côté' : null,
    restSec,
    restLabel: restLabelFor(restSec),
    weightStep: base.weightStep || 2.5,
    cue: get('cue').value.trim(),
  };
}

function openExerciseEditor(exercise, { inSession, onSave, onRemove }) {
  let trackingId = exercise.tracking;
  openSheet({
    title: inSession ? 'Modifier l’exercice' : 'Nouvel exercice',
    content: exerciseForm(exercise, { inSession }),
    footer: `<button type="button" class="button button-primary button-block" data-ex-save>${icon('check', { size: 17 })} ${inSession ? 'Enregistrer' : 'Ajouter à la séance'}</button>
      ${onRemove ? '<button type="button" class="text-button cv-friend-delete" data-ex-remove>Retirer de la séance</button>' : ''}`,
    onMount(wrapper, close) {
      wrapper.querySelectorAll('[data-tracking]').forEach((button) => {
        button.addEventListener('click', () => {
          trackingId = button.dataset.tracking;
          const t = TRACKING.find((x) => x.id === trackingId);
          wrapper.querySelectorAll('[data-tracking]').forEach((b) => {
            const on = b === button;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-checked', String(on));
          });
          wrapper.querySelector('[data-target-label]').textContent = `${t.target} min`;
          wrapper.querySelector('[data-target-label-max]').textContent = `${t.target} max`;
          wrapper.querySelector('[data-per-row]').hidden = t.unit !== 'reps';
        });
      });
      wrapper.querySelector('[data-ex-save]').addEventListener('click', () => {
        try {
          onSave(readExerciseForm(wrapper, exercise, trackingId));
          close();
        } catch (error) {
          toast(error.message, { tone: 'error' });
        }
      });
      wrapper.querySelector('[data-ex-remove]')?.addEventListener('click', () => {
        onRemove();
        close();
      });
    },
  });
}

function blankExercise() {
  return {
    id: uid('ex'),
    custom: true,
    name: '',
    shortName: '',
    tracking: 'weight-reps',
    setsMin: 3,
    setsMax: 3,
    repsMin: 8,
    repsMax: 12,
    repsUnit: 'reps',
    per: null,
    restSec: 90,
    restLabel: '1 min 30',
    weightStep: 2.5,
    cue: '',
  };
}

function openAddExercise(state, { onPick, onCreate }) {
  const inSession = new Set(state.template.exerciseIds);
  const library = Object.values(state.exercises)
    .filter((e) => !inSession.has(e.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const rows = (filter) =>
    library
      .filter((e) => !filter || e.name.toLowerCase().includes(filter))
      .map(
        (e) => `<button type="button" class="cv-ed-lib" data-pick="${escapeHtml(e.id)}">
          <span><strong>${escapeHtml(e.name)}</strong><span>${escapeHtml(targetLabel(e))}</span></span>
          ${icon('plus', { size: 18, strokeWidth: 2.2 })}
        </button>`,
      )
      .join('') || '<p class="cv-plan-note">Aucun exercice trouvé.</p>';
  openSheet({
    title: 'Ajouter un exercice',
    content: `<button type="button" class="button button-primary button-block" data-create>${icon('plus', { size: 17, strokeWidth: 2.2 })} Créer un nouvel exercice</button>
      ${library.length ? `<p class="form-label" style="margin-top:20px">Ou reprendre un exercice existant</p>
      <input class="input" type="search" placeholder="Rechercher…" data-search />
      <div class="cv-ed-libs" data-libs>${rows('')}</div>` : ''}`,
    onMount(wrapper, close) {
      wrapper.querySelector('[data-create]').addEventListener('click', () => {
        close();
        window.setTimeout(onCreate, 280);
      });
      const libs = wrapper.querySelector('[data-libs]');
      wrapper.querySelector('[data-search]')?.addEventListener('input', (event) => {
        libs.innerHTML = rows(event.target.value.trim().toLowerCase());
      });
      libs?.addEventListener('click', (event) => {
        const button = event.target.closest('[data-pick]');
        if (!button) return;
        onPick(button.dataset.pick);
        close();
      });
    },
  });
}

/* -------------------------------------------------------------------------- */

export async function renderSessionEditor(id) {
  const [program, programs] = await Promise.all([getProgram(), getPrograms()]);
  const templates = orderedTemplates(program.templatesById);
  const existing = id && id !== 'new' ? program.templatesById[id] : null;
  const isNew = !existing;
  const storedProgram = sessionStorage.getItem('workout-editor-program');
  const targetProgram = programs.list.some((p) => p.id === storedProgram) ? storedProgram : programs.activeId;
  if (isNew && templatesOfProgram(program.templatesById, targetProgram).length >= MAX_TEMPLATES_PER_PROGRAM) {
    window.setTimeout(() => {
      toast(`${MAX_TEMPLATES_PER_PROGRAM} séances maximum par programme : crée plutôt un nouveau programme.`, { tone: 'error' });
      navigate('programme', '', { replace: true });
    }, 0);
    return { html: '' };
  }
  const template = existing
    ? structuredClone(existing)
    : {
        id: uid('s'),
        code: nextCode(templates),
        name: '',
        icon: 'dumbbell',
        focus: [],
        warmup: '',
        note: '',
        custom: true,
        programId: targetProgram,
        order: templates.length,
        exerciseIds: [],
      };
  const state = {
    template,
    isNew,
    index: Math.max(0, templates.findIndex((t) => t.id === template.id)),
    exercises: structuredClone(program.exercisesById),
    changed: new Set(),
    dirty: false,
  };

  return {
    html: pageHtml(state),
    mount(view) {
      const controller = new AbortController();
      const refresh = () => {
        const y = window.scrollY;
        state.template.name = view.querySelector('[data-name]')?.value ?? state.template.name;
        view.innerHTML = pageHtml(state);
        window.scrollTo({ top: y, behavior: 'instant' });
      };

      view.addEventListener('input', (event) => {
        if (event.target.matches('[data-name]')) {
          state.template.name = event.target.value;
          state.dirty = true;
        }
      }, { signal: controller.signal });

      view.addEventListener('click', async (event) => {
        const button = event.target.closest('button');
        if (!button) return;

        if (button.matches('[data-back]')) {
          if (state.dirty) {
            const ok = await confirmDialog({
              title: 'Quitter sans enregistrer ?',
              message: 'Tes modifications de cette séance seront perdues.',
              confirmLabel: 'Quitter',
              cancelLabel: 'Rester',
              danger: true,
            });
            if (!ok) return;
          }
          goBack('programme');
        } else if (button.dataset.icon) {
          state.template.icon = button.dataset.icon;
          state.dirty = true;
          refresh();
        } else if (button.dataset.moveEx !== undefined) {
          const from = Number(button.dataset.moveEx);
          const to = from + Number(button.dataset.dir);
          const ids = state.template.exerciseIds;
          if (to < 0 || to >= ids.length) return;
          [ids[from], ids[to]] = [ids[to], ids[from]];
          state.dirty = true;
          refresh();
        } else if (button.dataset.editEx !== undefined) {
          const index = Number(button.dataset.editEx);
          const exerciseId = state.template.exerciseIds[index];
          openExerciseEditor(state.exercises[exerciseId], {
            inSession: true,
            onSave(updated) {
              state.exercises[updated.id] = updated;
              state.changed.add(updated.id);
              state.dirty = true;
              refresh();
            },
            onRemove() {
              state.template.exerciseIds.splice(index, 1);
              state.dirty = true;
              refresh();
            },
          });
        } else if (button.matches('[data-add-ex]')) {
          openAddExercise(state, {
            onPick(exerciseId) {
              state.template.exerciseIds.push(exerciseId);
              state.dirty = true;
              refresh();
            },
            onCreate() {
              openExerciseEditor(blankExercise(), {
                inSession: false,
                onSave(created) {
                  state.exercises[created.id] = created;
                  state.changed.add(created.id);
                  state.template.exerciseIds.push(created.id);
                  state.dirty = true;
                  refresh();
                },
              });
            },
          });
        } else if (button.matches('[data-save]')) {
          const name = (view.querySelector('[data-name]')?.value || '').trim();
          if (!name) {
            toast('Donne un nom à la séance.', { tone: 'error' });
            view.querySelector('[data-name]')?.focus();
            return;
          }
          if (!state.template.exerciseIds.length) {
            toast('Ajoute au moins un exercice.', { tone: 'error' });
            return;
          }
          state.template.name = name.slice(0, 40);
          try {
            await saveTemplate(
              state.template,
              [...state.changed].map((exerciseId) => state.exercises[exerciseId]).filter(Boolean),
            );
            state.dirty = false;
            toast(state.isNew ? 'Séance créée.' : 'Séance enregistrée.', { tone: 'success' });
            navigate('programme', '', { replace: true });
          } catch (error) {
            console.error(error);
            toast('Impossible d’enregistrer la séance.', { tone: 'error' });
          }
        } else if (button.matches('[data-delete]')) {
          const draft = await getActiveDraft();
          const ok = await confirmDialog({
            title: 'Supprimer cette séance ?',
            message: draft?.templateId === state.template.id
              ? 'Elle disparaît de ton programme. Ta séance en cours et ton historique sont conservés.'
              : 'Elle disparaît de ton programme. Ton historique est conservé.',
            confirmLabel: 'Supprimer',
            cancelLabel: 'Annuler',
            danger: true,
            iconName: 'trash',
          });
          if (!ok) return;
          await deleteTemplate(state.template.id);
          state.dirty = false;
          toast('Séance supprimée.', { tone: 'default' });
          navigate('programme', '', { replace: true });
        }
      }, { signal: controller.signal });

      return () => controller.abort();
    },
  };
}
