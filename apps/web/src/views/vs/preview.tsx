// A small « VS » screen, as the overlay draws it before a combat (packages/overlay-3d scenes/
// versus.ts): two slanted panels, the player's on the left, an opponent on the right. The player's
// panel shows the banner tried, their pseudo, the banner's name and the belts they hold.

import type { CSSProperties } from 'react';

export type PreviewSide = {
  pseudo: string;
  banner: string;
  colour: string;
  image: string | null; // the banner's image address
  belts: readonly string[];
};

const beltImage = (division: string) => `cadres/ceinture-${division}.webp`;

function Panel({ side, right }: { side: PreviewSide; right?: boolean }) {
  const style = {
    '--banner': side.colour,
    '--banner-light': right ? '85%' : '15%',
    '--banner-image': side.image ? `url("${side.image}")` : 'none',
  } as CSSProperties;
  return (
    <div
      className={`absolute inset-y-0 w-7/12 ${right ? 'right-0 vs-panel-right' : 'left-0 vs-panel-left'} ${side.image ? 'vs-banner-image' : 'vs-banner'}`}
      style={style}
    >
      <div className="absolute inset-0 vs-foot" />
      <div
        className={`absolute bottom-3 flex flex-col gap-1 ${right ? 'right-4 items-end text-right' : 'left-4 items-start'}`}
      >
        {side.belts.length > 0 && (
          <div className="flex gap-2">
            {side.belts.map((d) => (
              <img key={d} src={beltImage(d)} alt={`Ceinture ${d}`} className="w-20 drop-shadow" />
            ))}
          </div>
        )}
        <span className="text-2xl font-black text-white drop-shadow sm:text-3xl">
          {side.pseudo}
        </span>
        {side.banner && (
          <span className="text-sm font-semibold text-white/85 drop-shadow">{side.banner}</span>
        )}
      </div>
    </div>
  );
}

export function VsPreview({ left, right }: { left: PreviewSide; right: PreviewSide }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
      <div className="absolute inset-x-0 top-1/5 bottom-1/5">
        <Panel side={left} />
        <Panel side={right} right />
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-6xl vs-title sm:text-7xl">VS</span>
      </div>
    </div>
  );
}
