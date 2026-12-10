// A small « VS » screen, as the overlay draws it before a combat (packages/overlay-3d scenes/
// versus.ts): two slanted panels, the player's on the left, an opponent on the right. Each panel:
// the banner (its image, or its colour), edged by the player's frame (Basique: a plain line; Bronze,
// Argent, Or: metal); the showcase of trophies, high
// on the outer side (3 at most); the belts, low, one per row (3 at most); the pseudo and the
// banner's name. With `slots`, the belts not held show as faded, greyed belts (on the site only).

import { TrophyArt } from '@/components/tournament';
import type { FrameStyle } from '@/data/vs-banners';
import { Framed } from './framed';

export type PreviewSide = {
  pseudo: string;
  banner: string;
  colour: string;
  image: string | null; // the banner's image address
  frame: FrameStyle | null;
  frameImage?: string | null; // the frame's strip address
  frameBar?: string | null; // a centrepiece's bar address
  trophies: readonly { id: number; image: string | null; place: number }[];
  belts: readonly string[];
  title?: string | null; // an achievement's title, shown instead of the banner's name
};

const beltImage = (division: string) => `cadres/ceinture-${division}.webp`;
// the middle of what shows of each edge (vs-panel-left, vs-panel-right): for a centrepiece
const CENTRES = {
  left: { top: '49.5%', bottom: '42%' },
  right: { top: '58%', bottom: '50.5%' },
};

function Panel({ side, right, slots }: { side: PreviewSide; right?: boolean; slots?: boolean }) {
  const belts = side.belts.slice(0, 3);
  const empty = slots ? 3 - belts.length : 0;
  // what's inside keeps clear of the frame's inner half: a centrepiece's (a tenth of the height),
  // a strip's (a 28th), a plain band's (a line)
  const edge = !side.frame || !side.frameImage ? 'plain' : side.frame.centree ? 'piece' : 'strip';
  const top = { plain: 'top-3', strip: 'top-1/16', piece: 'top-1/8' }[edge];
  const bottom = { plain: 'bottom-3', strip: 'bottom-1/16', piece: 'bottom-1/8' }[edge];
  return (
    <div
      className={`absolute inset-y-0 w-6/11 ${right ? 'right-0 vs-panel-right' : 'left-0 vs-panel-left'}`}
    >
      <Framed
        className="absolute inset-0"
        colour={side.colour}
        image={side.image}
        frame={side.frame}
        frameImage={side.frameImage}
        frameBar={side.frameBar}
        centres={right ? CENTRES.right : CENTRES.left}
        straddle
      />
      <div className="absolute inset-0 vs-foot" />
      {side.trophies.length > 0 && (
        <div
          className={`absolute ${top} flex h-1/4 gap-2 ${right ? 'right-4 flex-row-reverse' : 'left-4'}`}
        >
          {side.trophies.slice(0, 3).map((t) => (
            <span key={t.id} className="block aspect-square h-full drop-shadow">
              <TrophyArt image={t.image} place={t.place} />
            </span>
          ))}
        </div>
      )}
      <div
        className={`absolute ${bottom} flex flex-col gap-1 ${right ? 'right-4 items-end text-right' : 'left-4 items-start'}`}
      >
        <div className="flex flex-col-reverse gap-1">
          {belts.map((d) => (
            <img key={d} src={beltImage(d)} alt={`Ceinture ${d}`} className="w-32 drop-shadow" />
          ))}
          {Array.from({ length: empty }, (_, i) => (
            <img
              key={i}
              src={beltImage('libre')}
              alt="Emplacement de ceinture libre"
              className="w-32 opacity-25 grayscale"
            />
          ))}
        </div>
        <span className="text-2xl font-black text-white drop-shadow sm:text-3xl">
          {side.pseudo}
        </span>
        {side.title ? (
          <span className="text-base font-bold vs-player-title drop-shadow">{side.title}</span>
        ) : (
          side.banner && (
            <span className="text-sm font-semibold text-white/85 drop-shadow">{side.banner}</span>
          )
        )}
      </div>
    </div>
  );
}

export function VsPreview({ left, right }: { left: PreviewSide; right: PreviewSide }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <div className="absolute inset-x-0 top-1/5 bottom-1/5">
        <Panel side={left} slots />
        <Panel side={right} right />
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-6xl vs-title sm:text-7xl">VS</span>
      </div>
    </div>
  );
}
