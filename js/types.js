// Asset and loan types, including the ones you create yourself (kept in Settings, so they sync with your sheet).
import * as S from './store.js';
import { LIABILITY_TYPES, ASSET_TYPES, ASSET_CLASSES } from './schema.js';
import { CLASS_COLORS } from './ui.js';

export const customLoanTypes = () => S.settingJSON('custom_loan_types', []);     // [{ name, icon }]
export const customAssetTypes = () => S.settingJSON('custom_asset_types', []);   // [{ name, cls, icon }]
export const loanTypes = () => [...LIABILITY_TYPES.filter(t => t !== 'Other'), ...customLoanTypes().map(t => t.name), 'Other'];
export const assetTypesFor = cls => { const own = customAssetTypes().filter(t => t.cls === cls).map(t => t.name), base = ASSET_TYPES[cls] || [];
  return [...base.filter(t => t !== 'Other'), ...own, ...base.filter(t => t === 'Other')]; };
export const customAssetIcon = (cls, type) => customAssetTypes().find(t => t.cls === cls && t.name === type)?.icon;
export const customLoanIcon = type => customLoanTypes().find(t => t.name === type)?.icon;

export function saveCustomType(kind, item, oldName) {
  const key = kind === 'loan' ? 'custom_loan_types' : 'custom_asset_types';
  const list = S.settingJSON(key, []).filter(t => !(t.name === (oldName || item.name) && (kind === 'loan' || t.cls === item.cls)));
  list.push(item); S.setSetting(key, JSON.stringify(list));
  if (oldName && oldName !== item.name) {          // keep holdings / loans on the renamed type
    if (kind === 'loan') S.all('Liabilities').filter(l => l.type === oldName).forEach(l => S.update('Liabilities', l.id, { type: item.name }));
    else S.all('Assets').filter(a => a.asset_type === oldName && a.category === item.cls).forEach(a => S.update('Assets', a.id, { asset_type: item.name }));
  }
}
export function removeCustomType(kind, item) {
  const key = kind === 'loan' ? 'custom_loan_types' : 'custom_asset_types';
  S.setSetting(key, JSON.stringify(S.settingJSON(key, []).filter(t => !(t.name === item.name && (kind === 'loan' || t.cls === item.cls)))));
}
export const typeInUse = (kind, item) => kind === 'loan' ? S.all('Liabilities').filter(l => l.type === item.name).length : S.all('Assets').filter(a => a.asset_type === item.name && a.category === item.cls).length;

// Your own asset categories (classes), e.g. "Collectibles" or "Business". They join the built-in list everywhere:
// allocation, targets, filters, the add picker. Applied on every redraw so a sync from another device shows up.
export const customClasses = () => S.settingJSON('custom_asset_classes', []);   // [{ name, color, icon }]
const BUILTIN = [...ASSET_CLASSES];
export function applyCustomClasses() {
  const own = customClasses().filter(c => c.name && !BUILTIN.includes(c.name));
  const want = [...BUILTIN.filter(c => c !== 'Other'), ...own.map(c => c.name), 'Other'];
  ASSET_CLASSES.length = 0; ASSET_CLASSES.push(...want);
  for (const c of own) { ASSET_TYPES[c.name] ||= ['Other']; CLASS_COLORS[c.name] = c.color || CLASS_COLORS[c.name] || '#64748b'; }
}
export const classIcon = cls => customClasses().find(c => c.name === cls)?.icon;
export function saveClass(item, oldName) {
  const list = customClasses().filter(c => c.name !== (oldName || item.name)); list.push(item);
  S.setSetting('custom_asset_classes', JSON.stringify(list));
  if (oldName && oldName !== item.name) S.bulk(() => S.all('Assets').filter(a => a.category === oldName).forEach(a => S.update('Assets', a.id, { category: item.name })));
  applyCustomClasses();
}
