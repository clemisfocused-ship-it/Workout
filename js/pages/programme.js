/** Mon programme : liste des séances, ordre de rotation, création. */

import { getProgram, reorderTemplates, restoreDefaultProgram } from '../db.js';
import { PROGRAM_META } from '../program.js';
import { goBack, navigate } from '../nav.js';
import { estimateMinutes, orderedTemplates, templateGlyph } from '../templates.js';
import { confirmDialog, escapeHtml, icon, toast } from '../ui.js';

function pageHtml(templates, exercisesById) {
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
      <h1>Mon programme</h1>
    </header>
    <p class="cv-prog-intro">Tes séances, dans l’ordre de la rotation : l’accueil te propose toujours la suivante.</p>

    <div class="cv-session-list">
      ${cards || '<section class="cv-plan-card"><p class="cv-plan-note" style="margin:0">Aucune séance pour l’instant. Crée la première !</p></section>'}
    </div>

    <a class="cv-cta cv-prog-new" href="#/seance/new">${icon('plus', { size: 20, strokeWidth: 2.4 })} Nouvelle séance</a>

    <section class="cv-plan-card cv-prog-tips">
      <div class="cv-plan-card-head"><h2>Pour bien progresser</h2></div>
      ${PROGRAM_META.principles
        .map((p) => `<div class="cv-prog-tip"><strong>${escapeHtml(p.title)}</strong><p>${escapeHtml(p.text)}</p></div>`)
        .join('')}
    </section>

    <button type="button" class="text-button cv-friend-delete cv-prog-restore" data-restore>Rétablir les séances d’origine</button>
  </section>`;
}

export async function renderProgramme() {
  const { templatesById, exercisesById } = await getProgram();
  let templates = orderedTemplates(templatesById);

  return {
    html: pageHtml(templates, exercisesById),
    mount(view) {
      const controller = new AbortController();
      view.addEventListener(
        'click',
        async (event) => {
          const button = event.target.closest('button');
          if (!button) return;
          if (button.matches('[data-back]')) goBack('settings');
          else if (button.dataset.move !== undefined) {
            const from = Number(button.dataset.move);
            const to = from + Number(button.dataset.dir);
            if (to < 0 || to >= templates.length) return;
            const ids = templates.map((t) => t.id);
            [ids[from], ids[to]] = [ids[to], ids[from]];
            await reorderTemplates(ids);
            const program = await getProgram();
            templates = orderedTemplates(program.templatesById);
            view.innerHTML = pageHtml(templates, program.exercisesById);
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
