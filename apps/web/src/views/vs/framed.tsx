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
  children,
}: {
  colour: string;
  image: string | null; // the banner's image address
  frame: FrameStyle | null; // null: Basique, a plain line in the banner's colour
  frameImage?: string | null; // the frame's strip address
  frameBar?: string | null; // a centrepiece's bar address
  className?: string; // placed by its parent when it says « absolute », else relative (for its frame)
  children?: ReactNode;
}) {
  const style = {
    '--banner': colour,
    '--banner-image': image ? `url("${image}")` : 'none',
    '--frame': frame?.couleur,
    '--frame-light': frame?.lumiere ?? frame?.couleur,
    '--frame-image': frameImage ? `url("${frameImage}")` : 'none',
    '--frame-bar': frameBar ? `url("${frameBar}")` : 'none',
  } as CSSProperties;
  return (
    <div
      className={`${/\babsolute\b/.test(className) ? '' : 'relative'} overflow-hidden ${image ? 'vs-banner-image' : 'vs-banner'} ${className}`}
      style={style}
    >
      {frame &&
        (frameImage && frame.centree ? (
          <>
            {/* a centrepiece in the middle of each edge, its bar prolonged on each side (a slice of
                it repeated, as high as the piece), else a band in the frame's colour */}
            {frameBar ? (
              <>
                <span className="absolute inset-x-0 top-0 h-1/4 vs-frame-bar" />
                <span className="absolute inset-x-0 bottom-0 h-1/4 rotate-180 vs-frame-bar" />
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
              className="absolute top-0 left-1/2 h-1/4 max-w-3/5 -translate-x-1/2 object-contain drop-shadow"
            />
            <img
              src={frameImage}
              alt=""
              className="absolute bottom-0 left-1/2 h-1/4 max-w-3/5 -translate-x-1/2 rotate-180 object-contain drop-shadow"
            />
          </>
        ) : (
          <>
            <span
              className={`absolute inset-x-0 top-0 ${frameImage ? 'h-5 vs-frame-strip' : 'h-2 vs-frame-band'}`}
            />
            <span
              className={`absolute inset-x-0 bottom-0 rotate-180 ${frameImage ? 'h-5 vs-frame-strip' : 'h-2 vs-frame-band'}`}
            />
          </>
        ))}
      {frame?.scintille && <span className="pointer-events-none absolute inset-0 vs-frame-glow" />}
      {children}
    </div>
  );
}
