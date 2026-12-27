// The categories of the card editor's effect lists (effect-picker.tsx): each effect, passive or
// trap condition goes in one group, by its key. A key no rule knows goes in « Autres », so a new
// effect always shows, even before it is filed here.

export const GROUPS = [
  'Attaque et dégâts',
  'Statuts',
  'Défense et survie',
  'Soins et statistiques',
  'Échanges, vols et copies',
  'Contrôle',
  'Invocations et transformations',
  'Équipement',
  'Natures',
  'Terrain, forge et programmation',
  'Déclenché par l’adversaire',
  'Déclenché par le propriétaire',
  'Moments du combat',
  'Autres',
] as const;
export type Group = (typeof GROUPS)[number];

const BY_KEY: Readonly<Record<string, Group>> = {
  // invocations
  invocation: 'Invocations et transformations',
  sacrifice_invocation: 'Invocations et transformations',
  blesse_creatures: 'Invocations et transformations',
  tue_creature: 'Invocations et transformations',
  transformation: 'Invocations et transformations',
  retour_esquive: 'Invocations et transformations',
  // equipment
  equipement: 'Équipement',
  vol_equipement: 'Équipement',
  brise_equipement: 'Équipement',
  // terrain, forge, programmation
  terrain: 'Terrain, forge et programmation',
  forge: 'Terrain, forge et programmation',
  forge_creation: 'Terrain, forge et programmation',
  arme_vivante: 'Terrain, forge et programmation',
  bourreau: 'Natures',
  resistance_nature: 'Natures',
  programmation: 'Terrain, forge et programmation',
  // control
  fils: 'Contrôle',
  atk_fils: 'Contrôle',
  gag: 'Contrôle',
  atk_gag: 'Contrôle',
  charme: 'Contrôle',
  atk_charme: 'Contrôle',
  etourdir: 'Contrôle',
  etourdir_effet: 'Contrôle',
  atk_etourdir: 'Contrôle',
  annule_attaque: 'Contrôle',
  annule_magies: 'Contrôle',
  ciblage: 'Contrôle',
  verrouillage_total: 'Contrôle',
  visee_maintenue: 'Contrôle',
  // defence and survival
  esquive: 'Défense et survie',
  esquive_mod: 'Défense et survie',
  reduc_degats: 'Défense et survie',
  renvoi: 'Défense et survie',
  evite_mort: 'Défense et survie',
  mort_evitee: 'Défense et survie',
  reanimation: 'Défense et survie',
  reconstruction: 'Défense et survie',
  solidification: 'Défense et survie',
  sedimentation: 'Défense et survie',
  replique: 'Défense et survie',
  peau: 'Défense et survie',
  bloque_attaque: 'Défense et survie',
  brume: 'Défense et survie',
  purification: 'Défense et survie',
  mue: 'Défense et survie',
  mue_forcee: 'Défense et survie',
  mutation: 'Défense et survie',
  insensible_piege: 'Défense et survie',
  // heals and stats
  soin: 'Soins et statistiques',
  soin_tour: 'Soins et statistiques',
  soin_tours: 'Soins et statistiques',
  vol_vie: 'Soins et statistiques',
  atq_tours: 'Soins et statistiques',
  pv_tours: 'Soins et statistiques',
  atq_mod: 'Soins et statistiques',
  pv_mod: 'Soins et statistiques',
  vol_pct_atq: 'Soins et statistiques',
  transcendance: 'Soins et statistiques',
  reaction: 'Soins et statistiques',
  fureur_incandescente: 'Soins et statistiques',
  // swaps, steals, copies
  voler: 'Échanges, vols et copies',
  detruire: 'Échanges, vols et copies',
  equiper: 'Échanges, vols et copies',
  distorsion: 'Échanges, vols et copies',
  vol_ultime: 'Échanges, vols et copies',
  copie_ultime: 'Échanges, vols et copies',
  reset_ultime: 'Échanges, vols et copies',
  miroir_magie: 'Échanges, vols et copies',
  partage_statuts: 'Échanges, vols et copies',
  // statuses (the status keys themselves; their atk_ and _effet forms follow the rules below)
  brulure: 'Statuts',
  poison: 'Statuts',
  saignement: 'Statuts',
  gel: 'Statuts',
  fatigue: 'Statuts',
  malediction: 'Statuts',
  fracture: 'Statuts',
  foudre: 'Statuts',
  marque_foudre: 'Statuts',
  contamination: 'Statuts',
  enracinement: 'Statuts',
  lien_parasite: 'Statuts',
  glas: 'Statuts',
  injection_virulente: 'Statuts',
  embrasement: 'Statuts',
  surcharge: 'Statuts',
  sangsue_toxique: 'Statuts',
  etreinte_maudite: 'Statuts',
  accumulateur: 'Statuts',
  brisure_volonte: 'Statuts',
  // trap conditions that are moments, not one side's act
  tour_n: 'Moments du combat',
  premier_coup: 'Moments du combat',
  terrain_change: 'Moments du combat',
};

const STATUS_WORDS =
  /^(atk_|)(brulure|poison|saignement|gel|fatigue|malediction|fracture|foudre|contamination|enracinement|glas)(_effet|)$/;

export function groupOf(key: string): Group {
  const known = BY_KEY[key];
  if (known) return known;
  if (key.startsWith('adv_')) return 'Déclenché par l’adversaire';
  if (key.startsWith('proprio_')) return 'Déclenché par le propriétaire';
  if (key.startsWith('echange_') || key.startsWith('copie_')) return 'Échanges, vols et copies';
  if (STATUS_WORDS.test(key) || key.endsWith('_effet')) return 'Statuts';
  if (key.startsWith('atk_') || key.startsWith('degats') || key.startsWith('execution'))
    return 'Attaque et dégâts';
  if (
    /^(multi_frappe|enchainement|double_degats|rage|critique|headshot|courant_ascendant|missiles|souffle|bonus_frappe|detonation|cisaillement|fauche|laser|avalage|marque_avalage|execution)$/.test(
      key,
    )
  )
    return 'Attaque et dégâts';
  return 'Autres';
}

// A field's label in two parts: a short title, and the explanation (what was in brackets, and the
// effect's name before « : »), shown under the input.
export function splitLabel(label: string): { title: string; hint: string } {
  let text = label.trim();
  // « Invocation : PV de la créature (…) » → « PV de la créature »: the effect is already chosen
  const colon = text.indexOf(' : ');
  if (colon > 0 && colon <= 32 && text.length - colon > 8) text = text.slice(colon + 3);
  const open = text.indexOf(' (');
  if (open > 0 && text.endsWith(')')) {
    return { title: text.slice(0, open), hint: text.slice(open + 2, -1) };
  }
  return { title: text, hint: '' };
}

// An effect's label in two parts: its name (before « : ») and what it does.
export function splitEffect(label: string): { name: string; what: string } {
  const text = label.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const colon = text.indexOf(' : ');
  if (colon > 0 && colon <= 48) return { name: text.slice(0, colon), what: text.slice(colon + 3) };
  return { name: text, what: '' };
}
