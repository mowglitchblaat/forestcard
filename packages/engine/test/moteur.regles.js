/* Tests du moteur de combat — Forest Card
   Lancer :  node --test tests/
   Chaque test vérifie une règle décidée pour le jeu. Si un test casse après une modification, c'est une régression. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const M = require('../moteur-combat.js');

// ---------- outils ----------
const C = (nom, atq, pv, x = {}) => ({ type: 'combattant', nom, atq, pv, ...x });
const MAG = (nom, effet) => ({ type: 'magie', nom, effet });
const PIE = (nom, condition, effet, declenchements = 1) => ({ type: 'piege', nom, effet: { condition, effet, declenchements } });
const combat = (deckA, deckB, opt = {}) => M.simuler({ pseudo: 'A', deck: deckA }, { pseudo: 'B', deck: deckB }, { seed: 1, ...opt });
// numéros des attaques de A au moment de chaque événement filtré
function auxAttaquesDeA(r, filtre) {
  let k = 0; const out = [];
  r.journal.forEach(e => { if (e.t === 'attaque' && e.c === 0) k++; if (filtre(e)) out.push(k); });
  return out;
}
const lignes = (r, f) => r.journal.filter(f);
const SOLIDE = 5000; // PV assez hauts pour qu'aucun KO ne vienne perturber un test

// ================= Fin de combat =================
test('KO : la carte à 0 PV perd, récompenses 50 / 10', () => {
  const r = combat([C('Fort', 100, 100)], [C('Faible', 1, 50)]);
  assert.equal(r.gagnant, 0);
  assert.deepEqual(r.recompenses, [50, 10]);
});

test('double KO : les deux cartes tombent, match nul (20 / 20)', () => {
  const renvoi = { type: 'renvoi', val: 100, u: 'pct' };
  for (const seed of [1, 2]) {
    const r = combat([C('a', 50, 50, { passif: renvoi })], [C('b', 50, 50, { passif: renvoi })], { seed });
    const fin = r.journal.at(-1);
    assert.equal(r.gagnant, null);
    assert.deepEqual(r.recompenses, [20, 20]);
    assert.deepEqual(fin.pv, [0, 0]);
  }
});

test('prolongation : sans KO au dernier tour, 3 nouvelles cartes, 3 prolongations maximum', () => {
  const deckA = [C('a1', 1, SOLIDE), C('a2', 1, SOLIDE), C('a3', 1, SOLIDE), MAG('m1', { type: 'soin', val: 1 }), MAG('m2', { type: 'soin', val: 1 })];
  const deckB = [C('b1', 1, SOLIDE), C('b2', 1, SOLIDE), MAG('n1', { type: 'soin', val: 1 })];
  const r = combat(deckA, deckB, { regles: { maxTours: 2 } });
  const P = lignes(r, e => e.t === 'prolongation');
  assert.equal(P.length, 3, '3 prolongations');
  P.forEach(p => assert.equal(p.joueurs.length, 2));
  // la 1re prolongation tire un combattant jamais joué
  const debut = r.journal[0].joueurs[0].carte;
  assert.notEqual(P[0].joueurs[0].carte, debut);
});

test('prolongation : un KO pendant la prolongation termine le combat', () => {
  const r = combat([C('mou', 1, SOLIDE), C('tueur', 999, SOLIDE)], [C('cible', 1, 100)], { regles: { maxTours: 1 }, seed: 4 });
  assert.equal(r.gagnant, 0);
});

test('même seed = même combat (rejouable)', () => {
  const d = () => [C('a', 7, 80, { passif: { type: 'aleatoire', chance: 50 } }), MAG('m', { type: 'aleatoire', nbalea: 2 })];
  const a = combat(d(), d(), { seed: 42 }), b = combat(d(), d(), { seed: 42 });
  assert.deepEqual(a.journal.map(e => e.txt), b.journal.map(e => e.txt));
});

test('les tours sont numérotés par carte qui joue (tour 1, tour 2, tour 3…)', () => {
  const r = combat([C('a', 1, SOLIDE)], [C('b', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const T = lignes(r, e => e.t === 'tour').map(e => e.txt);
  assert.deepEqual(T, ['Tour 1', 'Tour 2', 'Tour 3', 'Tour 4', 'Tour 5', 'Tour 6']);
});

// ================= Magies =================
test('annulation de magie : aucun effet ne passe, même en multi-effet, peu importe qui joue en premier', () => {
  const multi = MAG('Multi', { briques: [{ type: 'atq_mod', cible: 'soi', val: 50, u: 'pct' }, { type: 'poison_effet', ciblem: 'adversaire', degtour: 5, tours: 3 },
    { type: 'renvoi', val: 50, tours: 3 }, { type: 'double_degats', tours: 2 }, { type: 'malediction', ciblem: 'adversaire', val: 3, tours: 3 }] });
  for (let seed = 1; seed < 60; seed++) {
    const r = combat([C('a', 10, SOLIDE), multi], [C('b', 10, SOLIDE), MAG('Contre', { type: 'annule_magies', tours: 0 })], { seed, regles: { maxTours: 4, maxProlong: 0 } });
    const txt = r.journal.map(e => e.txt).join('\n');
    assert.doesNotMatch(txt, /empoisonné|maudit|double ses|renvoyés|ATQ de a \+/, `seed ${seed}`);
  }
});

test('annulation de magie pendant X tours : la magie revient ensuite', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 50, u: 'pct' })],
    [C('b', 10, SOLIDE), MAG('Contre', { type: 'annule_magies', tours: 2 })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'magie_retour').length === 1, 'la magie revient');
  assert.ok(lignes(r, e => /ATQ de a \+5/.test(e.txt)).length >= 1, "l'effet s'applique au retour");
});

test('annulation en plein combat : les effets encore actifs de la magie sont retirés', () => {
  const multi = MAG('Multi', { briques: [{ type: 'atq_mod', cible: 'soi', val: 50, u: 'pct' }, { type: 'poison_effet', ciblem: 'adversaire', degtour: 5, tours: 6 }] });
  const r = combat([C('a', 10, SOLIDE), multi], [C('b', 10, SOLIDE, { ultime: { type: 'annule_magies', apres_tours: 2, utilisations: 1 } })], { seed: 7, regles: { maxTours: 6, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'magie_annulee');
  assert.ok(i > 0);
  assert.equal(r.journal[i].atq[0], 10, "l'ATQ bonus est retirée");
  assert.equal(lignes(r, (e, j) => j > i && e.k === 'poison' && e.t === 'degats').length, 0, 'plus de poison après');
});

// ================= Pièges =================
test('piège « l\'adversaire a attaqué N fois » : se déclenche toutes les N attaques jusqu\'au maximum', () => {
  const cas = [[2, 4, [2, 4, 6, 8]], [2, 2, [2, 4]], [1, 3, [1, 2, 3]], [3, 10, [3, 6, 9]]];
  for (const [N, max, attendu] of cas) {
    const r = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE), PIE('P', { type: 'adv_attaque', coups: N }, { type: 'degats', val: 1 }, max)], { seed: 3, regles: { maxTours: 10, maxProlong: 0 } });
    assert.deepEqual(auxAttaquesDeA(r, e => e.t === 'piege'), attendu, `N=${N} max=${max}`);
  }
});

test('insensibilité : le piège se déclenche quand même (sans effet) et consomme son déclenchement', () => {
  const voile = MAG('Voile', { type: 'insensible_piege', tours: 2 });
  // 1 seul déclenchement : épuisé pendant l'insensibilité, ne revient jamais
  let r = combat([C('A', 1, SOLIDE), voile], [C('B', 1, SOLIDE), PIE('P', { type: 'adv_attaque', coups: 1 }, { type: 'degats', val: 3 }, 1)], { seed: 3, regles: { maxTours: 6, maxProlong: 0 } });
  assert.deepEqual(auxAttaquesDeA(r, e => e.t === 'piege'), [1]);
  assert.match(lignes(r, e => e.t === 'piege')[0].txt, /épuisé/);
  assert.equal(lignes(r, e => e.k === 'piege_rearme').length, 0);
  // 3 déclenchements : 2 consommés sans effet, puis il redevient actif et frappe
  r = combat([C('A', 1, SOLIDE), voile], [C('B', 1, SOLIDE), PIE('P', { type: 'adv_attaque', coups: 1 }, { type: 'degats', val: 3 }, 3)], { seed: 3, regles: { maxTours: 6, maxProlong: 0 } });
  assert.deepEqual(auxAttaquesDeA(r, e => e.t === 'piege'), [1, 2, 3]);
  assert.equal(lignes(r, e => e.k === 'piege_rearme').length, 1);
  assert.equal(lignes(r, e => e.t === 'degats' && /3 dégâts directs/.test(e.txt)).length, 1, 'un seul vrai effet');
});

test('piège détruit : il se brise (événement piege_detruit)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Brise', { type: 'detruire', carte: 'piege' })], [C('B', 1, SOLIDE), PIE('P', { type: 'adv_attaque', coups: 1 }, { type: 'degats', val: 3 })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'piege_detruit').length, 1);
  assert.equal(lignes(r, e => e.t === 'piege').length, 0, 'le piège détruit ne se déclenche plus');
});

test('contre-piège : un piège « le piège adverse se déclenche » qui détruit le piège agit avant lui, le piège détruit ne fait rien', () => {
  const kus = PIE('Kusanagi', { type: 'adv_attaque', coups: 1 }, { briques: [{ type: 'degats', val: 10, cible: 'adversaire' }, { type: 'brulure_effet', val: 5, tours: 2, cible: 'adversaire' }] });
  const at = PIE('AT-001', { type: 'adv_piege' }, { type: 'detruire', carte: 'piege' });
  for (const seed of [1, 2, 3, 4]) {
    const r = combat([C('a', 5, SOLIDE), kus], [C('b', 5, SOLIDE), at], { seed, regles: { maxTours: 3, maxProlong: 0 } });
    const iK = r.journal.findIndex(e => e.t === 'piege' && e.c === 0);
    assert.ok(iK > 0, `seed ${seed} : le piège de A se déclenche`);
    assert.equal(r.journal[iK + 1].t, 'piege', `seed ${seed} : le contre-piège de B répond aussitôt`);
    assert.equal(r.journal[iK + 1].c, 1);
    assert.equal(lignes(r, e => e.k === 'piege_detruit').length, 1, `seed ${seed} : le piège de A est détruit`);
    assert.ok(!r.journal.some(e => /dégâts directs/.test(e.txt || '')), `seed ${seed} : pas de dégâts directs`);
    assert.ok(!r.journal.some(e => /brûle/.test(e.txt || '')), `seed ${seed} : pas de brûlure`);
  }
});

test('vol de magie au début du combat : la magie volée ne s\'active jamais chez la victime, quel que soit l\'ordre', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = combat([C('Marsupirage', 100, SOLIDE), MAG('Rage', { type: 'rage', ragev: 30, u: 'pct', ragetours: 3, fatval: 20, fattours: 2 })],
      [C('b', 10, SOLIDE), MAG('Corne de dragon', { type: 'voler', carte: 'magie' })], { seed, regles: { maxTours: 4, maxProlong: 0 } });
    const iV = r.journal.findIndex(e => e.k === 'vol_carte');
    assert.ok(iV > 0, 'volée');
    assert.ok(!r.journal.slice(iV).some(e => /Marsupirage entre en rage/.test(e.txt || '')), `seed ${seed} : pas de rage chez la victime après le vol`);
    assert.ok(r.journal.slice(iV).some(e => /b entre en rage/.test(e.txt || '')), `seed ${seed} : le voleur a la rage`);
  }
});

test('vol de magie : la victime perd tous les effets de sa magie (stats, marques, solidification, transcendance)', () => {
  const vol = PIE('Voleur', { type: 'adv_attaque', coups: 1 }, { type: 'voler', carte: 'magie' });
  for (const e of [{ type: 'atq_mod', cible: 'soi', val: 50 }, { type: 'execution_direct', nbmarques: 2 }, { type: 'solidification', chance: 100, tours: 9 }, { type: 'transcendance', tours: 3 }, { type: 'atk_poison', chance: 100, degtour: 7, tours: 3 }]) {
    const r = combat([C('a', 100, 1000), MAG('MagA', e)], [C('b', 10, SOLIDE), vol], { seed: 3, regles: { maxTours: 8, maxProlong: 0 } });
    const i = r.journal.findIndex(x => x.k === 'vol_carte');
    assert.ok(i > 0, e.type + ' : volée');
    assert.equal(r.journal[i].atq[0], 100, e.type + ' : ATQ de la victime revenue');
    const apres = r.journal.slice(i + 1);
    assert.ok(!apres.some(x => /^(a se solidifie|a TRANSCENDE|b reçoit une marque|L'attaque de a)/.test(x.txt || '')), e.type + ' : plus rien chez la victime');
    if (e.type === 'execution_direct') assert.ok(r.journal.slice(0, i).some(x => /b perd 2 marques/.test(x.txt || '')), 'marques retirées');
  }
});

test('vol de magie : la carte passe chez le voleur et son effet aussi', () => {
  const r = combat([C('A', 6, SOLIDE), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 50, u: 'pct' })],
    [C('B', 6, SOLIDE), PIE('Larcin', { type: 'adv_attaque', coups: 1 }, { type: 'voler', carte: 'magie' })], { seed: 4, regles: { maxTours: 2, maxProlong: 0 } });
  const v = lignes(r, e => e.k === 'vol_carte');
  assert.equal(v.length, 1);
  assert.equal(v[0].from, 0); assert.equal(v[0].to, 1); assert.equal(v[0].sur, 'piege', 'volée par un piège : prend la place du piège');
  const apres = r.journal.at(-1);
  assert.equal(apres.atq[0], 6, 'le volé perd son bonus');
  assert.equal(apres.atq[1], 9, 'le voleur gagne le bonus');
});

test('piège de réanimation : caché jusqu\'à ce que la carte se brise, puis il se montre avant qu\'elle se reforme (brisée → piège → reformée)', () => {
  const phenix = PIE('Phénix', { type: 'proprio_meurt' }, { briques: [{ type: 'reanimation', pctrev: 50 }, { type: 'degats', val: 5 }] });
  const r = combat([C('A', 40, 100)], [C('B', 5, 60), phenix]);
  const ordre = r.journal.filter(e => ['reanim_mort', 'reanim', 'piege'].includes(e.t)).map(e => e.t);
  assert.deepEqual(ordre.slice(0, 3), ['reanim_mort', 'piege', 'reanim']);
  assert.ok(r.journal.some(e => /A subit 5 dégâts/.test(e.txt || '')), 'ses autres effets jouent après la réanimation');
});

test('piège de réanimation contré (détruit ou volé) : la carte ne se reforme pas, le piège ne fait rien', () => {
  const sauce = PIE('Sauce', { type: 'proprio_meurt' }, { briques: [{ type: 'rage', u: 'pts', ragev: 8, ragetours: 2, fatval: 7, fattours: 2 }, { type: 'reanimation', pctrev: 45 }] });
  for (const contre of [{ type: 'detruire', carte: 'piege' }, { type: 'voler', carte: 'piege', duree: 3 }]) {
    const r = combat([C('A', 40, SOLIDE), PIE('MTP', { type: 'adv_piege' }, contre)], [C('B', 5, 60), sauce], { regles: { maxTours: 10, maxProlong: 0 } });
    const iS = r.journal.findIndex(e => e.t === 'piege' && e.c === 1);
    assert.ok(iS > 0, contre.type + ' : la sauce se montre');
    assert.equal(r.journal[iS - 1].t, 'reanim_mort', contre.type + ' : sur la carte brisée');
    assert.equal(r.journal[iS + 1].t, 'piege', contre.type + ' : le contre-piège répond aussitôt');
    assert.ok(!r.journal.some(e => e.t === 'reanim'), contre.type + ' : pas de réanimation');
    assert.ok(!r.journal.some(e => /B entre en rage/.test(e.txt || '')), contre.type + ' : pas de rage');
    assert.equal(r.gagnant, 0, contre.type + ' : la carte reste détruite');
  }
});

test('piège de réanimation contré : une autre réanimation (passif, magie) ramène quand même la carte', () => {
  const sauce = PIE('Sauce', { type: 'proprio_meurt' }, { type: 'reanimation', pctrev: 45 });
  const r = combat([C('A', 40, SOLIDE), PIE('MTP', { type: 'adv_piege' }, { type: 'detruire', carte: 'piege' })],
    [C('B', 5, 60, { passif: { type: 'reanimation', pctrev: 20 } }), sauce], { regles: { maxTours: 3, maxProlong: 0 } });
  const re = r.journal.find(e => e.t === 'reanim');
  assert.ok(re, 'réanimée par son passif');
  assert.match(re.txt, /20 %/);
});

test('piège volé : il garde ses déclenchements, un piège déjà utilisé ne se redéclenche pas chez le voleur', () => {
  // B meurt : la sauce se montre, A la vole aussitôt (contre-piège) ; B revient par son passif, puis A meurt : la sauce, déjà utilisée, ne fait rien chez A
  const sauce = PIE('Sauce', { type: 'proprio_meurt' }, { type: 'reanimation', pctrev: 45 });
  const r = combat([C('A', 40, 100), PIE('MTP', { type: 'adv_piege' }, { type: 'voler', carte: 'piege', duree: 0 })],
    [C('B', 30, 60, { passif: { type: 'reanimation', pctrev: 100 } }), sauce], { regles: { maxTours: 30, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'vol_carte'), 'volée');
  assert.equal(r.journal.filter(e => e.t === 'piege' && e.c === 0).length, 1, 'chez A, seul MTP se déclenche');
  assert.ok(!r.journal.some(e => e.t === 'reanim' && e.c === 0), 'A ne se reforme pas');
  assert.equal(r.gagnant, 1);
});

test('« évite la mort » passe avant la réanimation, et les dégâts s\'affichent avant l\'effet', () => {
  const evite = MAG('Ange', { briques: [{ type: 'mort_evitee', cond: 'aucune' }, { type: 'reanimation', pctrev: 50 }] });
  const r = combat([C('A', 500, SOLIDE)], [C('B', 1, 100, { passif: { type: 'reanimation', pctrev: 50 } }), evite], { seed: 2, regles: { maxTours: 2, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'protege');
  assert.ok(i > 0, 'évite la mort déclenché');
  assert.equal(r.journal[i - 1].t, 'degats', 'les dégâts juste avant');
  assert.equal(r.journal[i].pv[1], 1, 'reste à 1 PV');
  assert.ok(r.journal.findIndex(e => e.t === 'reanim_mort') === -1 || r.journal.findIndex(e => e.t === 'reanim_mort') > i, 'pas de réanimation avant');
});

test('valeurs en % : calculées sur la stat de la carte (fatigue I : 15 % de 300 ATQ = 45)', () => {
  const r1 = combat([C('a', 1, SOLIDE), MAG('Lourdeur', { type: 'fatigue', ciblem: 'adversaire', niveau: 1, fattours: 2 })], [C('b', 300, SOLIDE)]);
  assert.ok(lignes(r1, e => /ATQ de b −45 \(fatigue\)/.test(e.txt || '')).length > 0, 'fatigue I : 15 % de 300 = −45');
  const r2 = combat([C('a', 200, SOLIDE), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 10, u: 'pct' })], [C('b', 1, SOLIDE)]);
  assert.ok(lignes(r2, e => /ATQ de a \+20/.test(e.txt || '')).length > 0, '+10 % de 200 = +20');
  const r3 = combat([C('a', 1, SOLIDE, { passif: { type: 'renvoi', val: 10, u: 'pct' } })], [C('b', 300, SOLIDE)]);
  assert.ok(lignes(r3, e => /b subit 30 dégâts renvoyés/.test(e.txt || '')).length > 0, 'renvoi 10 % de 300 = 30');
});

// ================= Statuts =================
// ================= Gel en 3 niveaux =================
// Les valeurs du gel viennent du tableau des niveaux (novembre 2026) : la carte ne règle que sa durée
// et sa chance. Défauts : 20 / 50 / 50 % d'attaque annulée, 20 dégâts d'éclat.
const GEL = (x = {}) => ({ type: 'gel', chance: 100, tours: 5, ...x });
test('gel : chaque gel monte d\'un niveau (givre, gelée, glaciation) ; au niveau 3, pas d\'attaque puis la glace éclate', () => {
  const r = combat([C('Golem', 10, SOLIDE, { passif: GEL() })], [C('b', 10, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const niv = r.journal.filter(e => e.k === 'gel' && e.t === 'statut').map(e => e.n);
  assert.deepEqual(niv.slice(0, 3), [1, 2, 3], 'niveaux 1, 2, 3');
  const i3 = r.journal.findIndex(e => e.k === 'gel' && e.n === 3);
  const suite = r.journal.slice(i3 + 1);
  const iT = suite.findIndex(e => e.t === 'tour' && e.c === 1);
  assert.equal(suite[iT + 1].k, 'glaciation', 'à son tour suivant, la carte prise dans la glace n\'attaque pas');
  assert.equal(suite[iT + 2].k, 'eclat_glace', 'puis la glace éclate');
  assert.equal(suite[iT + 3].txt, 'b subit 20 dégâts (éclat de glace)');
  assert.equal(suite[iT + 4].t, 'finstatut', 'le gel est fini');
  assert.match(r.journal.find(e => e.k === 'gel' && e.n === 1).txt, /20 % d'attaque annulée, esquive −20 %/, 'niveau 1');
  assert.match(r.journal.find(e => e.k === 'gel' && e.n === 2).txt, /50 % d'attaque annulée, esquive −50 %/, 'niveau 2');
});

test('gel : ses valeurs sont celles du tableau des niveaux, pas celles de la carte', () => {
  const niveaux = { gel: [30, 70, 70], gelEclat: 40 };
  const r = combat([C('Golem', 10, SOLIDE, { passif: GEL({ annul: 5, eclat: 3 }) })], [C('b', 10, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0, niveaux } });
  assert.match(r.journal.find(e => e.k === 'gel' && e.n === 1).txt, /30 % d'attaque annulée/, 'niveau 1 du tableau');
  assert.match(r.journal.find(e => e.k === 'gel' && e.n === 2).txt, /70 % d'attaque annulée/, 'niveau 2 du tableau');
  assert.ok(r.journal.some(e => e.txt === 'b subit 40 dégâts (éclat de glace)'), 'éclat du tableau');
});

test('gel : la carte gelée perd autant de points d\'esquive que sa chance d\'attaque annulée', () => {
  // esquive 50 % : au niveau 2 (−50 points par défaut), elle n'esquive plus jamais
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = combat([C('Golem', 10, SOLIDE, { passif: GEL({ tours: 99 }) })], [C('b', 10, SOLIDE, { passif: { type: 'esquive', chance: 50 } })], { seed, regles: { maxTours: 10, maxProlong: 0, essoufflement: 0 } });
    const i2 = r.journal.findIndex(e => e.k === 'gel' && e.n === 2);
    if (i2 < 0) continue;
    const i3 = r.journal.findIndex(e => e.k === 'gel' && e.n === 3);
    assert.ok(!r.journal.slice(i2, i3 < 0 ? undefined : i3).some(e => e.t === 'esquive' && e.c === 1), `seed ${seed} : plus d'esquive au niveau 2`);
  }
  // niveau 1 seulement (une magie gèle une fois au début) : esquive 60 % → 30 % avec un gel I à 30 %
  const taux = (deckA) => { let att = 0, esq = 0; for (let seed = 1; seed <= 200; seed++) { const g = combat(deckA, [C('b', 1, SOLIDE, { passif: { type: 'esquive', chance: 60 } })], { seed, regles: { maxTours: 4, maxProlong: 0, essoufflement: 0, niveaux: { gel: [30, 75, 75] } } }); g.journal.forEach(e => { if (e.t === 'attaque' && e.c === 0) att++; if (e.t === 'esquive' && e.c === 1) esq++; }); } return esq / att; };
  const gele = taux([C('a', 1, SOLIDE), MAG('Givre', { type: 'gel', ciblem: 'adversaire', tours: 99 })]);
  const libre = taux([C('a', 1, SOLIDE)]);
  assert.ok(Math.abs(libre - 0.6) < 0.08 && Math.abs(gele - 0.3) < 0.08, `esquive ${Math.round(libre * 100)} % sans gel, ${Math.round(gele * 100)} % au niveau 1 (attendu 60 et 30)`);
});

test('brûlure : chaque dégât de brûlure calcine autant de PV max, pour de bon', () => {
  const r = combat([C('Feu', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 2, tours: 2 } })], [C('b', 5, 200)], { regles: { maxTours: 3, maxProlong: 0 } });
  const iB = r.journal.findIndex(e => e.txt === 'b subit 8 (brûlure)');
  assert.ok(iB > 0, 'tick de brûlure II : 4 % de 200');
  assert.equal(r.journal[iB + 1].txt, 'PV max de b −8 (calcination)');
  assert.equal(r.journal[iB + 1].k, 'calcine');
  const fin = r.journal.at(-1);
  assert.ok(fin.max[1] < 200, 'les PV max restent brûlés');
});

test('brûlure : la part calcinée est la même pour toutes les cartes (tableau des niveaux, 100 % par défaut)', () => {
  const brule = (x, niveaux) => combat([C('Feu', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 2, tours: 2, ...x } })], [C('b', 5, 200)], { regles: { maxTours: 3, maxProlong: 0, niveaux } });
  const moitie = brule({}, { calcination: 50 });
  const iB = moitie.journal.findIndex(e => e.txt === 'b subit 8 (brûlure)');
  assert.ok(iB > 0, 'tick de brûlure II : 4 % de 200');
  assert.equal(moitie.journal[iB + 1].txt, 'PV max de b −4 (calcination)', '50 % des 8 dégâts');
  const sans = brule({}, { calcination: 0 });
  assert.ok(sans.journal.some(e => e.txt === 'b subit 8 (brûlure)'), 'la brûlure brûle toujours');
  assert.ok(!sans.journal.some(e => e.k === 'calcine'), 'mais ne calcine rien');
  const ancien = brule({ calcine: 0 });
  assert.ok(ancien.journal.some(e => e.k === 'calcine'), 'le vieux réglage par carte (calcine) ne compte plus');
});

test('feu contre glace : brûler une carte gelée fait fondre la glace d\'un niveau, avec un choc thermique, et la brûlure ne reste pas', () => {
  const r = combat([C('Feu', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 2, tours: 2 } }), MAG('Givre', { type: 'gel', ciblem: 'adversaire', annul: 20, tours: 5 })], [C('b', 5, 200)], { regles: { maxTours: 2, maxProlong: 0 } });
  const iD = r.journal.findIndex(e => e.k === 'degel');
  assert.ok(iD > 0, 'la glace fond');
  assert.equal(r.journal[iD].n, 0, 'gel 1 → 0');
  assert.ok(r.journal.slice(iD, iD + 4).some(e => e.txt === 'b subit 8 dégâts (choc thermique)'), 'choc thermique : un tick de brûlure II');
  const iSuivant = r.journal.findIndex((e, i) => i > iD && e.t === 'attaque' && e.c === 0);
  assert.ok(!r.journal.slice(iD, iSuivant > 0 ? iSuivant : undefined).some(e => /b brûle/.test(e.txt || '')), 'la brûlure part avec la glace');
});

test('feu contre glace : geler une carte qui brûle éteint le feu, sans poser de gel', () => {
  const r = combat([C('Glace', 5, SOLIDE, { passif: GEL({ annul: 20, tours: 3 }) }), MAG('Torche', { type: 'brulure_effet', ciblem: 'adversaire', pctpv: 5, tours: 4 })], [C('b', 5, 200)], { regles: { maxTours: 2, maxProlong: 0 } });
  const iF = r.journal.findIndex(e => e.k === 'feu_eteint');
  assert.ok(iF > 0, 'le feu s\'éteint');
  assert.ok(!r.journal.slice(iF, iF + 3).some(e => e.k === 'gel' && e.t === 'statut'), 'pas de gel posé ce coup-là');
  assert.ok(r.journal.slice(iF).every(e => !/subit \d+ \(brûlure\)/.test(e.txt || '')) || r.journal.slice(iF).some(e => /brûle !/.test(e.txt || '')), 'plus de brûlure ensuite (sauf nouvelle brûlure)');
});

// ================= Le Glas =================
const GLAS = (x = {}) => ({ type: 'glas', chance: 100, glasv: 8, ...x });
test('Glas : l\'ombre avance au début de chaque tour de la carte ; ses PV sous l\'ombre, elle meurt sans évite la mort ni réanimation', () => {
  const r = combat([C('Faucheur', 8, SOLIDE, { passif: GLAS() })], [C('b', 8, 200, { passif: { briques: [{ type: 'evite_mort' }, { type: 'reanimation', pctrev: 50 }] } })], { regles: { maxTours: 12, maxProlong: 0 } });
  const iL = r.journal.findIndex(e => e.k === 'glas');
  assert.ok(iL > 0, 'le Glas sonne');
  const tB = r.journal.slice(iL).find(e => e.t === 'tour' && e.c === 1);
  const iT = r.journal.indexOf(tB);
  assert.equal(r.journal[iT + 1].k, 'glas_monte', 'l\'ombre avance au début de son tour, avant son attaque');
  const iM = r.journal.findIndex(e => e.k === 'glas_mort');
  assert.ok(iM > 0, 'le Glas a sonné');
  assert.ok(!r.journal.some(e => e.t === 'protege'), 'pas d\'évite la mort');
  assert.ok(!r.journal.some(e => e.t === 'reanim'), 'pas de réanimation');
  assert.ok(r.journal.some(e => e.k === 'glas_rea'), 'la réanimation est refusée');
  assert.equal(r.gagnant, 0);
});

test('Glas : relancé, il monte d\'un niveau (I, II, III : 5, 8 puis 12 % par tour), III au plus', () => {
  const r = combat([C('Faucheur', 8, SOLIDE, { passif: GLAS({ niveau: 1 }) })], [C('b', 8, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const v = r.journal.filter(e => e.k === 'glas').map(e => e.v);
  assert.deepEqual(v.slice(0, 4), [5, 8, 12, 12]);
});

test('Glas : il faut 3 purifications pour l\'effacer ; chacune fait reculer l\'ombre d\'un tiers', () => {
  const r = combat([C('a', 1, SOLIDE), MAG('Sonnerie', { type: 'glas_effet', ciblem: 'adversaire', glasv: 9 })], [C('b', 1, SOLIDE, { passif: { type: 'purification', every: 2, fois: 9 } })], { regles: { maxTours: 10, maxProlong: 0 } });
  const recul = r.journal.filter(e => e.k === 'glas_recul');
  assert.deepEqual(recul.slice(0, 2).map(e => e.n), [2, 1], '2 crânes, puis 1');
  const i3 = r.journal.findIndex(e => e.t === 'finstatut' && e.k === 'glas');
  assert.ok(i3 > r.journal.indexOf(recul[1]), 'la 3e purification efface le Glas');
  const avant = [...r.journal.slice(0, r.journal.indexOf(recul[0]))].reverse().find(e => e.k === 'glas_monte');
  assert.equal(recul[0].s, Math.round(avant.s * 2 / 3 * 10) / 10, 'recul d\'un tiers');
});

test('échange ATQ/PV : les PV max deviennent les nouveaux PV (5 ATQ → 5/5 PV)', () => {
  const colosse = C('Colosse', 5, 100, { ultime: { type: 'echange_atq_def', ciblem: 'soi', apres_tours: 1, delai_tours: 0, utilisations: 1 } });
  const r = combat([colosse], [C('b', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const i = r.journal.findIndex(e => /ATQ et PV échangés/.test(e.txt || ''));
  assert.ok(i > 0, "l'échange a lieu");
  assert.equal(r.journal[i].pv[0], 5, 'ses PV deviennent son ancienne ATQ');
  const fin = r.journal.at(-1);
  assert.ok(fin.pv[0] <= 5, 'ses PV max ont suivi : ses PV ne remontent plus au-dessus de 5');
});

test('gel : une carte solidifiée ne dépasse pas le niveau 2', () => {
  const r = combat([C('Golem', 10, SOLIDE, { passif: GEL({ tours: 99 }) })], [C('b', 10, SOLIDE, { passif: { type: 'solidification', chance: 100, tours: 99 } })], { regles: { maxTours: 6, maxProlong: 0, niveaux: { gel: [0, 0, 0] } } });
  assert.ok(r.journal.some(e => e.k === 'gel' && e.n === 2), 'niveau 2 atteint');
  assert.ok(!r.journal.some(e => e.k === 'gel' && e.n === 3), 'jamais de glaciation');
  assert.ok(r.journal.some(e => /solidifié : la glace ne peut pas le prendre/.test(e.txt || '')));
});

test('gel : une fracture sur une carte gelée fait éclater la glace tout de suite', () => {
  const r = combat([C('Golem', 10, SOLIDE, { passif: { briques: [GEL(), { type: 'fracture', chance: 100, fchance: 0, degfrac: 0, tours: 1 }] } })], [C('b', 10, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0, niveaux: { gel: [0, 0, 0] } } });
  const iE = r.journal.findIndex(e => e.k === 'eclat_glace');
  assert.ok(iE > 0, 'la glace éclate');
  assert.match(r.journal[iE].txt, /La fracture brise la glace de b/);
  assert.equal(r.journal[iE + 1].txt, 'b subit 20 dégâts (éclat de glace)');
});

test('gel : la purification retire le gel', () => {
  const purif = { type: 'purification', every: 1, fois: 9 };
  const r = combat([C('Golem', 10, SOLIDE, { passif: GEL({ tours: 99 }) })], [C('b', 10, SOLIDE, { passif: purif })], { regles: { maxTours: 6, maxProlong: 0, niveaux: { gel: [0, 0, 0] } } });
  assert.ok(r.journal.some(e => e.k === 'gel' && e.n === 1), 'gelée');
  assert.ok(!r.journal.some(e => e.k === 'gel' && e.n === 3), 'purifiée avant la glaciation');
});

test('souffle élémentaire : dégâts puis le statut choisi (chaque élément)', () => {
  const att = { brulure: /brûle \(brûlure II : 4 %/, gel: /se couvre de givre \(gel 1\/3 : 20 %/, malediction: /maudit \(ATQ −3 pendant 2 tours/, poison: /empoisonné \(poison II : 8 dégâts/, saignement: /saigne \(saignement II : 5 %/, fatigue: /fatigué \(fatigue II : ATQ −\d+, soit 30 %/ };
  for (const [el, re] of Object.entries(att)) {
    const r = combat([C('a', 10, SOLIDE), MAG('Souffle', { type: 'souffle', val: 50, statut: el, chance: 100, niveau: 2, sval: 12, tours: 2 })], [C('b', 300, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
    const i = r.journal.findIndex(e => e.t === 'souffle');
    assert.ok(i > 0 && r.journal[i].el === el, el + ' : souffle');
    assert.equal(r.journal[i + 1].txt, 'b subit 50 dégâts (souffle)');
    assert.match(r.journal[i + 2].txt, re, el + ' : statut appliqué');
  }
  const r0 = combat([C('a', 10, SOLIDE), MAG('Souffle', { type: 'souffle', val: 50, statut: 'poison', chance: 0, sval: 12 })], [C('b', 300, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(r0, e => /résiste au souffle/.test(e.txt || '')).length === 1, '0 % : pas de statut');
});

test('souffle de foudre : dégâts puis un niveau de marque de foudre ; jamais tiré par le souffle aléatoire', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Souffle', { type: 'souffle', val: 50, statut: 'foudre', chance: 100 })], [C('b', 300, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'souffle');
  assert.ok(i > 0 && r.journal[i].el === 'foudre', 'souffle de foudre');
  assert.equal(r.journal[i].txt, 'a crache un souffle de foudre !');
  assert.equal(r.journal[i + 1].txt, 'b subit 50 dégâts (souffle)');
  assert.ok(r.journal[i + 2].k === 'foudre' && r.journal[i + 2].n === 1, 'marque de foudre niveau I');
  const ult = { type: 'souffle', val: 1, statut: 'aleatoire', chance: 100, sval: 3, tours: 2, rechance: 100, remax: 30, apres_tours: 1, utilisations: 1 };
  const ra = combat([C('a', 10, SOLIDE, { ultime: ult })], [C('b', 5000, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 }, seed: 7 });
  assert.ok(lignes(ra, e => e.t === 'souffle').every(e => e.el !== 'foudre'), 'aléatoire : pas de foudre');
});

test('exécution : 3 marques puis exécutée sous le seuil, même avec « évite la mort », réanimation possible', () => {
  // seuil 1 % (10 PV sur 1000) : à 50 PV le coup suivant est mortel → c'est ce coup qui exécute : « évite la mort » ne se déclenche pas
  const r = combat([C('a', 95, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 1 } })], [C('b', 1, 1000, { passif: { type: 'evite_mort' } })], { regles: { maxTours: 30, maxProlong: 0 } });
  const k = r.journal.filter(e => ['marque', 'protege', 'execution'].includes(e.k) || e.t === 'protege').map(e => e.k || e.t);
  assert.deepEqual(k.slice(0, 3), ['marque', 'marque', 'marque'], '3 marques au maximum');
  assert.equal(r.journal.filter(e => e.k === 'marque').length, 3);
  assert.ok(k.indexOf('execution') > 2, 'exécutée');
  assert.equal(k.indexOf('protege'), -1, 'la 3e marque arrive avec le coup : « évite la mort » ne se déclenche pas');
  const iX = r.journal.findIndex(e => e.k === 'execution');
  assert.equal(r.journal[iX - 1].t, 'attaque', 'l\'exécution EST le coup : rien ne passe entre l\'attaque et l\'exécution (ni soin, ni évite la mort)');
  // la 3e marque posée par le coup mortel exécute tout de suite
  const r3 = combat([C('a', 600, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 10 } })], [C('b', 1, 1000, { passif: { briques: [{ type: 'evite_mort' }, { type: 'soin_tour', val: 50, u: 'pct' }] } })], { regles: { maxTours: 30, maxProlong: 0 } });
  const k3 = r3.journal.filter(e => ['marque', 'execution'].includes(e.k) || e.t === 'protege').map(e => e.k || e.t);
  assert.ok(!k3.includes('protege'));assert.deepEqual(k3.slice(0, 4), ['marque', 'marque', 'marque', 'execution'], '3 marques puis exécution, sans jamais passer par « évite la mort »');
  assert.equal(r.gagnant, 0);
  // ultime / piège : marques posées directement ; la réanimation marche encore après une exécution
  const r2 = combat([C('a', 95, SOLIDE), MAG('Sentence', { type: 'execution_direct', nbmarques: 3 })], [C('b', 1, 1000, { passif: { type: 'reanimation', pctrev: 50 } })], { regles: { maxTours: 30, maxProlong: 0 } });
  const iE = r2.journal.findIndex(e => e.t === 'statut' && e.k === 'execution');
  assert.ok(iE > 0 && r2.journal.slice(iE).some(e => e.t === 'reanim'), 'réanimée après l\'exécution');
});

test('exécution : elle brise « évite la mort » ; après la réanimation, la carte n\'est plus protégée', () => {
  const deckB = [C('b', 1, 1000, { passif: { briques: [{ type: 'evite_mort' }, { type: 'reanimation', pctrev: 50 }] } })];
  const r = combat([C('a', 95, SOLIDE), MAG('Sentence', { type: 'execution_direct', nbmarques: 3 })], deckB, { regles: { maxTours: 30, maxProlong: 0 } });
  const iE = r.journal.findIndex(e => e.t === 'statut' && e.k === 'execution');
  assert.ok(iE > 0, 'exécutée');
  assert.equal(r.journal[iE + 1].k, 'protection_brisee', '« évite la mort » brisé par l\'exécution');
  assert.ok(r.journal.slice(iE).some(e => e.t === 'reanim'), 'réanimée');
  assert.equal(r.journal.filter(e => e.t === 'protege').length, 0, '« évite la mort » ne sauve plus la carte réanimée');
  assert.equal(r.gagnant, 0);
  // magie « évite la mort » : brisée elle aussi
  const ange = MAG('Ange', { type: 'mort_evitee', cond: 'aucune' });
  const r2 = combat([C('a', 95, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 1 } })], [C('b', 1, 1000, { passif: { type: 'reanimation', pctrev: 50 } }), ange], { regles: { maxTours: 40, maxProlong: 0 } });
  assert.ok(r2.journal.some(e => e.k === 'protection_brisee'));
  assert.equal(r2.journal.filter(e => e.t === 'protege').length, 0);
  // piège « évite la mort » : détruit par l'exécution, il ne sauve pas la carte réanimée
  const gardien = PIE('Gardien', { type: 'proprio_meurt' }, { type: 'mort_evitee', cond: 'aucune' });
  const r3 = combat([C('a', 95, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 1 } })], [C('b', 1, 1000, { passif: { type: 'reanimation', pctrev: 50 } }), gardien], { regles: { maxTours: 40, maxProlong: 0 } });
  const i3 = r3.journal.findIndex(e => e.k === 'protection_brisee');
  assert.ok(i3 > 0, 'protection brisée');
  assert.equal(r3.journal[i3 + 1].k, 'piege_detruit', 'le piège « évite la mort » est détruit');
  assert.equal(r3.journal.filter(e => e.t === 'protege').length, 0, 'il ne sauve plus la carte');
  assert.ok(r3.journal.some(e => e.t === 'reanim'), 'la réanimation a lieu');
  assert.equal(r3.journal[i3 + 1].tranche, 1, 'tranché par l\'exécution');
  // piège « évite la mort + réanimation » : tranché aussi, sa réanimation n'a pas lieu
  const phenix = PIE('Phénix', { type: 'proprio_meurt' }, { briques: [{ type: 'mort_evitee', cond: 'aucune' }, { type: 'reanimation', pctrev: 50 }] });
  const r4 = combat([C('a', 95, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 1 } })], [C('b', 1, 1000), phenix], { regles: { maxTours: 40, maxProlong: 0 } });
  const i4 = r4.journal.findIndex(e => e.k === 'protection_brisee');
  assert.ok(i4 > 0);
  assert.equal(r4.journal[i4 + 1].k, 'piege_detruit');
  assert.equal(r4.journal.filter(e => e.t === 'reanim' || e.t === 'protege').length, 0, 'ni évite la mort ni réanimation');
  assert.equal(r4.gagnant, 0);
});

test('exécution, statut marquant : chaque dégât du statut choisi peut poser une marque, jusqu\'à 3', () => {
  const saigne = { type: 'saignement', chance: 100, pctpv: 1, tours: 99 };
  const ulti = (x) => MAG('Sentence', { type: 'execution_direct', nbmarques: 1, ...x });
  const run = (x, passif = saigne) => combat([C('a', 1, SOLIDE, { passif }), ulti(x)], [C('b', 1, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  const marques = (r) => r.journal.filter(e => e.k === 'marque' && e.c === 1).length;
  // 100 % sur le saignement : la marque posée par la magie, puis chaque dégât de saignement en pose une, 3 au maximum
  const r = run({ statmarque: 'saignement', chancemarque: 100 });
  assert.equal(marques(r), 3);
  const i2 = r.journal.findIndex(e => e.k === 'marque' && e.n === 2);
  assert.equal(r.journal[i2 - 1].k, 'saignement', 'la marque vient juste après le dégât de saignement');
  // désactivé (aucun, 0 %, ou un autre statut) : seule la marque de la magie
  for (const x of [{}, { statmarque: 'aucun', chancemarque: 100 }, { statmarque: 'saignement', chancemarque: 0 }, { statmarque: 'brulure', chancemarque: 100 }])
    assert.equal(marques(run(x)), 1, JSON.stringify(x));
  // « tous » : le poison marque aussi
  assert.equal(marques(run({ statmarque: 'tous', chancemarque: 100 }, { type: 'poison', chance: 100, degtour: 1, tours: 99 })), 3);
  // sans statut marquant, le combat tire les mêmes nombres qu'avant (aucun tirage en plus)
  const sans = run({}), avec0 = run({ statmarque: 'saignement', chancemarque: 0 });
  assert.deepEqual(sans.journal.map(e => e.txt), avec0.journal.map(e => e.txt));
});

test('transcendance : au début de son 4e tour (avant d\'attaquer), purifiée (étourdissement compris), +15 % ATQ / PV max, et chaque coup purifie l\'adversaire', () => {
  const asc = MAG('Ascension', { type: 'transcendance' });
  // sans étourdissement : transcende au début de son 4e tour, avant l'attaque, bonus +15 %, puis ses coups purifient l'adversaire
  const r = combat([C('a', 100, SOLIDE), asc], [C('b', 10, SOLIDE), MAG('Venin', { type: 'poison_effet', ciblem: 'soi', degtour: 3, tours: 20 })], { regles: { maxTours: 12, maxProlong: 0 } });
  const iT = r.journal.findIndex(e => e.k === 'transc');
  assert.ok(iT > 0, 'transcende');
  assert.equal(r.journal.slice(0, iT).filter(e => e.t === 'attaque' && e.c === 0).length, 3, 'avant sa 4e attaque');
  const apres = r.journal.slice(iT);
  assert.ok(apres.some(e => e.txt === 'ATQ de a +15'), 'ATQ +15 %');
  assert.ok(apres.some(e => e.txt === `PV max de a +${Math.round(SOLIDE * .15)}`), 'PV max +15 %');
  assert.ok(apres.some(e => e.k === 'purif' && e.c === 1), 'un coup de a purifie l\'adversaire');
  // étourdie longtemps au moment de transcender : l'étourdissement est retiré
  const r2 = combat([C('a', 100, SOLIDE), asc], [C('b', 10, SOLIDE, { passif: { type: 'etourdir', chance: 100, tours: 3 } })], { regles: { maxTours: 12, maxProlong: 0 } });
  const j = r2.journal.findIndex(e => e.k === 'transc');
  assert.ok(j > 0 && r2.journal.slice(j, j + 4).some(e => /a n'est plus étourdi/.test(e.txt || '')), 'étourdissement retiré');
});

test('transcendance : 3 niveaux au début des tours X, 2X et 3X (avant l\'attaque), bonus à chaque niveau et vol de vie 10 / 20 / 30 %', () => {
  const asc = MAG('Ascension', { type: 'transcendance', tours: 2 });
  const r = combat([C('a', 100, SOLIDE), asc], [C('b', 10, SOLIDE)], { regles: { maxTours: 20, maxProlong: 0 } });
  const niv = r.journal.filter(e => e.k === 'transc');
  assert.deepEqual(niv.map(e => e.niv), [1, 2, 3], 'trois niveaux, pas plus');
  assert.deepEqual(auxAttaquesDeA(r, e => e.k === 'transc'), [1, 3, 5], 'avant ses 2e, 4e et 6e attaques');
  assert.equal(r.journal.filter(e => /^ATQ de a \+/.test(e.txt || '')).length, 3, 'bonus ATQ à chaque niveau');
  // vol de vie : aucun soin avant le niveau I, puis des soins sur ses attaques
  const i1 = r.journal.indexOf(niv[0]);
  assert.ok(!r.journal.slice(0, i1).some(e => e.t === 'soin' && e.c === 0), 'pas de vol de vie avant le niveau I');
  assert.ok(r.journal.slice(i1).some(e => e.t === 'soin' && e.c === 0), 'vol de vie après le niveau I');
  // réglages personnalisés
  const r2 = combat([C('a', 100, SOLIDE), MAG('X', { type: 'transcendance', tours: 1, vv1: 0, vv2: 0, vv3: 50 })], [C('b', 10, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  assert.ok(r2.journal.find(e => e.k === 'transc' && e.niv === 3).txt.includes('50 %'));
});

test('copie d\'ultime : la carte copie l\'ultime adverse, l\'adversaire le garde', () => {
  const r = combat([C('Morph', 10, SOLIDE, { ultime: { type: 'copie_ultime', apres_tours: 1, utilisations: 1 } })],
    [C('Dragon', 10, SOLIDE, { ultime: { type: 'degats', val: 100, apres_tours: 3, utilisations: 0 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'copie_ultime'), 'copie faite');
  const ult = r.journal.filter(e => e.t === 'ultime').map(e => e.txt);
  assert.ok(ult.some(x => /Dragon/.test(x)), 'le Dragon lance toujours son ultime');
  assert.ok(ult.filter(x => /Morph/.test(x)).length > 1, 'le Morph lance aussi la copie');
  assert.ok(lignes(r, e => /Morph subit 100/.test(e.txt || '')).length > 0 && lignes(r, e => /Dragon subit 100/.test(e.txt || '')).length > 0, 'les deux infligent les 100 dégâts');
  assert.equal(lignes(r, e => e.k === 'copie_ultime').length, 1, 'pas de double copie');
});

test('souffle : statut aléatoire à chaque souffle et souffles en chaîne', () => {
  const ult = { type: 'souffle', val: 5, statut: 'aleatoire', chance: 100, sval: 3, tours: 2, rechance: 100, remax: 4, apres_tours: 1, utilisations: 1 };
  const r = combat([C('Dragon', 10, SOLIDE, { ultime: ult })], [C('b', 10, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const s = r.journal.filter(e => e.t === 'souffle');
  assert.equal(s.length, 5, '1 souffle + 4 en chaîne (100 %, max 4)');
  assert.ok(s.every(e => ['brulure', 'gel', 'malediction', 'poison', 'saignement', 'fatigue'].includes(e.el)), 'un statut valide à chaque souffle');
  assert.ok(new Set(s.map(e => e.el)).size > 1, 'les statuts varient');
  // sans les nouvelles options, le souffle reste unique et garde son statut
  const r2 = combat([C('Dragon', 10, SOLIDE, { ultime: { type: 'souffle', val: 5, statut: 'gel', chance: 100, sval: 3, tours: 2, apres_tours: 1, utilisations: 1 } })], [C('b', 10, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const s2 = r2.journal.filter(e => e.t === 'souffle');
  assert.equal(s2.length, 1);
  assert.equal(s2[0].el, 'gel');
});

test('attaque annulée ≠ attaque bloquée : annulée = rien ne passe, bloquée = 0 dégât mais statuts et marques', () => {
  const atk = { passif: { briques: [{ type: 'saignement', chance: 100, pctpv: 5, tours: 3 }, { type: 'execution', chance: 100 }] } };
  const run = eff => combat([C('a', 50, SOLIDE, atk)], [C('b', 10, SOLIDE), MAG('M', eff)], { regles: { maxTours: 1, maxProlong: 0 } });
  // annulée : aucune frappe, aucun statut, aucune marque
  const r1 = run({ type: 'annule_attaque' });
  assert.ok(r1.journal.some(e => /est annulée$/.test(e.txt || '')));
  assert.ok(!r1.journal.some(e => /saigne|marque/.test(e.txt || '')), 'rien ne passe');
  // bloquée : 0 dégât, mais saignement et marque d'exécution
  const r2 = run({ type: 'bloque_attaque' });
  assert.ok(r2.journal.some(e => /est bloquée$/.test(e.txt || '')));
  assert.ok(!r2.journal.some(e => e.t === 'degats' && e.c === 1 && e.n > 0), 'aucun dégât sur b');
  assert.ok(r2.journal.some(e => /b saigne/.test(e.txt || '')), 'le statut passe');
  assert.ok(r2.journal.some(e => /marque/.test(e.txt || '')), 'la marque passe');
});

test('programmation : N passives d\'abord, puis l\'activation réveille les passifs et installe les ultimes programmés', () => {
  const prog = { type: 'programmation', chance: 100, nbpassif: 2, passifs: { type: 'soin_tour', val: 10, u: 'pts', lib: 'Soin' }, ultimes: { type: 'degats', val: 40, lib: 'Dégâts 40' } };
  const r = combat([C('Robot', 20, SOLIDE, { passif: prog })], [C('b', 20, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  const k = r.journal.filter(e => ['prog', 'prog_act'].includes(e.k)).map(e => e.k);
  assert.deepEqual(k.slice(0, 2), ['prog', 'prog'], 'les 2 premières sont passives');
  const iAct = r.journal.findIndex(e => e.k === 'prog_act');
  assert.ok(iAct > 0, 'une activation a lieu');
  assert.ok(!r.journal.slice(0, iAct).some(e => /subit 40/.test(e.txt || '') || (e.t === 'soin' && e.c === 0)), 'rien n\'agit avant l\'activation');
  const nbU = r.journal.slice(0, iAct).filter(e => e.k === 'prog' && e.quoi === 'u').length;
  assert.equal(r.journal.filter(e => e.k === 'prog_ult_pret').length >= nbU, true, 'chaque ultime programmé est installé');
});

test('programmation : un ultime programmé a ses utilisations, son délai et son déclencheur, et ne se relance plus à chaque activation', () => {
  // (avant : chaque activation relançait tous les ultimes déjà programmés ; maintenant chacun a ses utilisations)
  const prog = { type: 'programmation', chance: 100, nbpassif: 1, ultimes: { type: 'degats', val: 40, lib: 'Dégâts 40' }, pumax: 2, pdmax: 2 };
  for (let seed = 1; seed <= 40; seed++) {
    const r = combat([C('Robot', 20, SOLIDE, { passif: prog })], [C('b', 20, SOLIDE)], { seed, regles: { maxTours: 10, maxProlong: 0 } });
    const pret = r.journal.filter(e => e.k === 'prog_ult_pret' && e.c === 0);
    for (const p of pret) {
      assert.ok(p.reste >= 1 && p.reste <= 2, 'seed ' + seed + ' : 1 à 2 utilisations (pumax)');
      assert.match(p.txt, /installé : « Dégâts 40 », se lance .+ \(\d utilisations?, [12] tours? entre deux\)/);
      const tirs = r.journal.filter(e => e.k === 'prog_ult' && e.c === 0 && e.n === p.n);
      assert.ok(tirs.length <= p.reste, 'seed ' + seed + ' : jamais plus que ses utilisations');
      tirs.forEach((t, i) => assert.equal(t.reste, p.reste - i - 1, 'utilisations restantes'));
    }
  }
});

test('programmation : jamais d\'activation à vide, au moins une programmation passive entre deux activations', () => {
  const prog = { type: 'programmation', chance: 100, nbpassif: 0, passifs: { type: 'soin_tour', val: 1, u: 'pts', lib: 'Soin' } };
  for (let seed = 1; seed <= 30; seed++) {
    const r = combat([C('Robot', 20, SOLIDE, { passif: prog })], [C('b', 20, SOLIDE)], { seed, regles: { maxTours: 10, maxProlong: 0 } });
    const k = r.journal.filter(e => ['prog', 'prog_act'].includes(e.k) && e.c === 0).map(e => e.k);
    assert.equal(k[0], 'prog', 'seed ' + seed + ' : la première est passive, même avec N = 0');
    for (let i = 1; i < k.length; i++) if (k[i] === 'prog_act') assert.equal(k[i - 1], 'prog', 'seed ' + seed + ' : une passive avant chaque activation');
  }
});

test('détonation : consume brûlure, poison et saignement (dégâts restants + bonus), moitié si solidifié, dégâts de zone', () => {
  const pose = MAG('Pose', { briques: [{ type: 'poison_effet', ciblem: 'adversaire', niveau: 2, tours: 3 }, { type: 'brulure_effet', ciblem: 'adversaire', niveau: 1, tours: 2 }] });
  const ult = { type: 'detonation', bonus: 50, val: 0, recul: 20, apres_tours: 1, utilisations: 1 };
  const r = combat([C('a', 0, 5000, { ultime: ult }), pose], [C('b', 0, 1000)], { regles: { maxTours: 1, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'detonation');
  assert.ok(i > 0, 'détonation');
  assert.deepEqual([...r.journal[i].parts].sort(), ['brulure', 'poison']);
  // b joue en premier : 1 TIK déjà passé → reste poison II 8 × 2 + brûlure I (2 % de 980 PV max, après calcination) 20 × 1 = 36, +50 % = 54
  assert.ok(r.journal.some(e => e.txt === 'b subit 54 dégâts (détonation)'), JSON.stringify(r.journal.filter(e => e.k === 'detonation').map(e => e.txt)));
  assert.ok(r.journal.some(e => e.txt === "a subit 11 dégâts (souffle de l'explosion)"), 'dégâts de zone 20 %');
  assert.ok(!r.journal.slice(i).some(e => /\((poison|brûlure)\)/.test(e.txt || '')), 'plus aucun TIK ensuite');
  // solidifié : moitié
  const r2 = combat([C('a', 0, 5000, { ultime: ult }), pose], [C('b', 0, 1000, { passif: { type: 'solidification', chance: 100, tours: 9 } })], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.ok(r2.journal.some(e => /b subit 27 dégâts \(détonation\)/.test(e.txt || '')), JSON.stringify(r2.journal.filter(e => e.k === 'detonation').map(e => e.txt)));
});

test('détonation partielle : X % des dégâts restants, statuts purgés quand même + dégâts bruts jamais réduits', () => {
  const pose = MAG('Pose', { briques: [{ type: 'poison_effet', ciblem: 'adversaire', niveau: 2, tours: 3 }, { type: 'brulure_effet', ciblem: 'adversaire', niveau: 1, tours: 2 }] });
  const ult = { type: 'detonation', bonus: 50, val: 100, conso: 50, apres_tours: 1, utilisations: 1 };
  const r = combat([C('a', 0, 5000, { ultime: ult }), pose], [C('b', 0, 1000)], { regles: { maxTours: 3, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'detonation');
  assert.ok(i > 0, 'détonation');
  // reste poison II 8 × 2 + brûlure I 20 × 1 = 36 → moitié consumée : 18, +50 % = 27, + 100 bruts
  assert.ok(r.journal.some(e => /^b subit 127 dégâts \(détonation\)$/.test(e.txt || '')), JSON.stringify(r.journal.filter(e => e.k === 'detonation').map(e => e.txt)));
  assert.ok(!r.journal.slice(i).some(e => /\((poison|brûlure)\)/.test(e.txt || '')), 'les statuts sont purgés quand même');
  // solidifié : seuls les dégâts des statuts sont divisés par deux, pas les dégâts bruts
  const r2 = combat([C('a', 0, 5000, { ultime: ult }), pose], [C('b', 0, 1000, { passif: { type: 'solidification', chance: 100, tours: 9 } })], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.ok(r2.journal.some(e => /^b subit 11[34] dégâts \(détonation\)$/.test(e.txt || '')), JSON.stringify(r2.journal.filter(e => e.k === 'detonation').map(e => e.txt)));
});

test('détonation : une carte tuée par l\'explosion ne se réanime pas (passif, magie ou piège)', () => {
  const ult = { type: 'detonation', val: 500, apres_tours: 1, utilisations: 1 };
  const r = combat([C('a', 0, 5000, { ultime: ult })], [C('b', 0, 100, { passif: { type: 'reanimation', pctrev: 50 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'reanim').length, 0, 'pas de réanimation');
  assert.ok(lignes(r, e => e.k === 'anti_rea').length === 1, 'annonce « pulvérisé »');
  assert.equal(r.gagnant, 0);
  // sans détonation, la même carte se réanime bien
  const r2 = combat([C('a', 0, 5000, { ultime: { type: 'degats', val: 500, apres_tours: 1, utilisations: 1 } })], [C('b', 0, 100, { passif: { type: 'reanimation', pctrev: 50 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(r2, e => e.t === 'reanim').length, 1);
});

test('missiles : chaque missile explose (dégâts bruts + détonation des statuts), puis pose son statut pour le suivant', () => {
  const ult = { type: 'missiles', frappes: 3, val: 20, bonus: 50, mstatut: 'brulure', niveau: 1, tours: 2, apres_tours: 1, utilisations: 1 };
  const r = combat([C('a', 0, 5000, { ultime: ult })], [C('b', 0, 1000)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'missile').length, 3);
  // n°1 : 20 bruts · n°2 et n°3 : brûlure I (2 % de 1000) 20 × 2 = 40, +50 % = 60, + 20 bruts = 80
  assert.deepEqual(lignes(r, e => /\(missile\)$/.test(e.txt || '')).map(e => e.n), [20, 80, 80]);
  assert.ok(r.journal.filter(e => e.t === 'detonation').every(e => e.mis === 1));
  // la cible meurt : la volée s'arrête, et pas de réanimation
  const r2 = combat([C('a', 0, 5000, { ultime: { ...ult, val: 200 } })], [C('b', 0, 300, { passif: { type: 'reanimation', pctrev: 50 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(r2, e => e.t === 'missile').length, 2);
  assert.equal(lignes(r2, e => e.t === 'reanim').length, 0);
});

test('souffle et missiles : esquivables, souffle réduit et renvoyé (dégâts seulement), missile renvoyé', () => {
  const souf = { type: 'souffle', val: 100, statut: 'poison', chance: 100, sval: 5, tours: 2, rechance: 100, remax: 6, apres_tours: 1, utilisations: 1 };
  const esq = combat([C('a', 0, 5000, { ultime: souf })], [C('b', 0, 5000, { passif: { type: 'esquive', chance: 100 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(esq, e => /esquive le souffle/.test(e.txt || '')).length > 0, 'souffle esquivé');
  const ren = combat([C('a', 0, 5000, { ultime: souf })], [C('b', 0, 5000, { passif: { briques: [{ type: 'renvoi', val: 50, u: 'pct' }, { type: 'reduc_degats', chance: 100, val: 20, u: 'pts' }] } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(ren, e => e.txt === 'b subit 80 dégâts (souffle)').length > 0, 'souffle réduit de 20');
  assert.ok(lignes(ren, e => e.txt === 'a subit 40 dégâts renvoyés').length > 0, 'renvoi de 50 %');
  assert.ok(!lignes(ren, e => e.t === 'statut' && e.c === 0 && e.k === 'poison').length, 'le statut n\'est pas renvoyé');
  const mis = { type: 'missiles', frappes: 4, val: 100, recul: 50, apres_tours: 1, utilisations: 1 };
  const m1 = combat([C('a', 0, 5000, { ultime: mis })], [C('b', 0, 5000, { passif: { type: 'esquive', chance: 100 } })], { regles: { maxTours: 2, maxProlong: 0, essoufflement: 0 } });
  assert.ok(lignes(m1, e => e.k === 'missile_esq').length > 0, 'missile esquivé');
  const i = m1.journal.findIndex(e => e.k === 'missile_esq');
  assert.deepEqual(m1.journal.slice(i, i + 4).filter(e => e.t === 'degats').map(e => [e.c, e.n]), [[1, 50], [0, 50]], 'esquivé : le souffle de l\'explosion touche les deux');
  const m2 = combat([C('a', 0, 5000, { ultime: { ...mis, recul: 0 } })], [C('b', 0, 5000, { passif: { type: 'renvoi', val: 30, u: 'pct' } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.equal(lignes(m2, e => e.t === 'missile' && e.retour).length, 4);
  assert.equal(lignes(m2, e => e.txt === 'a subit 30 dégâts (missile renvoyé)').length, 4);
});

test('déclencheurs : ultime sur événement ou sous X % de PV, nouvelles conditions de piège, magie du début sans effet sur « une carte s\'active »', () => {
  const R = { regles: { maxTours: 6, maxProlong: 0 } }, ult = (x) => ({ type: 'degats', val: 1, utilisations: 1, ...x });
  const tourUlt = r => { const i = r.journal.findIndex(e => e.t === 'ultime' && e.c === 0); return i < 0 ? null : r.journal.slice(0, i).filter(e => e.t === 'tour').length; };
  // ultime « quand une carte s'active » + une magie : ne part plus au 1er tour
  const r0 = combat([C('a', 5, 500, { ultime: ult({ sur_carte: true }) }), MAG('M', { type: 'soin', val: 1 })], [C('b', 5, 500)], R);
  assert.equal(tourUlt(r0), null, 'la magie du début ne déclenche plus l\'ultime');
  // ultime quand il reçoit un statut : l'adversaire empoisonne à chaque coup
  const r1 = combat([C('a', 5, 500, { ultime: ult({ udecl: 'statut' }) })], [C('b', 5, 500, { passif: { type: 'poison', chance: 100, degtour: 2, tours: 2 } })], R);
  assert.ok(tourUlt(r1) !== null && tourUlt(r1) > 1, 'ultime après le 1er statut reçu');
  // ultime sous 50 % de PV
  const r2 = combat([C('a', 0, 100, { ultime: ult({ udecl: 'pv_sous', udx: 50 }) })], [C('b', 30, 500)], R);
  const i2 = r2.journal.findIndex(e => e.t === 'ultime');
  assert.ok(i2 > 0 && r2.journal[i2].pv[0] < 50, 'parti sous 50 %');
  // piège au tour 3 du combat
  const r3 = combat([C('a', 5, 500), PIE('T3', { type: 'tour_n', ntour: 3 }, { type: 'degats', val: 7 })], [C('b', 5, 500)], R);
  const i3 = r3.journal.findIndex(e => e.t === 'piege');
  assert.equal(r3.journal.slice(0, i3).filter(e => e.t === 'tour').length, 3);
  // piège quand le propriétaire esquive
  const r4 = combat([C('a', 5, 500, { passif: { type: 'esquive', chance: 75 } }), PIE('Contre', { type: 'proprio_esquive' }, { type: 'degats', val: 7 })], [C('b', 5, 500)], R);
  const i4 = r4.journal.findIndex(e => e.t === 'piege');
  assert.ok(i4 > 0 && r4.journal.slice(0, i4).some(e => e.t === 'esquive' && e.c === 0));
});

test('déclencheurs d\'ultime côté adversaire et nouveaux faits : soin, statut, coup infligé, ATQ et PV max qui baissent', () => {
  const R = { regles: { maxTours: 6, maxProlong: 0 } }, ult = (x) => ({ type: 'degats', val: 1, utilisations: 1, ...x });
  const part = r => r.journal.some(e => e.t === 'ultime' && e.c === 0);
  // l'adversaire se soigne chaque tour
  assert.ok(part(combat([C('a', 5, SOLIDE, { ultime: ult({ udecl: 'adv_soigne' }) })], [C('b', 5, SOLIDE, { passif: { type: 'soin_tour', u: 'pts', val: 10 } })], R)), 'adv_soigne');
  assert.ok(!part(combat([C('a', 5, SOLIDE, { ultime: ult({ udecl: 'adv_soigne' }) })], [C('b', 5, SOLIDE)], R)), 'adv_soigne : pas de soin, pas d\'ultime');
  // il empoisonne l'adversaire à chaque coup
  assert.ok(part(combat([C('a', 5, SOLIDE, { ultime: ult({ udecl: 'adv_statut' }), passif: { type: 'poison', chance: 100, degtour: 2, tours: 2 } })], [C('b', 5, SOLIDE)], R)), 'adv_statut');
  // il inflige au moins X en un coup
  assert.ok(part(combat([C('a', 30, SOLIDE, { ultime: ult({ udecl: 'inflige_coup_fort', udx: 20 }) })], [C('b', 5, SOLIDE)], R)), 'inflige_coup_fort atteint');
  assert.ok(!part(combat([C('a', 30, SOLIDE, { ultime: ult({ udecl: 'inflige_coup_fort', udx: 100 }) })], [C('b', 5, SOLIDE)], R)), 'inflige_coup_fort pas atteint');
  // l'adversaire le maudit : son ATQ baisse
  assert.ok(part(combat([C('a', 30, SOLIDE, { ultime: ult({ udecl: 'atq_baisse' }) })], [C('b', 5, SOLIDE, { passif: { type: 'malediction', chance: 100, val: 3, tours: 2 } })], R)), 'atq_baisse');
  // l'adversaire le brûle : la calcination baisse ses PV max
  assert.ok(part(combat([C('a', 5, SOLIDE, { ultime: ult({ udecl: 'pvmax_baisse' }) })], [C('b', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, pctpv: 1, tours: 2 } })], R)), 'pvmax_baisse');
  assert.ok(!part(combat([C('a', 5, SOLIDE, { ultime: ult({ udecl: 'pvmax_baisse' }) })], [C('b', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 2 } })], { regles: { ...R.regles, niveaux: { calcination: 0 } } })), 'pvmax_baisse : brûlure sans calcination');
});

test('programmation sans liste : tire au hasard parmi tous les passifs et ultimes du jeu', () => {
  const r = combat([C('Robot', 20, SOLIDE, { passif: { type: 'programmation', chance: 100, nbpassif: 3 } })], [C('b', 20, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  const P = r.journal.filter(e => e.k === 'prog');
  assert.ok(P.length >= 3, 'des programmations ont lieu');
  assert.ok(P.every(e => !/rien à programmer/.test(e.txt)), 'toujours quelque chose à programmer');
  assert.ok(P.every(e => /« .+ »/.test(e.txt)), 'avec un nom lisible');
});

test('programmation en magie : donne le passif Programmation au combattant, une magie détruite le reprend', () => {
  const opt = { regles: { maxTours: 8, maxProlong: 0 } };
  const r = combat([C('Robot', 20, SOLIDE), MAG('Puce', { type: 'programmation', chance: 100, nbpassif: 3 })], [C('b', 20, SOLIDE)], opt);
  const P = r.journal.filter(e => e.k === 'prog' && e.c === 0);
  assert.ok(P.length >= 3, 'le combattant se programme grâce à la magie');
  assert.ok(P.every(e => /« .+ »/.test(e.txt)), 'avec un nom lisible');
  // magie détruite au début du combat : pas de programmation
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const d = combat([C('Robot', 20, SOLIDE), MAG('Puce', { type: 'programmation', chance: 100, nbpassif: 3 })], [C('b', 20, SOLIDE), MAG('Casse', { type: 'detruire', carte: 'magie' })], { seed, ...opt });
    const m = d.journal.filter(e => e.t === 'magie').map(e => e.carte);
    if (m[0] === 'Puce' && m.includes('Casse')) assert.equal(d.journal.filter(e => e.k === 'prog' && e.c === 0).length, 0, 'seed ' + seed + ' : magie détruite, plus de programmation');
  }
});

test('une magie détruite par la magie adverse (jouée avant elle) ne se joue pas', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = combat([C('a', 5, 500), MAG('Casse', { type: 'detruire', carte: 'magie' })], [C('b', 5, 500), MAG('Soin', { type: 'pv_mod', cible: 'soi', val: 50, u: 'pts' })], { seed, regles: { maxTours: 1, maxProlong: 0 } });
    const m = r.journal.filter(e => e.t === 'magie').map(e => e.carte);
    if (m[0] === 'Casse') assert.ok(!m.includes('Soin'), 'seed ' + seed + ' : la magie détruite ne doit pas se jouer');
  }
});

test('solidification : bloque l\'étourdissement, une fracture la brise, la purification ne la retire pas', () => {
  const etourdit = { type: 'etourdir', chance: 100 };
  // magie : solidifié 3 tours, l'adversaire étourdit à chaque coup → aucun étourdissement
  const r1 = combat([C('a', 10, SOLIDE, { passif: etourdit })], [C('b', 10, SOLIDE), MAG('Roc', { type: 'solidification', chance: 100, tours: 3 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const k1 = r1.journal.filter(e => ['solide', 'solide_bloque', 'etourdi'].includes(e.k)).map(e => e.k);
  assert.equal(k1[0], 'solide');
  assert.ok(k1.includes('solide_bloque'), 'étourdissement bloqué');
  assert.ok(k1.indexOf('etourdi') === -1 || k1.indexOf('etourdi') > k1.lastIndexOf('solide_bloque'), 'pas étourdi tant qu\'il est solidifié');
  // fracture : la solidification se brise, puis l'étourdissement passe
  const r2 = combat([C('a', 10, SOLIDE, { passif: { briques: [etourdit, { type: 'fracture', chance: 100, fchance: 0, degfrac: 0, tours: 2 }] } })],
    [C('b', 10, SOLIDE), MAG('Roc', { type: 'solidification', chance: 100, tours: 5 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const k2 = r2.journal.filter(e => ['solide_bloque', 'solide_brise', 'etourdi'].includes(e.k)).map(e => e.k);
  assert.deepEqual(k2.slice(0, 3), ['solide_bloque', 'solide_brise', 'etourdi']);
  // passif : se solidifie à chacun de ses tours (100 %) → jamais étourdi
  const r3 = combat([C('a', 10, SOLIDE, { passif: etourdit })], [C('b', 10, SOLIDE, { passif: { type: 'solidification', chance: 100, tours: 1 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(lignes(r3, e => e.k === 'etourdi').length, 0);
  // la purification ne retire pas la solidification
  const r4 = combat([C('a', 10, SOLIDE, { passif: etourdit })], [C('b', 10, SOLIDE), MAG('Roc', { briques: [{ type: 'solidification', chance: 100, tours: 3 }, { type: 'purification' }] })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(lignes(r4, e => e.k === 'solide_bloque').length > 0);
});

test('« évite la mort » de la magie puis du piège : chaque protection sauve une fois', () => {
  const ange = MAG('Ange', { type: 'mort_evitee', cond: 'aucune' });
  const chance = PIE('Deuxième chance', { type: 'proprio_meurt' }, { type: 'mort_evitee' });
  const r = combat([C('Fort', 100, SOLIDE)], [C('Faible', 1, 50), ange, chance]);
  const sauve = lignes(r, e => e.t === 'protege' && /évite la mort/.test(e.txt));
  assert.equal(sauve.length, 2, 'la magie puis le piège doivent chacun éviter la mort');
  assert.match(sauve[1].txt, /piège/);
  assert.equal(r.gagnant, 0);   // la 3e attaque mortelle l'achève
});

test('malédiction : −3 d\'ATQ fixe pendant ses tours (au début du tour de la carte maudite), puis tout revient', () => {
  const r = combat([C('Sorcière', 1, SOLIDE), MAG('Malé', { type: 'malediction', ciblem: 'adversaire', val: 9, tours: 3 })], [C('Cible', 20, SOLIDE)], { seed: 2, regles: { maxTours: 7, maxProlong: 0 } });
  const atqCible = lignes(r, e => e.c === 1 && e.t === 'stat').map(e => e.atq[1]);
  assert.deepEqual(atqCible, [17, 20], 'elle ne s\'aggrave pas d\'elle-même (la vieille valeur 9 ne compte plus)');
  // l'ATQ des attaques de la cible : 17 pendant 3 attaques, puis 20
  const coups = lignes(r, e => e.t === 'degats' && e.k === undefined && e.c === 0).map(e => e.n);
  assert.deepEqual(coups.slice(0, 4), [17, 17, 17, 20], JSON.stringify(coups));
});

test('malédiction : une autre malédiction ajoute ses −3, avec sa propre durée', () => {
  const malé = { type: 'malediction', chance: 100, tours: 2 };
  const r = combat([C('Sorcière', 1, SOLIDE, { passif: malé })], [C('Cible', 20, SOLIDE)], { seed: 1, regles: { maxTours: 4, maxProlong: 0 } });
  const atq = lignes(r, e => e.c === 1 && e.t === 'stat').map(e => e.atq[1]);
  assert.ok(atq.includes(14), 'deux malédictions en même temps : 20 − 3 − 3 = 14 (' + atq + ')');
  assert.ok(Math.min(...atq) >= 14, 'jamais plus de deux à la fois avec 2 tours (' + atq + ')');
});

test('poison : mêmes dégâts à chaque tour, ne monte de niveau que s\'il est réappliqué (I + I = II…, III au plus)', () => {
  let r = combat([C('A', 1, SOLIDE), MAG('Venin', { type: 'poison_effet', ciblem: 'adversaire', niveau: 1, tours: 3 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.deepEqual(lignes(r, e => e.t === 'degats' && e.k === 'poison').map(e => e.n), [4, 4, 4]);
  r = combat([C('A', 1, SOLIDE, { passif: { type: 'poison', chance: 100, niveau: 1, tours: 3 } })], [C('B', 1, SOLIDE)], { seed: 2, regles: { maxTours: 4, maxProlong: 0 } });
  const P = lignes(r, e => e.t === 'degats' && e.k === 'poison').map(e => e.n);
  assert.deepEqual(P.slice(0, 4), [4, 8, 14, 14], 'réappliqué à chaque coup : il monte d\'un niveau, III au plus');
});

test('niveaux : I + II = III ; les valeurs viennent du tableau des niveaux (réglable), pas de la carte', () => {
  const pose = (niveaux) => combat([C('A', 1, SOLIDE), MAG('Venins', { briques: [{ type: 'poison_effet', ciblem: 'adversaire', niveau: 1, tours: 3 }, { type: 'poison_effet', ciblem: 'adversaire', niveau: 2, degtour: 99, tours: 3 }] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0, niveaux } });
  assert.deepEqual(lignes(pose(), e => e.t === 'degats' && e.k === 'poison').map(e => e.n), [14, 14, 14], 'poison III, la vieille valeur 99 ne compte pas');
  assert.deepEqual(lignes(pose({ poison: [1, 2, 30] }), e => e.t === 'degats' && e.k === 'poison').map(e => e.n), [30, 30, 30], 'tableau réglé dans l\'admin');
});

test('niveaux : une carte sans niveau prend le niveau le plus proche de son ancienne valeur', () => {
  const tick = (passif) => lignes(combat([C('A', 1, SOLIDE, { passif: { chance: 100, tours: 1, ...passif } })], [C('B', 1, 1000)], { regles: { maxTours: 2, maxProlong: 0 } }), e => e.t === 'degats' && /\((poison|saignement|brûlure)\)/.test(e.txt || '')).map(e => e.n)[0];
  assert.equal(tick({ type: 'poison', degtour: 6 }), 4, 'poison 6 → I (4)');
  assert.equal(tick({ type: 'poison', degtour: 12 }), 14, 'poison 12 → III (14)');
  assert.equal(tick({ type: 'saignement', pctpv: 25, reducsoin: 80 }), 80, 'saignement 25 % → III (8 % de 1000)');
  assert.equal(tick({ type: 'brulure', pctpv: 6 }), 70, 'brûlure 6 % → III (7 % de 1000)');
});

test('fracture : chance et dégâts (% de sa propre ATQ) selon le niveau', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'fracture', chance: 100, niveau: 3, tours: 9 } })], [C('B', 100, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  const blessures = lignes(r, e => e.k === 'fracture' && e.t === 'degats').map(e => e.n);
  assert.ok(blessures.length > 0, 'elle se blesse');
  assert.ok(blessures.every(n => n === 30), 'fracture III : 30 % de 100 ATQ = 30 (' + blessures + ')');
  assert.ok(r.journal.some(e => /est fracturé \(fracture III : 50 % de se blesser en attaquant, 30 % de son ATQ/.test(e.txt || '')));
});

test('fatigue : niveaux additionnés, la perte d\'ATQ suit le niveau ; la rage laisse une fatigue selon son intensité', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'fatigue', chance: 100, niveau: 1, fattours: 5 } })], [C('B', 100, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const atq = lignes(r, e => e.c === 1 && e.t === 'stat' && /fatigue\)$/.test(e.txt || '')).map(e => e.atq[1]);
  assert.deepEqual(atq.slice(0, 3), [85, 70, 50], 'I : −15 %, II : −30 %, III : −50 % de 100');
  const rage = (ragev, x = {}) => lignes(combat([C('A', 10, SOLIDE), MAG('Rage', { type: 'rage', u: 'pts', ragev, ragetours: 1, fattours: 2, ...x })], [C('B', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } }), e => /fatigué/.test(e.txt || ''))[0]?.txt || '';
  assert.match(rage(4), /fatigue I/, 'rage +4 → fatigue I');
  assert.match(rage(10), /fatigue II/, 'rage +10 → fatigue II');
  assert.match(rage(18), /fatigue III/, 'rage +18 → fatigue III');
  assert.match(rage(18, { fatniv: 1 }), /fatigue I /, 'niveau réglé sur la carte');
});

test('poison, brûlure, saignement tombent en fin de tour de la carte touchée, après son attaque', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Venin', { type: 'poison_effet', ciblem: 'adversaire', degtour: 4, tours: 2 })], [C('B', 1, SOLIDE)], { seed: 1, regles: { maxTours: 3, maxProlong: 0 } });
  r.journal.forEach((e, i) => {
    if (e.t === 'degats' && e.k === 'poison') {
      const avant = r.journal.slice(0, i).reverse().find(x => x.t === 'attaque');
      assert.equal(avant.c, 1, "juste après l'attaque de la carte empoisonnée");
    }
  });
});

test('étourdissement : la purification ne le retire pas', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Choc', { type: 'etourdir_effet', ciblem: 'adversaire', tours: 1 })],
    [C('B', 1, SOLIDE, { passif: { type: 'purification' } }), MAG('Pure', { type: 'purification', cible: 'soi' })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(lignes(r, e => /est étourdi, il n'attaque pas/.test(e.txt) && e.c === 1).length >= 1);
});

test('effet « perso » d\'étourdissement : la valeur saisie est la chance (≈ 50 %)', () => {
  const toile = PIE('Toile', { type: 'adv_attaque', coups: 1 }, { type: 'perso_a_une_chance_x_d_etourdir_la_cible', val: 50 });
  let ok = 0, n = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const r = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE), toile], { seed, regles: { maxTours: 1, maxProlong: 0 } });
    r.journal.forEach(e => { if (e.t === 'statut' && e.k === 'etourdi') { ok++; n++ } else if (/résiste à l'étourdissement/.test(e.txt)) n++ });
  }
  const p = ok / n;
  assert.ok(p > 0.44 && p < 0.56, `chance mesurée ${Math.round(p * 100)} %`);
});

test('passif « ATQ tous les X tours » : même ordre d\'effets que la carte joue en premier ou en deuxième', () => {
  const ryuukin = () => C('RYUUKIN', 10, SOLIDE, { passif: { type: 'atq_tours', tours: 1, val: 5 } });
  const seq = (r, c) => r.journal.filter(e => e.c === c && ['attaque', 'stat'].includes(e.t)).slice(0, 4).map(e => e.t);
  let vus = new Set();
  for (let seed = 1; seed < 20; seed++) {
    const r = combat([ryuukin()], [C('Mur', 1, SOLIDE)], { seed, regles: { maxTours: 3, maxProlong: 0 } });
    vus.add(JSON.stringify(seq(r, 0)));
  }
  assert.equal(vus.size, 1, 'une seule séquence possible');
  assert.deepEqual(JSON.parse([...vus][0]), ['attaque', 'stat', 'attaque', 'stat'], "l'ATQ augmente après son attaque");
});

// ================= Robustesse =================
test('robustesse : 2 000 combats aléatoires sans erreur, sans effet inconnu ni ATQ / PV négatifs', () => {
  const C2 = n => C(n, 12, 120, { ultime: { type: 'aleatoire', nbalea: 2, apres_tours: 2, utilisations: 3 }, passif: { briques: [{ type: 'aleatoire', chance: 40 }, { type: 'malediction', chance: 30, val: 2, tours: 2 }] } });
  const mg = MAG('M', { briques: [{ type: 'annule_magies', tours: 1 }, { type: 'aleatoire', nbalea: 2 }] });
  const pg = PIE('P', { type: 'adv_attaque', coups: 2 }, { briques: [{ type: 'reanimation', pctrev: 30 }, { type: 'voler', carte: 'magie' }, { type: 'aleatoire' }] }, 3);
  for (let seed = 1; seed <= 2000; seed++) {
    const r = combat([C2('a'), C2('a2'), mg, pg], [C2('b'), C2('b2'), mg, pg], { seed });
    for (const e of r.journal) {
      assert.notEqual(e.t, 'inconnu', `seed ${seed} : ${e.txt}`);
      assert.ok(e.atq.every(v => v >= 0) && e.pv.every(v => v >= 0), `seed ${seed}`);
    }
    assert.equal(r.journal.at(-1).t, 'fin');
  }
});

// ================= Vol de magie / de piège (durée, tour de déclenchement) =================
const tourDe = (r, e) => r.journal.slice(0, r.journal.indexOf(e)).filter(z => z.t === 'tour' && z.c === e.c).length;   // numéro du tour de la carte au moment de e
test('vol de magie pendant 2 tours : le voleur garde ses effets 2 de ses tours, puis la magie retourne à son propriétaire', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'magie', duree: 2 })],
                   [C('b', 10, SOLIDE), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 50 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const vol = r.journal.find(e => e.k === 'vol_carte'), ret = r.journal.find(e => e.k === 'vol_retour');
  assert.ok(vol && ret, 'vol puis retour');
  assert.equal(vol.duree, 2);
  assert.equal(ret.ok, 1);
  assert.equal(ret.atq[0], 10, 'le voleur a perdu le bonus');
  assert.equal(ret.atq[1], 10, 'avant de rejouer, la magie est retirée au voleur');
  const apres = r.journal[r.journal.indexOf(ret) + 1];
  assert.equal(apres.atq[1], 60, 'la magie agit de nouveau pour son propriétaire');
  // retour à la fin du 2e tour du voleur
  const tours = r.journal.slice(0, r.journal.indexOf(ret)).filter(z => z.t === 'tour' && z.c === 0).length;
  assert.equal(tours, 2);
});
test('vol de magie sans durée : la carte reste volée jusqu\'à la fin du combat', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'magie' })],
                   [C('b', 10, SOLIDE), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 50 })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.ok(!r.journal.some(e => e.k === 'vol_retour'));
  assert.equal(r.journal.at(-1).atq[0], 60);
  assert.equal(r.journal.at(-1).atq[1], 10);
});
test('magie de vol au tour X : le vol a lieu au début du X-ième tour de la carte', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'piege', tourdecl: 3 })],
                   [C('b', 10, SOLIDE), PIE('Mine', { type: 'proprio_meurt' }, { type: 'degats', val: 5 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const vol = r.journal.find(e => e.k === 'vol_carte');
  assert.ok(vol);
  assert.equal(tourDe(r, vol), 3);
  assert.equal(vol.de, 'piege');
});
test('magie volée avant d\'avoir agi : elle agit chez le voleur à son tour de départ, puis revient intacte (décembre 2026)', () => {
  // seed 2 : la magie de A (le voleur) joue la première, la magie de B n'a pas encore agi
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'magie', duree: 4 })],
                   [C('b', 10, SOLIDE), MAG('Force tardive', { type: 'atq_mod', cible: 'soi', val: 50, magdebut: 3 })], { seed: 2, regles: { maxTours: 8, maxProlong: 0 } });
  const attente = r.journal.find(e => e.k === 'vol_attente'), agit = r.journal.find(e => e.k === 'vol_agit');
  assert.ok(attente && attente.c === 0 && attente.n === 3, 'le voleur attend son tour 3');
  assert.ok(agit, 'la magie volée agit chez le voleur');
  assert.equal(tourDe(r, agit), 3);
  assert.equal(r.journal[r.journal.indexOf(agit) + 1].atq[0], 60);
  const ret = r.journal.find(e => e.k === 'vol_retour');
  assert.ok(ret && ret.ok === 1);
  const apres = r.journal[r.journal.indexOf(ret) + 1];
  assert.deepEqual(apres.atq, [10, 60], 'revenue, elle agit pour son propriétaire (pas une carte morte)');
});
test('magie volée rendue sans avoir jamais agi : elle repart neuve chez son propriétaire, à son tour de départ (décembre 2026)', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'magie', duree: 2 })],
                   [C('b', 10, SOLIDE), MAG('Force tardive', { type: 'atq_mod', cible: 'soi', val: 50, magdebut: 5 })], { seed: 2, regles: { maxTours: 8, maxProlong: 0 } });
  assert.ok(!r.journal.some(e => e.k === 'vol_agit'), 'rendue avant son tour 5 chez le voleur');
  const ret = r.journal.find(e => e.k === 'vol_retour');
  const attente = r.journal.find(e => e.k === 'magie_attente' && e.c === 1);
  assert.ok(ret && attente && r.journal.indexOf(attente) > r.journal.indexOf(ret), 'de retour, elle attend son tour 5');
  const agit = r.journal.find(e => e.t === 'magie' && e.c === 1 && /agit/.test(e.txt));
  assert.ok(agit);
  assert.equal(tourDe(r, agit), 5);
  assert.equal(r.journal.at(-1).atq[1], 60);
});
test('terrain volé avant d\'avoir agi : revenu, il est invoqué par son propriétaire (décembre 2026)', () => {
  const r = combat([C('a', 10, SOLIDE), MAG('Larcin', { type: 'voler', carte: 'magie', duree: 2 })],
                   [C('b', 10, SOLIDE), MAG('Éclair', { type: 'terrain', terrain: 'orage' })], { seed: 2, regles: { maxTours: 6, maxProlong: 0 } });
  const ret = r.journal.find(e => e.k === 'vol_retour');
  assert.ok(ret);
  assert.ok(r.journal.slice(r.journal.indexOf(ret)).some(e => e.t === 'terrain' && e.c === 1), 'b invoque l\'Orage au retour');
});
test('passif de vol : une seule fois, au tour choisi (1er tour si vide), puis retour après X tours', () => {
  const r = combat([C('a', 10, SOLIDE, { passif: { type: 'voler', carte: 'piege', tourdecl: 2, duree: 1 } })],
                   [C('b', 10, SOLIDE), PIE('Mine', { type: 'proprio_meurt' }, { type: 'degats', val: 5 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const vols = r.journal.filter(e => e.k === 'vol_carte'), ret = r.journal.find(e => e.k === 'vol_retour');
  assert.equal(vols.length, 1, 'une seule fois');
  assert.equal(tourDe(r, vols[0]), 2);
  assert.ok(ret && ret.ok === 1 && ret.epuise === 0, 'le piège retourne actif');
  assert.equal(tourDe(r, ret), 2, 'gardé 1 tour : rendu à la fin de ce même tour');
  const r2 = combat([C('a', 10, SOLIDE, { passif: { type: 'voler', carte: 'piege' } })],
                    [C('b', 10, SOLIDE), PIE('Mine', { type: 'proprio_meurt' }, { type: 'degats', val: 5 })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(tourDe(r2, r2.journal.find(e => e.k === 'vol_carte')), 1);
});
test('piège volé par un ultime pendant X tours : le voleur retrouve son propre piège, le propriétaire récupère le sien', () => {
  const r = combat([C('a', 10, SOLIDE, { ultime: { type: 'voler', carte: 'piege', duree: 2, apres_tours: 1, utilisations: 1 } }), PIE('Mien', { type: 'proprio_meurt' }, { type: 'degats', val: 1 })],
                   [C('b', 10, SOLIDE), PIE('Mine', { type: 'proprio_meurt' }, { type: 'degats', val: 5 })], { regles: { maxTours: 6, maxProlong: 0 } });
  const ret = r.journal.find(e => e.k === 'vol_retour');
  assert.ok(ret && ret.ok === 1);
  assert.equal(ret.reste.nom, 'Mien', 'le piège du voleur réapparaît à sa place');
});

// ================= Les 3 copies du moteur =================
test('deux pièges qui se déclenchent l\'un l\'autre : la chaîne s\'arrête (pas de boucle sans fin)', () => {
  const soin = (n) => PIE(n, { type: 'adv_soigne' }, { type: 'soin', val: 1 }, 9999);
  const r = combat([C('a', 4000, 1e6), soin('P1')], [C('b', 4000, 1e6), soin('P2'), MAG('Regen', { type: 'soin_tours', val: 1, tours: 9 })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.t === 'piege').length < 50, 'nombre de pièges raisonnable');
});

// ================= Avalage =================
const AVAL = (x = {}) => ({ type: 'avalage', chance: 100, ratio: 3, pctmache: 10, machebase: 'max', tours: 3, repos: 2, ...x });
test('avalage : fourchette, couteau, puis avalage à la 3e attaque réussie', () => {
  const r = combat([C('Ogre', 10, 500, { passif: AVAL() })], [C('Lapin', 10, 300)], { seed: 2, regles: { maxTours: 10, maxProlong: 0 } });
  const k = r.journal.filter(e => e.k === 'av_marque' || e.k === 'avale').slice(0, 3).map(e => e.k + (e.n || ''));
  assert.deepEqual(k, ['av_marque1', 'av_marque2', 'avale']);
});
test('avalage : mâché 3 fois (10 % des PV max), recraché, puis la carte digère 2 tours', () => {
  const r = combat([C('Ogre', 10, 500, { passif: AVAL() })], [C('Lapin', 10, 300)], { seed: 2, regles: { maxTours: 10, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'avale'), j = r.journal.findIndex(e => e.k === 'recrache');
  const mache = r.journal.slice(i, j).filter(e => e.k === 'mache');
  assert.equal(mache.length, 3);
  assert.ok(mache.every(e => e.n === 30), 'chaque mâche : 10 % de 300');
  assert.ok(!r.journal.slice(i, j).some(e => e.t === 'attaque'), 'personne n\'attaque pendant l\'avalage');
  assert.equal(r.journal.slice(j).filter(e => e.k === 'digere').length >= 2, true, 'digestion de 2 tours');
});
test('avalage : l\'attaque qui avale ne fait pas de dégâts', () => {
  const r = combat([C('Ogre', 10, 500, { passif: AVAL() })], [C('Lapin', 10, 300)], { seed: 2, regles: { maxTours: 10, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'avale');
  let j = i; while (j > 0 && r.journal[j].t !== 'attaque') j--;
  assert.ok(!r.journal.slice(j, i).some(e => e.t === 'degats' && e.c === 1), 'aucun dégât sur le Lapin pendant l\'attaque qui avale');
});
test('avalage : pas assez de PV (3 × l\'ATQ de la cible) → les marques tombent', () => {
  const r = combat([C('Ogre', 10, 5000, { passif: AVAL({ ratio: 1000 }) })], [C('Lapin', 10, 5000)], { seed: 2, regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'av_rate'));
  assert.ok(!r.journal.some(e => e.k === 'avale'));
});
test('avalage : les statuts négatifs de la cible passent à la carte qui avale (×1,5), une seule mâche puis recrachée', () => {
  const r = combat([C('Ogre', 10, 500, { passif: { briques: [AVAL(), { type: 'poison', chance: 100, degtour: 4, tours: 2 }] } })], [C('Lapin', 10, 300)], { seed: 2, regles: { maxTours: 6, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'av_transfert'), j = r.journal.findIndex(e => e.k === 'recrache');
  assert.ok(i > 0 && j > i);
  assert.equal(r.journal.slice(i, j).filter(e => e.k === 'mache').length, 1);
  assert.ok(r.journal.slice(i, j).some(e => /Ogre est empoisonné/.test(e.txt || '')));
});
test('avalage : la carte avalée ne reçoit rien, ce qui la visait touche la carte qui avale', () => {
  const r = combat([C('Ogre', 10, 500, { passif: AVAL() })], [C('Lapin', 10, 300, { ultime: { type: 'degats', val: 9, apres_tours: 4 } })], { seed: 2, regles: { maxTours: 6, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'avale'), j = r.journal.findIndex(e => e.k === 'recrache');
  assert.ok(r.journal.slice(i, j).some(e => /Ogre subit 9 dégâts directs/.test(e.txt || '')));
});

// ================= Étourdi : ni esquive, ni riposte, ni contre-attaque =================
const MUR = (x = {}) => MAG('Mur', { type: 'bloque_attaque', ...x });
const CHOC = (tours = 2) => MAG('Choc', { type: 'etourdir_effet', ciblem: 'adversaire', tours });
test('étourdi : la carte étourdie ne peut pas esquiver', () => {
  const r = combat([C('A', 10, SOLIDE), CHOC()], [C('B', 10, SOLIDE, { passif: { type: 'esquive', chance: 100 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'attaque' && e.c === 0);
  assert.ok(i > 0);
  const suite = r.journal.slice(i, i + 4);
  assert.ok(!suite.some(e => e.t === 'esquive'), 'pas d\'esquive');
  assert.ok(suite.some(e => e.k === 'etourdi_bloque' && e.quoi === 'dodge' && /B est étourdi : impossible d'esquiver/.test(e.txt)));
  assert.ok(suite.some(e => /B subit 10 dégâts/.test(e.txt || '')), 'le coup touche');
});
test('étourdi : un blocage tient, mais la carte étourdie ne riposte pas', () => {
  const r = combat([C('Bloqueur', 10, SOLIDE), MUR({ riposte: 'renvoi', pctriposte: 50 })], [C('Frappeur', 30, SOLIDE), CHOC()], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.t === 'bloque'), 'le blocage tient');
  assert.equal(lignes(r, e => e.k === 'riposte').length, 0, 'pas de riposte');
  assert.ok(r.journal.some(e => e.k === 'etourdi_bloque' && e.quoi === 'riposte'));
});
test('étourdi : pas de contre-attaque préparée au tour où l\'étourdissement fait sauter l\'attaque', () => {
  const r = combat([C('A', 10, SOLIDE, { passif: { type: 'etourdir', chance: 100, tours: 1 } })], [C('B', 10, SOLIDE, { passif: { type: 'bonus_frappe', coups: 1, val: 50, u: 'pts' } })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'etourdi_bloque' && e.quoi === 'counter' && /pas de contre-attaque/.test(e.txt)));
});

// ================= Blocage avec riposte =================
test('blocage + riposte renvoi : X % des dégâts bloqués repartent sur l\'attaquant, une seule fois', () => {
  const r = combat([C('Bloqueur', 10, SOLIDE), MUR({ riposte: 'renvoi', pctriposte: 50 })], [C('Frappeur', 30, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const rip = lignes(r, e => e.k === 'riposte');
  assert.equal(rip.length, 1);
  assert.ok(r.journal.some(e => /Frappeur subit 15 dégâts renvoyés/.test(e.txt || '')));
});
test('blocage + riposte statut : l\'attaquant reçoit le statut choisi au moment du blocage', () => {
  const r = combat([C('Bloqueur', 10, SOLIDE), MUR({ riposte: 'statut', rstatut: 'poison', sval: 5, tours: 3 })], [C('Frappeur', 30, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'riposte');
  assert.ok(i > 0 && r.journal[i - 1].t === 'bloque');
  assert.ok(/Frappeur est empoisonné/.test(r.journal[i + 1].txt || ''));
});
test('blocage limité : seuls les X premiers coups sont bloqués, la riposte part au 1er', () => {
  const r = combat([C('Bloqueur', 10, SOLIDE), MUR({ nbbloque: 1, riposte: 'statut', rstatut: 'etourdi', tours: 1 })], [C('Frappeur', 30, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  const a = r.journal.findIndex(e => e.t === 'attaque' && e.c === 1);
  const fin = r.journal.findIndex((e, k) => k > a && e.t === 'tour');
  const att = r.journal.slice(a, fin);
  assert.equal(att.filter(e => e.t === 'bloque').length, 1);
  assert.equal(att.filter(e => e.t === 'degats' && e.c === 0).length, 2);
  assert.equal(att.filter(e => e.k === 'riposte').length, 1);
});
test('blocage sans option : toute l\'attaque est bloquée, aucune riposte', () => {
  const r = combat([C('Bloqueur', 10, SOLIDE), MUR()], [C('Frappeur', 30, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'bloque').length, 3);
  assert.ok(!r.journal.some(e => e.k === 'riposte'));
});

test('les 3 copies du moteur sont identiques (moteur-combat.js, combat.html, swift-responder.ts)', () => {
  const E = "})(typeof window!=='undefined'?window:globalThis);";
  const extrait = f => { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n'); const a = s.indexOf('(function(g){\nconst '); return s.slice(a, s.indexOf(E, a) + E.length); };
  const ref = extrait('moteur-combat.js');
  assert.ok(ref.length > 1000);
  assert.equal(extrait('combat.html'), ref, 'combat.html diffère de moteur-combat.js');
  assert.equal(extrait('swift-responder.ts'), ref, 'swift-responder.ts diffère de moteur-combat.js');
});

// ================= Combat en relais (championnat, ceintures) =================
// 3 combattants chacun ; à chaque entrée un nouveau trio (combattant + magie + piège) ; une carte déjà jouée n'est pas retirée ;
// le survivant garde PV et statuts ; les tours continuent dans leur ordre (le nouveau combattant ne prend pas l'initiative) ; pas de limite de tours.
const relais = (deckA, deckB, opt = {}) => M.simulerRelais({ pseudo: 'A', deck: deckA }, { pseudo: 'B', deck: deckB }, { seed: 1, ...opt });
const entrees = r => r.journal.filter(e => e.t === 'relais');

test('relais : 3 combattants chacun, celui qui a encore un combattant debout gagne', () => {
  const r = relais([C('A1', 100, 100), C('A2', 100, 100), C('A3', 100, 100)], [C('B1', 1, 100), C('B2', 1, 100), C('B3', 1, 100)]);
  assert.equal(r.gagnant, 0);
  assert.equal(r.journal[0].equipe, 3);
  const e = entrees(r).filter(x => x.c === 1);
  assert.deepEqual(e.map(x => x.n), [2, 3]);
  assert.equal(new Set([r.journal[0].joueurs[1].carte, ...e.map(x => x.joueurs[1].carte)]).size, 3, 'un combattant déjà joué ne revient pas');
});

test('relais : pas de limite de tours, le combat va jusqu\'au KO', () => {
  const r = relais([C('A1', 1, 300)], [C('B1', 1, 300)], { regles: { maxTours: 2, maxProlong: 0, equipe: 1 } });
  assert.notEqual(r.gagnant, null);
  assert.ok(r.journal.filter(e => e.t === 'tour').length > 10);
});

test('relais : le survivant garde ses PV, puis c\'est au camp du nouveau combattant de jouer (ordre normal des tours)', () => {
  const r = relais([C('A1', 60, 1000), C('A2', 60, 1000), C('A3', 60, 1000)], [C('B1', 10, 100), C('B2', 10, 100), C('B3', 10, 100)]);
  const i = r.journal.findIndex(e => e.t === 'relais');
  assert.ok(i > 0);
  assert.equal(r.journal[i].c, 1);
  const avant = r.journal[i].pv[0];
  assert.ok(avant < 1000, 'A a pris des coups pendant le premier duel');
  const t = r.journal.slice(i).find(e => e.t === 'tour');
  assert.equal(t.c, 1, 'A vient de jouer : c\'est au tour de B, donc du nouveau combattant');
});

// Le numéro (parmi ses propres tours) de chaque tour où la carte du camp c lance un ultime.
const toursUltime = (r, c, nom) => {
  let n = 0; const out = []; let sien = false;
  r.journal.forEach(e => {
    if (e.t === 'tour') { sien = e.c === c; if (sien) n++; }
    if (sien && e.t === 'ultime' && e.txt.includes(nom)) out.push(n);
  });
  return out;
};

test('relais : un ultime garde les tours déjà joués quand un nouveau combattant entre', () => {
  // B perd un combattant tous les 3 tours : aucun duel n'atteint le tour 8
  const adv = () => [C('B1', 0, 300), C('B2', 0, 300), C('B3', 0, 300)];
  for (const seed of [1, 2, 3, 4]) {
    const r = relais([C('A1', 100, SOLIDE, { ultime: { type: 'soin', val: 1, apres_tours: 8, utilisations: 1 } })], adv(), { seed });
    assert.deepEqual(toursUltime(r, 0, 'A1'), [8], 'au 8e tour de la carte');
  }
});

test('relais : un ultime copié garde aussi les tours déjà joués, même si la carte copiée est tombée', () => {
  const missiles = { type: 'missiles', val: 1, frappes: 2, apres_tours: 8, utilisations: 1 };
  for (const seed of [1, 2, 3, 4]) {
    const r = relais([C('Morph', 100, SOLIDE, { ultime: { type: 'copie_ultime', apres_tours: 1, utilisations: 1 } })],
      ['B1', 'B2', 'B3'].map(nom => C(nom, 0, 300, { ultime: { ...missiles } })), { seed });
    assert.deepEqual(toursUltime(r, 0, 'Morph'), [1, 8], 'copie au tour 1, missiles à son 8e tour');
  }
});

test('relais : un combattant qui tombe pendant son propre tour ne donne pas l\'initiative à son remplaçant', () => {
  // Le combattant de A meurt du renvoi de B1 en attaquant : le suivant entre, mais c'est ensuite au tour de B, comme d'habitude.
  for (const seed of [1, 2, 3, 4]) {
    const r = relais([C('A1', 50, 50), C('A2', 50, 50)], [C('B1', 1, 5000, { passif: { type: 'renvoi', val: 100, u: 'pct' } })], { seed });
    const i = r.journal.findIndex(e => e.t === 'relais' && e.c === 0);
    assert.ok(i > 0, 'A2 entre');
    const t = r.journal.slice(i).find(e => e.t === 'tour');
    assert.equal(t.c, 1, 'B joue après l\'entrée de A2 (seed ' + seed + ')');
  }
});

// Les tours de jeu d'un camp : pour chaque ligne « tour » de c, les lignes jusqu'au tour suivant.
const toursDe = (r, c) => r.journal.map((e, i) => [e, i]).filter(([e]) => e.t === 'tour' && e.c === c)
  .map(([, i]) => { const j = r.journal.findIndex((e, k) => k > i && e.t === 'tour'); return r.journal.slice(i, j < 0 ? undefined : j); });

test('relais : le suivant entre tout de suite, puis celui qui a mis KO finit son tour (soin de chaque tour)', () => {
  const r = relais([C('A1', 100, 1000, { passif: { type: 'soin_tour', u: 'pts', val: 10 } })], [C('B1', 20, 50), C('B2', 20, 50), C('B3', 20, 50)]);
  const ko = toursDe(r, 0).filter(t => t.some(e => e.t === 'relais' && e.c === 1));
  assert.equal(ko.length, 2);
  for (const t of ko) {
    const i = t.findIndex(e => e.t === 'relais');
    assert.ok(t.slice(i).some(e => e.t === 'soin' && e.c === 0), 'A1 se soigne après l\'entrée du suivant, dans le même tour');
  }
});

test('relais : les coups restants d\'une attaque frappent le combattant qui vient d\'entrer', () => {
  const r = relais([C('A1', 100, 1000, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], [C('B1', 1, 50), C('B2', 1, 50), C('B3', 1, 50)]);
  assert.equal(r.gagnant, 0);
  const t = toursDe(r, 0)[0];
  assert.equal(t.filter(e => e.t === 'relais' && e.c === 1).length, 2, 'une seule attaque de 3 coups met KO les trois');
  const i = t.findIndex(e => e.t === 'relais');
  assert.ok(t.slice(i).some(e => e.t === 'degats' && e.c === 1), 'le coup suivant frappe le nouveau');
});

test('relais : la suite d\'une salve de missiles s\'abat sur le combattant qui vient d\'entrer', () => {
  const ult = { type: 'missiles', frappes: 4, val: 100, apres_tours: 1, utilisations: 1 };
  const r = relais([C('A1', 0, 1000, { ultime: ult })], [C('B1', 0, 50), C('B2', 0, 50), C('B3', 0, 50)]);
  assert.equal(r.gagnant, 0);
  const t = toursDe(r, 0).find(x => x.some(e => e.t === 'relais' && e.c === 1));
  assert.ok(t, 'la salve met KO pendant le tour de A1');
  assert.equal(t.filter(e => e.t === 'relais' && e.c === 1).length, 2, 'une salve : les trois tombent l\'un après l\'autre');
  const i = t.map(e => e.t === 'relais').lastIndexOf(true);
  assert.ok(t.slice(i).some(e => e.t === 'degats' && e.c === 1), 'B3 prend les missiles restants');
});

test('relais : une magie déjà jouée n\'est pas retirée au combattant suivant', () => {
  const m = n => MAG(n, { type: 'atq_mod', val: 1, cible: 'soi' });
  const r = relais([C('A1', 100, 100), C('A2', 100, 100), C('A3', 100, 100), m('M1'), m('M2'), m('M3')], [C('B1', 1, 100), C('B2', 1, 100), C('B3', 1, 100)]);
  const noms = r.journal.filter(e => e.t === 'magie' && e.c === 0).map(e => e.txt);
  assert.equal(noms.length, 1, 'A garde son premier combattant : sa magie n\'est révélée qu\'une fois');
});

test('relais : un combattant mis KO par la magie du combattant qui entre est remplacé (pas de faux match nul)', () => {
  // B tombe sur les dégâts renvoyés de sa propre attaque, son suivant entre : son souffle achève le combattant de A,
  // qui doit envoyer le sien (avant : match nul, le combattant de A n'était ni debout ni remplacé)
  const renvoi = { passif: { type: 'renvoi', u: 'pct', val: 50 } };
  const souffle = n => MAG(n, { type: 'souffle', val: 40, statut: 'feu', chance: 0, niveau: 1, sval: 1, tours: 1 });
  const r = relais([C('A1', 1, 120, renvoi), C('A2', 1, 120, renvoi)], [C('B1', 60, 25), C('B2', 60, 25), souffle('S1'), souffle('S2')], { regles: { equipe: 2 } });
  assert.ok(entrees(r).some(e => e.c === 0), 'A envoie son combattant suivant');
  assert.equal(r.gagnant, 0);
});

// ================= Sources d'un même effet d'attaque =================
test('cumul : un passif et une magie qui donnent le même effet à l\'attaque additionnent leurs chances (un seul tirage)', () => {
  const poison = { type: 'poison', chance: 50, degtour: 1, tours: 1 };
  for (const seed of [1, 2, 3, 4, 5]) {
    const r = combat([C('A', 1, SOLIDE, { passif: poison }), MAG('Venin', { type: 'atk_poison', chance: 50, degtour: 1, tours: 1 })],
      [C('B', 0, SOLIDE)], { seed, regles: { maxTours: 12, maxProlong: 0 } });
    const attaques = auxAttaquesDeA(r, e => e.t === 'attaque' && e.c === 0);
    const poses = auxAttaquesDeA(r, e => e.t === 'statut' && e.k === 'poison' && e.c === 1);
    assert.ok(attaques.length > 3);
    assert.deepEqual(poses, attaques, '50 % + 50 % = 100 % : chaque attaque empoisonne, une seule fois');
  }
});

// ================= Headshot, ciblage, brume, lien parasitaire, mutation, mue, réaction =================

const degatsAttaque = (r, c) => r.journal.filter(e => e.t === 'degats' && e.c === c && !e.k);

test('headshot : à 100 %, chaque coup ajoute X % de l\'ATQ (50 % par défaut), avant les réductions', () => {
  const r = combat([C('Sniper', 10, SOLIDE, { passif: { type: 'headshot', chance: 100 } })], [C('Cible', 0, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const hs = lignes(r, e => e.k === 'headshot');
  assert.ok(hs.length >= 3);
  assert.ok(hs.every(e => e.n === 5 && e.c === 0 && e.cible === 1));
  assert.ok(degatsAttaque(r, 1).every(e => e.n === 15));
});

test('headshot : à 0 %, aucun coup critique', () => {
  const r = combat([C('Sniper', 10, SOLIDE, { passif: { type: 'headshot', chance: 0, pctcrit: 100 } })], [C('Cible', 0, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'headshot').length, 0);
  assert.ok(degatsAttaque(r, 1).every(e => e.n === 10));
});

test('ciblage : la cible verrouillée prend un headshot à chaque coup, et la marque saute au premier (par défaut)', () => {
  const ult = (x = {}) => ({ type: 'ciblage', tours: 3, pctcrit: 100, apres_tours: 1, utilisations: 1, ...x });
  const r = combat([C('Chasseur', 10, SOLIDE, { ultime: ult() })], [C('Proie', 0, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'cible' && e.t === 'statut').length, 1);
  const hs = lignes(r, e => e.k === 'headshot');
  assert.equal(hs.length, 1, 'la marque saute au premier headshot');
  assert.equal(hs[0].n, 5, 'puissance critique commune : 50 % de 10 (la vieille puissance de la carte ne compte plus)');
  const r2 = combat([C('Chasseur', 10, SOLIDE, { ultime: ult({ consomme: 'non' }) })], [C('Proie', 0, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(lignes(r2, e => e.k === 'headshot').length, 3, 'consomme non : un headshot par tour de ciblage');
  assert.ok(lignes(r2, e => e.t === 'finstatut' && e.k === 'cible').length === 1);
});

test('brume niveau 1 : les statuts négatifs sont dissipés', () => {
  const r = combat([C('Brumeux', 0, SOLIDE, { ultime: { type: 'brume', tours: 50, apres_tours: 1, utilisations: 1 } })],
    [C('Venin', 1, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 3, tours: 2 } })], { regles: { maxTours: 5, maxProlong: 0 } });
  const brume = r.journal.findIndex(e => e.k === 'brume' && e.t === 'statut');
  assert.ok(brume >= 0);
  assert.ok(lignes(r, e => e.k === 'brume_bloque').length > 0);
  assert.ok(!r.journal.slice(brume).some(e => e.t === 'statut' && e.k === 'poison' && e.c === 0), 'aucun poison après la brume');
});

test('brume niveau 2 (vent tourné) : brume relancée, le statut suivant est renvoyé puis la brume se dissipe', () => {
  const r = combat([C('Brumeux', 0, SOLIDE, { ultime: { type: 'brume', tours: 50, apres_tours: 1, utilisations: 2, delai_tours: 0 } })],
    [C('Venin', 1, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 3, tours: 2 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  const montee = r.journal.findIndex(e => e.k === 'brume' && e.n === 2);
  assert.ok(montee >= 0, 'la brume passe au niveau 2');
  const renvoi = r.journal.findIndex((e, k) => k > montee && e.k === 'brume_renvoi');
  assert.ok(renvoi > montee);
  assert.equal(r.journal[renvoi + 1].t, 'finstatut');
  assert.ok(r.journal.slice(renvoi).some(e => e.t === 'statut' && e.k === 'poison' && e.c === 1), 'le poison est renvoyé à Venin');
});

test('lien parasitaire : le porteur partage X % de ses soins avec l\'adversaire', () => {
  const r = combat([C('Tique', 0, 1000, { ultime: { type: 'lien_parasite', tours: 5, pctlien: 50, apres_tours: 1, utilisations: 1 } }), MAG('Saignée', { type: 'degats', val: 500 })],
    [C('Hôte', 0, 1000, { passif: { type: 'soin_tour', val: 20 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  const fed = lignes(r, e => e.k === 'lien_soin');
  assert.ok(fed.length > 0);
  assert.ok(fed.every(e => e.c === 1 && e.to === 0 && e.n === 10));
  const k = r.journal.indexOf(fed[0]);
  assert.deepEqual([r.journal[k - 1].t, r.journal[k - 1].c, r.journal[k - 1].n], ['soin', 1, 10], 'l\'hôte ne garde que la moitié');
});

test('mutation : +1 niveau à chaque statut reçu (3 max), niveau I = ATQ et PV en plus, niveau III = mue', () => {
  const mut = { type: 'mutation', matq: 5, mpv: 50, mreduc: 20, mesq: 10, lientours: 2 };
  const r = combat([C('Cafard', 10, SOLIDE, { passif: mut })],
    [C('Venin', 1, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 1, tours: 1 } })], { regles: { maxTours: 5, maxProlong: 0 } });
  const niv = lignes(r, e => e.k === 'mutation').map(e => e.niv);
  assert.deepEqual(niv, [1, 2, 3]);
  const i1 = r.journal.findIndex(e => e.k === 'mutation');
  assert.equal(r.journal[i1 + 1].atq[0], 15);
  assert.ok(lignes(r, e => e.k === 'mue').length === 1, 'niveau III : mue instantanée');
  assert.ok(lignes(r, e => e.k === 'lien' && e.t === 'statut' && e.c === 1).length === 1, 'niveau III : lien sur l\'adversaire');
});

test('mutation : 4 tours de suite sans statut font aussi monter d\'un niveau', () => {
  const r = combat([C('Cafard', 10, SOLIDE, { passif: { type: 'mutation', matq: 5 } })], [C('Calme', 1, SOLIDE)], { regles: { maxTours: 9, maxProlong: 0 } });
  const niv = lignes(r, e => e.k === 'mutation');
  assert.deepEqual(niv.map(e => e.niv), [1, 2]);
});

test('mue : 2 tours de suite avec un statut lancent la mue, 2 tours plus tard la carte mue (marques et statuts retirés, ATQ et PV perdus)', () => {
  const r = combat([C('Mante', 20, 1000, { passif: { type: 'mue', mueatq: 5, uatq: 'pts', muepv: 100, upv: 'pts' } })],
    [C('Bourreau', 1, SOLIDE, { passif: { briques: [{ type: 'execution', chance: 100 }, { type: 'poison', chance: 100, degtour: 1, tours: 3 }] } })], { regles: { maxTours: 5, maxProlong: 0 } });
  const marque = r.journal.findIndex(e => e.k === 'marque' && e.c === 0);
  const debut = r.journal.findIndex(e => e.k === 'mue_debut');
  const mue = r.journal.findIndex(e => e.k === 'mue');
  assert.ok(marque >= 0 && debut > marque && mue > debut);
  const apres = r.journal.slice(mue, mue + 8);
  assert.ok(apres.some(e => e.t === 'finstatut' && e.k === 'marque' && e.n === 0));
  assert.ok(apres.some(e => e.k === 'mod' && e.d === -5));
  assert.ok(apres.some(e => e.k === 'mod' && e.d === -100));
});

test('mue : une marque d\'exécution seule ne lance pas la mue (ce n\'est pas un statut)', () => {
  const r = combat([C('Mante', 20, 1000, { passif: { type: 'mue' } })], [C('Bourreau', 1, SOLIDE, { passif: { type: 'execution', chance: 100 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'marque').length > 0);
  assert.equal(lignes(r, e => e.k === 'mue_debut' || e.k === 'mue').length, 0);
});

test('réaction : quand la carte subit des dégâts, la stat choisie monte, jusqu\'au plafond', () => {
  const r = combat([C('Hérisson', 1, SOLIDE, { passif: { type: 'reaction', quand: 'degats', stat: 'atq', val: 2, plafond: 5 } })],
    [C('Frappeur', 10, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const gains = lignes(r, e => e.k === 'mod' && e.c === 0 && /réaction/.test(e.txt));
  assert.deepEqual(gains.map(e => e.d), [2, 2, 1]);
  assert.equal(r.journal.at(-1).atq[0], 6);
});

test('réaction : réduction des dégâts gagnée sur les coups suivants', () => {
  const r = combat([C('Tortue', 1, SOLIDE, { passif: { type: 'reaction', quand: 'degats', stat: 'reduc', val: 50, plafond: 50 } })],
    [C('Frappeur', 10, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const coups = degatsAttaque(r, 0).map(e => e.n);
  assert.equal(coups[0], 10);
  assert.ok(coups.slice(1).every(n => n === 5));
});

test('lien parasitaire : les liens sont indépendants et se cumulent (X liens posés d\'un coup)', () => {
  const r = combat([C('Tique', 0, 1000, { ultime: { type: 'lien_parasite', tours: 5, pctlien: 30, nbliens: 2, apres_tours: 1, utilisations: 1 } }), MAG('Saignée', { type: 'degats', val: 500 })],
    [C('Hôte', 0, 1000, { passif: { type: 'soin_tour', val: 20 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  const poses = lignes(r, e => e.k === 'lien' && e.t === 'statut');
  assert.deepEqual(poses.map(e => e.nb), [1, 2]);
  const fed = lignes(r, e => e.k === 'lien_soin');
  assert.ok(fed.length > 0 && fed.every(e => e.n === 12 && e.nb === 2), '30 % + 30 % de 20 = 12');
  const k = r.journal.indexOf(fed[0]);
  assert.deepEqual([r.journal[k - 1].t, r.journal[k - 1].c, r.journal[k - 1].n], ['soin', 1, 8]);
});

test('lien parasitaire : dans les deux sens, celui qui pose le lien partage aussi ses propres soins', () => {
  const r = combat([C('Tique', 0, 1000, { passif: { type: 'soin_tour', val: 20 }, ultime: { type: 'lien_parasite', tours: 9, pctlien: 30, nbliens: 2, apres_tours: 1, utilisations: 1 } }), MAG('Saignée', { type: 'degats', val: 500 })],
    [C('Hôte', 0, 1000, { passif: { type: 'soin_tour', val: 20 } }), MAG('Saignée', { type: 'degats', val: 500 })], { regles: { maxTours: 4, maxProlong: 0 } });
  const fed = lignes(r, e => e.k === 'lien_soin');
  assert.ok(fed.some(e => e.c === 0 && e.to === 1 && e.n === 12), 'Tique partage 60 % de ses soins');
  assert.ok(fed.some(e => e.c === 1 && e.to === 0 && e.n === 12), 'Hôte aussi');
  for (const f of fed) {
    const k = r.journal.indexOf(f);
    assert.equal(r.journal[k + 1].t, 'soin');
    assert.equal(r.journal[k + 1].n, 12, 'le soin reçu par le lien n\'est pas repartagé');
  }
});

test('mue forcée : un piège fait muer sa carte tout de suite (statuts retirés, ATQ et PV perdus)', () => {
  const r = combat([C('Cigale', 20, 1000, { passif: { type: 'mue', mueatq: 3, uatq: 'pts', muepv: 50, upv: 'pts' } }),
    PIE('Exuvie', { type: 'proprio_statut' }, { type: 'mue_forcee' })],
    [C('Venin', 1, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 2, tours: 3 } })], { regles: { maxTours: 3, maxProlong: 0 } });
  const mue = r.journal.findIndex(e => e.k === 'mue');
  assert.ok(mue > 0, 'le piège fait muer la carte');
  const apres = r.journal.slice(mue, mue + 8);
  assert.ok(apres.some(e => e.t === 'finstatut' && e.k === 'poison'));
  assert.ok(apres.some(e => e.k === 'mod' && e.d === -3), 'valeurs du passif Mue');
  assert.ok(apres.some(e => e.k === 'mod' && e.d === -50));
});

test('réduction des dégâts (magie) : X % de chances de réduire chaque coup de X %, pendant X tours', () => {
  const r = combat([C('Tortue', 0, SOLIDE), MAG('Carapace', { type: 'reduc_degats', val: 50, tours: 2 })], [C('Frappeur', 10, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'garde' && e.t === 'statut').length, 1);
  const coups = degatsAttaque(r, 0).map(e => e.n);
  assert.ok(coups.includes(5) && coups.includes(10), 'réduit pendant 2 tours, puis plus');
  assert.equal(lignes(r, e => e.k === 'garde' && e.t === 'finstatut').length, 1);
});

test('magie : elle peut attendre son tour N avant d\'agir, et ne durer que X tours', () => {
  const r = combat([C('Lent', 10, SOLIDE), MAG('Force tardive', { type: 'atq_mod', val: 10, cible: 'soi', magdebut: 3, magduree: 2 })], [C('B', 0, SOLIDE)], { regles: { maxTours: 7, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'magie_attente').length === 1);
  const coups = degatsAttaque(r, 1).map(e => e.n);
  assert.deepEqual(coups.slice(0, 5), [10, 10, 20, 20, 10], 'ATQ +10 aux tours 3 et 4 seulement');
  assert.equal(lignes(r, e => e.k === 'magie_annulee').length, 1);
});

// ================= Rework d'octobre 2026 : Enracinement, Contamination, Vaporisation =================
const RACINE = (variante, x = {}) => ({ type: 'enracinement', ciblem: 'adversaire', variante, tours: 3, ...x });

test('enracinement épineux : chaque frappe que porte la carte enracinée la blesse (dégâts fixes de la carte)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Ronces', RACINE('epineux', { val: 5 }))], [C('B', 10, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const epines = lignes(r, e => e.k === 'epines' && e.c === 1);
  assert.ok(epines.length >= 3, 'une blessure par frappe (3 frappes) : ' + epines.length);
  assert.ok(epines.every(e => e.n === 5), '5 dégâts chacune');
  assert.ok(r.journal.some(e => /enracinement épineux : 5 dégâts à chaque frappe/.test(e.txt || '')));
});

test('enracinement empoisonné : chaque frappe empoisonne la carte enracinée (niveau du poison de la carte)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Lierre', RACINE('empoisonne', { niveau: 1 }))], [C('B', 10, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 2 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => /^B est empoisonné encore plus fort \(poison II/.test(e.txt || '')), '2 frappes : poison I puis II');
});

test('enracinement inhibiteur : l\'ultime attend la fin de l\'enracinement, puis se lance', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Racines', RACINE('inhibiteur', { tours: 2 }))], [C('B', 1, SOLIDE, { ultime: { type: 'degats', val: 1, apres_tours: 1, utilisations: 1 } })], { regles: { maxTours: 5, maxProlong: 0 } });
  const iRetenu = r.journal.findIndex(e => e.k === 'ultime_retenu');
  const iFin = r.journal.findIndex(e => /L'enracinement inhibiteur de B se défait/.test(e.txt || ''));
  const iUlt = r.journal.findIndex(e => e.t === 'ultime' && e.c === 1);
  assert.ok(iRetenu > 0, 'retenu');
  assert.ok(iFin > iRetenu && iUlt > iFin, `lancé après la fin des racines (${iRetenu}, ${iFin}, ${iUlt})`);
});

test('enracinement : deux variantes différentes cohabitent ; la purification les retire', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Forêt', { briques: [RACINE('epineux'), RACINE('inhibiteur')] })], [C('B', 1, SOLIDE), MAG('Prière', { type: 'purification', cible: 'soi', fois: 2, every: 1 })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'enracinement' && e.t === 'statut').length, 2, 'deux enracinements posés');
  assert.ok(r.journal.some(e => /enracinement dissipé/.test(e.txt || '')), 'purifiés');
});

test('contamination : les statuts déjà là et ceux qui arrivent durent un tour de plus', () => {
  const ticks = (briques) => lignes(combat([C('A', 1, SOLIDE), MAG('Eau', { briques })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } }), e => e.t === 'degats' && e.k === 'poison').length;
  const poison = { type: 'poison_effet', ciblem: 'adversaire', niveau: 1, tours: 2 };
  const conta = { type: 'contamination', ciblem: 'adversaire', tours: 6 };
  assert.equal(ticks([poison]), 2, 'sans contamination : 2 tours');
  assert.equal(ticks([poison, conta]), 3, 'poison déjà là : prolongé d\'un tour');
  assert.equal(ticks([conta, poison]), 3, 'poison qui arrive : un tour de plus');
  assert.equal(ticks([poison, conta, { ...conta }]), 4, 'chaque nouvelle contamination prolonge encore');
});

test('vaporisation : brûlure + contamination = la brûlure part en vapeur, la carte est affaiblie (+25 % de dégâts reçus)', () => {
  const r = combat([C('A', 20, SOLIDE), MAG('Vapeur', { briques: [{ type: 'contamination', ciblem: 'adversaire', tours: 5 }, { type: 'brulure_effet', ciblem: 'adversaire', niveau: 3, tours: 3 }] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'vaporisation'), 'vaporisation');
  assert.ok(!r.journal.some(e => e.t === 'degats' && e.k === 'brulure'), 'plus de brûlure');
  assert.ok(r.journal.some(e => /B est affaibli \(dégâts reçus \+25 %/.test(e.txt || '')));
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.equal(coups[0], 25, 'ATQ 20 → 25 dégâts sur une carte affaiblie (' + coups + ')');
  // la contamination reste après la vaporisation, la faiblesse ne se purifie pas
  const p = combat([C('A', 20, SOLIDE), MAG('Vapeur', { briques: [{ type: 'contamination', ciblem: 'adversaire', tours: 5 }, { type: 'brulure_effet', ciblem: 'adversaire', niveau: 1, tours: 3 }] })], [C('B', 1, SOLIDE), MAG('Prière', { type: 'purification', cible: 'soi' })], { seed: 3, regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(!p.journal.some(e => /faiblesse dissipé/.test(e.txt || '')), 'la faiblesse ne se purifie pas');
});

test('vaporisation : pas sur une carte gelée (la glace fond, la brûlure part avec elle)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Mélange', { briques: [{ type: 'gel', ciblem: 'adversaire', annul: 10, tours: 5 }, { type: 'contamination', ciblem: 'adversaire', tours: 5 }, { type: 'brulure_effet', ciblem: 'adversaire', niveau: 1, tours: 3 }] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'degel'), 'la glace fond');
  assert.ok(!r.journal.some(e => e.k === 'vaporisation'), 'pas de vaporisation');
});

// ================= Terre : Sédimentation, Réplique sismique =================
test('sédimentation : une couche par coup reçu qui touche ; à 3 couches, un bouclier qui encaisse avant le blocage', () => {
  const r = combat([C('Roc', 1, SOLIDE, { passif: { type: 'sedimentation', val: 30, u: 'pts' } })], [C('B', 10, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 4 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const couches = lignes(r, e => e.k === 'couche').map(e => e.n);
  assert.deepEqual(couches.slice(0, 3), [1, 2, 3]);
  assert.ok(r.journal.some(e => /se fait bouclier : \+30 \(bouclier 30\)/.test(e.txt || '')));
  // la 4e frappe (10 dégâts) est encaissée par le bouclier
  assert.ok(r.journal.some(e => e.k === 'bouclier_encaisse' && e.n === 10 && e.v === 20), 'encaisse 10, reste 20');
});

test('sédimentation : une frappe esquivée ne donne pas de couche', () => {
  const r = combat([C('Roc', 1, SOLIDE, { passif: { briques: [{ type: 'sedimentation' }, { type: 'esquive', chance: 75 }] } })], [C('B', 10, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const esquives = lignes(r, e => e.t === 'esquive' && e.c === 0).length;
  const coups = lignes(r, e => e.t === 'attaque' && e.c === 1).length;
  const couches = lignes(r, e => e.k === 'couche').length;
  assert.equal(couches, coups - esquives, `${coups} coups, ${esquives} esquives, ${couches} couches`);
});

test('bouclier qui encaisse tout : le blocage ne riposte pas (il riposte au 1er coup qu\'il bloque vraiment)', () => {
  const bloc = PIE('Bloc', { type: 'adv_attaque', coups: 1 }, { type: 'bloque_attaque', riposte: 'renvoi', pctriposte: 100 });
  const r = combat([C('Roc', 1, SOLIDE, { passif: { type: 'sedimentation', val: 25, u: 'pts' } }), bloc], [C('B', 10, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'riposte');
  assert.ok(i > 0, 'une riposte');
  // juste avant : le bouclier n'a pris qu'une partie (5 sur 10), le blocage a pris le reste
  assert.ok(r.journal.slice(i - 3, i).some(e => e.k === 'bouclier_encaisse' && e.n === 5 && e.v === 0), 'riposte sur la frappe que le bouclier ne prend pas toute');
  assert.equal(lignes(r, e => e.k === 'riposte').length, 1, 'une seule riposte');
  assert.ok(r.journal.find(e => e.k === 'renvoi' && e.c === 1).n === 5, 'renvoie les 5 dégâts bloqués');
});

test('réplique sismique : à 3 charges, la terre frappe l\'attaquant (% de l\'ATQ), sans que ce soit une attaque', () => {
  const r = combat([C('Faille', 40, SOLIDE, { passif: { type: 'replique', pctatq: 50 } })], [C('B', 1, SOLIDE, { passif: { type: 'multi_frappe', chance: 100, frappes: 3 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const charges = lignes(r, e => e.k === 'charge').map(e => e.n);
  assert.deepEqual(charges.slice(0, 3), [1, 2, 3]);
  const rep = lignes(r, e => e.t === 'degats' && e.k === 'replique');
  assert.ok(rep.length >= 1 && rep[0].n === 20, '50 % de 40 ATQ = 20');
  // deux cartes à réplique : pas de boucle sans fin
  const r2 = combat([C('A', 5, SOLIDE, { passif: { briques: [{ type: 'replique' }, { type: 'multi_frappe', chance: 100, frappes: 3 }] } })], [C('B', 5, SOLIDE, { passif: { briques: [{ type: 'replique' }, { type: 'multi_frappe', chance: 100, frappes: 3 }] } })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(r2.journal.length < 400, 'pas de boucle');
});

// ================= Vent : coups critiques, Courant ascendant, Cisaillement =================
test('coup critique : X % de chances par coup, puissance commune (50 % de l\'ATQ par défaut, réglable)', () => {
  const r = combat([C('A', 20, SOLIDE, { passif: { type: 'critique', chance: 100 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'critique' && e.n === 10), '+10 (50 % de 20)');
  assert.ok(lignes(r, e => e.t === 'degats' && e.c === 1 && e.n === 30).length > 0, '20 + 10 = 30');
  const r2 = combat([C('A', 20, SOLIDE, { passif: { type: 'critique', chance: 100 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0, niveaux: { critique: 100 } } });
  assert.ok(r2.journal.some(e => e.k === 'critique' && e.n === 20), 'puissance réglée à 100 %');
  const r3 = combat([C('A', 20, SOLIDE, { passif: { type: 'critique', chance: 0 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(!r3.journal.some(e => e.k === 'critique'), '0 % : jamais');
});

test('headshot : un critique sans tirer la chance de critique (puissance commune)', () => {
  const r = combat([C('A', 20, SOLIDE, { passif: { type: 'headshot', chance: 100, pctcrit: 300 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'headshot' && e.n === 10), 'headshot : +50 % de 20, la vieille puissance de la carte ne compte plus');
  assert.ok(!r.journal.some(e => e.k === 'critique'), 'pas de second critique sur le même coup');
});

test('courant ascendant : le critique fait +X %, et la puissance critique monte (cumul plafonné)', () => {
  const r = combat([C('A', 20, SOLIDE, { passif: { briques: [{ type: 'critique', chance: 100 }, { type: 'courant_ascendant', val: 20, pctcrit: 10, tours: 2, max: 2 }] } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const crits = lignes(r, e => e.k === 'critique').map(e => e.n);
  assert.deepEqual(crits.slice(0, 3), [10, 12, 14], '50 %, puis 60 %, puis 70 % (plafond 2 cumuls)');
  const cour = lignes(r, e => e.k === 'courant' && e.t === 'statut').map(e => e.s);
  assert.deepEqual(cour.slice(0, 3), [1, 2, 2], 'cumul plafonné à 2');
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.equal(coups[0], 36, '(20 + 10) × 1,2 = 36');
});

test('cisaillement : les lames frappent ensemble après X tours de la cible, chaque pose garde sa durée', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Vent', { briques: [{ type: 'cisaillement', lames: 3, val: 20, tours: 2 }, { type: 'cisaillement', lames: 1, val: 5, tours: 1 }] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const coups = lignes(r, e => e.k === 'lames' && e.t === 'degats').map(e => e.n);
  assert.deepEqual(coups, [5, 60], '1 × 5 après 1 tour, puis 3 × 20 après 2 tours');
  // ni purifié, ni prolongé
  const r2 = combat([C('A', 1, SOLIDE), MAG('Vent', { briques: [{ type: 'contamination', ciblem: 'adversaire', tours: 5 }, { type: 'cisaillement', lames: 2, val: 10, tours: 2 }] })], [C('B', 1, SOLIDE), MAG('Prière', { type: 'purification', cible: 'soi' })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.deepEqual(lignes(r2, e => e.k === 'lames' && e.t === 'degats').map(e => e.n), [20]);
});

// ================= Foudre : marque de foudre =================
test('marque de foudre : niveau I amplifie le prochain coup reçu (+40 %), une fois', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Éclair', { type: 'marque_foudre' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'foudre' && e.n === 1), 'niveau I');
  const r2 = combat([C('A', 50, SOLIDE), MAG('Éclair', { type: 'marque_foudre' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const coups = lignes(r2, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.deepEqual(coups.slice(0, 2), [70, 50], '50 +40 % = 70, puis normal');
});

test('marque de foudre : niveau II, un ou deux rebonds au hasard sur la magie ou le piège encore en jeu, une carte chargée touchée de nouveau est détruite, puis la marque revient à zéro', () => {
  const foudre = { type: 'foudre', chance: 100 };
  const tirages = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const r = combat([C('Orage', 1, SOLIDE, { passif: foudre })], [C('B', 1, SOLIDE), MAG('Bouclier', { type: 'atq_mod', cible: 'soi', val: 1 }), PIE('Fosse', { type: 'tour_n', ntour: 99 }, { type: 'degats', val: 1 })], { seed, regles: { maxTours: 6, maxProlong: 0 } });
    const rebonds = lignes(r, e => e.k === 'foudre_rebond').map(e => `${e.s}:${e.r}`);
    tirages.add(rebonds.slice(0, 2).join(','));
    const charge = { magie: 0, piege: 0 };
    for (const x of rebonds) {
      const [s, res] = x.split(':');
      if (res === 'charged') { assert.equal(charge[s], 0, s + ' chargée deux fois : ' + rebonds); charge[s] = 1; }
      else if (res === 'destroyed') { assert.equal(charge[s], 1, s + ' détruite sans être chargée : ' + rebonds); charge[s] = 2; }
    }
    assert.ok(r.journal.some(e => e.k === 'foudre' && e.t === 'finstatut'), 'la marque revient à zéro');
  }
  assert.ok(tirages.size > 1, 'le hasard varie les rebonds : ' + [...tirages]);
  // seule la magie en jeu : chaque rebond la touche ; une salve fait 1 ou 2 rebonds (les deux arrivent)
  const salves = new Set();
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const r1 = combat([C('Orage', 1, SOLIDE, { passif: foudre })], [C('B', 1, SOLIDE), MAG('Bouclier', { type: 'atq_mod', cible: 'soi', val: 1 })], { seed, regles: { maxTours: 6, maxProlong: 0 } });
    let n = 0;
    for (const e of r1.journal) {
      if (e.k === 'foudre_rebond') { if (e.r !== 'empty') assert.equal(e.s, 'magie', 'seule la magie est en jeu'); n++; }
      else if (n) { salves.add(n); n = 0; }
    }
  }
  assert.ok(salves.has(1) && salves.has(2) && [...salves].every(n => n <= 2), 'salves de 1 ou 2 rebonds : ' + [...salves]);
});

test('marque de foudre : la purification la retire', () => {
  const r = combat([C('A', 1, SOLIDE, { ultime: { type: 'marque_foudre', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE, { passif: { type: 'purification', every: 1 } })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'foudre' && e.n === 1), 'posée');
  assert.ok(r.journal.some(e => /marque de foudre dissipé/.test(e.txt || '')), 'purifiée');
});

test('dégâts doublés : ils se cumulent (×2, puis ×4), chacun avec sa durée', () => {
  const r = combat([C('A', 10, SOLIDE), MAG('Rituel', { briques: [{ type: 'double_degats', tours: 3 }, { type: 'double_degats', tours: 1 }] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 5, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.txt === 'A double ses dégâts'), '×2');
  assert.ok(r.journal.some(e => e.txt === 'A double encore ses dégâts (×4)'), '×4');
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.deepEqual(coups.slice(0, 4), [40, 20, 20, 10], '×4 un tour, puis ×2 jusqu\'au 3e, puis normal');
});

test('embrasement : 2 tours, ATQ +30 %, chaque coup brûle (niveau I qui se cumule), la carte se calcine de 10 % de ses PV max par tour', () => {
  const r = combat([C('A', 10, 1000, { ultime: { type: 'embrasement', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'embrasement' && /^A s'embrase : ATQ \+30 %/.test(e.txt || '')), 'embrasé');
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.deepEqual(coups.slice(0, 3), [13, 13, 10], '10 + 30 % pendant 2 tours, puis normal');
  const brulures = lignes(r, e => e.k === 'brulure' && e.c === 1).map(e => e.n);
  assert.deepEqual(brulures.slice(0, 2), [1, 2], 'brûlure I à chaque coup, qui se cumule');
  const calc = lignes(r, e => e.t === 'stat' && e.c === 0 && /calcination/.test(e.txt || '')).map(e => e.txt);
  assert.deepEqual(calc, ['PV max de A −100 (calcination)', 'PV max de A −90 (calcination)'], '10 % des PV max à chacun de ses 2 tours');
  assert.ok(r.journal.some(e => e.txt === "L'embrasement de A s'éteint"), 'éteint');
});

test("embrasement : la glace l'éteint (et s'use), l'eau l'éteint avec une vaporisation (faiblesse)", () => {
  const A = () => C('A', 10, 1000, { ultime: { type: 'embrasement', apres_tours: 1, utilisations: 1 } });
  const glace = combat([A()], [C('B', 1, SOLIDE, { passif: { type: 'gel', chance: 100, tours: 2 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(glace.journal.some(e => e.txt === "La glace éteint l'embrasement de A !"), 'glace');
  const eau = combat([A()], [C('B', 1, SOLIDE, { passif: { type: 'contamination', chance: 100, tours: 2 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(eau.journal.some(e => e.txt === "L'eau éteint l'embrasement de A !"), 'eau');
  assert.ok(eau.journal.some(e => /VAPORISATION .*l'embrasement part en vapeur/.test(e.txt || '')), 'vaporisation');
  assert.ok(eau.journal.some(e => e.k === 'faiblesse' && e.c === 0), 'faiblesse');
});

// ================= Compétences d'octobre 2026 =================
test('embrasement en magie, et une carte déjà contaminée : l\'eau l\'éteint tout de suite', () => {
  const r = combat([C('A', 10, 1000), MAG('Feu', { type: 'embrasement' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'embrasement' && /s'embrase/.test(e.txt || '')), 'magie');
  const eau = combat([C('A', 10, 1000, { ultime: { type: 'embrasement', apres_tours: 2, utilisations: 1 } })], [C('B', 1, SOLIDE, { passif: { type: 'contamination', chance: 100, tours: 5 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  const i = eau.journal.findIndex(e => /s'embrase/.test(e.txt || ''));
  assert.equal(eau.journal[i + 1].txt, "L'eau éteint l'embrasement de A !", 'éteint aussitôt');
});

test('fureur incandescente : +5 % d\'ATQ par perte de PV (50 % au plus), un soin en retire un', () => {
  const r = combat([C('A', 20, 1000, { passif: { type: 'fureur_incandescente' } })], [C('B', 5, SOLIDE)], { regles: { maxTours: 30, maxProlong: 0 } });
  const f = lignes(r, e => e.k === 'fureur').map(e => e.n);
  assert.deepEqual(f.slice(0, 3), [5, 10, 15]);
  assert.equal(Math.max(...f), 50, 'plafond');
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1 && /^B subit \d+ dégâts$/.test(e.txt || '')).map(e => e.n);
  assert.deepEqual(coups.slice(0, 3), [21, 22, 23], '20 +5 %, +10 %, +15 %');
  const s = combat([C('A', 20, 1000, { passif: { briques: [{ type: 'fureur_incandescente' }, { type: 'soin_tour', val: 1 }] } })], [C('B', 5, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(s.journal.some(e => /^La fureur de A (retombe|s'apaise)/.test(e.txt || '')), 'le soin en retire un');
});

test('sangsue toxique : chaque tic de poison de l\'adversaire soigne 20 / 35 / 50 % selon le niveau', () => {
  const r = combat([C('A', 10, 1000, { passif: { briques: [{ type: 'sangsue_toxique' }, { type: 'poison', chance: 100, niveau: 2, tours: 3 }] } })], [C('B', 50, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.k === 'sangsue_soin');
  assert.ok(i > 0, 'aspire');
  assert.equal(r.journal[i].txt, 'Sangsue toxique : A aspire 35 % du poison de B');
  assert.equal(r.journal[i + 1].txt, 'A récupère 3 PV', '35 % de 8');
});

test('injection virulente : pose un poison I, le monte d\'un niveau, puis au III fait 50 % des dégâts restants', () => {
  const inj = { type: 'injection_virulente' };
  const r = combat([C('A', 1, 1000), MAG('Venin', { briques: [inj, inj, inj, inj] })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.deepEqual(lignes(r, e => e.k === 'poison' && e.t === 'statut').map(e => e.n), [1, 2, 3]);
  const d = lignes(r, e => e.t === 'degats' && /venin explose/.test(e.txt || ''));
  assert.equal(d.length, 1);
  assert.equal(d[0].n, 21, '50 % de 14 × 3 tours');
});

test('surcharge : s\'électrocute (10 % des PV max), ATQ −40 %, la foudre à chaque coup, 2 tours', () => {
  const r = combat([C('A', 10, 1000, { ultime: { type: 'surcharge', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.txt === "A s'électrocute (surcharge) : 100 dégâts"), 'auto-électrocution');
  assert.ok(lignes(r, e => e.k === 'foudre' && e.c === 1).length >= 2, 'foudre à chaque coup');
  assert.ok(r.journal.some(e => e.txt === 'La surcharge de A retombe'), 'fin');
  let max = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = combat([C('A', 10, 1000, { ultime: { type: 'surcharge', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0 } });
    let n = 0; g.journal.forEach(e => { if (e.t === 'attaque' && / attaque$/.test(e.txt || '')) n = 0; if (e.t === 'degats' && e.c === 1 && /^B subit/.test(e.txt || '')) max = Math.max(max, ++n); });
  }
  assert.equal(max, 3, 'enchaîne jusqu\'à 3 coups, pas plus');
});

test('accumulateur : 3 marques de foudre posées, la prochaine attaque fait +50 %', () => {
  const r = combat([C('A', 10, 1000, { passif: { briques: [{ type: 'accumulateur' }, { type: 'foudre', chance: 100 }] } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.ok(r.journal.some(e => /^L'accumulateur de A est plein \(3\/3\)/.test(e.txt || '')), 'plein');
  const i = r.journal.findIndex(e => e.k === 'decharge');
  const coup = r.journal.slice(i).find(e => e.t === 'degats' && e.c === 1);
  assert.equal(coup.n, 21, '(10 + 50 %) puis la marque I (+40 %)');
});

test('étreinte maudite : chaque attaque du maudit lui retire 1 ATQ par malédiction ; brisure de volonté : 2 × l\'ATQ perdue', () => {
  const r = combat([C('A', 1, 1000, { passif: { briques: [{ type: 'etreinte_maudite' }, { type: 'malediction', chance: 100, tours: 3 }] }, ultime: { type: 'brisure_volonte', apres_tours: 4, utilisations: 1 } })], [C('B', 20, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.deepEqual(lignes(r, e => /étreinte maudite/.test(e.txt || '')).map(e => e.d).slice(0, 3), [-1, -2, -3]);
  assert.ok(r.journal.some(e => e.txt === 'BRISURE DE VOLONTÉ ! B a perdu 15 ATQ aux malédictions : A le brise (30 dégâts)'));
});

test('verrouillage total : les 3 prochains coups sont des headshots ; visée maintenue peut garder la cible', () => {
  const r = combat([C('A', 10, 1000, { ultime: { type: 'verrouillage_total', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'headshot').length, 3);
  let gardee = false;
  for (let seed = 1; seed <= 20 && !gardee; seed++) {
    const g = combat([C('A', 10, 1000, { passif: { type: 'visee_maintenue' }, ultime: { type: 'verrouillage_total', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 10, maxProlong: 0 } });
    gardee = g.journal.some(e => e.k === 'visee') && lignes(g, e => e.k === 'headshot').length > 3;
  }
  assert.ok(gardee, 'au moins une fois gardée');
});

test('étreinte maudite donnée par une magie : agit comme le passif', () => {
  const r = combat([C('A', 1, 1000, { passif: { type: 'malediction', chance: 100, tours: 3 } }), MAG('Étreinte', { type: 'etreinte_maudite' })], [C('B', 20, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.k === 'etreinte'), 'donnée');
  assert.deepEqual(lignes(r, e => /étreinte maudite\)/.test(e.txt || '')).map(e => e.d).slice(0, 2), [-1, -2]);
});

test('évite la mort par un piège, contré par une salve de missiles (adv_piege) : les missiles frappent la carte restée à 1 PV', () => {
  const salve = PIE('Salve', { type: 'adv_piege' }, { type: 'missiles', val: 4, bonus: 5, conso: 100, frappes: 4, mstatut: 'aucun' });
  const gardien = PIE('Gardien', { type: 'proprio_meurt' }, { type: 'mort_evitee', cond: 'aucune' });
  for (const seed of [1, 2, 3, 4]) {
    const r = combat([C('a', 50, SOLIDE), salve], [C('b', 1, 30), gardien], { seed });
    // la frappe mortelle laisse b à 1 PV le temps que son piège se joue : le 1er missile l'achève
    assert.equal(r.gagnant, 0, 'b meurt sous les missiles');
    assert.equal(r.journal.filter(e => e.t === 'protege').length, 0, 'b ne survit pas');
    assert.equal(r.journal.filter(e => e.t === 'missile').length, 1, 'un seul missile suffit');
    const coup = r.journal.find(e => e.t === 'degats' && e.c === 1);
    assert.match(coup.txt, /subit 29 dégâts/, 'la frappe mortelle laisse b à 1 PV');
  }
});

// Relais : une salve de missiles venue d'un piège (adv_piege) achève une carte en plein milieu de sa séquence
// (coup de poison, fin de tour) ; le suivant entre tout de suite. La carte sortie ne reçoit plus rien :
// avant, la suite de sa séquence cherchait son adversaire alors qu'elle n'était plus en jeu, et le combat plantait.
test('relais : une carte achevée en plein tour par une salve laisse sa place sans planter le combat', () => {
  const MT001 = PIE('MT-001', { type: 'adv_piege' }, { type: 'missiles', val: 4, bonus: 5, conso: 100, frappes: 4, mstatut: 'aucun' });
  const cas = [
    {
      seed: 104,
      a: [
        C("L'Horreur Mowgli", 22, 55, { passif: { briques: [{ u: 'pct', type: 'fatigue', chance: 65, fatval: 10, fattours: 2 }, { val: 5, type: 'malediction', tours: 3, chance: 65 }] } }),
        C('Serpent', 11, 45, { passif: { type: 'poison', tours: 2, chance: 100, niveau: 1 } }),
        MAG('fleche poison', { type: 'atk_poison', tours: 2, chance: 75, degtour: 3 }),
        MAG('MarsupiRAGE', { u: 'pts', type: 'rage', ragev: 4, fatval: 2, fattours: 2, ragetours: 6 }),
        MT001,
        PIE('Deuxieme chance', { type: 'proprio_meurt' }, { cond: 'aucune', type: 'mort_evitee', seuil: null }),
      ],
      b: [
        C("L'Arkat Zombie", 32, 123, { passif: { u: 'pct', val: 50, type: 'reduc_degats', chance: 33 } }),
        C('Raidraw Le Bonk', 37, 92, { passif: { type: 'etourdir', tours: null, chance: 35, essais: null } }),
        MAG('Coeur de golem de glace', { type: 'solidification', tours: 4, chance: 70 }),
        PIE('Rituel demoniaque', { type: 'proprio_pv_sous', seuilpv: 20 }, { type: 'double_degats', tours: 1 }),
      ],
    },
    {
      seed: 378,
      a: [
        C('Trio chasseurs', 19, 70, { passif: { briques: [{ type: 'saignement', pctpv: 7, tours: 1, chance: 55, reducsoin: 40 }, { type: 'multi_frappe', chance: 50, frappes: 3 }] } }),
        MAG('Souffle élementaire', { val: 3, sval: 5, type: 'souffle', remax: 5, tours: 2, chance: 50, statut: 'aleatoire', rechance: 80, reducsoin: null }),
        MT001,
      ],
      b: [
        C('CT-001', 22, 75, { ultime: { val: 25, sval: null, type: 'missiles', bonus: 10, conso: 65, recul: 10, tours: null, chance: null, frappes: 1, mstatut: 'aucun', apres_tours: 2, delai_tours: 1, utilisations: 0 } }),
        C('Araignée Humanoide', 15, 78, { passif: { briques: [{ max: 3, type: 'enchainement', chance: 45 }, { val: 3, type: 'malediction', tours: 2, chance: 40 }] } }),
        PIE('Ambuscade de loups', { type: 'proprio_pv_sous', seuilpv: 10 }, { val: 16, type: 'degats' }),
      ],
    },
  ];
  for (const { seed, a, b } of cas) {
    const r = relais(a, b, { seed });
    assert.ok(entrees(r).length > 0, 'un combattant est bien entré en relais');
    assert.ok(r.gagnant === 0 || r.gagnant === 1 || r.gagnant === null, 'le combat va au bout');
  }
});

// ================= Forge (novembre 2026) =================
test('forge : améliore une carte du forgeur (combattant, magie ou piège), 3 forges max par carte', () => {
  const r = combat([C('A', 10, 1000, { passif: { type: 'forge', tours: 1 } }), MAG('Rage', { type: 'atq_mod', cible: 'soi', val: 10, u: 'pts' }), PIE('Piège', { type: 'adv_pv_bas', seuilpv: 1 }, { type: 'poison_effet', ciblem: 'adversaire', niveau: 1, tours: 2, chance: 50 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  const f = lignes(r, e => e.k === 'forge');
  assert.equal(f.length, 9, '3 cartes × 3 forges');
  ['fighter', 'magic', 'trap'].forEach(s => assert.deepEqual(f.filter(e => e.s === s).map(e => e.n), [1, 2, 3], s));
  assert.ok(f.every(e => e.d > 0), 'une forge augmente toujours');
  assert.ok(r.journal.some(e => e.k === 'forge_vide'), 'tout est forgé au max : plus rien à forger');
});

test('forge : une magie qui a déjà agi ne grandit que par ses changements d\'ATQ / PV, appliqués tout de suite', () => {
  const r = combat([C('A', 10, 1000, { passif: { type: 'forge', tours: 1 } }), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 20, u: 'pts' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  lignes(r, e => e.k === 'forge' && e.s === 'magic').forEach(e => assert.equal(e.f, 'val'));
  const i = r.journal.findIndex(e => e.k === 'forge' && e.s === 'magic');
  assert.ok(i >= 0);
  const forge = r.journal[i];
  const suite = r.journal[i + 1];
  assert.equal(suite.k, 'mod');
  assert.equal(suite.d, forge.d, "l'ATQ en plus est donnée tout de suite");
});

test('forge : un piège épuisé ne se forge pas ; un piège peut gagner un déclenchement', () => {
  let plus = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = combat([C('A', 10, 1000, { passif: { type: 'forge', tours: 1 } }), PIE('Piège', { type: 'adv_pv_bas', seuilpv: 1 }, { type: 'degats', val: 5 })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 6, maxProlong: 0 } });
    plus += lignes(r, e => e.k === 'forge' && e.f === 'declenchements').length;
    assert.ok(lignes(r, e => e.k === 'forge' && e.f === 'declenchements').length <= 1, 'une fois par piège');
  }
  assert.ok(plus > 0, 'déjà vu en 40 combats');
});

test('forge de création : avec les cartes du jeu (regles.forgeCartes), elle forge une magie ou un piège existant, avec son image', () => {
  const cartes = [
    { id: 1, nom: 'Armure', type: 'magie', image: 'armure.webp', effet: { type: 'atq_mod', cible: 'soi', val: 5 } },
    { id: 2, nom: 'Drain', type: 'piege', image: 'drain.webp', effet: { condition: { type: 'adv_attaque' }, effet: { type: 'degats', val: 3 }, declenchements: 1 } },
  ];
  // une chance sur trois de forger un équipement (décembre 2026) : le combat où elle forge une carte
  let r, l = [];
  for (let seed = 1; seed <= 20 && !l.length; seed++) {
    r = combat([C('A', 10, 1000, { passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0, forgeCartes: cartes } });
    l = lignes(r, e => e.k === 'forge_creation');
  }
  assert.ok(l.length > 0);
  for (const e of l) {
    const carte = cartes.find(k => k.nom === e.carte);
    assert.ok(carte, 'une carte existante');
    assert.equal(e.img, carte.image);
    assert.equal(e.s, carte.type);
  }
  const magie = l.find(e => e.s === 'magie');
  if (magie) assert.ok(lignes(r, e => e.t === 'magie' && e.carte === 'Armure').length > 0, 'la magie forgée est jouée');
});

test('forge de création : une nouvelle magie ou un nouveau piège, la carte épuisée en priorité', () => {
  const r = combat([C('A', 10, 1000, { ultime: { type: 'forge_creation', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const l = lignes(r, e => e.k === 'forge_creation');
  assert.equal(l.length, 1);
  assert.equal(l[0].r, 0, 'aucune carte remplacée : A n\'avait ni magie ni piège');
  const p = combat([C('A', 10, 1000, { ultime: { type: 'forge_creation', apres_tours: 1, utilisations: 1 } }), MAG('Force', { type: 'atq_mod', cible: 'soi', val: 20, u: 'pts' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(p, e => e.k === 'forge_creation')[0].s, 'piege', 'la magie agit encore : il forge un piège');
});

test('forge : la carte en base n\'est jamais modifiée (combats suivants intacts)', () => {
  const mag = MAG('Force', { type: 'atq_mod', cible: 'soi', val: 20, u: 'pts' });
  const fighter = C('A', 10, 1000, { passif: { briques: [{ type: 'forge', tours: 1 }, { type: 'poison', chance: 30, niveau: 1, tours: 2 }] } });
  const avant = JSON.stringify([mag, fighter]);
  for (let seed = 1; seed <= 10; seed++) combat([fighter, mag], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(JSON.stringify([mag, fighter]), avant);
});

// ================= Arme vivante et reconstruction (novembre 2026) =================
const ARME = { type: 'arme_vivante' };

test('arme vivante : insensible au saignement, au poison, au gel et à la foudre', () => {
  const statuts = { briques: [{ type: 'poison', chance: 100, niveau: 1, tours: 3 }, { type: 'saignement', chance: 100, niveau: 1, tours: 3 }, GEL(), { type: 'foudre', chance: 100 }] };
  const r = combat([C('A', 5, SOLIDE, { passif: statuts })], [C('Arme', 1, SOLIDE, { passif: ARME })], { regles: { maxTours: 6, maxProlong: 0 } });
  const immun = new Set(lignes(r, e => e.k === 'arme_immunite' && e.c === 1).map(e => e.s));
  assert.deepEqual([...immun].sort(), ['bleed', 'frost', 'lightning', 'poison']);
  assert.ok(!r.journal.some(e => e.t === 'degats' && e.c === 1 && ['poison', 'saignement'].includes(e.k)), 'aucun dégât de statut');
});

test('arme vivante : la brûlure la forge (une forge par brûlure posée), 6 forges max, double forge possible', () => {
  let doubles = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = combat([C('Feu', 5, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 3 } })], [C('Arme', 1, SOLIDE, { passif: ARME })], { seed, regles: { maxTours: 20, maxProlong: 0 } });
    assert.ok(!r.journal.some(e => e.t === 'degats' && e.c === 1 && ['brulure', 'brûlure'].includes(e.k)), 'la brûlure ne fait pas de dégâts');
    const f = lignes(r, e => e.k === 'forge' && e.c === 1);
    assert.deepEqual(f.map(e => e.n), [1, 2, 3, 4, 5, 6], seed + ' : jusqu\'à 6 forges');
    assert.ok(f.every(e => e.m === 6 && e.s === 'fighter'));
    assert.ok(lignes(r, e => e.k === 'arme_feu' && e.f === 0).length > 0, 'forgée au max : le feu ne fait plus rien');
    doubles += f.filter(e => /^DOUBLE FORGE/.test(e.txt)).length;
  }
  assert.ok(doubles > 0, 'double forge déjà vue en 20 combats');
});

test('reconstruction : 65 % puis −15 points (5 % min), PV 70 % puis −10 points (20 % min)', () => {
  let vues = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = combat([C('A', 1000, SOLIDE)], [C('B', 1, 100, { passif: { type: 'reconstruction' } })], { seed, regles: { maxTours: 60, maxProlong: 0 } });
    let k = 0;
    for (const e of r.journal) {
      if (e.t === 'reanim') {
        assert.equal(+/\((\d+) %\)/.exec(e.txt)[1], Math.max(20, 70 - 10 * k), seed + ' : PV de la reconstruction ' + (k + 1));
        k++;
      } else if (e.k === 'reconstruction_ratee') {
        assert.equal(e.n, Math.max(5, 65 - 15 * k), seed + ' : chance après ' + k + ' reconstructions');
      }
    }
    assert.equal(lignes(r, e => e.k === 'reconstruction_ratee').length, 1, 'le combat finit sur une reconstruction ratée');
    vues = Math.max(vues, k);
  }
  assert.ok(vues >= 3, 'plusieurs reconstructions de suite déjà vues');
});

test('reconstruction en magie : tant que la magie est en jeu ; en ultime : jusqu\'à la fin du combat', () => {
  const tue = (deckB, seed) => combat([C('A', 1000, SOLIDE)], deckB, { seed, regles: { maxTours: 60, maxProlong: 0 } });
  let magie = 0, ultime = 0;
  for (let seed = 1; seed <= 30; seed++) {
    magie += lignes(tue([C('B', 1, 100), MAG('Atelier', { type: 'reconstruction' })], seed), e => e.t === 'reanim').length;
    ultime += lignes(tue([C('B', 1, 100, { ultime: { type: 'reconstruction', apres_tours: 1 } })], seed), e => e.t === 'reanim').length;
    // the magic cancelled at once: no reconstruction
    const annulee = combat([C('A', 1000, SOLIDE), MAG('Annule', { type: 'annule_magies' })], [C('B', 1, 100), MAG('Atelier', { type: 'reconstruction' })], { seed, regles: { maxTours: 60, maxProlong: 0 } });
    if (lignes(annulee, e => /annulée/.test(e.txt || '')).length) assert.equal(lignes(annulee, e => e.t === 'reanim' && e.c === 1).length, 0, seed + ' : magie annulée, pas de reconstruction');
  }
  assert.ok(magie > 0, 'la magie reconstruit');
  assert.ok(ultime > 0, "l'ultime reconstruit");
});

// ================= Fauche et tir laser (novembre 2026) =================
test('fauche : bonus selon les PV manquants de la cible (rien sur une cible pleine de vie)', () => {
  const r = combat([C('Faucheur', 10, SOLIDE, { passif: { type: 'fauche', chance: 100, pctmax: 100 } })], [C('B', 1, 100)], { regles: { maxTours: 8, maxProlong: 0 } });
  const f = lignes(r, e => e.k === 'fauche' && e.t === 'statut');
  assert.ok(f.length >= 3);
  assert.equal(f[0].p, 0, 'premier coup : cible pleine de vie');
  assert.equal(f[0].n, 0);
  assert.ok(f.slice(1).every((e, i) => e.p > f[i].p && e.n >= f[i].n), 'plus la cible est blessée, plus le bonus monte');
  assert.equal(f[1].n, Math.round(10 * f[1].p / 100), 'bonus = coup × % de PV manquants');
});

test('tir laser : bonus selon les PV restants de la cible (plein sur une cible pleine de vie)', () => {
  const r = combat([C('Tireur', 10, SOLIDE, { passif: { type: 'laser', chance: 100 } })], [C('B', 1, 100)], { regles: { maxTours: 8, maxProlong: 0 } });
  const f = lignes(r, e => e.k === 'laser' && e.t === 'statut');
  assert.ok(f.length >= 3);
  assert.equal(f[0].p, 100);
  assert.equal(f[0].n, 10, 'cible pleine de vie : +100 % (pctmax 100 par défaut)');
  assert.ok(f.slice(1).every((e, i) => e.p < f[i].p), 'moins de PV, moins de bonus');
});

test('fauche et tir laser en effet : un coup à part avec le bonus', () => {
  const r = combat([C('A', 10, SOLIDE), MAG('Canon', { type: 'laser', pctatq: 100 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  const tir = lignes(r, e => e.t === 'degats' && e.k === 'laser');
  assert.equal(tir.length, 1);
  assert.equal(tir[0].n, 20, 'ATQ 10 + 100 % sur une cible pleine de vie');
  const f = combat([C('A', 10, SOLIDE), MAG('Faux', { type: 'fauche', pctatq: 200 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.equal(lignes(f, e => e.t === 'degats' && e.k === 'fauche')[0].n, 20, '200 % de l\'ATQ, aucun bonus sur une cible pleine de vie');
});

test('fauche : donnée à l\'attaque de base par une magie (atk_fauche)', () => {
  const r = combat([C('A', 10, SOLIDE), MAG('Lame', { type: 'atk_fauche', chance: 100 })], [C('B', 1, 100)], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'fauche' && e.t === 'statut' && e.n > 0).length > 0);
});

// ================= Orage, événement de combat (novembre 2026) =================
test('orage : à chaque tour, un éclair peut frapper un des deux combattants (18 dégâts + marque de foudre)', () => {
  const r = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, orage: { chance: 100, degats: 18 } } });
  assert.equal(r.journal[0].orage, 1, 'le début du combat annonce l\'orage');
  const frappes = lignes(r, e => e.t === 'statut' && e.k === 'orage');
  assert.equal(frappes.length, 8, 'un éclair à chaque tour (4 rounds × 2 cartes)');
  const degats = lignes(r, e => e.t === 'degats' && e.k === 'orage');
  assert.ok(degats.length === 8 && degats.every(e => e.n === 18));
  assert.ok(r.journal.some(e => e.k === 'foudre'), 'la marque de foudre est posée');
});

test('orage : l\'éclair ne déclenche rien (ni esquive, ni évite la mort, ni réanimation) et peut tuer', () => {
  const protege = { briques: [{ type: 'esquive', chance: 100 }, { type: 'evite_mort' }, { type: 'reanimation', pctrev: 100 }] };
  const r = combat([C('A', 1, SOLIDE)], [C('B', 1, 10, { passif: protege })], { regles: { maxTours: 4, maxProlong: 0, orage: { chance: 100, degats: 18 } } });
  const frappeB = r.journal.findIndex(e => e.t === 'degats' && e.k === 'orage' && e.c === 1);
  assert.ok(frappeB >= 0, 'B est frappé');
  assert.equal(r.journal[frappeB].n, 10, 'il perd ses 10 PV');
  assert.ok(!r.journal.some(e => /évite la mort|esquive|réanimé/i.test(e.txt || '')), 'aucune protection ne joue');
  assert.equal(r.gagnant, 0, 'B meurt');
});

test('orage : désactivé (pas de regles.orage), aucun éclair', () => {
  const r = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(r.journal[0].orage, undefined);
  assert.ok(!r.journal.some(e => e.k === 'orage'));
});

// ================= Terrains (orage, essaim) =================

const ESSAIM = (chance, extra = {}) => ({ terrain: { tirage: [{ terrain: 'essaim', poids: 1 }], essaim: { chance, collection: 10, ...extra } } });

test('terrain : tiré au début du combat parmi les terrains pondérés, annoncé juste après le début', () => {
  const r = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0, ...ESSAIM(0) } });
  assert.equal(r.journal[1].t, 'terrain');
  assert.equal(r.journal[1].terrain, 'essaim');
  assert.equal(r.journal[1].cause, 'tirage');
  const aucun = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0, terrain: { tirage: [{ terrain: null, poids: 1 }] } } });
  assert.ok(!aucun.journal.some(e => e.t === 'terrain'), 'tirage « aucun terrain »');
});

test('terrain : sans poids, aucun tirage, le combat est inchangé', () => {
  const sans = combat([C('A', 3, 100)], [C('B', 4, 100)]);
  const vide = combat([C('A', 3, 100)], [C('B', 4, 100)], { regles: { terrain: { tirage: [{ terrain: 'orage', poids: 0 }] } } });
  assert.deepEqual(vide.journal.map(e => e.txt), sans.journal.map(e => e.txt));
});

test('essaim : le combattant qui joue peut être piqué (saignement), jamais un Xénoptera, qui frappe +10 %', () => {
  const r = combat([C('Mante', 20, SOLIDE, { collection_id: 10 })], [C('Loup', 20, SOLIDE, { collection_id: 1 })], { regles: { maxTours: 4, maxProlong: 0, ...ESSAIM(100) } });
  const piqures = lignes(r, e => e.k === 'essaim');
  assert.ok(piqures.length > 0);
  assert.ok(piqures.every(e => e.c === 1), 'seul le Loup est piqué');
  assert.ok(lignes(r, e => e.k === 'saignement' || /saigne/.test(e.txt)).length > 0);
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 1 && !e.k)[0].n, 22, 'la Mante frappe 20 + 10 %');
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 0 && !e.k)[0].n, 20);
});

test('orage (terrain) : des éclairs, et les cartes au passif foudre frappent +10 %', () => {
  const r = combat([C('Dragon', 20, SOLIDE, { passif: { type: 'foudre', chance: 0 } })], [C('B', 20, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, terrain: { tirage: [{ terrain: 'orage', poids: 1 }], orage: { chance: 100, degats: 18 } } } });
  assert.ok(lignes(r, e => e.t === 'statut' && e.k === 'orage').length > 0, 'les éclairs tombent');
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 1 && !e.k)[0].n, 22);
});

test('orage (terrain) : les cartes au passif foudre sont insensibles aux éclairs', () => {
  const r = combat([C('Dragon', 1, 100, { passif: { type: 'foudre', chance: 0 } })], [C('B', 1, 100)], { regles: { maxTours: 6, maxProlong: 0, terrain: { tirage: [{ terrain: 'orage', poids: 1 }], orage: { chance: 100, degats: 18 } } } });
  const eclairs = lignes(r, e => e.t === 'statut' && e.k === 'orage');
  assert.ok(eclairs.some(e => e.c === 0 && /ne lui fait rien/.test(e.txt)), 'un éclair tombe sur la carte de foudre, sans effet');
  assert.ok(!lignes(r, e => e.t === 'degats' && e.c === 0 && e.k === 'orage').length, 'la carte de foudre ne perd rien');
  assert.ok(lignes(r, e => e.t === 'degats' && e.c === 1 && e.k === 'orage').length > 0, "l'autre carte est frappée");
});

const TERRAIN = (t, reglage = {}) => ({ terrain: { tirage: [{ terrain: t, poids: 1 }], [t]: reglage } });

test('forêt enchantée : chaque combattant se soigne de 3 % de ses PV max à son tour, une carte Basique de 6 %', () => {
  const r = combat([C('Basique', 1, 100)], [C('Loup', 30, 100, { collection_id: 1 })], { regles: { maxTours: 3, maxProlong: 0, ...TERRAIN('foret') } });
  const soins = lignes(r, e => e.t === 'soin');
  assert.ok(soins.some(e => e.c === 0 && e.n === 6), 'la carte Basique récupère 6');
  assert.ok(lignes(r, e => e.k === 'foret').length > 0);
});

test('lune de sang : le combattant qui joue peut être maudit, jamais une carte Horreurs & Chasseurs (qui frappe +10 %)', () => {
  const r = combat([C('Chasseur', 20, SOLIDE, { collection_id: 1 })], [C('B', 20, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, ...TERRAIN('lune', { chance: 100 }) } });
  const maudits = lignes(r, e => e.k === 'lune');
  assert.ok(maudits.length > 0 && maudits.every(e => e.c === 1));
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 1 && !e.k)[0].n, 22);
});

test('jardin de sakura : esquive +10 pour tous, +20 pour une carte Nihon Densetsu', () => {
  const N = 40;
  let esqA = 0, esqB = 0;
  for (let seed = 1; seed <= N; seed++) {
    const r = combat([C('Samouraï', 1, SOLIDE, { collection_id: 7 })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 10, maxProlong: 0, ...TERRAIN('sakura', { esquive: 0, bonus: 100 }) } });
    esqA += lignes(r, e => e.t === 'esquive' && e.c === 0).length;
    esqB += lignes(r, e => e.t === 'esquive' && e.c === 1).length;
  }
  assert.ok(esqA > N * 10 * 0.6 && esqA < N * 10 * 0.9, 'la carte Nihon esquive environ 75 % (bonus 100, plafond d\'esquive 75)');
  assert.equal(esqB, 0);
});

test('cathédrale de programmation : une programmation (la première passive), plus souvent pour une carte Mécanique', () => {
  const r = combat([C('Robot', 1, SOLIDE, { collection_id: 8 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0, ...TERRAIN('cathedrale', { chance: 0, bonus: 100 }) } });
  assert.ok(lignes(r, e => e.k === 'cathedrale' && e.c === 0).length > 0);
  assert.ok(!lignes(r, e => e.k === 'cathedrale' && e.c === 1).length, 'chance 0 pour les autres');
});

test('grimoire ouvert : un effet au hasard, plus souvent pour une carte de la Bibliothèque', () => {
  const r = combat([C('Auteur', 1, SOLIDE, { collection_id: 11 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0, ...TERRAIN('grimoire', { chance: 0, bonus: 100 }) } });
  assert.ok(lignes(r, e => e.k === 'grimoire' && e.c === 0).length > 0);
  assert.ok(!lignes(r, e => e.k === 'grimoire' && e.c === 1).length);
});

test('grand théâtre : un fil tombe des cintres sur le combattant qui joue (sans tirage de contrôle), jamais sur une marionnette, dont les fils contrôlent plus facilement', () => {
  const r = combat([C('Marionnette', 1, SOLIDE, { collection_id: 14 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0, ...TERRAIN('theatre', { chance: 100 }) } });
  const fils = lignes(r, e => e.k === 'theatre');
  assert.ok(fils.length >= 3 && fils.every(e => e.c === 1), 'seul B reçoit les fils du théâtre');
  assert.ok(!lignes(r, e => e.t === 'controle').length, 'les fils du théâtre seuls ne prennent pas le contrôle');
});

test('fournaise de Ferrum : une braise brûle le combattant qui joue ; une carte de Ferrum n\'est jamais brûlée, la forge l\'améliore à la place', () => {
  const r = combat([C('Lame', 1, SOLIDE, { collection_id: 15 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0, ...TERRAIN('fournaise', { chance: 100, bonus: 100 }) } });
  const braises = lignes(r, e => e.k === 'fournaise' && !e.f);
  const forges = lignes(r, e => e.k === 'fournaise' && e.f === 1);
  assert.ok(braises.length >= 3 && braises.every(e => e.c === 1), 'seul B reçoit les braises');
  assert.ok(forges.length >= 3 && forges.every(e => e.c === 0), 'la forge travaille pour la carte de Ferrum');
  assert.ok(lignes(r, e => e.k === 'forge' && e.c === 0).length > 0, 'la carte de Ferrum est forgée');
  assert.ok(r.journal.some(e => /brûl/i.test(e.txt) && /B/.test(e.txt) && e.t === 'statut' && e.k !== 'fournaise'), 'B brûle');
  const rien = combat([C('Lame', 1, SOLIDE, { collection_id: 15 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0, ...TERRAIN('fournaise', { chance: 0, bonus: 0 }) } });
  assert.ok(!lignes(rien, e => e.k === 'fournaise').length, 'sans chance, la fournaise ne fait rien');
});

test('invocation de terrain : une magie, un passif (en entrant en jeu), un ultime ou un piège le changent jusqu\'à la fin', () => {
  const magie = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'terrain', terrain: 'orage' })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0, ...ESSAIM(0) } });
  const t = lignes(magie, e => e.t === 'terrain');
  assert.deepEqual(t.map(e => [e.terrain, e.cause]), [['essaim', 'tirage'], ['orage', 'effet']]);
  const passif = combat([C('Ruche', 1, SOLIDE, { passif: { type: 'terrain', terrain: 'essaim' } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.deepEqual(lignes(passif, e => e.t === 'terrain').map(e => [e.terrain, e.cause, e.c]), [['essaim', 'passif', 0]]);
  const ultime = combat([C('A', 1, SOLIDE, { ultime: { type: 'terrain', terrain: 'essaim', apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.ok(lignes(ultime, e => e.t === 'terrain' && e.terrain === 'essaim' && e.cause === 'effet').length === 1);
  const piege = combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE), PIE('Nid', { type: 'adv_attaque' }, { type: 'terrain', terrain: 'essaim' })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(piege, e => e.t === 'terrain' && e.terrain === 'essaim').length === 1);
});

// ================= Fils et contrôle (marionnette) =================
const FILS = { type: 'fils', chance: 100, nbfils: 5, pctctrl: 100 };

test('fils : au seuil de 5 fils, le marionnettiste prend le contrôle, l\'adversaire envoie un autre combattant', () => {
  const r = combat([C('Marionnettiste', 5, 50, { passif: FILS })], [C('B1', 3, 200), C('B2', 4, 300)], { regles: { maxTours: 6, maxProlong: 0 } });
  const pose = lignes(r, e => e.k === 'fils');
  assert.ok(pose.length >= 1);
  assert.equal(pose[0].n, 5, '5 fils posés');
  assert.equal(pose[0].of, 5, 'seuil de 5');
  const ctrl = lignes(r, e => e.t === 'controle');
  assert.equal(ctrl.length, 1, 'un seul contrôle à la fois');
  const c = ctrl[0];
  assert.equal(c.c, 0, 'le camp du marionnettiste');
  assert.equal(c.from, 1);
  const marionnette = pose[0].c === 1 ? r.journal[0].joueurs[1].carte : null;
  assert.equal(c.joueurs[0].carte, marionnette, 'la marionnette combat dans le camp du marionnettiste');
  assert.equal(c.joueurs[0].pseudo, 'A', 'sous le nom du marionnettiste');
  assert.notEqual(c.joueurs[1].carte, marionnette, 'l\'adversaire a envoyé un autre combattant');
  assert.equal(c.pv[1], 200 + 300 - (marionnette === 'B1' ? 200 : 300) , 'le remplaçant arrive avec tous ses PV');
});

test('fils : le marionnettiste paie 10 % de ses PV max à chaque tour de son camp, sans jamais en mourir', () => {
  const r = combat([C('M', 5, 30, { passif: FILS })], [C('B1', 1, 200), C('B2', 1, 300)], { regles: { maxTours: 14, maxProlong: 0 } });
  const cout = lignes(r, e => e.k === 'fils_cout');
  assert.ok(cout.length >= 2);
  cout.forEach(e => assert.equal(e.n, 3, '10 % de 30 PV max'));
  cout.forEach(e => assert.ok(e.hp > 0, 'le coût ne tue jamais'));
  const fin = lignes(r, e => e.t === 'controle_fin');
  assert.equal(fin[0].raison, 'unpaid', 'il lâche les fils quand il ne peut plus payer');
  assert.ok(fin[0].pv[0] > 0 && fin[0].pv[0] <= 3, 'il revient sur le terrain avec ce qui lui reste');
  assert.equal(lignes(r, e => e.t === 'controle').length, 1, 'sans PV pour payer, plus de contrôle');
});

test('fils : la marionnette battue se brise, le marionnettiste revient affronter le remplaçant', () => {
  const r = combat([C('M', 5, 300, { passif: FILS })], [C('B1', 60, 400), C('B2', 1, 20)], { regles: { maxTours: 10, maxProlong: 0 } });
  const fin = lignes(r, e => e.t === 'controle_fin');
  assert.equal(fin.length, 1);
  assert.equal(fin[0].raison, 'defeated');
  assert.equal(fin[0].joueurs[0].carte, 'M', 'le marionnettiste est de retour');
  assert.ok(fin[0].pv[0] > 0);
  const apres = r.journal.slice(r.journal.indexOf(fin[0]) + 1);
  assert.ok(apres.some(e => e.t === 'tour' && e.c === 0), 'le combat continue : la marionnette brisée ne fait pas perdre son camp');
});

test('fils : pas de contrôle sans combattant à envoyer (les fils restent)', () => {
  const r = combat([C('M', 5, 300, { passif: FILS })], [C('B1', 1, 400)], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'controle').length, 0);
  assert.equal(lignes(r, e => e.k === 'fils').at(-1).n, 15, 'les fils s\'accumulent');
});

test('fils : en relais, la marionnette ne compte pas dans l\'équipe du marionnettiste et retourne dans la réserve avec ses PV', () => {
  const r = relais([C('M', 30, 40, { passif: FILS })], [C('B1', 1, 100), C('B2', 1, 50)], { seed: 2, regles: { equipe: 3 } });
  const ctrl = lignes(r, e => e.t === 'controle');
  assert.equal(ctrl.length, 1);
  const entree = lignes(r, e => e.t === 'relais');
  assert.equal(entree[0].n, 2, 'le remplaçant est le 2e combattant de B');
  const fin = lignes(r, e => e.t === 'controle_fin');
  assert.equal(fin[0].raison, 'unpaid');
  const retour = entree.find(e => e.joueurs[1].carte === ctrl[0].joueurs[0].carte);
  assert.ok(retour, 'la marionnette revient plus tard pour son joueur');
  assert.ok(retour.pv[1] < 50, 'avec les PV qu\'il lui restait');
});

test('fils : en magie (effet fils) et donnés à l\'attaque (atk_fils)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Toile', { type: 'fils', nbfils: 3, pctctrl: 0 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'fils')[0].n, 3);
  const a = combat([C('A', 1, SOLIDE), MAG('Fils', { type: 'atk_fils', chance: 100, nbfils: 2, pctctrl: 0 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.deepEqual(lignes(a, e => e.k === 'fils').map(e => e.n), [2, 4]);
});

// Échange, partage et copie de statuts (novembre 2026).
const ULT_STATUTS = (type) => ({ ultime: { type, apres_tours: 3, utilisations: 1 } });
const POISON_B = { passif: { type: 'poison', chance: 100, degtour: 2, tours: 99 } };
const ligneStatuts = r => r.journal.find(e => e.t === 'statut' && e.k === 'partage_statuts');
const poisonSur = (r, depuis, c) => r.journal.slice(depuis).some(e => e.t === 'degats' && e.k === 'poison' && e.c === c);

test('échange de statuts : les statuts négatifs passent à l\'adversaire, les siens à la carte', () => {
  const r = combat([C('A', 5, SOLIDE, ULT_STATUTS('echange_statuts'))], [C('B', 5, SOLIDE, POISON_B)], { regles: { maxTours: 4, maxProlong: 0 } });
  const l = ligneStatuts(r);
  assert.ok(l, 'la ligne de l\'échange');
  assert.equal(l.mode, 'swap');
  assert.deepEqual(l.given, ['poison']);
  assert.ok(poisonSur(r, r.journal.indexOf(l), 1), 'B subit le poison après l\'échange');
});

test('partage de statuts : l\'adversaire reçoit une copie, la carte garde les siens', () => {
  const r = combat([C('A', 5, SOLIDE, ULT_STATUTS('partage_statuts'))], [C('B', 5, SOLIDE, POISON_B)], { regles: { maxTours: 4, maxProlong: 0 } });
  const l = ligneStatuts(r);
  assert.equal(l.mode, 'share');
  assert.deepEqual(l.given, ['poison']);
  const i = r.journal.indexOf(l);
  assert.ok(poisonSur(r, i, 1), 'B est empoisonné');
  assert.ok(poisonSur(r, i, 0), 'A l\'est toujours');
});

test('copie de statuts : la carte copie les statuts positifs de l\'adversaire', () => {
  const r = combat([C('A', 5, SOLIDE, ULT_STATUTS('copie_statuts'))], [C('B', 5, SOLIDE), MAG('Miroir', { type: 'renvoi', val: 50, tours: 99 })], { regles: { maxTours: 4, maxProlong: 0 } });
  const l = ligneStatuts(r);
  assert.equal(l.mode, 'copy');
  assert.deepEqual(l.copied, ['renvoi']);
});

test('distorsion : les bonus de l\'adversaire se retournent (double dégâts → malédiction, renvoi affaibli)', () => {
  const r = combat([C('A', 5, SOLIDE, ULT_STATUTS('distorsion'))],
    [C('B', 5, SOLIDE), MAG('Furie', { type: 'double_degats', tours: 99 })], { regles: { maxTours: 4, maxProlong: 0 } });
  const l = r.journal.find(e => e.t === 'statut' && e.k === 'distorsion');
  assert.ok(l, 'la ligne de la distorsion');
  assert.deepEqual(l.turned, ['double']);
  assert.equal(l.loss, 50);
  assert.ok(r.journal.slice(r.journal.indexOf(l)).some(e => e.k === 'malediction' && e.c === 1), 'B est maudit');
});

// Gag (collection Toon, novembre 2026).
const GAG = (x = {}) => ({ type: 'gag', tours: 99, marteau: 0, tnt: 0, banane: 0, ...x });
const gagLignes = (r, k) => r.journal.filter(e => e.t === 'statut' && e.k === 'gag_' + k);

test('gag : le marteau frappe la carte piégée à la place de son attaque', () => {
  const r = combat([C('A', 5, SOLIDE), MAG('Farce', GAG({ marteau: 100, marteaupct: 50 }))], [C('B', 20, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(gagLignes(r, 'marteau').length >= 2, 'le marteau à chaque attaque');
  assert.ok(gagLignes(r, 'marteau').every(e => e.c === 1));
  assert.ok(r.journal.some(e => e.t === 'degats' && e.k === 'gag' && e.c === 1 && e.n === 10), '50 % de son ATQ');
  assert.equal(r.journal.filter(e => e.t === 'degats' && e.c === 0 && !e.k).length, 0, 'A ne prend aucun coup');
});

test('gag : la TNT remplace l\'ultime (dégâts bruts, ultime perdu)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Farce', GAG({ tnt: 100 }))], [C('B', 1, SOLIDE, { ultime: { type: 'degats', val: 50, apres_tours: 2, utilisations: 1 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(gagLignes(r, 'tnt').length, 1);
  assert.ok(r.journal.some(e => e.t === 'degats' && e.k === 'gag' && e.c === 1 && e.n === 15));
  assert.ok(!r.journal.some(e => e.t === 'degats' && e.c === 0 && e.n === 50), 'l\'ultime ne fait rien');
});

test('gag : la peau de banane, quand la carte piégée esquive', () => {
  const r = combat([C('A', 20, SOLIDE), MAG('Farce', GAG({ banane: 100, bananepct: 50 }))], [C('B', 1, SOLIDE, { passif: { type: 'esquive', chance: 100 } })], { regles: { maxTours: 2, maxProlong: 0, plafondEsquive: 100 } });
  assert.ok(gagLignes(r, 'banane').length >= 1);
  assert.ok(r.journal.some(e => e.t === 'degats' && e.k === 'gag' && e.c === 1 && e.n === 10), '50 % de l\'ATQ de l\'attaquant');
});

test('gag : posé à l\'attaque (passif)', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: { type: 'gag', chance: 100, tours: 5 } })], [C('B', 5, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(r.journal.some(e => e.t === 'statut' && e.k === 'gag' && e.c === 1), 'B est piégé');
});

test('croissance limitée : pv_tours et atq_tours s\'arrêtent après « fois » augmentations', () => {
  const r = combat([C('Colosse', 1, SOLIDE, { passif: { briques: [{ type: 'pv_tours', tours: 1, val: 10, fois: 2 }, { type: 'atq_tours', tours: 1, val: 1, fois: 3 }] } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const hausses = s => r.journal.filter(e => e.t === 'stat' && e.c === 0 && e.s === s && e.d > 0).length;
  assert.equal(hausses('PV max'), 2);
  assert.equal(hausses('ATQ'), 3);
  const libre = combat([C('Colosse', 1, SOLIDE, { passif: { type: 'pv_tours', tours: 1, val: 10 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(libre.journal.filter(e => e.t === 'stat' && e.c === 0 && e.d > 0).length, 6, 'sans « fois », à chaque tour');
});

// ================= Déclencheurs et modes (novembre 2026) =================
const SANS_PROLONG = { regles: { maxTours: 4, maxProlong: 0 } };
const txts = r => r.journal.map(e => e.txt);
const indexDe = (r, re) => r.journal.findIndex(e => re.test(e.txt));

test('piège premier_coup : se déclenche au premier coup du combat', () => {
  const r = combat([C('a', 5, SOLIDE), PIE('P', { type: 'premier_coup' }, { type: 'soin', val: 7 })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  const piege = indexDe(r, /Piège de A : P/);
  assert.ok(piege > 0);
  assert.equal(r.journal.slice(0, piege).filter(e => e.t === 'degats').length, 1);
});

test('piège adv_magie : se déclenche quand la magie adverse agit', () => {
  const r = combat([C('a', 5, SOLIDE), PIE('P', { type: 'adv_magie' }, { type: 'soin', val: 9 })], [C('b', 5, SOLIDE), MAG('M', { type: 'atq_mod', cible: 'soi', val: 2, u: 'pts' })], SANS_PROLONG);
  assert.ok(indexDe(r, /Piège de A : P/) > indexDe(r, /Magie de B : M/));
});

test('piège à compteur : se déclenche à la 3e fois que sa condition arrive', () => {
  const r = combat([C('a', 5, SOLIDE), PIE('P', { type: 'adv_attaque', coups: 1 }, { type: 'atq_mod', cible: 'soi', val: 3, u: 'pts' }, 1)], [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.equal(indexDe(r, /Piège de A/) > 0, true); // sans compteur : dès la 1re attaque
  const deck = [C('a', 5, SOLIDE), { type: 'piege', nom: 'P', effet: { condition: { type: 'adv_attaque', coups: 1 }, effet: { type: 'atq_mod', cible: 'soi', val: 3, u: 'pts' }, declenchements: 1, compte: 3 } }];
  const r3 = combat(deck, [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.deepEqual(auxAttaquesDeA(r3, e => /Piège de A/.test(e.txt)).length, 1);
  assert.deepEqual(lignes(r3, e => /se charge/.test(e.txt)).map(e => e.txt.match(/\((\d)\/3\)/)[1]), ['1', '2', '3']);
});

test('piège à retardement : se déclenche X tours du combat après sa condition', () => {
  const deck = [C('a', 5, SOLIDE), { type: 'piege', nom: 'P', effet: { condition: { type: 'adv_attaque', coups: 1 }, effet: { type: 'soin', val: 3 }, declenchements: 1, retard: 2 } }];
  const r = combat(deck, [C('b', 5, SOLIDE)], SANS_PROLONG);
  const amorce = indexDe(r, /s'enclenche/);
  const piege = indexDe(r, /Piège de A : P/);
  assert.ok(amorce > 0 && piege > amorce);
  const tours = r.journal.slice(amorce, piege).filter(e => e.t === 'tour').length;
  assert.equal(tours, 2);
});

test('piège à double condition « et » : attend les deux, dans n\'importe quel ordre ; réarmement ; chaîne vers la magie', () => {
  const deck = [C('a', 5, SOLIDE), MAG('M', { type: 'atq_mod', cible: 'soi', val: 1, u: 'pts' }),
    { type: 'piege', nom: 'P', effet: { condition: { type: 'tour_n', ntour: 2 }, condition2: { type: 'adv_attaque', coups: 2 }, logique: 'et', effet: { type: 'soin', val: 3 }, declenchements: 1, rearme: 2, enchaine: 'magie' } }];
  const r = combat(deck, [C('b', 5, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const piege = indexDe(r, /Piège de A : P/);
  // tour 2 passé, puis la 2e attaque de B (tour 3) : il se déclenche
  assert.equal(r.journal.slice(0, piege).filter(e => e.t === 'tour').length, 3);
  assert.ok(indexDe(r, /relance sa magie/) > piege);
  assert.ok(indexDe(r, /redevient actif/) > piege);
});

test('ultime tour_n, jauge, contre-ultime, 2e phase, désespoir', () => {
  const t = combat([C('a', 5, SOLIDE, { ultime: { type: 'soin', val: 20, udecl: 'tour_n', udx: 4, utilisations: 1 } })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  const ult = indexDe(t, /ULTIME de a/);
  assert.equal(t.journal.slice(0, ult).filter(e => e.t === 'tour').length, 4);

  const j = combat([C('a', 5, SOLIDE, { ultime: { type: 'atq_mod', cible: 'soi', val: 10, u: 'pts', jauge: 12, utilisations: 0 } })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.ok(indexDe(j, /jauge d'ultime de a est pleine/) > 0);
  assert.ok(indexDe(j, /ULTIME de a/) > indexDe(j, /jauge/));

  const k = combat([C('a', 5, SOLIDE, { ultime: { type: 'soin', val: 20, apres_tours: 1, utilisations: 0, phase2: { type: 'atq_mod', cible: 'soi', val: 4, u: 'pts' } } })],
    [C('b', 5, SOLIDE, { ultime: { type: 'soin', val: 1, udecl: 'contre', utilisations: 1 } })], SANS_PROLONG);
  assert.equal(lignes(k, e => /CONTRE-ULTIME de b/.test(e.txt)).length, 1);
  assert.ok(indexDe(k, /seconde phase/) > indexDe(k, /CONTRE-ULTIME/));

  const d = combat([C('a', 5, 100, { ultime: { type: 'atq_mod', cible: 'soi', val: 10, u: 'pts', udecl: 'pv_sous', udx: 80, desespoir: 100, utilisations: 1 } })], [C('b', 15, SOLIDE)], SANS_PROLONG);
  assert.ok(txts(d).includes('ATQ de a +13')); // 30 PV perdus sur 100 : +30 %
});

test('ultime serie : après X coups donnés de suite sans être touché', () => {
  const r = combat([C('a', 5, SOLIDE, { ultime: { type: 'atq_mod', cible: 'soi', val: 1, u: 'pts', udecl: 'serie', udx: 2, utilisations: 1 } })], [C('b', 0, SOLIDE)], SANS_PROLONG);
  assert.deepEqual(auxAttaquesDeA(r, e => /ULTIME de a/.test(e.txt)), [2]);
  const touche = combat([C('a', 5, SOLIDE, { ultime: { type: 'atq_mod', cible: 'soi', val: 1, u: 'pts', udecl: 'serie', udx: 2, utilisations: 1 } })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.equal(indexDe(touche, /ULTIME de a/), -1);
});

test('magies : attente d\'une condition, aura, parasite et sacrifice, pulsation, verrou', () => {
  const att = combat([C('a', 5, SOLIDE), MAG('M', { type: 'atq_mod', cible: 'soi', val: 2, u: 'pts', mdecl: { type: 'premier_coup' } })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.ok(indexDe(att, /La magie de A agit/) > indexDe(att, /a subit 5/));

  const aura = combat([C('a', 5, 100), MAG('M', { type: 'atq_mod', cible: 'soi', val: 10, u: 'pts', maura: 90 })], [C('b', 6, SOLIDE)], SANS_PROLONG);
  const eveil = indexDe(aura, /La magie de A agit/);
  assert.ok(eveil > 0 && aura.journal[eveil].pv[0] < 90);

  const para = combat([C('a', 5, 500), MAG('M', { type: 'atq_mod', cible: 'soi', val: -2, u: 'pts', mparasite: true, msacpv: 10 })], [C('b', 5, SOLIDE)], SANS_PROLONG);
  assert.ok(txts(para).includes('a sacrifie 50 PV pour sa magie'));
  assert.ok(txts(para).includes('ATQ de b -3')); // −2 × 1,5 (sacrifice), sur l'adversaire

  const v = combat([C('a', 5, SOLIDE), MAG('M', { type: 'atq_mod', cible: 'soi', val: 2, u: 'pts', mpulse: 1, mverrou: true })], [C('b', 5, SOLIDE), MAG('X', { type: 'annule_magies', tours: 0 })], SANS_PROLONG);
  assert.equal(lignes(v, e => /verrouillée/.test(e.txt)).length, 1);
  assert.equal(lignes(v, e => /pulse/.test(e.txt)).length, auxAttaquesDeA(v, e => e.t === 'attaque' && e.c === 0).length);
});

test('magie miroir : joue la magie adverse comme la sienne', () => {
  const r = combat([C('a', 5, SOLIDE), MAG('M', { type: 'miroir_magie' })], [C('b', 5, SOLIDE), MAG('X', { type: 'atq_mod', cible: 'soi', val: 7, u: 'pts' })], SANS_PROLONG);
  assert.ok(txts(r).includes('ATQ de a +7'));
});

test('relais : une magie qui suit le relais reste avec le combattant suivant', () => {
  const r = relais([C('a1', 30, 30), C('a2', 30, 30), MAG('M', { type: 'atq_mod', cible: 'soi', val: 5, u: 'pts', mrelais: true })],
    [C('b1', 40, 200), PIE('P', { type: 'adv_entree' }, { type: 'soin', val: 11 })], { seed: 3 });
  assert.ok(indexDe(r, /suit a1 au combat/) > 0);
  assert.ok(indexDe(r, /Piège de B : P/) > indexDe(r, /envoie son combattant/));
});

// ================= Charme et peau / contact (novembre 2026) =================
test('charme (magie) : la carte charmée ne frappe plus qu\'à 0-65 % de son coup, puis le charme tombe', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Envoûtement', { type: 'charme', chance: 100, tours: 3 })], [C('B', 100, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'statut' && e.k === 'charme' && e.c === 1).length, 1, 'B est charmé');
  const coups = lignes(r, e => e.k === 'charme_coup');
  assert.equal(coups.length, 3, 'un coup retenu par tour charmé');
  for (const e of coups) {
    assert.equal(e.c, 1);
    assert.ok(e.p >= 0 && e.p <= 65, 'entre 0 et 65 %');
    assert.equal(e.n, Math.round(100 * e.p / 100));
  }
  assert.equal(lignes(r, e => e.t === 'finstatut' && e.k === 'charme' && e.c === 1).length, 1, 'le charme tombe');
  const apres = lignes(r, e => e.t === 'degats' && e.c === 0 && e.n === 100);
  assert.ok(apres.length > 0, 'ensuite il frappe de nouveau à pleine force');
});

test('charme (effet) : à X % de chances, sinon la cible résiste', () => {
  let resiste = 0, charme = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = combat([C('A', 1, SOLIDE), MAG('Œillade', { type: 'charme', chance: 50, tours: 1 })], [C('B', 10, SOLIDE)], { seed, regles: { maxTours: 2, maxProlong: 0 } });
    resiste += lignes(r, e => e.k === 'charme_rate').length;
    charme += lignes(r, e => e.t === 'statut' && e.k === 'charme').length;
  }
  assert.ok(resiste > 0 && charme > 0);
  assert.equal(resiste + charme, 30);
});

test('charme : passif à l\'attaque, retiré par la purification', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'charme', chance: 100, tours: 5 } })], [C('B', 50, SOLIDE, { passif: { type: 'purification', every: 2 } })], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.t === 'statut' && e.k === 'charme' && e.c === 1).length > 0);
  assert.ok(lignes(r, e => e.t === 'finstatut' && e.k === 'charme' && e.c === 1 && /dissipé/.test(e.txt)).length > 0, 'la purification le dissipe');
});

test('peau de lave (passif) : qui la frappe en attaque de base prend une brûlure', () => {
  const r = combat([C('A', 10, SOLIDE)], [C('Golem', 1, SOLIDE, { passif: { type: 'peau', pstatut: 'brulure', niveau: 2, stours: 3 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const contact = lignes(r, e => e.k === 'peau_contact');
  assert.equal(contact.length, lignes(r, e => e.t === 'attaque' && e.c === 0).length, 'chaque attaque de base de A touche la peau');
  assert.equal(contact[0].c, 1);
  assert.equal(contact[0].to, 0);
  assert.equal(contact[0].s, 'brulure');
  const i = r.journal.indexOf(contact[0]);
  const brulure = r.journal[i + 1];
  assert.equal(brulure.c, 0, 'la brûlure est sur l\'attaquant');
  assert.equal(brulure.k, 'brulure');
});

test('peau : un ultime, un souffle ou une ATQ à 0 ne la touchent pas', () => {
  const r = combat([C('A', 0, SOLIDE, { ultime: { type: 'degats', val: 10, apres_tours: 1, delai_tours: 0, utilisations: 9 } })], [C('Golem', 1, SOLIDE, { passif: { type: 'peau', pstatut: 'saignement' } })], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.t === 'degats' && e.c === 1).length > 0, 'l\'ultime fait des dégâts');
  assert.equal(lignes(r, e => e.k === 'peau_contact').length, 0);
});

test('peau (magie, 2 tours) : chaque statut a sa peau, puis elle tombe', () => {
  for (const s of ['saignement', 'gel', 'poison', 'malediction', 'fracture', 'foudre']) {
    const r = combat([C('A', 10, SOLIDE)], [C('Golem', 1, SOLIDE), MAG('Carapace', { type: 'peau', pstatut: s, tours: 2 })], { regles: { maxTours: 10, maxProlong: 0 } });
    assert.equal(lignes(r, e => e.t === 'statut' && e.k === 'peau' && e.c === 1 && e.s === s).length, 1, s);
    const contacts = lignes(r, e => e.k === 'peau_contact');
    assert.ok(contacts.length >= 1 && contacts.length <= 2, s + ' : deux tours de peau (comptés sur les tours du golem)');
    const fin = lignes(r, e => e.t === 'finstatut' && e.k === 'peau' && e.c === 1);
    assert.equal(fin.length, 1, s + ' : la peau tombe');
    assert.ok(r.journal.indexOf(contacts.at(-1)) < r.journal.indexOf(fin[0]), s + ' : plus de contact ensuite');
    const i = r.journal.indexOf(contacts[0]);
    assert.ok(r.journal.slice(i + 1, i + 3).some(e => e.c === 0 && (e.t === 'statut' || e.t === 'stat')), s + ' : un statut posé sur l\'attaquant');
  }
});

test('charme : une rage brise le charme', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Envoûtement', { type: 'charme', chance: 100, tours: 9 })], [C('B', 100, SOLIDE, { ultime: { type: 'rage', ragev: 10, ragetours: 2, apres_tours: 2, delai_tours: 0, utilisations: 1 } })], { regles: { maxTours: 12, maxProlong: 0 } });
  const rage = lignes(r, e => e.c === 1 && /rage|RAGE|enrag/i.test(e.txt))[0];
  assert.ok(rage, 'B entre en rage');
  const brise = lignes(r, e => e.t === 'finstatut' && e.k === 'charme' && e.c === 1);
  assert.equal(brise.length, 1, 'le charme tombe');
  assert.ok(r.journal.indexOf(brise[0]) > r.journal.indexOf(lignes(r, e => e.t === 'statut' && e.k === 'charme')[0]));
  const apres = r.journal.slice(r.journal.indexOf(brise[0]));
  assert.equal(apres.filter(e => e.k === 'charme_coup').length, 0, 'plus aucun coup retenu ensuite');
});

// ================= Invocation de créature (décembre 2026) =================
test('invocation offensive : agit au tour suivant, X dégâts par tour pendant X tours, puis disparaît', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', val: 8, tours: 3 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 16, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation' && e.c === 0).length, 1, 'une créature invoquée');
  const actions = lignes(r, e => e.k === 'invocation_action' && e.c === 0);
  assert.equal(actions.length, 3, 'elle agit 3 tours');
  for (const e of actions) assert.equal(e.n, 8);
  assert.ok(indexDe(r, /invoque/) < r.journal.indexOf(actions[0]) - 1, "elle n'agit pas le tour où elle arrive");
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'expired').length, 1, 'puis elle disparaît');
});

test('invocation : le coup d\'une larve touche la carte adverse, jamais la sienne (la ligne nomme la cible)', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Ponte', { type: 'invocation', sorte: 'larve', catq: 3, cpv: 8, nbmax: 3 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 16, maxProlong: 0 } });
  const actions = lignes(r, e => e.k === 'invocation_action' && e.c === 0);
  assert.ok(actions.length >= 2, 'les larves agissent');
  for (const e of actions) {
    const avant = r.journal[r.journal.indexOf(e) - 1];
    if (e.n > 0) {
      assert.equal(e.cible, 1, 'la carte touchée est celle de B');
      assert.ok(e.pv[1] < avant.pv[1], 'B perd des PV');
      assert.equal(e.pv[0], avant.pv[0], 'A ne perd rien');
    } else assert.equal(e.cible, undefined, 'esquivé : aucune carte touchée');
  }
});

test('invocation protectrice : encaisse les coups de l\'attaque de base jusqu\'à épuisement', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Gardien', { type: 'invocation', sorte: 'protecteur', val: 25 })], [C('B', 10, SOLIDE)], { regles: { maxTours: 16, maxProlong: 0 } });
  const abs = lignes(r, e => e.k === 'invocation_absorbe' && e.c === 0);
  assert.ok(abs.length >= 1);
  assert.equal(abs.reduce((s, e) => s + e.n, 0), 25, 'elle absorbe 25 en tout');
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'spent').length, 1, 'puis elle tombe');
});

test('invocation de soutien : soigne son maître chaque tour', () => {
  const r = combat([C('A', 1, 500), MAG('Esprit', { type: 'invocation', sorte: 'soutien', val: 5, tours: 2 })], [C('B', 20, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation_action' && e.s === 'support').length, 2);
});

test('invocation : le gel du maître fait sauter l\'action de ses créatures', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', val: 8, tours: 4 })], [C('B', 1, SOLIDE, { passif: { type: 'gel', chance: 100 } })], { regles: { maxTours: 16, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'invocation_bloquee' && e.r === 'frost').length > 0);
});

test('invocation : une brûlure posée sur le maître fait brûler ses larves', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Nuée', { type: 'invocation', sorte: 'larve', val: 3, tours: 6 })], [C('B', 1, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 2 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'burned' && e.c === 0).length, 1, 'la larve part en fumée');
  assert.equal(lignes(r, e => e.k === 'invocation_action' && e.c === 0).length, 0, "elle n'a pas eu le temps d'agir");
});

test('invocation : un souffle touche d\'abord la protectrice, puis le maître', () => {
  let vus = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const r = combat([C('A', 1, SOLIDE), MAG('Gardien', { type: 'invocation', sorte: 'protecteur', val: 25 })], [C('B', 1, SOLIDE), MAG('Souffle', { type: 'souffle', val: 50 })], { seed, regles: { maxTours: 2, maxProlong: 0 } });
    if (indexDe(r, /invoque/) > indexDe(r, /souffle de/)) continue; // le souffle est passé avant la créature
    vus++;
    const abs = lignes(r, e => e.k === 'invocation_absorbe' && e.c === 0);
    assert.equal(abs[0].n, 25, 'la protectrice encaisse le souffle');
    assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'breath').length, 1, 'puis elle est balayée');
    assert.equal(lignes(r, e => e.k === 'souffle' && e.c === 0)[0].n, 25, 'le maître prend le reste');
  }
  assert.ok(vus > 0);
});

test('invocation (passif) : en entrant en jeu, la carte invoque sa créature', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'invocation', sorte: 'offensif', val: 8, tours: 2 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation' && e.c === 0).length, 1);
  assert.equal(lignes(r, e => e.k === 'invocation_action' && e.c === 0).length, 2);
});

test('invocation : le plafond refuse une 2e créature de la même sorte', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'invocation', sorte: 'offensif', val: 8, tours: 6 } }), MAG('Appel', { type: 'invocation', sorte: 'offensif', val: 8, tours: 3 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation' && e.c === 0).length, 1);
  assert.equal(lignes(r, e => e.k === 'invocation_refusee' && e.c === 0).length, 1);
});

test('invocation (piège) : quand l\'adversaire attaque, une créature protectrice arrive', () => {
  const r = combat([C('A', 1, SOLIDE), PIE('Embuscade', { type: 'adv_attaque', coups: 1 }, { type: 'invocation', sorte: 'protecteur', val: 25 }, 1)], [C('B', 10, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation' && e.c === 0).length, 1);
  assert.ok(lignes(r, e => e.k === 'invocation_absorbe' && e.c === 0).length > 0);
});

test('invocation (passif) : nb créatures en entrant en jeu, dans le plafond de leur sorte', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'invocation', sorte: 'larve', val: 3, tours: 5, nb: 3 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation' && e.c === 0).length, 3);
});

test('invocation (passif) : une nouvelle créature tous les X tours', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'invocation', sorte: 'larve', val: 3, tours: 9, chaque: 2 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  // 1 en entrant en jeu, puis une tous les 2 tours de A, jusqu'au plafond de 3 larves
  const fin = indexDe(r, /^Tour 9$/);
  const avant = r.journal.slice(0, fin).filter(e => e.k === 'invocation' && e.c === 0);
  assert.equal(avant.length, 3);
});

test('invocation (passif) : une créature disparue revient après X tours', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'invocation', sorte: 'offensif', val: 8, tours: 1, relance: 2 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  const inv = lignes(r, e => e.k === 'invocation' && e.c === 0).length;
  assert.ok(inv >= 2, `revenue (${inv} invocations)`);
  assert.ok(lignes(r, e => e.k === 'invocation_fin' && e.r === 'expired' && e.c === 0).length >= 1);
});

// ================= Créatures avec ATQ et PV (décembre 2026) =================
test('créature avec PV : sans durée, elle reste jusqu\'à sa mort et frappe avec son ATQ', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 6, cpv: 20 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 16, maxProlong: 0 } });
  const actions = lignes(r, e => e.k === 'invocation_action' && e.c === 0);
  assert.ok(actions.length >= 6, `elle agit tout le combat (${actions.length})`);
  for (const e of actions) assert.equal(e.n, 6);
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.c === 0).length, 0, 'elle ne disparaît pas');
});

test('créature avec PV : la chasse aux créatures la blesse, elle meurt à 0 PV', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 6, cpv: 20 })], [C('B', 1, SOLIDE, { ultime: { type: 'blesse_creatures', val: 12, apres_tours: 2, utilisations: 2 } })], { regles: { maxTours: 16, maxProlong: 0 } });
  const coups = lignes(r, e => e.k === 'invocation_blessee' && e.c === 0);
  assert.ok(coups.length >= 1);
  assert.equal(coups[0].n, 12);
  assert.equal(coups[0].reste, 8);
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'killed' && e.c === 0).length, 1, 'elle meurt');
});

test('provocatrice : elle prend l\'attaque de base et les créatures adverses à la place de son maître', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Mur', { type: 'invocation', sorte: 'provocateur', cpv: 1000 })], [C('B', 10, SOLIDE), MAG('Nuée', { type: 'invocation', sorte: 'offensif', catq: 5, cpv: 50 })], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'invocation_absorbe' && e.c === 0).length > 0, 'elle encaisse les coups');
  assert.ok(lignes(r, e => e.k === 'invocation_blessee' && e.c === 0 && e.n === 5).length > 0, 'la créature adverse la frappe');
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 0 && e.k !== 'invocation_blessee' && /B attaque|frappe/.test(e.txt)).length, 0);
});

test('exorcisme : tue la créature adverse la plus résistante', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 6, cpv: 200 })], [C('B', 1, SOLIDE, { ultime: { type: 'tue_creature', apres_tours: 2, utilisations: 1 } })], { regles: { maxTours: 16, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'killed' && e.c === 0).length, 1);
});

test('protectrice : elle prend aussi les dégâts des ultimes à la place de son maître', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Gardien', { type: 'invocation', sorte: 'protecteur', cpv: 100 })], [C('B', 1, SOLIDE, { ultime: { type: 'degats', val: 40, apres_tours: 2, utilisations: 1 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  const abs = lignes(r, e => e.k === 'invocation_absorbe' && e.c === 0);
  assert.ok(abs.some(e => e.n === 40), "elle encaisse les 40 de l'ultime");
});

// ================= Les créatures attaquent comme de vraies cartes (décembre 2026) =================
test('créature : son coup peut être esquivé', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 6, cpv: 50 })], [C('B', 1, SOLIDE, { passif: { type: 'esquive', chance: 100 } })], { regles: { maxTours: 16, maxProlong: 0 } });
  // l'esquive est plafonnée à 75 % : une partie des coups est esquivée, aucun autre ne passe à moitié
  const actions = lignes(r, e => e.k === 'invocation_action' && e.c === 0);
  assert.ok(actions.some(e => e.n === 0), 'des coups esquivés');
  assert.ok(actions.every(e => e.n === 0 || e.n === 6));
});

test('créature : le renvoi de dégâts la blesse', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 10, cpv: 50 })], [C('B', 1, SOLIDE, { passif: { type: 'renvoi', val: 4 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  const coups = lignes(r, e => e.k === 'invocation_blessee' && e.c === 0);
  assert.ok(coups.length > 0, 'la créature prend le renvoi');
  assert.equal(coups[0].n, 4);
});

test('créature : la réduction de dégâts du combattant adverse s\'applique', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 10, cpv: 50 })], [C('B', 1, SOLIDE, { passif: { type: 'reduc_degats', chance: 100, val: 4 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  const actions = lignes(r, e => e.k === 'invocation_action' && e.c === 0);
  assert.ok(actions.length > 0);
  for (const e of actions) assert.equal(e.n, 6);
});

// ================= Statuts des créatures (décembre 2026) =================
test('créature : la peau du combattant qu\'elle frappe lui pose son statut', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Appel', { type: 'invocation', sorte: 'offensif', catq: 5, cpv: 500 })], [C('B', 1, SOLIDE, { passif: { type: 'peau', pstatut: 'poison', chance: 100, niveau: 1, tours: 3 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'invocation_statut' && e.c === 0 && e.s === 'poison').length > 0, 'empoisonnée au contact');
  assert.ok(lignes(r, e => e.k === 'invocation_blessee' && e.c === 0).length > 0, 'le poison la blesse');
});

test('créature : la protectrice qui encaisse un coup prend aussi ses statuts, pas son maître', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Gardien', { type: 'invocation', sorte: 'protecteur', cpv: 1000 })], [C('B', 5, SOLIDE, { passif: { type: 'poison', chance: 100, niveau: 1, tours: 2 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'invocation_statut' && e.c === 0 && e.s === 'poison').length > 0, 'la protectrice est empoisonnée');
  assert.equal(lignes(r, e => e.t === 'statut' && e.c === 0 && /empoisonn/i.test(e.txt) && e.k !== 'invocation_statut').length, 0, "le maître ne l'est pas");
});

test('créature : gelée ou étourdie, elle saute son action', () => {
  const r = combat([C('A', 1, SOLIDE), MAG('Gardien', { type: 'invocation', sorte: 'provocateur', cpv: 1000, catq: 5 })], [C('B', 5, SOLIDE, { passif: { type: 'gel', chance: 100, tours: 3 } })], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'invocation_statut' && e.s === 'gel').length > 0);
  assert.ok(lignes(r, e => e.k === 'invocation_bloquee' && e.c === 0).length > 0);
});

test('foudre : ses rebonds peuvent frapper les créatures (chargée, puis tuée au 2e rebond)', () => {
  let vus = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = combat([C('A', 1, SOLIDE), MAG('Nuée', { type: 'invocation', sorte: 'offensif', catq: 1, cpv: 500 })], [C('B', 1, SOLIDE, { passif: { type: 'foudre', chance: 100 } })], { seed, regles: { maxTours: 12, maxProlong: 0 } });
    const coups = lignes(r, e => e.k === 'invocation_foudre' && e.c === 0);
    if (!coups.length) continue;
    vus++;
    assert.equal(coups[0].r, 'charged', "le 1er rebond la charge");
    const tue = coups.findIndex(e => e.r === 'killed');
    if (tue >= 0) assert.equal(lignes(r, e => e.k === 'invocation_fin' && e.r === 'killed' && e.c === 0).length, 1);
  }
  assert.ok(vus > 0, 'au moins un combat où la foudre rebondit sur la créature');
});

// ================= Équipement (décembre 2026) =================
test('équipement : une arme donne +X ATQ à chaque coup, puis s\'use après X attaques', () => {
  const r = combat([C('A', 10, SOLIDE, { passif: { type: 'equipement', emplacement: 'arme', val: 5, durabilite: 2 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'equipement' && e.c === 0 && e.s === 'arme').length, 1);
  const coups = lignes(r, e => e.t === 'degats' && e.c === 1).map(e => e.txt);
  assert.deepEqual(coups.slice(0, 3), ['B subit 15 dégâts', 'B subit 15 dégâts', 'B subit 10 dégâts']);
  assert.equal(lignes(r, e => e.k === 'equipement_fin' && e.c === 0 && e.r === 'used').length, 1, 'elle s\'use');
});

test('équipement : une protection encaisse X dégâts au total, puis cède', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'equipement', emplacement: 'protection', val: 25 } })], [C('B', 10, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  const abs = lignes(r, e => e.k === 'equipement_absorbe' && e.c === 0);
  assert.equal(abs.reduce((n, e) => n + e.n, 0), 25);
  assert.equal(lignes(r, e => e.k === 'equipement_fin' && e.c === 0 && e.r === 'spent').length, 1);
});

test('équipement : un nouvel objet remplace l\'ancien du même emplacement', () => {
  const r = combat([C('A', 10, SOLIDE, { passif: { type: 'equipement', emplacement: 'arme', val: 2 } }), MAG('Épée', { type: 'equipement', emplacement: 'arme', val: 7 })], [C('B', 1, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const l = lignes(r, e => e.k === 'equipement' && e.c === 0);
  assert.equal(l.length, 2);
  assert.ok(/remplace/.test(l[1].txt));
});

test('équipement : le vol fait changer l\'objet de camp', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'equipement', emplacement: 'protection', val: 50 } })], [C('B', 1, SOLIDE, { ultime: { type: 'vol_equipement', apres_tours: 1, utilisations: 1 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'equipement_vol' && e.c === 1).length, 1);
  assert.ok(lignes(r, e => e.k === 'equipement' && e.c === 1 && e.s === 'protection').length > 0, 'B la porte');
});

test('équipement : la forge peut améliorer une arme portée', () => {
  let vu = false;
  for (let seed = 1; seed <= 20 && !vu; seed++) {
    const r = combat([C('A', 10, SOLIDE, { passif: { type: 'forge', tours: 1 } }), MAG('Épée', { type: 'equipement', emplacement: 'arme', val: 10 })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 8, maxProlong: 0 } });
    const f = lignes(r, e => e.k === 'equipement_forge' && e.c === 0);
    if (f.length) { vu = true; assert.ok(f[0].n > f[0].de); }
  }
  assert.ok(vu);
});

test('forge de création : elle peut se créer un équipement (un objet de l\'Arsenal coché pour elle)', () => {
  const arsenal = [{ id: 1, nom: 'Marteau', emplacement: 'arme', val: 3, actif: true, forgeurs: [42] }];
  let vu = false;
  for (let seed = 1; seed <= 30 && !vu; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0, arsenal } });
    vu = lignes(r, e => e.k === 'equipement' && e.c === 0 && e.f === 1).length > 0;
  }
  assert.ok(vu);
});

test('arsenal : un effet qui nomme un objet prend ses valeurs et son image actuelles', () => {
  const arsenal = [{ id: 7, nom: 'Épée de givre', image: 'epee.webp', emplacement: 'arme', val: 9, durabilite: 0, actif: true }];
  const r = combat([C('A', 10, SOLIDE, { passif: { type: 'equipement', objet: 7, emplacement: 'arme', val: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, arsenal } });
  const l = lignes(r, e => e.k === 'equipement' && e.c === 0)[0];
  assert.equal(l.nom, 'Épée de givre');
  assert.equal(l.img, 'epee.webp');
  assert.equal(l.n, 9);
});

test('arsenal : la forge de création pioche un objet actif de l\'Arsenal', () => {
  const arsenal = [{ id: 1, nom: 'Bouclier ancien', image: 'b.webp', emplacement: 'protection', val: 30, actif: true, forgeurs: [42] }, { id: 2, nom: 'Caché', emplacement: 'arme', val: 99, actif: false, forgeurs: [42] }, { id: 3, nom: 'Pas pour A', emplacement: 'arme', val: 5, actif: true, forgeurs: [7] }];
  let vu = false;
  for (let seed = 1; seed <= 30 && !vu; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0, arsenal } });
    const l = lignes(r, e => e.k === 'equipement' && e.c === 0 && e.f === 1);
    if (l.length) { vu = true; for (const e of l) assert.equal(e.nom, 'Bouclier ancien'); }
  }
  assert.ok(vu);
});

test('arme vivante : ne porte pas d\'objet, en absorbe la moitié de la puissance', () => {
  const r = combat([C('A', 10, SOLIDE, { passif: { briques: [{ type: 'arme_vivante' }, { type: 'equipement', emplacement: 'arme', val: 6 }] } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'equipement' && e.c === 0).length, 0, 'aucun objet porté');
  const a = lignes(r, e => e.k === 'equipement_absorbee' && e.c === 0);
  assert.equal(a.length, 1);
  assert.equal(a[0].n, 3);
  assert.equal(lignes(r, e => e.t === 'degats' && e.c === 1)[0].txt, 'B subit 13 dégâts');
});

test('arsenal : un objet sans carte cochée n\'est forgé par personne (la forge crée une magie ou un piège)', () => {
  const arsenal = [{ id: 1, nom: 'Interdit', emplacement: 'arme', val: 5, actif: true, forgeurs: [] }];
  for (let seed = 1; seed <= 15; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0, arsenal } });
    assert.equal(lignes(r, e => e.k === 'equipement' && e.f === 1).length, 0);
    assert.ok(lignes(r, e => e.k === 'forge_creation').length > 0, 'elle forge quand même une carte');
  }
});

test('arsenal : la rareté pèse sur le tirage (un objet de poids 9 sort plus souvent qu\'un de poids 1)', () => {
  const arsenal = [{ id: 1, nom: 'Commun', emplacement: 'arme', val: 2, actif: true, forgeurs: [42], poids: 9 }, { id: 2, nom: 'Légendaire', emplacement: 'arme', val: 9, actif: true, forgeurs: [42], poids: 1, couleur: '#f5a623' }];
  let commun = 0, leg = 0;
  for (let seed = 1; seed <= 120; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 2, maxProlong: 0, arsenal } });
    for (const e of lignes(r, e => e.k === 'equipement' && e.f === 1)) e.nom === 'Commun' ? commun++ : leg++;
  }
  assert.ok(commun > leg * 3, `commun ${commun}, légendaire ${leg}`);
});

// ================= Transformation (brouillon, décembre 2026) =================
test('transformation : sous X % de PV, la carte prend sa forme (nom, image, ATQ, PV en proportion)', () => {
  const formes = [{ nom: 'Golem enragé', image: 'golem2.webp', condition: { type: 'pv_sous', val: 50 }, atq: 20, pv: 400 }];
  const r = combat([C('Golem', 5, 200, { formes })], [C('B', 30, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  const t = lignes(r, e => e.k === 'transformation' && e.c === 0);
  assert.equal(t.length, 1, 'une seule transformation');
  assert.equal(t[0].nom, 'Golem enragé');
  assert.equal(t[0].img, 'golem2.webp');
  assert.ok(t[0].atq[0] === 20, `ATQ de la forme : ${t[0].atq}`);
  assert.equal(t[0].max[0], 400);
});

test('transformation : une forme liée à un statut revient à la forme d\'origine quand il s\'arrête (retour)', () => {
  const formes = [{ nom: 'Forme de feu', condition: { type: 'statut', statut: 'brulure' }, retour: true, atq: 12 }];
  const r = combat([C('A', 5, SOLIDE, { formes })], [C('B', 1, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 1 } })], { regles: { maxTours: 8, maxProlong: 0 } });
  const t = lignes(r, e => e.k === 'transformation' && e.c === 0);
  assert.ok(t.length >= 1);
  assert.equal(t[0].nom, 'Forme de feu');
});

test('transformation : après N tours, la carte change d\'ultime', () => {
  const formes = [{ nom: 'Éveillé', condition: { type: 'tours', val: 2 }, ultime: { type: 'degats', val: 77, apres_tours: 1, utilisations: 1 } }];
  const r = combat([C('A', 1, SOLIDE, { formes })], [C('B', 1, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.k === 'transformation' && e.c === 0).length, 1);
  assert.ok(lignes(r, e => e.t === 'degats' && e.c === 1 && /77/.test(e.txt)).length > 0, "l'ultime de la forme frappe");
});

// ================= Transformation (décembre 2026) =================
const transfos = (r, c = 0) => lignes(r, e => e.k === 'transformation' && e.c === c);

test('transformation : conditions en ET, il les faut toutes (PV sous 50 % et empoisonnée)', () => {
  const formes = [{ nom: 'Mue toxique', conditions: [{ type: 'pv_sous', val: 50 }, { type: 'statut', statut: 'poison' }], logique: 'et' }];
  const sansPoison = combat([C('A', 1, 200, { formes })], [C('B', 30, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(transfos(sansPoison).length, 0, 'sous 50 % sans poison : rien');
  const avec = combat([C('A', 1, 200, { formes })], [C('B', 30, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 1, tours: 99 } })], { regles: { maxTours: 10, maxProlong: 0 } });
  assert.equal(transfos(avec).length, 1);
  const i = avec.journal.indexOf(transfos(avec)[0]);
  assert.ok(avec.journal[i].pv[0] * 100 <= avec.journal[i].max[0] * 50 + 100, 'transformée sous la moitié de ses PV');
});

test('transformation : conditions en OU, l\'une suffit', () => {
  const formes = [{ nom: 'Furie', conditions: [{ type: 'pv_sous', val: 1 }, { type: 'statut', statut: 'poison' }], logique: 'ou' }];
  const r = combat([C('A', 1, SOLIDE, { formes })], [C('B', 1, SOLIDE, { passif: { type: 'poison', chance: 100, degtour: 1, tours: 99 } })], { regles: { maxTours: 6, maxProlong: 0 } });
  assert.equal(transfos(r).length, 1);
});

test('transformation : dès que c\'est vrai, pendant le tour adverse (juste après le coup qui la fait passer sous le seuil)', () => {
  const formes = [{ nom: 'Golem', conditions: [{ type: 'pv_sous', val: 50 }] }];
  const r = combat([C('A', 1, 100, { formes })], [C('B', 60, SOLIDE)], { regles: { maxTours: 6, maxProlong: 0 } });
  const i = r.journal.indexOf(transfos(r)[0]);
  assert.ok(i > 0);
  assert.equal(r.journal[i - 1].t, 'degats', 'la ligne d\'avant est le coup reçu');
  assert.equal(r.journal[i - 1].c, 0);
});

test('transformation « à la mort » : le coup mortel la transforme, avant « évite la mort », PV pleins', () => {
  const formes = [{ nom: 'Phénix', conditions: [{ type: 'mort' }], pv: 120 }];
  const r = combat([C('A', 1, 100, { formes, passif: { type: 'evite_mort' } })], [C('B', 150, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  const t = transfos(r);
  assert.equal(t.length, 1);
  assert.equal(t[0].mort, 1);
  assert.equal(t[0].nom, 'Phénix');
  assert.deepEqual([t[0].pv[0], t[0].max[0]], [120, 120], 'pleins PV par défaut');
  const iT = r.journal.indexOf(t[0]), iP = r.journal.findIndex(e => e.k === 'protege' || e.t === 'protege');
  assert.ok(iP === -1 || iP > iT, '« évite la mort » ne passe pas avant');
});

test('transformation « à la mort » : une exécution la tue quand même', () => {
  const formes = [{ nom: 'Phénix', conditions: [{ type: 'mort' }] }];
  const r = combat([C('a', 95, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 1 } })], [C('b', 1, 1000, { formes })], { regles: { maxTours: 30, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'execution').length > 0, 'exécutée');
  assert.equal(transfos(r, 1).length, 0, 'pas de transformation');
  assert.equal(r.gagnant, 0);
});

test('transformation temporaire : X tours puis retour, et pas reprise tant que la condition tient', () => {
  const formes = [{ nom: 'Rage', conditions: [{ type: 'pv_sous', val: 90 }], duree: 2, atq: 50 }];
  const r = combat([C('A', 5, SOLIDE, { formes })], [C('B', 1000, SOLIDE)], { regles: { maxTours: 12, maxProlong: 0 } });
  const t = transfos(r);
  assert.equal(t.length, 2, 'une transformation puis un retour');
  assert.ok(/forme d'origine/.test(t[1].txt));
  const entre = auxAttaquesDeA(r, e => t.includes(e));
  assert.equal(entre[1] - entre[0], 2, 'deux de ses attaques sous sa forme');
});

test('transformation avec retour : tant que ses conditions tiennent', () => {
  const formes = [{ nom: 'Forme de feu', conditions: [{ type: 'statut', statut: 'brulure' }], retour: true }];
  const r = combat([C('A', 1, SOLIDE, { formes })], [C('B', 1, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 1 } }), ], { regles: { maxTours: 8, maxProlong: 0 } });
  const t = transfos(r);
  assert.ok(t.length >= 2);
  assert.ok(/forme d'origine/.test(t[1].txt), 'elle revient quand la brûlure s\'arrête');
});

test('transformation : embranchement, la forme 2 seulement depuis la forme 1 (A → B → C)', () => {
  const formes = [
    { nom: 'Chrysalide', conditions: [{ type: 'pv_sous', val: 80 }] },
    { nom: 'Papillon', conditions: [{ type: 'pv_sous', val: 60 }], depuis: [1] },
  ];
  const r = combat([C('A', 1, 1000, { formes })], [C('B', 150, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  assert.deepEqual(transfos(r).map(e => e.nom), ['Chrysalide', 'Papillon']);
  // directement sous 60 % : elle passe quand même par la chrysalide
  const r2 = combat([C('A', 1, 1000, { formes })], [C('B', 450, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.deepEqual(transfos(r2).map(e => e.nom).slice(0, 2), ['Chrysalide', 'Papillon']);
});

test('transformation : l\'ordre de l\'admin décide quand deux formes sont possibles', () => {
  const formes = [{ nom: 'Première', conditions: [{ type: 'pv_sous', val: 90 }] }, { nom: 'Seconde', conditions: [{ type: 'pv_sous', val: 90 }], depuis: [0] }];
  const r = combat([C('A', 1, 1000, { formes })], [C('B', 200, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(transfos(r)[0].nom, 'Première');
});

test('transformation : après X coups encaissés (compte depuis son dernier changement)', () => {
  const formes = [{ nom: 'Carapace', conditions: [{ type: 'coups_recus', val: 3 }] }];
  const r = combat([C('A', 1, SOLIDE, { formes })], [C('B', 5, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  const t = transfos(r);
  assert.equal(t.length, 1);
  const recus = r.journal.slice(0, r.journal.indexOf(t[0])).filter(e => e.t === 'degats' && e.c === 0 && !e.k).length;
  assert.equal(recus, 3);
});

test('transformation : après son ultime, et la forme garde la jauge et donne son nouvel ultime', () => {
  const formes = [{ nom: 'Éveillée', conditions: [{ type: 'ultime' }], ultime: { type: 'degats', val: 77, apres_tours: 1, utilisations: 1 } }];
  const r = combat([C('A', 1, SOLIDE, { formes, ultime: { type: 'soin', val: 5, apres_tours: 1, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  const t = transfos(r);
  assert.equal(t.length, 1);
  const iU = r.journal.findIndex(e => e.t === 'ultime' && e.c === 0);
  assert.ok(r.journal.indexOf(t[0]) > iU, 'après le premier ultime');
  assert.ok(lignes(r, e => e.t === 'degats' && e.c === 1 && /77/.test(e.txt)).length > 0, 'le nouvel ultime frappe');
});

test('transformation : une créature morte la déclenche', () => {
  const formes = [{ nom: 'Veuve', conditions: [{ type: 'creature_morte' }] }];
  const r = combat([C('A', 1, SOLIDE, { formes, passif: { type: 'invocation', sorte: 'protecteur', cpv: 10 } })], [C('B', 6, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0 } });
  const iFin = r.journal.findIndex(e => e.k === 'invocation_fin' && e.c === 0);
  assert.ok(iFin > 0, 'la protectrice tombe');
  assert.ok(r.journal.indexOf(transfos(r)[0]) > iFin);
});

test('transformation : l\'effet « transformation » (ultime) et les effets joués en prenant la forme', () => {
  const formes = [{ nom: 'Titan', atq: 30, pv: 400, pv_mode: 'complet', effets: [{ type: 'degats', val: 55 }] }];
  const r = combat([C('A', 1, 200, { formes, ultime: { type: 'transformation', forme: 1, apres_tours: 2, utilisations: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 10, maxProlong: 0 } });
  const t = transfos(r);
  assert.equal(t.length, 1, 'sans condition : seulement par l\'effet');
  assert.deepEqual([t[0].pv[0], t[0].max[0], t[0].atq[0]], [400, 400, 30]);
  const i = r.journal.indexOf(t[0]);
  assert.ok(r.journal.slice(i).some(e => e.t === 'degats' && e.c === 1 && /55/.test(e.txt)), 'ses effets jouent');
});

test('transformation : soin de X % en prenant la forme', () => {
  const formes = [{ nom: 'Régénérée', conditions: [{ type: 'pv_sous', val: 50 }], pv_mode: 'soin', pv_soin: 30 }];
  const r = combat([C('A', 1, 100, { formes })], [C('B', 60, SOLIDE)], { regles: { maxTours: 3, maxProlong: 0 } });
  const t = transfos(r)[0];
  const avant = r.journal[r.journal.indexOf(t) - 1].pv[0];
  assert.equal(t.pv[0], avant + 30);
});

test('transformation élémentaire : le statut le plus récent l\'emporte, puis retour à la forme du statut qui reste', () => {
  const F = (nom, statut) => ({ nom, conditions: [{ type: 'statut', statut }], retour: true, recent: true });
  const formes = [F('Feu', 'brulure'), F('Glace', 'gel'), F('Toxique', 'poison'), F('Orage', 'foudre')];
  const B = C('B', 1, SOLIDE, { passif: { type: 'brulure', chance: 100, niveau: 1, tours: 99 }, ultime: { type: 'poison_effet', ciblem: 'adversaire', chance: 100, degtour: 1, tours: 2, apres_tours: 3, utilisations: 1 } });
  const r = combat([C('A', 1, SOLIDE, { formes })], [B], { regles: { maxTours: 14, maxProlong: 0 } });
  assert.deepEqual(transfos(r).map(e => e.nom).slice(0, 3), ['Feu', 'Toxique', 'Feu'], 'empoisonnée en brûlant : toxique ; le poison fini : feu');
});

test('transformation élémentaire : la marque de foudre est un statut', () => {
  const formes = [{ nom: 'Orage', conditions: [{ type: 'statut', statut: 'foudre' }], retour: true, recent: true }];
  const r = combat([C('A', 1, SOLIDE, { formes })], [C('B', 1, SOLIDE, { passif: { type: 'foudre', chance: 100 } })], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(transfos(r)[0].nom, 'Orage');
});

// ================= Équipement : propriétés (décembre 2026) =================
test('équipement : une arme à propriété empoisonne à chaque coup de son porteur', () => {
  const arsenal = [{ id: 1, nom: 'Dague venimeuse', emplacement: 'arme', val: 2, actif: true, proprietes: { type: 'poison', chance: 100, degtour: 3, tours: 2 } }];
  const r = combat([C('A', 5, SOLIDE, { passif: { type: 'equipement', objet: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, arsenal } });
  assert.ok(lignes(r, e => e.c === 1 && /empoisonn/.test(e.txt)).length > 0, 'B empoisonné');
  const sans = combat([C('A', 5, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0 } });
  assert.equal(lignes(sans, e => /empoisonn/.test(e.txt)).length, 0);
});

test('équipement : une protection sans valeur donne ses propriétés (esquive), n\'encaisse rien, s\'use après X coups reçus', () => {
  const arsenal = [{ id: 2, nom: 'Cape d\'ombre', emplacement: 'protection', val: null, durabilite: 3, actif: true, proprietes: { type: 'esquive', chance: 75 } }];
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'equipement', objet: 2 } })], [C('B', 10, SOLIDE)], { regles: { maxTours: 60, maxProlong: 0, arsenal } });
  assert.equal(lignes(r, e => e.k === 'equipement_absorbe').length, 0, 'elle n\'encaisse rien');
  const iFin = r.journal.findIndex(e => e.k === 'equipement_fin' && e.c === 0 && e.r === 'used');
  assert.ok(iFin > 0, 'usée');
  const avant = r.journal.slice(0, iFin).filter(e => e.t === 'esquive' && e.c === 0).length;
  const apres = r.journal.slice(iFin).filter(e => e.t === 'esquive' && e.c === 0).length;
  assert.ok(avant > 0, 'elle esquive avec la cape');
  assert.equal(apres, 0, 'plus d\'esquive une fois la cape usée');
});

test('équipement : volée, l\'arme emporte ses propriétés chez le voleur', () => {
  const arsenal = [{ id: 1, nom: 'Dague venimeuse', emplacement: 'arme', val: 2, actif: true, proprietes: { type: 'poison', chance: 100, degtour: 3, tours: 2 } }];
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'equipement', objet: 1 } })], [C('B', 1, SOLIDE, { ultime: { type: 'vol_equipement', apres_tours: 1, utilisations: 1 } })], { regles: { maxTours: 10, maxProlong: 0, arsenal } });
  const iVol = r.journal.findIndex(e => e.k === 'equipement_vol');
  assert.ok(iVol > 0);
  assert.ok(r.journal.slice(iVol).some(e => e.c === 0 && /empoisonn/.test(e.txt)), 'le voleur empoisonne');
  assert.ok(!r.journal.slice(iVol + 1).some(e => e.c === 1 && /empoisonn/.test(e.txt)), 'l\'ancien porteur n\'empoisonne plus');
});

test('équipement : une arme vivante absorbe les propriétés à moitié', () => {
  const arsenal = [{ id: 1, nom: 'Dague venimeuse', emplacement: 'arme', val: 2, actif: true, proprietes: { type: 'renvoi', val: 40, u: 'pct' } }];
  const r = combat([C('A', 1, SOLIDE, { passif: { briques: [{ type: 'arme_vivante' }, { type: 'equipement', objet: 1 }] } })], [C('B', 100, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, arsenal } });
  const renvoi = lignes(r, e => e.c === 1 && e.t === 'degats' && /renvo/i.test(e.txt));
  assert.ok(renvoi.length > 0, 'elle renvoie');
  assert.ok(renvoi.every(e => /20 /.test(e.txt) || /\b20\b/.test(e.txt)), `20 % de 100 : ${renvoi.map(e => e.txt)}`);
});

test('équipement : une transformation garde les propriétés de ses objets', () => {
  const arsenal = [{ id: 1, nom: 'Dague venimeuse', emplacement: 'arme', val: 2, actif: true, proprietes: { type: 'poison', chance: 100, degtour: 3, tours: 2 } }];
  const formes = [{ nom: 'Golem', conditions: [{ type: 'tours', val: 1 }], passif: { type: 'esquive', chance: 10 } }];
  const r = combat([C('A', 5, SOLIDE, { formes, passif: { type: 'equipement', objet: 1 } })], [C('B', 1, SOLIDE)], { regles: { maxTours: 8, maxProlong: 0, arsenal } });
  const iT = r.journal.findIndex(e => e.k === 'transformation');
  assert.ok(iT > 0);
  assert.ok(r.journal.slice(iT).some(e => e.c === 1 && /empoisonn/.test(e.txt)), 'elle empoisonne encore');
});

test('arsenal : le poids de rareté venu de la base en texte (« 0.5 ») pèse bien sur le tirage', () => {
  const arsenal = [{ id: 1, nom: 'Commun', emplacement: 'arme', val: 2, actif: true, forgeurs: [42], poids: '76' }, { id: 2, nom: 'Légendaire', emplacement: 'arme', val: 9, actif: true, forgeurs: [42], poids: '0.5' }];
  let commun = 0, leg = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 2, maxProlong: 0, arsenal } });
    for (const e of lignes(r, e => e.k === 'equipement' && e.f === 1)) e.nom === 'Commun' ? commun++ : leg++;
  }
  assert.ok(commun > 10 && leg <= 2, `commun ${commun}, légendaire ${leg}`);
});

test('forge de création : magie et piège en place, rien à forger → la forge reste froide (elle n\'écrase rien)', () => {
  const deck = [C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } }), MAG('Aura', { type: 'atq_mod', cible: 'soi', val: 1 }), PIE('Veille', { type: 'proprio_pv_sous', seuilpv: 1 }, { type: 'soin', val: 1 })];
  const r = combat(deck, [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, arsenal: [] } });
  assert.equal(lignes(r, e => e.k === 'forge_creation').length, 0, 'rien n\'est remplacé');
  assert.ok(lignes(r, e => /plus rien n'est à forger/.test(e.txt)).length > 0, 'la forge reste froide');
});

test('forge de création : magie et piège en place, un équipement possible → elle forge l\'équipement', () => {
  const arsenal = [{ id: 1, nom: 'Marteau', emplacement: 'arme', val: 3, actif: true, forgeurs: [42] }];
  const deck = [C('A', 10, 1000, { id: 42, passif: { type: 'forge_creation', tours: 1 } }), MAG('Aura', { type: 'atq_mod', cible: 'soi', val: 1 }), PIE('Veille', { type: 'proprio_pv_sous', seuilpv: 1 }, { type: 'soin', val: 1 })];
  const r = combat(deck, [C('B', 1, SOLIDE)], { regles: { maxTours: 4, maxProlong: 0, arsenal } });
  assert.equal(lignes(r, e => e.k === 'forge_creation').length, 0);
  assert.ok(lignes(r, e => e.k === 'equipement' && e.f === 1).length > 0);
});

test('forge de création : tirage à parts égales entre ce qu\'elle peut forger (piège occupé : magie 50 %, équipement 50 %)', () => {
  const arsenal = [{ id: 1, nom: 'Marteau', emplacement: 'arme', val: 3, actif: true, forgeurs: [42] }];
  let magie = 0, equip = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const r = combat([C('A', 10, 1000, { id: 42, ultime: { type: 'forge_creation', apres_tours: 1, utilisations: 1 } }), PIE('Veille', { type: 'proprio_pv_sous', seuilpv: 1 }, { type: 'soin', val: 1 })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 3, maxProlong: 0, arsenal } });
    magie += lignes(r, e => e.k === 'forge_creation' && e.s === 'magie').length;
    equip += lignes(r, e => e.k === 'equipement' && e.f === 1).length;
  }
  assert.ok(magie > 70 && equip > 70, `magie ${magie}, équipement ${equip}`);
});

// ================= Natures (décembre 2026, docs/rapports/natures.md) =================
const SAIGNE = { type: 'saignement', chance: 100, niveau: 1, tours: 3 };
const imm = (r, c, s) => lignes(r, e => e.k === 'nature_immunite' && e.c === c && e.s === s);

test('nature Machine : le saignement ne prend pas (perdu, montré)', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: SAIGNE })], [C('B', 1, SOLIDE, { natures: ['machine'] })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.ok(imm(r, 1, 'bleed').length >= 1);
  assert.equal(lignes(r, e => e.t === 'statut' && /saigne/i.test(e.txt) && e.k !== 'nature_immunite').length, 0);
});

test('nature Machine : « évite la mort » (magie) ne la sauve pas', () => {
  const r = combat([C('A', 500, SOLIDE)], [C('B', 1, 100, { natures: ['machine'] }), MAG('m', { type: 'mort_evitee', cond: 'aucune' })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.equal(r.gagnant, 0);
  assert.equal(lignes(r, e => e.t === 'protege').length, 0);
  assert.ok(imm(r, 1, 'avoidDeath').length === 1);
});

test('sans nature : « évite la mort » (magie) sauve toujours', () => {
  const r = combat([C('A', 500, SOLIDE)], [C('B', 1, 100), MAG('m', { type: 'mort_evitee', cond: 'aucune' })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.equal(lignes(r, e => e.t === 'protege').length, 1);
});

test('nature Bête : le charme ne prend pas', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: { type: 'charme', chance: 100, tours: 2 } })], [C('B', 1, SOLIDE, { natures: ['bete'] })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(imm(r, 1, 'charm').length >= 1);
});

test('nature Mort-vivant : pas de marque d\'exécution, soins reçus −30 %', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: { type: 'execution', chance: 100, seuilexec: 15 } })], [C('B', 1, SOLIDE, { natures: ['mort_vivant'] })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(imm(r, 1, 'execution').length >= 1);
  assert.equal(lignes(r, e => e.k === 'marque' && e.c === 1).length, 0);
  const pv = (natures) => combat([C('A', 100, SOLIDE)], [C('B', 1, 1000, { natures, passif: { type: 'soin_tour', val: 100, u: 'pts' } })], { regles: { maxTours: 3, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.ok(pv(['mort_vivant']) < pv([]), 'moins soigné');
});

test('nature Insecte : la brûlure fait +30 % à chaque tic', () => {
  const brule = { type: 'brulure', chance: 100, niveau: 1, tours: 5 };
  const pv = (natures) => combat([C('A', 1, SOLIDE, { passif: brule })], [C('B', 0, 10000, { natures })], { regles: { maxTours: 3, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.ok(10000 - pv(['insecte']) > 10000 - pv([]), 'plus de dégâts');
});

test('nature Golem : −10 % sur l\'attaque de base ; proie : +10 % (Chasseur sur Dragon)', () => {
  const pv = (attaquant, cible) => combat([C('A', 100, SOLIDE, { natures: attaquant })], [C('B', 0, 100000, { natures: cible })], { regles: { maxTours: 1, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.equal(100000 - pv([], ['golem']), 90);
  assert.equal(100000 - pv(['chasseur'], ['dragon']), 110);
  assert.equal(100000 - pv([], []), 100);
});

test('nature : une faiblesse est montrée une seule fois par type de dégâts (ligne nature_effet)', () => {
  const brule = { type: 'brulure', chance: 100, niveau: 1, tours: 5 };
  const r = combat([C('A', 1, SOLIDE, { passif: brule })], [C('B', 0, 10000, { natures: ['insecte'] })], { regles: { maxTours: 3, maxProlong: 0 } });
  const l = lignes(r, e => e.k === 'nature_effet');
  assert.equal(l.length, 1);
  assert.equal(l[0].c, 1);
  assert.equal(l[0].r, 'weakness');
  assert.equal(l[0].s, 'brulure');
  assert.equal(l[0].n, 30);
  assert.deepEqual(l[0].m, [{ c: 1, n: 'insecte' }]);
  assert.match(l[0].txt, /^Faiblesse de nature ! .*\(Insecte\) prend \+30 % de brûlure$/);
});

test('nature : prédateur annoncé au début, rivalité quand les deux se chassent', () => {
  const un = combat([C('A', 1, SOLIDE, { natures: ['chasseur'] })], [C('B', 1, SOLIDE, { natures: ['dragon'] })], { regles: { maxTours: 1, maxProlong: 0 } });
  const p = lignes(un, e => e.k === 'nature_rivalite');
  assert.equal(p.length, 1);
  assert.equal(p[0].f, 0);
  assert.deepEqual(p[0].m, [{ c: 0, n: 'chasseur', v: 1, p: 'dragon' }]);
  assert.match(p[0].txt, /^Prédateur ! /);
  const deux = combat([C('A', 1, SOLIDE, { natures: ['mort_vivant'] })], [C('B', 1, SOLIDE, { natures: ['senshi', 'celeste'] })], { regles: { maxTours: 1, maxProlong: 0 } });
  const q = lignes(deux, e => e.k === 'nature_rivalite');
  assert.equal(q.length, 1);
  assert.equal(q[0].f, 1);
  assert.match(q[0].txt, /^Rivalité ! /);
  assert.equal(lignes(combat([C('A', 1, SOLIDE)], [C('B', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } }), e => e.k === 'nature_rivalite').length, 0);
});

test('nature : le catalogue de l\'admin remplace les règles par défaut', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: SAIGNE })], [C('B', 1, SOLIDE, { natures: ['machine'] })], { regles: { maxTours: 2, maxProlong: 0, natures: [{ cle: 'machine', nom: 'Machine', insensible: [] }] } });
  assert.equal(imm(r, 1, 'bleed').length, 0);
});

test('nature Arme vivante : la clé seule suffit, comme le passif (même texte qu\'avant)', () => {
  const r = combat([C('A', 5, SOLIDE, { passif: SAIGNE })], [C('B', 1, SOLIDE, { natures: ['arme_vivante'] })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'arme_immunite' && e.c === 1).length >= 1);
});

test('nature Arme vivante : les coups critiques lui font +20 %', () => {
  const pv = (natures) => combat([C('A', 100, SOLIDE, { passif: { type: 'critique', chance: 100 } })], [C('B', 0, 100000, { natures })], { regles: { maxTours: 1, maxProlong: 0 } }).journal.at(-1).pv[1];
  const perdu = (n) => 100000 - pv(n);
  assert.equal(perdu(['arme_vivante']), Math.round(perdu([]) * 1.2));
});

test('nature Démon : se soigne de 10 % des dégâts de ses attaques', () => {
  const soins = (natures) => lignes(combat([C('A', 100, 1000, { natures })], [C('B', 50, 100000)], { regles: { maxTours: 2, maxProlong: 0 } }), e => e.t === 'soin' && e.c === 0).length;
  assert.equal(soins([]), 0);
  assert.ok(soins(['demon']) >= 1);
});

test('évite la mort ne purifie plus (décembre 2026) : le poison reste', () => {
  const poison = { type: 'poison', chance: 100, niveau: 1, tours: 9 };
  const r = combat([C('A', 150, SOLIDE, { passif: poison })], [C('B', 1, 200, { passif: { type: 'evite_mort' } })], { regles: { maxTours: 5, maxProlong: 0 } });
  const i = r.journal.findIndex(e => e.t === 'protege');
  assert.ok(i > 0, 'protégée');
  assert.ok(r.journal.slice(0, i).some(e => e.k === 'poison'), 'empoisonnée avant');
  assert.ok(r.journal.slice(i).some(e => e.t === 'degats' && e.k === 'poison' && e.c === 1), 'le poison continue après');
});

test('nature Dragon : ses souffles font +25 %', () => {
  const souffle = (natures) => {
    const r = combat([C('a', 10, SOLIDE, { natures }), MAG('Souffle', { type: 'souffle', val: 100 })], [C('b', 1, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } });
    return lignes(r, e => e.t === 'degats' && e.c === 1 && /souffle/i.test(e.txt)).map(e => e.n)[0];
  };
  assert.equal(souffle([]), 100);
  assert.equal(souffle(['dragon']), 125);
});

test('nature Mort-vivant : toute purification le blesse (5 % de ses PV max), la sienne comprise', () => {
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'poison', chance: 100, niveau: 1, tours: 5 } })], [C('B', 1, 1000, { natures: ['mort_vivant'], passif: { type: 'purification', every: 1 } })], { regles: { maxTours: 2, maxProlong: 0 } });
  const blesse = lignes(r, e => e.k === 'purification' && e.t === 'degats' && e.c === 1);
  assert.ok(blesse.length >= 1);
  assert.equal(blesse[0].n, 50);
});

test('nature Chasseur : la malédiction dure 1 tour de plus', () => {
  const maudit = (natures) => combat([C('a', 5, SOLIDE, { passif: { type: 'malediction', chance: 100, val: 3, tours: 2 } })], [C('b', 1, SOLIDE, { natures })], { regles: { maxTours: 1, maxProlong: 0 } });
  const tours = (r) => lignes(r, e => e.c === 1 && /maudit/i.test(e.txt || '')).map(e => e.txt)[0] || '';
  assert.match(tours(maudit([])), /2 tours/);
  assert.match(tours(maudit(['chasseur'])), /3 tours/);
});

test('nature Insecte : 15 % de chances d\'empoisonner à l\'attaque (passif donné par la nature)', () => {
  let poisons = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const r = combat([C('A', 1, SOLIDE, { natures: ['insecte'] })], [C('B', 1, SOLIDE)], { seed, regles: { maxTours: 4, maxProlong: 0 } });
    poisons += lignes(r, e => e.k === 'poison' && e.t === 'statut' && e.c === 1).length;
  }
  assert.ok(poisons > 0 && poisons < 60, `${poisons} poisons sur 120 attaques`);
});

test('nature Bête : rage naturelle sous 30 % de PV, une seule fois', () => {
  const r = combat([C('A', 40, SOLIDE)], [C('B', 5, 100, { natures: ['bete'] })], { regles: { maxTours: 3, maxProlong: 0 } });
  const rages = lignes(r, e => e.c === 1 && /rage/i.test(e.txt || '') && e.t !== 'degats');
  assert.ok(rages.length >= 1, 'enragée');
  const r2 = combat([C('A', 1, SOLIDE)], [C('B', 5, 100, { natures: ['bete'] })], { regles: { maxTours: 3, maxProlong: 0 } });
  assert.equal(lignes(r2, e => e.c === 1 && /rage/i.test(e.txt || '')).length, 0, 'pas sous le seuil : pas de rage');
});

test('nature Golem : son ultime part un tour plus tard (lenteur)', () => {
  const ult = { type: 'degats', val: 500, apres_tours: 2, utilisations: 1 };
  const pv = (natures) => combat([C('A', 0, SOLIDE, { natures, ultime: ult })], [C('B', 0, 100000)], { regles: { maxTours: 2, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.equal(pv([]), 100000 - 500, 'au tour 2');
  assert.equal(pv(['golem']), 100000, 'pas encore au tour 2');
});

test('bourreau et résistance (passifs) : contre une nature, s\'additionnent au reste', () => {
  const pv = (pa, pb, nb) => combat([C('A', 100, SOLIDE, { passif: pa })], [C('B', 0, 100000, { natures: nb, passif: pb })], { regles: { maxTours: 1, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.equal(100000 - pv({ type: 'bourreau', nature: 'machine', val: 30 }, null, ['machine']), 130);
  assert.equal(100000 - pv({ type: 'bourreau', nature: 'machine', val: 30 }, null, ['bete']), 100, 'pas la bonne nature');
  assert.equal(100000 - pv({ type: 'bourreau', nature: 'golem', val: 30 }, null, ['golem']), 120, '+30 % et −10 % du Golem');
  const r = combat([C('A', 100, SOLIDE, { natures: ['dragon'] })], [C('B', 0, 100000, { passif: { type: 'resistance_nature', nature: 'dragon', val: 40 } })], { regles: { maxTours: 1, maxProlong: 0 } });
  assert.equal(100000 - r.journal.at(-1).pv[1], 60);
});

test('natures Démon et Céleste : cycle Machine > Démon > Céleste > Mort-vivant, vol de vie du Démon, Glas sans prise sur le Céleste', () => {
  const pv = (a, b) => combat([C('A', 100, SOLIDE, { natures: a })], [C('B', 0, 100000, { natures: b })], { regles: { maxTours: 1, maxProlong: 0 } }).journal.at(-1).pv[1];
  assert.equal(100000 - pv(['machine'], ['demon']), 110);
  assert.equal(100000 - pv(['demon'], ['celeste']), 110);
  assert.equal(100000 - pv(['celeste'], ['mort_vivant']), 110);
  assert.equal(100000 - pv(['machine'], ['mort_vivant']), 100, 'plus de lien direct');
  const vol = (natures) => combat([C('A', 100, 1000, { natures, passif: { type: 'vol_pct_atq', chance: 100, pctatq: 50 } })], [C('B', 100, SOLIDE)], { regles: { maxTours: 1, maxProlong: 0 } }).journal.at(-1).pv[0];
  assert.ok(vol(['demon']) > vol([]), 'le Démon vole plus de vie');
  const r = combat([C('A', 1, SOLIDE, { passif: { type: 'glas', chance: 100, niveau: 1 } })], [C('B', 1, SOLIDE, { natures: ['celeste'] })], { regles: { maxTours: 2, maxProlong: 0 } });
  assert.ok(lignes(r, e => e.k === 'nature_immunite' && e.s === 'knell').length >= 1);
});

test('vol de vie brut : ni réduction de soins, ni soins des natures ; ne déclenche pas « quand l\'adversaire se soigne »', () => {
  const regles = { maxTours: 2, maxProlong: 0 };
  // A perd des PV, saigne (soins réduits), puis vole 20 PV
  const r = combat([C('A', 1, 1000, { ultime: { type: 'vol_vie', val: 20, apres_tours: 2, utilisations: 1 }, natures: ['sylvestre'] })],
    [C('B', 100, SOLIDE), MAG('Plaie', { type: 'saignement', ciblem: 'adversaire', niveau: 3, tours: 9 }), PIE('Anti-soin', { type: 'adv_soigne' }, { type: 'degats', val: 300 })], { regles });
  const vol = lignes(r, e => e.t === 'soin' && e.c === 0);
  assert.equal(vol.length, 1);
  assert.equal(vol[0].n, 20, '20 volés = 20 repris');
  assert.ok(!r.journal.some(e => /Anti-soin !/.test(e.txt || '')), 'un vol de vie n\'est pas un soin');
  // un vrai soin, lui, déclenche le piège
  const s = combat([C('A', 1, 1000, { ultime: { type: 'soin', val: 20, apres_tours: 2, utilisations: 1 } })],
    [C('B', 100, SOLIDE), PIE('Anti-soin', { type: 'adv_soigne' }, { type: 'degats', val: 300 })], { regles });
  assert.ok(s.journal.some(e => /Anti-soin !/.test(e.txt || '')), 'un soin le déclenche');
});

test('vol de vie : les PV volés passent avant le piège que ses dégâts déclenchent', () => {
  // A, à 20 PV, en vole 20 ; B passe sous 50 % et son piège riposte de 30 : sans les PV volés, A tombait (A joue en premier)
  for (const seed of [2, 3, 4]) {
    const r = combat([C('A', 1, 70, { ultime: { type: 'vol_vie', val: 20, apres_tours: 2, utilisations: 1 } })],
      [C('B', 50, 39), PIE('Riposte', { type: 'proprio_pv_sous', seuilpv: 50 }, { type: 'degats', val: 30 })], { seed, regles: { maxTours: 2, maxProlong: 0 } });
    const j = r.journal, vol = j.findIndex(e => e.t === 'soin' && e.c === 0), rip = j.findIndex(e => /Riposte !/.test(e.txt || ''));
    assert.ok(vol > 0 && rip > vol, 'le vol passe avant la riposte');
    const coup = j.findIndex((e, k) => k > rip && e.t === 'degats' && e.c === 0);
    assert.equal(j[coup].pv[0], 10, '20 + 20 − 30');
  }
});

test('essoufflement : chaque esquive retire 10 points d\'esquive (3 crans au plus), chaque coup encaissé en rend un', () => {
  let vu3 = false, vuReprise = false;
  for (let seed = 1; seed <= 40; seed++) {
    const r = combat([C('a', 2, SOLIDE)], [C('b', 2, SOLIDE, { passif: { type: 'esquive', chance: 75 } })], { seed, regles: { maxTours: 12, maxProlong: 0 } });
    let lvl = 0;
    for (const e of r.journal) {
      if (e.t === 'esquive' && e.c === 1) {
        const next = r.journal[r.journal.indexOf(e) + 1];
        if (lvl < 3) { lvl++; assert.equal(next.t, 'essouffle', `seed ${seed} : une esquive essouffle`); assert.match(next.txt, new RegExp(`esquive −${lvl * 10}\\)`)); }
        if (lvl === 3) vu3 = vu3 || /à bout de souffle/.test(r.journal.find(x => x.t === 'essouffle' && x.lvl === 3)?.txt ?? '');
      }
      if (e.t === 'reprise' && e.c === 1) { assert.ok(e.lvl === lvl - 1, `seed ${seed} : un cran rendu`); lvl--; vuReprise = true; }
    }
  }
  assert.ok(vu3 && vuReprise, 'à bout de souffle, puis reprise');
  // à 75 % au départ, l'essoufflement fait baisser le taux réel d'esquive
  const taux = (essoufflement) => { let att = 0, esq = 0; for (let seed = 1; seed <= 200; seed++) { const g = combat([C('a', 1, SOLIDE)], [C('b', 1, SOLIDE, { passif: { type: 'esquive', chance: 75 } })], { seed, regles: { maxTours: 10, maxProlong: 0, essoufflement } }); g.journal.forEach(e => { if (e.t === 'attaque' && e.c === 0) att++; if (e.t === 'esquive' && e.c === 1) esq++; }); } return esq / att; };
  const sans = taux(0), avec = taux(10);
  assert.ok(Math.abs(sans - 0.75) < 0.06 && avec < sans - 0.08 && avec > 0.4, `esquive ${Math.round(sans * 100)} % sans, ${Math.round(avec * 100)} % avec l'essoufflement`);
});

// ================= Retour de bambou (décembre 2026) =================
const panda = (x = {}, conditions = [{ type: 'esquives', val: 2 }]) => [{ nom: 'Panda', conditions, atq: 20, passif: { type: 'saignement', chance: 0, niveau: 1, tours: 1 }, effets: [{ type: 'retour_esquive', ...x }] }];
const esquiveur = (formes, x = {}) => C('A', 10, SOLIDE, { formes, passif: { type: 'esquive', chance: 100 }, ...x });
const REGLES_BAMBOU = { plafondEsquive: 100, essoufflement: 0, maxTours: 10, maxProlong: 0 };

test('retour de bambou : rend X % des dégâts esquivés, en se transformant pendant l\'attaque adverse', () => {
  const r = combat([esquiveur(panda({ val: 50 }))], [C('B', 30, SOLIDE)], { regles: REGLES_BAMBOU });
  assert.deepEqual(lignes(r, e => e.k === 'bambou_reserve').map(e => e.n), [30, 60]);
  const coups = lignes(r, e => e.t === 'degats' && e.k === 'bambou');
  assert.equal(coups.length, 1, 'une seule fois');
  assert.deepEqual([coups[0].c, coups[0].n], [1, 30], '50 % de 60');
  const i = r.journal.findIndex(e => e.k === 'transformation');
  assert.equal(r.journal[i - 1].k, 'bambou_reserve', 'juste après l\'esquive');
});

test('retour de bambou : plafonné, et sans esquive ni dégâts ni contrecoup', () => {
  const fort = combat([esquiveur(panda())], [C('B', 500, SOLIDE)], { regles: REGLES_BAMBOU });
  assert.equal(lignes(fort, e => e.t === 'degats' && e.k === 'bambou')[0].n, 80);
  const vide = combat([C('A', 10, 1000, { formes: panda({}, [{ type: 'pv_sous', val: 90 }]) })], [C('B', 60, SOLIDE)], { regles: REGLES_BAMBOU });
  assert.equal(transfos(vide).length, 1);
  assert.equal(lignes(vide, e => ['bambou', 'dodo', 'dodo_tour'].includes(e.k)).length, 0);
});

test('retour de bambou : contrecoup, une attaque sautée puis deux attaques à -30 % d\'ATQ, non purifiable', () => {
  const purif = MAG('Pur', { type: 'purification', fois: 9, every: 1 });
  const r = combat([esquiveur(panda()), purif], [C('B', 30, SOLIDE)], { regles: REGLES_BAMBOU });
  assert.equal(lignes(r, e => e.k === 'dodo_tour' && e.c === 0).length, 1, 'une attaque sautée');
  const apres = r.journal.slice(r.journal.findIndex(e => e.k === 'dodo_tour'));
  const atq = apres.filter(e => e.t === 'attaque' && e.c === 0).map(e => e.atq[0]);
  assert.deepEqual(atq.slice(0, 4), [14, 14, 20, 20]);
});

test('retour de bambou : s\'il fait tomber l\'attaquant, le combat s\'arrête là', () => {
  const r = combat([esquiveur(panda())], [C('B', 30, 25, { passif: { type: 'multi_frappe', chance: 100, frappes: 4 } })], { regles: REGLES_BAMBOU });
  assert.equal(r.gagnant, 0);
  const i = r.journal.findIndex(e => e.k === 'bambou' && e.t === 'degats');
  assert.equal(r.journal.slice(i).filter(e => e.t === 'frappe' || e.t === 'esquive').length, 0);
});
