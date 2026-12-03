// The texts of a fighter's forms (packages/engine mechanics/transformation.ts): when it takes each
// one, for how long, and what changes. One wording for every page (the collection's gallery).

import { fxEffet, fxPassif, nz } from './index.ts';

type Fx = Parameters<typeof fxPassif>[0];
type Condition = { type?: string; val?: unknown; statut?: string };
export type FormText = { name: string; image: string | null; when: string; changes: string[] };

const STATUS_NAMES: Record<string, string> = {
  brulure: 'brûlée',
  poison: 'empoisonnée',
  saignement: 'en sang',
  gel: 'gelée',
  malediction: 'maudite',
  fatigue: 'fatiguée',
  etourdi: 'étourdie',
  charme: 'charmée',
  foudre: 'marquée par la foudre',
};
const n1 = (v: unknown): number => nz(v) || 1;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function conditionText(k: Condition): string {
  switch (k.type) {
    case 'pv_sous':
      return `sous ${nz(k.val)} % de ses PV`;
    case 'statut':
      return STATUS_NAMES[String(k.statut)] ?? 'sous un statut';
    case 'tours':
      return `après ${plural(n1(k.val), 'tour', 'tours')}`;
    case 'ultime':
      return n1(k.val) > 1 ? `après ${n1(k.val)} ultimes` : 'après son ultime';
    case 'creature_morte':
      return n1(k.val) > 1
        ? `quand ${n1(k.val)} de ses créatures sont mortes`
        : "quand l'une de ses créatures meurt";
    case 'allie_mort':
      return n1(k.val) > 1 ? `quand ${n1(k.val)} alliés sont tombés` : 'quand un allié est tombé';
    case 'coups_recus':
      return `après ${plural(n1(k.val), 'coup encaissé', 'coups encaissés')}`;
    case 'coups_donnes':
      return `après ${plural(n1(k.val), 'coup donné', 'coups donnés')}`;
    case 'esquives':
      return `après ${plural(n1(k.val), 'esquive', 'esquives')}`;
    case 'critiques':
      return `après ${plural(n1(k.val), 'coup critique', 'coups critiques')}`;
    case 'mort':
      return 'au coup qui devait la faire tomber';
    default:
      return '';
  }
}

export function formTexts(forms: unknown, baseName: string): FormText[] {
  if (!Array.isArray(forms)) return [];
  return forms.map((raw, i) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const ks = (
      Array.isArray(f.conditions) ? f.conditions : f.condition ? [f.condition] : []
    ) as Condition[];
    const parts = ks.map(conditionText).filter(Boolean);
    let when = parts.length
      ? parts.join(f.logique === 'et' ? ' et ' : ' ou ')
      : 'par un effet de transformation';
    when = when.charAt(0).toUpperCase() + when.slice(1);
    const changes: string[] = [];
    if (nz(f.duree) > 0) changes.push(`Pendant ${plural(nz(f.duree), 'tour', 'tours')}`);
    else if (f.retour) changes.push('Tant que ça dure');
    if (f.atq !== null && f.atq !== undefined && f.atq !== '') changes.push(`${nz(f.atq)} ATQ`);
    if (f.pv !== null && f.pv !== undefined && f.pv !== '') changes.push(`${nz(f.pv)} PV max`);
    if (f.pv_mode === 'complet') changes.push('PV pleins');
    else if (f.pv_mode === 'soin' && nz(f.pv_soin) > 0) changes.push(`soin de ${nz(f.pv_soin)} %`);
    const passives = (f.passif as { briques?: Fx[] } | Fx | null) ?? null;
    const list = passives
      ? 'briques' in passives && passives.briques
        ? passives.briques
        : [passives as Fx]
      : [];
    for (const p of list) if (p && p.type) changes.push(`Passif : ${fxPassif(p)}`);
    if (f.ultime && (f.ultime as Fx).type)
      changes.push(`Ultime : ${fxEffet(f.ultime as Fx).join(' ; ')}`);
    if (Array.isArray(f.effets))
      for (const e of f.effets as Fx[])
        if (e && e.type) changes.push(`En se transformant : ${fxEffet(e).join(' ; ')}`);
    return {
      name: typeof f.nom === 'string' && f.nom ? f.nom : `${baseName} (forme ${i + 1})`,
      image: typeof f.image === 'string' && f.image ? f.image : null,
      when,
      changes,
    };
  });
}
