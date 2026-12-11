// Profiles: separate money books under one sign-in (Me, Family, Parents, Business…).
// Each profile is its own Google Sheet in your Drive (or its own data set in demo mode), so nothing mixes.
import * as S from '../store.js';
import { sheet, esc, toast, confirmBox, colorField, bindColorFields, menu } from '../ui.js';
import { icon } from '../icons.js';
import { lucide } from '../caticons.js';

const EMOJI_GROUPS = [
  ['People', ['🙂', '😎', '🧑', '👩', '👨', '🧒', '👧', '👦', '👶', '👵', '👴', '🧓', '👩‍💼', '👨‍💼', '👩‍🎓', '👨‍🎓']],
  ['Family', ['👪', '👨‍👩‍👧', '👨‍👩‍👦', '👨‍👩‍👧‍👦', '👩‍👧', '👨‍👧', '💑', '👫', '💍', '🤝']],
  ['Places & work', ['🏠', '🏡', '🏢', '🏦', '🏪', '🏭', '💼', '🎓', '🏥', '✈️', '🚗', '🛵']],
  ['Money & goals', ['💰', '🐷', '💎', '📈', '🪙', '🧾', '🎯', '🏆', '🌱', '🚀', '⭐', '🔥']],
  ['Fun', ['🐶', '🐱', '🦁', '🐼', '🦊', '🐯', '🌸', '🌈', '☀️', '🌙', '⚡', '🎵']],
];
const EMOJIS = EMOJI_GROUPS.flatMap(([, l]) => l);
let list = null;                                        // last known profiles

export const cached = () => list || (S.getBackend()?.cachedProfiles?.() || []);
export const current = () => { const id = S.getBackend()?.activeProfile?.(); return cached().find(p => p.id === id) || { id, name: 'Me', emoji: '🙂', color: '#2563eb', primary: true }; };
export async function load() { try { list = await S.getBackend().listProfiles(); } catch { list = cached(); } return list; }
const avatar = (p, size = '') => `<span class="pf-av ${size}" style="--c:${esc(p.color || '#2563eb')}">${esc(p.emoji || '🙂')}</span>`;

/** Small switcher button for the top bar / sidebar. */
export function pill(where = 'top') {
  const p = current();
  return `<button class="pf-pill pf-${where}" data-profiles aria-label="Switch profile">${avatar(p, 'sm')}<span class="truncate">${esc(p.name)}</span>${icon('chev', 'icon-svg i12 muted')}</button>`;
}

/** The quick switcher: tap a profile to switch; add, edit, share from here. */
export async function openProfiles(app) {
  const draw = el => {
    const cur = S.getBackend().activeProfile(), L = cached();
    el.querySelector('.sheet-body').innerHTML = `
      <div class="pf-list">${L.map(p => `<button class="pf-row ${p.id === cur ? 'on' : ''}" data-sw="${esc(p.id)}">${avatar(p)}
        <span class="grow" style="min-width:0;text-align:left"><b class="truncate" style="display:block">${esc(p.name)}</b><span class="xs muted">${p.id === cur ? 'In use' : p.shared ? `Shared by ${esc(p.owner)}` : p.primary ? 'Main profile' : 'Tap to switch'}</span></span>
        ${p.id === cur ? `<span class="pf-tick">${icon('check', 'icon-svg i14')}</span>` : ''}<span class="icon-btn sm" data-pm="${esc(p.id)}" role="button" aria-label="Options for ${esc(p.name)}">${icon('more', 'icon-svg i16')}</span></button>`).join('')}</div>
      <button class="btn ghost full" data-new style="margin-top:.75rem">${icon('plus', 'icon-svg i14')} Add a profile</button>
      ${S.getBackend().addSharedProfile ? '<button class="link small" data-join style="margin-top:.5rem">Open a profile someone shared with you →</button>' : ''}
      <p class="hint" style="margin-top:.75rem">Each profile has its own accounts, assets, money and goals${S.getBackend().name === 'google' ? ' — saved in its own Google Sheet in your Drive' : ''}. Categories can be copied when you create one.</p>`;
  };
  sheet('Profiles', '<p class="muted small">Loading…</p>', { onMount(el, close) {
    draw(el); load().then(() => document.body.contains(el) && draw(el));
    el.querySelector('.sheet-body').onclick = async e => {
      const pm = e.target.closest('[data-pm]'); if (pm) { e.stopPropagation(); return profileMenu(pm, cached().find(p => p.id === pm.dataset.pm), () => draw(el), app); }
      const sw = e.target.closest('[data-sw]')?.dataset.sw; if (sw) { close(); return switchTo(sw, app); }
      if (e.target.closest('[data-new]')) return profileForm(null, app, () => draw(el));
      if (e.target.closest('[data-join]')) return joinShared(app, () => draw(el));
    };
  } });
}

export async function switchTo(id, app) {
  if (id === S.getBackend().activeProfile()) return;
  const p = cached().find(x => x.id === id);
  document.querySelectorAll('.sheet-wrap.open [data-close]').forEach(b => b.click());   // close the switcher / forms
  toast(`Switching to ${p?.name || 'profile'}…`);
  try { await S.switchProfile(id); } catch (e) { toast(e.message, 'err'); }
  const { nav } = await import('../nav.js'); nav('#/', { replace: true });
  app.rerender(); toast(`${p?.emoji || ''} ${p?.name || 'Profile'} ready`);
}

function profileMenu(anchor, p, redraw, app) {
  const b = S.getBackend(), isCur = p.id === b.activeProfile();
  menu(anchor, [
    { label: 'Edit name & look', icon: icon('pencil'), onClick: () => profileForm(p, app, redraw) },
    ...(b.shareProfile && !p.shared ? [{ label: 'Share with someone', icon: lucide('users', 'icon-svg'), onClick: () => shareSheet(p) }] : []),
    ...(b.name === 'google' ? [{ label: 'Open its Google Sheet', icon: lucide('file-text', 'icon-svg'), onClick: () => open(`https://docs.google.com/spreadsheets/d/${p.id}/edit`, '_blank') }] : []),
    ...(!p.primary && !p.shared ? ['-', { label: 'Delete profile', icon: lucide('trash-2', 'icon-svg'), danger: true, disabled: isCur, onClick: async () => {
      if (!await confirmBox(`Delete “${p.name}”? ${b.name === 'google' ? 'Its Google Sheet goes to your Drive trash (you can restore it there for 30 days).' : 'Its data in this browser is removed.'}`)) return;
      try { await b.deleteProfile(p.id); await load(); redraw(); toast('Profile deleted'); } catch (e) { toast(e.message, 'err'); } } }] : []),
  ]);
}

function profileForm(p, app, redraw) {
  const isNew = !p; let emoji = p?.emoji || '👪';
  sheet(isNew ? 'New profile' : 'Edit profile', `<form class="form" id="pff">
    <div class="pf-top"><span id="pf-prev"></span><label class="grow" style="margin:0">Name *<input name="name" required maxlength="24" value="${esc(p?.name || '')}" placeholder="e.g. Family, Mom & Dad, Business"></label></div>
    <p class="flabel">Picture</p><div class="pf-pics">${EMOJI_GROUPS.map(([g, l]) => `<p class="micro" style="margin:.5rem 0 .25rem">${g}</p><div class="pf-emojis">${l.map(x => `<button type="button" data-e="${x}" class="${x === emoji ? 'on' : ''}">${x}</button>`).join('')}</div>`).join('')}
      <label class="pf-own">Or type any emoji or 2 letters<input name="own" maxlength="4" placeholder="e.g. 🎸 or LK" value="${EMOJIS.includes(emoji) ? '' : esc(emoji)}"></label></div>
    <p class="flabel">Colour</p>${colorField('color', p?.color || '#7c3aed')}
    ${isNew ? `<div class="tog-card"><label class="switch"><span><b>${lucide('copy', 'icon-svg i14')} Copy my categories & rules</b><span class="hint">From “${esc(current().name)}”. Accounts, money and assets always start empty.</span></span><input type="checkbox" class="toggle" name="copy" checked></label>
      <label class="switch"><span><b>${icon('check', 'icon-svg i14')} Switch to it now</b></span><input type="checkbox" class="toggle" name="go" checked></label></div>` : ''}
    <div class="row gap" style="margin-top:1rem"><button type="button" class="btn ghost grow" data-close>Cancel</button><button class="btn grow" id="pf-save">${isNew ? 'Create profile' : 'Save'}</button></div></form>`, { center: true, onMount(el, close) {
    const f = el.querySelector('#pff');
    const prev = () => { el.querySelector('#pf-prev').innerHTML = avatar({ emoji, color: f.color.value }, 'lg'); };
    prev(); bindColorFields(el, prev);
    el.querySelector('.pf-pics').onclick = e => { const b = e.target.closest('[data-e]'); if (!b) return; emoji = b.dataset.e; f.own.value = ''; el.querySelectorAll('.pf-emojis button').forEach(x => x.classList.toggle('on', x === b)); prev(); };
    f.own.oninput = () => { const v = f.own.value.trim(); if (!v) return; emoji = /^[a-z]{1,2}$/i.test(v) ? v.toUpperCase() : v; el.querySelectorAll('.pf-emojis button').forEach(x => x.classList.remove('on')); prev(); };
    f.onsubmit = async e => {
      e.preventDefault(); const name = f.name.value.trim(); if (!name) return;
      const meta = { name, emoji, color: f.color.value }, btn = el.querySelector('#pf-save'); btn.disabled = true; btn.textContent = isNew ? 'Creating…' : 'Saving…';
      try {
        if (isNew) { const id = await S.getBackend().createProfile(meta, { copyFrom: f.copy.checked ? S.setupCopy() : null }); await load(); close(); toast(`“${name}” created`); redraw?.(); if (f.go.checked) await switchTo(id, app); }
        else { await S.getBackend().updateProfile(p.id, meta); await load(); close(); toast('Saved'); redraw?.(); app.rerender(); }
      } catch (err) { btn.disabled = false; btn.textContent = isNew ? 'Create profile' : 'Save'; toast(err.message, 'err'); }
    };
  } });
}

function shareSheet(p) {
  const b = S.getBackend();
  const draw = async el => {
    let people = []; try { people = (await b.listShares(p.id)).filter(x => x.type === 'user'); } catch (e) { toast(e.message, 'err'); }
    el.querySelector('#sh-list').innerHTML = people.map(x => `<div class="cm-row"><span class="pf-av sm" style="--c:#64748b">${esc((x.displayName || x.emailAddress || '?')[0].toUpperCase())}</span><span class="grow" style="min-width:0"><b class="truncate" style="display:block;font-weight:500">${esc(x.displayName || x.emailAddress)}</b><span class="xs muted">${esc(x.emailAddress || '')} · ${x.role === 'owner' ? 'Owner' : x.role === 'writer' ? 'Can edit' : 'Can view'}</span></span>
      ${x.role === 'owner' ? '' : `<button class="icon-btn sm" data-rm="${esc(x.id)}" aria-label="Remove">${icon('x', 'icon-svg i14')}</button>`}</div>`).join('');
  };
  sheet(`Share “${p.name}”`, `<p class="hint" style="margin-top:0">They get an email from Google. Signing in to Finora with that Google account shows this profile in their switcher. Edits from either side sync.</p>
    <form class="form" id="shf"><label>Their Google email<input name="email" type="email" required placeholder="name@gmail.com"></label>
      <div class="wseg">${[['writer', 'Can edit'], ['reader', 'Can view']].map(([k, l], i) => `<label><input type="radio" name="role" value="${k}" ${i ? '' : 'checked'} hidden><span>${l}</span></label>`).join('')}</div>
      <button class="btn full" style="margin-top:.75rem">Share</button></form>
    <p class="label" style="margin:1rem 0 .375rem">People with access</p><div class="cm-list" id="sh-list"><p class="muted small" style="padding:.75rem">Loading…</p></div>`, { center: true, onMount(el) {
    draw(el);
    el.querySelector('.wseg').onclick = e => { const l = e.target.closest('label'); if (!l) return; el.querySelectorAll('.wseg label').forEach(x => x.classList.toggle('on', x === l)); };
    el.querySelector('.wseg label').classList.add('on');
    el.querySelector('#shf').onsubmit = async e => { e.preventDefault(); const f = e.target;
      try { await b.shareProfile(p.id, f.email.value.trim(), f.role.value); toast('Shared — they\'ll get an email'); f.reset(); el.querySelector('.wseg label').click(); draw(el); } catch (err) { toast(err.message, 'err'); } };
    el.querySelector('#sh-list').onclick = async e => { const rm = e.target.closest('[data-rm]'); if (!rm) return; if (!await confirmBox('Stop sharing with this person?', 'Remove')) return;
      try { await b.removeShare(p.id, rm.dataset.rm); draw(el); } catch (err) { toast(err.message, 'err'); } };
  } });
}

function joinShared(app, redraw) {
  sheet('Open a shared profile', `<form class="form" id="jf"><p class="hint" style="margin-top:0">Paste the Google Sheets link from the share email. Shared profiles usually appear here by themselves — use this if one doesn't.</p>
    <label>Link<input name="link" required placeholder="https://docs.google.com/spreadsheets/d/…"></label><button class="btn full">Open</button></form>`, { center: true, onMount(el, close) {
    el.querySelector('#jf').onsubmit = async e => { e.preventDefault();
      try { const id = await S.getBackend().addSharedProfile(e.target.link.value.trim()); await load(); close(); redraw(); await switchTo(id, app); } catch (err) { toast(err.message, 'err'); } };
  } });
}

/** Settings → Profiles tab. */
export function renderSettingsTab(el, app) {
  const L = cached(), cur = S.getBackend().activeProfile();
  el.innerHTML = `<section class="card"><div class="row between"><h2 style="margin:0">Profiles</h2><button class="btn small" data-p-new>${icon('plus', 'icon-svg i14')} Add</button></div>
    <p class="hint">Keep separate books for yourself, family, parents or a business under one sign-in. Switch from the name at the top of the app.</p>
    <div class="pf-list">${L.map(p => `<div class="pf-row ${p.id === cur ? 'on' : ''}">${avatar(p)}<span class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(p.name)}</b><span class="xs muted">${p.id === cur ? 'In use' : p.shared ? 'Shared with you' : p.primary ? 'Main profile' : ''}</span></span>
      ${p.id === cur ? '' : `<button class="btn ghost small" data-p-sw="${esc(p.id)}">Switch</button>`}<button class="icon-btn sm" data-p-m="${esc(p.id)}" aria-label="Options">${icon('more', 'icon-svg i16')}</button></div>`).join('') || '<p class="muted small">Loading…</p>'}</div></section>`;
  el.onclick = e => {
    if (e.target.closest('[data-p-new]')) return profileForm(null, app, () => renderSettingsTab(el, app));
    const sw = e.target.closest('[data-p-sw]')?.dataset.pSw; if (sw) return switchTo(sw, app);
    const m = e.target.closest('[data-p-m]'); if (m) return profileMenu(m, L.find(p => p.id === m.dataset.pM), () => renderSettingsTab(el, app), app);
  };
  if (!list) load().then(() => document.body.contains(el) && renderSettingsTab(el, app));
}
