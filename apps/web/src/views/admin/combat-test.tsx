// Admin · Combat de test (data/combat-test.ts): every card, published or not, filtered by collection;
// a combat chosen card by card or drawn at random, played in the WebGL overlay with the current engine;
// a demo that chains random combats; the journal of the last one. Nothing is saved.

import { useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { PageSkeleton } from '@/components/skeletons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { NativeSelect } from '@/components/ui/native-select';
import {
  fetchTestCards,
  fetchTestRules,
  randomDeck,
  runTest,
  type TestCard,
  type TestResult,
  testKeys,
} from '@/data/combat-test';
import { ICONS } from '@/lib/icons';
import { SceneFrame } from '@/views/play/page';
import { AdminError, AdminSection, Choice, Field, Panel } from './kit';

type Side = { fighters: string[]; magie: string; piege: string };
const EMPTY_SIDE: Side = { fighters: ['', '', ''], magie: '', piege: '' };
const TYPE_ICON: Record<TestCard['type'], string> = { combattant: '⚔️', magie: '✨', piege: '🪤' };

export function CombatTestAdmin() {
  const cards = useQuery({ queryKey: testKeys.cards, queryFn: fetchTestCards });
  const rules = useQuery({ queryKey: testKeys.rules, queryFn: fetchTestRules });
  const [collections, setCollections] = useState<string[]>([]);
  const [unpublished, setUnpublished] = useState(true);
  const [relay, setRelay] = useState(false);
  const [sides, setSides] = useState<[Side, Side]>([EMPTY_SIDE, EMPTY_SIDE]);
  const [last, setLast] = useState<{
    result: TestResult;
    seed: number;
    decks: [TestCard[], TestCard[]];
  } | null>(null);
  const [scene, setScene] = useState<{ page: string; message: unknown } | null>(null);
  const [demo, setDemo] = useState(false);
  const demoRef = useRef(false);
  const [count, setCount] = useState(0);

  const error = cards.error ?? rules.error;
  const pool = (cards.data ?? []).filter(
    (c) => (unpublished || c.actif) && (!collections.length || collections.includes(c.collection)),
  );

  const play = useCallback(
    (decks: [TestCard[], TestCard[]], seed: number) => {
      if (!rules.data) return;
      const result = runTest(decks[0], decks[1], { relay, seed, rules: rules.data });
      setLast({ result, seed, decks });
      setScene({ page: 'combat-3d.html?site', message: { fc: 'combat', res: result } });
    },
    [relay, rules.data],
  );

  // a side's deck: its chosen cards, the empty slots drawn at random from the pool
  const deckOf = (s: Side): TestCard[] => {
    const byName = (name: string, type: TestCard['type']) =>
      pool.find((c) => c.nom === name && c.type === type);
    const n = relay ? 3 : 1;
    const random = randomDeck(pool, n);
    const fighters = s.fighters
      .slice(0, n)
      .map((f, i) => byName(f, 'combattant') ?? random.filter((c) => c.type === 'combattant')[i]);
    const magic = byName(s.magie, 'magie') ?? random.find((c) => c.type === 'magie');
    const trap = byName(s.piege, 'piege') ?? random.find((c) => c.type === 'piege');
    return [...fighters, magic, trap].filter((c): c is TestCard => !!c);
  };

  const next = useCallback(() => {
    if (!demoRef.current) return;
    const n = relay ? 3 : 1;
    setCount((k) => k + 1);
    play([randomDeck(pool, n), randomDeck(pool, n)], Math.floor(Math.random() * 1e9));
  }, [pool, play, relay]);

  if (error) return <AdminError error={error} />;
  if (!cards.data || !rules.data) return <PageSkeleton />;
  const allCollections = [...new Set(cards.data.map((c) => c.collection))].sort((a, b) =>
    a.localeCompare(b, 'fr'),
  );
  const fightersOk = pool.some((c) => c.type === 'combattant');

  return (
    <div className="flex flex-col gap-6">
      {scene && (
        <SceneFrame
          scene={scene}
          onDone={() => {
            setScene(null);
            if (demoRef.current) setTimeout(next, 400);
          }}
        />
      )}
      {scene && demo && (
        <Button
          variant="secondary"
          className="fixed bottom-3 right-3 z-50"
          onClick={() => {
            demoRef.current = false;
            setDemo(false);
            setScene(null);
          }}
        >
          <ICONS.remove />
          Arrêter la démo ({count})
        </Button>
      )}
      <AdminSection
        title="Combat de test"
        description="Calculé dans ton navigateur avec le moteur actuel, l'Arsenal et les niveaux des statuts, puis rejoué dans le nouvel overlay. Rien n'est enregistré : ni gold, ni historique, ni stream."
      >
        <Panel
          title="🗂️ Cartes utilisées"
          help="Le tirage au hasard et les listes ne prennent que ces cartes."
        >
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {allCollections.map((col) => (
              <Choice key={col}>
                <Checkbox
                  checked={collections.includes(col)}
                  onChange={(e) =>
                    setCollections(
                      e.target.checked
                        ? [...collections, col]
                        : collections.filter((x) => x !== col),
                    )
                  }
                />{' '}
                {col}
              </Choice>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            Aucune collection cochée : toutes. {pool.length} cartes retenues.
          </span>
          <div className="flex flex-wrap gap-4">
            <Choice>
              <Checkbox checked={unpublished} onChange={(e) => setUnpublished(e.target.checked)} />{' '}
              Inclure les cartes non publiées
            </Choice>
            <Choice>
              <Checkbox checked={relay} onChange={(e) => setRelay(e.target.checked)} /> Combat en
              relais (3 combattants par camp)
            </Choice>
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {([0, 1] as const).map((i) => (
            <Panel
              key={i}
              title={i === 0 ? '🔵 Joueur A' : '🔴 Joueur B'}
              help="Vide : tiré au hasard."
            >
              {(relay ? [0, 1, 2] : [0]).map((k) => (
                <Field key={k} label={relay ? `Combattant ${k + 1}` : 'Combattant'}>
                  <CardSelect
                    pool={pool}
                    type="combattant"
                    value={sides[i].fighters[k] ?? ''}
                    onChange={(v) => {
                      const s = { ...sides[i], fighters: [...sides[i].fighters] };
                      s.fighters[k] = v;
                      setSides(i === 0 ? [s, sides[1]] : [sides[0], s]);
                    }}
                  />
                </Field>
              ))}
              {(['magie', 'piege'] as const).map((t) => (
                <Field key={t} label={t === 'magie' ? 'Magie' : 'Piège'}>
                  <CardSelect
                    pool={pool}
                    type={t}
                    value={sides[i][t]}
                    onChange={(v) => {
                      const s = { ...sides[i], [t]: v };
                      setSides(i === 0 ? [s, sides[1]] : [sides[0], s]);
                    }}
                  />
                </Field>
              ))}
            </Panel>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!fightersOk}
            onClick={() =>
              play([deckOf(sides[0]), deckOf(sides[1])], Math.floor(Math.random() * 1e9))
            }
          >
            <ICONS.launchCombat />
            Lancer le combat
          </Button>
          <Button
            variant="outline"
            disabled={!last}
            onClick={() => last && play(last.decks, last.seed)}
          >
            <ICONS.replay />
            Rejouer le même combat
          </Button>
          <Button variant="outline" onClick={() => setSides([EMPTY_SIDE, EMPTY_SIDE])}>
            Tout remettre au hasard
          </Button>
          {demo ? (
            <Button
              variant="secondary"
              onClick={() => {
                demoRef.current = false;
                setDemo(false);
              }}
            >
              <ICONS.remove />
              Arrêter la démo ({count} combats)
            </Button>
          ) : (
            <Button
              variant="secondary"
              disabled={!fightersOk}
              onClick={() => {
                demoRef.current = true;
                setDemo(true);
                setCount(0);
                next();
              }}
            >
              <ICONS.dailyGames />
              Démo : combats au hasard à la chaîne
            </Button>
          )}
        </div>
        {!fightersOk && (
          <p className="text-sm text-muted-foreground">
            Aucun combattant dans les cartes retenues.
          </p>
        )}
      </AdminSection>

      {last && (
        <AdminSection title="Journal du dernier combat">
          <div className="flex flex-wrap gap-2 text-sm">
            <Badge variant="outline">Graine {last.seed}</Badge>
            {last.decks.map((d, i) => (
              <span key={i}>
                {i === 0 ? '🔵' : '🔴'} {d.map((c) => `${TYPE_ICON[c.type]} ${c.nom}`).join(' · ')}
              </span>
            ))}
          </div>
          <ol className="flex max-h-96 flex-col gap-0.5 overflow-auto rounded-md border p-3 text-sm">
            {(last.result.journal as { txt?: string; t?: string }[]).map((l, k) => (
              <li key={k} className={l.t === 'tour' ? 'mt-2 font-medium' : ''}>
                {l.txt}
              </li>
            ))}
          </ol>
        </AdminSection>
      )}
    </div>
  );
}

function CardSelect({
  pool,
  type,
  value,
  onChange,
}: {
  pool: TestCard[];
  type: TestCard['type'];
  value: string;
  onChange: (v: string) => void;
}) {
  const list = pool.filter((c) => c.type === type);
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">🎲 Au hasard</option>
      {list.map((c) => (
        <option key={c.id} value={c.nom}>
          {c.nom}
          {c.actif ? '' : ' (non publiée)'} · {c.collection}
        </option>
      ))}
    </NativeSelect>
  );
}
