/** Petit profil : photo importée, nom, citation et totaux. */

import { getAllSessions, getProfile, saveProfile } from './db.js';
import { totalLifetimeStats } from './domain.js';
import { hasBanner, profileViewHtml, summarizeSessions } from './profile-view.js';
import { escapeHtml, icon, openSheet, toast } from './ui.js';

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
}

export function avatarHtml(profile, size = 40) {
  const inner = profile?.photo
    ? `<img src="${escapeHtml(profile.photo)}" alt="" />`
    : initials(profile?.name)
      ? `<span class="cv-avatar-initials">${escapeHtml(initials(profile.name))}</span>`
      : icon('user', { size: Math.round(size * 0.5), strokeWidth: 1.9 });
  return `<span class="cv-avatar" style="--avatar-size:${size}px">${inner}</span>`;
}

/** Recadre au centre et redimensionne (JPEG) pour rester léger. */
function resizeImage(file, width = 320, height = width) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Choisis une image (JPEG, PNG, HEIC…).'));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = width / height;
      let sw = img.naturalWidth;
      let sh = sw / ratio;
      if (sh > img.naturalHeight) {
        sh = img.naturalHeight;
        sw = sh * ratio;
      }
      const sx = (img.naturalWidth - sw) / 2;
      const sy = (img.naturalHeight - sh) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossible de lire cette image.'));
    };
    img.src = url;
  });
}

export async function openProfileSheet({ onChange } = {}) {
  const [profile, sessions] = await Promise.all([getProfile(), getAllSessions()]);
  const totals = totalLifetimeStats(sessions);
  const summary = summarizeSessions(sessions);
  const content = profileViewHtml(
    {
      ...profile,
      total_sessions: totals.sessions,
      total_seconds: totals.timeSec,
      week_sessions: summary.week,
      records: summary.records,
      recent: summary.recent,
    },
    { avatar: avatarHtml(profile, 104), emptyQuote: 'Ajoute une photo, une bannière et une citation qui te motive.' },
  );
  openSheet({
    title: 'Profil',
    className: 'cv-pf-sheet',
    content,
    footer: `<button type="button" class="button button-primary button-block" data-profile-edit>${icon('edit', { size: 17 })} Modifier le profil</button>`,
    onMount(wrapper, close) {
      wrapper.querySelector('[data-profile-edit]')?.addEventListener('click', () => {
        close();
        window.setTimeout(() => openProfileEditor({ onChange }), 320);
      });
    },
  });
}

export async function openProfileEditor({ onChange } = {}) {
  const profile = await getProfile();
  let photo = profile.photo;
  let banner = hasBanner(profile.banner) ? profile.banner : null;
  const content = `
    <div class="cv-profile-edit">
      <div class="cv-profile-photo" data-photo-preview>${avatarHtml({ ...profile, photo }, 104)}</div>
      <div class="cv-profile-photo-actions">
        <label class="button button-secondary button-small">
          ${icon('upload', { size: 15 })} Importer une photo
          <input type="file" accept="image/*" data-photo-input hidden />
        </label>
        <button type="button" class="text-button" data-photo-remove ${photo ? '' : 'hidden'}>Retirer</button>
      </div>
      <span class="form-label">Bannière</span>
      <div class="cv-banner-edit ${banner ? 'has-image' : ''}" data-banner-preview>${banner ? `<img src="${banner}" alt="" />` : '<span>Aucune bannière</span>'}</div>
      <div class="cv-profile-photo-actions cv-banner-actions">
        <label class="button button-secondary button-small">
          ${icon('upload', { size: 15 })} Importer une bannière
          <input type="file" accept="image/*" data-banner-input hidden />
        </label>
        <button type="button" class="text-button" data-banner-remove ${banner ? '' : 'hidden'}>Retirer</button>
      </div>
      <label class="form-label" for="profile-name">Nom ou pseudo</label>
      <input class="input" id="profile-name" maxlength="40" autocomplete="nickname" value="${escapeHtml(profile.name)}" placeholder="Ex. Clément" data-profile-name />
      <label class="form-label" for="profile-quote">Citation / description</label>
      <textarea class="textarea" id="profile-quote" maxlength="240" placeholder="Ex. La discipline bat la motivation." data-profile-quote>${escapeHtml(profile.quote)}</textarea>
      <p class="form-hint">La photo reste sur ton iPhone (et dans tes sauvegardes exportées).</p>
    </div>`;
  openSheet({
    title: 'Modifier le profil',
    content,
    footer: `<button type="button" class="button button-primary button-block" data-profile-save>${icon('check', { size: 17 })} Enregistrer</button>`,
    onMount(wrapper, close) {
      const preview = wrapper.querySelector('[data-photo-preview]');
      const removeButton = wrapper.querySelector('[data-photo-remove]');
      const nameInput = wrapper.querySelector('[data-profile-name]');
      const refreshPreview = () => {
        preview.innerHTML = avatarHtml({ name: nameInput.value, photo }, 104);
        removeButton.hidden = !photo;
      };
      nameInput.addEventListener('input', refreshPreview);
      wrapper.querySelector('[data-photo-input]')?.addEventListener('change', async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        try {
          photo = await resizeImage(file);
          refreshPreview();
        } catch (error) {
          toast(error.message, { tone: 'error' });
        }
      });
      const bannerPreview = wrapper.querySelector('[data-banner-preview]');
      const bannerRemove = wrapper.querySelector('[data-banner-remove]');
      const refreshBanner = () => {
        bannerPreview.classList.toggle('has-image', Boolean(banner));
        bannerPreview.innerHTML = banner ? `<img src="${banner}" alt="" />` : '<span>Aucune bannière</span>';
        bannerRemove.hidden = !banner;
      };
      wrapper.querySelector('[data-banner-input]')?.addEventListener('change', async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        try {
          banner = await resizeImage(file, 1200, 400);
          refreshBanner();
        } catch (error) {
          toast(error.message, { tone: 'error' });
        }
      });
      bannerRemove?.addEventListener('click', () => {
        banner = null;
        refreshBanner();
      });
      removeButton?.addEventListener('click', () => {
        photo = null;
        refreshPreview();
      });
      wrapper.querySelector('[data-profile-save]')?.addEventListener('click', async () => {
        try {
          const saved = await saveProfile({
            name: nameInput.value,
            quote: wrapper.querySelector('[data-profile-quote]').value,
            photo,
            banner,
          });
          import('./social.js').then((m) => m.syncIfSignedIn()).catch(() => {});
          close();
          toast('Profil enregistré.', { tone: 'success' });
          onChange?.(saved);
        } catch (error) {
          console.error(error);
          toast('Impossible d’enregistrer le profil.', { tone: 'error' });
        }
      });
    },
  });
}
