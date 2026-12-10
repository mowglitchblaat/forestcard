// A banner as the « VS » screen shows it (packages/overlay-3d scenes/versus.ts): its image (or its
// colour), framed by the player's frame: a band of metal top and bottom with a bright thread, the
// frame's ornate strip, or its centrepiece in the middle of each edge; a sparkling frame glows. Used by the preview, the tiles and the profile.

import type { CSSProperties, ReactNode } from 'react';
import type { FrameStyle } from '@/data/vs-banners';

export function Framed({
  colour,
  image,
  frame,
  frameImage,
  frameBar,
  className = '',
  centres,
  straddle = false,
  children,
}: {
  colour: string;
  image: string | null; // the banner's image address
  frame: FrameStyle | null; // null: Basique, a plain line in the banner's colour
  frameImage?: string | null; // the frame's strip address
  frameBar?: string | null; // a centrepiece's bar address
  className?: string; // placed by its parent when it says « absolute », else relative (for its frame)
  // where a centrepiece sits on the top and bottom edges (the middle of what shows of each edge,
  // on a slanted panel), as a share of the width: the middle by default
  centres?: { top: string; bottom: string };
  // the frame across the edges, half outside, as the overlay draws it (its parent leaves room and
  // doesn't clip it); else inside the banner, which clips it
  straddle?: boolean;
  children?: ReactNode;
}) {
  const style = {
    '--banner': colour,
    '--banner-image': image ? `url("${image}")` : 'none',
    '--frame': frame?.couleur,
    '--frame-light': frame?.lumiere ?? frame?.couleur,
    '--frame-image': frameImage ? `url("${frameImage}")` : 'none',
    '--frame-bar': frameBar ? `url("${frameBar}")` : 'none',
    '--frame-top-x': centres?.top ?? '50%',
    '--frame-bottom-x': centres?.bottom ?? '50%',
  } as CSSProperties;
  const up = straddle ? '-translate-y-1/2' : ''; // a top edge's piece, half above
  const down = straddle ? 'translate-y-1/2' : ''; // a bottom edge's, half below
  const piece = straddle ? 'h-1/5' : 'h-1/6'; // a centrepiece and its bar (the overlay: 130 px of 660)
  const strip = straddle ? 'h-1/14 vs-frame-strip' : 'h-1/12 vs-frame-strip'; // (46 px of 660)
  return (
    <div
      className={`${/\babsolute\b/.test(className) ? '' : 'relative'} ${straddle ? '' : 'overflow-hidden'} ${image ? 'vs-banner-image' : 'vs-banner'} ${className}`}
      style={style}
    >
      {frame &&
        (frameImage && frame.centree ? (
          <>
            {/* a centrepiece in the middle of each edge, its bar prolonged on each side: the bar's
                slice (symmetric about its ends) repeated from the piece's middle outward, mirrored
                on its left, so it joins the piece without a seam; else a band in the frame's colour */}
            {frameBar ? (
              <>
                <span
                  className={`absolute top-0 right-0 ${piece} ${up} vs-from-top vs-frame-bar`}
                />
                <span
                  className={`absolute top-0 left-0 ${piece} ${up} -scale-x-100 vs-to-top vs-frame-bar`}
                />
                <span
                  className={`absolute right-0 bottom-0 ${piece} ${down} -scale-y-100 vs-from-bottom vs-frame-bar`}
                />
                <span
                  className={`absolute bottom-0 left-0 ${piece} ${down} -scale-100 vs-to-bottom vs-frame-bar`}
                />
              </>
            ) : (
              <>
                <span className="absolute inset-x-0 top-0 h-2 vs-frame-band" />
                <span className="absolute inset-x-0 bottom-0 h-2 rotate-180 vs-frame-band" />
              </>
            )}
            <img
              src={frameImage}
              alt=""
              className={`absolute top-0 ${piece} ${up} max-w-3/5 -translate-x-1/2 object-contain drop-shadow vs-from-top`}
            />
            <img
              src={frameImage}
              alt=""
              className={`absolute bottom-0 ${piece} ${down} max-w-3/5 -translate-x-1/2 rotate-180 object-contain drop-shadow vs-from-bottom`}
            />
          </>
        ) : (
          <>
            <span
              className={`absolute inset-x-0 top-0 ${frameImage ? `${strip} ${up}` : 'h-2 vs-frame-band'}`}
            />
            <span
              className={`absolute inset-x-0 bottom-0 rotate-180 ${frameImage ? `${strip} ${down}` : 'h-2 vs-frame-band'}`}
            />
          </>
        ))}
      {frame?.scintille && <span className="pointer-events-none absolute inset-0 vs-frame-glow" />}
      {children}
    </div>
  );
}
