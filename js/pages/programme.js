/** Mes programmes : choix du programme actif, séances par semaine, séances du programme. */

import {
  addImportedProgram,
  deleteProgram,
  getProgram,
  getPrograms,
  reorderTemplates,
  restoreDefaultProgram,
  savePrograms,
} from '../db.js';
import { PROGRAM_META } from '../program.js';
import { analyzeProgram, buildImport } from '../program-import.js';
import { goBack, navigate } from '../nav.js';
import {
  DEFAULT_PROGRAM_ID,
  MAX_TEMPLATES_PER_PROGRAM,
  estimateMinutes,
  orderedTemplates,
  templateGlyph,
  targetLabel,
  templateGlyph as glyphOf,
  templatesOfProgram,
} from '../templates.js';
import { confirmDialog, escapeHtml, icon, openSheet, toast } from '../ui.js';

const EDITOR_KEY = 'workout-editor-program';

function selectedProgramId(programs) {
  const stored = sessionStorage.getItem(EDITOR_KEY);
  return programs.list.some((p) => p.id === stored) ? stored : programs.activeId;
}

function pageHtml({ programs, selected, templates, exercisesById }) {
  const program = programs.list.find((p) => p.id === selected);
  const isActive = program.id === programs.activeId;
  const full = templates.length >= MAX_TEMPLATES_PER_PROGRAM;

  const chips = programs.list
    .map(
      (p) => `<button type="button" class="cv-pg-chip ${p.id === selected ? 'is-on' : ''}" data-select="${escapeHtml(p.id)}">
        ${p.id === programs.activeId ? '<span class="cv-pg-dot" aria-hidden="true"></span>' : ''}${escapeHtml(p.name)}
      </button>`,
    )
    .join('');

  const cards = templates
    .map(
      (template, index) => `<div class="cv-prog-row">
        <a class="cv-session cv-prog-card" href="#/seance/${encodeURIComponent(template.id)}" aria-label="Modifier ${escapeHtml(template.name)}">
          <span class="cv-session-icon">${templateGlyph(template, index)}</span>
          <span class="cv-session-main">
            <span class="cv-session-name">${escapeHtml(template.name)}</span>
            <span class="cv-session-sub">${template.exerciseIds.length} exercice${template.exerciseIds.length > 1 ? 's' : ''} · ≈ ${estimateMinutes(template, exercisesById)} min</span>
          </span>
          ${icon('edit', { size: 19, className: 'cv-chevron' })}
        </a>
        <div class="cv-prog-move">
          <button type="button" class="cv-prog-arrow" data-move="${index}" data-dir="-1" aria-label="Monter ${escapeHtml(template.name)}" ${index === 0 ? 'disabled' : ''}>${icon('chevronDown', { size: 18, strokeWidth: 2.2, className: 'is-up' })}</button>
          <button type="button" class="cv-prog-arrow" data-move="${index}" data-dir="1" aria-label="Descendre ${escapeHtml(template.name)}" ${index === templates.length - 1 ? 'disabled' : ''}>${icon('chevronDown', { size: 18, strokeWidth: 2.2 })}</button>
        </div>
      </div>`,
    )
    .join('');

  return `<section class="page-enter cv-planning cv-programme">
    <header class="cv-plan-head">
      <button type="button" class="cv-icon-plain" data-back aria-label="Retour">${icon('arrowLeft', { size: 26, strokeWidth: 2.2 })}</button>
      <h1>Mes programmes</h1>
    </header>

    <div class="cv-pg-chips">
      ${chips}
      <button type="button" class="cv-pg-chip cv-pg-chip-add" data-new-program>${icon('plus', { size: 16, strokeWidth: 2.4 })} Nouveau</button>
    </div>

    <button type="button" class="cv-pg-import" data-import>
      <span class="cv-pg-import-icon">${icon('upload', { size: 20, strokeWidth: 2.2 })}</span>
      <span><strong>Importer un programme</strong><span>PDF, photo ou texte, analysé par l’IA</span></span>
      ${icon('chevronRight', { size: 20, strokeWidth: 2.2, className: 'cv-chevron' })}
    </button>

    <section class="cv-plan-card cv-pg-card">
      <div class="cv-pg-head">
        <button type="button" class="cv-pg-name" data-rename aria-label="Renommer le programme">
          <span>${escapeHtml(program.name)}</span>${icon('edit', { size: 17 })}
        </button>
        ${isActive ? '<span class="cv-pg-badge">Actif</span>' : ''}
      </div>
      <div class="cv-pg-week">
        <span>Séances par semaine</span>
        <div class="cv-pg-stepper">
          <button type="button" data-week="-1" aria-label="Moins" ${program.perWeek <= 1 ? 'disabled' : ''}>${icon('minus', { size: 18, strokeWidth: 2.4 })}</button>
          <strong class="tnum">${program.perWeek}</strong>
          <button type="button" data-week="1" aria-label="Plus" ${program.perWeek >= 7 ? 'disabled' : ''}>${icon('plus', { size: 18, strokeWidth: 2.4 })}</button>
        </div>
      </div>
      ${isActive ? '<p class="cv-pg-note">Ce programme s’affiche sur l’accueil.</p>' : '<button type="button" class="button button-primary button-block cv-pg-use" data-activate>Utiliser ce programme</button>'}
    </section>

    <p class="cv-prog-intro">Les séances de ce programme, dans l’ordre de la rotation (${templates.length} / ${MAX_TEMPLATES_PER_PROGRAM}).</p>

    <div class="cv-session-list">
      ${cards || '<section class="cv-plan-card"><p class="cv-plan-note" style="margin:0">Aucune séance dans ce programme. Crée la première !</p></section>'}
    </div>

    ${
      full
        ? `<p class="cv-pg-note cv-pg-full">${MAX_TEMPLATES_PER_PROGRAM} séances maximum par programme.</p>`
        : `<a class="cv-cta cv-prog-new" href="#/seance/new">${icon('plus', { size: 20, strokeWidth: 2.4 })} Nouvelle séance</a>`
    }

    <section class="cv-plan-card cv-prog-tips">
      <div class="cv-plan-card-head"><h2>Pour bien progresser</h2></div>
      ${PROGRAM_META.principles
        .map((p) => `<div class="cv-prog-tip"><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(p.text)}</p></div>`)
        .join('')}
    </section>

    ${programs.list.length > 1 ? '<button type="button" class="text-button cv-friend-delete cv-prog-restore" data-delete-program>Supprimer ce programme</button>' : ''}
    ${selected === DEFAULT_PROGRAM_ID ? '<button type="button" class="text-button cv-friend-delete cv-prog-restore" data-restore>Rétablir les séances d’origine</button>' : ''}
  </section>`;
}

function askName({ title, value = '', confirmLabel }) {
  return new Promise((resolve) => {
    let done = false;
    openSheet({
      title,
      content: `<label class="form-label" for="pg-name">Nom du programme</label>
        <input class="input" id="pg-name" maxlength="30" autocomplete="off" placeholder="Ex. Push Pull Legs" value="${escapeHtml(value)}" />`,
      footer: `<button type="button" class="button button-primary button-block" data-pg-ok>${icon('check', { size: 17 })} ${confirmLabel}</button>`,
      onMount(wrapper, close) {
        const input = wrapper.querySelector('#pg-name');
        const submit = () => {
          const name = input.value.trim();
          if (!name) return toast('Donne un nom au programme.', { tone: 'error' });
          done = true;
          close();
          resolve(name);
        };
        wrapper.querySelector('[data-pg-ok]').addEventListener('click', submit);
        input.addEventListener('keydown', (e) => e.key === 'Enter' && submit());
        window.setTimeout(() => input.focus(), 250);
      },
      onClose() {
        if (!done) resolve(null);
      },
    });
  });
}

function openImportSheet() {
  return new Promise((resolve) => {
    let result = null;
    openSheet({
      title: 'Importer un programme',
      subtitle: 'L’IA lit ton document et crée les séances.',
      content: `<label class="cv-pg-drop">
          <input type="file" accept="application/pdf,image/*" data-import-file hidden />
          ${icon('upload', { size: 24, strokeWidth: 2.2 })}
          <strong>Choisir un PDF ou une photo</strong>
          <span>12 Mo maximum</span>
        </label>
        <div class="cv-pg-or"><span>ou</span></div>
        <label class="form-label" for="pg-import-text">Colle le texte du programme</label>
        <textarea class="textarea" id="pg-import-text" rows="5" placeholder="Lundi : Développé couché 4×8, Rowing 4×10…"></textarea>
        <p class="cv-pg-status" data-import-status hidden></p>`,
      footer: `<button type="button" class="button button-primary button-block" data-import-text>${icon('check', { size: 17 })} Analyser le texte</button>`,
      onMount(wrapper, close) {
        const status = wrapper.querySelector('[data-import-status]');
        const controls = wrapper.querySelectorAll('[data-import-text], .cv-pg-drop, textarea');
        let busy = false;
        const run = async (input) => {
          if (busy) return;
          busy = true;
          controls.forEach((el) => el.classList.add('is-busy'));
          status.hidden = false;
          status.classList.remove('is-error');
          status.textContent = 'Analyse en cours… jusqu’à 1 min si le serveur se réveille.';
          try {
            result = await analyzeProgram(input);
            close();
          } catch (error) {
            status.textContent = error.message;
            status.classList.add('is-error');
          } finally {
            busy = false;
            controls.forEach((el) => el.classList.remove('is-busy'));
          }
        };
        wrapper.querySelector('[data-import-file]').addEventListener('change', (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) run({ file });
        });
        wrapper.querySelector('[data-import-text]').addEventListener('click', () => {
          run({ text: wrapper.querySelector('textarea').value });
        });
      },
      onClose() {
        resolve(result);
      },
    });
  });
}

function openImportPreview(raw, existingTemplates) {
  return new Promise((resolve) => {
    let saved = null;
    const built = buildImport(raw, existingTemplates);
    const byId = Object.fromEntries(built.exercises.map((e) => [e.id, e]));
    const total = built.exercises.length;
    openSheet({
      title: 'Vérifie le programme',
      subtitle: `${built.templates.length} séance${built.templates.length > 1 ? 's' : ''} · ${total} exercice${total > 1 ? 's' : ''}. Tu pourras tout modifier ensuite.`,
      content: `<label class="form-label" for="pg-import-name">Nom du programme</label>
        <input class="input" id="pg-import-name" maxlength="30" value="${escapeHtml(built.program.name)}" />
        <p class="cv-pg-note" style="margin:10px 2px 16px">${built.program.perWeek} séance${built.program.perWeek > 1 ? 's' : ''} par semaine</p>
        ${built.templates
          .map(
            (t, index) => `<section class="cv-pg-preview">
              <header><span class="cv-session-icon">${glyphOf(t, index)}</span><strong>${escapeHtml(t.name)}</strong></header>
              <ul>${t.exerciseIds
                .map((id) => `<li><span>${escapeHtml(byId[id].name)}</span><span class="tnum">${escapeHtml(targetLabel(byId[id]))}</span></li>`)
                .join('')}</ul>
            </section>`,
          )
          .join('')}`,
      footer: `<button type="button" class="button button-primary button-block" data-import-save>${icon('check', { size: 17 })} Créer et utiliser ce programme</button>`,
      onMount(wrapper, close) {
        wrapper.querySelector('[data-import-save]').addEventListener('click', async () => {
          const name = wrapper.querySelector('#pg-import-name').value.trim();
          built.program.name = (name || built.program.name).slice(0, 30);
          try {
            await addImportedProgram(built);
            saved = built.program;
            close();
          } catch (error) {
            console.error(error);
            toast('Impossible de créer le programme.', { tone: 'error' });
          }
        });
      },
      onClose() {
        resolve(saved);
      },
    });
  });
}

async function loadState() {
  const [{ templatesById, exercisesById }, programs] = await Promise.all([getProgram(), getPrograms()]);
  const selected = selectedProgramId(programs);
  sessionStorage.setItem(EDITOR_KEY, selected);
  return { programs, selected, templates: templatesOfProgram(templatesById, selected), templatesById, exercisesById };
}

export async function renderProgramme() {
  let state = await loadState();

  return {
    html: pageHtml(state),
    mount(view) {
      const controller = new AbortController();
      const refresh = async () => {
        state = await loadState();
        view.innerHTML = pageHtml(state);
      };
      const updateProgram = async (changes) => {
        const list = state.programs.list.map((p) => (p.id === state.selected ? { ...p, ...changes } : p));
        await savePrograms({ ...state.programs, list });
        await refresh();
      };

      view.addEventListener(
        'click',
        async (event) => {
          const button = event.target.closest('button');
          if (!button) return;
          if (button.matches('[data-back]')) goBack('home');
          else if (button.matches('[data-import]')) {
            const raw = await openImportSheet();
            if (!raw) return;
            await new Promise((r) => window.setTimeout(r, 260));
            const created = await openImportPreview(raw, orderedTemplates(state.templatesById));
            if (!created) return;
            sessionStorage.setItem(EDITOR_KEY, created.id);
            await refresh();
            toast(`« ${created.name} » est ton programme actif.`, { tone: 'success' });
          } else if (button.dataset.select) {
            sessionStorage.setItem(EDITOR_KEY, button.dataset.select);
            await refresh();
          } else if (button.matches('[data-new-program]')) {
            const name = await askName({ title: 'Nouveau programme', confirmLabel: 'Créer' });
            if (!name) return;
            const id = `prog-${Date.now().toString(36)}`;
            await savePrograms({ ...state.programs, list: [...state.programs.list, { id, name, perWeek: 3 }] });
            sessionStorage.setItem(EDITOR_KEY, id);
            await refresh();
            toast('Programme créé : ajoute ses séances.', { tone: 'success' });
          } else if (button.matches('[data-rename]')) {
            const current = state.programs.list.find((p) => p.id === state.selected);
            const name = await askName({ title: 'Renommer', value: current.name, confirmLabel: 'Enregistrer' });
            if (name) await updateProgram({ name });
          } else if (button.dataset.week) {
            const current = state.programs.list.find((p) => p.id === state.selected);
            await updateProgram({ perWeek: current.perWeek + Number(button.dataset.week) });
          } else if (button.matches('[data-activate]')) {
            await savePrograms({ ...state.programs, activeId: state.selected });
            await refresh();
            toast('Programme activé : il s’affiche sur l’accueil.', { tone: 'success' });
          } else if (button.dataset.move !== undefined) {
            const from = Number(button.dataset.move);
            const to = from + Number(button.dataset.dir);
            if (to < 0 || to >= state.templates.length) return;
            const local = state.templates.map((t) => t.id);
            [local[from], local[to]] = [local[to], local[from]];
            // Ordre global : les autres programmes gardent leur place, ce programme prend l'ordre local.
            let cursor = 0;
            const ids = orderedTemplates(state.templatesById).map((t) =>
              local.includes(t.id) ? local[cursor++] : t.id,
            );
            await reorderTemplates(ids);
            await refresh();
          } else if (button.matches('[data-delete-program]')) {
            const current = state.programs.list.find((p) => p.id === state.selected);
            const ok = await confirmDialog({
              title: `Supprimer « ${current.name} » ?`,
              message: `${{ 0: 'Ce programme est vide.', 1: 'Sa séance sera supprimée.' }[state.templates.length] || `Ses ${state.templates.length} séances seront supprimées.`} Ton historique d’entraînement est conservé.`,
              confirmLabel: 'Supprimer',
              cancelLabel: 'Annuler',
              iconName: 'trash',
              danger: true,
            });
            if (!ok) return;
            await deleteProgram(state.selected);
            sessionStorage.removeItem(EDITOR_KEY);
            await refresh();
            toast('Programme supprimé.');
          } else if (button.matches('[data-restore]')) {
            const ok = await confirmDialog({
              title: 'Rétablir les séances d’origine ?',
              message: 'Les 3 séances du programme Full Body sont remises comme au départ. Tes séances créées et ton historique sont conservés.',
              confirmLabel: 'Rétablir',
              cancelLabel: 'Annuler',
              iconName: 'reset',
            });
            if (!ok) return;
            await restoreDefaultProgram();
            toast('Séances d’origine rétablies.', { tone: 'success' });
            navigate('programme', '', { replace: true });
          }
        },
        { signal: controller.signal },
      );
      return () => controller.abort();
    },
  };
}
