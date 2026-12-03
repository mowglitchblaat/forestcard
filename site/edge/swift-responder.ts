// @ts-nocheck
// GENERATED FILE: do not edit. Source: apps/edge/src/swift-responder.js (forestcard-rework).
// Paste this whole file in Supabase > Edge Functions > swift-responder, then Deploy.
//#region ../../packages/engine/src/model/levels.ts
const DEFAULT_LEVELS = {
	poison: [
		4,
		8,
		14
	],
	saignement: [
		3,
		5,
		8
	],
	saignementSoin: [
		25,
		50,
		75
	],
	brulure: [
		2,
		4,
		7
	],
	calcination: 100,
	fatigue: [
		15,
		30,
		50
	],
	fractureChance: [
		15,
		30,
		50
	],
	fractureAtq: [
		10,
		20,
		30
	],
	glas: [
		5,
		8,
		12
	],
	gel: [
		20,
		50,
		50
	],
	gelEclat: 20,
	malediction: 3,
	faiblesse: 25,
	faiblesseTours: 2,
	critique: 50,
	foudre: 40,
	embrasementAtq: 30,
	embrasementCalcination: 10,
	fureurPct: 5,
	fureurMax: 50,
	sangsue: [
		20,
		35,
		50
	],
	injection: 50,
	surchargeAuto: 10,
	surchargeAtq: 40,
	surchargeEnchainement: 60,
	accumulateurCharges: 3,
	accumulateurBonus: 50,
	brisure: 2,
	etreinte: 1,
	visee: 50,
	forgeMax: 3,
	forgeStatMin: 10,
	forgeStatMax: 20,
	forgeValeurMin: 10,
	forgeValeurMax: 25,
	forgeChanceMin: 3,
	forgeChanceMax: 8,
	forgePlafondChance: 90,
	forgeDeclenchement: 15,
	filsSeuil: 5,
	filsPas: 15,
	filsCout: 10
};
const MAX_LEVEL = 3;
function levelTable(given) {
	const t = {
		...DEFAULT_LEVELS,
		poison: [...DEFAULT_LEVELS.poison],
		saignement: [...DEFAULT_LEVELS.saignement],
		saignementSoin: [...DEFAULT_LEVELS.saignementSoin],
		brulure: [...DEFAULT_LEVELS.brulure],
		fatigue: [...DEFAULT_LEVELS.fatigue],
		fractureChance: [...DEFAULT_LEVELS.fractureChance],
		fractureAtq: [...DEFAULT_LEVELS.fractureAtq],
		glas: [...DEFAULT_LEVELS.glas],
		gel: [...DEFAULT_LEVELS.gel],
		sangsue: [...DEFAULT_LEVELS.sangsue]
	};
	if (!given || typeof given !== "object") return t;
	for (const key of Object.keys(DEFAULT_LEVELS)) {
		const v = given[key];
		const def = DEFAULT_LEVELS[key];
		if (Array.isArray(def)) {
			if (!Array.isArray(v)) continue;
			const row = t[key];
			for (let i = 0; i < 3; i++) {
				const n = +v[i];
				if (Number.isFinite(n) && n >= 0) row[i] = n;
			}
		} else {
			const n = +v;
			if (Number.isFinite(n) && n >= 0) t[key] = n;
		}
	}
	return t;
}
const at = (row, level) => row[Math.min(3, Math.max(1, level)) - 1];
const addLevels = (a, b) => Math.min(3, a + b);
function nearestLevel(row, v) {
	if (!(v > 0)) return 1;
	let best = 1;
	let gap = Infinity;
	row.forEach((x, i) => {
		const g = Math.abs(x - v);
		if (g < gap) {
			gap = g;
			best = i + 1;
		}
	});
	return best;
}
const num$6 = (v) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) ? n : 0;
};
function explicitLevel(v) {
	const n = parseInt(String(v), 10);
	return n >= 1 && n <= 3 ? n : 0;
}
function legacyLevel(kind, e) {
	const d = DEFAULT_LEVELS;
	switch (kind) {
		case "poison": return nearestLevel(d.poison, num$6(e.degtour));
		case "saignement": return nearestLevel(d.saignement, num$6(e.pctpv));
		case "brulure": return nearestLevel(d.brulure, num$6(e.pctpv));
		case "fatigue": return nearestLevel(d.fatigue, num$6(e.fatval));
		case "fracture": return nearestLevel(d.fractureChance, num$6(e.fchance));
		case "glas": return nearestLevel(d.glas, num$6(e.glasv));
	}
}
const levelOf$1 = (kind, e) => explicitLevel(e.niveau) || legacyLevel(kind, e);
function rageFatigueLevel(e) {
	const set = explicitLevel(e.fatniv);
	if (set) return set;
	const bonus = num$6(e.ragev);
	return bonus <= 5 ? 1 : bonus <= 12 ? 2 : 3;
}

//#endregion
//#region ../../packages/engine/src/mechanics/double-damage.ts
const doubleDamageState = () => ({ doublings: [] });
const doublingsOf = (a) => a.status.doublings.filter((d) => d.turns > 0).length;
const damageFactor = (a) => 2 ** doublingsOf(a);
function doubleDamageEnd(_c, s) {
	s.status.doublings.forEach((d) => d.turns--);
	s.status.doublings = s.status.doublings.filter((d) => d.turns > 0);
}
function doubleDamageEffect({ c, e, o, onUndo }) {
	const doubling = { turns: Math.max(1, Math.floor(+(e.tours ?? 0) || 1)) };
	o.status.doublings.push(doubling);
	onUndo(() => {
		o.status.doublings = o.status.doublings.filter((d) => d !== doubling);
	});
	emit(c, {
		type: "damageDoubled",
		side: id(c, o),
		factor: damageFactor(o)
	});
}
const effects$58 = { double_degats: { run: doubleDamageEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/mist.ts
const mistState = () => ({ mist: null });
function mistTakes(c, dst, status, again) {
	const m = dst.status.mist;
	if (!m || dst.hp <= 0) return false;
	if (m.level < 2) {
		emit(c, {
			type: "mistBlocked",
			side: id(c, dst),
			status
		});
		return true;
	}
	dst.status.mist = null;
	const back = opponent(c, dst);
	emit(c, {
		type: "mistReturned",
		side: id(c, dst),
		to: id(c, back),
		status
	});
	emit(c, {
		type: "mistFaded",
		side: id(c, dst)
	});
	if (back.hp > 0) again(back);
	return true;
}
function mistEffect({ c, e, o, onUndo }) {
	const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
	if (chance < 100 && !roll(c, chance)) {
		emit(c, {
			type: "mistMissed",
			side: id(c, o)
		});
		return;
	}
	const turns = Math.max(1, parseInt(String(e.tours), 10) || 1);
	const now = o.status.mist;
	const mist = now ? {
		level: 2,
		turns: Math.max(now.turns, turns)
	} : {
		level: 1,
		turns
	};
	o.status.mist = mist;
	emit(c, {
		type: "mistRaised",
		side: id(c, o),
		level: mist.level,
		turns: mist.turns
	});
	onUndo(() => {
		if (o.status.mist !== mist) return;
		o.status.mist = null;
		emit(c, {
			type: "mistFaded",
			side: id(c, o)
		});
	});
}
function mistEnd(c, s) {
	const m = s.status.mist;
	if (m && --m.turns <= 0) {
		s.status.mist = null;
		emit(c, {
			type: "mistFaded",
			side: id(c, s)
		});
	}
}
const effects$57 = { brume: { run: mistEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/contamination.ts
const contaminationState = () => ({
	contamination: null,
	weakness: null
});
const contaminationExtra = (s) => s.status.contamination ? 1 : 0;
function prolong(s) {
	const z = s.status;
	let n = 0;
	const more = (x) => {
		x.turns++;
		n++;
	};
	z.dots.forEach(more);
	z.bleeds.forEach(more);
	z.curses.forEach(more);
	z.fatigues.forEach(more);
	z.fractures.forEach(more);
	z.frosts.forEach(more);
	z.rootings.forEach(more);
	if (z.charm) more(z.charm);
	return n;
}
function contaminate(c, d, turnsIn) {
	if (mistTakes(c, d, "contamination", (t) => contaminate(c, t, turnsIn))) return;
	const turns = Math.max(1, turnsIn);
	const prolonged = prolong(d);
	const now = d.status.contamination;
	if (now) now.turns = Math.max(now.turns, turns);
	else d.status.contamination = { turns };
	emit(c, {
		type: "contaminated",
		side: id(c, d),
		stacked: !!now,
		turns: d.status.contamination.turns,
		prolonged
	});
	vaporize(c, d);
}
function vaporize(c, s) {
	if (!s.status.contamination || s.hp <= 0) return;
	const blazed = !!s.status.blaze;
	const burnt = s.status.dots.some((z) => z.kind === "brûlure");
	if (!blazed && !burnt) return;
	if (blazed) putOutBlaze(c, s, "water");
	if (burnt) s.status.dots = s.status.dots.filter((z) => z.kind !== "brûlure");
	emit(c, {
		type: "vaporized",
		side: id(c, s),
		what: blazed && burnt ? "both" : blazed ? "blaze" : "burn"
	});
	if (burnt) emit(c, {
		type: "statusEnded",
		side: id(c, s),
		status: "burn"
	});
	weaken(c, s);
}
function weaken(c, s) {
	const pct = c.levels.faiblesse;
	const turns = Math.max(1, c.levels.faiblesseTours);
	const now = s.status.weakness;
	if (now) {
		now.pct = Math.max(now.pct, pct);
		now.turns = Math.max(now.turns, turns);
	} else s.status.weakness = {
		pct,
		turns
	};
	const w = s.status.weakness;
	emit(c, {
		type: "weakened",
		side: id(c, s),
		stacked: !!now,
		pct: w.pct,
		turns: w.turns
	});
}
const weakened = (s, n) => s.status.weakness ? round(n * (100 + s.status.weakness.pct) / 100) : n;
function contaminationEnd(c, s) {
	const z = s.status;
	if (z.contamination && --z.contamination.turns <= 0) {
		z.contamination = null;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "contamination"
		});
	}
	if (z.weakness && --z.weakness.turns <= 0) {
		z.weakness = null;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "weakness"
		});
	}
}
const turnsOf$9 = (e) => +e.tours || 2;
function contaminationEffect({ c, e, statusTarget }) {
	contaminate(c, statusTarget(), turnsOf$9(e));
}
function contaminationOnHit(c, q, d) {
	if (roll(c, q.chance)) contaminate(c, d, turnsOf$9(q));
}
const effects$56 = { contamination: {
	run: contaminationEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/gag.ts
const gagState = () => ({ gag: null });
const value = (v, fallback) => v == null || v === "" ? fallback : Math.max(0, +v || 0);
const gagOf = (e) => ({
	turns: Math.max(1, parseInt(String(e.tours), 10) || 3),
	hammer: value(e.marteau, 30),
	hammerPct: value(e.marteaupct, 30),
	tnt: value(e.tnt, 30),
	tntDamage: value(e.tntdeg, 15),
	banana: value(e.banane, 25),
	bananaPct: value(e.bananepct, 75)
});
function placeGag(c, d, e) {
	if (mistTakes(c, d, "gag", (t) => placeGag(c, t, e))) return;
	const g = gagOf(e);
	g.turns += contaminationExtra(d);
	const now = d.status.gag;
	d.status.gag = now ? {
		turns: Math.max(now.turns, g.turns),
		hammer: Math.max(now.hammer, g.hammer),
		hammerPct: Math.max(now.hammerPct, g.hammerPct),
		tnt: Math.max(now.tnt, g.tnt),
		tntDamage: Math.max(now.tntDamage, g.tntDamage),
		banana: Math.max(now.banana, g.banana),
		bananaPct: Math.max(now.bananaPct, g.bananaPct)
	} : g;
	const z = d.status.gag;
	emit(c, {
		type: "gagged",
		side: id(c, d),
		stacked: !!now,
		turns: z.turns,
		hammer: z.hammer,
		tnt: z.tnt,
		banana: z.banana
	});
}
function gagHammer(c, { a, d, ia }) {
	const g = a.status.gag;
	if (!g || !roll(c, g.hammer)) return void 0;
	emit(c, {
		type: "gagSprung",
		side: ia,
		gag: "marteau"
	});
	const n = damage(c, d, a, round(Math.max(0, a.atq) * g.hammerPct / 100));
	emit(c, {
		type: "damaged",
		side: ia,
		amount: n,
		cause: "gag"
	});
	return "stop";
}
function gagTnt(c, s) {
	const g = s.status.gag;
	if (!g || !roll(c, g.tnt)) return false;
	emit(c, {
		type: "gagSprung",
		side: id(c, s),
		gag: "tnt"
	});
	const n = damage(c, opponent(c, s), s, g.tntDamage);
	emit(c, {
		type: "damaged",
		side: id(c, s),
		amount: n,
		cause: "gag"
	});
	return true;
}
function gagOnDefence(c, a, d, avoided, how) {
	const g = d.status.gag;
	if (!g || d.hp <= 0 || !roll(c, g.banana)) return false;
	emit(c, {
		type: "gagSprung",
		side: id(c, d),
		gag: how
	});
	const n = damage(c, a, d, round(Math.max(0, avoided) * g.bananaPct / 100));
	emit(c, {
		type: "damaged",
		side: id(c, d),
		amount: n,
		cause: "gag"
	});
	return true;
}
const gagOnDodge = (c, at) => gagOnDefence(c, at.a, at.d, at.a.atq, "banane");
const gagOnBlock = (c, at, blockedDamage) => gagOnDefence(c, at.a, at.d, blockedDamage, "enclume");
function gagEnd(c, s) {
	const g = s.status.gag;
	if (g && --g.turns <= 0) {
		s.status.gag = null;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "gag"
		});
	}
}
function gagEffect({ c, e, statusTarget }) {
	placeGag(c, statusTarget(), e);
}
function gagOnHit(c, q, d) {
	if (roll(c, q.chance)) placeGag(c, d, q);
}
const effects$55 = { gag: { run: gagEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/charm.ts
const charmState = () => ({ charm: null });
const turnsOf$8 = (e) => Math.max(1, parseInt(String(e.tours), 10) || 2);
function charm(c, d, turnsIn) {
	if (mistTakes(c, d, "charm", (t) => charm(c, t, turnsIn))) return;
	const turns = turnsIn + contaminationExtra(d);
	const now = d.status.charm;
	if (now) now.turns = Math.max(now.turns, turns);
	else d.status.charm = { turns };
	emit(c, {
		type: "charmed",
		side: id(c, d),
		stacked: !!now,
		turns: d.status.charm.turns
	});
}
function charmedStrike(c, { a, ia, idd }, st) {
	if (!a.status.charm || st.blocked || st.n <= 0) return void 0;
	const pct = Math.floor(c.random() * 66);
	const before = st.n;
	st.n = round(st.n * pct / 100);
	emit(c, {
		type: "charmHeld",
		side: ia,
		target: idd,
		pct,
		before,
		after: st.n
	});
}
function charmEnd(c, s) {
	const z = s.status.charm;
	if (z && --z.turns <= 0) {
		s.status.charm = null;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "charm"
		});
	}
}
function charmEffect({ c, e, o, statusTarget }) {
	const t = statusTarget();
	if (t.hp <= 0) return;
	const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
	if (chance < 100 && !roll(c, chance)) {
		emit(c, {
			type: "charmResisted",
			side: id(c, t),
			by: id(c, o)
		});
		return;
	}
	charm(c, t, turnsOf$8(e));
}
function charmOnHit(c, q, d) {
	if (roll(c, q.chance)) charm(c, d, turnsOf$8(q));
}
const effects$54 = { charme: {
	run: charmEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/combat/sources.ts
function attackSources(a, keep) {
	const groups = /* @__PURE__ */ new Map();
	for (const q of [...a.passives, ...a.status.attackEffects]) {
		const t = q.type;
		if (t === void 0 || !keep(q)) continue;
		const g = groups.get(t);
		if (g) g.push(q);
		else groups.set(t, [q]);
	}
	return [...groups.values()];
}
function mergedSource(c, sources, empty) {
	const chance = (q) => q.chance == null || q.chance === "" ? empty : Math.max(0, +raw(q.chance) || 0);
	const total = sources.reduce((n, q) => n + chance(q), 0);
	if (!(total > 0) || !roll(c, Math.min(100, total))) return void 0;
	let u = c.random() * total;
	let source = sources[sources.length - 1];
	for (const q of sources) {
		if (u < chance(q)) {
			source = q;
			break;
		}
		u -= chance(q);
	}
	return {
		...source,
		chance: 100
	};
}

//#endregion
//#region ../../packages/engine/src/mechanics/attack-effects.ts
const attackEffectsState = () => ({ attackEffects: [] });
function grantAttackEffect(o, attackEffect, fromMagic) {
	o.status.attackEffects.push(attackEffect);
	if (fromMagic) o.magicDeltas.push({ undo: () => {
		o.status.attackEffects = o.status.attackEffects.filter((z) => z !== attackEffect);
	} });
}
function attackEffectGrant({ c, e, o, fromMagic }) {
	const attackEffect = {
		...e,
		type: e.type.slice(4)
	};
	grantAttackEffect(o, attackEffect, fromMagic);
	emit(c, {
		type: "attackEffectGranted",
		side: id(c, o),
		effect: attackEffect.type,
		chance: attackEffect.chance
	});
}
const effects$53 = {
	atk_fatigue: { run: attackEffectGrant },
	atk_detonation: { run: attackEffectGrant },
	atk_enchainement: { run: attackEffectGrant },
	atk_brulure: { run: attackEffectGrant },
	atk_poison: { run: attackEffectGrant },
	atk_etourdir: { run: attackEffectGrant },
	atk_saignement: { run: attackEffectGrant },
	atk_malediction: { run: attackEffectGrant },
	atk_fracture: { run: attackEffectGrant },
	atk_gel: { run: attackEffectGrant },
	atk_glas: { run: attackEffectGrant },
	atk_enracinement: { run: attackEffectGrant },
	atk_contamination: { run: attackEffectGrant },
	atk_cisaillement: { run: attackEffectGrant },
	atk_critique: { run: attackEffectGrant },
	atk_foudre: { run: attackEffectGrant },
	atk_headshot: { run: attackEffectGrant },
	atk_fils: { run: attackEffectGrant },
	atk_gag: { run: attackEffectGrant },
	atk_fauche: { run: attackEffectGrant },
	atk_laser: { run: attackEffectGrant },
	atk_charme: { run: attackEffectGrant }
};

//#endregion
//#region ../../packages/engine/src/mechanics/execution.ts
const executionState = () => ({
	executionMarks: 0,
	executionThreshold: 0,
	markingStatuses: {}
});
const MARKING_STATUSES = [
	"saignement",
	"brulure",
	"poison"
];
function markingStatuses(d, q) {
	const chance = parseInt(String(q?.chancemarque), 10);
	if (!q || !Number.isFinite(chance) || chance <= 0) return;
	const kinds = q.statmarque === "tous" ? MARKING_STATUSES : MARKING_STATUSES.filter((k) => k === q.statmarque);
	for (const k of kinds) d.status.markingStatuses[k] = Math.max(d.status.markingStatuses[k] ?? 0, chance);
}
function mark(c, d, n, threshold, q) {
	if (d.hp <= 0) return;
	const pct = parseInt(String(threshold), 10);
	if (Number.isFinite(pct) && pct > 0) d.status.executionThreshold = Math.max(d.status.executionThreshold, pct);
	markingStatuses(d, q);
	for (let k = 0; k < n && d.status.executionMarks < 3; k++) {
		d.status.executionMarks++;
		emit(c, {
			type: "markReceived",
			side: id(c, d),
			marks: d.status.executionMarks
		});
	}
}
function execute(c, a, d) {
	emit(c, {
		type: "executed",
		side: id(c, d)
	});
	c.executing = 1;
	const n = damage(c, a, d, d.hp);
	c.executing = 0;
	d.status.executionMarks = 0;
	emit(c, {
		type: "damaged",
		side: id(c, d),
		amount: n,
		cause: "execution"
	});
	return n;
}
function statusDamageMarks(c, s, status) {
	const chance = s.status.markingStatuses[status];
	if (!chance || s.hp <= 0 || s.status.executionMarks >= 3) return;
	if (roll(c, chance)) mark(c, s, 1, 0);
}
const executesNow = (d, n) => d.hp > 0 && d.status.executionMarks >= 3 && d.hp - n < d.maxHp * (d.status.executionThreshold || 10) / 100;
function executionMarks(c, { a, d }) {
	const g = attackSources(a, (q) => q.type === "execution")[0];
	if (!g || d.hp <= 0) return void 0;
	const first = g[0];
	if (g.length === 1) {
		if (roll(c, first.chance == null || first.chance === "" ? 100 : +first.chance)) mark(c, d, 1, first.seuilexec, first);
	} else {
		const q = mergedSource(c, g, 100);
		if (q) mark(c, d, 1, q.seuilexec, q);
	}
}
function executionEffect({ c, e, o, fromMagic }) {
	const attackEffect = {
		type: "execution",
		chance: e.chance == null || e.chance === "" ? 100 : +e.chance || 0,
		seuilexec: e.seuilexec,
		statmarque: e.statmarque,
		chancemarque: e.chancemarque
	};
	grantAttackEffect(o, attackEffect, fromMagic);
	emit(c, {
		type: "executionPrepared",
		side: id(c, o),
		chance: attackEffect.chance
	});
}
function marksEffect({ c, e, x, onUndo }) {
	const before = x.status.executionMarks;
	const marking = { ...x.status.markingStatuses };
	mark(c, x, Math.max(1, parseInt(String(e.nbmarques), 10) || 1), e.seuilexec, e);
	const added = x.status.executionMarks - before;
	if (JSON.stringify(marking) !== JSON.stringify(x.status.markingStatuses)) onUndo(() => {
		x.status.markingStatuses = marking;
	});
	if (added > 0) onUndo(() => {
		if (x.hp <= 0) return;
		x.status.executionMarks = Math.max(0, x.status.executionMarks - added);
		emit(c, {
			type: "marksLost",
			side: id(c, x),
			count: added,
			marks: x.status.executionMarks
		});
	});
}
const effects$52 = {
	execution: { run: executionEffect },
	execution_direct: {
		run: marksEffect,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/frost.ts
const frostState = () => ({ frosts: [] });
const cancelAt = (c, f) => Math.min(100, Math.round(at(c.levels.gel, f.level) * f.boost / 100));
const shatterDamage = (c, f) => Math.round(c.levels.gelEclat * f.boost / 100);
const frostDodgeMalus = (c, s) => {
	const f = s.status.frosts[0];
	return f ? cancelAt(c, f) : 0;
};
const num$5 = (v, d) => {
	const n = parseInt(String(v), 10);
	return Number.isFinite(n) && n >= 0 ? n : d;
};
function freeze(c, d, turns, levels = 1, boost = 100) {
	if (livingWeaponTakes(c, d, "frost")) return;
	if (mistTakes(c, d, "frost", (t) => freeze(c, t, turns, levels, boost))) return;
	if (putOutBlaze(c, d, "ice")) return;
	if (d.status.dots.some((z) => z.kind === "brûlure")) {
		d.status.dots = d.status.dots.filter((z) => z.kind !== "brûlure");
		emit(c, {
			type: "fireExtinguished",
			side: id(c, d)
		});
		emit(c, {
			type: "statusEnded",
			side: id(c, d),
			status: "burn"
		});
		return;
	}
	const now = d.status.frosts[0];
	const f = now ?? {
		level: 0,
		boost: 0,
		turns: 0
	};
	const wanted = Math.min(3, f.level + Math.max(1, levels));
	const held = wanted >= 3 && d.status.solidTurns > 0;
	f.level = held ? Math.max(f.level, 2) : wanted;
	f.boost = Math.max(f.boost, boost);
	f.turns = Math.max(f.turns, Math.max(1, turns) + contaminationExtra(d));
	if (!now) d.status.frosts = [f];
	emit(c, {
		type: "frozen",
		side: id(c, d),
		level: f.level,
		cancelChance: cancelAt(c, f),
		turns: f.turns,
		held
	});
}
function thaw(c, d) {
	const f = d.status.frosts[0];
	if (!f) return;
	f.level--;
	emit(c, {
		type: "thawed",
		side: id(c, d),
		level: f.level
	});
	if (f.level <= 0) {
		d.status.frosts = [];
		emit(c, {
			type: "statusEnded",
			side: id(c, d),
			status: "frost"
		});
	}
}
function shatter(c, d, cause) {
	const f = d.status.frosts[0];
	if (!f) return;
	d.status.frosts = [];
	emit(c, {
		type: "frostShattered",
		side: id(c, d),
		cause
	});
	const hit = shatterDamage(c, f);
	if (hit > 0 && d.hp > 0) {
		const n = damage(c, opponent(c, d), d, hit);
		emit(c, {
			type: "damaged",
			side: id(c, d),
			amount: n,
			cause: "shatter"
		});
	}
	emit(c, {
		type: "statusEnded",
		side: id(c, d),
		status: "frost"
	});
}
function frozen(c, { a, ia }) {
	const f = a.status.frosts[0];
	if (!f) return void 0;
	if (f.level >= 3) {
		emit(c, {
			type: "cannotAttack",
			side: ia,
			reason: "glaciation"
		});
		shatter(c, a, "glaciation");
		return "stop";
	}
	if (roll(c, cancelAt(c, f))) {
		emit(c, {
			type: "cannotAttack",
			side: ia,
			reason: "frozen"
		});
		return "stop";
	}
}
function frostsEnd(c, s) {
	s.status.frosts = s.status.frosts.filter((f) => {
		if (--f.turns > 0) return true;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "frost"
		});
		return false;
	});
}
const laid$1 = (q) => num$5(q.tours, 1) || 1;
function frostEffect({ c, e, statusTarget }) {
	freeze(c, statusTarget(), laid$1(e));
}
function frostOnHit(c, q, d) {
	if (roll(c, q.chance)) freeze(c, d, laid$1(q));
}
const effects$51 = { gel: {
	run: frostEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/curse.ts
const curseState = () => ({
	curses: [],
	curseLostTotal: 0,
	embraceGiven: 0
});
const atqLostToCurses = (s) => s.status.curses.reduce((q, z) => q + z.lost, 0);
function curse(c, dst, turns) {
	if (mistTakes(c, dst, "curse", (t) => curse(c, t, turns))) return;
	const stacked = dst.status.curses.length > 0;
	turns = Math.max(1, turns) + contaminationExtra(dst);
	dst.status.curses.push({
		lost: 0,
		turns,
		pending: true
	});
	emit(c, {
		type: "curseApplied",
		side: id(c, dst),
		stacked,
		amount: c.levels.malediction,
		count: dst.status.curses.length,
		turns
	});
}
function liftCurse(c, s, z, cause) {
	s.status.curses = s.status.curses.filter((y) => y !== z);
	if (z.lost > 0) {
		s.atq += z.lost;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: z.lost,
			cause
		});
	}
}
function curseFading(c, s) {
	const ending = s.status.curses.filter((z) => !z.pending && --z.turns <= 0);
	for (const z of ending) liftCurse(c, s, z, "curseFading");
	if (ending.length && !s.status.curses.length) emit(c, {
		type: "statusEnded",
		side: id(c, s),
		status: "curse"
	});
}
function curseTicks(c, s) {
	for (const z of s.status.curses) {
		if (s.hp <= 0 || over(c)) return "stop";
		if (!z.pending) continue;
		z.pending = false;
		const loss = Math.min(c.levels.malediction, Math.max(0, s.atq));
		z.lost = loss;
		s.atq -= loss;
		s.status.curseLostTotal += loss;
		if (loss > 0) emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: -loss,
			cause: "curseTick"
		});
	}
	if (s.hp <= 0) return "stop";
}
const turnsOf$7 = (e) => +e.tours || 1;
function curseEffect({ c, e, statusTarget }) {
	curse(c, statusTarget(), turnsOf$7(e));
}
function curseOnHit(c, q, d) {
	if (roll(c, q.chance)) curse(c, d, turnsOf$7(q));
}
function cursedEmbrace(c, { a, d, ia }) {
	if (d.status.embraceGiven <= 0 && !d.passives.some((p) => p.type === "etreinte_maudite")) return void 0;
	let taken = 0;
	for (const z of a.status.curses) {
		if (z.pending) continue;
		const more = Math.min(Math.max(0, c.levels.etreinte), Math.max(0, a.atq));
		if (more <= 0) continue;
		z.lost += more;
		a.atq -= more;
		a.status.curseLostTotal += more;
		taken += more;
	}
	if (taken > 0) emit(c, {
		type: "statChanged",
		side: ia,
		stat: "atq",
		delta: -taken,
		cause: "curseEmbrace"
	});
}
function embraceEffect({ c, o, onUndo }) {
	o.status.embraceGiven++;
	emit(c, {
		type: "embraceGiven",
		side: id(c, o)
	});
	onUndo(() => {
		o.status.embraceGiven = Math.max(0, o.status.embraceGiven - 1);
	});
}
function willBreakEffect({ c, o, x }) {
	if (x.hp <= 0) return;
	const lost = x.status.curseLostTotal;
	const raw = Math.max(0, round(lost * c.levels.brisure));
	emit(c, {
		type: "willBroken",
		side: id(c, o),
		target: id(c, x),
		lost,
		amount: raw
	});
	if (raw <= 0) return;
	const n = damage(c, o, x, summonsShield(c, x, raw));
	emit(c, {
		type: "damaged",
		side: id(c, x),
		amount: n,
		cause: "willBreak"
	});
}
const effects$50 = {
	malediction: {
		run: curseEffect,
		undoesStatuses: "target"
	},
	brisure_volonte: {
		run: willBreakEffect,
		withoutTarget: true
	},
	etreinte_maudite: { run: embraceEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/random.ts
function randomEffectEffect({ c, e, o, x }) {
	const k = Math.max(1, e.nbalea || e.fois || 1);
	for (let i = 0; i < k && !over(c); i++) randomEffect(c, o, x);
}
function randomEveryTurn(c, s, p) {
	if ((!p.every || c.round % raw(p.every) === 0) && roll(c, p.chance == null || p.chance === "" ? 100 : p.chance) && !over(c)) {
		const previousSource = c.source;
		c.source = "passif";
		randomEffect(c, s, opponent(c, s));
		c.source = previousSource;
	}
}
const drawers = (c) => {
	const ri = (a, b) => a + Math.floor(c.random() * (b - a + 1));
	const pv = (b, a, z) => Math.max(1, round(b * ri(a, z) / 100));
	return {
		ri,
		pv
	};
};
function randomEffectPool(c, o, x) {
	const { ri, pv } = drawers(c);
	return [
		["atqUp", () => ({
			type: "atq_mod",
			cible: "soi",
			val: ri(15, 40),
			u: "pct"
		})],
		["atqDown", () => ({
			type: "atq_mod",
			cible: "adversaire",
			val: -ri(15, 40),
			u: "pct"
		})],
		["maxHpUp", () => ({
			type: "pv_mod",
			cible: "soi",
			val: ri(10, 30),
			u: "pct"
		})],
		["maxHpDown", () => ({
			type: "pv_mod",
			cible: "adversaire",
			val: -ri(10, 30),
			u: "pct"
		})],
		["heal", () => ({
			type: "soin",
			val: ri(15, 35),
			u: "pct"
		})],
		["directDamage", () => ({
			type: "degats",
			val: pv(x.maxHp, 8, 20)
		})],
		["lifeSteal", () => ({
			type: "vol_vie",
			val: pv(x.maxHp, 6, 15)
		})],
		["attackCancelled", () => ({ type: "annule_attaque" })],
		["doubleDamage", () => ({
			type: "double_degats",
			tours: ri(1, 2)
		})],
		["reflect", () => ({
			type: "renvoi",
			val: ri(30, 70),
			tours: ri(1, 3)
		})],
		["trapImmunity", () => ({
			type: "insensible_piege",
			tours: ri(1, 3)
		})],
		["delayedDamage", () => ({
			type: "degats_tours",
			val: pv(x.maxHp, 15, 30),
			tours: ri(2, 3)
		})],
		["swapAtq", () => ({ type: "echange_atq" })],
		["swapHp", () => ({ type: "echange_pv" })],
		["swapAll", () => ({ type: "echange_tout" })],
		["swapAtqHp", () => ({
			type: "echange_atq_def",
			ciblem: "adversaire"
		})],
		["poison", () => ({
			type: "poison_effet",
			ciblem: "adversaire",
			degtour: pv(x.maxHp, 3, 6),
			tours: ri(2, 4)
		})],
		["burn", () => ({
			type: "brulure_effet",
			ciblem: "adversaire",
			pctpv: ri(3, 8),
			tours: ri(2, 4)
		})],
		["stun", () => ({
			type: "etourdir_effet",
			ciblem: "adversaire",
			tours: ri(1, 2)
		})],
		["curse", () => ({
			type: "malediction",
			ciblem: "adversaire",
			val: pv(o.atq, 10, 25),
			tours: ri(2, 4)
		})],
		["bleed", () => ({
			type: "saignement",
			ciblem: "adversaire",
			pctpv: ri(3, 7),
			reducsoin: ri(30, 60),
			tours: ri(2, 4)
		})],
		["breath", () => ({
			type: "souffle",
			val: pv(o.maxHp, 4, 10),
			statut: [
				"brulure",
				"gel",
				"malediction",
				"poison",
				"saignement",
				"fatigue"
			][ri(0, 5)],
			chance: ri(40, 80),
			sval: ri(5, 15),
			tours: ri(2, 3)
		})],
		["executionAttack", () => ({
			type: "execution",
			chance: ri(30, 60),
			seuilexec: ri(8, 15)
		})],
		["executionMarks", () => ({
			type: "execution_direct",
			nbmarques: ri(1, 2),
			seuilexec: ri(8, 15)
		})],
		["transcendence", () => ({
			type: "transcendance",
			tours: ri(2, 4),
			patq: ri(10, 20),
			ppv: ri(10, 20),
			vv1: 10,
			vv2: 20,
			vv3: 30
		})],
		["solidification", () => ({
			type: "solidification",
			chance: ri(50, 100),
			tours: ri(1, 3)
		})],
		["frost", () => ({
			type: "gel",
			ciblem: "adversaire",
			annul: ri(30, 60),
			eclat: ri(10, 30),
			tours: ri(2, 3)
		})],
		["fracture", () => ({
			type: "fracture",
			ciblem: "adversaire",
			fchance: ri(40, 70),
			degfrac: pv(o.maxHp, 3, 8),
			tours: ri(2, 3)
		})],
		["fatigue", () => ({
			type: "fatigue",
			ciblem: "adversaire",
			fatval: ri(15, 35),
			u: "pct",
			fattours: ri(2, 3)
		})],
		["rage", () => ({
			type: "rage",
			ragev: ri(20, 50),
			u: "pct",
			ragetours: ri(2, 3),
			fatval: ri(15, 30),
			fattours: ri(1, 2)
		})],
		["purification", () => ({
			type: "purification",
			cible: "soi"
		})],
		["regen", () => ({
			type: "soin_tours",
			val: ri(5, 12),
			u: "pct",
			tours: ri(2, 4)
		})],
		["dodgeUp", () => ({
			type: "esquive_mod",
			cible: "soi",
			val: ri(15, 30)
		})],
		["stealUltimate", () => ({ type: "vol_ultime" })],
		["copyUltimate", () => ({ type: "copie_ultime" })],
		["resetUltimate", () => ({ type: "reset_ultime" })],
		["cancelMagic", () => ({ type: "annule_magies" })],
		["destroyMagic", () => ({
			type: "detruire",
			carte: "magie"
		})],
		["destroyTrap", () => ({
			type: "detruire",
			carte: "piege"
		})],
		["stealMagic", () => ({
			type: "voler",
			carte: "magie"
		})],
		["stealTrap", () => ({
			type: "voler",
			carte: "piege"
		})],
		["revive", () => ({
			type: "reanimation",
			pctrev: ri(30, 60)
		})],
		["attackBleed", () => ({
			type: "atk_saignement",
			chance: ri(30, 60),
			pctpv: ri(3, 6),
			reducsoin: ri(30, 50),
			tours: ri(2, 3)
		})],
		["attackFrost", () => ({
			type: "atk_gel",
			chance: ri(25, 50),
			annul: ri(30, 50),
			eclat: ri(10, 25),
			tours: 2
		})],
		["attackChain", () => ({
			type: "atk_enchainement",
			chance: ri(30, 50),
			max: 3
		})]
	];
}
function randomEffect(c, o, x) {
	const POOL = randomEffectPool(c, o, x);
	const [key, make] = POOL[Math.floor(c.random() * POOL.length)];
	const e = make();
	emit(c, {
		type: "randomEffectDrawn",
		side: id(c, o),
		effect: key
	});
	applyEffect(c, e, o, x, false);
}
function randomPassivePool(c, o, x) {
	const { ri, pv } = drawers(c);
	return [
		["dodge", () => ({
			type: "esquive",
			chance: ri(15, 30)
		})],
		["lifeSteal", () => ({
			type: "vol_pct_atq",
			chance: ri(40, 70),
			pctatq: ri(20, 40)
		})],
		["burn", () => ({
			type: "brulure",
			chance: ri(30, 50),
			pctpv: ri(3, 6),
			tours: ri(2, 3)
		})],
		["poison", () => ({
			type: "poison",
			chance: ri(30, 50),
			degtour: pv(x.maxHp, 3, 6),
			tours: ri(2, 3)
		})],
		["bleed", () => ({
			type: "saignement",
			chance: ri(30, 50),
			pctpv: ri(3, 5),
			reducsoin: ri(30, 50),
			tours: ri(2, 3)
		})],
		["curse", () => ({
			type: "malediction",
			chance: ri(30, 50),
			val: pv(o.atq, 8, 15),
			tours: ri(2, 3)
		})],
		["stun", () => ({
			type: "etourdir",
			chance: ri(15, 30),
			tours: 1
		})],
		["multiStrike", () => ({
			type: "multi_frappe",
			chance: ri(30, 50),
			frappes: 2
		})],
		["chain", () => ({
			type: "enchainement",
			chance: ri(30, 50),
			max: 3
		})],
		["damageReduction", () => ({
			type: "reduc_degats",
			chance: ri(30, 50),
			val: ri(20, 40),
			u: "pct"
		})],
		["reflect", () => ({
			type: "renvoi",
			val: ri(15, 30),
			u: "pct"
		})],
		["regen", () => ({
			type: "soin_tour",
			val: ri(3, 7),
			u: "pct"
		})],
		["atqRise", () => ({
			type: "atq_tours",
			val: ri(10, 20),
			u: "pct",
			tours: 2
		})],
		["detonation", () => ({
			type: "detonation",
			chance: ri(20, 40)
		})]
	];
}
const effects$49 = { aleatoire: {
	run: randomEffectEffect,
	once: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/programming.ts
const programmingState = () => ({ programming: null });
const bricks = (x) => !x ? [] : x.briques ? x.briques.filter((b) => b && b.type) : x.type ? [x] : [];
function program(c, s, p) {
	const P = s.status.programming ??= {
		count: 0,
		programmedCount: 0,
		asleepPassives: [],
		asleepUltimates: [],
		drawn: /* @__PURE__ */ new Map()
	};
	if (!roll(c, p.chance == null || p.chance === "" ? 100 : +p.chance || 0)) return;
	const firstPassive = Math.max(0, parseInt(String(p.nbpassif), 10) || 0);
	const asleep = P.asleepPassives.length + P.asleepUltimates.length;
	const passive = P.count < firstPassive || !asleep || roll(c, 50);
	P.count++;
	if (passive) {
		const pool = [...normalizePassives(p.passifs).map((q) => ({
			what: "p",
			q
		})), ...bricks(p.ultimes).map((q) => ({
			what: "u",
			q
		}))];
		const it = pool.length ? pool[Math.floor(c.random() * pool.length)] : drawProgrammed(c, s, P);
		const n = ++P.programmedCount;
		(it.what === "p" ? P.asleepPassives : P.asleepUltimates).push({
			q: it.q,
			n
		});
		emit(c, {
			type: "programmed",
			side: id(c, s),
			what: it.what,
			n,
			label: it.q.lib,
			effectType: it.q.type,
			drawn: P.drawn.get(it.q)
		});
		return;
	}
	emit(c, {
		type: "programmingActivated",
		side: id(c, s)
	});
	if (P.asleepPassives.length) {
		const count = P.asleepPassives.length;
		P.asleepPassives.forEach(({ q }) => s.passives.push(q));
		P.asleepPassives = [];
		emit(c, {
			type: "programmedPassivesAwake",
			side: id(c, s),
			count
		});
	}
	const ultimates = P.asleepUltimates;
	P.asleepUltimates = [];
	for (const { q, n } of ultimates) install(c, s, p, P, q, n);
}
const PROGRAMMED_TRIGGERS = [
	{
		key: "apres_tours",
		x: (c) => 1 + Math.floor(c.random() * 3)
	},
	{ key: "sur_carte" },
	{
		key: "pv_sous",
		x: (c) => 30 + 10 * Math.floor(c.random() * 4)
	},
	{
		key: "adv_pv_sous",
		x: (c) => 30 + 10 * Math.floor(c.random() * 4)
	},
	{
		key: "coups_recus",
		x: (c) => 2 + Math.floor(c.random() * 2)
	},
	{
		key: "attaques",
		x: (c) => 2 + Math.floor(c.random() * 2)
	},
	{
		key: "coup_fort",
		x: (c, s) => Math.max(1, round(Math.max(0, opponent(c, s).atq) * (.8 + c.random() * .4)))
	},
	{
		key: "inflige_coup_fort",
		x: (c, s) => Math.max(1, round(Math.max(0, s.atq) * (.8 + c.random() * .4)))
	},
	{ key: "statut" },
	{ key: "adv_statut" }
];
const upTo = (c, v, d) => {
	const max = Math.max(1, parseInt(String(v), 10) || d);
	return 1 + Math.floor(c.random() * max);
};
function install(c, s, p, P, q, n) {
	const uses = upTo(c, p.pumax, 3);
	const delay = upTo(c, p.pdmax, 2);
	const k = Math.floor(c.random() * PROGRAMMED_TRIGGERS.length);
	const t = PROGRAMMED_TRIGGERS[k];
	const x = t.x ? t.x(c, s) : 0;
	const effect = {
		...q,
		utilisations: uses,
		delai_tours: delay
	};
	delete effect.apres_tours;
	delete effect.sur_carte;
	delete effect.udecl;
	delete effect.udx;
	if (t.key === "apres_tours") effect.apres_tours = c.round + x;
	else if (t.key === "sur_carte") effect.sur_carte = true;
	else {
		effect.udecl = t.key;
		if (t.x) effect.udx = x;
		c.triggers.any = true;
	}
	const drawn = P.drawn.get(q);
	s.ultimates.push({
		effect,
		uses: 0,
		lastRound: -99,
		programmed: {
			n,
			label: q.lib,
			effectType: q.type,
			drawn
		}
	});
	emit(c, {
		type: "programmedUltimateInstalled",
		side: id(c, s),
		n,
		label: q.lib,
		effectType: q.type,
		drawn,
		uses,
		delay,
		trigger: t.key,
		x
	});
}
function drawProgrammed(c, s, P) {
	const x = opponent(c, s);
	if (c.random() < .5) {
		const pool = randomPassivePool(c, s, x);
		const [key, make] = pool[Math.floor(c.random() * pool.length)];
		const q = make();
		P.drawn.set(q, {
			pool: "passives",
			key
		});
		return {
			what: "p",
			q
		};
	}
	const pool = randomEffectPool(c, s, x);
	const [key, make] = pool[Math.floor(c.random() * pool.length)];
	const q = make();
	P.drawn.set(q, {
		pool: "effects",
		key
	});
	return {
		what: "u",
		q
	};
}
function programmingAtStart(c, s) {
	if (s.hp <= 0 || over(c)) return "stop";
	s.passives.filter((p) => p.type === "programmation").forEach((p) => {
		if (s.hp > 0 && !over(c)) program(c, s, p);
	});
}
function programmingEffect({ e, o, fromMagic }) {
	const empty = (v) => v == null || v === "";
	const passive = {
		...e,
		type: "programmation",
		chance: empty(e.chance) ? 50 : e.chance,
		nbpassif: empty(e.nbpassif) ? 2 : e.nbpassif
	};
	o.passives.push(passive);
	if (fromMagic) o.magicDeltas.push({ undo: () => {
		const i = o.passives.indexOf(passive);
		if (i >= 0) o.passives.splice(i, 1);
	} });
}
const effects$48 = { programmation: { run: programmingEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/threads.ts
const threadsState = () => ({
	threads: 0,
	threadControl: 20
});
const threadCount = (v) => Math.max(1, parseInt(String(v), 10) || 1);
const controlPct = (v) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) && n >= 0 ? Math.min(100, n) : 20;
};
const costOf = (c, p) => Math.max(1, round(p.maxHp * c.levels.filsCout / 100));
function canControl(c, m) {
	const host = c.controlHost;
	const from = id(c, m);
	const p = c.sides[1 - from];
	return !!host && !!p && p.hp > costOf(c, p) && host.canReplace(from);
}
function layThreads(c, d, count, pct, draw = true) {
	if (d.hp <= 0 || count <= 0 || !inPlay(c, d)) return;
	const st = d.status;
	st.threads += count;
	if (draw) st.threadControl = pct;
	const of = c.levels.filsSeuil;
	emit(c, {
		type: "threadsLaid",
		side: id(c, d),
		count,
		threads: st.threads,
		of
	});
	if (!draw || st.threads < of || c.control || c.pendingControl) return;
	if (!canControl(c, d)) return;
	const chance = Math.min(100, pct + c.levels.filsPas * (st.threads - of) + terrainControl(c, d));
	if (roll(c, chance)) c.pendingControl = d;
}
function threadsEffect({ c, e, x }) {
	layThreads(c, x, threadCount(e.nbfils), controlPct(e.pctctrl));
}
function threadsOnHit(c, q, d) {
	if (roll(c, q.chance)) layThreads(c, d, threadCount(q.nbfils), controlPct(q.pctctrl));
}
function takeControl(c) {
	const m = c.pendingControl;
	c.pendingControl = null;
	const host = c.controlHost;
	if (!m || !host || c.control || m.hp <= 0 || !inPlay(c, m) || !canControl(c, m)) return false;
	const from = id(c, m);
	const side = 1 - from;
	const p = c.sides[side];
	const threads = m.status.threads;
	const own = {
		pseudo: m.pseudo,
		deck: m.deck,
		dos: m.dos,
		magic: m.magic,
		trap: m.trap,
		magicActive: m.magicActive,
		trapActive: m.trapActive
	};
	const r = host.replace(from);
	m.pseudo = p.pseudo;
	m.deck = p.deck;
	m.dos = p.dos;
	m.magic = p.magic;
	m.trap = p.trap;
	m.magicActive = 0;
	m.trapActive = 0;
	m.status.threads = 0;
	c.control = {
		side,
		from,
		puppeteer: p,
		puppet: m,
		own
	};
	c.sides[side] = m;
	c.sides[from] = r;
	handOver(c, m, [p]);
	emit(c, {
		type: "controlTaken",
		side,
		from,
		puppet: m.fighter,
		threads
	});
	host.entered(from, r);
	return true;
}
function payControl(c, i) {
	const k = c.control;
	if (!k || k.side !== i) return;
	const p = k.puppeteer;
	const amount = costOf(c, p);
	if (p.hp <= amount) {
		endControl(c, "unpaid");
		return;
	}
	p.hp -= amount;
	emit(c, {
		type: "puppeteerPaid",
		side: i,
		puppeteer: p.fighter,
		amount,
		hp: p.hp,
		maxHp: p.maxHp
	});
}
function endControl(c, reason) {
	const k = c.control;
	if (!k) return null;
	c.control = null;
	const { side, from, puppeteer: p, puppet: m, own } = k;
	Object.assign(m, own);
	m.status.threads = 0;
	c.sides[side] = p;
	handOver(c, p, [m]);
	const r = c.sides[from];
	if (r.hp > 0) handOver(c, r, [m]);
	emit(c, {
		type: "controlEnded",
		side,
		from,
		puppet: m.fighter,
		reason
	});
	if (reason !== "defeated" && m.hp > 0) c.controlHost?.giveBack(from, m);
	return p;
}
function puppetFell(c, s) {
	if (!c.control || c.control.puppet !== s || s.hp > 0) return s;
	flush(c);
	if (s.hp > 0 || !c.control || c.control.puppet !== s) return s;
	return endControl(c, "defeated") ?? s;
}
const effects$47 = { fils: { run: threadsEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/overload.ts
const OVERLOAD_TURNS = 2;
const OVERLOAD_STRIKES = 3;
const overloadState = () => ({
	overload: null,
	voltCharges: 0,
	charged: false,
	discharging: false
});
const overloadMalus = (c, a) => a.status.overload ? Math.max(0, round(a.atq * c.levels.surchargeAtq / 100)) : 0;
function endOverload(c, s) {
	const o = s.status.overload;
	if (!o) return;
	s.status.overload = null;
	s.status.attackEffects = s.status.attackEffects.filter((q) => !o.given.includes(q));
	emit(c, {
		type: "overloadEnded",
		side: id(c, s)
	});
}
function overloadEffect({ c, o, onUndo }) {
	if (o.hp <= 0) return;
	const running = o.status.overload;
	if (running) running.turns = 2;
	else {
		const given = [{
			type: "enchainement",
			chance: c.levels.surchargeEnchainement,
			max: 2
		}, {
			type: "foudre",
			chance: 100
		}];
		o.status.overload = {
			turns: 2,
			given
		};
		o.status.attackEffects.push(...given);
	}
	emit(c, {
		type: "overloaded",
		side: id(c, o),
		again: !!running,
		turns: 2,
		atqPct: c.levels.surchargeAtq,
		chainPct: c.levels.surchargeEnchainement,
		strikes: 3
	});
	const self = Math.min(round(o.maxHp * c.levels.surchargeAuto / 100), o.hp - 1);
	if (self > 0) {
		const n = damage(c, opponent(c, o), o, self);
		emit(c, {
			type: "damaged",
			side: id(c, o),
			amount: n,
			cause: "overload"
		});
	}
	onUndo(() => endOverload(c, o));
}
function overloadEnd(c, s) {
	s.status.discharging = false;
	const o = s.status.overload;
	if (o && --o.turns <= 0) endOverload(c, s);
}
function accumulate(c, o) {
	if (o.status.charged || !o.passives.some((p) => p.type === "accumulateur")) return;
	const need = Math.max(1, Math.floor(c.levels.accumulateurCharges));
	o.status.voltCharges++;
	const full = o.status.voltCharges >= need;
	emit(c, {
		type: "voltCharged",
		side: id(c, o),
		charges: o.status.voltCharges,
		need,
		full
	});
	if (full) {
		o.status.voltCharges = 0;
		o.status.charged = true;
	}
}
function discharge$1(c, { a, ia }) {
	if (!a.status.charged) return void 0;
	a.status.charged = false;
	a.status.discharging = true;
	emit(c, {
		type: "discharged",
		side: ia,
		pct: c.levels.accumulateurBonus
	});
}
function dischargeStrike(c, { a }, st) {
	if (a.status.discharging && st.n > 0) st.n += round(st.n * c.levels.accumulateurBonus / 100);
}
const effects$46 = { surcharge: { run: overloadEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/lightning.ts
const lightningState = () => ({
	lightning: null,
	chargedCards: []
});
const charged = (c, card) => c.sides.some((s) => s.status.chargedCards.includes(card));
const discharge = (c, card) => c.sides.forEach((s) => {
	s.status.chargedCards = s.status.chargedCards.filter((k) => k !== card);
});
const liveSlot = (x, slot) => {
	const live = slot === "magie" ? !!(x.magicActive || x.magicCancelTurns) : !!x.trapActive;
	const card = slot === "magie" ? x.magic : x.trap;
	return live && !card.vide;
};
function bounce(c, o, x, index) {
	const slots = ["magie", "piege"].filter((s) => liveSlot(x, s));
	const creatures = x.status.summons;
	if (creatures.length) {
		const pick = Math.floor(c.random() * (slots.length + creatures.length));
		const z = creatures[pick - slots.length];
		if (z) return lightningOnCreature(c, x, z);
		return strikeSlot(c, o, x, slots[pick]);
	}
	const slot = slots.length > 1 ? c.random() < .5 ? "magie" : "piege" : slots[0] ?? (index ? "piege" : "magie");
	if (!slots.length) {
		emit(c, {
			type: "lightningBounced",
			side: id(c, x),
			slot,
			result: "empty"
		});
		return;
	}
	strikeSlot(c, o, x, slot);
}
function strikeSlot(c, o, x, slot) {
	const card = slot === "magie" ? x.magic : x.trap;
	if (charged(c, card)) {
		discharge(c, card);
		emit(c, {
			type: "lightningBounced",
			side: id(c, x),
			slot,
			result: "destroyed"
		});
		applyEffect(c, {
			type: "detruire",
			carte: slot
		}, o, x);
		return;
	}
	o.status.chargedCards.push(card);
	emit(c, {
		type: "lightningBounced",
		side: id(c, x),
		slot,
		result: "charged"
	});
}
function markLightning(c, o, x, storm = false) {
	if (x.hp <= 0) return;
	if (livingWeaponTakes(c, x, "lightning")) return;
	const m = x.status.lightning ?? {
		level: 0,
		primed: false
	};
	m.level++;
	x.status.lightning = m;
	if (m.level < 2) {
		m.primed = true;
		emit(c, {
			type: "lightningMarked",
			side: id(c, x),
			level: m.level
		});
		if (!storm) accumulate(c, o);
		return;
	}
	emit(c, {
		type: "lightningMarked",
		side: id(c, x),
		level: 2
	});
	const bounces = c.random() < .5 ? 1 : 2;
	for (let i = 0; i < bounces; i++) bounce(c, o, x, i);
	x.status.lightning = null;
	emit(c, {
		type: "lightningFaded",
		side: id(c, x)
	});
	if (!storm) accumulate(c, o);
}
function lightningStrike(c, { d, ia, idd }, st) {
	const m = d.status.lightning;
	if (!m || !m.primed || st.n <= 0 || d.hp <= 0) return void 0;
	m.primed = false;
	const bonus = round(st.n * c.levels.foudre / 100);
	st.n += bonus;
	emit(c, {
		type: "lightningStruck",
		side: ia,
		target: idd,
		bonus
	});
}
function liftLightning(s) {
	const had = !!s.status.lightning;
	s.status.lightning = null;
	return had;
}
function lightningOnHit(c, q, d) {
	if (roll(c, q.chance)) markLightning(c, opponent(c, d), d);
}
function lightningEffect({ c, o, x }) {
	markLightning(c, o, x);
}
const effects$45 = { marque_foudre: { run: lightningEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/storm.ts
function stormAtStart(c, s) {
	const storm = c.rules.orage;
	if (!storm || !(storm.chance > 0)) return void 0;
	return stormBolt(c, s, storm.chance, storm.degats);
}
function stormBolt(c, s, chance, degats) {
	if (!roll(c, chance)) return void 0;
	const target = c.random() < .5 ? s : opponent(c, s);
	if (target.hp > 0 && c.terrain === "orage" && target.passives.some((p) => p.type === "foudre")) {
		emit(c, {
			type: "stormStruck",
			side: id(c, target),
			immune: true
		});
		return;
	}
	if (target.hp > 0) {
		emit(c, {
			type: "stormStruck",
			side: id(c, target)
		});
		const n = Math.min(target.hp, Math.max(0, Math.round(degats)));
		target.hp -= n;
		emit(c, {
			type: "damaged",
			side: id(c, target),
			amount: n,
			cause: "storm"
		});
		if (target.hp > 0) markLightning(c, opponent(c, target), target, true);
	}
	return s.hp <= 0 ? "stop" : void 0;
}

//#endregion
//#region ../../packages/engine/src/mechanics/terrain.ts
const TERRAINS = [
	"orage",
	"essaim",
	"foret",
	"cathedrale",
	"lune",
	"sakura",
	"grimoire",
	"theatre"
];
const isTerrain = (t) => TERRAINS.includes(t);
const TERRAIN_DEFAULTS = {
	orage: {
		chance: 10,
		degats: 18,
		bonus: 10
	},
	essaim: {
		chance: 20,
		niveau: 1,
		tours: 2,
		bonus: 10,
		collection: 10
	},
	foret: {
		pct: 3,
		bonus: 6,
		collection: 0
	},
	cathedrale: {
		chance: 15,
		bonus: 10,
		collection: 8
	},
	lune: {
		chance: 20,
		tours: 2,
		bonus: 10,
		collection: 1
	},
	sakura: {
		esquive: 10,
		bonus: 20,
		collection: 7
	},
	grimoire: {
		chance: 15,
		bonus: 30,
		collection: 11
	},
	theatre: {
		chance: 20,
		bonus: 15,
		collection: 14
	}
};
const num$4 = (v, fallback) => {
	const n = Number(v);
	return v === null || v === void 0 || v === "" || !Number.isFinite(n) ? fallback : n;
};
function setting(c, t, key) {
	const given = c.rules.terrain?.[t];
	return num$4(given?.[key], TERRAIN_DEFAULTS[t][key] ?? 0);
}
function favoured(c, s) {
	const t = c.terrain;
	if (!t) return false;
	if (t === "orage") return s.passives.some((p) => p.type === "foudre");
	return (Number(s.fighter.collection_id) || 0) === setting(c, t, "collection");
}
function setTerrain(c, terrain, cause, by) {
	c.terrain = terrain;
	emit(c, {
		type: "terrainChanged",
		terrain,
		cause,
		...by ? { by: id(c, by) } : {}
	});
}
function drawTerrain(c) {
	const pool = (c.rules.terrain?.tirage ?? []).filter((x) => num$4(x.poids, 0) > 0 && (x.terrain === null || isTerrain(x.terrain)));
	if (!pool.length) return;
	const total = pool.reduce((n, x) => n + num$4(x.poids, 0), 0);
	let r = c.random() * total;
	const picked = pool.find((x) => (r -= num$4(x.poids, 0)) < 0) ?? pool[pool.length - 1];
	if (picked && isTerrain(picked.terrain)) setTerrain(c, picked.terrain, "tirage");
}
function terrainPassives(c, order) {
	order.forEach((s) => {
		const p = s.passives.find((q) => q.type === "terrain" && isTerrain(q.terrain));
		if (p && s.hp > 0) setTerrain(c, p.terrain, "passif", s);
	});
}
function terrainAtStart(c, s) {
	const t = c.terrain;
	if (!t || s.hp <= 0) return void 0;
	if (t === "orage") {
		if (c.rules.orage) return void 0;
		const chance = setting(c, t, "chance");
		return chance > 0 ? stormBolt(c, s, chance, setting(c, t, "degats")) : void 0;
	}
	const fav = favoured(c, s);
	if (t === "foret") {
		const pct = setting(c, t, fav ? "bonus" : "pct");
		if (pct > 0 && s.hp < s.maxHp) {
			emit(c, {
				type: "terrainActs",
				terrain: t,
				side: id(c, s)
			});
			heal(c, s, amount({
				u: "pct",
				val: pct
			}, s.maxHp));
		}
		return;
	}
	if (t === "sakura") return void 0;
	if ((t === "essaim" || t === "lune" || t === "theatre") && fav) return void 0;
	const chance = t === "cathedrale" ? setting(c, t, "chance") + (fav ? setting(c, t, "bonus") : 0) : setting(c, t, t === "grimoire" && fav ? "bonus" : "chance");
	if (!(chance > 0) || !roll(c, chance)) return void 0;
	emit(c, {
		type: "terrainActs",
		terrain: t,
		side: id(c, s)
	});
	if (t === "essaim") bleed(c, s, Math.max(1, Math.round(setting(c, t, "niveau"))), Math.max(1, Math.round(setting(c, t, "tours"))));
	else if (t === "lune") curse(c, s, Math.max(1, Math.round(setting(c, t, "tours"))));
	else if (t === "cathedrale") program(c, s, {
		chance: 100,
		nbpassif: 1
	});
	else if (t === "theatre") layThreads(c, s, 1, 0, false);
	else randomEffect(c, s, opponent(c, s));
	return s.hp <= 0 ? "stop" : void 0;
}
const terrainStrike = (c, { a }, st) => {
	const t = c.terrain;
	if (t !== "orage" && t !== "essaim" && t !== "lune" || st.n <= 0 || !favoured(c, a)) return void 0;
	st.n += Math.max(0, round(raw(a.atq) * setting(c, t, "bonus") / 100));
};
const terrainDodge = (c, d) => c.terrain === "sakura" ? setting(c, "sakura", favoured(c, d) ? "bonus" : "esquive") : 0;
const terrainControl = (c, d) => c.terrain === "theatre" && favoured(c, opponent(c, d)) ? setting(c, "theatre", "bonus") : 0;
function terrainEffect({ c, e, o }) {
	if (isTerrain(e.terrain)) setTerrain(c, e.terrain, "effet", o);
}
const effects$44 = { terrain: {
	run: terrainEffect,
	once: true,
	withoutTarget: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/dodge.ts
const dodgeState = () => ({ dodgeBonus: 0 });
const dodgeChance = (c, d) => Math.min(c.rules.plafondEsquive, d.passives.filter((p) => p.type === "esquive").reduce((q, p) => q + (p.chance || 0), 0) + d.status.dodgeBonus + terrainDodge(c, d) - frostDodgeMalus(c, d));
function dodges(c, d) {
	if (d.status.stunTurns > 0) {
		if (dodgeChance(c, d) > 0) emit(c, {
			type: "stunnedCannot",
			side: id(c, d),
			what: "dodge"
		});
		return false;
	}
	const chance = dodgeChance(c, d);
	return chance > 0 && roll(c, chance);
}
function dodge(c, at) {
	const { d, idd } = at;
	if (dodges(c, d)) {
		emit(c, {
			type: "dodged",
			side: idd
		});
		if (gagOnDodge(c, at) && (d.hp <= 0 || over(c))) return "stop";
		return "next";
	}
}
function dodgeEffect({ c, e, o, target: T, fromMagic }) {
	const d = e.val || 0;
	T.status.dodgeBonus += d;
	if (fromMagic) o.magicDeltas.push({ undo: () => {
		T.status.dodgeBonus -= d;
	} });
	emit(c, {
		type: "dodgeChanged",
		side: id(c, T),
		delta: d
	});
}
const effects$43 = { esquive_mod: { run: dodgeEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/reflect.ts
const reflectState = () => ({ reflects: [] });
function reflected(c, { a, d, ia, idd }, st) {
	d.passives.filter((p) => p.type === "renvoi").forEach((p) => {
		if (st.n > 0) {
			const back = damage(c, d, a, amount(p, st.n));
			emit(c, {
				type: "damaged",
				side: ia,
				amount: back,
				cause: "reflect",
				from: idd
			});
		}
	});
	d.status.reflects.forEach((R) => {
		const back = damage(c, d, a, st.n * raw(R.pct) / 100);
		if (back > 0) emit(c, {
			type: "damaged",
			side: ia,
			amount: back,
			cause: "reflect",
			from: idd
		});
	});
	if (a.hp <= 0 || over(c)) return "stop";
}
function reflectTotal(d, n) {
	if (n <= 0) return 0;
	let total = 0;
	d.passives.filter((p) => p.type === "renvoi").forEach((p) => total += amount(p, n));
	d.status.reflects.forEach((R) => total += n * raw(R.pct) / 100);
	return round(total);
}
function reflect(c, d, a, n) {
	if (n <= 0 || a.hp <= 0) return;
	d.passives.filter((p) => p.type === "renvoi").forEach((p) => {
		const back = damage(c, d, a, amount(p, n));
		emit(c, {
			type: "damaged",
			side: id(c, a),
			amount: back,
			cause: "reflect",
			from: id(c, d)
		});
	});
	d.status.reflects.forEach((R) => {
		const back = damage(c, d, a, n * raw(R.pct) / 100);
		if (back > 0) emit(c, {
			type: "damaged",
			side: id(c, a),
			amount: back,
			cause: "reflect",
			from: id(c, d)
		});
	});
}
function reflectsEnd(_c, s) {
	s.status.reflects = s.status.reflects.filter((r) => --r.turns > 0);
}
function reflectEffect({ e, o, onUndo }) {
	const reflectStatus = {
		pct: e.val,
		turns: e.tours || 1
	};
	o.status.reflects.push(reflectStatus);
	onUndo(() => {
		o.status.reflects = o.status.reflects.filter((z) => z !== reflectStatus);
	});
}
const effects$42 = { renvoi: { run: reflectEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/breath.ts
const ELEMENTS = [
	"brulure",
	"gel",
	"malediction",
	"poison",
	"saignement",
	"fatigue"
];
const BREATH_ELEMENTS = [...ELEMENTS, "foudre"];
const elementStatus = (element, e) => {
	const v = +raw(e.sval) || 0;
	const niveau = e.niveau;
	const turns = Math.max(1, parseInt(String(e.tours), 10) || 2);
	return {
		brulure: {
			type: "brulure_effet",
			ciblem: "adversaire",
			niveau,
			pctpv: v,
			tours: turns
		},
		gel: {
			type: "gel",
			ciblem: "adversaire",
			tours: turns
		},
		malediction: {
			type: "malediction",
			ciblem: "adversaire",
			tours: turns
		},
		poison: {
			type: "poison_effet",
			ciblem: "adversaire",
			niveau,
			degtour: v,
			tours: turns
		},
		saignement: {
			type: "saignement",
			ciblem: "adversaire",
			niveau,
			pctpv: v,
			tours: turns
		},
		fatigue: {
			type: "fatigue",
			ciblem: "adversaire",
			niveau,
			fatval: v,
			fattours: turns
		},
		foudre: {
			type: "marque_foudre",
			ciblem: "adversaire"
		}
	}[element];
};
function breathEffect({ c, e, o, x, fromMagic, returning }) {
	const breathe = (index) => {
		const element = e.statut === "aleatoire" ? ELEMENTS[Math.floor(c.random() * ELEMENTS.length)] : BREATH_ELEMENTS.includes(e.statut) ? e.statut : "brulure";
		emit(c, {
			type: "breathed",
			side: id(c, o),
			target: id(c, x),
			element,
			index
		});
		if (dodges(c, x)) {
			emit(c, {
				type: "breathDodged",
				side: id(c, x)
			});
			return;
		}
		const shot = blockedShot(o);
		const blocked = !!shot;
		if (shot) {
			emit(c, {
				type: "breathBlocked",
				side: id(c, x),
				by: id(c, o)
			});
			riposte(c, x, o, +raw(e.val) || 0, shot.riposte);
			if (o.hp <= 0) return;
		}
		if (+raw(e.val) > 0 && !blocked) {
			const n = damage(c, o, x, reduce(c, x, +raw(e.val)));
			emit(c, {
				type: "damaged",
				side: id(c, x),
				amount: n,
				cause: "breath"
			});
			reflect(c, x, o, n);
		}
		if (x.hp > 0) {
			const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
			if (roll(c, chance)) applyEffect(c, elementStatus(element, e), o, x, fromMagic, returning);
			else emit(c, {
				type: "breathResisted",
				side: id(c, x),
				chance
			});
		}
	};
	breathe(1);
	const again = +raw(e.rechance) || 0;
	const most = e.remax == null || e.remax === "" ? 3 : Math.max(0, parseInt(String(e.remax), 10) || 0);
	if (again > 0) for (let k = 2; k <= most + 1 && x.hp > 0 && o.hp > 0 && !over(c); k++) {
		if (!roll(c, again)) break;
		breathe(k);
	}
}
const effects$41 = { souffle: { run: breathEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/power.ts
const AMOUNTS = [
	"val",
	"degtour",
	"eclat",
	"degfrac",
	"ragev",
	"sval",
	"pctriposte",
	"bonus",
	"patq",
	"ppv",
	"pctatq",
	"pctcrit",
	"tntdeg",
	"pctmax",
	"matq",
	"mpv"
];
function scaleEffect(e, factor) {
	if (!e || factor === 1) return e;
	const out = { ...e };
	if (e.briques) out.briques = e.briques.map((b) => scaleEffect(b, factor) ?? null);
	for (const key of AMOUNTS) {
		const v = Number(e[key]);
		if (e[key] === "" || e[key] == null || !Number.isFinite(v) || v === 0) continue;
		const scaled = Math.round(v * factor);
		out[key] = v > 0 ? Math.max(1, scaled) : scaled;
	}
	return out;
}

//#endregion
//#region ../../packages/engine/src/mechanics/magic-modes.ts
const newMagicMode = () => ({
	card: null,
	waiting: "",
	acted: 0,
	turns: 0,
	phase: 1
});
const n$1 = (v) => Math.max(0, parseInt(String(v), 10) || 0);
function modeOf$1(s) {
	if (s.magicMode.card !== s.magic) s.magicMode = {
		...newMagicMode(),
		card: s.magic
	};
	return s.magicMode;
}
function magicLocked(c, s, what) {
	if (!effetOf(c, s.magic)?.mverrou) return false;
	emit(c, {
		type: "magicLocked",
		side: id(c, s),
		what
	});
	return true;
}
const underAura = (s, e) => s.hp > 0 && s.hp / s.maxHp * 100 < raw(e.maura);
const onTerrain = (c, e) => c.terrain === e.mterrain;
function factor(c, e, m) {
	let f = 1;
	if (n$1(e.msacpv) > 0) f *= 1 + (e.msacbonus == null || e.msacbonus === "" ? 50 : n$1(e.msacbonus)) / 100;
	if (e.mterrain && onTerrain(c, e)) f *= 1 + (e.mterrainbonus == null || e.mterrainbonus === "" ? 30 : n$1(e.mterrainbonus)) / 100;
	if (e.mverrou) f *= 1 - Math.min(90, e.mverroumalus == null || e.mverroumalus === "" ? 25 : n$1(e.mverroumalus)) / 100;
	if (n$1(e.mcroit) > 0) f *= 1 + n$1(e.mcroit) * m.turns / 100;
	if (n$1(e.mconsume) > 0) f *= 1 + n$1(e.mconsume) * (1 - m.turns) / 100;
	return f;
}
function play(c, s, effect) {
	const x = opponent(c, s);
	const e = effetOf(c, s.magic);
	const previous = c.source;
	c.source = "magie";
	const onOpponent = () => {
		const first = x.magicDeltas.length;
		applyEffect(c, effect, x, s, true);
		s.magicDeltas.push(...x.magicDeltas.splice(first));
	};
	if (e?.mparasite) onOpponent();
	else {
		applyEffect(c, effect, s, x, true);
		if (e?.mpartage && x.hp > 0) onOpponent();
	}
	c.source = previous;
}
function current(c, e, m) {
	const effect = m.phase === 2 && e.mphase2 ? e.mphase2 : e;
	return scaleEffect(effect, factor(c, e, m));
}
function magicWaits(c, s, e) {
	const m = modeOf$1(s);
	const why = e.mdecl && e.mdecl.type && !m.acted ? "condition" : n$1(e.maura) > 0 && !underAura(s, e) ? "aura" : e.mterrain && !onTerrain(c, e) ? "terrain" : "";
	if (!why) return false;
	if (m.waiting !== why) emit(c, {
		type: "magicWaiting",
		side: id(c, s),
		why
	});
	m.waiting = why;
	return true;
}
function actMagic(c, s, e) {
	const m = modeOf$1(s);
	m.waiting = "";
	const cost = n$1(e.msacpv);
	if (cost > 0 && s.hp > 1) {
		const paid = Math.min(s.hp - 1, Math.max(1, Math.round(s.hp * cost / 100)));
		s.hp -= paid;
		emit(c, {
			type: "magicSacrifice",
			side: id(c, s),
			amount: paid
		});
	}
	if (e.mparasite || e.mpartage) emit(c, {
		type: "magicTwist",
		side: id(c, s),
		how: e.mparasite ? "parasite" : "partage"
	});
	play(c, s, current(c, e, m));
	m.acted = 1;
	s.magicActed = 1;
	noticeFact(c, {
		kind: "magicAct",
		who: id(c, s)
	});
}
function wake(c, s, e) {
	emit(c, {
		type: "magicActivated",
		side: id(c, s)
	});
	actMagic(c, s, e);
	c.sides.forEach((k) => k.cardActivated = 1);
}
function sleep(c, s, why) {
	undoMagic(s);
	modeOf$1(s).waiting = why;
	emit(c, {
		type: "magicDormant",
		side: id(c, s),
		why
	});
}
const playing = (c, s) => {
	const e = effetOf(c, s.magic);
	return s.magicActive && !s.magicStolen && !s.magicStartTurn && e ? e : null;
};
function magicConditionMet(c, s, i, ev) {
	const e = playing(c, s);
	if (!e || s.hp <= 0) return;
	const m = modeOf$1(s);
	if (m.waiting === "condition") {
		if (e.mdecl && meetsCondition(c, s, i, e.mdecl, ev) && !magicWaitsAgain(c, s, e)) wake(c, s, e);
		return;
	}
	if (n$1(e.maura) > 0 && (ev.kind === "hp" || ev.kind === "heal")) {
		if (m.waiting === "aura" && underAura(s, e)) wake(c, s, e);
		else if (!m.waiting && m.acted && !underAura(s, e)) sleep(c, s, "aura");
		return;
	}
	if (e.mterrain && ev.kind === "fact" && ev.fact.kind === "terrain") {
		if (m.waiting === "terrain" && onTerrain(c, e)) wake(c, s, e);
		else if (!m.waiting && m.acted && !onTerrain(c, e)) sleep(c, s, "terrain");
	}
}
function magicWaitsAgain(c, s, e) {
	modeOf$1(s).acted = 1;
	const waits = magicWaits(c, s, e);
	if (!waits) modeOf$1(s).acted = 0;
	return waits;
}
function magicModesAtStart(c, s) {
	const e = playing(c, s);
	const m = modeOf$1(s);
	if (!e || !m.acted || m.waiting || s.hp <= 0) return void 0;
	m.turns++;
	const x = opponent(c, s);
	if (e.mphase2 && m.phase === 1 && m.turns >= (n$1(e.mphase2tours) || 2)) {
		undoMagic(s);
		m.phase = 2;
		emit(c, {
			type: "magicPhase",
			side: id(c, s)
		});
		play(c, s, current(c, e, m));
	} else if (n$1(e.mconsume) > 0) {
		undoMagic(s);
		const f = factor(c, e, m);
		if (f <= 0) {
			s.magicActive = 0;
			emit(c, {
				type: "magicExpired",
				side: id(c, s)
			});
			return s.hp <= 0 ? "stop" : void 0;
		}
		emit(c, {
			type: "magicScaled",
			side: id(c, s),
			pct: Math.round(f * 100),
			grows: false
		});
		play(c, s, current(c, e, m));
	} else if (n$1(e.mcroit) > 0) {
		undoMagic(s);
		emit(c, {
			type: "magicScaled",
			side: id(c, s),
			pct: Math.round(factor(c, e, m) * 100),
			grows: true
		});
		play(c, s, current(c, e, m));
	}
	const every = n$1(e.mpulse);
	if (every > 0 && m.turns % every === 0 && s.magicActive) {
		emit(c, {
			type: "magicPulse",
			side: id(c, s)
		});
		play(c, s, current(c, e, m));
	}
	if (n$1(e.minstable) > 0 && s.magicActive && x.hp > 0 && roll(c, n$1(e.minstable))) {
		undoMagic(s);
		emit(c, {
			type: "magicUnstable",
			side: id(c, s)
		});
		play(c, s, {
			type: "aleatoire",
			nbalea: 1
		});
	}
	return s.hp <= 0 ? "stop" : void 0;
}
function mirrorEffect({ c, o, x, fromMagic }) {
	const theirs = x.magicActive && !x.magicStolen ? effetOf(c, x.magic) : null;
	const mirrors = (e) => !!e && (e.type === "miroir_magie" || (e.briques || []).some((b) => mirrors(b)));
	if (!theirs || mirrors(theirs)) {
		emit(c, {
			type: "magicMirrored",
			side: id(c, o),
			from: id(c, x),
			copied: false
		});
		return;
	}
	emit(c, {
		type: "magicMirrored",
		side: id(c, o),
		from: id(c, x),
		copied: true
	});
	applyEffect(c, theirs, o, x, fromMagic);
}
const effects$40 = { miroir_magie: {
	run: mirrorEffect,
	once: true
} };
const usesMagicModes = (e) => !!e && (!!e.mdecl?.type || !!e.mterrain);

//#endregion
//#region ../../packages/engine/src/mechanics/magic-timing.ts
const startTurn$1 = (e) => Math.max(0, parseInt(String(e?.magdebut), 10) || 0);
const duration = (e) => Math.max(0, parseInt(String(e?.magduree), 10) || 0);
function act(c, s) {
	const e = effetOf(c, s.magic);
	if (!e || !hasModes(e)) {
		applyEffect(c, e, s, opponent(c, s), true);
		s.magicActed = 1;
		s.magicTurnsLeft = duration(e);
		if (e) noticeFact(c, {
			kind: "magicAct",
			who: id(c, s)
		});
		return;
	}
	s.magicTurnsLeft = duration(e);
	if (!magicWaits(c, s, e)) actMagic(c, s, e);
}
const MODE_FIELDS = [
	"mdecl",
	"mpulse",
	"mcroit",
	"mconsume",
	"mphase2",
	"msacpv",
	"maura",
	"mparasite",
	"mpartage",
	"minstable",
	"mterrain",
	"mverrou"
];
const hasModes = (e) => MODE_FIELDS.some((k) => e[k] != null && e[k] !== "" && e[k] !== false && e[k] !== 0);
function revealMagic(c, s) {
	emit(c, {
		type: "magicRevealed",
		side: id(c, s)
	});
	startMagic(c, s);
}
function startMagic(c, s) {
	const at = startTurn$1(effetOf(c, s.magic));
	if (at > s.status.turnsPlayed + 1) {
		s.magicStartTurn = at;
		emit(c, {
			type: "magicDelayed",
			side: id(c, s),
			turn: at
		});
		return;
	}
	act(c, s);
}
const magicStartOf = startTurn$1;
function delayedMagicAtStart(c, s) {
	if (!s.magicStartTurn || s.status.turnsPlayed + 1 < s.magicStartTurn) return void 0;
	s.magicStartTurn = 0;
	if (!s.magicActive || s.magicStolen || !effetOf(c, s.magic)) return void 0;
	emit(c, {
		type: "magicActivated",
		side: id(c, s)
	});
	act(c, s);
	c.sides.forEach((k) => k.cardActivated = 1);
	if (s.hp <= 0) return "stop";
}
function magicDurationEnd(c, s) {
	if (s.magicTurnsLeft > 0 && --s.magicTurnsLeft === 0 && s.magicActive) {
		s.magicActive = 0;
		undoMagic(s);
		emit(c, {
			type: "magicExpired",
			side: id(c, s)
		});
	}
}

//#endregion
//#region ../../packages/engine/src/mechanics/theft.ts
const theftState = () => ({
	timedThefts: [],
	deferredThefts: [],
	stolenMagicWaiting: [],
	theftPassivesUsed: []
});
function steal(c, o, x, carte, source, duree) {
	const turns = Math.max(0, parseInt(String(duree), 10) || 0);
	if (carte === "magie" && (x.magicActive || x.magicCancelTurns) && magicLocked(c, x, "vol")) {} else if (carte === "magie" && (x.magicActive || x.magicCancelTurns)) {
		const wasActive = x.magicActive;
		const fresh = !x.magicActed;
		x.magicActive = 0;
		x.magicCancelTurns = 0;
		x.magicStartTurn = 0;
		x.magicStolen = 1;
		if (wasActive) undoMagic(x);
		const slot = source === "piege" ? "piege" : "magie";
		const previous = source === "piege" ? {
			trap: o.trap,
			active: 0,
			triggers: o.trapTriggers,
			blocked: o.trapBlocked
		} : null;
		if (source === "piege") o.trapActive = 0;
		emit(c, {
			type: "magicStolen",
			side: id(c, o),
			from: id(c, x),
			card: x.magic,
			slot,
			turns
		});
		const theft = turns > 0 ? {
			turns,
			kind: "magie",
			slot,
			owner: x,
			card: x.magic,
			previous,
			deltas: [],
			fresh
		} : null;
		const at = magicStartOf(effetOf(c, x.magic));
		if (fresh && at > o.status.turnsPlayed + 1) {
			o.status.stolenMagicWaiting.push({
				card: x.magic,
				atTurn: at,
				theft
			});
			emit(c, {
				type: "stolenMagicDelayed",
				side: id(c, o),
				card: x.magic,
				turn: at
			});
		} else {
			const firstDelta = o.magicDeltas.length;
			applyEffect(c, effetOf(c, x.magic), o, x, true);
			if (theft) theft.deltas = o.magicDeltas.splice(firstDelta);
		}
		if (theft) o.status.timedThefts.push(theft);
	} else if (carte === "piege" && x.trapActive) {
		x.trapActive = 0;
		const previous = {
			trap: o.trap,
			active: source === "piege" ? 0 : o.trapActive,
			triggers: o.trapTriggers,
			blocked: o.trapBlocked
		};
		const ownerTriggers = x.trapTriggers;
		o.trap = x.trap;
		o.trapActive = 1;
		o.trapTriggers = ownerTriggers;
		o.trapBlocked = 0;
		emit(c, {
			type: "trapStolen",
			side: id(c, o),
			from: id(c, x),
			card: x.trap,
			turns
		});
		if (turns > 0) o.status.timedThefts.push({
			turns,
			kind: "piege",
			slot: "piege",
			owner: x,
			card: x.trap,
			previous,
			ownerTriggers
		});
	}
}
function giveBack(c, o, theft) {
	const x = theft.owner;
	if (x !== opponent(c, o)) return;
	if (theft.kind === "magie") {
		o.status.stolenMagicWaiting = o.status.stolenMagicWaiting.filter((w) => w.theft !== theft);
		replayDeltas(theft.deltas);
		if (theft.previous) restoreTrap(o, theft.previous);
		const ok = x.magic === theft.card && !x.magicActive;
		x.magicStolen = 0;
		emit(c, {
			type: "magicReturned",
			side: id(c, x),
			from: id(c, o),
			card: theft.card,
			slot: theft.slot,
			uncovered: theft.slot === "piege" ? theft.previous && theft.previous.trap : o.magic,
			ok
		});
		const back = effetOf(c, theft.card);
		if (ok && back) {
			x.magicActive = 1;
			if (theft.fresh) startMagic(c, x);
			else applyEffect(c, back, x, o, true, true);
			c.sides.forEach((s) => s.cardActivated = 1);
		}
	} else {
		const holds = o.trap === theft.card && o.trapActive;
		const payload = effetOf(c, theft.card);
		const max = payload && payload.declenchements || 1;
		const used = holds ? o.trapTriggers : theft.ownerTriggers;
		restoreTrap(o, theft.previous);
		const ok = !!(holds && x.trap === theft.card && !x.trapActive);
		if (ok) {
			x.trapTriggers = Math.min(used, max);
			x.trapActive = x.trapTriggers < max ? 1 : 0;
			x.trapBlocked = 0;
		}
		emit(c, {
			type: "trapReturned",
			side: id(c, x),
			from: id(c, o),
			card: theft.card,
			uncovered: theft.previous.trap,
			ok,
			exhausted: ok && !x.trapActive
		});
	}
}
function restoreTrap(o, previous) {
	o.trap = previous.trap;
	o.trapActive = previous.active;
	o.trapTriggers = previous.triggers;
	o.trapBlocked = previous.blocked;
}
function replayDeltas(deltas) {
	deltas.forEach((d) => {
		if ("undo" in d) {
			d.undo();
			return;
		}
		d.side[d.stat] -= d.delta;
		if (d.stat === "maxHp") d.side.hp = Math.min(d.side.hp, d.side.maxHp);
	});
}
function undoMagic(s) {
	replayDeltas(s.magicDeltas);
	s.magicDeltas = [];
}
function theftsAtStart(c, s) {
	const nextTurn = s.status.turnsPlayed + 1;
	const x = opponent(c, s);
	let acted = false;
	s.status.stolenMagicWaiting = s.status.stolenMagicWaiting.filter((w) => {
		if (nextTurn < w.atTurn) return true;
		const effect = effetOf(c, w.card);
		if (!effect) return false;
		emit(c, {
			type: "stolenMagicActivated",
			side: id(c, s),
			card: w.card
		});
		const firstDelta = s.magicDeltas.length;
		applyEffect(c, effect, s, x, true);
		if (w.theft) w.theft.deltas = s.magicDeltas.splice(firstDelta);
		c.sides.forEach((k) => k.cardActivated = 1);
		acted = true;
		return false;
	});
	if (acted && (s.hp <= 0 || over(c))) return "stop";
	s.status.deferredThefts = s.status.deferredThefts.filter((deferred) => {
		if (nextTurn < deferred.atTurn) return true;
		steal(c, s, x, deferred.effect.carte, deferred.source, deferred.effect.duree);
		return false;
	});
	s.passives.forEach((p, pi) => {
		if (p.type === "voler" && !s.status.theftPassivesUsed[pi] && nextTurn >= Math.max(1, parseInt(String(p.tourdecl), 10) || 1)) {
			s.status.theftPassivesUsed[pi] = 1;
			steal(c, s, x, p.carte, "passif", p.duree);
		}
	});
	if (s.hp <= 0 || over(c)) return "stop";
}
function timedTheftsEnd(c, s) {
	s.status.timedThefts = s.status.timedThefts.filter((theft) => {
		if (--theft.turns > 0) return true;
		giveBack(c, s, theft);
		return false;
	});
}
function theftEffect({ c, e, o, x, fromMagic, returning, onUndo }) {
	const atTurn = parseInt(String(e.tourdecl), 10) || 0;
	if (atTurn > 1 && (fromMagic || c.source === "magie") && !returning) {
		const deferred = {
			effect: e,
			atTurn,
			source: c.source
		};
		o.status.deferredThefts.push(deferred);
		onUndo(() => {
			o.status.deferredThefts = o.status.deferredThefts.filter((z) => z !== deferred);
		});
		emit(c, {
			type: "theftScheduled",
			side: id(c, o),
			carte: e.carte,
			turn: atTurn
		});
		return;
	}
	steal(c, o, x, e.carte, c.source, e.duree);
}
const effects$39 = { voler: {
	run: theftEffect,
	once: true,
	withoutTarget: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/cards.ts
function destroyEffect({ c, e, x }) {
	if (e.carte === "magie" && x.magicActive && magicLocked(c, x, "destruction")) return;
	if (e.carte === "magie" && (x.magicActive || x.magicCancelTurns)) {
		const wasActive = x.magicActive;
		x.magicActive = 0;
		x.magicCancelTurns = 0;
		if (wasActive) undoMagic(x);
		emit(c, {
			type: "magicDestroyed",
			side: id(c, x)
		});
	} else if (e.carte === "piege" && x.trapActive) {
		x.trapActive = 0;
		emit(c, {
			type: "trapDestroyed",
			side: id(c, x)
		});
	}
}
function equipEffect$1({ c, e, o, x }) {
	const card = draw(c, o.deck.filter((k) => k !== o.magic && k !== o.trap), e.carte);
	if (!card) return;
	if (e.carte === "magie") {
		o.magic = card;
		o.magicActive = 1;
		o.magicActed = 1;
		applyEffect(c, effetOf(c, card), o, x, true);
	} else {
		o.trap = card;
		o.trapActive = 1;
		o.trapTriggers = 0;
	}
	emit(c, {
		type: "equipped",
		side: id(c, o),
		card
	});
}
const effects$38 = {
	detruire: {
		run: destroyEffect,
		once: true,
		withoutTarget: true
	},
	equiper: {
		run: equipEffect$1,
		once: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/detonation.ts
function detonationDamage(c, src, dst, n) {
	c.noRevive = 1;
	try {
		return damage(c, src, dst, n);
	} finally {
		c.noRevive = 0;
	}
}
function detonate(c, o, t, q, silent, missile) {
	if (t.hp <= 0) return void 0;
	const z = t.status;
	const parts = [];
	let total = 0;
	const consumed = q.conso == null || q.conso === "" ? 100 : Math.max(0, +raw(q.conso) || 0);
	z.dots.forEach((d) => {
		total += dotAmount(c, t, d) * Math.max(0, d.turns);
		parts.push(d.kind === "poison" ? "poison" : "brulure");
	});
	z.bleeds.forEach((b) => {
		total += bleedAmount(c, t, b) * Math.max(0, b.turns);
		parts.push("saignement");
	});
	if (consumed !== 100) total = round(total * consumed / 100);
	const bonus = q.bonus == null || q.bonus === "" ? 50 : +raw(q.bonus) || 0;
	const rawDamage = Math.max(0, +raw(q.val) || 0);
	if (!parts.length && !rawDamage) {
		if (!silent) emit(c, {
			type: "detonationEmpty",
			side: id(c, t)
		});
		return;
	}
	z.dots = [];
	z.bleeds = [];
	emit(c, {
		type: "detonated",
		side: id(c, t),
		from: id(c, o),
		parts,
		explosion: missile ? "missile" : "detonation"
	});
	parts.forEach((status) => emit(c, {
		type: "statusExploded",
		side: id(c, t),
		status
	}));
	let n0 = round(total * (1 + bonus / 100));
	if (t.status.solidTurns > 0 && n0 > 0) {
		n0 = round(n0 / 2);
		emit(c, {
			type: "detonationDampened",
			side: id(c, t)
		});
	}
	n0 += rawDamage;
	const n = detonationDamage(c, o, t, n0);
	emit(c, {
		type: "damaged",
		side: id(c, t),
		amount: n,
		cause: missile ? "missile" : "detonation"
	});
	const blast = Math.max(0, +raw(q.recul) || 0);
	if (blast > 0 && o !== t && o.hp > 0) {
		const b = detonationDamage(c, t, o, round(n * blast / 100));
		if (b > 0) emit(c, {
			type: "damaged",
			side: id(c, o),
			amount: b,
			cause: "blast"
		});
	}
	return n;
}
function detonationOnHit(c, { a, d }) {
	const g = attackSources(a, (q) => q.type === "detonation")[0];
	if (g && d.hp > 0) {
		const first = g[0];
		if (g.length === 1) {
			if (roll(c, first.chance == null || first.chance === "" ? 100 : +first.chance)) detonate(c, a, d, first, true);
		} else {
			const q = mergedSource(c, g, 100);
			if (q) detonate(c, a, d, q, true);
		}
	}
	if (d.hp <= 0 || a.hp <= 0 || over(c)) return "stop";
}
function detonationEffect({ c, e, o, statusTarget }) {
	detonate(c, o, statusTarget(), e);
}
function missilesEffect({ c, e, o, x, fromMagic, returning }) {
	missiles(c, e, o, x, fromMagic, returning);
}
function missiles(c, e, o, x, fromMagic, returning) {
	const N = Math.max(1, parseInt(String(e.frappes), 10) || 3);
	for (let k = 1; k <= N && x.hp > 0 && o.hp > 0; k++) {
		emit(c, {
			type: "missileFired",
			side: id(c, x),
			from: id(c, o),
			index: k,
			of: N,
			returned: false
		});
		if (dodges(c, x)) {
			emit(c, {
				type: "missileDodged",
				side: id(c, x)
			});
			const blast = round(Math.max(0, +raw(e.val) || 0) * Math.max(0, +raw(e.recul) || 0) / 100);
			if (blast > 0) {
				emit(c, {
					type: "detonated",
					side: id(c, x),
					from: id(c, o),
					parts: [],
					explosion: "missileBeside"
				});
				for (const [s, v] of [[o, x], [x, o]]) {
					if (v.hp <= 0) continue;
					const b = detonationDamage(c, s, v, blast);
					if (b > 0) emit(c, {
						type: "damaged",
						side: id(c, v),
						amount: b,
						cause: "blast"
					});
				}
			}
			if (over(c)) {
				const next = standIn(c, x);
				if (next === x || o.hp <= 0) break;
				x = next;
			}
			continue;
		}
		const shot = blockedShot(o);
		let n = 0;
		if (shot) {
			emit(c, {
				type: "missileBlocked",
				side: id(c, x),
				by: id(c, o)
			});
			riposte(c, x, o, +raw(e.val) || 0, shot.riposte);
		} else n = detonate(c, o, x, e, true, true) || 0;
		if (n > 0 && o.hp > 0) {
			const back = reflectTotal(x, n);
			if (back > 0) {
				emit(c, {
					type: "missileFired",
					side: id(c, o),
					from: id(c, x),
					index: k,
					of: N,
					returned: true
				});
				const b = detonationDamage(c, x, o, back);
				emit(c, {
					type: "detonated",
					side: id(c, o),
					from: id(c, x),
					parts: [],
					explosion: "missileReturned"
				});
				if (b > 0) emit(c, {
					type: "damaged",
					side: id(c, o),
					amount: b,
					cause: "missileReturned"
				});
			}
		}
		if (o.hp <= 0) break;
		if (over(c)) {
			const next = standIn(c, x);
			if (next === x || o.hp <= 0) break;
			x = next;
			continue;
		}
		const element = e.mstatut === "aleatoire" ? ELEMENTS[Math.floor(c.random() * ELEMENTS.length)] : ELEMENTS.includes(e.mstatut) ? e.mstatut : null;
		if (element && x.hp > 0) {
			const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
			if (roll(c, chance)) applyEffect(c, elementStatus(element, e), o, x, fromMagic, returning);
		}
		if (over(c)) break;
	}
}
const effects$37 = {
	detonation: { run: detonationEffect },
	missiles: { run: missilesEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/direct-damage.ts
const directDamageState = () => ({ delayedDamages: [] });
function damageEffect({ c, e, o, x }) {
	const n = damage(c, o, x, summonsShield(c, x, raw(e.val)));
	emit(c, {
		type: "damaged",
		side: id(c, x),
		amount: n,
		cause: "direct"
	});
}
function delayedDamageEffect({ e, o, x, onUndo }) {
	const delayed = {
		turns: e.tours || 1,
		amount: e.val,
		source: o
	};
	x.status.delayedDamages.push(delayed);
	onUndo(() => {
		x.status.delayedDamages = x.status.delayedDamages.filter((z) => z !== delayed);
	});
}
function delayedDamages(c, s) {
	s.status.delayedDamages = s.status.delayedDamages.filter((delayed) => {
		if (--delayed.turns > 0) return true;
		const n = damage(c, delayed.source, s, summonsShield(c, s, raw(delayed.amount)));
		emit(c, {
			type: "damaged",
			side: id(c, s),
			amount: n,
			cause: "delayed"
		});
		return false;
	});
}
const effects$36 = {
	degats: {
		run: damageEffect,
		once: true
	},
	degats_tours: { run: delayedDamageEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/fatigue.ts
const fatigueState = () => ({ fatigues: [] });
const fatiguePct = (c, level) => at(c.levels.fatigue, level);
function fatigue(c, d, level, turnsIn, afterRage) {
	if (!afterRage && mistTakes(c, d, "fatigue", (t) => fatigue(c, t, level, turnsIn))) return;
	const turns = Math.max(1, parseInt(String(turnsIn), 10) || 1) + contaminationExtra(d);
	let current = d.status.fatigues[0];
	const stacked = !!current;
	if (current) {
		current.level = addLevels(current.level, level);
		current.turns = Math.max(current.turns, turns);
	} else {
		current = {
			level: addLevels(0, level),
			lost: 0,
			turns
		};
		d.status.fatigues.push(current);
	}
	const wanted = round((d.atq + current.lost) * fatiguePct(c, current.level) / 100);
	const extra = Math.min(Math.max(0, wanted - current.lost), Math.max(0, d.atq));
	current.lost += extra;
	d.atq -= extra;
	emit(c, {
		type: "fatigueApplied",
		side: id(c, d),
		stacked,
		level: current.level,
		pct: fatiguePct(c, current.level),
		amount: current.lost,
		turns: current.turns,
		afterRage: !!afterRage
	});
	if (extra > 0) emit(c, {
		type: "statChanged",
		side: id(c, d),
		stat: "atq",
		delta: -extra,
		cause: "fatigue"
	});
}
function fatiguesEnd(c, s) {
	s.status.fatigues = s.status.fatigues.filter((f) => {
		if (--f.turns > 0) return true;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "fatigue"
		});
		if (f.lost > 0) {
			s.atq += f.lost;
			emit(c, {
				type: "statChanged",
				side: id(c, s),
				stat: "atq",
				delta: f.lost,
				cause: "fatigueEnded"
			});
		}
		return false;
	});
}
const turnsOf$6 = (e) => e.fattours || e.tours || 1;
function fatigueEffect({ c, e, statusTarget, onUndo, statusEnds }) {
	const M = statusTarget();
	const before = M.status.fatigues[0] && { ...M.status.fatigues[0] };
	const atqBefore = M.atq;
	fatigue(c, M, levelOf$1("fatigue", e), turnsOf$6(e));
	const lost = atqBefore - M.atq;
	onUndo(() => {
		const f = M.status.fatigues[0];
		if (!f) return;
		const back = Math.min(lost, f.lost);
		M.atq += back;
		if (back > 0) emit(c, {
			type: "statChanged",
			side: id(c, M),
			stat: "atq",
			delta: back,
			cause: "fatigueRemoved"
		});
		if (!before) {
			M.status.fatigues = [];
			statusEnds(M, "fatigue");
		} else {
			f.level = before.level;
			f.turns = before.turns;
			f.lost = Math.max(0, f.lost - lost);
		}
	});
}
function fatigueOnHit(c, q, d) {
	if (roll(c, q.chance)) fatigue(c, d, levelOf$1("fatigue", q), turnsOf$6(q));
}
const effects$35 = { fatigue: { run: fatigueEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/fracture.ts
const fractureState = () => ({ fractures: [] });
const fractureChance = (c, f) => at(c.levels.fractureChance, f.level);
const fractureAtqPct = (c, f) => at(c.levels.fractureAtq, f.level);
function fracture(c, d, level, turns) {
	if (mistTakes(c, d, "fracture", (t) => fracture(c, t, level, turns))) return;
	if (d.status.solidTurns > 0) {
		d.status.solidTurns = 0;
		emit(c, {
			type: "solidBroken",
			side: id(c, d)
		});
	}
	turns += contaminationExtra(d);
	let current = d.status.fractures[0];
	const stacked = !!current;
	if (current) {
		current.level = addLevels(current.level, level);
		current.turns = Math.max(current.turns, turns);
	} else {
		current = {
			level: addLevels(0, level),
			turns
		};
		d.status.fractures.push(current);
	}
	emit(c, {
		type: "fractured",
		side: id(c, d),
		stacked,
		level: current.level,
		chance: fractureChance(c, current),
		atqPct: fractureAtqPct(c, current),
		turns: current.turns
	});
	if (d.status.frosts.length) shatter(c, d, "fracture");
}
function selfFracture(c, { a, d, ia }) {
	const f = a.status.fractures[0];
	if (f && roll(c, fractureChance(c, f))) {
		const n = damage(c, d, a, round(Math.max(0, a.atq) * fractureAtqPct(c, f) / 100));
		emit(c, {
			type: "damaged",
			side: ia,
			amount: n,
			cause: "selfFracture"
		});
	}
	if (over(c)) return "stop";
}
function fracturesEnd(c, s) {
	s.status.fractures = s.status.fractures.filter((f) => {
		if (--f.turns > 0) return true;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "fracture"
		});
		return false;
	});
}
const turnsOf$5 = (e) => +e.tours || 1;
function fractureEffect({ c, e, statusTarget }) {
	fracture(c, statusTarget(), levelOf$1("fracture", e), turnsOf$5(e));
}
function fractureOnHit(c, q, d) {
	if (roll(c, q.chance)) fracture(c, d, levelOf$1("fracture", q), turnsOf$5(q));
}
const effects$34 = { fracture: {
	run: fractureEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/healing.ts
const healingState = () => ({ regens: [] });
function healEffect({ c, e, o }) {
	heal(c, o, amount(e, o.maxHp));
}
function regenEffect({ c, e, o, fromMagic }) {
	const n = amount(e, o.maxHp);
	const turns = e.tours || 1;
	const regen = {
		amount: n,
		turns
	};
	o.status.regens.push(regen);
	if (fromMagic) o.magicDeltas.push({ undo: () => {
		o.status.regens = o.status.regens.filter((z) => z !== regen);
	} });
	emit(c, {
		type: "regenStarted",
		side: id(c, o),
		amount: n,
		turns
	});
}
function regensAtStart(c, s) {
	s.status.regens = s.status.regens.filter((regen) => {
		if (s.hp <= 0) return false;
		heal(c, s, regen.amount);
		if (--regen.turns > 0) return true;
		emit(c, {
			type: "regenEnded",
			side: id(c, s)
		});
		return false;
	});
	if (s.hp <= 0) return "stop";
}
function healEveryTurn(c, s, p) {
	heal(c, s, amount(p, s.maxHp));
}
const effects$33 = {
	soin: {
		run: healEffect,
		once: true
	},
	soin_tours: { run: regenEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/life-steal.ts
function lifeStealOnHit(c, { a }, st) {
	if (st.n > 0) a.passives.filter((p) => p.type === "vol_pct_atq").forEach((p) => {
		if (roll(c, p.chance)) heal(c, a, round(st.n * raw(p.pctatq) / 100));
	});
}
function lifeStealEffect({ c, e, o, x }) {
	const n = damage(c, o, x, summonsShield(c, x, raw(e.val)));
	emit(c, {
		type: "damaged",
		side: id(c, x),
		amount: n,
		cause: "lifeSteal"
	});
	heal(c, o, n);
}
const effects$32 = { vol_vie: {
	run: lifeStealEffect,
	once: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/magic-cancel.ts
const cancelsMagic = (e) => !!e && (e.type === "annule_magies" || (e.briques || []).some((b) => b && b.type === "annule_magies"));
const cancelTurns = (e) => {
	const brick = e.type === "annule_magies" ? e : (e.briques || []).find((b) => b && b.type === "annule_magies");
	return Math.max(0, parseInt(String(brick && brick.tours), 10) || 0);
};
function settleMagicCancellations(c, order) {
	order.forEach((s) => {
		const x = opponent(c, s);
		if (s.magicActive && cancelsMagic(effetOf(c, s.magic)) && x.magicActive) {
			if (effetOf(c, x.magic)?.mverrou) return;
			x.magicActive = 0;
			x.magicCancelStage = 1;
			x.magicCancelTurns = cancelTurns(effetOf(c, s.magic));
			x.magicNeverActed = 1;
		}
	});
}
function magicCancelEffect({ c, e, x }) {
	if (x.magicCancelStage !== 1 && x.magicActive && magicLocked(c, x, "annulation")) return;
	if (x.magicCancelStage === 1) {
		x.magicCancelStage = 2;
		if (effetOf(c, x.magic)) emit(c, {
			type: "magicRevealed",
			side: id(c, x)
		});
		emit(c, {
			type: "magicCancelled",
			side: id(c, x),
			turns: x.magicCancelTurns
		});
	} else if (x.magicActive) {
		x.magicActive = 0;
		undoMagic(x);
		x.magicCancelTurns = Math.max(0, parseInt(String(e.tours), 10) || 0);
		x.magicNeverActed = 0;
		emit(c, {
			type: "magicCancelled",
			side: id(c, x),
			turns: x.magicCancelTurns
		});
	}
}
function magicCancelEnd(c, s) {
	if (s.magicCancelTurns > 0 && --s.magicCancelTurns === 0 && !s.magicActive && effetOf(c, s.magic)) {
		const neverActed = s.magicNeverActed;
		s.magicActive = 1;
		s.magicCancelStage = 0;
		s.magicNeverActed = 0;
		s.magicActed = 1;
		emit(c, {
			type: "magicBack",
			side: id(c, s)
		});
		applyEffect(c, effetOf(c, s.magic), s, opponent(c, s), true, !neverActed);
		c.sides.forEach((k) => k.cardActivated = 1);
		if (s.hp <= 0) return "stop";
	}
}
const effects$31 = { annule_magies: {
	run: magicCancelEffect,
	withoutTarget: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/knell.ts
const knellState = () => ({ knell: null });
const round1 = (n) => Math.round(n * 10) / 10;
const knellSpeed = (c, k) => at(c.levels.glas, k.level);
function toll(c, d, level) {
	if (d.hp <= 0 || level <= 0) return;
	if (mistTakes(c, d, "knell", (t) => toll(c, t, level))) return;
	const k = d.status.knell;
	if (!k) d.status.knell = {
		threshold: 0,
		level: addLevels(0, level),
		skulls: 3
	};
	else {
		k.level = addLevels(k.level, level);
		k.skulls = 3;
	}
	const now = d.status.knell;
	emit(c, {
		type: "knellLaid",
		side: id(c, d),
		level: now.level,
		speed: knellSpeed(c, now),
		stacked: !!k
	});
}
function knellCheck(c, s) {
	const k = s.status.knell;
	if (!k || s.hp <= 0 || k.threshold <= 0) return;
	if (s.hp > Math.ceil(s.maxHp * k.threshold / 100)) return;
	emit(c, {
		type: "knelled",
		side: id(c, s)
	});
	c.knelling = 1;
	c.noRevive = 1;
	try {
		const n = damage(c, opponent(c, s), s, s.hp);
		emit(c, {
			type: "damaged",
			side: id(c, s),
			amount: n,
			cause: "knell"
		});
	} finally {
		c.knelling = 0;
		c.noRevive = 0;
	}
}
function knellRises(c, s) {
	const k = s.status.knell;
	if (!k || s.hp <= 0) return void 0;
	k.threshold = Math.min(100, round1(k.threshold + knellSpeed(c, k)));
	emit(c, {
		type: "knellRose",
		side: id(c, s),
		threshold: k.threshold
	});
	knellCheck(c, s);
	return s.hp <= 0 ? "stop" : void 0;
}
function knellPurified(c, s) {
	const k = s.status.knell;
	if (!k) return false;
	k.skulls--;
	if (k.skulls <= 0) {
		s.status.knell = null;
		return true;
	}
	k.threshold = round1(k.threshold * 2 / 3);
	emit(c, {
		type: "knellReceded",
		side: id(c, s),
		threshold: k.threshold,
		skulls: k.skulls
	});
	return false;
}
function knellEffect({ c, e, statusTarget }) {
	toll(c, statusTarget(), levelOf$1("glas", e));
}
function knellOnHit(c, q, d) {
	if (roll(c, q.chance)) toll(c, d, levelOf$1("glas", q));
}
const effects$30 = { glas_effet: {
	run: knellEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/purification.ts
const purificationState = () => ({
	purificationUses: [],
	scheduledPurifications: []
});
const hasPurifiableStatus = (z) => z.dots.length || z.curses.length || z.bleeds.length || z.frosts.length || !!z.knell || z.fractures.length || z.fatigues.length || z.rootings.length || !!z.contamination || !!z.gag || !!z.charm || !!z.lightning || z.nextAttackCancelled > 0 || z.nextAttackBlocked > 0;
function purify(c, t, silent) {
	const z = t.status;
	const removed = [];
	z.dots.forEach((d) => removed.push(d.kind === "poison" ? "poison" : "brulure"));
	z.curses.forEach(() => removed.push("malediction"));
	z.bleeds.forEach(() => removed.push("saignement"));
	z.frosts.forEach(() => removed.push("gel"));
	z.fatigues.forEach(() => removed.push("fatigue"));
	z.fractures.forEach(() => removed.push("fracture"));
	z.rootings.forEach(() => removed.push("enracinement"));
	if (z.contamination) removed.push("contamination");
	if (z.gag) removed.push("gag");
	if (z.charm) removed.push("charme");
	if (liftLightning(t)) removed.push("foudre");
	if (knellPurified(c, t)) removed.push("glas");
	const attackWasCancelled = z.nextAttackCancelled > 0 || z.nextAttackBlocked > 0;
	const curseBack = atqLostToCurses(t);
	const fatigueBack = z.fatigues.reduce((q, f) => q + (f.lost || 0), 0);
	if (attackWasCancelled) removed.push("annule");
	z.dots = [];
	z.curses = [];
	z.bleeds = [];
	z.frosts = [];
	z.fractures = [];
	z.fatigues = [];
	z.rootings = [];
	z.contamination = null;
	z.gag = null;
	z.charm = null;
	z.nextAttackCancelled = 0;
	z.nextAttackBlocked = 0;
	if (!silent) emit(c, {
		type: "purified",
		side: id(c, t),
		removedSomething: !!(removed.length || curseBack),
		stunned: z.stunTurns > 0
	});
	if (curseBack > 0) {
		t.atq += curseBack;
		emit(c, {
			type: "statChanged",
			side: id(c, t),
			stat: "atq",
			delta: curseBack,
			cause: "curseLifted"
		});
	}
	if (fatigueBack > 0) {
		t.atq += fatigueBack;
		emit(c, {
			type: "statChanged",
			side: id(c, t),
			stat: "atq",
			delta: fatigueBack,
			cause: "fatigueLifted"
		});
	}
	if (!silent) removed.forEach((status) => emit(c, {
		type: "statusDispelled",
		side: id(c, t),
		status
	}));
}
function scheduledPurifications(c, s) {
	s.status.scheduledPurifications = s.status.scheduledPurifications.filter((scheduled) => {
		if (scheduled.target.hp <= 0) return false;
		if (++scheduled.counter < scheduled.every) return true;
		scheduled.counter = 0;
		purify(c, scheduled.target);
		return --scheduled.left > 0;
	});
	if (s.hp <= 0) return "stop";
}
function purificationPassives(c, s) {
	s.passives.forEach((p, pi) => {
		if (p.type === "purification" && (!p.every || c.round % raw(p.every) === 0) && (!p.fois || (s.status.purificationUses[pi] || 0) < p.fois) && hasPurifiableStatus(s.status)) {
			s.status.purificationUses[pi] = (s.status.purificationUses[pi] || 0) + 1;
			purify(c, s);
		}
	});
	if (s.hp <= 0) return "stop";
}
function purificationEffect({ c, e, o, x, fromMagic }) {
	const target = e.cible === "adversaire" ? x : o;
	purify(c, target);
	const left = Math.max(0, (e.fois || 1) - 1);
	if (left > 0) {
		const scheduled = {
			target,
			every: Math.max(1, e.every || 1),
			left,
			counter: 0
		};
		o.status.scheduledPurifications.push(scheduled);
		if (fromMagic) o.magicDeltas.push({ undo: () => {
			o.status.scheduledPurifications = o.status.scheduledPurifications.filter((z) => z !== scheduled);
		} });
	}
}
const effects$29 = { purification: {
	run: purificationEffect,
	once: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/rage.ts
const rageState = () => ({ rages: [] });
const rageBonus = (s) => s.status.rages.reduce((q, g) => q + g.bonus, 0);
function ragesEnd(c, s) {
	s.status.rages = s.status.rages.filter((rage) => {
		if (--rage.turns > 0) return true;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "rage"
		});
		if (rage.fatigueTurns > 0 && rage.fatigueLevel > 0) fatigue(c, s, rage.fatigueLevel, rage.fatigueTurns, true);
		return false;
	});
}
function rageEffect({ c, e, o, onUndo, statusEnds }) {
	const bonus = amount({
		u: e.u,
		val: e.ragev || 0
	}, o.atq);
	const turns = e.ragetours || 1;
	const rage = {
		bonus,
		turns,
		fatigueLevel: rageFatigueLevel(e),
		fatigueTurns: e.fattours || 0
	};
	o.status.rages.push(rage);
	onUndo(() => {
		if (o.status.rages.includes(rage)) {
			o.status.rages = o.status.rages.filter((z) => z !== rage);
			if (!o.status.rages.length) statusEnds(o, "rage");
		}
	});
	emit(c, {
		type: "rageStarted",
		side: id(c, o),
		bonus,
		turns
	});
	if (o.status.charm) {
		o.status.charm = null;
		emit(c, {
			type: "charmBroken",
			side: id(c, o)
		});
	}
}
const effects$28 = { rage: { run: rageEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/revive.ts
const reviveState = () => ({
	usedReviveSources: [],
	grantedRevives: [],
	reconstructions: 0,
	reconstructionGranted: false
});
const RECONSTRUCTION = {
	chance: 65,
	chanceStep: 15,
	chanceMin: 5,
	hp: 70,
	hpStep: 10,
	hpMin: 20
};
function hasReconstruction(c, d) {
	if (d.status.reconstructionGranted || d.passives.some((p) => p.type === "reconstruction")) return true;
	const me = d.magicActive ? effetOf(c, d.magic) : null;
	if (!me) return false;
	return me.type === "reconstruction" ? true : (me.briques || []).some((b) => b.type === "reconstruction");
}
function reconstruct(c, d, later) {
	if (!hasReconstruction(c, d)) return null;
	const R = RECONSTRUCTION;
	const n = d.status.reconstructions;
	const chance = Math.max(R.chanceMin, R.chance - R.chanceStep * n);
	if (!roll(c, chance)) {
		const fail = () => emit(c, {
			type: "reconstructionFailed",
			side: id(c, d),
			chance
		});
		if (later) c.pendingEffects.push(fail);
		else fail();
		return null;
	}
	d.status.reconstructions++;
	return Math.max(R.hpMin, R.hp - R.hpStep * n);
}
function reviveTrapOnLethal(c, dst) {
	const trapPayload = dst.trapActive && effetOf(c, dst.trap);
	const trapEffect = trapPayload && trapPayload.effet;
	const reviveBrick = !c.noRevive && trapEffect && (trapEffect.type === "reanimation" ? trapEffect : (trapEffect.briques || []).find((b) => b && b.type === "reanimation"));
	const x = opponent(c, dst);
	if (reviveBrick && trapPayload.condition && trapPayload.condition.type === "proprio_meurt" && dst.trapTriggers < (trapPayload.declenchements || 1) && !(x.status.trapImmunityTurns > 0)) {
		const rest = trapEffect.briques ? { briques: trapEffect.briques.filter((b) => b !== reviveBrick) } : null;
		return {
			card: dst.trap,
			pct: reviveBrick.pctrev || 0,
			rest
		};
	}
	scan(c, {
		kind: "death",
		who: id(c, dst),
		skip: 1
	});
	return null;
}
function reviveSource(c, d) {
	const sources = [...d.status.grantedRevives, ...d.passives.filter((p) => p.type === "reanimation")];
	const me = d.magicActive ? effetOf(c, d.magic) : null;
	if (me) (me.type === "reanimation" ? [me] : (me.briques || []).filter((b) => b.type === "reanimation")).forEach((b) => sources.push(b));
	return sources.find((z) => !d.status.usedReviveSources.includes(z));
}
function reviveOnLethal(c, dst, trap) {
	if (c.noRevive && (reviveSource(c, dst) || hasReconstruction(c, dst))) c.pendingEffects.push(() => emit(c, {
		type: "reviveDenied",
		side: id(c, dst),
		...c.knelling ? { by: "knell" } : {}
	}));
	if (c.noRevive) return;
	if (trap) {
		dst.hp = 0;
		c.pendingRevives.push({
			side: dst,
			pct: trap.pct,
			trap
		});
		return;
	}
	const reviveFrom = reviveSource(c, dst);
	if (reviveFrom) {
		dst.status.usedReviveSources.push(reviveFrom);
		dst.hp = 0;
		c.pendingRevives.push({
			side: dst,
			pct: reviveFrom.pctrev || 0,
			trap: null
		});
		return;
	}
	const pct = reconstruct(c, dst, true);
	if (pct !== null) {
		dst.hp = 0;
		c.pendingRevives.push({
			side: dst,
			pct,
			trap: null
		});
	}
}
function reform(c, d, pct) {
	d.status.executionMarks = 0;
	const hp = Math.max(1, Math.min(d.maxHp, round(d.maxHp * raw(pct) / 100)));
	d.hp = hp;
	emit(c, {
		type: "revived",
		side: id(c, d),
		hp,
		pct
	});
	purify(c, d, true);
}
function flushRevives(c) {
	while (c.pendingRevives.length) {
		const { side: d, pct, trap } = c.pendingRevives.shift();
		emit(c, {
			type: "shattered",
			side: id(c, d)
		});
		if (!trap) {
			reform(c, d, pct);
			continue;
		}
		const x = opponent(c, d);
		d.trapTriggers++;
		c.trapChainDepth++;
		try {
			emit(c, {
				type: "trapFired",
				side: id(c, d)
			});
			if (d.trapActive && d.trap === trap.card) {
				reform(c, d, pct);
				if (trap.rest) {
					c.reviving = 1;
					applyEffect(c, trap.rest, d, x);
					c.reviving = 0;
				}
			} else {
				const from = reviveSource(c, d);
				if (from) {
					d.status.usedReviveSources.push(from);
					reform(c, d, from.pctrev || 0);
				} else {
					const pct = reconstruct(c, d, false);
					if (pct !== null) reform(c, d, pct);
				}
			}
		} finally {
			c.trapChainDepth--;
		}
		c.sides.forEach((s) => s.cardActivated = 1);
	}
}
function reviveEffect({ c, e, o, fromMagic }) {
	if (fromMagic) return;
	o.status.grantedRevives.push({ pctrev: e.pctrev || 0 });
	emit(c, {
		type: "reviveGranted",
		side: id(c, o),
		pct: e.pctrev || 0
	});
}
function reconstructionEffect({ o, fromMagic }) {
	if (!fromMagic) o.status.reconstructionGranted = true;
}
const effects$27 = {
	reanimation: { run: reviveEffect },
	reconstruction: { run: reconstructionEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/solidification.ts
const solidificationState = () => ({ solidTurns: 0 });
function solidify(c, s, chance, turnsIn) {
	const turns = Math.max(1, parseInt(String(turnsIn), 10) || 1);
	if (!roll(c, chance)) return false;
	s.status.solidTurns = Math.max(s.status.solidTurns, turns);
	emit(c, {
		type: "solidified",
		side: id(c, s),
		turns
	});
	return true;
}
function solidificationAtStart(c, s) {
	s.passives.forEach((p) => {
		if (p.type === "solidification" && !(s.status.solidTurns > 0)) solidify(c, s, p.chance == null || p.chance === "" ? 100 : +p.chance || 0, p.tours);
	});
}
function opponentSolidification(c, s) {
	const x = opponent(c, s);
	if (x.status.solidTurns > 0 && --x.status.solidTurns === 0) emit(c, {
		type: "statusEnded",
		side: id(c, x),
		status: "solid"
	});
	if (s.hp <= 0) return "stop";
}
function solidificationEffect({ c, e, o, fromMagic, statusEnds }) {
	if (solidify(c, o, e.chance == null || e.chance === "" ? 100 : +e.chance || 0, e.tours) && fromMagic) o.magicDeltas.push({ undo: () => {
		if (o.status.solidTurns > 0) {
			o.status.solidTurns = 0;
			statusEnds(o, "solid");
		}
	} });
}
const effects$26 = { solidification: { run: solidificationEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/stats.ts
function atqEffect({ c, e, target: T, delta }) {
	const d = amount(e, T.atq);
	T.atq = Math.max(0, T.atq + d);
	delta(T, "atq", d);
	emit(c, {
		type: "statChanged",
		side: id(c, T),
		stat: "atq",
		delta: d,
		cause: "effect"
	});
}
function maxHpEffect({ c, e, target: T, delta }) {
	const d = amount(e, T.maxHp);
	T.maxHp = Math.max(1, T.maxHp + d);
	T.hp = Math.max(1, Math.min(T.maxHp, T.hp + d));
	delta(T, "maxHp", d);
	emit(c, {
		type: "statChanged",
		side: id(c, T),
		stat: "max",
		delta: d,
		cause: "effect"
	});
}
function swapAtqEffect({ c, o, x }) {
	[o.atq, x.atq] = [x.atq, o.atq];
	emit(c, {
		type: "statsSwapped",
		side: id(c, o),
		with: id(c, x),
		what: "atq"
	});
}
function swapAtqHpEffect({ c, statusTarget }) {
	const Q = statusTarget();
	[Q.atq, Q.hp] = [Q.hp, Q.atq];
	Q.hp = Math.max(1, Q.hp);
	Q.maxHp = Q.hp;
	emit(c, {
		type: "attackAndHpSwapped",
		side: id(c, Q)
	});
}
function swapHpEffect({ c, o, x }) {
	[o.hp, x.hp] = [x.hp, o.hp];
	[o.maxHp, x.maxHp] = [x.maxHp, o.maxHp];
	emit(c, {
		type: "statsSwapped",
		side: id(c, o),
		with: id(c, x),
		what: "hp"
	});
}
function swapAllEffect({ c, o, x }) {
	[o.atq, x.atq] = [x.atq, o.atq];
	[o.hp, x.hp] = [x.hp, o.hp];
	[o.maxHp, x.maxHp] = [x.maxHp, o.maxHp];
	emit(c, {
		type: "statsSwapped",
		side: id(c, o),
		with: id(c, x),
		what: "all"
	});
}
const statsState = () => ({ growths: {} });
function grows(s, p) {
	const max = parseInt(String(p.fois), 10) || 0;
	if (max <= 0) return true;
	const i = s.passives.indexOf(p);
	const done = s.status.growths[i] || 0;
	if (done >= max) return false;
	s.status.growths[i] = done + 1;
	return true;
}
function atqGrowth(c, s, p) {
	if (c.round % raw(p.tours) !== 0) return;
	if (!grows(s, p)) return;
	const gain = amount(p, s.atq);
	s.atq += gain;
	emit(c, {
		type: "statChanged",
		side: id(c, s),
		stat: "atq",
		delta: gain,
		cause: "growth"
	});
}
function maxHpGrowth(c, s, p) {
	if (c.round % raw(p.tours) !== 0) return;
	if (!grows(s, p)) return;
	const gain = amount(p, s.maxHp);
	s.maxHp += gain;
	s.hp += gain;
	emit(c, {
		type: "statChanged",
		side: id(c, s),
		stat: "max",
		delta: gain,
		cause: "growth"
	});
}
const effects$25 = {
	atq_mod: { run: atqEffect },
	pv_mod: { run: maxHpEffect },
	echange_atq: {
		run: swapAtqEffect,
		once: true,
		withoutTarget: true
	},
	echange_atq_def: {
		run: swapAtqHpEffect,
		once: true,
		withoutTarget: true
	},
	echange_pv: {
		run: swapHpEffect,
		once: true,
		withoutTarget: true
	},
	echange_tout: {
		run: swapAllEffect,
		once: true,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/status-sharing.ts
function negativesOf(s) {
	const z = s.status;
	return {
		dots: z.dots.map((d) => ({ ...d })),
		curses: z.curses.map((q) => ({
			lost: 0,
			turns: q.turns,
			pending: true
		})),
		bleeds: z.bleeds.map((b) => ({ ...b })),
		frosts: z.frosts.map((f) => ({ ...f })),
		fatigues: z.fatigues.map((f) => ({
			...f,
			lost: 0
		})),
		fractures: z.fractures.map((f) => ({ ...f })),
		rootings: z.rootings.map((r) => ({ ...r })),
		contamination: z.contamination ? { ...z.contamination } : null,
		gag: z.gag ? { ...z.gag } : null
	};
}
function kindsOf(n) {
	return [.../* @__PURE__ */ new Set([
		...n.dots.map((d) => d.kind === "poison" ? "poison" : "brulure"),
		...n.curses.length ? ["malediction"] : [],
		...n.bleeds.length ? ["saignement"] : [],
		...n.frosts.length ? ["gel"] : [],
		...n.fatigues.length ? ["fatigue"] : [],
		...n.fractures.length ? ["fracture"] : [],
		...n.rootings.length ? ["enracinement"] : [],
		...n.contamination ? ["contamination"] : [],
		...n.gag ? ["gag"] : []
	])];
}
function clearNegatives(c, s) {
	const z = s.status;
	const curseBack = atqLostToCurses(s);
	const fatigueBack = z.fatigues.reduce((q, f) => q + (f.lost || 0), 0);
	z.dots = [];
	z.curses = [];
	z.bleeds = [];
	z.frosts = [];
	z.fatigues = [];
	z.fractures = [];
	z.rootings = [];
	z.contamination = null;
	z.gag = null;
	if (curseBack > 0) {
		s.atq += curseBack;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: curseBack,
			cause: "curseLifted"
		});
	}
	if (fatigueBack > 0) {
		s.atq += fatigueBack;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: fatigueBack,
			cause: "fatigueLifted"
		});
	}
}
function merge(list, add, same) {
	const now = list.find(same);
	if (!now) list.push({ ...add });
	else {
		now.level = addLevels(now.level, add.level);
		now.turns = Math.max(now.turns, add.turns);
	}
}
function placeNegatives(c, s, all) {
	const z = s.status;
	const n = isLivingWeapon(s) ? {
		...all,
		dots: [],
		bleeds: [],
		frosts: []
	} : all;
	n.dots.forEach((d) => merge(z.dots, d, (x) => x.kind === d.kind));
	n.bleeds.forEach((b) => merge(z.bleeds, b, () => true));
	n.fractures.forEach((f) => merge(z.fractures, f, () => true));
	n.curses.forEach((q) => z.curses.push({ ...q }));
	n.frosts.forEach((f) => {
		const now = z.frosts[0];
		if (!now) z.frosts = [{ ...f }];
		else {
			now.level = Math.min(3, Math.max(now.level, f.level));
			now.boost = Math.max(now.boost, f.boost);
			now.turns = Math.max(now.turns, f.turns);
		}
	});
	n.rootings.forEach((r) => {
		const now = z.rootings.find((x) => x.variant === r.variant);
		if (!now) z.rootings.push({ ...r });
		else {
			now.turns = Math.max(now.turns, r.turns);
			now.val = Math.max(now.val, r.val);
			now.level = Math.max(now.level, r.level);
			now.poisonTurns = Math.max(now.poisonTurns, r.poisonTurns);
		}
	});
	if (n.contamination) z.contamination = { turns: Math.max(z.contamination?.turns ?? 0, n.contamination.turns) };
	if (n.gag) {
		const g = n.gag;
		const now = z.gag;
		z.gag = now ? {
			turns: Math.max(now.turns, g.turns),
			hammer: Math.max(now.hammer, g.hammer),
			hammerPct: Math.max(now.hammerPct, g.hammerPct),
			tnt: Math.max(now.tnt, g.tnt),
			tntDamage: Math.max(now.tntDamage, g.tntDamage),
			banana: Math.max(now.banana, g.banana),
			bananaPct: Math.max(now.bananaPct, g.bananaPct)
		} : { ...g };
	}
	n.fatigues.forEach((f) => {
		let now = z.fatigues[0];
		if (!now) {
			now = {
				level: f.level,
				lost: 0,
				turns: f.turns
			};
			z.fatigues.push(now);
		} else {
			now.level = addLevels(now.level, f.level);
			now.turns = Math.max(now.turns, f.turns);
		}
		const wanted = round((s.atq + now.lost) * fatiguePct(c, now.level) / 100);
		const extra = Math.min(Math.max(0, wanted - now.lost), Math.max(0, s.atq));
		now.lost += extra;
		s.atq -= extra;
		if (extra > 0) emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: -extra,
			cause: "fatigue"
		});
	});
}
function swapStatusesEffect({ c, o, x }) {
	const mine = negativesOf(o);
	const theirs = negativesOf(x);
	clearNegatives(c, o);
	clearNegatives(c, x);
	placeNegatives(c, x, mine);
	placeNegatives(c, o, theirs);
	emit(c, {
		type: "statusesShared",
		side: id(c, o),
		with: id(c, x),
		mode: "swap",
		given: kindsOf(mine),
		taken: kindsOf(theirs),
		copied: []
	});
}
function shareStatusesEffect({ c, o, x }) {
	const mine = negativesOf(o);
	placeNegatives(c, x, mine);
	emit(c, {
		type: "statusesShared",
		side: id(c, o),
		with: id(c, x),
		mode: "share",
		given: kindsOf(mine),
		taken: [],
		copied: []
	});
}
function copyStatusesEffect({ c, o, x }) {
	const z = o.status;
	const y = x.status;
	const copied = [];
	if (y.reflects.length) {
		z.reflects.push(...y.reflects.map((r) => ({ ...r })));
		copied.push("renvoi");
	}
	if (y.guards.length) {
		z.guards.push(...y.guards.map((g) => ({ ...g })));
		copied.push("reduction");
	}
	if (y.doublings.length) {
		z.doublings.push(...y.doublings.map((d) => ({ ...d })));
		copied.push("double");
	}
	if (y.rages.length) {
		z.rages.push(...y.rages.map((r) => ({ ...r })));
		copied.push("rage");
	}
	if (y.dodgeBonus > 0) {
		z.dodgeBonus = Math.max(z.dodgeBonus, y.dodgeBonus);
		copied.push("esquive");
	}
	if (y.mist) {
		z.mist = z.mist && z.mist.level >= y.mist.level ? {
			level: z.mist.level,
			turns: Math.max(z.mist.turns, y.mist.turns)
		} : { ...y.mist };
		copied.push("brume");
	}
	if (y.trapImmunityTurns > 0) {
		z.trapImmunityTurns = Math.max(z.trapImmunityTurns, y.trapImmunityTurns);
		copied.push("insensible");
	}
	emit(c, {
		type: "statusesShared",
		side: id(c, o),
		with: id(c, x),
		mode: "copy",
		given: [],
		taken: [],
		copied
	});
}
function distortionEffect({ c, e, o, x }) {
	const z = x.status;
	const loss = e.val == null || e.val === "" ? 50 : Math.min(100, Math.max(0, +e.val || 0));
	const keep = (n) => Math.floor(n * (100 - loss) / 100);
	const turned = [];
	const weakened = [];
	const removed = [];
	if (z.mist) {
		z.mist = null;
		removed.push("brume");
	}
	if (z.trapImmunityTurns > 0) {
		z.trapImmunityTurns = 0;
		removed.push("insensible");
	}
	if (z.reflects.length) {
		z.reflects = z.reflects.map((r) => ({
			...r,
			pct: keep(Number(r.pct) || 0)
		}));
		weakened.push("renvoi");
	}
	if (z.guards.length) {
		z.guards = z.guards.map((g) => ({
			...g,
			value: keep(g.value)
		}));
		weakened.push("reduction");
	}
	if (z.dodgeBonus > 0) {
		z.dodgeBonus = keep(z.dodgeBonus);
		weakened.push("esquive");
	}
	const rages = z.rages;
	const doublings = z.doublings;
	z.rages = [];
	z.doublings = [];
	if (rages.length) turned.push("rage");
	if (doublings.length) turned.push("double");
	emit(c, {
		type: "distorted",
		side: id(c, x),
		by: id(c, o),
		loss,
		turned,
		weakened,
		removed
	});
	rages.forEach((r) => fatigue(c, x, Math.max(1, r.fatigueLevel), r.turns));
	doublings.forEach((d) => curse(c, x, d.turns));
}
const effects$24 = {
	echange_statuts: {
		run: swapStatusesEffect,
		once: true,
		withoutTarget: true
	},
	partage_statuts: {
		run: shareStatusesEffect,
		once: true,
		withoutTarget: true
	},
	copie_statuts: {
		run: copyStatusesEffect,
		once: true,
		withoutTarget: true
	},
	distorsion: {
		run: distortionEffect,
		once: true,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/stun.ts
const stunState = () => ({ stunTurns: 0 });
function stunned(c, { a, ia }) {
	if (!a.status.stunTurns) return void 0;
	a.status.stunTurns--;
	emit(c, {
		type: "cannotAttack",
		side: ia,
		reason: "stunned",
		stillStunned: a.status.stunTurns > 0
	});
	return "stop";
}
function stunOnHit(c, { a, d }) {
	const sources = [...a.passives, ...a.status.attackEffects].filter((q) => q.type === "etourdir" && (+raw(q.chance) || 0) > 0).map((q) => ({
		...q,
		chance: +raw(q.chance)
	}));
	const totalChance = sources.reduce((q, p) => q + p.chance, 0);
	const attempts = Math.max(1, ...sources.map((q) => parseInt(String(q.essais), 10) || 1));
	let stunnedNow = false;
	for (let k = 0; k < attempts && totalChance > 0 && !stunnedNow; k++) stunnedNow = roll(c, Math.min(100, totalChance));
	if (!(totalChance > 0 && stunnedNow)) return void 0;
	let u = c.random() * totalChance;
	let source = sources[sources.length - 1];
	for (const q of sources) {
		if (u < q.chance) {
			source = q;
			break;
		}
		u -= q.chance;
	}
	layStun(c, d, Math.max(1, parseInt(String(source.tours), 10) || 1), "attack");
}
function layStun(c, M, turns, by) {
	if (mistTakes(c, M, "stun", (t) => layStun(c, t, turns, by))) return;
	if (M.status.solidTurns > 0) {
		emit(c, {
			type: "stunBlockedBySolid",
			side: id(c, M)
		});
		return;
	}
	M.status.stunTurns = Math.max(M.status.stunTurns, turns);
	emit(c, {
		type: "stunned",
		side: id(c, M),
		turns,
		by
	});
}
function stunEffect({ c, e, statusTarget }) {
	const M = statusTarget();
	const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
	const turns = Math.max(1, parseInt(String(e.tours), 10) || 1);
	const attempts = Math.max(1, parseInt(String(e.essais), 10) || 1);
	let ok = false;
	for (let k = 0; k < attempts && !ok; k++) ok = roll(c, chance);
	if (!ok) {
		emit(c, {
			type: "stunResisted",
			side: id(c, M),
			chance,
			attempts
		});
		return;
	}
	layStun(c, M, turns, "effect");
}
const effects$23 = { etourdir_effet: {
	run: stunEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/swallow.ts
const swallowState = () => ({
	swallowMarks: 0,
	swallowedBy: null,
	swallowing: null,
	digestTurns: 0
});
const hasNegativeStatus = (z) => z.dots.length || z.frosts.length || z.curses.length || z.bleeds.length || z.fatigues.length;
function markSwallow(c, d, n) {
	if (d.hp <= 0 || d.status.swallowedBy) return;
	for (let k = 0; k < n && d.status.swallowMarks < 2; k++) {
		d.status.swallowMarks++;
		emit(c, {
			type: "swallowMarkReceived",
			side: id(c, d),
			marks: d.status.swallowMarks
		});
	}
}
function swallow(c, a, d, q) {
	const ratio = Math.max(0, q.ratio == null || q.ratio === "" ? 3 : +q.ratio || 0);
	d.status.swallowMarks = 0;
	if (a.hp < ratio * d.atq) {
		emit(c, {
			type: "swallowFailed",
			side: id(c, a),
			target: id(c, d),
			ratio
		});
		return false;
	}
	const state = {
		victim: d,
		bites: 0,
		maxBites: Math.max(1, parseInt(String(q.tours), 10) || 3),
		pct: q.pctmache == null || q.pctmache === "" ? 10 : +q.pctmache || 0,
		base: q.machebase === "actuels" ? "actuels" : "max",
		digestTurns: Math.max(0, parseInt(String(q.repos), 10) || 0),
		fresh: 1,
		single: 0
	};
	d.status.swallowedBy = a;
	a.status.swallowing = state;
	emit(c, {
		type: "swallowed",
		side: id(c, a),
		target: id(c, d)
	});
	if (hasNegativeStatus(d.status)) {
		state.single = 1;
		transferStatuses(c, a, d);
	}
	return true;
}
function transferStatuses(c, a, d) {
	const z = d.status;
	const longer = (t) => Math.ceil((t || 1) * 1.5);
	const dots = z.dots.slice();
	const frosts = z.frosts.slice();
	const curses = z.curses.slice();
	const bleeds = z.bleeds.slice();
	const fatigues = z.fatigues.slice();
	const atqBack = atqLostToCurses(d) + fatigues.reduce((q, f) => q + (f.lost || 0), 0);
	const kinds = [.../* @__PURE__ */ new Set([
		...dots.map((x) => x.kind === "poison" ? "poison" : "brulure"),
		...frosts.length ? ["gel"] : [],
		...curses.length ? ["malediction"] : [],
		...bleeds.length ? ["saignement"] : [],
		...fatigues.length ? ["fatigue"] : []
	])];
	z.dots = [];
	z.frosts = [];
	z.curses = [];
	z.bleeds = [];
	z.fatigues = [];
	emit(c, {
		type: "statusesTransferred",
		side: id(c, a),
		from: id(c, d),
		kinds
	});
	kinds.forEach((status) => emit(c, {
		type: "statusLostToSwallower",
		side: id(c, d),
		status
	}));
	if (atqBack > 0) {
		d.atq += atqBack;
		emit(c, {
			type: "statChanged",
			side: id(c, d),
			stat: "atq",
			delta: atqBack,
			cause: "statusesLeft"
		});
	}
	dots.forEach((x) => damageOverTime(c, a, x.kind, x.level + 1, longer(x.turns)));
	frosts.forEach((f) => freeze(c, a, longer(f.turns), f.level, round(f.boost * 1.5)));
	curses.forEach((x) => curse(c, a, longer(x.turns)));
	bleeds.forEach((b) => bleed(c, a, b.level + 1, longer(b.turns)));
	fatigues.forEach((f) => fatigue(c, a, f.level + 1, longer(f.turns)));
}
function chew(c, s) {
	const state = s.status.swallowing;
	if (!state) return;
	const victim = state.victim;
	if (victim !== opponent(c, s) || victim.hp <= 0) {
		spitOut(c, s, false);
		return;
	}
	if (state.fresh) {
		state.fresh = 0;
		return;
	}
	state.bites++;
	const n = damage(c, s, victim, (state.base === "actuels" ? victim.hp : victim.maxHp) * state.pct / 100);
	emit(c, {
		type: "damaged",
		side: id(c, victim),
		amount: n,
		cause: "chew",
		by: id(c, s),
		bite: state.bites,
		bites: state.maxBites,
		single: !!state.single
	});
	if (over(c)) return;
	if (state.single) spitOut(c, s, false);
	else if (state.bites >= state.maxBites) spitOut(c, s, true);
}
function spitOut(c, s, complete) {
	const state = s.status.swallowing;
	if (!state) return;
	const victim = state.victim;
	s.status.swallowing = null;
	if (victim.status.swallowedBy === s) victim.status.swallowedBy = null;
	emit(c, {
		type: "spatOut",
		side: id(c, s),
		target: id(c, victim)
	});
	if (complete && state.digestTurns > 0) {
		s.status.digestTurns = state.digestTurns;
		emit(c, {
			type: "digestionStarted",
			side: id(c, s),
			turns: state.digestTurns
		});
	}
}
function mouthFull(c, { a, ia }) {
	if (!a.status.swallowing) return void 0;
	emit(c, {
		type: "cannotAttack",
		side: ia,
		reason: "mouthFull"
	});
	return "stop";
}
function swallowed(c, { a, ia }) {
	if (!a.status.swallowedBy) return void 0;
	emit(c, {
		type: "cannotAttack",
		side: ia,
		reason: "swallowed",
		swallower: id(c, a.status.swallowedBy)
	});
	return "stop";
}
function digesting(c, { a, ia }) {
	if (!(a.status.digestTurns > 0)) return void 0;
	a.status.digestTurns--;
	emit(c, {
		type: "cannotAttack",
		side: ia,
		reason: "digesting"
	});
	return "stop";
}
function swallowAttempt(c, at) {
	const { a, d } = at;
	if (!at.swallowTried && d.hp > 0 && d.status.swallowMarks >= 2 && !a.status.swallowing && !d.status.swallowedBy) {
		const q = [...a.passives, ...a.status.attackEffects].find((q) => q.type === "avalage");
		if (q) {
			at.swallowTried = 1;
			if (swallow(c, a, d, q)) return "break";
		}
	}
}
function swallowMark(c, at) {
	const { a, d } = at;
	if (!at.swallowTried && d.hp > 0 && !a.status.swallowing && !d.status.swallowedBy) {
		const q = [...a.passives, ...a.status.attackEffects].find((q) => q.type === "avalage");
		if (q) {
			at.swallowTried = 1;
			if (d.status.swallowMarks < 2 && roll(c, q.chance == null || q.chance === "" ? 100 : +q.chance)) markSwallow(c, d, 1);
		}
	}
	if (over(c)) return "stop";
	if (a.status.swallowing) return "break";
}
function swallowAttackEffect({ c, e, o, fromMagic }) {
	grantAttackEffect(o, {
		type: "avalage",
		chance: e.chance,
		ratio: e.ratio,
		pctmache: e.pctmache,
		machebase: e.machebase,
		tours: e.tours,
		repos: e.repos
	}, fromMagic);
	emit(c, {
		type: "swallowPrepared",
		side: id(c, o)
	});
}
function swallowMarksEffect({ c, e, x }) {
	markSwallow(c, x, Math.max(1, parseInt(String(e.nbmarques), 10) || 1));
}
function chewing(c, s) {
	chew(c, s);
}
const effects$22 = {
	atk_avalage: { run: swallowAttackEffect },
	marque_avalage: {
		run: swallowMarksEffect,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/transcendence.ts
const transcendenceState = () => ({
	transcendence: null,
	transcendenceLevel: 0
});
function armTranscendence(c, s, e, silent) {
	if (s.status.transcendenceLevel || s.status.transcendence) return null;
	const setting = (k, fallback) => {
		const n = parseInt(String(e[k]), 10);
		return Number.isFinite(n) && n >= 0 ? n : fallback;
	};
	s.status.transcendence = {
		every: Math.max(1, setting("tours", 4)),
		atqPct: setting("patq", 15),
		maxHpPct: setting("ppv", 15),
		lifeSteal: [
			setting("vv1", 10),
			setting("vv2", 20),
			setting("vv3", 30)
		],
		baseTurn: s.status.turnsPlayed
	};
	if (!silent) emit(c, {
		type: "transcendenceArmed",
		side: id(c, s),
		turn: s.status.transcendence.every
	});
	return s.status.transcendence;
}
function transcend(c, s) {
	const armed = s.status.transcendence;
	const level = ++s.status.transcendenceLevel;
	emit(c, {
		type: "transcended",
		side: id(c, s),
		level,
		lifeSteal: armed.lifeSteal[level - 1]
	});
	if (s.status.stunTurns > 0) {
		s.status.stunTurns = 0;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "stun"
		});
	}
	purify(c, s);
	const atqGain = round(s.atq * armed.atqPct / 100);
	const maxHpGain = round(s.maxHp * armed.maxHpPct / 100);
	if (atqGain) {
		s.atq += atqGain;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: atqGain,
			cause: "transcendence"
		});
	}
	if (maxHpGain) {
		s.maxHp += maxHpGain;
		s.hp += maxHpGain;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "max",
			delta: maxHpGain,
			cause: "transcendence"
		});
	}
}
function transcendencePurifies(c, { a, d }) {
	if (a.status.transcendenceLevel && d.hp > 0 && hasPurifiableStatus(d.status)) purify(c, d);
}
function transcendenceLifeSteal(c, { a }, st) {
	if (st.n > 0 && a.status.transcendenceLevel && a.status.transcendence) {
		const p = a.status.transcendence.lifeSteal[a.status.transcendenceLevel - 1] || 0;
		if (p > 0) heal(c, a, round(st.n * p / 100));
	}
}
function transcendenceAtStart(c, s) {
	const nextTurn = s.status.turnsPlayed + 1;
	if (!s.status.transcendence && !s.status.transcendenceLevel) {
		const p = s.passives.find((q) => q.type === "transcendance");
		if (p) {
			armTranscendence(c, s, p, true);
			s.status.transcendence.baseTurn = 0;
		}
	}
	const armed = s.status.transcendence;
	if (armed && !armed.stopped && s.status.transcendenceLevel < 3 && nextTurn - armed.baseTurn >= armed.every * (s.status.transcendenceLevel + 1)) transcend(c, s);
}
function transcendenceEffect({ c, e, o, fromMagic }) {
	const armed = armTranscendence(c, o, e);
	if (armed && fromMagic) o.magicDeltas.push({ undo: () => {
		if (o.status.transcendence !== armed) return;
		if (!o.status.transcendenceLevel) {
			o.status.transcendence = null;
			emit(c, {
				type: "transcendenceLost",
				side: id(c, o)
			});
		} else armed.stopped = 1;
	} });
}
const effects$21 = { transcendance: { run: transcendenceEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/trap-immunity.ts
const trapImmunityState = () => ({ trapImmunityTurns: 0 });
function trapImmunityEffect({ e, o, onUndo }) {
	o.status.trapImmunityTurns = e.tours || 1;
	onUndo(() => {
		o.status.trapImmunityTurns = 0;
	});
}
function trapImmunityEnd(c, s) {
	if (s.status.trapImmunityTurns > 0 && --s.status.trapImmunityTurns === 0) {
		const x = opponent(c, s);
		const payload = effetOf(c, x.trap);
		if (x.trapBlocked && x.trapActive && payload && x.trapTriggers < (payload.declenchements || 1)) {
			x.trapBlocked = 0;
			emit(c, {
				type: "trapRearmed",
				side: id(c, x)
			});
		}
	}
}
const effects$20 = { insensible_piege: { run: trapImmunityEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/critical.ts
const criticalState = () => ({ updraft: null });
const num$3 = (v, d) => v == null || v === "" ? d : Math.max(0, +raw(v) || 0);
const updraftOf = (s) => s.passives.find((p) => p.type === "courant_ascendant");
function critPower(c, s) {
	const u = s.status.updraft;
	const p = updraftOf(s);
	return c.levels.critique + (u && p ? u.stacks * num$3(p.pctcrit, 10) : 0);
}
function critical(c, at, st, headshot, forced = false) {
	const { a, ia, idd } = at;
	const bonus = Math.max(0, round(a.atq * critPower(c, a) / 100));
	st.n += bonus;
	st.crit = true;
	if (headshot) emit(c, {
		type: "headshot",
		side: ia,
		target: idd,
		bonus,
		forced
	});
	else emit(c, {
		type: "criticalHit",
		side: ia,
		target: idd,
		bonus
	});
	const p = updraftOf(a);
	if (!p) return;
	const more = round(st.n * num$3(p.val, 20) / 100);
	st.n += more;
	const u = a.status.updraft ?? {
		stacks: 0,
		turns: 0
	};
	u.stacks = Math.min(Math.max(1, num$3(p.max, 3)), u.stacks + 1);
	u.turns = Math.max(1, num$3(p.tours, 2));
	a.status.updraft = u;
	emit(c, {
		type: "updraft",
		side: ia,
		amplified: more,
		stacks: u.stacks,
		power: critPower(c, a),
		turns: u.turns
	});
}
function criticalStrike(c, at, st) {
	if (st.crit || st.blocked || at.d.hp <= 0) return void 0;
	const g = attackSources(at.a, (q) => q.type === "critique")[0];
	if (!g) return void 0;
	const first = g[0];
	if (g.length === 1 ? roll(c, num$3(first.chance, 0)) ? first : void 0 : mergedSource(c, g, 0)) critical(c, at, st, false);
}
function updraftEnd(c, s) {
	const u = s.status.updraft;
	if (u && --u.turns <= 0) {
		s.status.updraft = null;
		emit(c, {
			type: "updraftEnded",
			side: id(c, s)
		});
	}
}

//#endregion
//#region ../../packages/engine/src/mechanics/headshot.ts
const LOCK_USES = 3;
const LOCK_TURNS = 99;
const headshotState = () => ({ targeted: null });
const critPct = (v) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) && n > 0 ? n : 50;
};
function headshotStrike(c, at, st) {
	const { a, d, idd } = at;
	if (st.blocked || d.hp <= 0) return void 0;
	const g = attackSources(a, (q) => q.type === "headshot")[0];
	const mark = d.status.targeted && d.status.targeted.by === a ? d.status.targeted : null;
	let used = false;
	if (mark) {
		if (mark.consume && --mark.uses <= 0) {
			if (a.passives.some((p) => p.type === "visee_maintenue") && roll(c, c.levels.visee)) {
				mark.uses = 1;
				emit(c, {
					type: "targetKept",
					side: idd,
					by: at.ia
				});
			} else {
				d.status.targeted = null;
				used = true;
			}
		}
	} else {
		if (!g) return void 0;
		const first = g[0];
		if (!(g.length === 1 ? roll(c, first.chance == null || first.chance === "" ? 100 : +first.chance) ? first : void 0 : mergedSource(c, g, 100))) return void 0;
	}
	critical(c, at, st, true, !!mark);
	if (used) emit(c, {
		type: "targetEnded",
		side: idd
	});
}
function targetingEffect({ c, e, o, x }) {
	const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
	if (chance < 100 && !roll(c, chance)) {
		emit(c, {
			type: "targetMissed",
			side: id(c, x),
			by: id(c, o)
		});
		return;
	}
	const turns = Math.max(1, parseInt(String(e.tours), 10) || 1);
	const consume = e.consomme !== "non";
	x.status.targeted = {
		by: o,
		turns,
		pct: critPct(e.pctcrit),
		consume,
		uses: 1
	};
	emit(c, {
		type: "targeted",
		side: id(c, x),
		by: id(c, o),
		turns,
		consume
	});
}
function lockEffect({ c, e, o, x }) {
	x.status.targeted = {
		by: o,
		turns: LOCK_TURNS,
		pct: critPct(e.pctcrit),
		consume: true,
		uses: 3
	};
	emit(c, {
		type: "targetLocked",
		side: id(c, x),
		by: id(c, o),
		uses: 3
	});
}
function targetingEnd(c, s) {
	const d = opponent(c, s);
	const mark = d.status.targeted;
	if (mark && mark.by === s && --mark.turns <= 0) {
		d.status.targeted = null;
		emit(c, {
			type: "targetEnded",
			side: id(c, d)
		});
	}
}
const effects$19 = {
	ciblage: {
		run: targetingEffect,
		withoutTarget: true
	},
	verrouillage_total: {
		run: lockEffect,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/guard.ts
const guardState = () => ({ guards: [] });
function guardEffect({ c, e, o, onUndo }) {
	const g = {
		chance: e.chance == null || e.chance === "" ? 100 : Math.max(0, +e.chance || 0),
		value: Math.max(0, +raw(e.val) || 0),
		points: e.u === "pts",
		turns: Math.max(0, parseInt(String(e.tours), 10) || 0)
	};
	o.status.guards.push(g);
	emit(c, {
		type: "reductionGranted",
		side: id(c, o),
		chance: g.chance,
		value: g.value,
		points: g.points,
		turns: g.turns
	});
	onUndo(() => {
		if (!o.status.guards.includes(g)) return;
		o.status.guards = o.status.guards.filter((z) => z !== g);
		emit(c, {
			type: "reductionEnded",
			side: id(c, o)
		});
	});
}
function guarded(c, d, n) {
	for (const g of d.status.guards) {
		if (n <= 0) break;
		if (g.chance < 100 && !roll(c, g.chance)) continue;
		n = Math.max(0, g.points ? n - g.value : round(n * (100 - Math.min(100, g.value)) / 100));
		emit(c, {
			type: "damageReduced",
			side: id(c, d)
		});
	}
	return n;
}
function guardsEnd(c, s) {
	if (!s.status.guards.length) return void 0;
	const gone = s.status.guards.filter((g) => g.turns > 0 && --g.turns === 0);
	if (gone.length) {
		s.status.guards = s.status.guards.filter((g) => !gone.includes(g));
		gone.forEach(() => emit(c, {
			type: "reductionEnded",
			side: id(c, s)
		}));
	}
}
const effects$18 = { reduc_degats: { run: guardEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/parasite.ts
const parasiteState = () => ({ parasites: [] });
const sharePct = (v) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) && n >= 0 ? Math.min(100, n) : 50;
};
const turnsOf$4 = (v, d) => Math.max(1, parseInt(String(v), 10) || d);
const linkCount = (v) => Math.max(1, parseInt(String(v), 10) || 1);
function link(c, carrier, to, turns, pct) {
	if (carrier.hp <= 0) return null;
	if (mistTakes(c, carrier, "parasite", (t) => link(c, t, opponent(c, t), turns, pct))) return null;
	const laid = {
		to,
		turns,
		pct
	};
	carrier.status.parasites.push(laid);
	const links = carrier.status.parasites.length;
	emit(c, {
		type: "parasiteLinked",
		side: id(c, carrier),
		to: id(c, to),
		turns,
		pct,
		links,
		stacked: links > 1
	});
	return laid;
}
function links(c, carrier, to, turns, pct, count) {
	const laid = [];
	for (let k = 0; k < count && carrier.hp > 0; k++) {
		const p = link(c, carrier, to, turns, pct);
		if (p) laid.push(p);
	}
	return laid;
}
let sharing = false;
function sharedParts(c, s, n) {
	if (sharing || n <= 0) return [];
	const ways = [...s.status.parasites.map((p) => ({
		to: p.to,
		pct: p.pct
	})), ...c.sides.filter((o) => o !== s).flatMap((o) => o.status.parasites.filter((p) => p.to === s).map((p) => ({
		to: o,
		pct: p.pct
	})))];
	if (!ways.length) return [];
	const parts = /* @__PURE__ */ new Map();
	let left = n;
	for (const w of ways) {
		if (w.to.hp <= 0 || !inPlay(c, w.to)) continue;
		const a = Math.min(left, round(n * w.pct / 100));
		if (a <= 0) continue;
		left -= a;
		const part = parts.get(w.to) ?? {
			to: w.to,
			amount: 0,
			links: 0
		};
		part.amount += a;
		part.links++;
		parts.set(w.to, part);
	}
	return [...parts.values()];
}
function shareHeal(c, s, parts, heal) {
	for (const { to, amount, links } of parts) {
		emit(c, {
			type: "parasiteFed",
			side: id(c, s),
			to: id(c, to),
			amount,
			links
		});
		sharing = true;
		try {
			heal(c, to, amount);
		} finally {
			sharing = false;
		}
	}
}
function unlink(c, s, which) {
	const gone = which ?? s.status.parasites.slice();
	for (const p of gone) {
		if (!s.status.parasites.includes(p)) continue;
		s.status.parasites = s.status.parasites.filter((z) => z !== p);
		emit(c, {
			type: "parasiteEnded",
			side: id(c, s),
			links: s.status.parasites.length
		});
	}
}
function parasiteEffect({ c, e, o, x, onUndo }) {
	const laid = links(c, x, o, turnsOf$4(e.tours, 3), sharePct(e.pctlien), linkCount(e.nbliens));
	onUndo(() => {
		if (laid.length) unlink(c, x, laid);
	});
}
function parasiteOnHit(c, q, d) {
	if (roll(c, q.chance)) links(c, d, opponent(c, d), turnsOf$4(q.tours, 3), sharePct(q.pctlien), linkCount(q.nbliens));
}
function parasiteEnd(c, s) {
	if (!s.status.parasites.length) return void 0;
	unlink(c, s, s.status.parasites.filter((p) => --p.turns <= 0));
}
const parasiteTurns = (v) => turnsOf$4(v, 3);
const effects$17 = { lien_parasite: { run: parasiteEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/blades.ts
const bladesState = () => ({ blades: [] });
const num$2 = (v, d) => v == null || v === "" ? d : Math.max(0, +raw(v) || 0);
function shear(c, d, q) {
	if (d.hp <= 0) return;
	const packet = {
		blades: Math.max(1, Math.floor(num$2(q.lames, 1))),
		damage: num$2(q.val, 10),
		turns: Math.max(1, Math.floor(num$2(q.tours, 2)))
	};
	d.status.blades.push(packet);
	emit(c, {
		type: "bladesLaid",
		side: id(c, d),
		blades: packet.blades,
		damage: packet.damage,
		turns: packet.turns,
		packets: d.status.blades.length
	});
}
function bladesTick(c, s) {
	for (const p of s.status.blades.slice()) {
		if (s.hp <= 0 || over(c)) return "stop";
		if (!s.status.blades.includes(p) || --p.turns > 0) continue;
		s.status.blades = s.status.blades.filter((z) => z !== p);
		const total = p.blades * p.damage;
		const dodged = dodges(c, s);
		emit(c, {
			type: "bladesStruck",
			side: id(c, s),
			blades: p.blades,
			total,
			dodged
		});
		if (!dodged) {
			const n = damage(c, opponent(c, s), s, total);
			emit(c, {
				type: "damaged",
				side: id(c, s),
				amount: n,
				cause: "blades"
			});
		}
	}
	if (s.hp <= 0) return "stop";
}
function bladesMolt(s) {
	s.status.blades = [];
}
function shearEffect({ c, e, statusTarget }) {
	shear(c, statusTarget(), e);
}
function shearOnHit(c, q, d) {
	if (roll(c, q.chance)) shear(c, d, q);
}
const effects$16 = { cisaillement: { run: shearEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/earth.ts
const EARTH_THRESHOLD = 3;
const earthState = () => ({
	layers: 0,
	charges: 0,
	shield: 0
});
const shieldOf = (p, s) => p.val == null || p.val === "" ? round(s.maxHp * 20 / 100) : Math.max(0, amount({
	u: p.u,
	val: p.val
}, s.maxHp));
function shieldStrike(c, { d, idd }, st) {
	if (st.n <= 0 || d.status.shield <= 0) return void 0;
	const taken = Math.min(d.status.shield, st.n);
	d.status.shield -= taken;
	st.n -= taken;
	emit(c, {
		type: "shieldAbsorbed",
		side: idd,
		amount: taken,
		left: d.status.shield
	});
	if (st.n <= 0) {
		st.blocked = true;
		st.shielded = true;
	}
}
function shieldShot(c, d, n) {
	if (n <= 0 || d.status.shield <= 0) return n;
	const taken = Math.min(d.status.shield, n);
	d.status.shield -= taken;
	emit(c, {
		type: "shieldAbsorbed",
		side: id(c, d),
		amount: taken,
		left: d.status.shield
	});
	return n - taken;
}
function earthCounters(c, { a, d, ia, idd }, _st) {
	if (d.hp <= 0) return void 0;
	const sediment = d.passives.find((p) => p.type === "sedimentation");
	if (sediment) {
		d.status.layers++;
		emit(c, {
			type: "layerGained",
			side: idd,
			layers: d.status.layers
		});
		if (d.status.layers >= 3) {
			d.status.layers = 0;
			const gain = shieldOf(sediment, d);
			d.status.shield += gain;
			emit(c, {
				type: "shieldRaised",
				side: idd,
				amount: gain,
				total: d.status.shield
			});
		}
	}
	const seismic = d.passives.find((p) => p.type === "replique");
	if (seismic && a.hp > 0) {
		d.status.charges++;
		emit(c, {
			type: "chargeGained",
			side: idd,
			charges: d.status.charges
		});
		if (d.status.charges >= 3) {
			d.status.charges = 0;
			const pct = seismic.pctatq == null || seismic.pctatq === "" ? 50 : +raw(seismic.pctatq) || 0;
			const dodged = dodges(c, a);
			emit(c, {
				type: "seismicStrike",
				side: idd,
				target: ia,
				dodged
			});
			if (!dodged) {
				const n = damage(c, d, a, round(Math.max(0, d.atq) * pct / 100));
				emit(c, {
					type: "damaged",
					side: ia,
					amount: n,
					cause: "seismic",
					from: idd
				});
			}
			if (a.hp <= 0 || over(c)) return "stop";
		}
	}
}
function earthMolt(s) {
	s.status.layers = 0;
	s.status.charges = 0;
}

//#endregion
//#region ../../packages/engine/src/mechanics/reaction.ts
const reactionState = (passives) => ({
	reacts: passives.some((p) => p.type === "reaction" || p.type === "mutation" || p.type === "mue"),
	reactionGains: [],
	armorPct: 0,
	blockChance: 0
});
const gainOf = (v, unit, base) => {
	const n = +v || 0;
	return unit === "pct" ? round(base * n / 100) : n;
};
function grow(c, s, stat, d, cause) {
	if (d <= 0 || s.hp <= 0) return;
	if (stat === "atq") {
		s.atq += d;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: d,
			cause
		});
	} else if (stat === "pv") {
		s.maxHp += d;
		s.hp += d;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "max",
			delta: d,
			cause
		});
	} else if (stat === "esquive") {
		s.status.dodgeBonus += d;
		emit(c, {
			type: "dodgeChanged",
			side: id(c, s),
			delta: d
		});
	} else if (stat === "blocage") {
		s.status.blockChance += d;
		emit(c, {
			type: "defenseChanged",
			side: id(c, s),
			kind: "block",
			delta: d
		});
	} else if (stat === "reduc") {
		s.status.armorPct += d;
		emit(c, {
			type: "defenseChanged",
			side: id(c, s),
			kind: "reduce",
			delta: d
		});
	}
}
function reactionPassives(c, s, when) {
	s.passives.forEach((p, pi) => {
		if (!(p.type === "reaction") || (p.quand || "degats") !== when || s.hp <= 0) return;
		const stat = String(p.stat || "atq");
		const base = stat === "atq" ? s.atq : stat === "pv" ? s.maxHp : 0;
		let d = stat === "atq" || stat === "pv" ? gainOf(p.val, p.u, base) : +raw(p.val) || 0;
		const cap = +raw(p.plafond) || 0;
		const so = s.status.reactionGains[pi] || 0;
		if (cap > 0) d = Math.min(d, cap - so);
		if (d <= 0) return;
		s.status.reactionGains[pi] = so + d;
		grow(c, s, stat, d, "reaction");
	});
}
function reactToEvent(c, e) {
	if (!("side" in e)) return;
	const s = c.sides[e.side];
	if (!s || !s.status.reacts || s.hp <= 0) return;
	if (e.type === "damaged") {
		if (e.amount > 0) reactionPassives(c, s, "degats");
		return;
	}
	if (triggerFacts(e).some((f) => f.kind === "status" && f.who === e.side)) {
		mutationOnStatus(c, s);
		reactionPassives(c, s, "statut");
	}
}
function gainedDefenses(c, { d, ia, idd }, st) {
	if (st.n <= 0 || d.hp <= 0) return void 0;
	const block = Math.min(75, d.status.blockChance);
	if (block > 0 && roll(c, block)) {
		st.n = 0;
		st.blocked = true;
		emit(c, {
			type: "attackBlocked",
			side: ia,
			defender: idd
		});
		return;
	}
	st.n = guarded(c, d, st.n);
	if (st.n <= 0) {
		st.blocked = true;
		return;
	}
	const reduce = Math.min(90, d.status.armorPct);
	if (reduce > 0) {
		st.n = Math.max(0, round(st.n * (100 - reduce) / 100));
		emit(c, {
			type: "damageReduced",
			side: idd
		});
		if (st.n <= 0) st.blocked = true;
	}
}

//#endregion
//#region ../../packages/engine/src/mechanics/insect.ts
const insectState = () => ({
	mutationLevel: 0,
	quietTurns: 0,
	statusTurns: 0,
	moltTurns: 0
});
const mutationOf = (s) => s.passives.find((p) => p.type === "mutation");
const moltOf = (s) => s.passives.find((p) => p.type === "mue");
const negative = (s) => !!hasPurifiableStatus(s.status) || s.status.stunTurns > 0 || s.status.parasites.length > 0 || !!s.status.weakness;
const filled = (v) => v != null && v !== "";
const loss = (v, unit, base) => filled(v) ? gainOf(v, unit, base) : round(base * 10 / 100);
function startMolt(c, s) {
	s.status.moltTurns = 2;
	s.status.statusTurns = 0;
	emit(c, {
		type: "moltStarted",
		side: id(c, s),
		turns: 2
	});
}
function molt(c, s, values, instant) {
	if (s.hp <= 0) return;
	const q = values ?? {};
	s.status.moltTurns = 0;
	s.status.statusTurns = 0;
	emit(c, {
		type: "molted",
		side: id(c, s),
		instant
	});
	purify(c, s);
	if (s.status.stunTurns > 0) {
		s.status.stunTurns = 0;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "stun"
		});
	}
	earthMolt(s);
	bladesMolt(s);
	if (liftLightning(s)) emit(c, {
		type: "lightningFaded",
		side: id(c, s)
	});
	if (s.status.weakness) {
		s.status.weakness = null;
		emit(c, {
			type: "statusEnded",
			side: id(c, s),
			status: "weakness"
		});
	}
	const marks = s.status.executionMarks;
	if (marks > 0) {
		s.status.executionMarks = 0;
		emit(c, {
			type: "marksLost",
			side: id(c, s),
			count: marks,
			marks: 0
		});
	}
	if (s.status.targeted) {
		s.status.targeted = null;
		emit(c, {
			type: "targetEnded",
			side: id(c, s)
		});
	}
	unlink(c, s);
	const atq = Math.min(s.atq, Math.max(0, loss(q.mueatq, q.uatq, s.atq)));
	if (atq > 0) {
		s.atq -= atq;
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "atq",
			delta: -atq,
			cause: "molt"
		});
	}
	const hp = Math.min(s.maxHp - 1, Math.max(0, loss(q.muepv, q.upv, s.maxHp)));
	if (hp > 0) {
		s.maxHp -= hp;
		s.hp = Math.max(1, Math.min(s.maxHp, s.hp - hp));
		emit(c, {
			type: "statChanged",
			side: id(c, s),
			stat: "max",
			delta: -hp,
			cause: "molt"
		});
	}
}
function moltAtStart(c, s) {
	if (s.status.moltTurns > 0 && --s.status.moltTurns === 0) molt(c, s, moltOf(s), false);
}
function moltWatch(c, s) {
	if (s.hp <= 0 || !moltOf(s) || s.status.moltTurns > 0) return void 0;
	if (!negative(s)) s.status.statusTurns = 0;
	else if (++s.status.statusTurns >= 2) startMolt(c, s);
}
function mutate(c, s, p) {
	if (s.status.mutationLevel >= 3 || s.hp <= 0) return;
	const level = ++s.status.mutationLevel;
	emit(c, {
		type: "mutated",
		side: id(c, s),
		level
	});
	if (level === 1) {
		grow(c, s, "atq", gainOf(p.matq, p.u, s.atq), "mutation");
		grow(c, s, "pv", gainOf(p.mpv, p.u, s.maxHp), "mutation");
	} else if (level === 2) {
		const reduce = +p.mreduc || 0;
		if (reduce > 0) {
			s.status.armorPct += reduce;
			emit(c, {
				type: "defenseChanged",
				side: id(c, s),
				kind: "reduce",
				delta: reduce
			});
		}
		const pct = +p.msaignpct || 0;
		const set = explicitLevel(p.msaignniv);
		if (pct > 0 || set) {
			const chance = filled(p.msaignch) ? +p.msaignch || 0 : 100;
			grantAttackEffect(s, {
				type: "saignement",
				chance,
				niveau: set || legacyLevel("saignement", { pctpv: pct }),
				tours: Math.max(1, parseInt(String(p.msaigntours), 10) || 2)
			}, false);
			emit(c, {
				type: "attackEffectGranted",
				side: id(c, s),
				effect: "saignement",
				chance
			});
		}
	} else {
		molt(c, s, filled(p.mueatq) || filled(p.muepv) ? p : moltOf(s), true);
		grow(c, s, "esquive", +p.mesq || 0, "mutation");
		const x = opponent(c, s);
		if (x.hp > 0) links(c, x, s, parasiteTurns(p.lientours), sharePct(p.pctlien), linkCount(p.nbliens));
	}
}
function mutationOnStatus(c, s) {
	const p = mutationOf(s);
	if (!p) return;
	s.status.quietTurns = 0;
	mutate(c, s, p);
}
function mutationQuiet(c, s) {
	const p = mutationOf(s);
	if (!p || s.hp <= 0 || s.status.mutationLevel >= 3) return void 0;
	if (negative(s)) s.status.quietTurns = 0;
	else if (++s.status.quietTurns >= 4) {
		s.status.quietTurns = 0;
		mutate(c, s, p);
	}
}
function forcedMoltEffect({ c, e, o, x }) {
	const T = e.cible === "adversaire" ? x : o;
	const chance = e.chance == null || e.chance === "" ? 100 : +e.chance || 0;
	if (chance < 100 && !roll(c, chance)) return;
	molt(c, T, filled(e.mueatq) || filled(e.muepv) ? e : moltOf(T), true);
}
const effects$15 = { mue_forcee: {
	run: forcedMoltEffect,
	once: true
} };

//#endregion
//#region ../../packages/engine/src/mechanics/rooting.ts
const ROOT_VARIANTS = [
	"epineux",
	"empoisonne",
	"inhibiteur"
];
const rootingState = () => ({ rootings: [] });
const DEFAULT_THORNS = 5;
const variantOf = (v) => ROOT_VARIANTS.includes(v) ? v : "epineux";
function root(c, d, q, turnsIn) {
	if (mistTakes(c, d, "rooting", (t) => root(c, t, q, turnsIn))) return;
	const turns = Math.max(1, turnsIn) + contaminationExtra(d);
	const now = d.status.rootings.find((z) => z.variant === q.variant);
	if (now) {
		now.turns = Math.max(now.turns, turns);
		now.val = Math.max(now.val, q.val);
		now.level = Math.max(now.level, q.level);
		now.poisonTurns = Math.max(now.poisonTurns, q.poisonTurns);
	} else d.status.rootings.push({
		...q,
		turns
	});
	const r = now ?? d.status.rootings.at(-1);
	emit(c, {
		type: "rooted",
		side: id(c, d),
		variant: r.variant,
		stacked: !!now,
		turns: r.turns,
		val: r.val,
		level: r.level
	});
}
const inhibited = (s) => s.status.rootings.some((z) => z.variant === "inhibiteur");
function rootedStrike(c, { a, d, ia }, _st) {
	for (const z of a.status.rootings.slice()) {
		if (a.hp <= 0) break;
		if (z.variant === "epineux" && z.val > 0) {
			const n = damage(c, d, a, z.val);
			emit(c, {
				type: "damaged",
				side: ia,
				amount: n,
				cause: "thorns"
			});
		} else if (z.variant === "empoisonne") damageOverTime(c, a, "poison", z.level, z.poisonTurns);
	}
	if (a.hp <= 0 || over(c)) return "stop";
}
function rootingsEnd(c, s) {
	s.status.rootings = s.status.rootings.filter((z) => {
		if (--z.turns > 0) return true;
		emit(c, {
			type: "rootEnded",
			side: id(c, s),
			variant: z.variant
		});
		return false;
	});
}
const laid = (e) => ({
	variant: variantOf(e.variante),
	val: e.val == null || e.val === "" ? 5 : Math.max(0, +raw(e.val) || 0),
	level: explicitLevel(e.niveau) || 1,
	poisonTurns: Math.max(1, parseInt(String(e.ptours), 10) || 2)
});
const turnsOf$3 = (e) => +e.tours || 2;
function rootingEffect({ c, e, statusTarget }) {
	root(c, statusTarget(), laid(e), turnsOf$3(e));
}
function rootingOnHit(c, q, d) {
	if (roll(c, q.chance)) root(c, d, laid(q), turnsOf$3(q));
}
const effects$14 = { enracinement: {
	run: rootingEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/mechanics/fury.ts
const furyState = () => ({
	fury: 0,
	furyGiven: 0
});
const hasFury = (s) => s.status.furyGiven > 0 || s.passives.some((p) => p.type === "fureur_incandescente");
const maxGains = (c) => c.levels.fureurPct > 0 ? Math.floor(c.levels.fureurMax / c.levels.fureurPct) : 0;
const furyBonus = (c, a) => a.status.fury > 0 ? Math.max(0, round(a.atq * a.status.fury * c.levels.fureurPct / 100)) : 0;
function furyOnLoss(c, s) {
	if (!hasFury(s) || s.hp <= 0) return;
	if (s.status.fury >= maxGains(c)) return;
	c.pendingEffects.push(() => {
		if (s.hp <= 0 || s.status.fury >= maxGains(c)) return;
		s.status.fury++;
		emit(c, {
			type: "furyChanged",
			side: id(c, s),
			pct: s.status.fury * c.levels.fureurPct,
			up: true
		});
	});
}
function furyOnHeal(c, s) {
	if (s.status.fury <= 0) return;
	s.status.fury--;
	emit(c, {
		type: "furyChanged",
		side: id(c, s),
		pct: s.status.fury * c.levels.fureurPct,
		up: false
	});
}
function furyEffect({ c, o, onUndo }) {
	o.status.furyGiven++;
	emit(c, {
		type: "furyGiven",
		side: id(c, o)
	});
	onUndo(() => {
		o.status.furyGiven = Math.max(0, o.status.furyGiven - 1);
		if (!hasFury(o) && o.status.fury) {
			o.status.fury = 0;
			emit(c, {
				type: "furyChanged",
				side: id(c, o),
				pct: 0,
				up: false
			});
		}
	});
}
const effects$13 = { fureur_incandescente: { run: furyEffect } };

//#endregion
//#region ../../packages/engine/src/mechanics/venom.ts
const INJECTION_TURNS = 3;
const venomState = () => ({ leechTurns: 0 });
const leeches = (s) => s.status.leechTurns > 0 || s.passives.some((p) => p.type === "sangsue_toxique");
function leechTick(c, s, dot, n) {
	const o = opponent(c, s);
	if (n <= 0 || o.hp <= 0 || !leeches(o)) return;
	const pct = at(c.levels.sangsue, dot.level);
	const amount = round(n * pct / 100);
	if (amount <= 0) return;
	emit(c, {
		type: "poisonLeeched",
		side: id(c, o),
		target: id(c, s),
		pct,
		amount
	});
	heal(c, o, amount);
}
function leechEffect({ c, e, o, onUndo }) {
	const turns = Math.max(1, Math.floor(+(e.tours ?? 0) || 2));
	o.status.leechTurns = Math.max(o.status.leechTurns, turns);
	emit(c, {
		type: "leechGiven",
		side: id(c, o),
		turns: o.status.leechTurns
	});
	onUndo(() => {
		o.status.leechTurns = 0;
	});
}
function leechEnd(c, s) {
	if (s.status.leechTurns > 0 && --s.status.leechTurns <= 0) emit(c, {
		type: "leechEnded",
		side: id(c, s)
	});
}
function injectionEffect({ c, o, x }) {
	if (x.hp <= 0) return;
	const poison = x.status.dots.find((z) => z.kind === "poison");
	if (!poison) {
		emit(c, {
			type: "venomInjected",
			side: id(c, o),
			target: id(c, x),
			result: "laid"
		});
		damageOverTime(c, x, "poison", 1, 3);
		return;
	}
	if (poison.level < 3) {
		poison.level = addLevels(poison.level, 1);
		emit(c, {
			type: "venomInjected",
			side: id(c, o),
			target: id(c, x),
			result: "raised"
		});
		emit(c, {
			type: "dotApplied",
			side: id(c, x),
			kind: "poison",
			stacked: true,
			level: poison.level,
			value: dotValue(c, "poison", poison.level),
			turns: poison.turns
		});
		return;
	}
	const left = dotAmount(c, x, poison) * Math.max(0, poison.turns);
	const raw = round(left * c.levels.injection / 100);
	emit(c, {
		type: "venomInjected",
		side: id(c, o),
		target: id(c, x),
		result: "burst"
	});
	const n = damage(c, o, x, summonsShield(c, x, raw));
	emit(c, {
		type: "damaged",
		side: id(c, x),
		amount: n,
		cause: "venom"
	});
}
const effects$12 = {
	sangsue_toxique: { run: leechEffect },
	injection_virulente: {
		run: injectionEffect,
		withoutTarget: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/scaling-strikes.ts
const positive = (v, fallback) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) && n > 0 ? n : fallback;
};
function share(kind, d) {
	const left = d.maxHp > 0 ? Math.max(0, Math.min(1, d.hp / d.maxHp)) : 0;
	return kind === "fauche" ? 1 - left : left;
}
const bonusOf = (kind, q, d, n) => round(n * positive(q.pctmax, 100) * share(kind, d) / 100);
function scaledStrike(c, { d, ia, idd }, st, kind, sources) {
	if (st.blocked || st.n <= 0 || d.hp <= 0) return void 0;
	const g = sources[0];
	if (!g) return void 0;
	const first = g[0];
	const q = g.length === 1 ? roll(c, first.chance == null || first.chance === "" ? 100 : +first.chance) ? first : void 0 : mergedSource(c, g, 100);
	if (!q) return void 0;
	const bonus = bonusOf(kind, q, d, st.n);
	st.n += bonus;
	const pct = round(share(kind, d) * 100);
	emit(c, {
		type: "scaled",
		kind,
		side: ia,
		target: idd,
		bonus,
		pct,
		active: false
	});
}
function scytheStrike(c, at, st) {
	return scaledStrike(c, at, st, "fauche", attackSources(at.a, (q) => q.type === "fauche"));
}
function laserStrike(c, at, st) {
	return scaledStrike(c, at, st, "laser", attackSources(at.a, (q) => q.type === "laser"));
}
function scaledEffect(kind, { c, e, o, x }) {
	if (x.hp <= 0) return;
	const base = Math.max(0, round(o.atq * positive(e.pctatq, 100) / 100));
	const bonus = bonusOf(kind, e, x, base);
	const pct = round(share(kind, x) * 100);
	emit(c, {
		type: "scaled",
		kind,
		side: id(c, o),
		target: id(c, x),
		bonus,
		pct,
		active: true
	});
	const n = damage(c, o, x, summonsShield(c, x, base + bonus));
	emit(c, {
		type: "damaged",
		side: id(c, x),
		amount: n,
		cause: kind
	});
}
const effects$11 = {
	fauche: {
		run: (ctx) => scaledEffect("fauche", ctx),
		once: true
	},
	laser: {
		run: (ctx) => scaledEffect("laser", ctx),
		once: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/ultimate-modes.ts
const count$1 = (v) => Math.max(1, parseInt(String(v), 10) || 1);
function stateMet(c, s, udecl, udx) {
	if (!udecl) return false;
	const x = opponent(c, s);
	if (udecl === "pv_sous" || udecl === "adv_pv_sous") {
		const ux = parseInt(String(udx), 10) || 50;
		return udecl === "pv_sous" ? s.hp / s.maxHp * 100 < ux : x.hp > 0 && x.hp / x.maxHp * 100 < ux;
	}
	const n = count$1(udx);
	switch (udecl) {
		case "statuts": return negativeStatuses(s) >= n;
		case "fils": return s.status.threads >= n;
		case "adv_atq_sup": return x.hp > 0 && x.atq > s.atq;
		case "entree": return s.status.turnsPlayed === 0;
		case "intact": return s.status.turnsPlayed >= n && s.status.turnsPlayed - s.status.lastHitTurn >= n;
		case "adv_pv_fixe": return x.hp > 0 && x.hp < n;
		default: return false;
	}
}
function stateReady(c, s, slot) {
	const u = slot.effect;
	if (!u) return false;
	const first = stateMet(c, s, u.udecl, u.udx);
	if (!u.udecl2) return first;
	const second = stateMet(c, s, u.udecl2, u.udx2);
	if (u.ulogique !== "et") return first || second;
	if (first) slot.met1 = 1;
	if (second) slot.met2 = 1;
	if (!(slot.met1 && slot.met2)) return false;
	slot.met1 = slot.met2 = 0;
	return true;
}
function bothConditions(slot, logique, first, second) {
	if (logique !== "et") {
		if (first || second) slot.triggered = 1;
		return;
	}
	if (first) slot.met1 = 1;
	if (second) slot.met2 = 1;
	if (slot.met1 && slot.met2) {
		slot.met1 = slot.met2 = 0;
		slot.triggered = 1;
	}
}
function fillGauge(c, s, slot, f) {
	const u = slot.effect;
	if (!u || s.hp <= 0) return;
	const i = id(c, s);
	const me = f.who === i;
	const source = u.jsource || "degats_recus";
	const points = source === "degats_recus" ? f.kind === "hit" && me ? f.amount : 0 : source === "degats_infliges" ? f.kind === "hit" && f.who === 1 - i ? f.amount : 0 : source === "coups" ? f.kind === "attack" && me ? 1 : 0 : source === "statuts" ? f.kind === "status" && me ? 1 : 0 : 0;
	if (points <= 0) return;
	const max = count$1(u.jauge);
	slot.gauge = (slot.gauge || 0) + points;
	if (slot.gauge < max) return;
	slot.gauge = 0;
	slot.triggered = 1;
	emit(c, {
		type: "gaugeFilled",
		side: i
	});
}
function counterUltimate(c, s) {
	const x = opponent(c, s);
	if (x.hp <= 0) return false;
	const slot = x.ultimates.find((z) => {
		const u = z.effect;
		return !!u && u.udecl === "contre" && !!(u.type || u.briques) && !(raw(u.utilisations) > 0 && z.uses >= raw(u.utilisations)) && c.round - z.lastRound >= (u.delai_tours || 0);
	});
	if (!slot || inhibited(x)) return false;
	slot.uses++;
	slot.lastRound = c.round;
	emit(c, {
		type: "ultimateCountered",
		side: id(c, x),
		target: id(c, s)
	});
	const previous = c.source;
	c.source = "ultime";
	applyEffect(c, slot.effect, x, s);
	c.source = previous;
	return true;
}
function ultimateEffect(c, s, slot) {
	const u = slot.effect;
	if (!u) return u;
	let effect = u;
	if (u.phase2 && (u.phase2.type || u.phase2.briques) && slot.uses % 2 === 0) {
		effect = u.phase2;
		emit(c, {
			type: "ultimatePhase",
			side: id(c, s)
		});
	}
	const despair = raw(u.desespoir) || 0;
	if (despair > 0 && s.maxHp > 0) {
		const lost = Math.min(1, Math.max(0, 1 - s.hp / s.maxHp));
		const bonus = Math.round(despair * lost);
		if (bonus > 0) {
			emit(c, {
				type: "ultimateDesperate",
				side: id(c, s),
				bonus
			});
			effect = scaleEffect(effect, 1 + bonus / 100);
		}
	}
	return effect;
}

//#endregion
//#region ../../packages/engine/src/mechanics/ultimates.ts
function ultimate(c, s) {
	if (s.hp <= 0) return "stop";
	for (const slot of s.ultimates.slice()) {
		const u = slot.effect;
		if (!u || !u.type) continue;
		if (raw(u.utilisations) > 0 && slot.uses >= raw(u.utilisations)) continue;
		if (c.round - slot.lastRound < (u.delai_tours || 0)) continue;
		const state = stateReady(c, s, slot);
		if (!(u.apres_tours && c.round >= u.apres_tours || u.sur_carte && s.cardActivated || slot.triggered || state)) continue;
		if (inhibited(s)) {
			emit(c, {
				type: "ultimateHeld",
				side: id(c, s)
			});
			continue;
		}
		slot.uses++;
		slot.lastRound = c.round;
		s.cardActivated = 0;
		slot.triggered = 0;
		const pg = slot.programmed;
		if (pg) emit(c, {
			type: "programmedUltimate",
			side: id(c, s),
			n: pg.n,
			left: Math.max(0, raw(u.utilisations) - slot.uses),
			label: pg.label,
			effectType: pg.effectType,
			drawn: pg.drawn
		});
		else emit(c, {
			type: "ultimateTriggered",
			side: id(c, s)
		});
		if (counterUltimate(c, s)) {
			if (over(c)) break;
			continue;
		}
		if (gagTnt(c, s)) {
			if (over(c)) break;
			continue;
		}
		const previousSource = c.source;
		c.source = "ultime";
		applyEffect(c, ultimateEffect(c, s, slot), s, opponent(c, s));
		c.source = previousSource;
		scan(c, {
			kind: "ultimate",
			by: id(c, s)
		});
		if (over(c)) break;
	}
}
function copyUltimateEffect({ c, o, x }) {
	const slot = x.ultimates.find((z) => z.effect && z.effect.type && z.effect.type !== "copie_ultime");
	if (!slot) emit(c, {
		type: "noUltimateToCopy",
		side: id(c, x)
	});
	else if (o.ultimates.some((z) => z.effect === slot.effect || z.copiedFrom === slot.effect)) emit(c, {
		type: "ultimateAlreadyHeld",
		side: id(c, o)
	});
	else {
		o.ultimates.push({
			effect: slot.effect,
			uses: 0,
			lastRound: -99,
			copiedFrom: slot.effect
		});
		emit(c, {
			type: "ultimateCopied",
			side: id(c, o),
			from: id(c, x)
		});
	}
}
function stealUltimateEffect({ c, o, x }) {
	const slot = x.ultimates.find((z) => z.effect && z.effect.type);
	if (slot) {
		x.ultimates = x.ultimates.filter((z) => z !== slot);
		o.ultimates.push({
			effect: slot.effect,
			uses: 0,
			lastRound: -99
		});
		emit(c, {
			type: "ultimateStolen",
			side: id(c, o),
			from: id(c, x)
		});
	} else emit(c, {
		type: "noUltimateToSteal",
		side: id(c, x)
	});
}
function resetUltimateEffect({ c, target: T }) {
	T.ultimates.forEach((slot) => {
		slot.uses = 0;
		slot.lastRound = -99;
	});
	emit(c, {
		type: "ultimateReset",
		side: id(c, T)
	});
}
const effects$10 = {
	copie_ultime: {
		run: copyUltimateEffect,
		once: true,
		withoutTarget: true
	},
	vol_ultime: {
		run: stealUltimateEffect,
		once: true,
		withoutTarget: true
	},
	reset_ultime: {
		run: resetUltimateEffect,
		once: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/transformation.ts
const COUNTED = [
	"tours",
	"ultime",
	"creature_morte",
	"allie_mort",
	"coups_recus",
	"coups_donnes",
	"esquives",
	"critiques"
];
const noCounts = () => Object.fromEntries(COUNTED.map((k) => [k, 0]));
const transformState = () => ({
	transformForm: -1,
	transformBase: null,
	transformLeft: 0,
	transformCounts: noCounts(),
	transformSpent: [],
	transformSeen: [],
	transformQueued: false,
	transformRound: [0, 0],
	transformOnsets: {},
	transformSeq: 0
});
const MAX_CHANGES_PER_ROUND = 8;
const formsOf = (s) => {
	const own = s.fighter.formes;
	if (Array.isArray(own)) return own;
	const base = (s.status.transformBase?.fighter)?.formes;
	return Array.isArray(base) ? base : [];
};
const hasForms = (s) => formsOf(s).length > 0;
const num$1 = (v) => {
	const n = v === null || v === void 0 || v === "" ? NaN : Number(v);
	return Number.isFinite(n) ? n : null;
};
const conditionsOf$1 = (f) => Array.isArray(f.conditions) && f.conditions.length ? f.conditions.filter((k) => k && k.type) : f.condition && f.condition.type ? [f.condition] : [];
const STATUS_OF = {
	brulure: (s) => s.status.dots.some((d) => d.kind === "brûlure" && d.turns > 0),
	poison: (s) => s.status.dots.some((d) => d.kind === "poison" && d.turns > 0),
	saignement: (s) => s.status.bleeds.length > 0,
	gel: (s) => s.status.frosts.length > 0,
	malediction: (s) => s.status.curses.length > 0,
	fatigue: (s) => s.status.fatigues.length > 0,
	etourdi: (s) => s.status.stunTurns > 0,
	charme: (s) => !!s.status.charm,
	foudre: (s) => !!s.status.lightning
};
function trackOnsets(s) {
	const st = s.status;
	for (const [k, on] of Object.entries(STATUS_OF)) if (!on(s)) delete st.transformOnsets[k];
	else if (!(k in st.transformOnsets)) st.transformOnsets[k] = ++st.transformSeq;
}
const recency = (s, f) => Math.max(0, ...conditionsOf$1(f).filter((k) => k.type === "statut").map((k) => s.status.transformOnsets[String(k.statut)] ?? 0));
function one(s, k, dying) {
	const v = num$1(k.val) ?? 0;
	switch (k.type) {
		case "pv_sous": return dying || s.maxHp > 0 && s.hp > 0 && s.hp * 100 / s.maxHp <= v;
		case "statut": return !!STATUS_OF[String(k.statut)]?.(s);
		case "mort": return dying;
		default: return COUNTED.includes(String(k.type)) ? s.status.transformCounts[k.type] >= Math.max(1, num$1(k.val) ?? 1) : false;
	}
}
function holds(s, f, dying = false) {
	const ks = conditionsOf$1(f);
	if (!ks.length) return false;
	if (!dying && ks.some((k) => k.type === "mort")) {
		if (f.logique === "et") return false;
		return ks.some((k) => k.type !== "mort" && one(s, k, false));
	}
	return f.logique === "et" ? ks.every((k) => one(s, k, dying)) : ks.some((k) => one(s, k, dying));
}
function reachable(s, f, i) {
	const cur = s.status.transformForm;
	if (i === cur) return false;
	const from = Array.isArray(f.depuis) ? f.depuis.map((d) => num$1(d)) : [];
	return !from.length || from.includes(cur + 1);
}
function candidate(s, dying = false) {
	const forms = formsOf(s);
	const cur = s.status.transformForm;
	if (!dying && forms.some((f) => f.recent)) {
		let best = -1, bestAt = -1;
		forms.forEach((f, i) => {
			if (i !== cur && (!reachable(s, f, i) || s.status.transformSpent.includes(i))) return;
			if (!holds(s, f)) return;
			const at = recency(s, f);
			if (at > bestAt) [best, bestAt] = [i, at];
		});
		return best === cur ? -1 : best;
	}
	const curForm = cur >= 0 ? forms[cur] : void 0;
	const curHolds = !!curForm && (holds(s, curForm) || !curForm.retour);
	return forms.findIndex((f, i) => {
		if (!reachable(s, f, i) || s.status.transformSpent.includes(i)) return false;
		if (!holds(s, f, dying)) return false;
		if (!curHolds || i > cur) return true;
		return Array.isArray(f.depuis) && f.depuis.map((d) => num$1(d)).includes(cur + 1);
	});
}
function become(c, s, i, dying = false) {
	const st = s.status;
	const [r = 0, n = 0] = st.transformRound;
	st.transformRound = r === c.round ? [r, n + 1] : [c.round, 1];
	if (!st.transformBase) st.transformBase = {
		fighter: s.fighter,
		atq: s.atq,
		maxHp: s.maxHp,
		passives: s.passives.filter((p) => !p.fromItem)
	};
	const base = st.transformBase;
	const forms = formsOf(s);
	const f = i >= 0 ? forms[i] : void 0;
	const left = st.transformForm >= 0 ? forms[st.transformForm] : void 0;
	const back = i < 0;
	s.fighter = f ? {
		...base.fighter,
		nom: f.nom || base.fighter.nom,
		image: f.image || base.fighter.image
	} : base.fighter;
	const atqOf = (g) => g ? num$1(g.atq) ?? base.atq : base.atq;
	const atqFrom = atqOf(st.transformForm >= 0 ? forms[st.transformForm] : void 0);
	s.atq = Math.max(0, s.atq + (atqOf(f) - atqFrom));
	const maxTo = f ? Math.max(1, num$1(f.pv) ?? base.maxHp) : base.maxHp;
	const ratio = s.maxHp > 0 ? Math.max(0, s.hp) / s.maxHp : 1;
	const mode = f?.pv_mode || (dying ? "complet" : "proportion");
	s.maxHp = maxTo;
	let hp = round(maxTo * ratio);
	if (mode === "complet") hp = maxTo;
	else if (mode === "soin") hp += round(maxTo * (num$1(f?.pv_soin) ?? 0) / 100);
	s.hp = Math.min(maxTo, Math.max(1, hp));
	if (f?.passif || back) {
		s.passives = [...f?.passif ? normalizePassives(f.passif) : base.passives, ...gearPassives(s)];
		st.reacts = s.passives.some((p) => p.type === "reaction" || p.type === "mutation" || p.type === "mue");
		if (f && !st.transformSeen.includes(i) && s.passives.some((p) => p.type === "evite_mort")) st.avoidDeathCharges = Math.max(st.avoidDeathCharges, 1);
	}
	const ult = f?.ultime || (back ? base.fighter.ultime : void 0);
	if (ult) {
		const old = s.ultimates[0];
		s.ultimates = [{
			effect: ult,
			uses: 0,
			lastRound: old?.lastRound ?? -99,
			...old?.gauge ? { gauge: old.gauge } : {}
		}];
	}
	st.transformForm = i;
	st.transformLeft = f ? Math.max(0, num$1(f.duree) ?? 0) : 0;
	st.transformCounts = noCounts();
	if (i >= 0 && !st.transformSeen.includes(i)) st.transformSeen.push(i);
	emit(c, {
		type: "transformed",
		side: id(c, s),
		form: i,
		name: s.fighter.nom,
		image: s.fighter.image ?? null,
		atq: s.atq,
		hp: s.hp,
		maxHp: s.maxHp,
		back,
		anim: (f ?? left)?.anim ?? null,
		...dying ? { dying: true } : {}
	});
	if (f && Array.isArray(f.effets)) {
		const previous = c.source;
		c.source = "transformation";
		for (const e of f.effets) if (s.hp > 0) applyEffect(c, e, s, opponent(c, s));
		c.source = previous;
	}
}
function check(c, s) {
	const forms = formsOf(s);
	if (!forms.length || s.hp <= 0 || !c.sides.includes(s)) return;
	const st = s.status;
	trackOnsets(s);
	for (let guard = 0; guard <= forms.length; guard++) {
		const [r = 0, n = 0] = st.transformRound;
		if (r === c.round && n >= MAX_CHANGES_PER_ROUND) return;
		st.transformSpent = st.transformSpent.filter((i) => forms[i] && holds(s, forms[i]));
		const next = candidate(s);
		const cur = st.transformForm;
		if (next >= 0) become(c, s, next);
		else if (cur >= 0 && forms[cur]?.retour && !holds(s, forms[cur])) become(c, s, -1);
		else return;
		if (s.hp <= 0) return;
	}
}
function queue(c, s) {
	if (s.status.transformQueued || !hasForms(s)) return;
	s.status.transformQueued = true;
	c.pendingEffects.push(() => {
		s.status.transformQueued = false;
		check(c, s);
	});
}
const bump = (c, side, k) => {
	const s = c.sides[side];
	if (s && hasForms(s)) s.status.transformCounts[k]++;
};
function transformOnEvent(c, e) {
	if (!c.sides.some(hasForms)) return;
	switch (e.type) {
		case "ultimateTriggered":
		case "programmedUltimate":
			bump(c, e.side, "ultime");
			break;
		case "summonEnded":
			if (e.reason !== "expired") bump(c, e.side, "creature_morte");
			break;
		case "damaged":
			if (e.cause === "attack" && e.amount > 0) {
				bump(c, e.side, "coups_recus");
				bump(c, 1 - e.side, "coups_donnes");
			}
			break;
		case "dodged":
			bump(c, e.side, "esquives");
			break;
		case "criticalHit":
			bump(c, e.side, "critiques");
			break;
		case "fighterEntered": {
			const s = c.sides[e.side];
			if (s && hasForms(s)) s.status.transformCounts.allie_mort = Math.max(0, e.index - 1);
			break;
		}
		case "transformed": return;
	}
	c.sides.forEach((s) => queue(c, s));
}
function transformOnLethal(c, s) {
	if (!hasForms(s) || c.executing || c.knelling) return null;
	const i = candidate(s, true);
	if (i < 0 || !conditionsOf$1(formsOf(s)[i]).some((k) => k.type === "mort")) return null;
	return () => {
		if (s.hp > 0 && c.sides.includes(s)) become(c, s, i, true);
	};
}
function transformAtStart(c, s) {
	check(c, s);
}
function transformEnd(c, s) {
	if (!hasForms(s) || s.hp <= 0) return void 0;
	const st = s.status;
	st.transformCounts.tours++;
	if (st.transformForm >= 0 && st.transformLeft > 0 && --st.transformLeft === 0) {
		st.transformSpent.push(st.transformForm);
		become(c, s, -1);
	}
	check(c, s);
}
function transformEffect({ c, e, o }) {
	const forms = formsOf(o);
	if (!forms.length || o.hp <= 0) return;
	const n = num$1(e.forme) ?? 0;
	const i = n > 0 ? n - 1 < forms.length ? n - 1 : -1 : forms.findIndex((f, j) => reachable(o, f, j));
	if (i >= 0 && i !== o.status.transformForm) become(c, o, i);
}
const effects$9 = { transformation: {
	run: transformEffect,
	withoutTarget: true
} };

//#endregion
//#region ../../packages/engine/src/combat/effects.ts
let registry;
const rules = () => registry ??= {
	...effects$53,
	...effects$3,
	...effects$5,
	...effects$8,
	...effects$41,
	...effects$38,
	...effects$50,
	...effects$37,
	...effects$36,
	...effects$43,
	...effects$1,
	...effects$58,
	...effects$52,
	...effects$35,
	...effects$34,
	...effects$51,
	...effects$18,
	...effects$19,
	...effects$33,
	...effects$15,
	...effects$30,
	...effects$32,
	...effects$31,
	...effects$57,
	...effects$17,
	...effects$14,
	...effects$56,
	...effects$16,
	...effects$45,
	...effects,
	...effects$13,
	...effects$12,
	...effects$46,
	...effects$6,
	...effects$11,
	...effects$47,
	...effects$48,
	...effects$29,
	...effects$28,
	...effects$49,
	...effects$42,
	...effects$27,
	...effects$26,
	...effects$25,
	...effects$55,
	...effects$24,
	...effects$23,
	...effects$22,
	...effects$39,
	...effects$21,
	...effects$20,
	...effects$10,
	...effects$44,
	...effects$40,
	...effects$54,
	...effects$2,
	...effects$9,
	...effects$7,
	...effects$4
};
function applyEffect(c, effect, o, x, fromMagic, returning) {
	if (!effect) return;
	const e = canonEffect(effect);
	if (e.briques) {
		e.briques.forEach((b) => applyEffect(c, b, o, x, fromMagic, returning));
		return;
	}
	const rule = e.type !== void 0 && Object.hasOwn(rules(), e.type) ? rules()[e.type] : void 0;
	if (x.status.swallowedBy) {
		x = x.status.swallowedBy;
		if (x === o && rule?.withoutTarget) return;
	}
	if (returning && rule?.once) return;
	const T = e.cible === "adversaire" ? x : o;
	const delta = (s, stat, d) => {
		if (fromMagic) o.magicDeltas.push({
			side: s,
			stat,
			delta: d
		});
	};
	const onUndo = (f) => {
		if (fromMagic) o.magicDeltas.push({ undo: f });
	};
	const statusEnds = (M, status) => emit(c, {
		type: "statusEnded",
		side: id(c, M),
		status
	});
	if (fromMagic && rule?.undoesStatuses) undoStatusesLater(c, rule.undoesStatuses === "opponent" ? x : (e.ciblem || e.cible) === "soi" ? o : x, onUndo, statusEnds);
	const statusTarget = () => (e.ciblem || e.cible) === "soi" ? o : x;
	const ctx = {
		c,
		e,
		o,
		x,
		fromMagic,
		returning,
		target: T,
		statusTarget,
		delta,
		onUndo,
		statusEnds
	};
	if (rule) rule.run(ctx);
	else emit(c, {
		type: "unknownEffect",
		effectType: e.type
	});
}
function undoStatusesLater(c, M, onUndo, statusEnds) {
	const before = {
		curses: M.status.curses.slice(),
		bleed: M.status.bleeds[0] && { ...M.status.bleeds[0] },
		dots: M.status.dots.map((z) => ({ ...z })),
		frost: M.status.frosts[0] && { ...M.status.frosts[0] },
		knell: M.status.knell && { ...M.status.knell },
		fracture: M.status.fractures[0] && { ...M.status.fractures[0] },
		rootings: M.status.rootings.slice(),
		contamination: M.status.contamination,
		charm: M.status.charm,
		stunTurns: M.status.stunTurns,
		nextAttackCancelled: M.status.nextAttackCancelled,
		nextAttackBlocked: M.status.nextAttackBlocked,
		blockRiposte: M.status.blockRiposte
	};
	onUndo(() => {
		const added = M.status.curses.filter((z) => !before.curses.includes(z));
		added.forEach((z) => liftCurse(c, M, z, "curseRemoved"));
		if (added.length && !M.status.curses.length) statusEnds(M, "curse");
		const bleedNow = M.status.bleeds[0];
		if (bleedNow) {
			if (!before.bleed) {
				M.status.bleeds = [];
				statusEnds(M, "bleed");
			} else bleedNow.level = before.bleed.level;
		}
		M.status.dots.filter((z) => !before.dots.some((y) => y.kind === z.kind)).forEach((z) => statusEnds(M, z.kind === "poison" ? "poison" : "burn"));
		M.status.dots = M.status.dots.filter((z) => before.dots.some((y) => y.kind === z.kind));
		M.status.dots.forEach((z) => {
			const y = before.dots.find((q) => q.kind === z.kind);
			if (y) z.level = y.level;
		});
		if (M.status.frosts.length && !before.frost) statusEnds(M, "frost");
		if (M.status.fractures.length && !before.fracture) statusEnds(M, "fracture");
		if (M.status.stunTurns > before.stunTurns && !before.stunTurns) statusEnds(M, "stun");
		M.status.frosts = before.frost && M.status.frosts.length ? [{ ...before.frost }] : [];
		if (M.status.knell && !before.knell) statusEnds(M, "knell");
		M.status.knell = before.knell && M.status.knell ? {
			...before.knell,
			threshold: M.status.knell.threshold
		} : null;
		M.status.fractures = before.fracture && M.status.fractures.length ? [{ ...before.fracture }] : [];
		M.status.rootings.filter((z) => !before.rootings.includes(z)).forEach((z) => emit(c, {
			type: "rootEnded",
			side: id(c, M),
			variant: z.variant
		}));
		M.status.rootings = M.status.rootings.filter((z) => before.rootings.includes(z));
		if (M.status.contamination && !before.contamination) {
			M.status.contamination = null;
			statusEnds(M, "contamination");
		}
		if (M.status.charm && !before.charm) {
			M.status.charm = null;
			statusEnds(M, "charm");
		}
		M.status.stunTurns = Math.min(M.status.stunTurns, before.stunTurns);
		M.status.nextAttackCancelled = Math.min(M.status.nextAttackCancelled, before.nextAttackCancelled);
		M.status.nextAttackBlocked = Math.min(M.status.nextAttackBlocked, before.nextAttackBlocked);
		M.status.blockRiposte = before.blockRiposte;
	});
}

//#endregion
//#region ../../packages/engine/src/mechanics/block.ts
const blockState = () => ({
	nextAttackCancelled: 0,
	nextAttackBlocked: 0,
	blockRiposte: null
});
function takeBlock(a) {
	const r = a.status.blockRiposte;
	a.status.nextAttackBlocked = 0;
	a.status.blockRiposte = null;
	return r;
}
function riposte(c, d, a, n, r) {
	if (!r || !r.kind || a.hp <= 0 || d.hp <= 0) return;
	if (d.status.stunTurns > 0) {
		emit(c, {
			type: "stunnedCannot",
			side: id(c, d),
			what: "riposte"
		});
		return;
	}
	if (r.chance < 100 && !roll(c, r.chance)) return;
	emit(c, {
		type: "blockRiposte",
		side: id(c, d),
		target: id(c, a),
		kind: r.kind
	});
	if (r.kind === "renvoi") {
		if (n <= 0 || r.pct <= 0) return;
		const back = damage(c, d, a, n * r.pct / 100);
		if (back > 0) emit(c, {
			type: "damaged",
			side: id(c, a),
			amount: back,
			cause: "reflect",
			from: id(c, d)
		});
		return;
	}
	const status = r.status === "aleatoire" ? ELEMENTS[Math.floor(c.random() * ELEMENTS.length)] : r.status;
	const turns = Math.max(1, parseInt(String(r.data.tours), 10) || 2);
	const effect = status === "etourdi" ? {
		type: "etourdir_effet",
		ciblem: "adversaire",
		chance: 100,
		tours: turns
	} : elementStatus(ELEMENTS.includes(status) ? status : "brulure", r.data);
	applyEffect(c, effect, d, a);
}
function cancelled(c, { a, ia, d }) {
	if (!a.status.nextAttackCancelled) return void 0;
	a.status.nextAttackCancelled = 0;
	emit(c, {
		type: "attackCancelled",
		side: ia,
		defender: id(c, d)
	});
	return "stop";
}
function blockedAttack(_c, at) {
	at.blocked = at.a.status.nextAttackBlocked > 0;
	if (at.blocked) {
		at.riposte = takeBlock(at.a);
		if (at.riposte) at.blockStrikes = at.riposte.strikes;
	}
}
function blockedShot(a) {
	if (!(a.status.nextAttackBlocked > 0)) return void 0;
	return { riposte: takeBlock(a) };
}
function blockOrReduce(c, at, st) {
	const { a, d, ia, idd, blocked } = at;
	if (blocked && st.k < at.blockStrikes) {
		const n = st.n;
		st.n = 0;
		emit(c, {
			type: "attackBlocked",
			side: ia,
			defender: idd
		});
		if (st.shielded) return void 0;
		if (gagOnBlock(c, at, n) && (d.hp <= 0 || over(c))) return "stop";
		const r = at.riposte;
		at.riposte = null;
		riposte(c, d, a, n, r);
		if (a.hp <= 0 || over(c)) return "stop";
	} else d.passives.filter((p) => p.type === "reduc_degats").forEach((p) => {
		if (roll(c, p.chance)) {
			emit(c, {
				type: "damageReduced",
				side: idd
			});
			st.n = Math.max(0, st.n - amount(p, st.n));
			if (st.n <= 0) st.blocked = true;
		}
	});
}
function reduce(c, d, n) {
	n = summonsBreath(c, d, n);
	n = armourShot(c, d, n);
	n = shieldShot(c, d, n);
	d.passives.filter((p) => p.type === "reduc_degats").forEach((p) => {
		if (n > 0 && roll(c, p.chance)) {
			emit(c, {
				type: "damageReduced",
				side: id(c, d)
			});
			n = Math.max(0, n - amount(p, n));
		}
	});
	return guarded(c, d, n);
}
function cancelAttackEffect({ c, x }) {
	x.status.nextAttackCancelled = 1;
	emit(c, {
		type: "nextAttackCancelled",
		side: id(c, x)
	});
}
function blockAttackEffect({ c, e, x }) {
	x.status.nextAttackBlocked = 1;
	const strikes = parseInt(String(e.nbbloque), 10) || 0;
	const kind = e.riposte === "renvoi" || e.riposte === "statut" ? e.riposte : null;
	x.status.blockRiposte = strikes > 0 || kind ? {
		strikes: strikes > 0 ? strikes : Infinity,
		kind,
		pct: +raw(e.pctriposte) || 0,
		status: String(e.rstatut || "brulure"),
		chance: e.chance == null || e.chance === "" ? 100 : +e.chance || 0,
		data: e
	} : null;
	emit(c, {
		type: "nextAttackBlocked",
		side: id(c, x)
	});
}
const effects$8 = {
	annule_attaque: {
		run: cancelAttackEffect,
		withoutTarget: true,
		undoesStatuses: "opponent"
	},
	bloque_attaque: {
		run: blockAttackEffect,
		withoutTarget: true,
		undoesStatuses: "opponent"
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/counter.ts
const counterState = () => ({ counterBonus: 0 });
function counterAtStart(c, s) {
	s.passives.forEach((p) => {
		if (p.type === "bonus_frappe" && s.hitsTaken >= (p.coups || 1)) {
			if (s.status.stunTurns > 0) {
				emit(c, {
					type: "stunnedCannot",
					side: id(c, s),
					what: "counter"
				});
				return;
			}
			s.status.counterBonus = amount(p, s.atq);
			emit(c, {
				type: "counterPrepared",
				side: id(c, s)
			});
		}
	});
	s.hitsTaken = 0;
}
function countHit(d) {
	d.hitsTaken++;
}
function useCounterBonus(a) {
	const bonus = a.status.counterBonus;
	a.status.counterBonus = 0;
	return bonus;
}

//#endregion
//#region ../../packages/engine/src/combat/state.ts
const NO_MAGIC = {
	type: "magie",
	nom: "Aucune magie",
	effet: null,
	vide: 1
};
const NO_TRAP = {
	type: "piege",
	nom: "Aucun piège",
	effet: null,
	vide: 1
};
const customStunChance = (e) => (e.chance == null || e.chance === "") && e.val != null && e.val !== "" ? e.val : e.chance;
const isCustomStun = (e) => !!e && typeof e.type === "string" && e.type.indexOf("perso_") === 0 && /etourd/.test(e.type);
const canonEffect = (e) => isCustomStun(e) ? {
	...e,
	type: "etourdir_effet",
	chance: customStunChance(e)
} : e;
const canonPassive = (p) => isCustomStun(p) ? {
	...p,
	type: "etourdir",
	chance: customStunChance(p)
} : p;
const normalizePassives = (p) => !p ? [] : p.briques ? p.briques.filter((b) => b && b.type).map((b) => canonPassive(b)) : p.type ? [canonPassive(p)] : [];
const newStatus = (passives) => ({
	turnsPlayed: 0,
	...rageState(),
	...fatigueState(),
	...purificationState(),
	...reviveState(),
	...healingState(),
	...curseState(),
	...bleedState(),
	...frostState(),
	...knellState(),
	...fractureState(),
	...stunState(),
	...blockState(),
	...doubleDamageState(),
	...solidificationState(),
	...executionState(),
	...transcendenceState(),
	...dotState(),
	...attackEffectsState(),
	...dodgeState(),
	...reflectState(),
	...trapImmunityState(),
	...directDamageState(),
	...theftState(),
	...swallowState(),
	...avoidDeathState(passives),
	...counterState(),
	...programmingState(),
	...headshotState(),
	...guardState(),
	...mistState(),
	...parasiteState(),
	...insectState(),
	...reactionState(passives),
	...rootingState(),
	...contaminationState(),
	...earthState(),
	...criticalState(),
	...bladesState(),
	...lightningState(),
	...blazeState(),
	...furyState(),
	...venomState(),
	...overloadState(),
	...forgeState(),
	...threadsState(),
	...gagState(),
	...charmState(),
	...summonState(),
	...equipmentState(),
	...transformState(),
	...skinState(),
	...statsState(),
	...triggerWatchState()
});

//#endregion
//#region ../../packages/engine/src/mechanics/equipment.ts
const EQUIP_FORGE_MAX = 3;
const equipmentState = () => ({
	weapon: null,
	armour: null
});
const countOf$1 = (v) => Math.max(0, parseInt(String(v), 10) || 0);
const slotOf = (e) => e.emplacement === "protection" ? "protection" : "arme";
const itemIn = (s, slot) => slot === "arme" ? s.status.weapon : s.status.armour;
const put = (s, slot, item) => {
	if (slot === "arme") s.status.weapon = item;
	else s.status.armour = item;
	s.passives = s.passives.filter((p) => p.fromItem !== slot);
	if (!item?.passives.length) return;
	s.passives = [...s.passives, ...item.passives.map((p) => ({
		...p,
		fromItem: slot
	}))];
	s.status.reacts ||= item.passives.some((p) => [
		"reaction",
		"mutation",
		"mue"
	].includes(String(p.type)));
	if (item.passives.some((p) => p.type === "evite_mort")) s.status.avoidDeathCharges = Math.max(s.status.avoidDeathCharges, 1);
};
const gearPassives = (s) => s.passives.filter((p) => !!p.fromItem);
const HALVED = [
	"chance",
	"val",
	"pctpv",
	"degtour",
	"niveau"
];
function halved(p) {
	const q = { ...p };
	for (const k of HALVED) {
		const v = Number(q[k]);
		if (Number.isFinite(v) && v > 0) q[k] = Math.max(1, round(v / 2));
	}
	return q;
}
const DEFAULT_VAL = {
	arme: 4,
	protection: 20
};
function wear(c, s, item, forged = false) {
	if (s.hp <= 0) return;
	if (s.passives.some((q) => q.type === "arme_vivante")) {
		const gain = Math.max(1, round(item.val / 2));
		if (item.slot === "arme") s.atq += gain;
		else if (item.absorbs) {
			s.maxHp += gain;
			s.hp += gain;
		}
		if (item.passives.length) s.passives = [...s.passives, ...item.passives.map(halved)];
		emit(c, {
			type: "itemAbsorbed",
			side: id(c, s),
			slot: item.slot,
			name: item.name,
			gain
		});
		return;
	}
	const replaced = !!itemIn(s, item.slot);
	put(s, item.slot, item);
	emit(c, {
		type: "itemWorn",
		side: id(c, s),
		slot: item.slot,
		name: item.name,
		image: item.image,
		color: item.color,
		rarity: item.rarity,
		val: item.val,
		uses: item.uses,
		replaced,
		...forged ? { forged: true } : {}
	});
}
function itemOf(e, c) {
	const ref = e.objet != null && e.objet !== "" ? String(e.objet) : "";
	const a = ref ? c?.rules.arsenal?.find((k) => String(k.id) === ref) : void 0;
	const src = a ? {
		...e,
		nom: a.nom,
		emplacement: a.emplacement,
		val: a.val ?? 0,
		durabilite: a.durabilite ?? 0,
		proprietes: a.proprietes ?? null
	} : e;
	const slot = slotOf(src);
	const passives = normalizePassives(src.proprietes);
	const val = countOf$1(src.val) || (passives.length ? 0 : DEFAULT_VAL[slot]);
	const absorbs = slot === "protection" && val > 0;
	return {
		slot,
		name: src.nom && src.nom !== "pictogramme" ? String(src.nom) : slot,
		image: a ? a.image ?? null : typeof e.img === "string" ? e.img : null,
		color: a?.couleur ?? null,
		rarity: a?.rarete ?? null,
		val,
		uses: slot === "arme" || !absorbs ? countOf$1(src.durabilite) : 0,
		forged: 0,
		spent: false,
		absorbs,
		passives
	};
}
function equipEffect({ c, e, o }) {
	wear(c, o, itemOf(e, c));
}
function equipmentPassives(c, order) {
	order.forEach((s) => {
		for (const p of s.passives.filter((q) => q.type === "equipement")) wear(c, s, itemOf(p, c));
	});
}
function breakItem(c, s, slot, reason) {
	if (!itemIn(s, slot)) return;
	put(s, slot, null);
	emit(c, {
		type: "equipmentBroken",
		side: id(c, s),
		slot,
		reason
	});
}
function aimed(c, x, e) {
	if (e.emplacement === "arme" || e.emplacement === "protection") return itemIn(x, e.emplacement) ? e.emplacement : null;
	const worn = ["arme", "protection"].filter((k) => itemIn(x, k));
	if (worn.length < 2) return worn[0] ?? null;
	return c.random() < .5 ? "arme" : "protection";
}
function stealEquipmentEffect({ c, e, o, x }) {
	const slot = aimed(c, x, e);
	const item = slot ? itemIn(x, slot) : null;
	if (!slot || !item) return;
	put(x, slot, null);
	emit(c, {
		type: "equipmentStolen",
		side: id(c, o),
		from: id(c, x),
		slot
	});
	wear(c, o, item);
}
function breakEquipmentEffect({ c, e, x }) {
	const slot = aimed(c, x, e);
	if (slot) breakItem(c, x, slot, "destroyed");
}
function weaponStrike(_c, { a }, st) {
	const w = a.status.weapon;
	if (!w || w.spent || st.n <= 0) return void 0;
	st.n += w.val;
	if (st.k === 0 && w.uses > 0 && --w.uses <= 0) w.spent = true;
}
function armourStrike(c, { d }, st) {
	if (st.n <= 0) return void 0;
	st.n = armourShot(c, d, st.n);
	if (st.n <= 0) st.blocked = true;
}
function armourShot(c, d, n) {
	const p = d.status.armour;
	if (!p || n <= 0) return n;
	if (!p.absorbs) {
		if (p.uses > 0 && --p.uses <= 0) breakItem(c, d, "protection", "used");
		return n;
	}
	const taken = Math.min(p.val, n);
	p.val -= taken;
	emit(c, {
		type: "equipmentAbsorbed",
		side: id(c, d),
		amount: taken,
		left: p.val
	});
	if (p.val <= 0) breakItem(c, d, "protection", "spent");
	return n - taken;
}
function equipmentEnd(c, s) {
	if (s.status.weapon?.spent) breakItem(c, s, "arme", "used");
}
const forgeableItems = (o) => [o.status.weapon, o.status.armour].filter((k) => !!k && k.forged < 3);
function forgeItem(c, o, item) {
	const from = item.val;
	item.val = from + Math.max(1, round(from * (15 + c.random() * 20) / 100));
	item.forged++;
	emit(c, {
		type: "equipmentForged",
		side: id(c, o),
		slot: item.slot,
		from,
		to: item.val,
		level: item.forged,
		max: 3
	});
}
const effects$7 = {
	equipement: {
		run: equipEffect,
		withoutTarget: true
	},
	vol_equipement: { run: stealEquipmentEffect },
	brise_equipement: { run: breakEquipmentEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/forge.ts
const LIVING_WEAPON = {
	forgeMax: 6,
	double: 50
};
const isLivingWeapon = (s) => s.passives.some((p) => p.type === "arme_vivante");
const fighterMax = (c, s) => isLivingWeapon(s) ? LIVING_WEAPON.forgeMax : c.levels.forgeMax;
const forgeState = () => ({ forgeLevel: 0 });
const AMOUNT_FIELDS = [
	"val",
	"pctatq",
	"pctcrit",
	"pctlien",
	"pctriposte",
	"bonus",
	"ragev",
	"eclat",
	"matq",
	"mpv",
	"sval"
];
const PERIOD_TYPES = /* @__PURE__ */ new Set([
	"atq_tours",
	"pv_tours",
	"forge",
	"forge_creation"
]);
const UNFORGEABLE = /* @__PURE__ */ new Set([
	"reanimation",
	"evite_mort",
	"mort_evitee",
	"programmation"
]);
const STAT_TYPES = /* @__PURE__ */ new Set(["atq_mod", "pv_mod"]);
const num = (v) => {
	const n = parseFloat(String(v));
	return Number.isFinite(n) ? n : 0;
};
const ri = (c, a, b) => {
	const lo = Math.min(a, b);
	const hi = Math.max(a, b);
	return lo + Math.floor(c.random() * (hi - lo + 1));
};
const clone = (e) => JSON.parse(JSON.stringify(e));
function bricksOf(e) {
	if (!e) return [];
	if (e.briques) return e.briques.filter((b) => b && b.type).flatMap(bricksOf);
	return e.type ? [e] : [];
}
function brickOptions(c, b, period, statOnly) {
	if (!b.type || UNFORGEABLE.has(b.type)) return [];
	if (statOnly && !STAT_TYPES.has(b.type)) return [];
	const L = c.levels;
	const out = [];
	for (const f of statOnly ? ["val"] : AMOUNT_FIELDS) {
		const v = num(b[f]);
		if (v === 0) continue;
		out.push({
			field: f,
			effectType: b.type,
			apply: () => {
				const pct = ri(c, L.forgeValeurMin, L.forgeValeurMax);
				const grow = Math.max(1, round(Math.abs(v) * pct / 100));
				const to = v + (v < 0 ? -grow : grow);
				b[f] = to;
				return [v, to];
			}
		});
	}
	if (statOnly) return out;
	const ch = num(b.chance);
	if (ch > 0 && ch < L.forgePlafondChance) out.push({
		field: "chance",
		effectType: b.type,
		apply: () => {
			const to = Math.min(L.forgePlafondChance, ch + ri(c, L.forgeChanceMin, L.forgeChanceMax));
			b.chance = to;
			return [ch, to];
		}
	});
	const t = parseInt(String(b.tours), 10) || 0;
	if (t > 0 && !(period && PERIOD_TYPES.has(b.type))) out.push({
		field: "tours",
		effectType: b.type,
		apply: () => {
			b.tours = t + 1;
			return [t, t + 1];
		}
	});
	const lv = parseInt(String(b.niveau), 10) || 0;
	if (lv >= 1 && lv < 3) out.push({
		field: "niveau",
		effectType: b.type,
		apply: () => {
			b.niveau = lv + 1;
			return [lv, lv + 1];
		}
	});
	return out;
}
function fighterTarget(c, o) {
	const max = fighterMax(c, o);
	if (o.hp <= 0 || o.status.forgeLevel >= max) return null;
	const L = c.levels;
	const grow = (base) => Math.max(1, round(base * ri(c, L.forgeStatMin, L.forgeStatMax) / 100));
	return {
		slot: "fighter",
		card: o.fighter,
		max,
		options: () => {
			const out = [{
				field: "atq",
				effectType: void 0,
				apply: () => {
					const from = o.atq;
					o.atq += grow(raw(o.fighter.atq) || o.atq);
					return [from, o.atq];
				}
			}, {
				field: "maxHp",
				effectType: void 0,
				apply: () => {
					const from = o.maxHp;
					const d = grow(raw(o.fighter.pv) || o.maxHp);
					o.maxHp += d;
					o.hp += d;
					return [from, o.maxHp];
				}
			}];
			o.passives.forEach((p, i) => {
				if (!p || !p.type || UNFORGEABLE.has(p.type)) return;
				brickOptions(c, p, true, false).forEach((q) => out.push({
					field: q.field,
					effectType: q.effectType,
					apply: () => {
						const copy = { ...o.passives[i] };
						o.passives[i] = copy;
						const again = brickOptions(c, copy, true, false).find((z) => z.field === q.field);
						return again ? again.apply() : [0, 0];
					}
				}));
			});
			return out;
		},
		done: () => ++o.status.forgeLevel
	};
}
function forgedOf(c, card) {
	let f = c.forged.get(card);
	if (!f) {
		f = {
			effet: clone(card.effet),
			level: 0,
			extraTrigger: 0
		};
		c.forged.set(card, f);
	}
	return f;
}
const levelOf = (c, card) => c.forged.get(card)?.level ?? 0;
const payloadOf = (c, card) => c.forged.get(card)?.effet ?? card.effet;
function magicTarget(c, o) {
	const card = o.magic;
	if (card.vide || !card.effet || !o.magicActive || o.magicStolen) return null;
	if (levelOf(c, card) >= c.levels.forgeMax) return null;
	const waiting = o.magicStartTurn > 0;
	if (!bricksOf(payloadOf(c, card)).flatMap((b) => brickOptions(c, b, false, !waiting)).length) return null;
	return {
		slot: "magic",
		card,
		max: c.levels.forgeMax,
		options: () => {
			return bricksOf(forgedOf(c, card).effet).flatMap((b) => {
				const opts = brickOptions(c, b, false, !waiting);
				if (waiting) return opts;
				return opts.map((q) => ({
					...q,
					apply: () => {
						const [from, to] = q.apply();
						const give = () => applyEffect(c, {
							...b,
							val: to - from
						}, o, opponent(c, o), true);
						return [
							from,
							to,
							give
						];
					}
				}));
			});
		},
		done: () => ++forgedOf(c, card).level
	};
}
function trapTarget(c, o) {
	const card = o.trap;
	const payload = payloadOf(c, card);
	if (card.vide || !payload || !o.trapActive) return null;
	if (o.trapTriggers >= (payload.declenchements || 1)) return null;
	if (levelOf(c, card) >= c.levels.forgeMax) return null;
	const canTrigger = !c.forged.get(card)?.extraTrigger;
	if (!bricksOf(payload.effet).flatMap((b) => brickOptions(c, b, false, false)).length && !canTrigger) return null;
	return {
		slot: "trap",
		card,
		max: c.levels.forgeMax,
		options: () => {
			const f = forgedOf(c, card);
			const values = bricksOf(f.effet.effet).flatMap((b) => brickOptions(c, b, false, false));
			const trigger = {
				field: "declenchements",
				effectType: void 0,
				apply: () => {
					const from = parseInt(String(f.effet.declenchements), 10) || 1;
					f.effet.declenchements = from + 1;
					f.extraTrigger = 1;
					return [from, from + 1];
				}
			};
			if (canTrigger && (!values.length || c.random() * 100 < c.levels.forgeDeclenchement)) return [trigger];
			return values;
		},
		done: () => ++forgedOf(c, card).level
	};
}
function forgeOnce(c, o, t, double) {
	const options = t.options();
	const pick = options[Math.floor(c.random() * options.length)];
	if (!pick) return false;
	const level = t.done();
	const [from, to, then] = pick.apply();
	emit(c, {
		type: "forged",
		side: id(c, o),
		slot: t.slot,
		card: t.card,
		level,
		max: t.max,
		field: pick.field,
		effectType: pick.effectType,
		from,
		to,
		...double ? { double: true } : {}
	});
	if (then) then();
	return true;
}
function forgeTarget(c, o, t) {
	if (!forgeOnce(c, o, t, false)) {
		emit(c, {
			type: "forgeIdle",
			side: id(c, o)
		});
		return;
	}
	if (t.slot !== "fighter" || !isLivingWeapon(o) || !roll(c, LIVING_WEAPON.double)) return;
	const again = fighterTarget(c, o);
	if (again) forgeOnce(c, o, again, true);
}
function forge(c, o) {
	if (o.hp <= 0) return;
	const targets = [
		fighterTarget(c, o),
		magicTarget(c, o),
		trapTarget(c, o)
	].filter((t) => !!t);
	const items = forgeableItems(o);
	if (!targets.length && !items.length) {
		emit(c, {
			type: "forgeIdle",
			side: id(c, o)
		});
		return;
	}
	const pick = Math.floor(c.random() * (targets.length + items.length));
	const item = items[pick - targets.length];
	if (item) forgeItem(c, o, item);
	else forgeTarget(c, o, targets[pick]);
}
function forgeFighter(c, o) {
	const t = fighterTarget(c, o);
	if (!t) return false;
	forgeTarget(c, o, t);
	return true;
}
function trapCondition(c) {
	const pool = [
		() => ({
			type: "adv_attaque",
			coups: ri(c, 1, 2)
		}),
		() => ({ type: "adv_ultime" }),
		() => ({
			type: "proprio_pv_sous",
			seuilpv: ri(c, 30, 50)
		}),
		() => ({ type: "adv_soigne" }),
		() => ({ type: "proprio_statut" })
	];
	return pool[Math.floor(c.random() * pool.length)]();
}
const magicSpent = (s) => s.magic.vide || !s.magicActive || s.magicStolen > 0;
const trapSpent = (s, c) => {
	const p = payloadOf(c, s.trap);
	return s.trap.vide || !s.trapActive || !p || s.trapTriggers >= (p.declenchements || 1);
};
function forgeCreation(c, o) {
	if (o.hp <= 0) return;
	if (c.random() < 1 / 3 && forgeEquipment(c, o)) return;
	const x = opponent(c, o);
	const m = magicSpent(o);
	const t = trapSpent(o, c);
	const kind = m !== t ? m ? "magie" : "piege" : c.random() < .5 ? "magie" : "piege";
	const existing = (c.rules.forgeCartes ?? []).filter((k) => k && k.type === kind && k.effet);
	if (existing.length) {
		forgeExisting(c, o, kind, existing, kind === "magie" ? !m : !t);
		return;
	}
	const pool = randomEffectPool(c, o, x);
	const [key, make] = pool[Math.floor(c.random() * pool.length)];
	const effect = make();
	const replaced = kind === "magie" ? !m : !t;
	if (kind === "magie") {
		if (o.magicActive && !o.magicStolen && !o.magic.vide) undoMagic(o);
		const card = {
			type: "magie",
			nom: "Magie forgée",
			effet: effect,
			image: null,
			rar: null
		};
		o.magic = card;
		o.magicActive = 1;
		o.magicStolen = 0;
		o.magicCancelStage = 0;
		o.magicCancelTurns = 0;
		o.magicStartTurn = 0;
		o.magicActed = 0;
		o.magicTurnsLeft = 0;
		emit(c, {
			type: "forgeCreated",
			side: id(c, o),
			kind,
			card,
			effect: key,
			replaced
		});
		applyEffect(c, effect, o, x, true);
		o.magicActed = 1;
	} else {
		const condition = trapCondition(c);
		const card = {
			type: "piege",
			nom: "Piège forgé",
			effet: {
				condition,
				effet: effect,
				declenchements: 1
			},
			image: null,
			rar: null
		};
		o.trap = card;
		o.trapActive = 1;
		o.trapTriggers = 0;
		o.trapBlocked = 0;
		emit(c, {
			type: "forgeCreated",
			side: id(c, o),
			kind,
			card,
			effect: key,
			replaced,
			condition: condition.type
		});
	}
	c.sides.forEach((s) => s.cardActivated = 1);
}
function forgeEquipment(c, o) {
	if (c.rules.arsenal) {
		const mine = [
			o.fighter,
			o.magic,
			o.trap
		].map((k) => String(k?.id ?? "")).filter(Boolean);
		const allowed = c.rules.arsenal.filter((k) => k.actif !== false && (k.forgeurs ?? []).some((f) => mine.includes(String(f))));
		if (!allowed.length) return false;
		const weight = (k) => k.poids && k.poids > 0 ? k.poids : 1;
		let u = c.random() * allowed.reduce((n, k) => n + weight(k), 0);
		let a = allowed[allowed.length - 1];
		for (const k of allowed) {
			if (u < weight(k)) {
				a = k;
				break;
			}
			u -= weight(k);
		}
		wear(c, o, itemOf({
			type: "equipement",
			objet: Number(a?.id)
		}, c), true);
		return true;
	}
	const found = [];
	const walk = (e) => {
		if (!e || typeof e !== "object") return;
		if (Array.isArray(e)) return e.forEach(walk);
		const q = e;
		if (q.type === "equipement") found.push(q);
		walk(q.effet);
	};
	(c.rules.forgeCartes ?? []).forEach((k) => walk(k?.effet));
	const e = found.length ? found[Math.floor(c.random() * found.length)] : c.random() < .5 ? {
		type: "equipement",
		emplacement: "arme",
		val: 3 + Math.floor(c.random() * 4),
		durabilite: 4
	} : {
		type: "equipement",
		emplacement: "protection",
		val: 15 + Math.floor(c.random() * 16)
	};
	wear(c, o, itemOf(e, c), true);
	return true;
}
function forgeExisting(c, o, kind, pool, replaced) {
	const card = { ...pool[Math.floor(c.random() * pool.length)] };
	if (kind === "magie") {
		if (o.magicActive && !o.magicStolen && !o.magic.vide) undoMagic(o);
		o.magic = card;
		o.magicActive = 1;
		o.magicStolen = 0;
		o.magicCancelStage = 0;
		o.magicCancelTurns = 0;
		o.magicStartTurn = 0;
		o.magicActed = 0;
		o.magicTurnsLeft = 0;
		emit(c, {
			type: "forgeCreated",
			side: id(c, o),
			kind,
			card,
			replaced
		});
		revealMagic(c, o);
	} else {
		o.trap = card;
		o.trapActive = 1;
		o.trapTriggers = 0;
		o.trapBlocked = 0;
		const condition = payloadOf(c, card)?.condition?.type;
		emit(c, {
			type: "forgeCreated",
			side: id(c, o),
			kind,
			card,
			replaced,
			...condition ? { condition } : {}
		});
	}
	c.sides.forEach((s) => s.cardActivated = 1);
}
const every = (p) => Math.max(1, parseInt(String(p.tours), 10) || 2);
function forgeEveryTurn(c, s, p) {
	if (c.round % every(p) !== 0) return;
	const previousSource = c.source;
	c.source = "passif";
	forge(c, s);
	c.source = previousSource;
}
function forgeCreationEveryTurn(c, s, p) {
	if (c.round % every(p) !== 0) return;
	const previousSource = c.source;
	c.source = "passif";
	forgeCreation(c, s);
	c.source = previousSource;
}
const effects$6 = {
	forge: { run: ({ c, o }) => forge(c, o) },
	forge_creation: {
		run: ({ c, o }) => forgeCreation(c, o),
		once: true
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/living-weapon.ts
function livingWeaponTakes(c, dst, status) {
	if (dst.hp <= 0 || !isLivingWeapon(dst)) return false;
	if (status !== "burn") {
		emit(c, {
			type: "livingWeaponImmune",
			side: id(c, dst),
			status
		});
		return true;
	}
	const max = dst.status.forgeLevel >= LIVING_WEAPON.forgeMax;
	emit(c, {
		type: "livingWeaponBurned",
		side: id(c, dst),
		forged: !max
	});
	if (!max) forgeFighter(c, dst);
	return true;
}

//#endregion
//#region ../../packages/engine/src/mechanics/bleed.ts
const bleedState = () => ({ bleeds: [] });
const bleedPct = (c, b) => at(c.levels.saignement, b.level);
const bleedHealReduction = (c, b) => Math.min(100, at(c.levels.saignementSoin, b.level));
const bleedAmount = (c, s, b) => round(s.maxHp * bleedPct(c, b) / 100);
function bleed(c, dst, level, turns) {
	if (livingWeaponTakes(c, dst, "bleed")) return;
	if (mistTakes(c, dst, "bleed", (t) => bleed(c, t, level, turns))) return;
	turns += contaminationExtra(dst);
	let current = dst.status.bleeds[0];
	const stacked = !!current;
	if (current) {
		current.level = addLevels(current.level, level);
		current.turns = Math.max(current.turns, turns);
	} else {
		current = {
			level: addLevels(0, level),
			turns
		};
		dst.status.bleeds.push(current);
	}
	emit(c, {
		type: "bleedApplied",
		side: id(c, dst),
		stacked,
		level: current.level,
		pct: bleedPct(c, current),
		healReduction: bleedHealReduction(c, current),
		turns: current.turns
	});
}
function tickBleed(c, s, bleedStatus) {
	const n = damage(c, opponent(c, s), s, bleedAmount(c, s, bleedStatus));
	emit(c, {
		type: "damaged",
		side: id(c, s),
		amount: n,
		cause: "bleed"
	});
	statusDamageMarks(c, s, "saignement");
	if (!s.status.bleeds.includes(bleedStatus) || s.hp <= 0) return;
	if (--bleedStatus.turns > 0) return;
	s.status.bleeds = s.status.bleeds.filter((z) => z !== bleedStatus);
	emit(c, {
		type: "statusEnded",
		side: id(c, s),
		status: "bleed"
	});
}
function bleedTicks(c, s) {
	for (const bleedStatus of s.status.bleeds.slice()) {
		if (s.hp <= 0 || over(c)) return "stop";
		if (!s.status.bleeds.includes(bleedStatus)) continue;
		tickBleed(c, s, bleedStatus);
	}
	if (s.hp <= 0) return "stop";
}
const healReduction = (c, s) => Math.min(100, s.status.bleeds.reduce((a, b) => a + bleedHealReduction(c, b), 0));
const turnsOf$2 = (e) => +e.tours || 1;
function bleedEffect({ c, e, statusTarget }) {
	bleed(c, statusTarget(), levelOf$1("saignement", e), turnsOf$2(e));
}
function bleedOnHit(c, q, d) {
	if (roll(c, q.chance)) bleed(c, d, levelOf$1("saignement", q), turnsOf$2(q));
}
const effects$5 = { saignement: {
	run: bleedEffect,
	undoesStatuses: "target"
} };

//#endregion
//#region ../../packages/engine/src/combat/attack.ts
function strikePower(c, { a, blocked, blockStrikes }, st) {
	st.n = Math.max(0, a.atq * damageFactor(a) + useCounterBonus(a) + rageBonus(a) + blazeBonus(c, a) + furyBonus(c, a) - overloadMalus(c, a));
	st.blocked = blocked && st.k < blockStrikes;
}
function hit(c, { a, d, idd }, st) {
	countHit(d);
	if (executesNow(d, st.n)) {
		st.n = execute(c, a, d);
		return;
	}
	st.n = damage(c, a, d, st.n);
	emit(c, {
		type: "damaged",
		side: idd,
		amount: st.n,
		cause: "attack"
	});
}
const landed = ({ d }, st) => (st.n > 0 || st.blocked) && d.hp > 0;
const LAID_ON_HIT = {
	brulure: burnOnHit,
	poison: poisonOnHit,
	saignement: bleedOnHit,
	malediction: curseOnHit,
	fracture: fractureOnHit,
	gel: frostOnHit,
	glas: knellOnHit,
	fatigue: fatigueOnHit,
	lien_parasite: parasiteOnHit,
	enracinement: rootingOnHit,
	contamination: contaminationOnHit,
	cisaillement: shearOnHit,
	foudre: lightningOnHit,
	fils: threadsOnHit,
	gag: gagOnHit,
	charme: charmOnHit
};
function statusesOnHit(c, { a, d }) {
	for (const g of attackSources(a, (q) => Object.hasOwn(LAID_ON_HIT, q.type))) {
		const first = g[0];
		const lay = LAID_ON_HIT[first.type];
		if (g.length === 1) lay(c, first, d);
		else {
			const q = mergedSource(c, g, 0);
			if (q) lay(c, q, d);
		}
	}
}

//#endregion
//#region ../../packages/engine/src/mechanics/skin.ts
const SKIN_STATUSES = [
	"brulure",
	"saignement",
	"gel",
	"poison",
	"malediction",
	"fracture",
	"foudre"
];
const skinState = () => ({ skins: [] });
const skinStatusOf = (q) => SKIN_STATUSES.includes(q.pstatut) ? q.pstatut : "brulure";
function skinGroups(s) {
	const groups = /* @__PURE__ */ new Map();
	const add = (q) => {
		const k = skinStatusOf(q);
		const g = groups.get(k);
		if (g) g.push(q);
		else groups.set(k, [q]);
	};
	s.passives.forEach((p) => p.type === "peau" && add(p));
	s.status.skins.forEach((z) => add(z.source));
	return [...groups.values()];
}
const hasSkin = (s) => s.status.skins.length > 0 || s.passives.some((p) => p.type === "peau");
const chanceOf = (q) => q.chance == null || q.chance === "" ? 100 : Math.max(0, +raw(q.chance) || 0);
const laidBy = (q, status) => ({
	type: status,
	chance: 100,
	niveau: q.niveau == null || q.niveau === "" ? 1 : q.niveau,
	tours: Math.max(1, parseInt(String(q.stours), 10) || 2)
});
function skinContact(c, { a, d, ia, idd }, _st) {
	if (a.hp <= 0) return void 0;
	for (const g of skinGroups(d)) {
		if (a.hp <= 0 || over(c)) break;
		const first = g[0];
		const q = g.length === 1 ? roll(c, chanceOf(first)) ? first : void 0 : mergedSource(c, g, 100);
		if (!q) continue;
		const status = skinStatusOf(q);
		emit(c, {
			type: "skinContact",
			side: idd,
			attacker: ia,
			status
		});
		const lay = LAID_ON_HIT[status];
		lay(c, laidBy(q, status), a);
	}
}
function skinsEnd(c, s) {
	s.status.skins = s.status.skins.filter((z) => {
		if (--z.turns > 0) return true;
		emit(c, {
			type: "skinEnded",
			side: id(c, s),
			status: z.status
		});
		return false;
	});
}
function skinEffect({ c, e, o, onUndo }) {
	if (o.hp <= 0) return;
	const n = parseInt(String(e.tours), 10);
	const skin = {
		source: {
			...e,
			type: "peau"
		},
		status: skinStatusOf(e),
		turns: n > 0 ? n : Infinity
	};
	o.status.skins.push(skin);
	emit(c, {
		type: "skinGained",
		side: id(c, o),
		status: skin.status,
		turns: n > 0 ? n : 0,
		chance: chanceOf(e)
	});
	onUndo(() => {
		if (!o.status.skins.includes(skin)) return;
		o.status.skins = o.status.skins.filter((z) => z !== skin);
		emit(c, {
			type: "skinEnded",
			side: id(c, o),
			status: skin.status
		});
	});
}
const effects$4 = { peau: { run: skinEffect } };

//#endregion
//#region ../../packages/engine/src/combat/badges.ts
const highest = (list) => list.reduce((m, x) => x.turns > 0 && x.level > m ? x.level : m, 0);
function statusBadges(s) {
	const st = s.status;
	const out = [];
	const add = (key, n, on = n > 0) => {
		if (on) out.push({
			key,
			n
		});
	};
	add("poison", highest(st.dots.filter((d) => d.kind === "poison")));
	add("brulure", highest(st.dots.filter((d) => d.kind !== "poison")));
	add("saignement", highest(st.bleeds));
	add("fatigue", highest(st.fatigues));
	add("fracture", highest(st.fractures));
	add("glas", st.knell ? st.knell.level : 0);
	add("malediction", st.curses.filter((k) => k.turns > 0).length);
	add("gel", highest(st.frosts));
	add("etourdi", 0, st.stunTurns > 0);
	add("contamination", 0, !!st.contamination && st.contamination.turns > 0);
	add("faiblesse", 0, !!st.weakness && st.weakness.turns > 0);
	add("foudre", st.lightning ? st.lightning.level : 0);
	const blades = st.blades.reduce((q, p) => q + p.blades, 0);
	const rooted = st.rootings.some((r) => r.turns > 0);
	add("lames", blades);
	add("enracinement", 0, rooted);
	add("brume", st.mist && st.mist.turns > 0 ? st.mist.level : 0);
	add("courant", st.updraft && st.updraft.turns > 0 ? st.updraft.stacks : 0);
	add("bouclier", st.shield);
	add("embrasement", 0, !!st.blaze);
	add("fureur", st.fury);
	add("sangsue", 0, st.leechTurns > 0 || s.passives.some((p) => p.type === "sangsue_toxique"));
	add("surcharge", 0, !!st.overload);
	add("charge", st.voltCharges, st.voltCharges > 0 || st.charged);
	add("cible", st.targeted ? st.targeted.uses : 0, !!st.targeted);
	add("fils", st.threads);
	add("gag", 0, !!st.gag && st.gag.turns > 0);
	add("charme", 0, !!st.charm && st.charm.turns > 0);
	add("peau", 0, hasSkin(s));
	return out;
}

//#endregion
//#region ../../packages/engine/src/model/types.ts
const NEW_TRAP_CONDITIONS = [
	"adv_magie",
	"adv_critique",
	"adv_bloque",
	"proprio_annule",
	"adv_survit",
	"adv_purifie",
	"proprio_statuts",
	"adv_statuts",
	"proprio_statut_max",
	"adv_atq_hausse",
	"proprio_fils",
	"adv_forge",
	"adv_entree",
	"proprio_pv_sur",
	"adv_rate",
	"proprio_affaibli",
	"terrain_change",
	"adv_controle",
	"proprio_detone",
	"proprio_magie_perdue",
	"premier_coup"
];
const TRAP_CONDITION_TYPES = [
	"adv_attaque",
	"adv_ultime",
	"proprio_pv_sous",
	"adv_pv_bas",
	"adv_soigne",
	"proprio_soigne",
	"proprio_meurt",
	"proprio_statut",
	"adv_statut",
	"proprio_esquive",
	"adv_esquive",
	"proprio_attaque",
	"proprio_coup_fort",
	"adv_piege",
	"tour_n",
	"proprio_bloque",
	"proprio_ultime",
	...NEW_TRAP_CONDITIONS
];

//#endregion
//#region ../../packages/engine/src/mechanics/trap-modes.ts
const newTrapMode = () => ({
	card: null,
	met1: 0,
	met2: 0,
	count: 0,
	dueAt: -1,
	exhaustedAt: -1
});
const n = (v) => Math.max(0, parseInt(String(v), 10) || 0);
function modeOf(o) {
	if (o.trapMode.card !== o.trap) o.trapMode = {
		...newTrapMode(),
		card: o.trap
	};
	return o.trapMode;
}
function trapConditionMet(c, o, i, e, ev) {
	if (!e.condition) return false;
	const first = meetsCondition(c, o, i, e.condition, ev);
	if (!e.condition2?.type && !n(e.compte) && !n(e.retard)) return first;
	const m = modeOf(o);
	let met = first;
	if (e.condition2?.type) {
		const second = meetsCondition(c, o, i, e.condition2, ev);
		if (e.logique === "et") {
			if (first) m.met1 = 1;
			if (second) m.met2 = 1;
			met = !!(m.met1 && m.met2);
			if (met) m.met1 = m.met2 = 0;
		} else met = first || second;
	}
	if (!met) return false;
	const times = n(e.compte);
	if (times > 1) {
		m.count++;
		emit(c, {
			type: "trapCounted",
			side: i,
			count: Math.min(m.count, times),
			of: times
		});
		if (m.count < times) return false;
		m.count = 0;
	}
	const later = n(e.retard);
	if (later > 0) {
		if (m.dueAt < 0) {
			m.dueAt = c.turnNow + later;
			emit(c, {
				type: "trapPrimed",
				side: i,
				turns: later
			});
		}
		return false;
	}
	return true;
}
function trapModesAtTurn(c, turn) {
	c.sides.forEach((o, who) => {
		if (o.hp <= 0) return;
		const e = effetOf(c, o.trap);
		if (!o.trapActive || !e || !e.condition) return;
		const m = modeOf(o);
		const spent = o.trapTriggers >= (e.declenchements || 1);
		if (m.dueAt >= 0 && turn >= m.dueAt) {
			m.dueAt = -1;
			if (!spent) fireTrap(c, o, who);
			return;
		}
		const rearm = n(e.rearme);
		if (!rearm || !spent) return;
		if (m.exhaustedAt < 0) m.exhaustedAt = turn;
		else if (turn - m.exhaustedAt >= rearm) {
			m.exhaustedAt = -1;
			o.trapTriggers = 0;
			o.trapBlocked = 0;
			emit(c, {
				type: "trapRearmed",
				side: who
			});
		}
	});
}
function trapChains(c, o, e) {
	if (o.hp <= 0) return;
	if (e.enchaine === "ultime" && o.ultimates.some((slot) => slot.effect && slot.effect.type)) {
		o.ultimates.forEach((slot) => slot.triggered = 1);
		emit(c, {
			type: "trapChained",
			side: id(c, o),
			to: "ultime"
		});
	} else if (e.enchaine === "magie" && o.magicActive && !o.magicStolen) {
		const magic = effetOf(c, o.magic);
		if (!magic) return;
		emit(c, {
			type: "trapChained",
			side: id(c, o),
			to: "magie"
		});
		const previous = c.source;
		c.source = "magie";
		applyEffect(c, magic, o, opponent(c, o), true);
		c.source = previous;
	}
}
const usesTrapModes = (e) => !!e && !!e.condition && (!!e.condition2?.type || raw(e.compte) > 1 || raw(e.retard) > 0 || raw(e.rearme) > 0 || !!e.enchaine);

//#endregion
//#region ../../packages/engine/src/mechanics/triggers.ts
const fact = (kind) => (e) => ({
	kind,
	who: e.side
});
const TRIGGER_FACT = {
	combatStarted: null,
	turnStarted: (e) => ({
		kind: "turn",
		who: e.side,
		turn: e.turn
	}),
	overtimeStarted: null,
	fighterEntered: fact("enter"),
	fighterExhausted: null,
	combatEnded: null,
	magicRevealed: null,
	magicCancelled: fact("magicLost"),
	magicBack: null,
	magicDestroyed: fact("magicLost"),
	trapFired: fact("trap"),
	trapNullified: null,
	trapDestroyed: fact("trapLost"),
	trapRearmed: null,
	ultimateTriggered: fact("ultimate"),
	ultimateCopied: null,
	ultimateAlreadyHeld: null,
	noUltimateToCopy: null,
	ultimateStolen: null,
	noUltimateToSteal: null,
	ultimateReset: null,
	theftScheduled: null,
	magicStolen: (e) => ({
		kind: "magicLost",
		who: e.from
	}),
	trapStolen: (e) => ({
		kind: "trapLost",
		who: e.from
	}),
	magicReturned: null,
	trapReturned: null,
	equipped: null,
	unknownEffect: null,
	randomEffectDrawn: null,
	cannotAttack: (e) => e.reason === "stunned" || e.reason === "frozen" || e.reason === "glaciation" ? {
		kind: "cancel",
		who: e.side
	} : null,
	attackCancelled: (e) => [{
		kind: "block",
		who: e.defender
	}, {
		kind: "cancel",
		who: e.side
	}],
	attacked: fact("attack"),
	extraStrike: null,
	strike: null,
	dodged: fact("dodge"),
	damageReduced: fact("block"),
	nextAttackCancelled: null,
	nextAttackBlocked: null,
	attackBlocked: (e) => ({
		kind: "block",
		who: e.defender
	}),
	blockRiposte: null,
	damageDoubled: null,
	counterPrepared: null,
	damaged: (e) => e.amount > 0 && e.cause !== "poison" && e.cause !== "burn" && e.cause !== "bleed" && e.cause !== "storm" ? {
		kind: "hit",
		who: e.side,
		amount: e.amount
	} : null,
	healed: fact("heal"),
	deathAvoided: fact("avoidDeath"),
	avoidDeathBroken: null,
	avoidDeathGranted: null,
	reviveGranted: null,
	shattered: null,
	revived: fact("revive"),
	reviveDenied: null,
	statChanged: (e) => e.delta < 0 ? {
		kind: e.stat === "atq" ? "atqDown" : "maxDown",
		who: e.side
	} : e.delta > 0 && e.stat === "atq" ? {
		kind: "atqUp",
		who: e.side
	} : null,
	dodgeChanged: null,
	statsSwapped: null,
	attackAndHpSwapped: null,
	statusEnded: null,
	statusDispelled: null,
	purified: (e) => e.removedSomething ? {
		kind: "purify",
		who: e.side
	} : null,
	rageStarted: fact("rage"),
	regenStarted: null,
	regenEnded: null,
	curseApplied: fact("status"),
	bleedApplied: fact("status"),
	dotApplied: fact("status"),
	fatigueApplied: fact("status"),
	frozen: fact("status"),
	frostShattered: null,
	thawed: null,
	fireExtinguished: null,
	knellLaid: fact("status"),
	knellRose: null,
	knellReceded: null,
	knelled: null,
	fractured: fact("status"),
	rooted: fact("status"),
	rootEnded: null,
	ultimateHeld: null,
	contaminated: fact("status"),
	vaporized: null,
	layerGained: null,
	shieldRaised: null,
	shieldAbsorbed: null,
	chargeGained: null,
	seismicStrike: null,
	criticalHit: fact("crit"),
	updraft: null,
	updraftEnded: null,
	bladesLaid: null,
	bladesStruck: null,
	lightningMarked: null,
	lightningStruck: null,
	lightningBounced: null,
	lightningFaded: null,
	blazeStarted: null,
	blazeEnded: null,
	furyGiven: null,
	furyChanged: null,
	leechGiven: null,
	leechEnded: null,
	poisonLeeched: null,
	venomInjected: null,
	overloaded: null,
	forged: fact("forge"),
	threadsLaid: (e) => ({
		kind: "threads",
		who: e.side,
		n: e.threads
	}),
	controlTaken: fact("control"),
	puppeteerPaid: null,
	controlEnded: null,
	forgeIdle: null,
	livingWeaponImmune: null,
	livingWeaponBurned: null,
	reconstructionFailed: null,
	scaled: null,
	stormStruck: null,
	terrainChanged: (e) => ({
		kind: "terrain",
		who: e.by ?? -1
	}),
	terrainActs: null,
	forgeCreated: null,
	overloadEnded: null,
	voltCharged: null,
	discharged: null,
	willBroken: null,
	embraceGiven: null,
	targetLocked: null,
	targetKept: null,
	weakened: fact("status"),
	solidified: null,
	solidBroken: null,
	stunned: fact("status"),
	stunResisted: null,
	stunBlockedBySolid: null,
	breathed: null,
	breathResisted: null,
	breathDodged: fact("dodge"),
	breathBlocked: fact("block"),
	missileFired: null,
	missileDodged: fact("dodge"),
	missileBlocked: fact("block"),
	detonated: fact("detonate"),
	statusExploded: null,
	detonationEmpty: null,
	detonationDampened: null,
	attackEffectGranted: null,
	executionPrepared: null,
	markReceived: null,
	marksLost: null,
	executed: null,
	swallowPrepared: null,
	swallowMarkReceived: null,
	swallowFailed: null,
	swallowed: null,
	statusesTransferred: null,
	statusesShared: null,
	distorted: null,
	gagged: fact("status"),
	gagSprung: null,
	summoned: null,
	summonRefused: null,
	summonActed: null,
	summonSkipped: null,
	summonAbsorbed: null,
	summonHurt: null,
	summonStatus: null,
	summonLightning: null,
	itemWorn: null,
	transformed: null,
	itemAbsorbed: null,
	equipmentAbsorbed: null,
	equipmentBroken: null,
	equipmentStolen: null,
	equipmentForged: null,
	summonEnded: null,
	summonSacrificed: null,
	charmed: fact("status"),
	charmResisted: null,
	charmBroken: null,
	charmHeld: null,
	skinGained: null,
	skinContact: null,
	skinEnded: null,
	statusLostToSwallower: null,
	spatOut: null,
	digestionStarted: null,
	transcendenceArmed: null,
	transcendenceLost: null,
	transcended: null,
	programmed: null,
	stunnedCannot: null,
	programmingActivated: null,
	programmedPassivesAwake: null,
	programmedUltimateInstalled: null,
	programmedUltimate: fact("ultimate"),
	headshot: fact("crit"),
	targeted: null,
	targetMissed: null,
	targetEnded: null,
	mistRaised: null,
	mistMissed: null,
	mistBlocked: null,
	mistReturned: null,
	mistFaded: null,
	parasiteLinked: fact("status"),
	parasiteFed: null,
	parasiteEnded: null,
	mutated: (e) => e.level >= 3 ? {
		kind: "mutation",
		who: e.side
	} : null,
	moltStarted: fact("molt"),
	molted: null,
	defenseChanged: null,
	reductionGranted: null,
	reductionEnded: null,
	magicDelayed: null,
	magicActivated: null,
	magicExpired: fact("magicEnd"),
	stolenMagicDelayed: null,
	stolenMagicActivated: (e) => ({
		kind: "magicAct",
		who: e.side
	}),
	trapCounted: null,
	trapPrimed: null,
	trapChained: null,
	gaugeFilled: null,
	ultimatePhase: null,
	ultimateDesperate: null,
	ultimateCountered: fact("ultimate"),
	magicWaiting: null,
	magicDormant: (e) => ({
		kind: "magicEnd",
		who: e.side
	}),
	magicSacrifice: null,
	magicTwist: null,
	magicPulse: (e) => ({
		kind: "magicAct",
		who: e.side
	}),
	magicScaled: null,
	magicPhase: (e) => ({
		kind: "magicAct",
		who: e.side
	}),
	magicUnstable: null,
	magicLocked: null,
	magicFollows: null,
	magicMirrored: null
};
function triggerFacts(e) {
	const classify = TRIGGER_FACT[e.type];
	const f = classify ? classify(e) : null;
	return !f ? [] : Array.isArray(f) ? f : [f];
}
const FACT_CONDITIONS = /* @__PURE__ */ new Set([
	"proprio_statut",
	"adv_statut",
	"proprio_esquive",
	"adv_esquive",
	"proprio_attaque",
	"proprio_coup_fort",
	"adv_piege",
	"tour_n",
	"proprio_bloque",
	"proprio_ultime",
	...NEW_TRAP_CONDITIONS
]);
const conditionsOf = (card) => {
	const e = card.effet;
	if (!e) return [];
	return [
		e.condition?.type,
		e.condition2?.type,
		e.mdecl?.type
	].filter((t) => typeof t === "string");
};
function triggersOf(decks) {
	const cards = decks.flatMap((deck) => deck || []).filter(Boolean);
	const traps = cards.some((card) => conditionsOf(card).some((t) => FACT_CONDITIONS.has(t)) || card.type === "piege" && usesTrapModes(card.effet) || card.type === "magie" && usesMagicModes(card.effet));
	const ultimates = cards.some((card) => card.ultime && (card.ultime.udecl || card.ultime.jauge));
	return {
		any: traps || !!ultimates,
		traps
	};
}
const NEGATIVE = /* @__PURE__ */ new Set([
	"poison",
	"brulure",
	"saignement",
	"fatigue",
	"fracture",
	"glas",
	"malediction",
	"gel",
	"etourdi",
	"contamination",
	"faiblesse",
	"foudre",
	"enracinement",
	"gag"
]);
const LEVELED = /* @__PURE__ */ new Set([
	"poison",
	"brulure",
	"saignement",
	"fatigue",
	"fracture",
	"glas",
	"gel",
	"foudre"
]);
const negativeStatuses = (s) => statusBadges(s).filter((b) => NEGATIVE.has(b.key)).length;
const highestStatusLevel = (s) => statusBadges(s).reduce((m, b) => LEVELED.has(b.key) && b.n > m ? b.n : m, 0);
function meets(c, i, udecl, x, f) {
	const me = f.who === i;
	const opponentOf = f.who === 1 - i;
	const s = c.sides[i];
	const o = c.sides[1 - i];
	return !!{
		coups_recus: f.kind === "attack" && opponentOf && o.attacks % x === 0,
		attaques: f.kind === "attack" && me && s.attacks % x === 0,
		son_piege: f.kind === "trap" && me,
		piege_adv: f.kind === "trap" && opponentOf,
		adv_ultime: f.kind === "ultimate" && opponentOf,
		statut: f.kind === "status" && me,
		esquive: f.kind === "dodge" && me,
		soigne: f.kind === "heal" && me,
		coup_fort: f.kind === "hit" && me && f.amount >= x,
		bloque: f.kind === "block" && me,
		adv_soigne: f.kind === "heal" && opponentOf,
		adv_statut: f.kind === "status" && opponentOf,
		adv_esquive: f.kind === "dodge" && opponentOf,
		adv_bloque: f.kind === "block" && opponentOf,
		inflige_coup_fort: f.kind === "hit" && opponentOf && f.amount >= x,
		purifie: f.kind === "purify" && me,
		adv_purifie: f.kind === "purify" && opponentOf,
		evite_mort: f.kind === "avoidDeath" && me,
		adv_evite_mort: f.kind === "avoidDeath" && opponentOf,
		reanime: f.kind === "revive" && me,
		adv_reanime: f.kind === "revive" && opponentOf,
		atq_baisse: f.kind === "atqDown" && me,
		adv_atq_baisse: f.kind === "atqDown" && opponentOf,
		pvmax_baisse: f.kind === "maxDown" && me,
		tour_n: f.kind === "turn" && f.turn === x,
		statuts: f.kind === "status" && me && negativeStatuses(s) >= x,
		critique: f.kind === "crit" && me,
		critique_recu: f.kind === "crit" && opponentOf,
		adv_magie: f.kind === "magicAct" && opponentOf,
		allie_tombe: f.kind === "enter" && me,
		fils: f.kind === "threads" && me && f.n >= x,
		se_forge: f.kind === "forge" && me,
		serie: f.kind === "attack" && me && s.status.hitStreak >= x,
		piege_perdu: f.kind === "trapLost" && me,
		adv_magie_fin: (f.kind === "magicEnd" || f.kind === "magicLost") && opponentOf,
		mue: f.kind === "molt" && me,
		rage: f.kind === "rage" && me,
		mutation: f.kind === "mutation" && me
	}[udecl];
}
const triggerWatchState = () => ({
	hitStreak: 0,
	lastHitTurn: 0
});
function keep(c, f) {
	if (f.kind === "turn") c.turnNow = f.turn;
	const s = c.sides[f.who];
	if (f.kind === "attack" && s) s.status.hitStreak++;
	if (f.kind === "hit") {
		f.first = c.hitsSeen === 0;
		c.hitsSeen++;
		if (s) {
			s.status.hitStreak = 0;
			s.status.lastHitTurn = s.status.turnsPlayed;
		}
	}
}
function noticeTrigger(c, e) {
	for (const f of triggerFacts(e)) noticeFact(c, f);
}
function noticeFact(c, f) {
	if (!c.triggers.any) return;
	keep(c, f);
	c.sides.forEach((s, i) => s.ultimates.forEach((slot) => {
		const u = slot.effect;
		if (!u) return;
		if (u.jauge) fillGauge(c, s, slot, f);
		if (!u.udecl) return;
		const x = Math.max(1, parseInt(String(u.udx), 10) || 1);
		const first = meets(c, i, u.udecl, x, f);
		if (!u.udecl2) {
			if (first) slot.triggered = 1;
			return;
		}
		const x2 = Math.max(1, parseInt(String(u.udx2), 10) || 1);
		const second = meets(c, i, u.udecl2, x2, f);
		bothConditions(slot, u.ulogique, first, second);
	}));
	if (!c.triggers.traps) return;
	if (f.kind === "trap") scan(c, {
		kind: "fact",
		fact: f
	});
	else c.pendingEffects.push(() => scan(c, {
		kind: "fact",
		fact: f
	}));
}

//#endregion
//#region ../../packages/engine/src/combat/traps.ts
const count = (v) => Math.max(1, parseInt(String(v), 10) || 1);
function meetsCondition(c, o, i, condition, ev) {
	const x = opponent(c, o);
	const ia = 1 - i;
	const f = ev.kind === "fact" ? ev.fact : void 0;
	return !!{
		adv_attaque: ev.kind === "attack" && ev.by === ia && x.attacks > 0 && x.attacks % Math.max(1, parseInt(String(condition.coups), 10) || 1) === 0,
		adv_ultime: ev.kind === "ultimate" && ev.by === ia,
		proprio_pv_sous: ev.kind === "hp" && o.hp > 0 && o.hp / o.maxHp * 100 < raw(condition.seuilpv),
		adv_pv_bas: ev.kind === "hp" && x.hp > 0 && x.hp / x.maxHp * 100 < raw(condition.seuilpv),
		adv_soigne: ev.kind === "heal" && ev.who === ia,
		proprio_soigne: ev.kind === "heal" && ev.who === i,
		proprio_meurt: ev.kind === "death" && ev.who === i,
		proprio_statut: f?.kind === "status" && f.who === i,
		adv_statut: f?.kind === "status" && f.who === ia,
		proprio_esquive: f?.kind === "dodge" && f.who === i,
		adv_esquive: f?.kind === "dodge" && f.who === ia,
		proprio_attaque: f?.kind === "attack" && f.who === i && o.attacks > 0 && o.attacks % Math.max(1, parseInt(String(condition.coups), 10) || 1) === 0,
		proprio_coup_fort: f?.kind === "hit" && f.who === i && f.amount >= Math.max(1, parseInt(String(condition.seuildeg), 10) || 1),
		adv_piege: f?.kind === "trap" && f.who === ia,
		tour_n: f?.kind === "turn" && f.turn === Math.max(1, parseInt(String(condition.ntour), 10) || 1),
		proprio_bloque: f?.kind === "block" && f.who === i,
		proprio_ultime: f?.kind === "ultimate" && f.who === i,
		adv_magie: f?.kind === "magicAct" && f.who === ia,
		adv_critique: f?.kind === "crit" && f.who === ia,
		adv_bloque: f?.kind === "block" && f.who === ia,
		proprio_annule: f?.kind === "cancel" && f.who === i,
		adv_survit: (f?.kind === "revive" || f?.kind === "avoidDeath") && f.who === ia,
		adv_purifie: f?.kind === "purify" && f.who === ia,
		proprio_statuts: f?.kind === "status" && f.who === i && negativeStatuses(o) >= count(condition.nb),
		adv_statuts: f?.kind === "status" && f.who === ia && negativeStatuses(x) >= count(condition.nb),
		proprio_statut_max: f?.kind === "status" && f.who === i && highestStatusLevel(o) >= 3,
		adv_atq_hausse: f?.kind === "atqUp" && f.who === ia,
		proprio_fils: f?.kind === "threads" && f.who === i && f.n >= count(condition.nb),
		adv_forge: f?.kind === "forge" && f.who === ia,
		adv_entree: f?.kind === "enter" && f.who === ia,
		proprio_pv_sur: f?.kind === "heal" && f.who === i && o.hp > 0 && o.hp / o.maxHp * 100 >= (raw(condition.seuilpv) || 50),
		adv_rate: f?.kind === "dodge" && f.who === i || f?.kind === "cancel" && f.who === ia,
		proprio_affaibli: (f?.kind === "atqDown" || f?.kind === "maxDown") && f.who === i,
		terrain_change: f?.kind === "terrain",
		adv_controle: f?.kind === "control" && f.who === ia,
		proprio_detone: f?.kind === "detonate" && f.who === i,
		proprio_magie_perdue: f?.kind === "magicLost" && f.who === i,
		premier_coup: f?.kind === "hit" && !!f.first
	}[condition.type];
}
function scan(c, ev) {
	if (ev.kind === "fact" && ev.fact.kind === "turn") trapModesAtTurn(c, ev.fact.turn);
	c.sides.forEach((o, i) => {
		magicConditionMet(c, o, i, ev);
		const e = effetOf(c, o.trap);
		if (!o.trapActive || !e || !e.condition || o.trapTriggers >= (e.declenchements || 1)) return;
		if (ev.kind === "death") {
			const avoidsDeath = e.effet && (e.effet.type === "mort_evitee" || (e.effet.briques || []).some((b) => b.type === "mort_evitee"));
			if (ev.only && !avoidsDeath) return;
			if (ev.skip && avoidsDeath) return;
		}
		if (!trapConditionMet(c, o, i, e, ev)) return;
		fireTrap(c, o, i);
	});
}
function fireTrap(c, o, i) {
	const e = effetOf(c, o.trap);
	if (!e) return;
	const condition = e.condition;
	const x = opponent(c, o);
	if (c.trapChainDepth >= 3) return;
	if (x.status.trapImmunityTurns > 0) {
		o.trapTriggers++;
		const left = o.trapTriggers < (e.declenchements || 1);
		o.trapBlocked = left ? 1 : 0;
		emit(c, {
			type: "trapNullified",
			side: i,
			target: c.sides.indexOf(x),
			exhausted: !left
		});
		return;
	}
	o.trapTriggers++;
	const card = o.trap;
	const holds = () => !!o.trapActive && o.trap === card;
	c.trapChainDepth++;
	const previousSource = c.source;
	try {
		emit(c, {
			type: "trapFired",
			side: i
		});
		if (condition.type === "proprio_meurt") c.reviving = 1;
		c.source = "piege";
		const bricks = e.effet && e.effet.briques ? e.effet.briques : [e.effet];
		for (const b of bricks) {
			if (!holds()) break;
			applyEffect(c, b, o, x);
		}
		if (holds()) trapChains(c, o, e);
	} finally {
		c.trapChainDepth--;
		c.source = previousSource;
	}
	c.reviving = 0;
	c.sides.forEach((s) => s.cardActivated = 1);
}

//#endregion
//#region ../../packages/engine/src/mechanics/avoid-death.ts
const avoidDeathState = (passives) => ({
	avoidDeathCharges: passives.some((p) => p.type === "evite_mort") ? 1 : 0,
	magicAvoidDeathUsed: 0
});
const has = (e, type) => !!e && (e.type === type || (e.briques || []).some((b) => b.type === type));
function breakAvoidDeath(c, dst) {
	const magic = !!dst.magicActive && !dst.status.magicAvoidDeathUsed && has(effetOf(c, dst.magic), "mort_evitee");
	const t = effetOf(c, dst.trap);
	const trap = !!dst.trapActive && !!t && t.condition?.type === "proprio_meurt" && dst.trapTriggers < (t.declenchements || 1) && has(t.effet, "mort_evitee");
	if (!magic && !trap && dst.status.avoidDeathCharges <= 0) return;
	if (magic) dst.status.magicAvoidDeathUsed = 1;
	dst.status.avoidDeathCharges = 0;
	emit(c, {
		type: "avoidDeathBroken",
		side: id(c, dst)
	});
	if (trap) {
		dst.trapActive = 0;
		emit(c, {
			type: "trapDestroyed",
			side: id(c, dst),
			by: "execution"
		});
	}
}
function avoidDeath(c, dst) {
	const magicEffect = dst.magicActive && effetOf(c, dst.magic) || null;
	const avoid = magicEffect ? magicEffect.type === "mort_evitee" ? magicEffect : (magicEffect.briques || []).find((b) => b.type === "mort_evitee") || null : null;
	if (avoid && !dst.status.magicAvoidDeathUsed && (avoid.cond === "aucune" || (avoid.cond === "pv_max" ? dst.maxHp >= (avoid.seuil || 0) : dst.damageDealt >= (avoid.seuil || 0)))) {
		dst.status.magicAvoidDeathUsed = 1;
		return () => {
			emit(c, {
				type: "deathAvoided",
				side: id(c, dst),
				source: "magic"
			});
			purify(c, dst);
		};
	}
	if (dst.status.avoidDeathCharges > 0) {
		dst.status.avoidDeathCharges--;
		return () => {
			emit(c, {
				type: "deathAvoided",
				side: id(c, dst),
				source: "passive"
			});
			purify(c, dst);
		};
	}
	const captured = hold(c, () => scan(c, {
		kind: "death",
		who: id(c, dst),
		only: 1
	}));
	if (dst.hp <= 0) return () => releaseNow(c, captured);
	if (dst.status.avoidDeathCharges > 0) {
		dst.status.avoidDeathCharges--;
		return () => {
			releaseNow(c, captured);
			emit(c, {
				type: "deathAvoided",
				side: id(c, dst),
				source: "trap"
			});
			purify(c, dst);
		};
	}
	releaseAsTheyWere(c, captured);
	return null;
}
function avoidDeathEffect({ c, o, fromMagic }) {
	if (fromMagic || o.hp <= 0) return;
	o.status.avoidDeathCharges = (o.status.avoidDeathCharges || 0) + 1;
	emit(c, {
		type: "avoidDeathGranted",
		side: id(c, o)
	});
}
const effects$3 = { mort_evitee: { run: avoidDeathEffect } };

//#endregion
//#region ../../packages/engine/src/combat/damage.ts
function heal(c, s, n) {
	if (s.hp <= 0) return;
	const reduction = healReduction(c, s);
	if (reduction) n = round(n * (100 - reduction) / 100);
	const parts = sharedParts(c, s, n);
	n = Math.min(n - parts.reduce((q, z) => q + z.amount, 0), s.maxHp - s.hp);
	if (n > 0) {
		s.hp += n;
		emit(c, {
			type: "healed",
			side: id(c, s),
			amount: n,
			revive: !!c.reviving
		});
		furyOnHeal(c, s);
		scan(c, {
			kind: "heal",
			who: id(c, s)
		});
	}
	shareHeal(c, s, parts, heal);
}
function damage(c, src, dst, n) {
	n = Math.max(0, round(weakened(dst, n)));
	if (dst.hp <= 0) return 0;
	let after = null;
	let trapRevive = null;
	if (n >= dst.hp) {
		const transform = transformOnLethal(c, dst);
		if (transform) {
			after = transform;
			n = dst.hp - 1;
		} else if (!c.executing && !c.knelling) {
			const before = dst.hp;
			dst.hp = 1;
			after = avoidDeath(c, dst);
			if (dst.hp <= 0) {
				src.damageDealt += before - 1;
				if (after) c.pendingEffects.push(after);
				return before - 1;
			}
			dst.hp = before;
			if (after) n = dst.hp - 1;
		} else if (c.executing) breakAvoidDeath(c, dst);
		if (!after) trapRevive = reviveTrapOnLethal(c, dst);
	}
	const lethal = n >= dst.hp;
	dst.hp = Math.max(0, dst.hp - n);
	if (n > 0) furyOnLoss(c, dst);
	src.damageDealt += n;
	if (lethal) reviveOnLethal(c, dst, trapRevive);
	if (after) c.pendingEffects.push(after);
	if (dst.status.knell && !c.knelling && dst.hp > 0) c.pendingEffects.push(() => knellCheck(c, dst));
	c.pendingEffects.push(() => scan(c, { kind: "hp" }));
	return n;
}

//#endregion
//#region ../../packages/engine/src/mechanics/summon.ts
const SUMMON_HARD_CAP = 5;
const LARVA_CAP = 3;
const CREATURE_STATUSES = [
	"brulure",
	"poison",
	"saignement",
	"gel",
	"malediction",
	"fatigue",
	"fracture",
	"glas",
	"charme",
	"etourdir"
];
const isCreatureStatus = (k) => CREATURE_STATUSES.includes(k);
const summonState = () => ({
	summons: [],
	summonBoost: 0,
	summonTurns: 0,
	summonRespawns: []
});
const say = (c, ev) => emit(c, ev);
const KINDS = {
	offensif: "offensive",
	protecteur: "protector",
	soutien: "support",
	larve: "larva",
	provocateur: "taunt"
};
const kindOf = (e) => KINDS[String(e.sorte || "")] || "offensive";
const turnsOf$1 = (e) => Math.max(1, parseInt(String(e.tours), 10) || 3);
const isGuard = (z) => z.kind === "protector" || z.kind === "taunt";
const poolOf = (z) => z.hpMax > 0 ? z.hp : z.power;
const capOf = (kind, e) => {
	const asked = parseInt(String(e.nbmax), 10);
	return Math.min(5, asked > 0 ? asked : kind === "larva" ? 3 : 1);
};
const end = (c, s, z, reason) => {
	if (!s.status.summons.includes(z)) return;
	s.status.summons = s.status.summons.filter((y) => y !== z);
	say(c, {
		type: "summonEnded",
		side: id(c, s),
		uid: z.uid,
		reason
	});
	const delay = z.fromPassive && reason !== "sacrificed" ? countOf(passiveOf(s)?.relance) : 0;
	if (delay > 0) s.status.summonRespawns.push(delay);
};
const countOf = (v) => Math.max(0, parseInt(String(v), 10) || 0);
const passiveOf = (s) => s.passives.find((q) => q.type === "invocation");
function summon(c, s, e, fromPassive = false) {
	if (s.hp <= 0) return;
	const kind = kindOf(e);
	const same = s.status.summons.filter((z) => z.kind === kind);
	const hpMax = countOf(e.cpv) || (kind === "taunt" ? 30 : 0);
	const permanent = hpMax > 0 && !countOf(e.tours);
	const turns = permanent ? 0 : turnsOf$1(e);
	if (same.length >= capOf(kind, e)) {
		if (kind === "larva" && same[0]) {
			if (!same[0].permanent) same[0].turns = Math.max(same[0].turns, turns);
			return;
		}
		say(c, {
			type: "summonRefused",
			side: id(c, s),
			kind
		});
		return;
	}
	const power = Math.max(0, +(e.val || 0) || defaultPower(kind));
	const z = {
		uid: ++c.uidSeq,
		kind,
		name: e.nom && e.nom !== "pictogramme" ? String(e.nom) : kind,
		power: kind === "protector" && hpMax > 0 ? hpMax : power,
		turns,
		permanent,
		atq: countOf(e.catq) || (kind === "taunt" ? 0 : power),
		hp: hpMax,
		hpMax,
		statuses: [],
		charged: false,
		born: c.round,
		fromPassive
	};
	s.status.summons.push(z);
	say(c, {
		type: "summoned",
		side: id(c, s),
		uid: z.uid,
		kind,
		name: z.name,
		power: z.power,
		turns,
		atq: z.atq,
		hp: z.hpMax
	});
}
function defaultPower(kind) {
	return kind === "offensive" ? 8 : kind === "protector" ? 25 : kind === "support" ? 5 : kind === "taunt" ? 0 : 3;
}
function summonPassives(c, order) {
	order.forEach((s) => {
		const p = passiveOf(s);
		if (!p) return;
		const n = Math.max(1, countOf(p.nb));
		for (let i = 0; i < n; i++) summon(c, s, p, true);
	});
}
function summonEffect({ e, o, c }) {
	summon(c, o, e);
}
function passiveAtStart(c, s) {
	const p = passiveOf(s);
	if (!p || s.hp <= 0) return;
	const every = countOf(p.chaque);
	s.status.summonTurns++;
	if (every > 0 && s.status.summonTurns % every === 0) summon(c, s, p, true);
	if (!s.status.summonRespawns.length) return;
	const due = s.status.summonRespawns.map((t) => t - 1);
	s.status.summonRespawns = due.filter((t) => t > 0);
	for (const t of due) if (t <= 0) summon(c, s, p, true);
}
function summonsAtStart(c, s) {
	passiveAtStart(c, s);
	if (!s.status.summons.length) return void 0;
	const foe = opponent(c, s);
	const frozen = s.status.frosts.length > 0;
	const stunned = false;
	for (const z of [...s.status.summons]) {
		creatureTicks(c, s, z);
		if (!s.status.summons.includes(z)) continue;
		if (z.born >= c.round) continue;
		if (z.statuses.some((t) => t.kind === "gel" || t.kind === "etourdir")) {
			say(c, {
				type: "summonSkipped",
				side: id(c, s),
				uid: z.uid,
				reason: "frost"
			});
			continue;
		}
		if (z.kind === "protector") continue;
		if (z.kind === "taunt" && z.atq <= 0) continue;
		if (frozen || stunned) {
			say(c, {
				type: "summonSkipped",
				side: id(c, s),
				uid: z.uid,
				reason: frozen ? "frost" : "stun"
			});
			continue;
		}
		if (z.kind === "support") {
			say(c, {
				type: "summonActed",
				side: id(c, s),
				uid: z.uid,
				kind: z.kind,
				amount: z.power
			});
			heal(c, s, z.power);
		} else {
			const hit = creatureAtq(c, s, z);
			if (!s.status.summons.includes(z)) continue;
			const taunt = foe.status.summons.find((y) => y.kind === "taunt");
			if (taunt) {
				say(c, {
					type: "summonActed",
					side: id(c, s),
					uid: z.uid,
					kind: z.kind,
					amount: hit
				});
				hurt(c, foe, taunt, hit);
			} else if (foe.hp > 0) creatureStrike(c, s, z, foe, hit);
		}
	}
	if (s.hp <= 0) return "stop";
}
function summonGuardStrike(c, { d }, st) {
	if (st.n <= 0) return void 0;
	const z = d.status.summons.find((y) => y.kind === "taunt" && poolOf(y) > 0) ?? d.status.summons.find((y) => y.kind === "protector" && poolOf(y) > 0);
	if (!z) return void 0;
	st.n -= guard(c, d, z, st.n);
	if (st.n <= 0) {
		st.blocked = true;
		if (d.status.summons.includes(z)) st.guardUid = z.uid;
	}
}
function lightningOnCreature(c, s, z) {
	if (z.charged) {
		say(c, {
			type: "summonLightning",
			side: id(c, s),
			uid: z.uid,
			result: "killed"
		});
		end(c, s, z, "killed");
		return;
	}
	z.charged = true;
	say(c, {
		type: "summonLightning",
		side: id(c, s),
		uid: z.uid,
		result: "charged"
	});
}
function layOnCreature(c, s, z, kind, level, turns) {
	if (!s.status.summons.includes(z)) return;
	const had = z.statuses.find((t) => t.kind === kind);
	const lvl = Math.min(3, Math.max(1, level));
	const t = Math.max(1, turns);
	if (had) {
		had.level = Math.min(3, had.level + lvl);
		had.turns = Math.max(had.turns, t);
	} else z.statuses.push({
		kind,
		level: lvl,
		turns: t
	});
	const now = had ?? z.statuses[z.statuses.length - 1];
	say(c, {
		type: "summonStatus",
		side: id(c, s),
		uid: z.uid,
		status: kind,
		level: now.level,
		turns: now.turns
	});
}
const levelOfSource = (q) => Math.min(3, Math.max(1, parseInt(String(q.niveau), 10) || 1));
const turnsOfSource = (q) => Math.max(1, parseInt(String(q.tours), 10) || 1);
function laySource(c, s, z, q) {
	const kind = q.type === "etourdir" ? "etourdir" : q.type;
	if (isCreatureStatus(kind)) layOnCreature(c, s, z, kind, levelOfSource(q), turnsOfSource(q));
}
function guardStatuses(c, { a, d }, st) {
	const z = d.status.summons.find((y) => y.uid === st.guardUid);
	if (!z) return void 0;
	for (const g of attackSources(a, (q) => isCreatureStatus(q.type) || q.type === "etourdir")) {
		const first = g[0];
		const q = g.length === 1 ? roll(c, first.chance ?? 100) ? first : void 0 : mergedSource(c, g, 0);
		if (q) laySource(c, d, z, q);
		if (!d.status.summons.includes(z)) break;
	}
}
function creatureTicks(c, s, z) {
	const base = z.hpMax > 0 ? z.hpMax : 1;
	for (const t of [...z.statuses]) {
		if (!s.status.summons.includes(z)) return;
		const n = t.kind === "poison" ? at(c.levels.poison, t.level) : t.kind === "brulure" ? Math.max(1, round(base * at(c.levels.brulure, t.level) / 100)) : t.kind === "saignement" ? Math.max(1, round(base * at(c.levels.saignement, t.level) / 100)) : t.kind === "glas" ? Math.max(1, round(base * at(c.levels.glas, t.level) / 100)) : 0;
		if (n > 0) hurt(c, s, z, n);
	}
}
function creatureAtq(c, s, z) {
	let n = z.hpMax > 0 ? z.atq : z.power;
	for (const t of z.statuses) {
		if (t.kind === "malediction") n -= c.levels.malediction * t.level;
		if (t.kind === "fatigue") n -= round(n * at(c.levels.fatigue, t.level) / 100);
	}
	n = Math.max(0, n);
	if (z.statuses.some((t) => t.kind === "charme")) n = round(n * c.random() * 65 / 100);
	const fracture = z.statuses.find((t) => t.kind === "fracture");
	if (fracture && roll(c, at(c.levels.fractureChance, fracture.level))) hurt(c, s, z, Math.max(1, round(n * at(c.levels.fractureAtq, fracture.level) / 100)));
	return n;
}
function creatureStrike(c, s, z, foe, hit) {
	const idd = id(c, foe);
	if (dodges(c, foe)) {
		emit(c, {
			type: "dodged",
			side: idd
		});
		say(c, {
			type: "summonActed",
			side: id(c, s),
			uid: z.uid,
			kind: z.kind,
			amount: 0
		});
		return;
	}
	let n = summonsShield(c, foe, hit);
	n = shieldShot(c, foe, n);
	for (const p of foe.passives.filter((q) => q.type === "reduc_degats")) if (n > 0 && roll(c, p.chance)) {
		emit(c, {
			type: "damageReduced",
			side: idd
		});
		n = Math.max(0, n - amount(p, n));
	}
	const dealt = n > 0 ? damage(c, s, foe, n) : 0;
	say(c, {
		type: "summonActed",
		side: id(c, s),
		uid: z.uid,
		kind: z.kind,
		amount: dealt
	});
	const back = reflectTotal(foe, dealt);
	if (back > 0) hurt(c, s, z, back);
	for (const g of skinGroups(foe)) {
		if (!s.status.summons.includes(z)) break;
		const first = g[0];
		const q = g.length === 1 ? roll(c, chanceOf(first)) ? first : void 0 : mergedSource(c, g, 100);
		if (!q) continue;
		const status = skinStatusOf(q);
		emit(c, {
			type: "skinContact",
			side: idd,
			attacker: id(c, s),
			status
		});
		if (isCreatureStatus(status)) layOnCreature(c, s, z, status, levelOfSource(q), turnsOfSource(q));
	}
}
function guard(c, s, z, n) {
	const taken = Math.min(poolOf(z), n);
	if (z.hpMax > 0) z.hp -= taken;
	else z.power -= taken;
	say(c, {
		type: "summonAbsorbed",
		side: id(c, s),
		uid: z.uid,
		amount: taken,
		left: poolOf(z)
	});
	if (poolOf(z) <= 0) end(c, s, z, z.hpMax > 0 ? "killed" : "spent");
	return taken;
}
function summonsShield(c, s, n) {
	if (n <= 0) return n;
	const z = s.status.summons.find((y) => y.kind === "protector" && poolOf(y) > 0);
	return z ? n - guard(c, s, z, n) : n;
}
function hurt(c, s, z, n, reason = "killed") {
	if (n <= 0 || !s.status.summons.includes(z)) return;
	if (z.hpMax <= 0) {
		if (z.kind === "protector") guard(c, s, z, n);
		else end(c, s, z, reason);
		return;
	}
	z.hp = Math.max(0, z.hp - n);
	if (z.kind === "protector") z.power = z.hp;
	say(c, {
		type: "summonHurt",
		side: id(c, s),
		uid: z.uid,
		amount: n,
		left: z.hp
	});
	if (z.hp <= 0) end(c, s, z, reason);
}
function hurtSummonsEffect({ c, e, x }) {
	const n = Math.max(0, +(e.val || 0) || 0);
	for (const z of [...x.status.summons]) hurt(c, x, z, n);
}
function killSummonEffect({ c, x }) {
	const list = x.status.summons;
	if (!list.length) return;
	const z = list.reduce((best, y) => poolOf(y) > poolOf(best) ? y : best, list[list.length - 1]);
	end(c, x, z, "killed");
}
function sacrificeEffect({ c, e, o }) {
	const z = o.status.summons[o.status.summons.length - 1];
	if (!z) return;
	const mode = e.sacrif === "puissance" || e.sacrif === "purge" ? e.sacrif : "soin";
	const n = Math.max(0, +(e.val || 0) || 0);
	end(c, o, z, "sacrificed");
	say(c, {
		type: "summonSacrificed",
		side: id(c, o),
		uid: z.uid,
		mode,
		amount: n
	});
	if (mode === "soin") heal(c, o, n);
	if (mode === "puissance") o.status.summonBoost += n;
}
function summonBoostStrike(_c, { a }, st) {
	if (!a.status.summonBoost || st.n <= 0) return void 0;
	st.n = Math.round(st.n * (100 + a.status.summonBoost) / 100);
	a.status.summonBoost = 0;
}
function summonsEnd(c, s) {
	for (const z of s.status.summons) z.statuses = z.statuses.filter((t) => --t.turns > 0);
	for (const z of [...s.status.summons]) {
		if (z.kind === "protector" || z.permanent) continue;
		if (z.born >= c.round) continue;
		if (--z.turns <= 0) end(c, s, z, "expired");
	}
}
function summonsBurned(c, s) {
	for (const z of s.status.summons.filter((y) => y.kind === "larva")) end(c, s, z, "burned");
}
function summonsBreath(c, s, n) {
	if (n <= 0) return n;
	for (const z of [...s.status.summons]) if (z.hpMax > 0 && !isGuard(z)) hurt(c, s, z, n, "breath");
	const larva = s.status.summons.find((y) => y.kind === "larva" && y.hpMax <= 0);
	if (larva) end(c, s, larva, "breath");
	const taunt = s.status.summons.find((y) => y.kind === "taunt" && y.hpMax > 0);
	if (taunt) hurt(c, s, taunt, n, "breath");
	const g = s.status.summons.find((y) => y.kind === "protector");
	if (!g) return n;
	const taken = Math.min(poolOf(g), n);
	if (g.hpMax > 0) g.hp -= taken;
	else g.power -= taken;
	if (g.kind === "protector" && g.hpMax > 0) g.power = g.hp;
	say(c, {
		type: "summonAbsorbed",
		side: id(c, s),
		uid: g.uid,
		amount: taken,
		left: poolOf(g)
	});
	if (poolOf(g) <= 0) end(c, s, g, "breath");
	return n - taken;
}
const effects$2 = {
	invocation: { run: summonEffect },
	sacrifice_invocation: {
		run: sacrificeEffect,
		withoutTarget: true
	},
	blesse_creatures: { run: hurtSummonsEffect },
	tue_creature: { run: killSummonEffect }
};

//#endregion
//#region ../../packages/engine/src/mechanics/dot.ts
const dotState = () => ({ dots: [] });
const isPoison = (kind) => kind === "poison";
const dotValue = (c, kind, level) => at(isPoison(kind) ? c.levels.poison : c.levels.brulure, level);
const dotAmount = (c, s, dot) => isPoison(dot.kind) ? dotValue(c, dot.kind, dot.level) : round(s.maxHp * dotValue(c, dot.kind, dot.level) / 100);
function damageOverTime(c, M, kind, level, turns) {
	if (livingWeaponTakes(c, M, isPoison(kind) ? "poison" : "burn")) return;
	if (mistTakes(c, M, isPoison(kind) ? "poison" : "burn", (t) => damageOverTime(c, t, kind, level, turns))) return;
	if (kind === "brûlure" && M.status.frosts.length) {
		thaw(c, M);
		const shock = round(M.maxHp * dotValue(c, kind, level) / 100);
		const n = damage(c, opponent(c, M), M, shock);
		emit(c, {
			type: "damaged",
			side: id(c, M),
			amount: n,
			cause: "thermalShock"
		});
		return;
	}
	turns += contaminationExtra(M);
	let current = M.status.dots.find((z) => z.kind === kind);
	const stacked = !!current;
	if (current) {
		current.level = addLevels(current.level, level);
		current.turns = Math.max(current.turns, turns);
	} else {
		current = {
			kind,
			level: addLevels(0, level),
			turns
		};
		M.status.dots.push(current);
	}
	emit(c, {
		type: "dotApplied",
		side: id(c, M),
		kind: isPoison(kind) ? "poison" : "burn",
		stacked,
		level: current.level,
		value: dotValue(c, kind, current.level),
		turns: current.turns
	});
	if (!isPoison(kind)) vaporize(c, M);
}
function tickDot(c, s, dot) {
	const n = damage(c, opponent(c, s), s, dotAmount(c, s, dot));
	emit(c, {
		type: "damaged",
		side: id(c, s),
		amount: n,
		cause: isPoison(dot.kind) ? "poison" : "burn"
	});
	if (!inPlay(c, s)) return;
	if (!isPoison(dot.kind) && n > 0 && s.hp > 0) calcinate(c, s, round(n * c.levels.calcination / 100));
	if (isPoison(dot.kind)) leechTick(c, s, dot, n);
	statusDamageMarks(c, s, isPoison(dot.kind) ? "poison" : "brulure");
	if (!s.status.dots.includes(dot) || s.hp <= 0) return;
	if (--dot.turns > 0) return;
	s.status.dots = s.status.dots.filter((z) => z !== dot);
	emit(c, {
		type: "statusEnded",
		side: id(c, s),
		status: isPoison(dot.kind) ? "poison" : "burn"
	});
}
function calcinate(c, s, n) {
	const lost = Math.min(n, s.maxHp - 1);
	if (lost <= 0) return;
	s.maxHp -= lost;
	s.hp = Math.min(s.hp, s.maxHp);
	emit(c, {
		type: "statChanged",
		side: id(c, s),
		stat: "max",
		delta: -lost,
		cause: "calcination"
	});
}
function dotTicks(c, s) {
	for (const dot of s.status.dots.slice()) {
		if (s.hp <= 0 || !inPlay(c, s) || over(c)) return "stop";
		if (!s.status.dots.includes(dot)) continue;
		tickDot(c, s, dot);
	}
}
const turnsOf = (e) => +e.tours || 1;
function poisonEffect({ c, e, statusTarget }) {
	damageOverTime(c, statusTarget(), "poison", levelOf$1("poison", e), turnsOf(e));
}
function burnEffect({ c, e, statusTarget }) {
	const t = statusTarget();
	damageOverTime(c, t, "brûlure", levelOf$1("brulure", e), turnsOf(e));
	summonsBurned(c, t);
}
function burnOnHit(c, q, d) {
	if (!roll(c, q.chance)) return;
	damageOverTime(c, d, "brûlure", levelOf$1("brulure", q), turnsOf(q));
	summonsBurned(c, d);
}
function poisonOnHit(c, q, d) {
	if (roll(c, q.chance)) damageOverTime(c, d, "poison", levelOf$1("poison", q), turnsOf(q));
}
const effects$1 = {
	poison_effet: {
		run: poisonEffect,
		undoesStatuses: "target"
	},
	brulure_effet: {
		run: burnEffect,
		undoesStatuses: "target"
	}
};

//#endregion
//#region ../../packages/engine/src/mechanics/blaze.ts
const BLAZE_TURNS = 2;
const BLAZE_BURN = {
	type: "brulure",
	chance: 100,
	niveau: 1,
	tours: 2
};
const blazeState = () => ({ blaze: null });
const blazeBonus = (c, a) => a.status.blaze ? Math.max(0, round(a.atq * c.levels.embrasementAtq / 100)) : 0;
function putOutBlaze(c, s, by) {
	const b = s.status.blaze;
	if (!b) return false;
	s.status.blaze = null;
	s.status.attackEffects = s.status.attackEffects.filter((q) => q !== b.burn);
	emit(c, {
		type: "blazeEnded",
		side: id(c, s),
		by
	});
	return true;
}
function blazeEffect({ c, o, onUndo }) {
	if (o.hp <= 0) return;
	const running = o.status.blaze;
	if (running) running.turns = 2;
	else {
		const burn = { ...BLAZE_BURN };
		o.status.blaze = {
			turns: 2,
			burn
		};
		o.status.attackEffects.push(burn);
	}
	emit(c, {
		type: "blazeStarted",
		side: id(c, o),
		again: !!running,
		turns: 2,
		atqPct: c.levels.embrasementAtq,
		burnLevel: +BLAZE_BURN.niveau,
		burnTurns: +BLAZE_BURN.tours
	});
	onUndo(() => putOutBlaze(c, o, "time"));
	vaporize(c, o);
}
function blazeEnd(c, s) {
	const b = s.status.blaze;
	if (!b) return void 0;
	if (s.hp > 0) calcinate(c, s, round(s.maxHp * c.levels.embrasementCalcination / 100));
	if (--b.turns <= 0) putOutBlaze(c, s, "time");
}
const effects = { embrasement: { run: blazeEffect } };

//#endregion
//#region ../../packages/engine/src/combat/combat.ts
const effetOf = (c, card) => c.forged.get(card)?.effet ?? card.effet;
const raw = (value) => value;
const round = Math.round;
const createRandom = (seed) => () => {
	seed |= 0;
	seed = seed + 1831565813 | 0;
	let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
	t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
	return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const roll = (c, p) => c.random() * 100 < (p || 0);
const id = (c, s) => c.sides.indexOf(s);
const opponent = (c, s) => c.sides[1 - id(c, s)];
const amount = (e, base) => e.u === "pct" ? round(base * raw(e.val) / 100) : e.val || 0;
function draw(c, deck, type, exclude, current) {
	let list = deck.filter((card) => card.type === type);
	if (exclude) {
		const neverPlayed = list.filter((card) => !exclude.includes(card));
		const notInPlay = list.filter((card) => !(current || []).includes(card));
		if (neverPlayed.length) list = neverPlayed;
		else if (notInPlay.length) list = notInPlay;
	}
	return list[Math.floor(c.random() * list.length)];
}
function newSide(c, player, exclude, current) {
	const fighter = draw(c, player.deck, "combattant", exclude, current);
	if (!fighter) throw new Error(player.pseudo + " n'a aucun combattant dans son deck");
	const passives = normalizePassives(fighter.passif);
	return {
		pseudo: player.pseudo,
		deck: player.deck,
		dos: player.dos || null,
		fighter,
		magic: draw(c, player.deck, "magie", exclude, current) || NO_MAGIC,
		trap: draw(c, player.deck, "piege", exclude, current) || NO_TRAP,
		atq: raw(fighter.atq),
		hp: raw(fighter.pv),
		maxHp: raw(fighter.pv),
		passives,
		ultimates: [{
			effect: fighter.ultime,
			uses: 0,
			lastRound: -99
		}],
		magicActive: 1,
		trapActive: 1,
		trapTriggers: 0,
		magicDeltas: [],
		status: newStatus(passives),
		damageDealt: 0,
		attacks: 0,
		hitsTaken: 0,
		cardActivated: 0,
		magicCancelStage: 0,
		magicCancelTurns: 0,
		magicNeverActed: 0,
		magicActed: 0,
		magicStolen: 0,
		trapBlocked: 0,
		magicStartTurn: 0,
		magicTurnsLeft: 0,
		magicMode: newMagicMode(),
		trapMode: newTrapMode()
	};
}
function disableEmptySlots(s) {
	if (s.magic.vide) s.magicActive = 0;
	if (s.trap.vide) s.trapActive = 0;
}
const rageOf = (s) => s.status.rages.reduce((q, g) => q + (g.turns > 0 ? g.bonus : 0), 0);
const strikeBoost = (c, s) => rageOf(s) + blazeBonus(c, s) + furyBonus(c, s) - overloadMalus(c, s);
function createCombat(rules, seed, onEvent) {
	const sides = [];
	let currentRound = 0;
	const views = /* @__PURE__ */ new WeakMap();
	const sideView = (s) => {
		let view = views.get(s);
		if (!view) {
			view = {
				get pseudo() {
					return s.pseudo;
				},
				get dos() {
					return s.dos;
				},
				get fighter() {
					return s.fighter;
				},
				get magic() {
					return s.magic;
				},
				get trap() {
					return s.trap;
				},
				get hp() {
					return s.hp;
				},
				get maxHp() {
					return s.maxHp;
				},
				get atq() {
					return s.atq;
				},
				get rage() {
					return strikeBoost(combat, s);
				},
				get doublings() {
					return doublingsOf(s);
				},
				get statuses() {
					return statusBadges(s);
				}
			};
			views.set(s, view);
		}
		return view;
	};
	const combat = {
		rules,
		levels: levelTable(rules.niveaux),
		random: createRandom(seed),
		sides,
		onEvent,
		liveView: {
			get round() {
				return currentRound;
			},
			get sides() {
				return sides.map(sideView);
			}
		},
		get round() {
			return currentRound;
		},
		set round(value) {
			currentRound = value;
		},
		reviving: 0,
		source: "magie",
		pendingRevives: [],
		pendingEffects: [],
		executing: 0,
		noRevive: 0,
		knelling: 0,
		trapChainDepth: 0,
		held: [],
		triggers: {
			any: false,
			traps: false
		},
		forged: /* @__PURE__ */ new Map(),
		control: null,
		pendingControl: null,
		terrain: null,
		hitsSeen: 0,
		turnNow: 0,
		uidSeq: 0
	};
	return combat;
}
const frozenView = (c) => ({
	round: c.round,
	sides: c.sides.map((s) => ({
		pseudo: s.pseudo,
		dos: s.dos,
		fighter: s.fighter,
		magic: s.magic,
		trap: s.trap,
		hp: s.hp,
		maxHp: s.maxHp,
		atq: s.atq,
		rage: strikeBoost(c, s),
		doublings: doublingsOf(s),
		statuses: statusBadges(s)
	}))
});
function deliver(c, event, view) {
	const buffer = c.held[c.held.length - 1];
	if (buffer) buffer.push({
		event,
		view: view ?? frozenView(c)
	});
	else c.onEvent(event, view ?? c.liveView);
}
const SIDE_FIELDS = [
	"side",
	"from",
	"to",
	"with",
	"by",
	"target",
	"defender"
];
const offField = (event) => event.type !== "forged" && SIDE_FIELDS.some((k) => {
	const v = event[k];
	return typeof v === "number" && v < 0;
});
function emit(c, event) {
	if (offField(event)) return;
	deliver(c, event, null);
	if (c.triggers.any) noticeTrigger(c, event);
	reactToEvent(c, event);
	transformOnEvent(c, event);
	if (event.type === "damaged") flush(c);
}
function hold(c, run) {
	c.held.push([]);
	run();
	return c.held.pop();
}
const releaseAsTheyWere = (c, events) => events.forEach((h) => deliver(c, h.event, h.view));
const releaseNow = (c, events) => events.forEach((h) => {
	const now = c.liveView.sides;
	const view = {
		round: h.view.round,
		sides: h.view.sides.map((s, i) => ({
			...s,
			hp: now[i]?.hp ?? s.hp,
			maxHp: now[i]?.maxHp ?? s.maxHp,
			atq: now[i]?.atq ?? s.atq,
			rage: now[i]?.rage ?? s.rage,
			doublings: now[i]?.doublings ?? s.doublings,
			statuses: now[i]?.statuses ?? s.statuses
		}))
	};
	deliver(c, h.event, view);
});
function flush(c) {
	do {
		flushRevives(c);
		if (c.pendingEffects.length) c.pendingEffects.shift()();
	} while (c.pendingRevives.length || c.pendingEffects.length);
}
const standIn = (c, s) => {
	if (s.hp <= 0 && c.control && c.control.puppet === s) return puppetFell(c, s);
	return s.hp <= 0 && c.standIn ? c.standIn(s) : s;
};
const inPlay = (c, s) => c.sides.includes(s);
function over(c) {
	flush(c);
	if (c.control && c.control.puppet.hp <= 0) puppetFell(c, c.control.puppet);
	return c.sides.some((s) => s.hp <= 0);
}
function handOver(c, s, gone) {
	const st = s.status;
	if (st.swallowing && gone.includes(st.swallowing.victim)) st.swallowing = null;
	if (st.swallowedBy && gone.includes(st.swallowedBy)) st.swallowedBy = null;
	st.scheduledPurifications = st.scheduledPurifications.filter((p) => !gone.includes(p.target));
	s.magicDeltas = s.magicDeltas.filter((d) => !("side" in d && gone.includes(d.side)));
	st.timedThefts = st.timedThefts.filter((t) => !gone.includes(t.owner));
	st.delayedDamages.forEach((d) => {
		if (gone.includes(d.source)) d.source = opponent(c, s);
	});
}

//#endregion
//#region ../../packages/engine/src/combat/flow.ts
function run(c, on, steps) {
	for (const step of steps) if (step(c, on) === "stop") return "stop";
}

//#endregion
//#region ../../packages/engine/src/mechanics/strikes.ts
function multiStrike(c, at) {
	at.a.passives.filter((p) => p.type === "multi_frappe").forEach((p) => {
		if (roll(c, p.chance)) at.strikes += Math.max(0, (p.frappes || 1) - 1);
	});
}
function chain(c, at) {
	let extra = 0;
	[...at.a.passives.filter((p) => p.type === "enchainement"), ...at.a.status.attackEffects.filter((q) => q.type === "enchainement")].forEach((q) => {
		const cap = raw(q.max) > 0 ? raw(q.max) : 10;
		let n = 0;
		while (n < cap && roll(c, q.chance)) n++;
		extra += n;
	});
	at.strikes += extra;
	at.base = at.strikes - extra;
}

//#endregion
//#region ../../packages/engine/src/combat/turn.ts
const aliveAtStart = (_c, s) => s.hp <= 0 ? "stop" : void 0;
const aliveAtEnd = aliveAtStart;
const EVERY_TURN_PASSIVES = {
	aleatoire: randomEveryTurn,
	soin_tour: healEveryTurn,
	atq_tours: atqGrowth,
	pv_tours: maxHpGrowth,
	forge: forgeEveryTurn,
	forge_creation: forgeCreationEveryTurn
};
function everyTurnPassives(c, s) {
	if (s.hp <= 0) return "stop";
	s.passives.forEach((p) => {
		if (s.hp <= 0) return;
		const act = p.type !== void 0 && Object.hasOwn(EVERY_TURN_PASSIVES, p.type) ? EVERY_TURN_PASSIVES[p.type] : void 0;
		if (act) act(c, s, p);
	});
}
function countTurn(_c, s) {
	if (s.hp > 0) s.status.turnsPlayed++;
}

//#endregion
//#region ../../packages/engine/src/combat/moments.ts
const START_OF_TURN = [
	aliveAtStart,
	transformAtStart,
	stormAtStart,
	terrainAtStart,
	moltAtStart,
	delayedMagicAtStart,
	magicModesAtStart,
	solidificationAtStart,
	curseFading,
	curseTicks,
	knellRises,
	counterAtStart,
	regensAtStart,
	summonsAtStart,
	theftsAtStart,
	transcendenceAtStart,
	programmingAtStart
];
const CAN_ATTACK = [
	mouthFull,
	swallowed,
	digesting,
	stunned,
	cancelled,
	gagHammer,
	blockedAttack,
	frozen
];
const STRIKE_COUNT = [multiStrike, chain];
const BEFORE_STRIKES = [
	cursedEmbrace,
	discharge$1,
	selfFracture
];
const STRIKE = [
	rootedStrike,
	dodge,
	swallowAttempt,
	strikePower,
	summonBoostStrike,
	weaponStrike,
	terrainStrike,
	dischargeStrike,
	headshotStrike,
	criticalStrike,
	lightningStrike,
	scytheStrike,
	laserStrike,
	charmedStrike,
	summonGuardStrike,
	armourStrike,
	shieldStrike,
	blockOrReduce,
	gainedDefenses,
	executionMarks,
	hit,
	transcendencePurifies,
	reflected
];
const LANDED = [
	transcendenceLifeSteal,
	lifeStealOnHit,
	stunOnHit,
	detonationOnHit,
	statusesOnHit,
	skinContact,
	earthCounters
];
const GUARDED = [guardStatuses];
const AFTER_STRIKE = [swallowMark];
const EVERY_TURN = [everyTurnPassives];
const END_OF_TURN_EFFECTS = [
	aliveAtEnd,
	dotTicks,
	bleedTicks,
	bladesTick,
	scheduledPurifications,
	purificationPassives,
	delayedDamages
];
const END_OF_TURN = [
	countTurn,
	opponentSolidification,
	frostsEnd,
	fracturesEnd,
	rootingsEnd,
	contaminationEnd,
	updraftEnd,
	blazeEnd,
	overloadEnd,
	leechEnd,
	fatiguesEnd,
	ragesEnd,
	doubleDamageEnd,
	magicCancelEnd,
	reflectsEnd,
	timedTheftsEnd,
	trapImmunityEnd,
	mistEnd,
	targetingEnd,
	parasiteEnd,
	moltWatch,
	mutationQuiet,
	guardsEnd,
	gagEnd,
	charmEnd,
	skinsEnd,
	magicDurationEnd,
	summonsEnd,
	equipmentEnd,
	transformEnd
];
function strikes(c, at, steps, st) {
	for (const step of steps) {
		const flow = step(c, at, st);
		if (flow) return flow;
	}
}
function retarget(c, at) {
	const next = standIn(c, at.d);
	if (next === at.d) return false;
	at.d = next;
	at.idd = id(c, next);
	return true;
}
function attack(c, a) {
	const d = opponent(c, a);
	const at = {
		a,
		d,
		ia: id(c, a),
		idd: id(c, d),
		blocked: false,
		blockStrikes: Infinity,
		riposte: null,
		strikes: 1,
		base: 1,
		swallowTried: 0
	};
	if (run(c, at, CAN_ATTACK) || run(c, at, STRIKE_COUNT)) return "stop";
	a.attacks++;
	emit(c, {
		type: "attacked",
		side: at.ia,
		strikes: at.base
	});
	if (run(c, at, BEFORE_STRIKES)) return "stop";
	for (let k = 0; k < at.strikes; k++) {
		if (at.d.hp <= 0 && !retarget(c, at)) break;
		if (k >= at.base) emit(c, {
			type: "extraStrike",
			side: at.ia
		});
		else if (at.base > 1) emit(c, {
			type: "strike",
			side: at.ia,
			index: k + 1,
			of: at.base
		});
		const st = {
			k,
			n: 0,
			blocked: false
		};
		let flow = strikes(c, at, STRIKE, st);
		if (!flow && landed(at, st)) flow = strikes(c, at, st.guardUid ? GUARDED : LANDED, st);
		if (!flow) flow = strikes(c, at, AFTER_STRIKE, st);
		if ((flow === "stop" || flow === "break") && (at.d.hp > 0 || a.hp <= 0 || !retarget(c, at))) {
			if (flow === "stop") return "stop";
			break;
		}
	}
	scan(c, {
		kind: "attack",
		by: at.ia
	});
}
function runOn(c, s, steps) {
	for (const step of steps) {
		if (!inPlay(c, s)) return "stop";
		if (step(c, s) === "stop") return "stop";
	}
}
const startTurn = (c, s) => runOn(c, s, START_OF_TURN);
const everyTurn = (c, s) => runOn(c, s, EVERY_TURN);
const endOfTurnEffects = (c, s) => runOn(c, s, END_OF_TURN_EFFECTS);
const endTurn = (c, s) => runOn(c, s, END_OF_TURN);
const TURN = [
	startTurn,
	ultimate,
	attack,
	chewing,
	everyTurn,
	endOfTurnEffects,
	endTurn
];

//#endregion
//#region ../../packages/engine/src/model/rules.ts
const DEFAULT_RULES = {
	maxTours: 10,
	gain: 50,
	perte: 10,
	nul: 20,
	plafondEsquive: 75,
	maxProlong: 3
};

//#endregion
//#region ../../packages/engine/src/simulate.ts
const ignoreEvents$1 = () => {};
function simulate(pA, pB, opt = {}, onEvent = ignoreEvents$1) {
	const seed = opt.seed ?? Math.random() * 1e9 | 0;
	const rules = {
		...DEFAULT_RULES,
		...opt.regles
	};
	const c = createCombat(rules, seed, onEvent);
	c.triggers = triggersOf([pA.deck, pB.deck]);
	c.sides.push(newSide(c, pA), newSide(c, pB));
	c.sides.forEach(disableEmptySlots);
	const first = c.random() < .5 ? 0 : 1;
	const order = [first, 1 - first];
	const cards = () => order.map((i) => c.sides[i]);
	const used = c.sides.map((s) => [
		s.fighter,
		s.magic,
		s.trap
	]);
	const players = [pA, pB];
	c.controlHost = {
		canReplace: (i) => players[i].deck.some((card) => card.type === "combattant" && !used[i].includes(card)),
		replace: (i) => {
			const s = c.sides[i];
			const next = newSide(c, players[i], used[i], [
				s.fighter,
				s.magic,
				s.trap
			]);
			used[i].push(next.fighter, next.magic, next.trap);
			disableEmptySlots(next);
			return next;
		},
		entered: (_i, s) => revealMagics$1(c, [s]),
		giveBack: () => {}
	};
	emit(c, {
		type: "combatStarted",
		first,
		...rules.orage ? { storm: true } : {}
	});
	drawTerrain(c);
	revealMagics$1(c, cards());
	const maxOvertimes = rules.maxProlong ?? 3;
	let period = 0;
	let turnOffset = 0;
	for (;;) {
		for (c.round = 1; c.round <= rules.maxTours && !over(c); c.round++) sides: for (let oi = 0; oi < 2; oi++) {
			if (over(c)) break;
			const side = order[oi];
			payControl(c, side);
			const a = c.sides[side];
			emit(c, {
				type: "turnStarted",
				side,
				turn: turnOffset + (c.round - 1) * 2 + oi + 1
			});
			for (let i = 0; i < TURN.length; i++) {
				if (i > 0 && over(c)) break sides;
				if (!c.sides.includes(a)) break;
				TURN[i](c, a);
			}
			if (c.pendingControl && !over(c)) takeControl(c);
		}
		if (over(c) || period >= maxOvertimes) break;
		endControl(c, "end");
		c.pendingControl = null;
		period++;
		turnOffset += rules.maxTours * 2;
		c.round = 0;
		[0, 1].forEach((i) => {
			const previous = c.sides[i];
			const next = newSide(c, players[i], used[i], [
				previous.fighter,
				previous.magic,
				previous.trap
			]);
			used[i].push(next.fighter, next.magic, next.trap);
			c.sides[i] = next;
			disableEmptySlots(next);
		});
		c.pendingRevives = [];
		c.pendingEffects = [];
		emit(c, {
			type: "overtimeStarted",
			period,
			first
		});
		revealMagics$1(c, cards());
	}
	endControl(c, "end");
	const dead = c.sides.map((s) => s.hp <= 0);
	const [s0, s1] = c.sides;
	let winner = null;
	if (dead[0] !== dead[1]) winner = dead[0] ? 1 : 0;
	else if (!dead[0] && s0.hp !== s1.hp) winner = s0.hp > s1.hp ? 0 : 1;
	const rewards = winner === null ? [rules.nul, rules.nul] : winner === 0 ? [rules.gain, rules.perte] : [rules.perte, rules.gain];
	emit(c, {
		type: "combatEnded",
		winner,
		rewards
	});
	return {
		seed,
		regles: rules,
		gagnant: winner,
		recompenses: rewards
	};
}
function revealMagics$1(c, order) {
	terrainPassives(c, order);
	summonPassives(c, order);
	equipmentPassives(c, order);
	settleMagicCancellations(c, order);
	order.forEach((s) => {
		if (s.magic.effet && s.magicActive && s.magicCancelStage !== 1 && s.magicCancelStage !== 2 && !s.magicStolen) revealMagic(c, s);
	});
}

//#endregion
//#region ../../packages/engine/src/relay.ts
const RELAY_ROUND_CAP = 60;
const ignoreEvents = () => {};
function simulateRelay(pA, pB, opt = {}, onEvent = ignoreEvents) {
	const seed = opt.seed ?? Math.random() * 1e9 | 0;
	const rules = {
		...DEFAULT_RULES,
		...opt.regles
	};
	const team = Math.max(1, rules.equipe ?? 3);
	const c = createCombat(rules, seed, (e, view) => {
		const r = e;
		if (![
			"side",
			"target",
			"by",
			"from"
		].some((k) => r[k] === -1)) onEvent(e, view);
	});
	const players = [pA, pB];
	c.triggers = triggersOf([pA.deck, pB.deck]);
	c.sides.push(newSide(c, pA), newSide(c, pB));
	c.sides.forEach(disableEmptySlots);
	const used = c.sides.map((s) => [
		s.fighter,
		s.magic,
		s.trap
	]);
	const fielded = [1, 1];
	const fighters = players.map((p) => p.deck.filter((card) => card.type === "combattant").length);
	const first = c.random() < .5 ? 0 : 1;
	emit(c, {
		type: "combatStarted",
		first,
		team,
		...rules.orage ? { storm: true } : {}
	});
	drawTerrain(c);
	revealMagics(c, [c.sides[first], c.sides[1 - first]]);
	const canSend = (i) => fielded[i] < team && fielded[i] < (fighters[i] ?? 0);
	const entered = /* @__PURE__ */ new Set();
	const reserve = /* @__PURE__ */ new Map();
	const follows = /* @__PURE__ */ new Set();
	const next = (i, s) => {
		const n = newSide(c, players[i], used[i], [
			s.fighter,
			s.magic,
			s.trap
		]);
		used[i].push(n.fighter, n.magic, n.trap);
		if (s.magicActive && !s.magicStolen && effetOf(c, s.magic)?.mrelais) {
			n.magic = s.magic;
			follows.add(n);
		}
		disableEmptySlots(n);
		const hp = reserve.get(n.fighter);
		if (hp !== void 0) {
			reserve.delete(n.fighter);
			n.hp = Math.min(n.maxHp, hp);
		}
		fielded[i]++;
		entered.add(i);
		return n;
	};
	const announce = (i, n) => {
		emit(c, {
			type: "fighterEntered",
			side: i,
			index: fielded[i],
			of: team
		});
		if (follows.delete(n)) emit(c, {
			type: "magicFollows",
			side: i
		});
		revealMagics(c, [n]);
	};
	c.standIn = (s) => {
		if (c.control && c.control.puppet === s) return puppetFell(c, s);
		flush(c);
		const i = c.sides.indexOf(s);
		if (s.hp > 0 || i < 0 || !canSend(i)) return s;
		const n = next(i, s);
		c.sides[i] = n;
		const standing = c.sides[1 - i];
		if (standing.hp > 0) handOver(c, standing, [s]);
		announce(i, n);
		return n;
	};
	c.controlHost = {
		canReplace: canSend,
		replace: (i) => next(i, c.sides[i]),
		entered: announce,
		giveBack: (i, puppet) => {
			fielded[i]--;
			const u = used[i];
			const k = u.indexOf(puppet.fighter);
			if (k >= 0) u.splice(k, 1);
			reserve.set(puppet.fighter, puppet.hp);
		}
	};
	const settle = () => {
		flush(c);
		let changed = true;
		while (changed) {
			const before = [...c.sides];
			c.sides.forEach((s) => c.standIn(s));
			changed = c.sides.some((s, i) => s !== before[i]);
		}
		return c.sides.some((s) => s.hp <= 0);
	};
	let order = [first, 1 - first];
	let turn = 0;
	let nextUp = first;
	duels: for (;;) {
		entered.clear();
		nextUp = order[0];
		for (c.round = 1;; c.round++) {
			if (c.round > 60) {
				const worn = c.sides.reduce((x, y) => y.hp / y.maxHp < x.hp / x.maxHp ? y : x);
				worn.hp = 0;
				emit(c, {
					type: "fighterExhausted",
					side: id(c, worn)
				});
				if (settle()) break duels;
				break;
			}
			for (let oi = 0; oi < 2; oi++) {
				const side = order[oi];
				payControl(c, side);
				const a = c.sides[side];
				emit(c, {
					type: "turnStarted",
					side,
					turn: ++turn
				});
				for (let i = 0; i < TURN.length; i++) {
					if (i > 0) {
						flush(c);
						if (!c.sides.includes(a)) break;
						const o = opponent(c, a);
						if (o.hp <= 0 && c.standIn(o).hp <= 0) break;
						if (a.hp <= 0) break;
					}
					TURN[i](c, a);
				}
				if (settle()) break duels;
				if (c.pendingControl) takeControl(c);
				if (entered.size) {
					nextUp = order[1 - oi];
					break;
				}
			}
			if (entered.size) break;
		}
		c.sides.forEach((s, i) => {
			if (!entered.has(i)) s.ultimates.forEach((u) => {
				u.lastRound = -99;
				if (u.programmed && u.effect && u.effect.apres_tours) u.effect.apres_tours = Math.max(1, +u.effect.apres_tours - c.round);
			});
		});
		c.round = 0;
		c.pendingRevives = [];
		c.pendingEffects = [];
		order = [nextUp, 1 - nextUp];
	}
	endControl(c, "end");
	const out = [0, 1].map((i) => c.sides[i].hp <= 0 && !(fielded[i] < team && fielded[i] < (fighters[i] ?? 0)));
	let winner = null;
	if (out[0] !== out[1]) winner = out[0] ? 1 : 0;
	const rewards = winner === null ? [rules.nul, rules.nul] : winner === 0 ? [rules.gain, rules.perte] : [rules.perte, rules.gain];
	emit(c, {
		type: "combatEnded",
		winner,
		rewards
	});
	return {
		seed,
		regles: rules,
		gagnant: winner,
		recompenses: rewards
	};
}
function revealMagics(c, order) {
	terrainPassives(c, order);
	summonPassives(c, order);
	equipmentPassives(c, order);
	settleMagicCancellations(c, order);
	order.forEach((s) => {
		if (s.magic.effet && s.magicActive && s.magicCancelStage !== 1 && s.magicCancelStage !== 2 && !s.magicStolen) revealMagic(c, s);
	});
}

//#endregion
//#region ../../packages/journal/src/project.ts
const TERRAIN_NAMES = {
	orage: "l'Orage",
	essaim: "l'Essaim",
	foret: "la Forêt Enchantée",
	cathedrale: "la Cathédrale de programmation",
	lune: "la Lune de sang",
	sakura: "le Jardin de sakura",
	grimoire: "le Grimoire ouvert",
	theatre: "le Grand Théâtre"
};
const TERRAIN_RULES = {
	orage: "Des éclairs peuvent frapper les combattants ; les cartes de foudre y sont insensibles et frappent plus fort.",
	essaim: "L'essaim pique les combattants (saignement) ; les Xénoptera sont épargnés et frappent plus fort.",
	foret: "La sève soigne les combattants à chaque tour ; les cartes Basique se soignent davantage.",
	cathedrale: "Les combattants peuvent lancer une programmation à chaque tour ; les cartes Mécanique et Technologie davantage.",
	lune: "La lune maudit les combattants ; les Horreurs & Chasseurs sont épargnés et frappent plus fort.",
	sakura: "Les combattants esquivent plus souvent ; les cartes Nihon Densetsu encore plus.",
	grimoire: "Une page du grimoire peut donner un effet au hasard ; les cartes de la Bibliothèque de l'Auteur plus souvent.",
	theatre: "Des fils tombent des cintres sur les combattants ; les cartes de Marionnettia y échappent et contrôlent plus facilement."
};
const TERRAIN_ACTS = {
	essaim: (n) => `🐝 L'essaim pique ${n} !`,
	foret: (n) => `🌿 La sève de la forêt soigne ${n}`,
	cathedrale: (n) => `⛪ La cathédrale programme ${n}`,
	lune: (n) => `🌕 La lune de sang maudit ${n} !`,
	grimoire: (n) => `📖 Une page du grimoire s'envole vers ${n}`,
	theatre: (n) => `🎭 Un fil tombe des cintres sur ${n}`
};
const FORK = "🍴";
const KNIFE = "🔪";
const turns = (n) => `${n} tour${n > 1 ? "s" : ""}`;
const lvl = (n) => [
	"I",
	"II",
	"III"
][Math.min(3, Math.max(1, n)) - 1];
const FORGE_FIELD_LABELS = {
	atq: "ATQ",
	maxHp: "PV max",
	declenchements: "déclenchements",
	chance: "chance (%)",
	tours: "durée (tours)",
	niveau: "niveau",
	val: "puissance",
	pctatq: "puissance (%)",
	pctcrit: "puissance du headshot (%)",
	pctlien: "part du lien (%)",
	pctriposte: "riposte (%)",
	bonus: "bonus (%)",
	ragev: "bonus de rage",
	eclat: "dégâts d'éclat",
	matq: "ATQ de mutation",
	mpv: "PV de mutation",
	sval: "valeur du statut"
};
const FORGE_CONDITION_LABELS = {
	adv_attaque: "quand l'adversaire attaque",
	adv_ultime: "quand l'adversaire lance son ultime",
	proprio_pv_sous: "quand ses PV baissent",
	adv_soigne: "quand l'adversaire se soigne",
	proprio_statut: "quand il reçoit un statut"
};
const RANDOM_EFFECT_LABELS = {
	atqUp: "ATQ en hausse",
	atqDown: "ATQ adverse en baisse",
	maxHpUp: "PV max en hausse",
	maxHpDown: "PV max adverse en baisse",
	heal: "Soin",
	directDamage: "Dégâts directs",
	lifeSteal: "Vol de vie",
	attackCancelled: "Attaque adverse annulée",
	doubleDamage: "Dégâts doublés",
	reflect: "Renvoi de dégâts",
	trapImmunity: "Insensible aux pièges",
	delayedDamage: "Dégâts différés",
	swapAtq: "Échange des ATQ",
	swapHp: "Échange des PV",
	swapAll: "Échange ATQ et PV",
	swapAtqHp: "ATQ et défense adverses échangés",
	poison: "Poison",
	burn: "Brûlure",
	stun: "Étourdissement",
	curse: "Malédiction",
	bleed: "Saignement",
	breath: "Souffle élémentaire",
	executionAttack: "Exécution (attaque)",
	executionMarks: "Exécution (marques)",
	transcendence: "Transcendance",
	solidification: "Solidification",
	frost: "Gel",
	fracture: "Fracture",
	fatigue: "Fatigue adverse",
	rage: "Rage",
	purification: "Purification",
	regen: "Régénération",
	dodgeUp: "Esquive en hausse",
	stealUltimate: "Vol de l'ultime adverse",
	copyUltimate: "Copie de l'ultime adverse",
	resetUltimate: "Ultime rechargé",
	cancelMagic: "Magie adverse annulée",
	destroyMagic: "Magie adverse détruite",
	destroyTrap: "Piège adverse détruit",
	stealMagic: "Magie adverse volée",
	stealTrap: "Piège adverse volé",
	revive: "Réanimation",
	attackBleed: "Attaque de base : saignement",
	attackFrost: "Attaque de base : gel",
	attackChain: "Attaque de base : enchaînement"
};
const SHARED_NAMES = {
	poison: "poison",
	brulure: "brûlure",
	malediction: "malédiction",
	saignement: "saignement",
	gel: "gel",
	fatigue: "fatigue",
	fracture: "fracture",
	enracinement: "enracinement",
	contamination: "contamination",
	renvoi: "renvoi",
	reduction: "réduction des dégâts",
	double: "double dégâts",
	rage: "rage",
	esquive: "esquive",
	brume: "brume",
	insensible: "insensible aux pièges",
	gag: "gag"
};
const ATTACK_EFFECT_VERBS = {
	fatigue: "fatiguer",
	enchainement: "enchaîner les frappes",
	brulure: "brûler",
	poison: "empoisonner",
	etourdir: "étourdir",
	saignement: "faire saigner",
	malediction: "maudire",
	fracture: "fracturer",
	gel: "geler",
	headshot: "faire un headshot",
	enracinement: "enraciner",
	contamination: "contaminer",
	cisaillement: "poser des lames d'air",
	critique: "faire un coup critique",
	foudre: "poser la marque de foudre",
	charme: "charmer"
};
const MISTED_ART = {
	curse: "la malédiction",
	bleed: "le saignement",
	poison: "le poison",
	burn: "la brûlure",
	frost: "le gel",
	knell: "le Glas",
	fracture: "la fracture",
	stun: "l'étourdissement",
	fatigue: "la fatigue",
	parasite: "le lien parasitaire",
	rooting: "l'enracinement",
	contamination: "la contamination",
	gag: "le gag",
	charm: "le charme"
};
const LIVING_WEAPON_ART = {
	bleed: "le saignement",
	poison: "le poison",
	frost: "le gel",
	lightning: "la marque de foudre"
};
const BOOM = "💥";
const EXPLODED = {
	brulure: "La brûlure",
	poison: "Le poison",
	saignement: "Le saignement"
};
const RANDOM_PASSIVE_LABELS = {
	dodge: "Esquive",
	lifeSteal: "Vol de vie",
	burn: "Brûlure",
	poison: "Poison",
	bleed: "Saignement",
	curse: "Malédiction",
	stun: "Étourdissement",
	multiStrike: "Multi-frappe",
	chain: "Enchaînement",
	damageReduction: "Réduction de dégâts",
	reflect: "Renvoi de dégâts",
	regen: "Régénération",
	atqRise: "ATQ qui monte",
	detonation: "Détonation"
};
const programTrigger = (t, x) => {
	const s = x > 1 ? "s" : "";
	switch (t) {
		case "apres_tours": return `se lance dans ${x} tour${s}`;
		case "sur_carte": return "se lance quand une de ses cartes s'active";
		case "pv_sous": return `se lance sous ${x} % de ses PV`;
		case "adv_pv_sous": return `se lance quand l'adversaire passe sous ${x} % de PV`;
		case "coups_recus": return `se lance toutes les ${x} attaques reçues`;
		case "attaques": return `se lance toutes les ${x} attaques qu'il fait`;
		case "coup_fort": return `se lance quand il subit un coup d'au moins ${x}`;
		case "inflige_coup_fort": return `se lance quand il inflige un coup d'au moins ${x}`;
		case "statut": return "se lance quand il reçoit un statut";
		case "adv_statut": return "se lance quand l'adversaire reçoit un statut";
	}
};
const programLabel = (label, effectType, drawn) => drawn ? drawn.pool === "passives" ? RANDOM_PASSIVE_LABELS[drawn.key] : RANDOM_EFFECT_LABELS[drawn.key] : String(label || String(effectType).replace(/_/g, " "));
const BREATH_NAMES = {
	brulure: "de feu",
	gel: "de glace",
	malediction: "maudit",
	poison: "empoisonné",
	saignement: "de sang",
	fatigue: "d'épuisement",
	foudre: "de foudre"
};
const STATUS_ENDED = {
	curse: ["malediction", (n) => `La malédiction de ${n} se termine`],
	bleed: ["saignement", (n) => `Le saignement de ${n} s'arrête`],
	poison: ["poison", (n) => `poison de ${n} se termine`],
	burn: ["brulure", (n) => `brûlure de ${n} se termine`],
	frost: ["gel", (n) => `${n} n'est plus gelé`],
	knell: ["glas", (n) => `Le Glas de ${n} s'est tu`],
	fracture: ["fracture", (n) => `La fracture de ${n} guérit`],
	stun: ["etourdi", (n) => `${n} n'est plus étourdi`],
	rage: ["rage", (n) => `La rage de ${n} retombe`],
	fatigue: ["fatigue", (n) => `La fatigue de ${n} se dissipe`],
	solid: ["solide", (n) => `${n} n'est plus solidifié`],
	contamination: ["contamination", (n) => `La contamination de ${n} se dissipe`],
	weakness: ["faiblesse", (n) => `${n} n'est plus affaibli`],
	gag: ["gag", (n) => `Le gag de ${n} est fini`],
	charm: ["charme", (n) => `${n} n'est plus charmé`]
};
const ROOT_NAMES = {
	epineux: "épineux",
	empoisonne: "empoisonné",
	inhibiteur: "inhibiteur"
};
const DISPELLED_LABELS = {
	annule: "annulation d'attaque",
	brulure: "brûlure",
	malediction: "malédiction",
	glas: "Glas",
	enracinement: "enracinement",
	foudre: "marque de foudre",
	charme: "charme"
};
const SKIN_NAMES = {
	brulure: "peau de lave",
	saignement: "écorce d'épines",
	gel: "peau de givre",
	poison: "peau toxique",
	malediction: "peau maudite",
	fracture: "peau de pierre",
	foudre: "peau électrique"
};
const theSkin = (k) => (k === "saignement" ? "l’" : "la ") + SKIN_NAMES[k];
const TheSkin = (k) => theSkin(k).charAt(0).toUpperCase() + theSkin(k).slice(1);
const fr = (n) => String(n).replace(".", ",");
const leftCard = (c) => c && !c.vide ? {
	nom: c.nom,
	img: c.image || null
} : null;
const SUMMON_NAMES = {
	offensive: "une créature offensive",
	protector: "une créature protectrice",
	support: "une créature de soutien",
	larva: "une larve",
	taunt: "une créature provocatrice"
};
const SUMMON_POWER = {
	offensive: (n) => `${n} dégâts par tour`,
	protector: (n) => `absorbe ${n} dégâts`,
	support: (n) => `soigne ${n} PV par tour`,
	larva: (n) => `${n} dégâts par tour`,
	taunt: () => "attire les coups"
};
const CREATURE_STATUS_NAMES = {
	brulure: "une brûlure",
	poison: "un poison",
	saignement: "un saignement",
	gel: "le gel",
	malediction: "une malédiction",
	fatigue: "la fatigue",
	fracture: "une fracture",
	glas: "le Glas",
	charme: "un charme",
	etourdir: "un étourdissement"
};
const SUMMON_ENDS = {
	expired: "disparaît",
	spent: "s'effondre, sa protection est épuisée",
	burned: "part en fumée",
	breath: "est balayée par le souffle",
	cut: "est tranchée",
	sacrificed: "est sacrifiée",
	killed: "meurt"
};
function project(event, view) {
	const sides = view.sides;
	const at = (i) => sides[i];
	const name = (i) => at(i).fighter.nom;
	const pseudo = (i) => at(i).pseudo;
	const players = () => sides.map((s) => ({
		pseudo: s.pseudo,
		dos: s.dos,
		carte: s.fighter.nom,
		image: s.fighter.image || null,
		imageCombat: s.fighter.imageCombat || null,
		rar: s.fighter.rar || null,
		magie: s.magic.nom,
		piege: s.trap.nom,
		magieImg: s.magic.image || null,
		piegeImg: s.trap.image || null,
		ids: [
			s.fighter.id,
			s.magic.id,
			s.trap.id
		]
	}));
	const line = toLine(event, {
		name,
		pseudo,
		at,
		players
	});
	if (!line) return null;
	return {
		t: line.t,
		txt: line.txt,
		...line.o,
		tour: view.round,
		pv: sides.map((s) => s.hp),
		max: sides.map((s) => s.maxHp),
		atq: sides.map((s) => s.atq),
		...sides.some((s) => s.rage || s.doublings) ? { boost: sides.map((s) => [s.rage, s.doublings]) } : {},
		...sides.some((s) => s.statuses.length) ? { etats: sides.map((s) => s.statuses.map((b) => [b.key, b.n])) } : {}
	};
}
function toLine(e, { name, pseudo, at, players }) {
	switch (e.type) {
		case "combatStarted": return {
			t: "debut",
			txt: "Le combat commence !",
			o: {
				joueurs: players(),
				premier: e.first,
				...e.team ? { equipe: e.team } : {},
				...e.storm ? { orage: 1 } : {}
			}
		};
		case "fighterEntered": return {
			t: "relais",
			txt: `${pseudo(e.side)} envoie son combattant ${e.index}/${e.of} : ${name(e.side)} !`,
			o: {
				c: e.side,
				n: e.index,
				of: e.of,
				joueurs: players()
			}
		};
		case "fighterExhausted": return {
			t: "statut",
			txt: `${name(e.side)} s'effondre, à bout de forces !`,
			o: {
				c: e.side,
				k: "epuise"
			}
		};
		case "turnStarted": return {
			t: "tour",
			txt: `Tour ${e.turn}`,
			o: { c: e.side }
		};
		case "overtimeStarted": return {
			t: "prolongation",
			txt: `Prolongation${e.period > 1 ? " " + e.period : ""} ! Chacun tire 3 nouvelles cartes`,
			o: {
				joueurs: players(),
				premier: e.first,
				manche: e.period
			}
		};
		case "combatEnded": return {
			t: "fin",
			txt: e.winner === null ? "Match nul !" : `${pseudo(e.winner)} remporte le combat !`,
			o: {
				gagnant: e.winner,
				recompenses: e.rewards
			}
		};
		case "magicRevealed": {
			const magic = at(e.side).magic;
			return {
				t: "magie",
				txt: `Magie de ${pseudo(e.side)} : ${magic.nom}`,
				o: {
					c: e.side,
					carte: magic.nom,
					img: magic.image || null
				}
			};
		}
		case "magicCancelled": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} est annulée${e.turns ? ` (${turns(e.turns)})` : ""}`,
			o: {
				c: e.side,
				k: "magie_annulee"
			}
		};
		case "magicBack": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} revient : ${at(e.side).magic.nom}`,
			o: {
				c: e.side,
				k: "magie_retour"
			}
		};
		case "magicDelayed": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} attend : elle agira au début de son tour ${e.turn}`,
			o: {
				c: e.side,
				k: "magie_attente",
				n: e.turn
			}
		};
		case "magicActivated": {
			const magic = at(e.side).magic;
			return {
				t: "magie",
				txt: `La magie de ${pseudo(e.side)} agit : ${magic.nom}`,
				o: {
					c: e.side,
					carte: magic.nom,
					img: magic.image || null
				}
			};
		}
		case "stolenMagicDelayed": return {
			t: "statut",
			txt: `La magie volée par ${pseudo(e.side)} attend : ${e.card.nom} agira au début de son tour ${e.turn}`,
			o: {
				c: e.side,
				k: "vol_attente",
				carte: e.card.nom,
				n: e.turn
			}
		};
		case "stolenMagicActivated": return {
			t: "magie",
			txt: `La magie volée par ${pseudo(e.side)} agit : ${e.card.nom}`,
			o: {
				c: e.side,
				k: "vol_agit",
				carte: e.card.nom,
				img: e.card.image || null
			}
		};
		case "magicExpired": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} s'épuise : ses effets prennent fin`,
			o: {
				c: e.side,
				k: "magie_annulee"
			}
		};
		case "trapCounted": return {
			t: "statut",
			txt: `Le piège de ${pseudo(e.side)} se charge (${e.count}/${e.of})`,
			o: {
				c: e.side,
				k: "piege_compte",
				n: e.count,
				max: e.of
			}
		};
		case "trapPrimed": return {
			t: "statut",
			txt: `Le piège de ${pseudo(e.side)} s'enclenche… il se déclenchera dans ${turns(e.turns)}`,
			o: {
				c: e.side,
				k: "piege_amorce",
				n: e.turns
			}
		};
		case "trapChained": return {
			t: "statut",
			txt: e.to === "ultime" ? `Le piège de ${pseudo(e.side)} réveille l'ultime de ${name(e.side)} !` : `Le piège de ${pseudo(e.side)} relance sa magie !`,
			o: {
				c: e.side,
				k: "piege_chaine",
				to: e.to
			}
		};
		case "gaugeFilled": return {
			t: "statut",
			txt: `La jauge d'ultime de ${name(e.side)} est pleine !`,
			o: {
				c: e.side,
				k: "jauge_pleine"
			}
		};
		case "ultimatePhase": return {
			t: "statut",
			txt: `${name(e.side)} passe à la seconde phase de son ultime !`,
			o: {
				c: e.side,
				k: "ultime_phase"
			}
		};
		case "ultimateDesperate": return {
			t: "statut",
			txt: `Ultime désespéré : ${name(e.side)} frappe ${e.bonus} % plus fort !`,
			o: {
				c: e.side,
				k: "ultime_desespoir",
				n: e.bonus
			}
		};
		case "ultimateCountered": return {
			t: "ultime",
			txt: `CONTRE-ULTIME de ${name(e.side)} ! L'ultime de ${name(e.target)} est annulé !`,
			o: {
				c: e.side,
				k: "contre_ultime",
				cible: e.target
			}
		};
		case "magicWaiting": return {
			t: "statut",
			txt: e.why === "condition" ? `La magie de ${pseudo(e.side)} attend son heure…` : e.why === "aura" ? `La magie de ${pseudo(e.side)} sommeille : elle s'éveillera quand ${name(e.side)} faiblira` : `La magie de ${pseudo(e.side)} sommeille : ce n'est pas son terrain`,
			o: {
				c: e.side,
				k: "magie_attente",
				why: e.why
			}
		};
		case "magicDormant": return {
			t: "statut",
			txt: e.why === "aura" ? `La magie de ${pseudo(e.side)} s'endort : ${name(e.side)} a repris des forces` : `La magie de ${pseudo(e.side)} s'endort : le terrain a changé`,
			o: {
				c: e.side,
				k: "magie_annulee",
				why: e.why
			}
		};
		case "magicSacrifice": return {
			t: "degats",
			txt: `${name(e.side)} sacrifie ${e.amount} PV pour sa magie`,
			o: {
				c: e.side,
				k: "sacrifice",
				n: e.amount
			}
		};
		case "magicTwist": return {
			t: "statut",
			txt: e.how === "parasite" ? `La magie de ${pseudo(e.side)} se retourne contre l'adversaire !` : `La magie de ${pseudo(e.side)} agit sur les deux combattants !`,
			o: {
				c: e.side,
				k: e.how === "parasite" ? "magie_parasite" : "magie_partagee"
			}
		};
		case "magicPulse": return {
			t: "magie",
			txt: `La magie de ${pseudo(e.side)} pulse et agit à nouveau : ${at(e.side).magic.nom}`,
			o: {
				c: e.side,
				carte: at(e.side).magic.nom,
				img: at(e.side).magic.image || null
			}
		};
		case "magicScaled": return {
			t: "statut",
			txt: e.grows ? `La magie de ${pseudo(e.side)} grandit (${e.pct} %)` : `La magie de ${pseudo(e.side)} se consume (${e.pct} %)`,
			o: {
				c: e.side,
				k: "magie_puissance",
				n: e.pct
			}
		};
		case "magicPhase": return {
			t: "magie",
			txt: `La magie de ${pseudo(e.side)} se transforme !`,
			o: {
				c: e.side,
				carte: at(e.side).magic.nom,
				img: at(e.side).magic.image || null
			}
		};
		case "magicUnstable": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} est instable : elle change de forme !`,
			o: {
				c: e.side,
				k: "magie_instable"
			}
		};
		case "magicLocked": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} est verrouillée : ${e.what === "vol" ? "impossible de la voler" : e.what === "annulation" ? "impossible de l'annuler" : "impossible de la détruire"} !`,
			o: {
				c: e.side,
				k: "magie_verrou",
				what: e.what
			}
		};
		case "magicFollows": return {
			t: "statut",
			txt: `La magie de ${pseudo(e.side)} suit ${name(e.side)} au combat`,
			o: {
				c: e.side,
				k: "magie_relais"
			}
		};
		case "magicMirrored": return {
			t: "statut",
			txt: e.copied ? `${name(e.side)} copie la magie de ${pseudo(e.from)} : ${at(e.from).magic.nom}` : `${name(e.side)} n'a aucune magie à copier`,
			o: {
				c: e.side,
				k: "magie_miroir",
				from: e.from
			}
		};
		case "magicDestroyed": return {
			t: "vol",
			txt: `La magie de ${pseudo(e.side)} est détruite`,
			o: {
				c: e.side,
				k: "magie_annulee"
			}
		};
		case "trapFired": {
			const trap = at(e.side).trap;
			return {
				t: "piege",
				txt: `Piège de ${pseudo(e.side)} : ${trap.nom} !`,
				o: {
					c: e.side,
					carte: trap.nom,
					img: trap.image || null
				}
			};
		}
		case "trapNullified": {
			const trap = at(e.side).trap;
			return {
				t: "piege",
				txt: `Le piège de ${pseudo(e.side)} se déclenche mais ${name(e.target)} est insensible${e.exhausted ? " : piège épuisé" : ""}`,
				o: {
					c: e.side,
					k: "bloque",
					carte: trap.nom,
					img: trap.image || null
				}
			};
		}
		case "trapDestroyed": {
			const trap = at(e.side).trap;
			return {
				t: "vol",
				txt: e.by === "execution" ? `Le piège de ${pseudo(e.side)} est tranché par l'exécution` : `Le piège de ${pseudo(e.side)} est détruit`,
				o: {
					c: e.side,
					k: "piege_detruit",
					carte: trap.nom,
					img: trap.image || null,
					...e.by === "execution" ? { tranche: 1 } : {}
				}
			};
		}
		case "trapRearmed": return {
			t: "statut",
			txt: `Le piège de ${pseudo(e.side)} redevient actif`,
			o: {
				c: e.side,
				k: "piege_rearme"
			}
		};
		case "ultimateTriggered": return {
			t: "ultime",
			txt: `ULTIME de ${name(e.side)} !`,
			o: { c: e.side }
		};
		case "ultimateCopied": return {
			t: "vol",
			txt: `${pseudo(e.side)} copie l'ultime de ${pseudo(e.from)}`,
			o: {
				k: "copie_ultime",
				from: e.from,
				c: e.side
			}
		};
		case "ultimateAlreadyHeld": return {
			t: "statut",
			txt: `${name(e.side)} a déjà cet ultime`
		};
		case "noUltimateToCopy": return {
			t: "statut",
			txt: `${pseudo(e.side)} n'a aucun ultime à copier`
		};
		case "ultimateStolen": return {
			t: "vol",
			txt: `${pseudo(e.side)} vole l'ultime de ${pseudo(e.from)}`,
			o: {
				k: "vol_ultime",
				from: e.from,
				c: e.side
			}
		};
		case "noUltimateToSteal": return {
			t: "statut",
			txt: `${pseudo(e.side)} n'a aucun ultime à voler`
		};
		case "ultimateReset": return {
			t: "statut",
			txt: `L'ultime de ${name(e.side)} est réinitialisé !`,
			o: { c: e.side }
		};
		case "theftScheduled": return {
			t: "statut",
			txt: `${name(e.side)} volera ${e.carte === "piege" ? "le piège" : "la magie"} adverse au début de son tour ${e.turn}`,
			o: {
				c: e.side,
				k: "vol_prevu"
			}
		};
		case "magicStolen": return {
			t: "vol",
			txt: `${pseudo(e.side)} vole la magie de ${pseudo(e.from)} : ${e.card.nom}${e.turns ? ` (${turns(e.turns)})` : ""}`,
			o: {
				c: e.side,
				k: "vol_carte",
				from: e.from,
				to: e.side,
				de: "magie",
				sur: e.slot,
				carte: e.card.nom,
				img: e.card.image || null,
				duree: e.turns
			}
		};
		case "trapStolen": return {
			t: "vol",
			txt: `${pseudo(e.side)} vole le piège de ${pseudo(e.from)} : ${e.card.nom}${e.turns ? ` (${turns(e.turns)})` : ""}`,
			o: {
				c: e.side,
				k: "vol_carte",
				from: e.from,
				to: e.side,
				de: "piege",
				sur: "piege",
				carte: e.card.nom,
				img: e.card.image || null,
				duree: e.turns
			}
		};
		case "magicReturned": return {
			t: "vol",
			txt: `${e.ok ? "La magie retourne à " + pseudo(e.side) : "La magie volée disparaît"} : ${e.card.nom}`,
			o: {
				c: e.side,
				k: "vol_retour",
				from: e.from,
				to: e.side,
				de: e.slot,
				sur: "magie",
				carte: e.card.nom,
				img: e.card.image || null,
				reste: leftCard(e.uncovered),
				ok: e.ok ? 1 : 0
			}
		};
		case "trapReturned": return {
			t: "vol",
			txt: `${e.ok ? "Le piège retourne à " + pseudo(e.side) : "Le piège volé disparaît"} : ${e.card.nom}`,
			o: {
				c: e.side,
				k: "vol_retour",
				from: e.from,
				to: e.side,
				de: "piege",
				sur: "piege",
				carte: e.card.nom,
				img: e.card.image || null,
				reste: leftCard(e.uncovered),
				ok: e.ok ? 1 : 0,
				epuise: e.exhausted ? 1 : 0
			}
		};
		case "equipped": return {
			t: "vol",
			txt: `${name(e.side)} équipe ${e.card.nom}`
		};
		case "unknownEffect": return {
			t: "inconnu",
			txt: `Effet non géré par le moteur : ${e.effectType}`
		};
		case "forged": {
			const what = e.slot === "fighter" ? "se forge" : `forge ${e.slot === "magic" ? "la magie" : "le piège"} ${e.card.nom}`;
			return {
				t: "statut",
				txt: `${e.double ? "DOUBLE FORGE" : "FORGE"} ! ${name(e.side)} ${what} (${e.level}/${e.max}) : ${FORGE_FIELD_LABELS[e.field]} ${fr(e.from)} → ${fr(e.to)}`,
				o: {
					c: e.side,
					k: "forge",
					s: e.slot,
					f: e.field,
					n: e.level,
					m: e.max,
					d: e.to - e.from
				}
			};
		}
		case "livingWeaponImmune": return {
			t: "statut",
			txt: `${name(e.side)} est une arme vivante : ${LIVING_WEAPON_ART[e.status]} ne prend pas !`,
			o: {
				c: e.side,
				k: "arme_immunite",
				s: e.status
			}
		};
		case "livingWeaponBurned": return {
			t: "statut",
			txt: e.forged ? `Le feu ne brûle pas ${name(e.side)} : il le forge !` : `${name(e.side)} est forgé au maximum : le feu ne lui fait plus rien`,
			o: {
				c: e.side,
				k: "arme_feu",
				f: e.forged ? 1 : 0
			}
		};
		case "stormStruck": return {
			t: "statut",
			txt: e.immune ? `⚡ ORAGE ! Un éclair frappe ${name(e.side)}, mais la foudre ne lui fait rien !` : `⚡ ORAGE ! Un éclair frappe ${name(e.side)} !`,
			o: {
				c: e.side,
				k: "orage"
			}
		};
		case "terrainChanged": {
			const terrain = TERRAIN_NAMES[e.terrain];
			return {
				t: "terrain",
				txt: e.by === void 0 ? `Terrain : ${terrain} ! ${TERRAIN_RULES[e.terrain]}` : `${name(e.by)} invoque ${terrain}${e.cause === "passif" ? " en entrant en jeu" : ""} ! ${TERRAIN_RULES[e.terrain]}`,
				o: {
					terrain: e.terrain,
					cause: e.cause,
					...e.by === void 0 ? {} : { c: e.by }
				}
			};
		}
		case "terrainActs": return {
			t: "statut",
			txt: TERRAIN_ACTS[e.terrain](name(e.side)),
			o: {
				c: e.side,
				k: e.terrain
			}
		};
		case "scaled": {
			const scythe = e.kind === "fauche";
			const what = scythe ? `${e.active ? "fauche" : "déchire"} ${name(e.target)} (${e.pct} % de PV manquants)` : `${e.active ? "tire au laser sur" : "transperce"} ${name(e.target)} (${e.pct} % de PV)`;
			return {
				t: "statut",
				txt: `${scythe ? "FAUCHE" : "TIR LASER"} ! ${name(e.side)} ${what} : +${e.bonus} dégâts`,
				o: {
					c: e.side,
					k: e.kind,
					cible: e.target,
					n: e.bonus,
					p: e.pct,
					a: e.active ? 1 : 0
				}
			};
		}
		case "reconstructionFailed": return {
			t: "statut",
			txt: `${name(e.side)} tente de se reconstruire (${e.chance} %)… en vain !`,
			o: {
				c: e.side,
				k: "reconstruction_ratee",
				n: e.chance
			}
		};
		case "forgeIdle": return {
			t: "statut",
			txt: `${name(e.side)} frappe l'enclume, mais plus rien n'est à forger`,
			o: {
				c: e.side,
				k: "forge_vide"
			}
		};
		case "threadsLaid": return {
			t: "statut",
			txt: (e.count > 1 ? `${e.count} fils s'accrochent à ${name(e.side)}` : `Un fil s'accroche à ${name(e.side)}`) + ` (${e.threads}/${e.of})`,
			o: {
				c: e.side,
				k: "fils",
				n: e.threads,
				of: e.of
			}
		};
		case "controlTaken": return {
			t: "controle",
			txt: `MARIONNETTE ! ${pseudo(e.side)} prend le contrôle de ${e.puppet.nom} ! ${pseudo(e.from)} envoie ${name(e.from)} au combat`,
			o: {
				c: e.side,
				from: e.from,
				n: e.threads,
				joueurs: players()
			}
		};
		case "puppeteerPaid": return {
			t: "statut",
			txt: `${e.puppeteer.nom} tire les fils dans l'ombre : -${e.amount} PV (${e.hp}/${e.maxHp})`,
			o: {
				c: e.side,
				k: "fils_cout",
				n: e.amount,
				hp: e.hp,
				m: e.maxHp
			}
		};
		case "controlEnded": return {
			t: "controle_fin",
			txt: e.reason === "defeated" ? `La marionnette ${e.puppet.nom} est brisée : ${name(e.side)} revient sur le terrain` : e.reason === "unpaid" ? `${name(e.side)} n'a plus la force de tirer les fils : ${e.puppet.nom} retourne auprès de ${pseudo(e.from)}, ${name(e.side)} revient sur le terrain` : `Les fils se relâchent : ${e.puppet.nom} retourne auprès de ${pseudo(e.from)}, ${name(e.side)} revient sur le terrain`,
			o: {
				c: e.side,
				from: e.from,
				raison: e.reason,
				joueurs: players()
			}
		};
		case "forgeCreated": {
			const what = e.effect ? RANDOM_EFFECT_LABELS[e.effect] : e.card.nom;
			const armed = FORGE_CONDITION_LABELS[e.condition ?? ""];
			return {
				t: "statut",
				txt: e.kind === "magie" ? `FORGE ! ${name(e.side)} forge une nouvelle magie${e.replaced ? " (elle remplace la sienne)" : ""} : ${what} !` : `FORGE ! ${name(e.side)} forge un nouveau piège${e.replaced ? " (il remplace le sien)" : ""}${armed ? `, armé ${armed}` : ""} : ${what}`,
				o: {
					c: e.side,
					k: "forge_creation",
					s: e.kind,
					r: e.replaced ? 1 : 0,
					...e.effect ? {} : {
						carte: e.card.nom,
						img: e.card.image || null
					}
				}
			};
		}
		case "randomEffectDrawn": return {
			t: "statut",
			txt: `Effet aléatoire de ${name(e.side)} : ${RANDOM_EFFECT_LABELS[e.effect]} !`,
			o: {
				c: e.side,
				k: "alea"
			}
		};
		case "cannotAttack":
			switch (e.reason) {
				case "mouthFull": return {
					t: "statut",
					txt: `${name(e.side)} a la bouche pleine : il n'attaque pas`,
					o: {
						c: e.side,
						k: "av_bloque"
					}
				};
				case "swallowed": return {
					t: "statut",
					txt: `${name(e.side)} est dans le ventre de ${name(e.swallower)} : il n'attaque pas`,
					o: {
						c: e.side,
						k: "av_bloque"
					}
				};
				case "digesting": return {
					t: "statut",
					txt: `${name(e.side)} digère : il n'attaque pas`,
					o: {
						c: e.side,
						k: "digere"
					}
				};
				case "stunned": return {
					t: "statut",
					txt: `${name(e.side)} est étourdi, il n'attaque pas`,
					o: {
						c: e.side,
						k: e.stillStunned ? "etourdi_tour" : "etourdi_fin"
					}
				};
				case "frozen": return {
					t: "statut",
					txt: `${name(e.side)} est gelé : son attaque est annulée !`,
					o: {
						c: e.side,
						k: "gel_bloque"
					}
				};
				case "glaciation": return {
					t: "statut",
					txt: `${name(e.side)} est prisonnier de la glace : il n'attaque pas !`,
					o: {
						c: e.side,
						k: "glaciation"
					}
				};
			}
			return null;
		case "attackCancelled": return {
			t: "bloque",
			txt: `L'attaque de ${name(e.side)} est annulée`,
			o: { c: e.defender }
		};
		case "attacked": return {
			t: "attaque",
			txt: `${name(e.side)} attaque${e.strikes > 1 ? ` (${e.strikes} frappes)` : ""}`,
			o: { c: e.side }
		};
		case "extraStrike": return {
			t: "attaque",
			txt: `${name(e.side)} enchaîne une frappe de plus !`,
			o: {
				c: e.side,
				k: "enchaine"
			}
		};
		case "strike": return {
			t: "frappe",
			txt: `Frappe ${e.index}/${e.of} de ${name(e.side)}`,
			o: { c: e.side }
		};
		case "dodged": return {
			t: "esquive",
			txt: `${name(e.side)} esquive !`,
			o: { c: e.side }
		};
		case "damageReduced": return {
			t: "bloque",
			txt: `${name(e.side)} bloque une partie des dégâts`,
			o: { c: e.side }
		};
		case "nextAttackCancelled": return {
			t: "statut",
			txt: `La prochaine attaque de ${name(e.side)} est annulée`,
			o: { c: e.side }
		};
		case "nextAttackBlocked": return {
			t: "statut",
			txt: `La prochaine attaque de ${name(e.side)} sera bloquée`,
			o: { c: e.side }
		};
		case "attackBlocked": return {
			t: "bloque",
			txt: `L'attaque de ${name(e.side)} est bloquée`,
			o: { c: e.defender }
		};
		case "blockRiposte": return {
			t: "statut",
			txt: `${name(e.side)} riposte au blocage${e.kind === "renvoi" ? " et renvoie les dégâts" : ""} !`,
			o: {
				c: e.side,
				k: "riposte",
				cible: e.target,
				quoi: e.kind
			}
		};
		case "damageDoubled": return {
			t: "statut",
			txt: e.factor > 2 ? `${name(e.side)} double encore ses dégâts (×${e.factor})` : `${name(e.side)} double ses dégâts`,
			o: {
				c: e.side,
				n: e.factor
			}
		};
		case "counterPrepared": return {
			t: "statut",
			txt: `${name(e.side)} prépare une contre-attaque renforcée`,
			o: {
				c: e.side,
				k: "bonus"
			}
		};
		case "damaged": {
			if (e.amount === 0) return null;
			const n = e.amount;
			const c = e.side;
			switch (e.cause) {
				case "direct": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts directs`,
					o: {
						c,
						n
					}
				};
				case "lifeSteal":
				case "attack": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts`,
					o: {
						c,
						n
					}
				};
				case "breath": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (souffle)`,
					o: {
						c,
						n,
						k: "souffle"
					}
				};
				case "poison": return {
					t: "degats",
					txt: `${name(c)} subit ${n} (poison)`,
					o: {
						c,
						n,
						k: "poison"
					}
				};
				case "burn": return {
					t: "degats",
					txt: `${name(c)} subit ${n} (brûlure)`,
					o: {
						c,
						n,
						k: "brûlure"
					}
				};
				case "bleed": return {
					t: "degats",
					txt: `${name(c)} subit ${n} (saignement)`,
					o: {
						c,
						n,
						k: "saignement"
					}
				};
				case "gag": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (gag)`,
					o: {
						c,
						n,
						k: "gag"
					}
				};
				case "storm": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (éclair de l'orage)`,
					o: {
						c,
						n,
						k: "orage"
					}
				};
				case "fauche": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (fauche)`,
					o: {
						c,
						n,
						k: "fauche"
					}
				};
				case "laser": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (tir laser)`,
					o: {
						c,
						n,
						k: "laser"
					}
				};
				case "selfFracture": return {
					t: "degats",
					txt: `${name(c)} se blesse en attaquant (fracture) : ${n} dégâts`,
					o: {
						c,
						n,
						k: "fracture"
					}
				};
				case "reflect": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts renvoyés`,
					o: {
						c,
						n,
						k: "renvoi",
						from: e.from
					}
				};
				case "execution": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (exécution)`,
					o: {
						c,
						n,
						k: "execution"
					}
				};
				case "detonation": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (détonation)`,
					o: {
						c,
						n,
						k: "detonation"
					}
				};
				case "missile": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (missile)`,
					o: {
						c,
						n,
						k: "detonation"
					}
				};
				case "blast": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (souffle de l'explosion)`,
					o: {
						c,
						n,
						k: "detonation"
					}
				};
				case "missileReturned": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (missile renvoyé)`,
					o: {
						c,
						n,
						k: "detonation"
					}
				};
				case "knell": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (le Glas)`,
					o: {
						c,
						n,
						k: "glas"
					}
				};
				case "blades": return {
					t: "degats",
					txt: `Les lames d'air tranchent ${name(c)} : ${n} dégâts`,
					o: {
						c,
						n,
						k: "lames"
					}
				};
				case "seismic": return {
					t: "degats",
					txt: `RÉPLIQUE SISMIQUE ! ${name(c)} subit ${n} dégâts`,
					o: {
						c,
						n,
						k: "replique"
					}
				};
				case "thorns": return {
					t: "degats",
					txt: `${name(c)} se blesse sur ses épines (enracinement) : ${n} dégâts`,
					o: {
						c,
						n,
						k: "epines"
					}
				};
				case "venom": return {
					t: "degats",
					txt: `Le venin explose dans les veines de ${name(c)} : ${n} dégâts`,
					o: {
						c,
						n,
						k: "poison"
					}
				};
				case "overload": return {
					t: "degats",
					txt: `${name(c)} s'électrocute (surcharge) : ${n} dégâts`,
					o: {
						c,
						n,
						k: "surcharge"
					}
				};
				case "willBreak": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (brisure de volonté)`,
					o: {
						c,
						n,
						k: "brisure"
					}
				};
				case "thermalShock": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (choc thermique)`,
					o: {
						c,
						n,
						k: "choc"
					}
				};
				case "shatter": return {
					t: "degats",
					txt: `${name(c)} subit ${n} dégâts (éclat de glace)`,
					o: {
						c,
						n,
						k: "gel"
					}
				};
				case "chew": return {
					t: "degats",
					txt: `${name(e.by)} mâche ${name(c)} : ${n} dégâts${e.single ? "" : ` (${e.bite}/${e.bites})`}`,
					o: {
						c,
						n,
						k: "mache",
						by: e.by
					}
				};
				case "delayed": return {
					t: "degats",
					txt: `${name(c)} subit ${n} (dégâts différés)`,
					o: {
						c,
						n
					}
				};
			}
			return null;
		}
		case "healed": return {
			t: "soin",
			txt: `${name(e.side)} récupère ${e.amount} PV`,
			o: {
				c: e.side,
				n: e.amount,
				k: e.revive ? "revive" : void 0
			}
		};
		case "deathAvoided": {
			const how = {
				magic: "(1 PV)",
				passive: "(passif)",
				trap: "(piège)"
			}[e.source];
			return {
				t: "protege",
				txt: `${name(e.side)} évite la mort ${how} !`,
				o: { c: e.side }
			};
		}
		case "avoidDeathBroken": return {
			t: "statut",
			txt: `L'exécution brise la protection de ${name(e.side)} : il n'évitera plus la mort`,
			o: {
				c: e.side,
				k: "protection_brisee"
			}
		};
		case "avoidDeathGranted": return {
			t: "statut",
			txt: `${name(e.side)} est protégé : il évitera la mort une fois`,
			o: { c: e.side }
		};
		case "reviveGranted": return {
			t: "statut",
			txt: `${name(e.side)} sera réanimé s'il meurt (${e.pct} % des PV max)`,
			o: {
				c: e.side,
				rp: 1
			}
		};
		case "shattered": return {
			t: "reanim_mort",
			txt: `${name(e.side)} est détruit !`,
			o: { c: e.side }
		};
		case "revived": return {
			t: "reanim",
			txt: `${name(e.side)} est réanimé avec ${e.hp} PV (${e.pct} %) !`,
			o: {
				c: e.side,
				n: e.hp,
				k: "reanim"
			}
		};
		case "reviveDenied": return {
			t: "statut",
			txt: e.by === "knell" ? `Le Glas a emporté ${name(e.side)} : pas de réanimation !` : `${name(e.side)} est réduit en cendres : pas de réanimation !`,
			o: {
				c: e.side,
				k: e.by === "knell" ? "glas_rea" : "anti_rea"
			}
		};
		case "statChanged": {
			const d = e.delta;
			if (d === 0) return null;
			const label = e.stat === "atq" ? "ATQ" : "PV max";
			const who = `${label} de ${name(e.side)}`;
			const mod = {
				c: e.side,
				k: "mod",
				s: label,
				d
			};
			switch (e.cause) {
				case "effect": return {
					t: "stat",
					txt: `${who} ${d >= 0 ? "+" : ""}${d}`,
					o: mod
				};
				case "growth":
				case "transcendence": return {
					t: "stat",
					txt: `${who} +${d}`,
					o: mod
				};
				case "fatigue": return {
					t: "stat",
					txt: `${who} −${-d} (fatigue)`,
					o: mod
				};
				case "fatigueRemoved": return {
					t: "stat",
					txt: `${who} +${d} (fatigue retirée)`,
					o: mod
				};
				case "fatigueEnded": return {
					t: "stat",
					txt: `${who} +${d} (fatigue dissipée)`,
					o: mod
				};
				case "fatigueLifted": return {
					t: "stat",
					txt: `${who} +${d} (fatigue levée)`,
					o: mod
				};
				case "calcination": return {
					t: "stat",
					txt: `${who} −${-d} (calcination)`,
					o: {
						...mod,
						k: "calcine"
					}
				};
				case "curseTick": return {
					t: "stat",
					txt: `${who} −${-d} (malédiction)`,
					o: {
						...mod,
						k: "malediction_tick"
					}
				};
				case "curseFading": return {
					t: "stat",
					txt: `${who} +${d} (la malédiction s'estompe)`,
					o: mod
				};
				case "curseLifted": return {
					t: "stat",
					txt: `${who} +${d} (malédiction levée)`,
					o: mod
				};
				case "curseRemoved": return {
					t: "stat",
					txt: `${who} +${d} (malédiction retirée)`,
					o: mod
				};
				case "statusesLeft": return {
					t: "stat",
					txt: `${who} +${d} (statuts partis)`,
					o: mod
				};
				case "mutation": return {
					t: "stat",
					txt: `${who} +${d} (mutation)`,
					o: mod
				};
				case "reaction": return {
					t: "stat",
					txt: `${who} +${d} (réaction)`,
					o: mod
				};
				case "molt": return {
					t: "stat",
					txt: `${who} −${-d} (mue)`,
					o: mod
				};
				case "curseEmbrace": return {
					t: "stat",
					txt: `${who} −${-d} (étreinte maudite)`,
					o: {
						...mod,
						k: "malediction_tick"
					}
				};
			}
			return null;
		}
		case "dodgeChanged": {
			const d = e.delta;
			if (d === 0) return null;
			return {
				t: "stat",
				txt: `Esquive de ${name(e.side)} ${d >= 0 ? "+" : ""}${d} %`,
				o: {
					c: e.side,
					k: "esq",
					d
				}
			};
		}
		case "statsSwapped": {
			const [txt, col] = {
				atq: ["échangent leur ATQ", "bleu"],
				hp: ["échangent leurs PV", "rouge"],
				all: ["échangent ATQ et PV", "mixte"]
			}[e.what];
			return {
				t: "stat",
				txt: `${name(e.side)} et ${name(e.with)} ${txt}`,
				o: {
					k: "echange",
					cs: [e.side, e.with],
					col
				}
			};
		}
		case "attackAndHpSwapped": return {
			t: "stat",
			txt: `${name(e.side)} : ATQ et PV échangés`,
			o: {
				k: "echange",
				c: e.side
			}
		};
		case "statusEnded": {
			const [k, sentence] = STATUS_ENDED[e.status];
			return {
				t: "finstatut",
				txt: sentence(name(e.side)),
				o: {
					c: e.side,
					k
				}
			};
		}
		case "statusDispelled": return {
			t: "finstatut",
			txt: `${DISPELLED_LABELS[e.status] || e.status} dissipé${e.status === "annule" ? "e" : ""}`,
			o: {
				c: e.side,
				k: e.status === "annule" ? "etourdi" : e.status
			}
		};
		case "purified": {
			const detail = e.removedSomething ? e.stunned ? " (sauf l'étourdissement)" : "" : e.stunned ? " (l'étourdissement reste)" : " (rien à retirer)";
			return {
				t: "statut",
				txt: `${name(e.side)} est purifié${detail} !`,
				o: {
					c: e.side,
					k: "purif"
				}
			};
		}
		case "rageStarted": return {
			t: "statut",
			txt: `${name(e.side)} entre en rage ! (+${e.bonus} dégâts par coup, ${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "rage"
			}
		};
		case "regenStarted": return {
			t: "statut",
			txt: `${name(e.side)} se régénère (+${e.amount} PV par tour, ${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "regen"
			}
		};
		case "regenEnded": return {
			t: "statut",
			txt: `La régénération de ${name(e.side)} se termine`
		};
		case "curseApplied": return {
			t: "statut",
			txt: `${name(e.side)} est maudit${e.stacked ? " à nouveau" : ""} (ATQ −${e.amount} pendant ${turns(e.turns)}${e.count > 1 ? `, ${e.count} malédictions` : ""}) !`,
			o: {
				c: e.side,
				k: "malediction",
				n: e.count
			}
		};
		case "bleedApplied": return {
			t: "statut",
			txt: `${name(e.side)} saigne${e.stacked ? " encore plus" : ""} (saignement ${lvl(e.level)} : ${fr(e.pct)} % des PV max par tour, soins −${e.healReduction} %, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "saignement",
				n: e.level
			}
		};
		case "dotApplied": return {
			t: "statut",
			txt: e.kind === "poison" ? `${name(e.side)} est empoisonné${e.stacked ? " encore plus fort" : ""} (poison ${lvl(e.level)} : ${fr(e.value)} dégâts par tour, ${turns(e.turns)}) !` : `${name(e.side)} brûle${e.stacked ? " encore plus fort" : ""} (brûlure ${lvl(e.level)} : ${fr(e.value)} % des PV max par tour, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: e.kind === "poison" ? "poison" : "brulure",
				n: e.level
			}
		};
		case "fatigueApplied": return {
			t: "statut",
			txt: `${name(e.side)} est fatigué${e.stacked ? " encore plus" : ""} (fatigue ${lvl(e.level)} : ATQ −${e.amount}, soit ${fr(e.pct)} %, ${turns(e.turns)})${e.afterRage ? " après la rage" : ""} !`,
			o: {
				c: e.side,
				k: "fatigue",
				n: e.level
			}
		};
		case "frozen": return {
			t: "statut",
			txt: e.level >= 3 ? `${name(e.side)} est pris dans la glace (gel 3/3) : il n'attaquera pas à son prochain tour, puis la glace éclatera !` : e.level === 2 ? `${name(e.side)} est gelé (gel 2/3${e.held ? ", solidifié : la glace ne peut pas le prendre" : ""} : ${e.cancelChance} % d'attaque annulée, esquive −${e.cancelChance} %, ${turns(e.turns)}) !` : `${name(e.side)} se couvre de givre (gel 1/3 : ${e.cancelChance} % d'attaque annulée, esquive −${e.cancelChance} %, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "gel",
				n: e.level
			}
		};
		case "knellLaid": return {
			t: "statut",
			txt: e.stacked ? `Le Glas de ${name(e.side)} sonne plus fort (Glas ${lvl(e.level)}) : son ombre avance de ${fr(e.speed)} % de ses PV max par tour !` : `Le Glas sonne pour ${name(e.side)} (Glas ${lvl(e.level)}) : une ombre avance sur sa vie (${fr(e.speed)} % de ses PV max par tour) !`,
			o: {
				c: e.side,
				k: "glas",
				v: e.speed,
				n: 3,
				s: e.level
			}
		};
		case "knellRose": return {
			t: "statut",
			txt: `L'ombre du Glas avance sur ${name(e.side)} : ${fr(e.threshold)} % de ses PV max`,
			o: {
				c: e.side,
				k: "glas_monte",
				s: e.threshold
			}
		};
		case "knellReceded": return {
			t: "statut",
			txt: `La purification fait reculer l'ombre du Glas de ${name(e.side)} (${fr(e.threshold)} %, encore ${e.skulls} crâne${e.skulls > 1 ? "s" : ""})`,
			o: {
				c: e.side,
				k: "glas_recul",
				s: e.threshold,
				n: e.skulls
			}
		};
		case "knelled": return {
			t: "statut",
			txt: `LE GLAS A SONNÉ : ${name(e.side)} est emporté par la mort !`,
			o: {
				c: e.side,
				k: "glas_mort"
			}
		};
		case "thawed": return {
			t: "statut",
			txt: e.level > 0 ? `Le feu fait fondre la glace de ${name(e.side)} (gel ${e.level}/3) !` : `Le feu fait fondre la glace de ${name(e.side)} !`,
			o: {
				c: e.side,
				k: "degel",
				n: e.level
			}
		};
		case "fireExtinguished": return {
			t: "statut",
			txt: `La glace éteint le feu de ${name(e.side)} !`,
			o: {
				c: e.side,
				k: "feu_eteint"
			}
		};
		case "frostShattered": return {
			t: "statut",
			txt: e.cause === "fracture" ? `La fracture brise la glace de ${name(e.side)} : elle éclate !` : `La glace de ${name(e.side)} éclate !`,
			o: {
				c: e.side,
				k: "eclat_glace"
			}
		};
		case "rooted": return {
			t: "statut",
			txt: e.variant === "epineux" ? `${name(e.side)} est enraciné${e.stacked ? " plus longtemps" : ""} (enracinement épineux : ${e.val} dégâts à chaque frappe qu'il porte, ${turns(e.turns)}) !` : e.variant === "empoisonne" ? `${name(e.side)} est enraciné${e.stacked ? " plus longtemps" : ""} (enracinement empoisonné : chaque frappe qu'il porte l'empoisonne, poison ${lvl(e.level)}, ${turns(e.turns)}) !` : `${name(e.side)} est enraciné${e.stacked ? " plus longtemps" : ""} (enracinement inhibiteur : pas d'ultime, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "enracinement",
				s: e.variant
			}
		};
		case "rootEnded": return {
			t: "finstatut",
			txt: `L'enracinement ${ROOT_NAMES[e.variant]} de ${name(e.side)} se défait`,
			o: {
				c: e.side,
				k: "enracinement",
				s: e.variant
			}
		};
		case "ultimateHeld": return {
			t: "statut",
			txt: `Les racines retiennent ${name(e.side)} : son ultime attend`,
			o: {
				c: e.side,
				k: "ultime_retenu"
			}
		};
		case "contaminated": return {
			t: "statut",
			txt: `${name(e.side)} est contaminé${e.stacked ? " à nouveau" : ""} (ses statuts négatifs durent un tour de plus, ${turns(e.turns)})${e.prolonged ? ` : ${e.prolonged} statut${e.prolonged > 1 ? "s" : ""} prolongé${e.prolonged > 1 ? "s" : ""}` : ""} !`,
			o: {
				c: e.side,
				k: "contamination",
				n: e.prolonged
			}
		};
		case "vaporized": return {
			t: "statut",
			txt: `VAPORISATION ! L'eau et le feu se rencontrent sur ${name(e.side)} : ${{
				burn: "la brûlure part",
				blaze: "l'embrasement part",
				both: "l'embrasement et la brûlure partent"
			}[e.what]} en vapeur`,
			o: {
				c: e.side,
				k: "vaporisation"
			}
		};
		case "layerGained": return {
			t: "statut",
			txt: `${name(e.side)} se couvre de roche (sédimentation ${e.layers}/3)`,
			o: {
				c: e.side,
				k: "couche",
				n: e.layers
			}
		};
		case "shieldRaised": return {
			t: "statut",
			txt: `La roche de ${name(e.side)} se fait bouclier : +${e.amount} (bouclier ${e.total})`,
			o: {
				c: e.side,
				k: "bouclier",
				n: e.amount,
				v: e.total
			}
		};
		case "shieldAbsorbed": return {
			t: "statut",
			txt: `Le bouclier de ${name(e.side)} encaisse ${e.amount} dégâts${e.left > 0 ? ` (reste ${e.left})` : " et se brise"}`,
			o: {
				c: e.side,
				k: "bouclier_encaisse",
				n: e.amount,
				v: e.left
			}
		};
		case "chargeGained": return {
			t: "statut",
			txt: `La terre gronde sous ${name(e.side)} (charge sismique ${e.charges}/3)`,
			o: {
				c: e.side,
				k: "charge",
				n: e.charges
			}
		};
		case "seismicStrike": return {
			t: "statut",
			txt: e.dodged ? `La terre frappe sous ${name(e.target)}, qui l'esquive !` : `La terre se soulève sous ${name(e.target)} : réplique sismique de ${name(e.side)} !`,
			o: {
				c: e.side,
				k: e.dodged ? "replique_esquivee" : "replique",
				to: e.target
			}
		};
		case "weakened": return {
			t: "statut",
			txt: `${name(e.side)} est affaibli${e.stacked ? " plus longtemps" : ""} (dégâts reçus +${fr(e.pct)} %, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "faiblesse"
			}
		};
		case "fractured": return {
			t: "statut",
			txt: `${name(e.side)} est fracturé${e.stacked ? " encore plus" : ""} (fracture ${lvl(e.level)} : ${fr(e.chance)} % de se blesser en attaquant, ${fr(e.atqPct)} % de son ATQ, ${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "fracture",
				n: e.level
			}
		};
		case "solidified": return {
			t: "statut",
			txt: `${name(e.side)} se solidifie (${turns(e.turns)}) : insensible à l'étourdissement`,
			o: {
				c: e.side,
				k: "solide"
			}
		};
		case "solidBroken": return {
			t: "statut",
			txt: `La solidification de ${name(e.side)} se brise !`,
			o: {
				c: e.side,
				k: "solide_brise"
			}
		};
		case "stunned": return {
			t: "statut",
			txt: e.by === "effect" ? `${name(e.side)} est étourdi (${turns(e.turns)}) !` : `${name(e.side)} est étourdi${e.turns > 1 ? ` (${e.turns} tours)` : ""} !`,
			o: {
				c: e.side,
				k: "etourdi"
			}
		};
		case "stunResisted": return {
			t: "statut",
			txt: `${name(e.side)} résiste à l'étourdissement (${e.chance} % de chances${e.attempts > 1 ? ", " + e.attempts + " tentatives" : ""})`,
			o: { c: e.side }
		};
		case "stunBlockedBySolid": return {
			t: "statut",
			txt: `${name(e.side)} est solidifié : l'étourdissement n'a aucun effet`,
			o: {
				c: e.side,
				k: "solide_bloque"
			}
		};
		case "breathed": return {
			t: "souffle",
			txt: `${name(e.side)} crache un souffle ${BREATH_NAMES[e.element]}${e.index > 1 ? ` (souffle n°${e.index})` : ""} !`,
			o: {
				c: e.target,
				from: e.side,
				el: e.element,
				...e.index > 1 ? { n: e.index } : {}
			}
		};
		case "breathDodged": return {
			t: "esquive",
			txt: `${name(e.side)} esquive le souffle !`,
			o: { c: e.side }
		};
		case "breathBlocked": return {
			t: "bloque",
			txt: `Le souffle de ${name(e.by)} est bloqué`,
			o: { c: e.side }
		};
		case "missileFired": return e.returned ? {
			t: "missile",
			txt: `${name(e.from)} renvoie le missile !`,
			o: {
				c: e.side,
				from: e.from,
				n: e.index,
				tot: e.of,
				retour: 1
			}
		} : {
			t: "missile",
			txt: `${name(e.from)} tire un missile${e.of > 1 ? ` (${e.index}/${e.of})` : ""} !`,
			o: {
				c: e.side,
				from: e.from,
				n: e.index,
				tot: e.of
			}
		};
		case "missileDodged": return {
			t: "esquive",
			txt: `${name(e.side)} esquive le missile : il explose à côté !`,
			o: {
				c: e.side,
				k: "missile_esq"
			}
		};
		case "missileBlocked": return {
			t: "bloque",
			txt: `Le missile de ${name(e.by)} est bloqué`,
			o: { c: e.side }
		};
		case "detonated": {
			const o = {
				c: e.side,
				from: e.from,
				parts: e.parts
			};
			switch (e.explosion) {
				case "detonation": return {
					t: "detonation",
					txt: `${BOOM} DÉTONATION sur ${name(e.side)} !`,
					o
				};
				case "missile": return {
					t: "detonation",
					txt: `${BOOM} Le missile explose sur ${name(e.side)} !`,
					o: {
						...o,
						mis: 1
					}
				};
				case "missileBeside": return {
					t: "detonation",
					txt: `${BOOM} Le missile explose à côté de ${name(e.side)} !`,
					o: {
						...o,
						mis: 1,
						esq: 1
					}
				};
				case "missileReturned": return {
					t: "detonation",
					txt: `${BOOM} Le missile renvoyé explose sur ${name(e.side)} !`,
					o: {
						...o,
						mis: 1
					}
				};
			}
			return null;
		}
		case "statusExploded": return {
			t: "finstatut",
			txt: `${EXPLODED[e.status]} de ${name(e.side)} explose`,
			o: {
				c: e.side,
				k: e.status
			}
		};
		case "detonationEmpty": return {
			t: "statut",
			txt: `${name(e.side)} n'a aucun statut à faire exploser`,
			o: {
				c: e.side,
				k: "deto_rien"
			}
		};
		case "detonationDampened": return {
			t: "statut",
			txt: `${name(e.side)} est solidifié : la détonation est amortie de moitié`,
			o: {
				c: e.side,
				k: "solide_bloque"
			}
		};
		case "breathResisted": return {
			t: "statut",
			txt: `${name(e.side)} résiste au souffle (${e.chance} % de chances)`,
			o: { c: e.side }
		};
		case "attackEffectGranted": return {
			t: "statut",
			txt: `L'attaque de ${name(e.side)} peut maintenant ${ATTACK_EFFECT_VERBS[e.effect]} (${e.chance} %)`
		};
		case "executionPrepared": return {
			t: "statut",
			txt: `L'attaque de ${name(e.side)} peut maintenant marquer la cible (${e.chance} %)`,
			o: {
				c: e.side,
				k: "exec_prep"
			}
		};
		case "markReceived": return {
			t: "statut",
			txt: `${name(e.side)} reçoit une marque d'exécution (${e.marks}/3)`,
			o: {
				c: e.side,
				k: "marque",
				n: e.marks
			}
		};
		case "marksLost": return {
			t: "finstatut",
			txt: `${name(e.side)} perd ${e.count} marque${e.count > 1 ? "s" : ""} d'exécution (${e.marks}/3)`,
			o: {
				c: e.side,
				k: "marque",
				n: e.marks
			}
		};
		case "executed": return {
			t: "statut",
			txt: `${name(e.side)} est EXÉCUTÉ !`,
			o: {
				c: e.side,
				k: "execution"
			}
		};
		case "swallowPrepared": return {
			t: "statut",
			txt: `L'attaque de ${name(e.side)} peut maintenant préparer un avalage`,
			o: {
				c: e.side,
				k: "aval_prep"
			}
		};
		case "swallowMarkReceived": return {
			t: "statut",
			txt: `${name(e.side)} reçoit ${e.marks === 1 ? `la fourchette ${FORK}` : `le couteau ${KNIFE}`} (avalage ${e.marks}/2)`,
			o: {
				c: e.side,
				k: "av_marque",
				n: e.marks
			}
		};
		case "swallowFailed": return {
			t: "statut",
			txt: `${name(e.side)} n'a pas assez de PV pour avaler ${name(e.target)} (il faut ${e.ratio} × son ATQ) : les marques tombent`,
			o: {
				c: e.target,
				k: "av_rate"
			}
		};
		case "swallowed": return {
			t: "statut",
			txt: `${name(e.side)} AVALE ${name(e.target)} !`,
			o: {
				c: e.side,
				k: "avale",
				cible: e.target
			}
		};
		case "statusesTransferred": return {
			t: "statut",
			txt: `Les statuts de ${name(e.from)} passent à ${name(e.side)}, plus forts (un niveau de plus) !`,
			o: {
				c: e.side,
				k: "av_transfert",
				from: e.from,
				ks: e.kinds
			}
		};
		case "statusesShared": {
			const list = (ks) => ks.map((k) => SHARED_NAMES[k] ?? k).join(", ");
			return {
				t: "statut",
				txt: e.mode === "swap" ? e.given.length || e.taken.length ? `${name(e.side)} et ${name(e.with)} échangent leurs statuts négatifs${e.given.length ? ` (${list(e.given)} passent à ${name(e.with)})` : ""}${e.taken.length ? ` (${list(e.taken)} passent à ${name(e.side)})` : ""} !` : `${name(e.side)} veut échanger les statuts négatifs, mais aucun n'en a` : e.mode === "share" ? e.given.length ? `${name(e.side)} partage ses statuts négatifs avec ${name(e.with)} (${list(e.given)}) !` : `${name(e.side)} n'a aucun statut négatif à partager` : e.copied.length ? `${name(e.side)} copie les statuts de ${name(e.with)} (${list(e.copied)}) !` : `${name(e.with)} n'a aucun statut à copier`,
				o: {
					c: e.side,
					k: "partage_statuts",
					with: e.with,
					mode: e.mode,
					given: e.given,
					taken: e.taken,
					copied: e.copied
				}
			};
		}
		case "gagged": return {
			t: "statut",
			txt: `${name(e.side)} est piégé par un gag${e.stacked ? " (encore plus longtemps)" : ""} : marteau ${e.hammer} %, TNT ${e.tnt} %, peau de banane ${e.banana} % (${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "gag"
			}
		};
		case "summoned": return {
			t: "statut",
			txt: e.hp > 0 ? `${name(e.side)} invoque ${SUMMON_NAMES[e.kind]} (${e.kind === "support" ? `soigne ${e.power} PV par tour` : e.kind === "protector" ? "protège son maître" : `${e.atq} ATQ`}, ${e.hp} PV${e.turns > 0 ? `, ${turns(e.turns)}` : ""})` : `${name(e.side)} invoque ${SUMMON_NAMES[e.kind]} (${SUMMON_POWER[e.kind](e.power)}${e.kind === "protector" ? "" : `, ${turns(e.turns)}`})`,
			o: {
				c: e.side,
				k: "invocation",
				id: e.uid,
				s: e.kind,
				nom: e.name,
				n: e.power,
				tours: e.turns,
				catq: e.atq,
				cpv: e.hp
			}
		};
		case "transformed": return {
			t: "statut",
			txt: e.back ? `${name(e.side)} reprend sa forme d'origine` : e.dying ? `Au lieu de tomber, la carte se transforme ! ${e.name} entre en scène (${e.atq} ATQ, ${e.hp}/${e.maxHp} PV)` : `Transformation ! ${e.name} entre en scène (${e.atq} ATQ, ${e.hp}/${e.maxHp} PV)`,
			o: {
				c: e.side,
				k: "transformation",
				id: e.form,
				nom: e.name,
				img: e.image,
				anim: e.anim,
				...e.dying ? { mort: 1 } : {}
			}
		};
		case "itemWorn": return {
			t: "statut",
			txt: `${name(e.side)} ${e.forged ? "forge et " : ""}s'équipe ${e.slot === "arme" ? e.val > 0 ? `d'une arme (+${e.val} ATQ${e.uses > 0 ? `, ${e.uses} attaques` : ""})` : "d'une arme" : e.val > 0 ? `d'une protection (${e.val})` : "d'une protection"}${e.replaced ? ", qui remplace l'ancienne" : ""}`,
			o: {
				c: e.side,
				k: "equipement",
				s: e.slot,
				nom: e.name,
				img: e.image,
				coul: e.color,
				rar: e.rarity,
				n: e.val,
				tours: e.uses,
				f: e.forged ? 1 : 0
			}
		};
		case "itemAbsorbed": return {
			t: "statut",
			txt: `${name(e.side)}, arme vivante, absorbe ${e.slot === "arme" ? "l'arme" : "la protection"} : +${e.gain} ${e.slot === "arme" ? "ATQ" : "PV"}`,
			o: {
				c: e.side,
				k: "equipement_absorbee",
				s: e.slot,
				n: e.gain
			}
		};
		case "equipmentAbsorbed": return {
			t: "bloque",
			txt: `La protection de ${name(e.side)} encaisse ${e.amount} dégâts (reste ${e.left})`,
			o: {
				c: e.side,
				k: "equipement_absorbe",
				n: e.amount,
				reste: e.left
			}
		};
		case "equipmentBroken": return {
			t: "finstatut",
			txt: `${e.slot === "arme" ? "L'arme" : "La protection"} de ${name(e.side)} ${e.reason === "destroyed" ? "est brisée" : e.reason === "used" ? "est usée et se brise" : "cède"}`,
			o: {
				c: e.side,
				k: "equipement_fin",
				s: e.slot,
				r: e.reason
			}
		};
		case "equipmentStolen": return {
			t: "statut",
			txt: `${name(e.side)} vole ${e.slot === "arme" ? "l'arme" : "la protection"} de ${name(e.from)}`,
			o: {
				c: e.side,
				k: "equipement_vol",
				s: e.slot,
				de: e.from
			}
		};
		case "equipmentForged": return {
			t: "statut",
			txt: `${name(e.side)} forge ${e.slot === "arme" ? "son arme" : "sa protection"} : ${e.from} → ${e.to} (forge ${e.level}/${e.max})`,
			o: {
				c: e.side,
				k: "equipement_forge",
				s: e.slot,
				n: e.to,
				de: e.from
			}
		};
		case "summonLightning": return {
			t: "statut",
			txt: e.result === "charged" ? `L'éclair rebondit sur la créature de ${name(e.side)} et la charge` : `L'éclair frappe la créature déjà chargée de ${name(e.side)}`,
			o: {
				c: e.side,
				k: "invocation_foudre",
				id: e.uid,
				r: e.result
			}
		};
		case "summonStatus": return {
			t: "statut",
			txt: `La créature de ${name(e.side)} subit ${CREATURE_STATUS_NAMES[e.status]} (niveau ${[
				"I",
				"II",
				"III"
			][e.level - 1] ?? e.level}, ${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "invocation_statut",
				id: e.uid,
				s: e.status,
				n: e.level,
				tours: e.turns
			}
		};
		case "summonHurt": return {
			t: "degats",
			txt: `La créature de ${name(e.side)} perd ${e.amount} PV (reste ${e.left})`,
			o: {
				c: e.side,
				k: "invocation_blessee",
				id: e.uid,
				n: e.amount,
				reste: e.left
			}
		};
		case "summonRefused": return {
			t: "statut",
			txt: `${name(e.side)} ne peut pas invoquer une créature de plus`,
			o: {
				c: e.side,
				k: "invocation_refusee",
				s: e.kind
			}
		};
		case "summonActed": return {
			t: e.kind === "support" ? "statut" : "degats",
			txt: e.kind === "support" ? `La créature de ${name(e.side)} le soigne` : `La créature de ${name(e.side)} attaque : ${e.amount} dégâts`,
			o: {
				c: e.side,
				k: "invocation_action",
				id: e.uid,
				s: e.kind,
				n: e.amount
			}
		};
		case "summonSkipped": return {
			t: "statut",
			txt: `La créature de ${name(e.side)} ${e.reason === "frost" ? "est prise dans la glace" : "est étourdie"} et n'agit pas`,
			o: {
				c: e.side,
				k: "invocation_bloquee",
				id: e.uid,
				r: e.reason
			}
		};
		case "summonAbsorbed": return {
			t: "bloque",
			txt: `La créature protectrice de ${name(e.side)} encaisse ${e.amount} dégâts (reste ${e.left})`,
			o: {
				c: e.side,
				k: "invocation_absorbe",
				id: e.uid,
				n: e.amount,
				reste: e.left
			}
		};
		case "summonEnded": return {
			t: "finstatut",
			txt: `La créature de ${name(e.side)} ${SUMMON_ENDS[e.reason]}`,
			o: {
				c: e.side,
				k: "invocation_fin",
				id: e.uid,
				r: e.reason
			}
		};
		case "summonSacrificed": return {
			t: "statut",
			txt: `${name(e.side)} sacrifie sa créature${e.mode === "puissance" ? ` : +${e.amount} % sur son prochain coup` : e.mode === "soin" ? "" : " pour se purifier"}`,
			o: {
				c: e.side,
				k: "invocation_sacrifice",
				id: e.uid,
				m: e.mode,
				n: e.amount
			}
		};
		case "charmed": return {
			t: "statut",
			txt: `${name(e.side)} est charmé${e.stacked ? " encore plus longtemps" : ""} (${turns(e.turns)}) : il n'ose plus frapper de toutes ses forces`,
			o: {
				c: e.side,
				k: "charme",
				n: e.turns,
				st: e.stacked ? 1 : 0
			}
		};
		case "charmResisted": return {
			t: "statut",
			txt: `${name(e.side)} résiste au charme de ${name(e.by)} !`,
			o: {
				c: e.side,
				k: "charme_rate",
				by: e.by
			}
		};
		case "charmBroken": return {
			t: "finstatut",
			txt: `La rage de ${name(e.side)} brise le charme !`,
			o: {
				c: e.side,
				k: "charme"
			}
		};
		case "charmHeld": return {
			t: "statut",
			txt: `CHARMÉ ! ${name(e.side)} n'ose pas frapper ${name(e.target)} : ${e.pct} % de son coup (${e.before} → ${e.after})`,
			o: {
				c: e.side,
				k: "charme_coup",
				cible: e.target,
				p: e.pct,
				n: e.after
			}
		};
		case "skinGained": return {
			t: "statut",
			txt: `${name(e.side)} se couvre d'une ${SKIN_NAMES[e.status]} (${e.chance} % par coup reçu${e.turns ? `, ${turns(e.turns)}` : ""}) : qui la touche le paie !`,
			o: {
				c: e.side,
				k: "peau",
				s: e.status,
				n: e.turns
			}
		};
		case "skinContact": return {
			t: "statut",
			txt: `CONTACT ! ${name(e.attacker)} touche ${theSkin(e.status)} de ${name(e.side)}`,
			o: {
				c: e.side,
				k: "peau_contact",
				s: e.status,
				to: e.attacker
			}
		};
		case "skinEnded": return {
			t: "finstatut",
			txt: `${TheSkin(e.status)} de ${name(e.side)} tombe`,
			o: {
				c: e.side,
				k: "peau",
				s: e.status
			}
		};
		case "gagSprung": return {
			t: "statut",
			txt: {
				marteau: `GAG ! Un marteau géant s'abat sur ${name(e.side)} au lieu de son attaque !`,
				tnt: `GAG ! Une TNT explose sous ${name(e.side)} : son ultime part en fumée !`,
				banane: `GAG ! ${name(e.side)} esquive… et glisse sur une peau de banane !`,
				enclume: `GAG ! ${name(e.side)} bloque… et une enclume lui tombe dessus !`
			}[e.gag],
			o: {
				c: e.side,
				k: `gag_${e.gag}`
			}
		};
		case "distorted": {
			const list = (ks) => ks.map((k) => SHARED_NAMES[k] ?? k).join(", ");
			const parts = [
				e.turned.length ? `${list(e.turned)} se retournent contre lui` : "",
				e.weakened.length ? `${list(e.weakened)} perdent ${e.loss} %` : "",
				e.removed.length ? `${list(e.removed)} disparaissent` : ""
			].filter(Boolean);
			return {
				t: "statut",
				txt: parts.length ? `${name(e.by)} déforme la réalité de ${name(e.side)} : ${parts.join(" ; ")} !` : `${name(e.by)} tente une distorsion, mais ${name(e.side)} n'a aucun bonus à déformer`,
				o: {
					c: e.side,
					k: "distorsion",
					by: e.by,
					loss: e.loss,
					turned: e.turned,
					weakened: e.weakened,
					removed: e.removed
				}
			};
		}
		case "statusLostToSwallower": return {
			t: "finstatut",
			txt: `${name(e.side)} perd son statut (${e.status})`,
			o: {
				c: e.side,
				k: e.status
			}
		};
		case "spatOut": return {
			t: "statut",
			txt: `${name(e.side)} recrache ${name(e.target)} !`,
			o: {
				c: e.side,
				k: "recrache",
				cible: e.target
			}
		};
		case "digestionStarted": return {
			t: "statut",
			txt: `${name(e.side)} digère : il n'attaquera pas pendant ${turns(e.turns)}`,
			o: {
				c: e.side,
				k: "digere_debut"
			}
		};
		case "transcendenceArmed": return {
			t: "statut",
			txt: `${name(e.side)} porte la Transcendance : elle transcendera au début de son tour ${e.turn}`,
			o: {
				c: e.side,
				k: "transc_prep"
			}
		};
		case "transcendenceLost": return {
			t: "finstatut",
			txt: `${name(e.side)} perd la Transcendance`,
			o: {
				c: e.side,
				k: "transc_prep"
			}
		};
		case "programmed": return {
			t: "statut",
			txt: `${name(e.side)} se programme : ${e.what === "p" ? "passif" : "ultime"} « ${programLabel(e.label, e.effectType, e.drawn)} » (en attente)`,
			o: {
				c: e.side,
				k: "prog",
				quoi: e.what,
				n: e.n
			}
		};
		case "stunnedCannot": return {
			t: "statut",
			txt: `${name(e.side)} est étourdi : ${e.what === "dodge" ? "impossible d'esquiver" : e.what === "riposte" ? "pas de riposte" : "pas de contre-attaque"}`,
			o: {
				c: e.side,
				k: "etourdi_bloque",
				quoi: e.what
			}
		};
		case "programmingActivated": return {
			t: "statut",
			txt: `${name(e.side)} : PROGRAMMATION ACTIVE !`,
			o: {
				c: e.side,
				k: "prog_act"
			}
		};
		case "programmedPassivesAwake": {
			const n = e.count;
			return {
				t: "statut",
				txt: `${n} passif${n > 1 ? "s" : ""} programmé${n > 1 ? "s" : ""} de ${name(e.side)} ${n > 1 ? "s'activent" : "s'active"}`,
				o: {
					c: e.side,
					k: "prog_on"
				}
			};
		}
		case "programmedUltimateInstalled": {
			const u = `${e.uses} utilisation${e.uses > 1 ? "s" : ""}`;
			const d = `${e.delay} tour${e.delay > 1 ? "s" : ""} entre deux`;
			return {
				t: "statut",
				txt: `Ultime programmé de ${name(e.side)} installé : « ${programLabel(e.label, e.effectType, e.drawn)} », ${programTrigger(e.trigger, e.x)} (${u}, ${d})`,
				o: {
					c: e.side,
					k: "prog_ult_pret",
					n: e.n,
					reste: e.uses
				}
			};
		}
		case "programmedUltimate": return {
			t: "ultime",
			txt: `ULTIME programmé de ${name(e.side)} : ${programLabel(e.label, e.effectType, e.drawn)} !`,
			o: {
				c: e.side,
				k: "prog_ult",
				n: e.n,
				reste: e.left
			}
		};
		case "headshot": return {
			t: "statut",
			txt: `HEADSHOT de ${name(e.side)} : +${e.bonus} dégâts${e.forced ? " (cible verrouillée)" : ""} !`,
			o: {
				c: e.side,
				k: "headshot",
				cible: e.target,
				n: e.bonus
			}
		};
		case "criticalHit": return {
			t: "statut",
			txt: `COUP CRITIQUE de ${name(e.side)} : +${e.bonus} dégâts !`,
			o: {
				c: e.side,
				k: "critique",
				cible: e.target,
				n: e.bonus
			}
		};
		case "updraft": return {
			t: "statut",
			txt: `Courant ascendant : le critique de ${name(e.side)} s'envole (+${e.amplified} dégâts), puissance critique ${fr(e.power)} % (×${e.stacks}, ${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "courant",
				n: e.amplified,
				s: e.stacks,
				v: e.power
			}
		};
		case "updraftEnded": return {
			t: "finstatut",
			txt: `Le courant ascendant de ${name(e.side)} retombe`,
			o: {
				c: e.side,
				k: "courant"
			}
		};
		case "bladesLaid": return {
			t: "statut",
			txt: `${e.blades} lame${e.blades > 1 ? "s" : ""} d'air se plante${e.blades > 1 ? "nt" : ""} dans ${name(e.side)} (${e.blades} × ${fr(e.damage)} dégâts dans ${turns(e.turns)})${e.packets > 1 ? ` : ${e.packets} vagues en attente` : ""}`,
			o: {
				c: e.side,
				k: "lames",
				n: e.blades,
				v: e.damage,
				s: e.turns
			}
		};
		case "bladesStruck": return {
			t: e.dodged ? "esquive" : "statut",
			txt: e.dodged ? `${name(e.side)} esquive les lames d'air !` : `CISAILLEMENT ! ${e.blades} lame${e.blades > 1 ? "s" : ""} d'air frappe${e.blades > 1 ? "nt" : ""} ${name(e.side)}`,
			o: {
				c: e.side,
				k: e.dodged ? "lames_esquivees" : "cisaillement",
				n: e.total
			}
		};
		case "lightningMarked": return {
			t: "statut",
			txt: e.level >= 2 ? `La marque de foudre de ${name(e.side)} passe au niveau II : l'éclair rebondit !` : `${name(e.side)} porte la marque de foudre (niveau I : son prochain coup reçu est amplifié)`,
			o: {
				c: e.side,
				k: "foudre",
				n: e.level
			}
		};
		case "lightningStruck": return {
			t: "statut",
			txt: `La foudre frappe ${name(e.target)} : +${e.bonus} dégâts !`,
			o: {
				c: e.side,
				k: "foudre_coup",
				cible: e.target,
				n: e.bonus
			}
		};
		case "lightningBounced": return {
			t: "statut",
			txt: e.result === "empty" ? `L'éclair rebondit vers ${e.slot === "magie" ? "la magie" : "le piège"} de ${name(e.side)}, mais il n'y a rien à frapper` : e.result === "charged" ? `L'éclair charge ${e.slot === "magie" ? "la magie" : "le piège"} de ${name(e.side)}` : `L'éclair frappe ${e.slot === "magie" ? "la magie" : "le piège"} déjà chargé${e.slot === "magie" ? "e" : ""} de ${name(e.side)} : détruit${e.slot === "magie" ? "e" : ""} !`,
			o: {
				c: e.side,
				k: "foudre_rebond",
				s: e.slot,
				r: e.result
			}
		};
		case "lightningFaded": return {
			t: "finstatut",
			txt: `La marque de foudre de ${name(e.side)} s'éteint`,
			o: {
				c: e.side,
				k: "foudre"
			}
		};
		case "blazeStarted": return {
			t: "statut",
			txt: e.again ? `${name(e.side)} s'embrase de nouveau (${turns(e.turns)}) !` : `${name(e.side)} s'embrase : ATQ +${fr(e.atqPct)} %, chaque coup brûle (brûlure ${lvl(e.burnLevel)}, ${turns(e.burnTurns)}), et se calcine (${turns(e.turns)}) !`,
			o: {
				c: e.side,
				k: "embrasement",
				n: e.turns,
				v: e.atqPct
			}
		};
		case "furyGiven": return {
			t: "statut",
			txt: `${name(e.side)} entre en fureur incandescente : chaque PV perdu le rend plus fort !`,
			o: {
				c: e.side,
				k: "fureur",
				n: 0
			}
		};
		case "furyChanged": return {
			t: "statut",
			txt: e.up ? `La fureur de ${name(e.side)} monte : ATQ +${fr(e.pct)} % !` : e.pct > 0 ? `La fureur de ${name(e.side)} retombe : ATQ +${fr(e.pct)} %` : `La fureur de ${name(e.side)} s'apaise`,
			o: {
				c: e.side,
				k: "fureur",
				n: e.pct,
				up: e.up ? 1 : 0
			}
		};
		case "leechGiven": return {
			t: "statut",
			txt: `${name(e.side)} devient une sangsue toxique (${turns(e.turns)}) : chaque tic de poison de l'adversaire le soigne !`,
			o: {
				c: e.side,
				k: "sangsue"
			}
		};
		case "leechEnded": return {
			t: "finstatut",
			txt: `La sangsue toxique de ${name(e.side)} se détache`,
			o: {
				c: e.side,
				k: "sangsue"
			}
		};
		case "poisonLeeched": return {
			t: "statut",
			txt: `Sangsue toxique : ${name(e.side)} aspire ${fr(e.pct)} % du poison de ${name(e.target)}`,
			o: {
				c: e.side,
				k: "sangsue_soin",
				cible: e.target,
				n: e.amount
			}
		};
		case "venomInjected": return {
			t: "statut",
			txt: e.result === "burst" ? `INJECTION VIRULENTE ! ${name(e.side)} injecte son venin à ${name(e.target)}, déjà au poison III : le venin explose !` : `INJECTION VIRULENTE ! ${name(e.side)} injecte son venin à ${name(e.target)}`,
			o: {
				c: e.target,
				k: "injection",
				by: e.side,
				r: e.result
			}
		};
		case "overloaded": return {
			t: "statut",
			txt: e.again ? `${name(e.side)} se surcharge de nouveau (${turns(e.turns)}) !` : `SURCHARGE ! ${name(e.side)} s'électrocute : ATQ −${fr(e.atqPct)} %, ${fr(e.chainPct)} % de chances d'enchaîner (jusqu'à ${e.strikes} coups), chaque coup pose la foudre (${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "surcharge",
				n: e.turns
			}
		};
		case "overloadEnded": return {
			t: "finstatut",
			txt: `La surcharge de ${name(e.side)} retombe`,
			o: {
				c: e.side,
				k: "surcharge"
			}
		};
		case "voltCharged": return {
			t: "statut",
			txt: e.full ? `L'accumulateur de ${name(e.side)} est plein (${e.charges}/${e.need}) : sa prochaine attaque est chargée !` : `${name(e.side)} accumule une charge (${e.charges}/${e.need})`,
			o: {
				c: e.side,
				k: "volt",
				n: e.charges,
				plein: e.full ? 1 : 0
			}
		};
		case "discharged": return {
			t: "statut",
			txt: `DÉCHARGE ! L'attaque de ${name(e.side)} fait +${fr(e.pct)} % de dégâts`,
			o: {
				c: e.side,
				k: "decharge"
			}
		};
		case "embraceGiven": return {
			t: "statut",
			txt: `${name(e.side)} resserre son étreinte maudite : chaque attaque de l'adversaire maudit lui coûte de l'ATQ !`,
			o: {
				c: e.side,
				k: "etreinte"
			}
		};
		case "willBroken": return {
			t: "statut",
			txt: e.lost > 0 ? `BRISURE DE VOLONTÉ ! ${name(e.target)} a perdu ${e.lost} ATQ aux malédictions : ${name(e.side)} le brise (${e.amount} dégâts)` : `Brisure de volonté : ${name(e.target)} n'a rien perdu aux malédictions, rien à briser`,
			o: {
				c: e.target,
				k: "brisure",
				by: e.side
			}
		};
		case "targetLocked": return {
			t: "statut",
			txt: `VERROUILLAGE TOTAL ! ${name(e.side)} est verrouillé : les ${e.uses} prochains coups de ${name(e.by)} sont des headshots`,
			o: {
				c: e.side,
				k: "cible",
				by: e.by,
				n: e.uses
			}
		};
		case "targetKept": return {
			t: "statut",
			txt: `Visée maintenue : ${name(e.by)} garde ${name(e.side)} dans son viseur !`,
			o: {
				c: e.side,
				k: "visee",
				by: e.by
			}
		};
		case "blazeEnded": return {
			t: "finstatut",
			txt: e.by === "ice" ? `La glace éteint l'embrasement de ${name(e.side)} !` : e.by === "water" ? `L'eau éteint l'embrasement de ${name(e.side)} !` : `L'embrasement de ${name(e.side)} s'éteint`,
			o: {
				c: e.side,
				k: "embrasement",
				s: e.by
			}
		};
		case "targeted": return {
			t: "statut",
			txt: `${name(e.by)} prend ${name(e.side)} pour cible (${turns(e.turns)}) : ses coups seront des headshots${e.consume ? " (la marque saute au premier)" : ""}`,
			o: {
				c: e.side,
				k: "cible",
				from: e.by,
				n: e.turns
			}
		};
		case "targetMissed": return {
			t: "statut",
			txt: `${name(e.by)} manque sa cible`,
			o: {
				c: e.side,
				k: "cible_rate",
				from: e.by
			}
		};
		case "targetEnded": return {
			t: "finstatut",
			txt: `${name(e.side)} n'est plus ciblé`,
			o: {
				c: e.side,
				k: "cible"
			}
		};
		case "mistRaised": return {
			t: "statut",
			txt: e.level >= 2 ? `La brume de ${name(e.side)} tourbillonne : vent tourné (le prochain statut sera renvoyé, ${turns(e.turns)})` : `${name(e.side)} s'entoure de brume : protégé des statuts négatifs (${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "brume",
				n: e.level
			}
		};
		case "mistMissed": return {
			t: "statut",
			txt: `La brume de ${name(e.side)} ne prend pas`,
			o: {
				c: e.side,
				k: "brume_rate"
			}
		};
		case "mistBlocked": return {
			t: "statut",
			txt: `La brume protège ${name(e.side)} : ${MISTED_ART[e.status]} se dissipe !`,
			o: {
				c: e.side,
				k: "brume_bloque",
				s: e.status
			}
		};
		case "mistReturned": return {
			t: "statut",
			txt: `Vent tourné ! La brume de ${name(e.side)} renvoie ${MISTED_ART[e.status]} à ${name(e.to)}`,
			o: {
				c: e.side,
				k: "brume_renvoi",
				to: e.to,
				s: e.status
			}
		};
		case "mistFaded": return {
			t: "finstatut",
			txt: `La brume de ${name(e.side)} se dissipe`,
			o: {
				c: e.side,
				k: "brume"
			}
		};
		case "parasiteLinked": return {
			t: "statut",
			txt: e.stacked ? `Un lien parasitaire de plus s'accroche à ${name(e.side)} (${e.links} liens) : encore ${e.pct} % de ses soins iront à ${name(e.to)} (${turns(e.turns)})` : `Un lien parasitaire s'accroche à ${name(e.side)} : ${e.pct} % de ses soins iront à ${name(e.to)} (${turns(e.turns)})`,
			o: {
				c: e.side,
				k: "lien",
				to: e.to,
				n: e.turns,
				nb: e.links
			}
		};
		case "parasiteFed": return {
			t: "statut",
			txt: `${e.links > 1 ? `Les ${e.links} liens parasitaires détournent` : "Le lien parasitaire détourne"} ${e.amount} PV de soin de ${name(e.side)} vers ${name(e.to)}`,
			o: {
				c: e.side,
				k: "lien_soin",
				to: e.to,
				n: e.amount,
				nb: e.links
			}
		};
		case "parasiteEnded": return {
			t: "finstatut",
			txt: e.links ? `Un lien parasitaire de ${name(e.side)} se détache (encore ${e.links})` : `Le lien parasitaire de ${name(e.side)} se détache`,
			o: {
				c: e.side,
				k: "lien",
				nb: e.links
			}
		};
		case "mutated": return {
			t: "statut",
			txt: `${name(e.side)} MUTE (niveau ${[
				"I",
				"II",
				"III"
			][e.level - 1]}) !`,
			o: {
				c: e.side,
				k: "mutation",
				niv: e.level
			}
		};
		case "moltStarted": return {
			t: "statut",
			txt: `${name(e.side)} entre en mue : elle aura lieu dans ${turns(e.turns)}`,
			o: {
				c: e.side,
				k: "mue_debut",
				n: e.turns
			}
		};
		case "molted": return {
			t: "statut",
			txt: `${name(e.side)} MUE${e.instant ? " instantanément" : ""} : statuts et marques retirés !`,
			o: {
				c: e.side,
				k: "mue"
			}
		};
		case "defenseChanged": {
			const d = e.delta;
			if (d === 0) return null;
			return {
				t: "stat",
				txt: `${e.kind === "block" ? "Chance de blocage" : "Réduction des dégâts"} de ${name(e.side)} +${d} %`,
				o: {
					c: e.side,
					k: "defense",
					s: e.kind,
					d
				}
			};
		}
		case "reductionGranted": return {
			t: "statut",
			txt: `${name(e.side)} se protège : ${e.chance < 100 ? `${e.chance} % de chances de réduire` : "réduit"} les dégâts reçus de ${e.value}${e.points ? "" : " %"}${e.turns ? ` (${turns(e.turns)})` : ""}`,
			o: {
				c: e.side,
				k: "garde",
				n: e.value
			}
		};
		case "reductionEnded": return {
			t: "finstatut",
			txt: `La protection de ${name(e.side)} se dissipe`,
			o: {
				c: e.side,
				k: "garde"
			}
		};
		case "transcended": return {
			t: "statut",
			txt: `${name(e.side)} TRANSCENDE (niveau ${[
				"I",
				"II",
				"III"
			][e.level - 1]}) : vol de vie ${e.lifeSteal} %`,
			o: {
				c: e.side,
				k: "transc",
				niv: e.level
			}
		};
	}
}

//#endregion
//#region ../../packages/journal/src/index.ts
function createJournal() {
	const journal = [];
	const onEvent = (event, view) => {
		const line = project(event, view);
		if (line) journal.push(line);
	};
	return {
		journal,
		onEvent
	};
}
function simuler(pA, pB, opt = {}) {
	const { journal, onEvent } = createJournal();
	return {
		...simulate(pA, pB, opt, onEvent),
		journal
	};
}
function simulerRelais(pA, pB, opt = {}) {
	const { journal, onEvent } = createJournal();
	return {
		...simulateRelay(pA, pB, opt, onEvent),
		journal
	};
}

//#endregion
//#region src/swift-responder.js
const NOM_MONNAIE = "gold";
const REGLES = {
	gain: 50,
	perte: 10,
	nul: 20,
	maxTours: 10
};
const TITRE_MODES = [
	"defi",
	"refuser",
	"accepter",
	"ceintures"
];
const TITRE_TEXTE = ["refuser", "ceintures"];
const TITRE_EMOJI = {
	rare: "🥉",
	epique: "🥈",
	libre: "🥇"
};
function lireDefi(b) {
	const mots = [
		b.division,
		b.adversaire,
		b.message,
		b.texte
	].filter(Boolean).join(" ").split(/\s+/).filter(Boolean);
	let division = "", adversaire = "";
	for (const m of mots) {
		const n = m.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
		if (!division && [
			"rare",
			"epique",
			"libre"
		].includes(n)) division = n;
		else if (!adversaire && n) adversaire = m.replace(/^@/, "");
	}
	return {
		division,
		adversaire
	};
}
const erreurSql = (r, def) => String(r.data && r.data.message || def);
async function championnat(b) {
	const { division, adversaire } = lireDefi(b);
	const id = String(b.twitch_id);
	if (b.mode === "ceintures") {
		const r = await rpc("ceintures_etat", {});
		if (!r.ok) return txt("Championnat indisponible (33-championnat.sql à lancer dans Supabase).", 409);
		const L = (r.data.ceintures || []).map((c) => `${TITRE_EMOJI[c.division]} ${c.nom} : ${c.pseudo ? c.pseudo + (c.defenses ? ` (${c.defenses} défense${c.defenses > 1 ? "s" : ""})` : "") : "vacante"}`);
		return txt("🏆 " + L.join(" · "));
	}
	if (b.mode === "defi") {
		const r = await rpc("titre_defier", {
			p_twitch_id: id,
			p_division: division,
			p_adversaire: adversaire || null
		});
		if (!r.ok) return txt(erreurSql(r, "Défi impossible."), 409);
		const d = r.data;
		return txt(`${TITRE_EMOJI[d.division]} ${d.challenger} défie ${d.adversaire} pour la ${d.nom}${d.pour_champion ? "" : " (vacante)"} ! ${d.adversaire}, tape !accepter pour le combat (relais 3 contre 3) ou !refuser. ${d.heures} h pour répondre.`);
	}
	if (b.mode === "refuser") {
		const r = await rpc("titre_refuser", {
			p_twitch_id: id,
			p_division: division || null
		});
		if (!r.ok) return txt(erreurSql(r, "Refus impossible."), 409);
		const d = r.data;
		if (d.perdue) return txt(`❌ ${d.adversaire} refuse un ${d.refus_max}e combat pour la ${d.nom} : la ceinture lui est retirée, elle est vacante !`);
		return txt(`❌ ${d.adversaire} refuse le défi de ${d.challenger} pour la ${d.nom}` + (d.pour_champion ? ` (refus ${d.refus}/${d.refus_max} : au ${d.refus_max}e, la ceinture est retirée).` : "."));
	}
	const r = await rpc("titre_preparer", {
		p_twitch_id: id,
		p_division: division || null
	});
	if (!r.ok) return txt(erreurSql(r, "Combat impossible."), 409);
	const D = r.data, a = D.a, adv = D.b;
	let res;
	const gain = Number.isFinite(+D.gain) ? +D.gain : 500, perte = Number.isFinite(+D.perte) ? +D.perte : 150;
	try {
		const dos = await dosDe([a.id, adv.id]);
		await ajouterRaretes([...a.deck || [], ...adv.deck || []]);
		const niveaux = await reglesNiveaux(), orage = await reglesOrage(), terrain = await reglesTerrain();
		res = simulerRelais({
			pseudo: a.pseudo,
			deck: a.deck,
			dos: dos[a.id]
		}, {
			pseudo: adv.pseudo,
			deck: adv.deck,
			dos: dos[adv.id]
		}, {
			seed: Math.floor(Math.random() * 1e9),
			regles: {
				...REGLES,
				gain,
				perte,
				nul: perte,
				equipe: 3,
				niveaux,
				orage,
				terrain,
				forgeCartes: await forgeCartes(a.deck, adv.deck),
				arsenal: await arsenal(a.deck, adv.deck)
			}
		});
		if (res && res.regles) {
			delete res.regles.forgeCartes;
			delete res.regles.arsenal;
		}
		res.ceintures = await ceinturesDe([a.id, adv.id]);
	} catch (e) {
		console.error("titre :", String(e));
		return txt("Le combat pour le titre a rencontré une erreur, le défi reste en attente.", 500);
	}
	const w = res.gagnant;
	const c = await rpc("titre_conclure", {
		p_defi: D.id,
		p_gagnant: w,
		p_seed: String(res.seed),
		p_gain_a: res.recompenses[0],
		p_gain_b: res.recompenses[1]
	});
	if (!c.ok) return txt(erreurSql(c, "Combat pour le titre déjà joué."), 409);
	const T = c.data, E = TITRE_EMOJI[D.division];
	try {
		const J = (res.journal.find((e) => e.t === "debut") || {}).joueurs || [];
		let tours = 0;
		for (const e of res.journal) if (e.t === "tour") tours++;
		const deroule = res.journal.filter((e) => e.t !== "debut").map((e) => {
			const o = {
				tour: e.tour,
				t: e.t,
				txt: e.txt
			};
			if (e.c != null) o.c = e.c;
			const j = e.t === "relais" && e.joueurs && e.joueurs[e.c];
			if (j) o.trio = [
				j.carte,
				j.magie,
				j.piege
			];
			return o;
		});
		const h = await rest("historique_combats", {
			method: "POST",
			headers: { Prefer: "return=minimal" },
			body: JSON.stringify({
				mode: "titre",
				joueur_a: a.id,
				joueur_b: adv.id,
				pseudo_a: a.pseudo,
				pseudo_b: adv.pseudo,
				carte_a: J[0] ? J[0].carte : null,
				carte_b: J[1] ? J[1].carte : null,
				magie_a: J[0] ? J[0].magie : null,
				magie_b: J[1] ? J[1].magie : null,
				piege_a: J[0] ? J[0].piege : null,
				piege_b: J[1] ? J[1].piege : null,
				gagnant: w,
				gain_a: res.recompenses[0],
				gain_b: res.recompenses[1],
				tours,
				seed: res.seed,
				deroule
			})
		});
		if (!h.ok) console.error("historique_combats (titre) :", JSON.stringify(h.data));
	} catch (e) {
		console.error("historique_combats (titre) :", String(e));
	}
	const nomW = w === null ? null : w === 0 ? a.pseudo : adv.pseudo, nomL = w === 0 ? adv.pseudo : a.pseudo;
	res.titre = {
		division: D.division,
		nom: D.nom,
		cote: D.pour_champion ? 1 : null,
		nouveau: T.nouveau,
		champion: T.champion
	};
	res.annonce = w === null ? `🤝 Match nul entre ${a.pseudo} et ${adv.pseudo} pour la ${D.nom}` + (T.champion ? ` : ${T.champion} garde sa ceinture !` : " : la ceinture reste vacante !") : T.nouveau ? `${E}👑 ${nomW} bat ${nomL} et devient champion de la ${D.nom} !` : `${E}🛡️ ${nomW} bat ${nomL} et conserve la ${D.nom} (${T.defenses} défense${T.defenses > 1 ? "s" : ""}) !`;
	res.annonce += ` (+${res.recompenses[0]} ${NOM_MONNAIE} pour ${a.pseudo}, +${res.recompenses[1]} pour ${adv.pseudo})`;
	const intro = `${E} Combat pour la ${D.nom}${D.pour_champion ? "" : " (vacante)"} : ${a.pseudo} contre ${adv.pseudo}, 3 combattants chacun, jusqu'au KO !`;
	return new Response(JSON.stringify(res), {
		status: 200,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"x-message": encodeURIComponent(intro)
		}
	});
}
const TOURNOI_VERS = [
	"la finale",
	"les demi-finales",
	"les quarts de finale",
	"les huitièmes de finale",
	"les seizièmes de finale"
];
const motCle = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").trim();
async function tournoiChat(b) {
	const mot = motCle([
		b.message,
		b.texte,
		b.adversaire
	].filter(Boolean).join(" ")).split(/\s+/)[0] || "";
	const id = String(b.twitch_id);
	if ([
		"quitter",
		"retirer",
		"desinscrire",
		"desinscription",
		"stop"
	].includes(mot)) {
		const r = await rpc("tournoi_quitter", { p_twitch_id: id });
		if (!r.ok) return txt(erreurSql(r, "Impossible de te retirer du tournoi."), 409);
		if (r.data.abandon) {
			const g = r.data.gagnants || [];
			return txt(`🏳️ ${r.data.pseudo} abandonne le tournoi « ${r.data.tournoi} » : ses matchs restants sont perdus par forfait.` + (g.length ? ` ${g.join(", ")} passe${g.length > 1 ? "nt" : ""} par forfait.` : "") + (r.data.tournoi_fini && r.data.champion ? ` 👑 ${r.data.champion} remporte le tournoi !` : ""));
		}
		return txt(`👋 ${r.data.pseudo} se retire du tournoi « ${r.data.tournoi} » (${r.data.inscrits} inscrit${r.data.inscrits > 1 ? "s" : ""}).`);
	}
	if ([
		"info",
		"infos",
		"etat",
		"tableau",
		"bracket"
	].includes(mot)) {
		const r = await rpc("tournoi_etat", {});
		const T = r.ok && r.data ? r.data.tournoi : null;
		if (!T || !["inscriptions", "en_cours"].includes(T.statut)) return txt("🏆 Aucun tournoi ouvert pour le moment." + (T && T.pseudo_gagnant ? ` Dernier vainqueur : ${T.pseudo_gagnant} (${T.nom}).` : ""));
		if (T.statut === "inscriptions") return txt(`🏆 Tournoi « ${T.nom} » (deck de championnat ${T.ceinture}) : inscriptions ouvertes, ${T.inscrits.length}/${T.max_joueurs} inscrits. Tape !tournoi pour t'inscrire !`);
		const M = (T.matchs || []).find((m) => !m.gagnant && m.a && m.b);
		return txt(`🏆 Tournoi « ${T.nom} » en cours` + (M ? ` : ${M.nom_tour}, ${M.pseudo_a} contre ${M.pseudo_b} (BO${M.format}, ${M.score_a}-${M.score_b}).` : "."));
	}
	const r = await rpc("tournoi_inscrire", { p_twitch_id: id });
	if (!r.ok) return txt(erreurSql(r, "Inscription impossible."), 409);
	const d = r.data;
	return txt(`🏆 ${d.pseudo} s'inscrit au tournoi « ${d.tournoi} » avec son deck de championnat ${d.ceinture} ! (${d.inscrits}/${d.max} inscrits)`);
}
async function pauseTournoi() {
	try {
		const r = await rest("reglages_jeu?cle=eq.tournoi_pause_secondes&select=valeur");
		if (r.ok && Array.isArray(r.data) && r.data[0]) {
			const n = parseFloat(r.data[0].valeur);
			if (Number.isFinite(n) && n >= 0) return Math.min(120, n);
		}
	} catch {}
	return 8;
}
async function tournoiSuivant() {
	const r = await rpc("tournoi_preparer", {});
	if (!r.ok) return txt(erreurSql(r, "Tournoi indisponible (46-tournois.sql à lancer dans Supabase)."), 409);
	const D = r.data, M = D.match;
	const A = D.inverse ? D.b : D.a, B = D.inverse ? D.a : D.b;
	let res;
	try {
		const dos = await dosDe([A.id, B.id]);
		await ajouterRaretes([...A.deck || [], ...B.deck || []]);
		const niveaux = await reglesNiveaux(), orage = await reglesOrage(), terrain = await reglesTerrain();
		res = simulerRelais({
			pseudo: A.pseudo,
			deck: A.deck,
			dos: dos[A.id]
		}, {
			pseudo: B.pseudo,
			deck: B.deck,
			dos: dos[B.id]
		}, {
			seed: Math.floor(Math.random() * 1e9),
			regles: {
				...REGLES,
				gain: 0,
				perte: 0,
				nul: 0,
				equipe: 3,
				niveaux,
				orage,
				terrain,
				forgeCartes: await forgeCartes(A.deck, B.deck),
				arsenal: await arsenal(A.deck, B.deck)
			}
		});
		if (res && res.regles) {
			delete res.regles.forgeCartes;
			delete res.regles.arsenal;
		}
		res.ceintures = await ceinturesDe([A.id, B.id]);
	} catch (e) {
		console.error("tournoi :", String(e));
		return txt("Le combat du tournoi a rencontré une erreur, rien n'est compté : relance le match suivant.", 500);
	}
	const w = res.gagnant;
	const c = await rpc("tournoi_conclure", {
		p_match: M.id,
		p_gagnant: w === null ? null : w === 0 ? A.id : B.id,
		p_seed: String(res.seed)
	});
	if (!c.ok) return txt(erreurSql(c, "Ce combat du tournoi est déjà compté."), 409);
	const T = c.data;
	try {
		const J = (res.journal.find((e) => e.t === "debut") || {}).joueurs || [];
		let tours = 0;
		for (const e of res.journal) if (e.t === "tour") tours++;
		const deroule = res.journal.filter((e) => e.t !== "debut").map((e) => {
			const o = {
				tour: e.tour,
				t: e.t,
				txt: e.txt
			};
			if (e.c != null) o.c = e.c;
			const j = e.t === "relais" && e.joueurs && e.joueurs[e.c];
			if (j) o.trio = [
				j.carte,
				j.magie,
				j.piege
			];
			return o;
		});
		const h = await rest("historique_combats", {
			method: "POST",
			headers: { Prefer: "return=minimal" },
			body: JSON.stringify({
				mode: "tournoi",
				joueur_a: A.id,
				joueur_b: B.id,
				pseudo_a: A.pseudo,
				pseudo_b: B.pseudo,
				carte_a: J[0] ? J[0].carte : null,
				carte_b: J[1] ? J[1].carte : null,
				magie_a: J[0] ? J[0].magie : null,
				magie_b: J[1] ? J[1].magie : null,
				piege_a: J[0] ? J[0].piege : null,
				piege_b: J[1] ? J[1].piege : null,
				gagnant: w,
				gain_a: 0,
				gain_b: 0,
				tours,
				seed: res.seed,
				deroule
			})
		});
		if (!h.ok) console.error("historique_combats (tournoi) :", JSON.stringify(h.data));
	} catch (e) {
		console.error("historique_combats (tournoi) :", String(e));
	}
	const avant = D.inverse ? [M.score_b, M.score_a] : [M.score_a, M.score_b];
	const apres = D.inverse ? [T.score_b, T.score_a] : [T.score_a, T.score_b];
	const nomW = w === null ? null : w === 0 ? A.pseudo : B.pseudo, nomL = w === 0 ? B.pseudo : A.pseudo;
	const nbTours = D.tableau && D.tableau.tours || 1;
	const sc = `${Math.max(...apres)}-${Math.min(...apres)}`;
	res.tournoi = {
		id: D.tournoi,
		nom: D.nom,
		division: D.division,
		ceinture: D.ceinture,
		match: M.id,
		nom_tour: M.nom_tour,
		format: M.format,
		type: D.format || "elimination",
		phase: M.phase || "tableau",
		revanche: !!T.revanche,
		ronde_finie: !!T.ronde_finie,
		num: M.num,
		premiere: M.num === 1,
		lance: !!D.lance,
		avant,
		apres,
		inverse: !!D.inverse,
		match_fini: !!T.match_fini,
		finale: !!T.finale,
		petite: !!T.petite,
		tournoi_fini: !!T.tournoi_fini,
		champion: T.champion || null,
		suite: !!T.suite,
		pause: await pauseTournoi(),
		tableau: D.tableau || null,
		tableau_final: T.tournoi_fini ? T.tableau || null : null
	};
	const bilan = (id) => {
		const x = T.bilans && T.bilans[id];
		return x ? ` (${x.v}-${x.d})` : "";
	};
	const idW = w === 0 ? A.id : B.id, idL = w === 0 ? B.id : A.id;
	const versTxt = (v) => {
		const x = String(v || "le match suivant");
		const l = x.charAt(0).toLowerCase() + x.slice(1);
		return (/^loser/.test(l) ? "au " : /^le /.test(l) ? "" : "en ") + l;
	};
	const suisse = T.format === "suisse" && w !== null && !T.tournoi_fini ? !T.match_fini ? null : T.phase === "suisse" ? `⚔️ ${nomW}${bilan(idW)} bat ${nomL}${bilan(idL)} (${M.nom_tour}).` + (T.qualifies ? ` Fin des rondes suisses : ${T.qualifies.join(", ")} se qualifient pour le tableau final !` : T.ronde_finie ? ` ${M.nom_tour} terminée !` : "") : T.revanche ? `🔥 ${nomW} bat ${nomL} ${sc} en grande finale : chacun a perdu une fois, la revanche décide !` : T.phase === "winner" ? `✅ ${nomW} bat ${nomL} ${sc} et passe ${versTxt(T.vers)} ; ${nomL} descend dans le loser bracket.` : T.phase === "loser" ? `✅ ${nomW} bat ${nomL} ${sc} et passe ${versTxt(T.vers)} ; ${nomL} est éliminé${T.place_perdant ? ` (${T.place_perdant}e place)` : ""}.` : null : null;
	res.annonce = w === null ? `🤝 Match nul entre ${A.pseudo} et ${B.pseudo} (combat ${M.num}) : le combat est rejoué !` : suisse ? suisse : T.tournoi_fini && T.format === "suisse" ? `👑 ${nomW} remporte le tournoi « ${D.nom} » en battant ${nomL} ${sc} (${M.nom_tour}) !` : T.tournoi_fini && !T.petite ? `👑 ${nomW} remporte le tournoi « ${D.nom} » en battant ${nomL} ${sc} en finale !` : T.match_fini && T.petite ? `🥉 ${nomW} bat ${nomL}${M.format > 1 ? " " + sc : ""} en petite finale et prend la 3e place !` + (T.tournoi_fini && T.champion ? ` 👑 ${T.champion} remporte le tournoi « ${D.nom} » !` : "") : T.match_fini ? `✅ ${nomW} bat ${nomL}${M.format > 1 ? " " + sc : ""} et se qualifie pour ${TOURNOI_VERS[nbTours - M.tour - 1] || "le tour suivant"} !` + (T.vers_petite ? ` ${nomL} jouera la petite finale.` : T.troisieme ? ` ${nomL} termine 3e.` : "") : `⚔️ ${nomW} remporte le combat ${M.num} : ${apres[0] === apres[1] ? "égalité " + sc : (apres[0] > apres[1] ? A.pseudo : B.pseudo) + " mène " + sc} (${M.nom_tour}, BO${M.format}).`;
	if (T.prochain && T.match_fini && !T.tournoi_fini) res.annonce += ` Prochain match : ${T.prochain.a} contre ${T.prochain.b} (${T.prochain.nom_tour}).`;
	const intro = `🏆 ${D.lance ? `Le tableau du tournoi « ${D.nom} » est tiré ! ` : `Tournoi « ${D.nom} » · `}${M.nom_tour}${M.format > 1 ? ` (BO${M.format}), combat ${M.num}` : ""} : ${A.pseudo} contre ${B.pseudo}, 3 combattants chacun !`;
	return new Response(JSON.stringify(res), {
		status: 200,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"x-message": encodeURIComponent(intro)
		}
	});
}
const ERREURS = {
	JOUEUR_INCONNU: "Connecte-toi d'abord au site avec Twitch pour jouer.",
	DECK_INVALIDE: "Ton deck n'est plus valide : il faut maintenant 10 cartes (3 combattants, 3 magies, 3 pièges + 1 libre). Complète-le dans l'onglet Mon deck du site !",
	DEJA_JOUE: "Tu as déjà fait ton combat gratuit aujourd'hui, reviens demain !",
	ADVERSAIRE_INCONNU: "Joueur introuvable : il doit s'être connecté au site au moins une fois.",
	ADVERSAIRE_SOI: "Tu ne peux pas te défier toi-même.",
	ADVERSAIRE_SANS_DECK: "Ce joueur n'a pas de deck valide (10 cartes) pour l'instant.",
	AUCUN_ADVERSAIRE: "Aucun adversaire disponible pour l'instant.",
	DEJA_RECLAME: "Tu as déjà récupéré ton booster quotidien, reviens demain !",
	AUCUN_BOOSTER_QUOTIDIEN: "Aucun booster n'est distribué en ce moment."
};
const txt = (m, status = 200) => new Response(m, {
	status,
	headers: { "content-type": "text/plain; charset=utf-8" }
});
const CORS = {
	"Access-Control-Allow-Origin": "*",
	"Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-secret",
	"Access-Control-Allow-Methods": "POST, OPTIONS",
	"Access-Control-Expose-Headers": "x-message"
};
const PAUSE = "🎬 Le jeu est en pause pendant le let's play : ouvre tes boosters et fais tes combats sur le site !";
const EN_LIVE = "Le jeu se joue en live en ce moment : rejoins le stream pour jouer !";
const FERME = "🔒 Le jeu est fermé pour le moment, à bientôt !";
const TOURNOI_EN_COURS = "🏆 Un tournoi est en cours : les autres combats reprennent après la finale !";
function entetes() {
	const K = Deno.env.get("SERVICE_KEY") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
	const h = {
		apikey: K,
		"Content-Type": "application/json"
	};
	if (!K.startsWith("sb_")) h.Authorization = "Bearer " + K;
	return h;
}
async function rpc(nom, args) {
	const U = Deno.env.get("SUPABASE_URL");
	const r = await fetch(`${U}/rest/v1/rpc/${nom}`, {
		method: "POST",
		headers: entetes(),
		body: JSON.stringify(args)
	});
	const t = await r.text();
	let data;
	try {
		data = JSON.parse(t);
	} catch {
		data = t;
	}
	return {
		ok: r.ok,
		data
	};
}
async function rest(chemin, opt = {}) {
	const U = Deno.env.get("SUPABASE_URL");
	const r = await fetch(`${U}/rest/v1/${chemin}`, {
		method: opt.method || "GET",
		headers: {
			...entetes(),
			...opt.headers || {}
		},
		body: opt.body
	});
	const t = await r.text();
	let data;
	try {
		data = JSON.parse(t);
	} catch {
		data = t;
	}
	return {
		ok: r.ok,
		data
	};
}
const jourParis = () => (/* @__PURE__ */ new Date()).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
function debutJourParis() {
	const j = jourParis(), midi = /* @__PURE__ */ new Date(j + "T12:00:00Z");
	const dec = parseInt(midi.toLocaleString("en-GB", {
		timeZone: "Europe/Paris",
		hour: "2-digit",
		hour12: false
	}), 10) - 12;
	return `${j}T00:00:00${dec >= 0 ? "+" : "-"}${String(Math.abs(dec)).padStart(2, "0")}:00`;
}
async function reglesNiveaux() {
	try {
		const r = await rest("reglages_jeu?cle=eq.niveaux_statuts&select=valeur");
		const v = r.ok && Array.isArray(r.data) && r.data[0] ? r.data[0].valeur : "";
		const o = v ? JSON.parse(v) : null;
		return o && typeof o === "object" ? o : void 0;
	} catch {
		return;
	}
}
async function forgeCartes(...decks) {
	if (!JSON.stringify(decks).includes("forge_creation")) return void 0;
	try {
		const r = await rpc("forge_cartes", {});
		return r.ok && Array.isArray(r.data) && r.data.length ? r.data : void 0;
	} catch {
		return;
	}
}
async function arsenal(...decks) {
	const txt = JSON.stringify(decks);
	if (!txt.includes("equipement") && !txt.includes("forge_creation")) return void 0;
	try {
		const r = await rest("equipements?select=id,nom,image,emplacement,val,durabilite,actif,forgeurs,proprietes,raretes(nom,couleur,poids)");
		if (!r.ok || !Array.isArray(r.data)) return void 0;
		return r.data.map(({ raretes, ...x }) => ({
			...x,
			rarete: raretes?.nom ?? null,
			couleur: raretes?.couleur ?? null,
			poids: raretes?.poids ?? null
		}));
	} catch {
		return;
	}
}
async function reglesOrage() {
	const v = {};
	try {
		const r = await rest("reglages_jeu?cle=in.(orage_actif,orage_chance,orage_degats)&select=cle,valeur");
		if (r.ok && Array.isArray(r.data)) r.data.forEach((x) => {
			v[x.cle] = x.valeur;
		});
	} catch {
		return;
	}
	if (String(v.orage_actif) !== "1") return void 0;
	const nb = (x, d, max) => {
		const n = parseFloat(x);
		return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d;
	};
	return {
		chance: nb(v.orage_chance, 10, 100),
		degats: Math.round(nb(v.orage_degats, 18, 1e4))
	};
}
const TERRAINS_REGLAGES = {
	orage: {
		chance: [10, 100],
		degats: [18, 1e4],
		bonus: [10, 1e3]
	},
	essaim: {
		chance: [20, 100],
		niveau: [1, 3],
		tours: [2, 20],
		bonus: [10, 1e3],
		collection: [10, 1e9]
	},
	foret: {
		pct: [3, 100],
		bonus: [6, 100],
		collection: [0, 1e9]
	},
	cathedrale: {
		chance: [15, 100],
		bonus: [10, 100],
		collection: [8, 1e9]
	},
	lune: {
		chance: [20, 100],
		tours: [2, 20],
		bonus: [10, 1e3],
		collection: [1, 1e9]
	},
	sakura: {
		esquive: [10, 100],
		bonus: [20, 100],
		collection: [7, 1e9]
	},
	grimoire: {
		chance: [15, 100],
		bonus: [30, 100],
		collection: [11, 1e9]
	},
	theatre: {
		chance: [20, 100],
		bonus: [15, 100],
		collection: [14, 1e9]
	}
};
async function reglesTerrain(tirer = true) {
	const v = {};
	try {
		const r = await rest("reglages_jeu?cle=like.terrain_*&select=cle,valeur");
		if (r.ok && Array.isArray(r.data)) r.data.forEach((x) => {
			v[x.cle] = x.valeur;
		});
	} catch {
		return;
	}
	const nb = (x, d, max) => {
		const n = parseFloat(x);
		return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d;
	};
	const actif = tirer && String(v.terrain_actif) === "1";
	const out = { tirage: actif ? [{
		terrain: null,
		poids: nb(v.terrain_poids_aucun, 0, 1e3)
	}] : [] };
	for (const [t, champs] of Object.entries(TERRAINS_REGLAGES)) {
		if (actif) out.tirage.push({
			terrain: t,
			poids: nb(v["terrain_poids_" + t], 0, 1e3)
		});
		out[t] = {};
		for (const [k, [d, max]] of Object.entries(champs)) out[t][k] = nb(v["terrain_" + t + "_" + k], d, max);
	}
	return out;
}
async function reglesGains() {
	const v = {};
	try {
		const r = await rest("reglages_jeu?cle=in.(gain_victoire,gain_defaite,gain_nul,multiplicateur_gains,multiplicateur_fin)&select=cle,valeur");
		if (r.ok && Array.isArray(r.data)) r.data.forEach((x) => {
			v[x.cle] = x.valeur;
		});
	} catch {}
	const nb = (x, d) => {
		const n = parseFloat(x);
		return Number.isFinite(n) && n >= 0 ? n : d;
	};
	const fin = v.multiplicateur_fin ? new Date(v.multiplicateur_fin) : null;
	const mult = fin && !isNaN(fin.getTime()) && fin.getTime() < Date.now() ? 1 : Math.min(10, nb(v.multiplicateur_gains, 1));
	return {
		mult,
		gain: Math.round(nb(v.gain_victoire, REGLES.gain) * mult),
		perte: Math.round(nb(v.gain_defaite, REGLES.perte) * mult),
		nul: Math.round(nb(v.gain_nul, REGLES.nul) * mult)
	};
}
async function reglesBounty() {
	const v = {};
	try {
		const r = await rest("reglages_jeu?cle=in.(bounty_actif,bounty_min,bounty_max,bounty_part_gagnant,bounty_chance,bounty_tout,bounty_fin)&select=cle,valeur");
		if (r.ok && Array.isArray(r.data)) r.data.forEach((x) => {
			v[x.cle] = x.valeur;
		});
	} catch {
		return null;
	}
	if (String(v.bounty_actif) !== "1") return null;
	const fin = v.bounty_fin ? new Date(v.bounty_fin) : null;
	if (fin && !isNaN(fin.getTime()) && fin.getTime() < Date.now()) return null;
	const nb = (x, d, max) => {
		const n = parseFloat(x);
		return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : d;
	};
	const min = Math.round(nb(v.bounty_min, 5, 1e5));
	return {
		min,
		max: Math.max(min, Math.round(nb(v.bounty_max, 90, 1e5))),
		part: nb(v.bounty_part_gagnant, 70, 100),
		chance: nb(v.bounty_chance, 30, 100),
		tout: nb(v.bounty_tout, 10, 100)
	};
}
async function limiteMemeAdversaire() {
	try {
		const r = await rest("reglages_jeu?cle=eq.combats_meme_adversaire_par_jour&select=valeur");
		if (r.ok && Array.isArray(r.data) && r.data[0]) {
			const n = parseInt(r.data[0].valeur, 10);
			if (Number.isFinite(n) && n >= 0) return n;
		}
	} catch {}
	return 3;
}
async function combatsEntre(x, y) {
	try {
		const r = await rest(`historique_combats?select=id&cree_le=gte.${encodeURIComponent(debutJourParis())}&or=(and(joueur_a.eq.${x},joueur_b.eq.${y}),and(joueur_a.eq.${y},joueur_b.eq.${x}))`);
		return r.ok && Array.isArray(r.data) ? r.data.length : null;
	} catch {
		return null;
	}
}
async function ajouterRaretes(cartes) {
	try {
		const ids = [...new Set(cartes.map((c) => c && c.id).filter((x) => x != null))];
		if (!ids.length) return;
		const r = await rest(`cartes?id=in.(${ids.join(",")})&select=id,raretes(nom,couleur,poids)`);
		if (!r.ok || !Array.isArray(r.data)) return;
		const m = {};
		r.data.forEach((x) => {
			m[x.id] = Array.isArray(x.raretes) ? x.raretes[0] : x.raretes;
		});
		cartes.forEach((c) => {
			if (c && m[c.id]) c.rar = m[c.id];
		});
	} catch (_) {}
}
async function ceinturesDe(ids) {
	try {
		const r = await rest("ceintures?select=division,champion&champion=not.is.null");
		const L = r.ok && Array.isArray(r.data) ? r.data : [];
		return ids.map((id) => L.filter((c) => c.champion === id).map((c) => c.division));
	} catch {
		return ids.map(() => []);
	}
}
async function dosDe(ids) {
	const out = {};
	try {
		const rj = await rest(`joueurs?id=in.(${ids.join(",")})&select=id,dos_actif`);
		const rd = await rest("dos_cartes?select=id,image,par_defaut");
		const joueurs = rj.ok && Array.isArray(rj.data) ? rj.data : [], dos = rd.ok && Array.isArray(rd.data) ? rd.data : [];
		const base = dos.find((d) => d.par_defaut);
		for (const id of ids) {
			const j = joueurs.find((x) => x.id === id);
			out[id] = ((j && j.dos_actif ? dos.find((d) => d.id === j.dos_actif) : null) || base || {}).image || null;
		}
	} catch {}
	return out;
}
async function tournoiEnCours() {
	try {
		const r = await rest("tournois?statut=eq.en_cours&select=id&limit=1");
		return r.ok && Array.isArray(r.data) && r.data.length > 0;
	} catch {
		return false;
	}
}
async function jeuEnLive() {
	try {
		const r = await rest("reglages_jeu?cle=eq.jeu_live&select=valeur");
		if (r.ok && Array.isArray(r.data) && r.data[0]) return String(r.data[0].valeur) !== "0";
	} catch {}
	return true;
}
async function jeuFerme() {
	try {
		const r = await rest("reglages_jeu?cle=eq.jeu_ferme&select=valeur");
		if (r.ok && Array.isArray(r.data) && r.data[0]) return String(r.data[0].valeur) === "1";
	} catch {}
	return false;
}
async function joueurDuSite(req, corps) {
	const tok = String(corps && corps.jeton || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""));
	if (!tok) return null;
	const U = Deno.env.get("SUPABASE_URL"), A = Deno.env.get("SUPABASE_ANON_KEY") || "sb_publishable_-3cPqDCyE-zhb3z5r6dPhg_DJFKGAI6";
	try {
		const ru = await fetch(`${U}/auth/v1/user`, { headers: {
			apikey: A,
			Authorization: "Bearer " + tok
		} });
		if (!ru.ok) return null;
		const u = await ru.json();
		if (!u || !u.id) return null;
		const rj = await rest(`joueurs?id=eq.${u.id}&select=id,twitch_id,monnaie`);
		const j = rj.ok && Array.isArray(rj.data) ? rj.data[0] : null;
		if (!j || !j.twitch_id) return null;
		let admin = false;
		try {
			const ra = await fetch(`${U}/rest/v1/rpc/is_admin`, {
				method: "POST",
				headers: {
					apikey: A,
					Authorization: "Bearer " + tok,
					"Content-Type": "application/json"
				},
				body: "{}"
			});
			admin = ra.ok && await ra.json() === true;
		} catch {
			admin = false;
		}
		return {
			...j,
			admin
		};
	} catch {
		return null;
	}
}
async function bossCombat(site, b) {
	const p = await rpc("boss_preparer", {
		p_joueur: site.id,
		p_evenement: Number(b.evenement) || 0,
		p_variante: Number(b.variante) || 0
	});
	if (!p.ok) return txt(String(p.data && p.data.message || "Combat de boss impossible."), 409);
	const d = p.data;
	let res;
	try {
		res = simuler({
			pseudo: d.a.pseudo,
			deck: d.a.deck
		}, {
			pseudo: d.b.pseudo,
			deck: d.b.deck
		}, {
			seed: d.seed,
			regles: {
				...REGLES,
				maxTours: 60,
				maxProlong: 0,
				gain: 0,
				perte: 0,
				nul: 0,
				terrain: await reglesTerrain(false),
				forgeCartes: await forgeCartes(d.a.deck, d.b.deck),
				arsenal: await arsenal(d.a.deck, d.b.deck),
				...d.niveaux ? { niveaux: d.niveaux } : {}
			}
		});
		if (res && res.regles) {
			delete res.regles.forgeCartes;
			delete res.regles.arsenal;
		}
	} catch (e) {
		await rpc("boss_conclure", {
			p_essai: d.essai,
			p_gagne: false,
			p_degats: 0
		});
		return txt("Le combat de boss a échoué : " + String(e && e.message || e), 500);
	}
	const fin = res.journal[res.journal.length - 1] || {};
	const depart = +(d.b.deck[0] || {}).pv || 0, reste = Array.isArray(fin.pv) ? Math.max(0, +fin.pv[1] || 0) : depart;
	const degats = Math.max(0, depart - reste), gagne = res.gagnant === 0;
	const c = await rpc("boss_conclure", {
		p_essai: d.essai,
		p_gagne: gagne,
		p_degats: degats
	});
	res.tempete = 4;
	res.boss = {
		gagne,
		degats,
		gain: c.ok ? +c.data || 0 : 0,
		restants: d.restants
	};
	return new Response(JSON.stringify(res), {
		status: 200,
		headers: { "content-type": "application/json; charset=utf-8" }
	});
}
async function prixDuelSite() {
	try {
		const r = await rest("reglages_jeu?cle=eq.duel_site_prix&select=valeur");
		if (r.ok && Array.isArray(r.data) && r.data[0]) {
			const n = parseInt(r.data[0].valeur, 10);
			if (Number.isFinite(n) && n >= 0) return n;
		}
	} catch {}
	return 50;
}
Deno.serve(async (req) => {
	if (req.method === "OPTIONS") return new Response(null, {
		status: 204,
		headers: CORS
	});
	const r = await traiter(req);
	const h = new Headers(r.headers);
	for (const [k, v] of Object.entries(CORS)) h.set(k, v);
	return new Response(r.body, {
		status: r.status,
		headers: h
	});
});
async function traiter(req) {
	let b = {};
	try {
		b = await req.json();
	} catch {
		return txt("Requête illisible.", 400);
	}
	let site = null;
	if (req.headers.get("x-secret") !== Deno.env.get("COMBAT_SECRET")) {
		site = await joueurDuSite(req, b);
		if (!site) return txt("Accès refusé.", 401);
	}
	delete b.jeton;
	const [live, ferme] = await Promise.all([jeuEnLive(), jeuFerme()]);
	if (ferme && !(site && site.admin)) return txt(FERME, 409);
	if (b.mode === "boss") return site ? bossCombat(site, b) : txt("Le combat de boss se joue sur le site.", 409);
	if (site) {
		if (b.mode === "accepter") return txt("Le combat pour le titre se joue en live : accepte le défi dans le chat avec !accepter.", 409);
		if (b.mode === "defi") return txt("Le championnat se joue en live : lance ton défi dans le chat avec !defi.", 409);
		if (String(b.mode || "").trim().startsWith("tournoi")) return txt("Les tournois se jouent en live : inscris-toi dans l'onglet Tournois du site ou avec !tournoi dans le chat.", 409);
		if (live && !site.admin && !TITRE_TEXTE.includes(b.mode)) return txt(EN_LIVE, 409);
		b.twitch_id = site.twitch_id;
	} else if (!live) return txt(PAUSE, 409);
	if (String(b.mode || "").trim() === "tournoi_suivant") return tournoiSuivant();
	if (!b.twitch_id) return txt("Joueur manquant.", 400);
	{
		const m = String(b.mode || "").trim().split(/\s+/);
		if (TITRE_MODES.includes(m[0]) || m[0] === "tournoi") {
			b.mode = m[0];
			if (m.length > 1) b.message = [b.message, ...m.slice(1)].filter(Boolean).join(" ");
		}
	}
	if (b.mode === "tournoi") return tournoiChat(b);
	if ((["defi", "accepter"].includes(b.mode) || !TITRE_MODES.includes(b.mode) && b.mode !== "booster_quotidien") && await tournoiEnCours()) return txt(TOURNOI_EN_COURS, 409);
	if (TITRE_MODES.includes(b.mode)) return championnat(b);
	if (b.mode === "booster_quotidien") {
		const r = await rpc("reclamer_booster_quotidien", { p_twitch_id: String(b.twitch_id) });
		if (!r.ok) {
			const code = String(r.data && r.data.message || "");
			return txt(ERREURS[code] || "Impossible de récupérer le booster quotidien (" + code + ").", 409);
		}
		const d = r.data, liste = (d.detail || []).map((x) => `${x.quantite}× ${x.booster}`).join(", ");
		return txt(`🎁 ${d.pseudo} reçoit ${d.quantite} booster${d.quantite > 1 ? "s" : ""} : ${liste} ! Ouvre-les avec !booster`);
	}
	const mode = b.mode === "payant" ? "payant" : "quotidien";
	if (mode === "payant" && !String(b.adversaire || "").trim()) return txt("Écris le @ du joueur que tu veux défier.", 400);
	let joueurId = null, limite = 1, deja = 0, quota = false;
	if (mode === "quotidien") {
		try {
			const rj = await rest(`joueurs?twitch_id=eq.${encodeURIComponent(String(b.twitch_id))}&select=id&limit=1`);
			if (rj.ok && Array.isArray(rj.data) && rj.data[0]) {
				joueurId = rj.data[0].id;
				const rr = await rest("reglages_jeu?cle=eq.combats_gratuits_par_jour&select=valeur");
				if (rr.ok && Array.isArray(rr.data) && rr.data[0]) {
					const n = parseInt(rr.data[0].valeur, 10);
					if (Number.isFinite(n) && n >= 0) limite = n;
				}
				const rc = await rest(`combats_gratuits_jour?joueur_id=eq.${joueurId}&jour=eq.${jourParis()}&select=nb`);
				if (!rc.ok) throw new Error("compteur illisible");
				deja = Array.isArray(rc.data) && rc.data[0] ? rc.data[0].nb : 0;
				quota = true;
			}
		} catch {
			quota = false;
		}
		if (quota && deja >= limite) return txt(limite === 0 ? "Les combats gratuits sont désactivés pour le moment." : `Tu as déjà fait ${limite > 1 ? "tes " + limite + " combats gratuits" : "ton combat gratuit"} aujourd'hui, reviens demain !`, 409);
	}
	let prixDuel = 0;
	if (site && mode === "payant") {
		prixDuel = await prixDuelSite();
		if ((+site.monnaie || 0) < prixDuel) return txt(`Il te faut ${prixDuel} ${NOM_MONNAIE} pour lancer un duel depuis le site.`, 409);
	}
	const argsPrep = {
		p_twitch_id: String(b.twitch_id),
		p_mode: mode,
		p_adversaire: b.adversaire || null
	};
	let prep = await rpc("preparer_combat", argsPrep);
	if (!prep.ok && quota && String(prep.data && prep.data.message || "") === "DEJA_JOUE") {
		await rpc("rendre_combat_quotidien", { p_joueur: joueurId });
		prep = await rpc("preparer_combat", argsPrep);
	}
	if (!prep.ok) {
		const code = String(prep.data && prep.data.message || "");
		return txt(ERREURS[code] || "Impossible de lancer le combat (" + code + ").", 409);
	}
	const deckOK = (d) => Array.isArray(d) && new Set(d.map((c) => c && c.id)).size === 10 && [
		"combattant",
		"magie",
		"piege"
	].every((t) => d.filter((c) => c && c.type === t).length >= 3);
	for (let essai = 0;; essai++) {
		if (!deckOK(prep.data.a.deck)) {
			if (mode === "quotidien") await rpc("rendre_combat_quotidien", { p_joueur: prep.data.a.id });
			return txt(ERREURS.DECK_INVALIDE, 409);
		}
		if (deckOK(prep.data.b.deck)) break;
		if (mode === "quotidien") await rpc("rendre_combat_quotidien", { p_joueur: prep.data.a.id });
		if (b.adversaire || essai >= 5) return txt(b.adversaire ? ERREURS.ADVERSAIRE_SANS_DECK : ERREURS.AUCUN_ADVERSAIRE, 409);
		const p2 = await rpc("preparer_combat", argsPrep);
		if (!p2.ok) {
			const code = String(p2.data && p2.data.message || "");
			return txt(ERREURS[code] || "Impossible de lancer le combat (" + code + ").", 409);
		}
		prep = p2;
	}
	const maxPaire = await limiteMemeAdversaire();
	if (maxPaire > 0) for (let essai = 0;; essai++) {
		const n = await combatsEntre(prep.data.a.id, prep.data.b.id);
		if (n === null || n < maxPaire) break;
		if (mode === "quotidien") await rpc("rendre_combat_quotidien", { p_joueur: prep.data.a.id });
		if (b.adversaire || essai >= 4) return txt(`${prep.data.a.pseudo} et ${prep.data.b.pseudo} se sont déjà affrontés ${maxPaire} fois aujourd'hui : ` + (b.adversaire ? "défie quelqu'un d'autre ou reviens demain !" : "aucun autre adversaire disponible pour l'instant, reviens plus tard !"), 409);
		const p2 = await rpc("preparer_combat", argsPrep);
		if (!p2.ok) {
			const code = String(p2.data && p2.data.message || "");
			return txt(ERREURS[code] || "Impossible de lancer le combat (" + code + ").", 409);
		}
		prep = p2;
	}
	const { a, b: adv } = prep.data;
	let res, G = { mult: 1 };
	try {
		const dos = await dosDe([a.id, adv.id]);
		G = await reglesGains();
		const niveaux = await reglesNiveaux(), orage = await reglesOrage(), terrain = await reglesTerrain();
		await ajouterRaretes([...a.deck || [], ...adv.deck || []]);
		res = simuler({
			pseudo: a.pseudo,
			deck: a.deck,
			dos: dos[a.id]
		}, {
			pseudo: adv.pseudo,
			deck: adv.deck,
			dos: dos[adv.id]
		}, {
			seed: Math.floor(Math.random() * 1e9),
			regles: {
				...REGLES,
				gain: G.gain,
				perte: G.perte,
				nul: G.nul,
				niveaux,
				orage,
				terrain,
				forgeCartes: await forgeCartes(a.deck, adv.deck),
				arsenal: await arsenal(a.deck, adv.deck)
			}
		});
		if (res && res.regles) {
			delete res.regles.forgeCartes;
			delete res.regles.arsenal;
		}
		res.ceintures = await ceinturesDe([a.id, adv.id]);
	} catch (e) {
		if (mode === "quotidien") await rpc("rendre_combat_quotidien", { p_joueur: a.id });
		return txt("Le combat a rencontré une erreur, il n'est pas décompté.", 500);
	}
	if (prixDuel > 0) try {
		const rm = await rest(`joueurs?id=eq.${a.id}&select=monnaie`);
		const m = rm.ok && Array.isArray(rm.data) && rm.data[0] ? +rm.data[0].monnaie || 0 : 0;
		await rest(`joueurs?id=eq.${a.id}`, {
			method: "PATCH",
			headers: { Prefer: "return=minimal" },
			body: JSON.stringify({ monnaie: Math.max(0, m - prixDuel) })
		});
	} catch {}
	const w = res.gagnant;
	const gains = [res.recompenses[0], res.recompenses[1]];
	let bounty = null;
	try {
		const B = await reglesBounty();
		if (B && Math.random() * 100 < B.chance) {
			const total = B.min + Math.floor(Math.random() * (B.max - B.min + 1));
			let parts, tout = false;
			if (w === null) {
				const h = Math.ceil(total / 2);
				parts = [h, total - h];
			} else {
				tout = Math.random() * 100 < B.tout;
				const pg = tout ? total : Math.round(total * B.part / 100);
				parts = w === 0 ? [pg, total - pg] : [total - pg, pg];
			}
			gains[0] += parts[0];
			gains[1] += parts[1];
			bounty = {
				total,
				parts,
				tout
			};
		}
	} catch {
		bounty = null;
	}
	res.recompenses = gains;
	const fin = res.journal[res.journal.length - 1];
	if (fin && fin.t === "fin") {
		fin.recompenses = gains;
		if (bounty) fin.bounty = bounty;
	}
	const dmg = [0, 0], gros = [0, 0];
	let tours = 0;
	for (const e of res.journal) {
		if (e.t === "tour") tours++;
		if (e.t === "degats" && e.c != null && e.n > 0) {
			const s = 1 - e.c;
			dmg[s] += e.n;
			if (e.n > gros[s]) gros[s] = e.n;
		}
	}
	const debut = res.journal.find((e) => e.t === "debut");
	const issue = (i) => w === null ? "nul" : w === i ? "victoire" : "defaite";
	const lignes = [[
		a.id,
		adv.id,
		0
	]];
	lignes.push([
		adv.id,
		a.id,
		1
	]);
	for (const [jid, aid, i] of lignes) await rpc("enregistrer_combat", {
		p_joueur: jid,
		p_adversaire: aid,
		p_resultat: issue(i),
		p_gain: gains[i],
		p_tours: tours,
		p_plus_gros_coup: gros[i],
		p_degats: dmg[i],
		p_cartes: [...new Set(res.journal.filter((e) => (e.t === "debut" || e.t === "prolongation") && e.joueurs).flatMap((e) => e.joueurs[i].ids || []).filter(Boolean))],
		p_mode: mode,
		p_seed: res.seed
	});
	try {
		const J = debut && debut.joueurs || [];
		const deroule = res.journal.filter((e) => e.t !== "debut").map((e) => {
			const o = {
				tour: e.tour,
				t: e.t,
				txt: e.txt
			};
			if (e.c != null) o.c = e.c;
			return o;
		});
		const h = await rest("historique_combats", {
			method: "POST",
			headers: { Prefer: "return=minimal" },
			body: JSON.stringify({
				mode,
				joueur_a: a.id,
				joueur_b: adv.id,
				pseudo_a: a.pseudo,
				pseudo_b: adv.pseudo,
				carte_a: J[0] ? J[0].carte : null,
				carte_b: J[1] ? J[1].carte : null,
				magie_a: J[0] ? J[0].magie : null,
				magie_b: J[1] ? J[1].magie : null,
				piege_a: J[0] ? J[0].piege : null,
				piege_b: J[1] ? J[1].piege : null,
				gagnant: w,
				gain_a: gains[0],
				gain_b: gains[1],
				tours,
				seed: res.seed,
				deroule
			})
		});
		if (!h.ok) console.error("historique_combats :", JSON.stringify(h.data));
	} catch (e) {
		console.error("historique_combats :", String(e));
	}
	if (mode === "quotidien" && quota) try {
		await rest("combats_gratuits_jour?on_conflict=joueur_id,jour", {
			method: "POST",
			headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
			body: JSON.stringify({
				joueur_id: a.id,
				jour: jourParis(),
				nb: deja + 1
			})
		});
	} catch {}
	const nomW = w === null ? null : w === 0 ? a.pseudo : adv.pseudo;
	const gagne = (p, g) => `${p} gagne ${g} ${NOM_MONNAIE}`;
	const recompenses = `${gagne(a.pseudo, gains[0])}, ${gagne(adv.pseudo, gains[1])}.`;
	res.annonce = w === null ? `🤝 Match nul entre ${a.pseudo} et ${adv.pseudo} ! ${recompenses}` : `🏆 ${nomW} remporte le combat contre ${w === 0 ? adv.pseudo : a.pseudo} ! ${recompenses}`;
	if (G.mult !== 1) res.annonce += ` (🔥 gains ×${G.mult} !)`;
	if (bounty) res.annonce += bounty.tout ? ` 💰 BOUNTY de ${bounty.total} ${NOM_MONNAIE} : ${nomW} rafle tout !` : ` 💰 Bounty de ${bounty.total} ${NOM_MONNAIE} : ${a.pseudo} +${bounty.parts[0]}${`, ${adv.pseudo} +${bounty.parts[1]}`} !`;
	const intro = `⚔️ ${a.pseudo} affronte ${adv.pseudo} !`;
	return new Response(JSON.stringify(res), {
		status: 200,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"x-message": encodeURIComponent(intro)
		}
	});
}

//#endregion