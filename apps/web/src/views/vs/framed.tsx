// A banner as the « VS » screen shows it (packages/overlay-3d scenes/versus.ts): its image (or its
// colour), framed by the player's frame: a band of metal top and bottom with a bright thread, or the
// frame's ornate strip; a sparkling frame glows. Used by the preview, the tiles and the profile.

import type { CSSProperties, ReactNode } from 'react';
import type { FrameStyle } from '@/data/vs-banners';

export function Framed({
  colour,
  image,
  frame,
  frameImage,
  className = '',
  children,
}: {
  colour: string;
  image: string | null; // the banner's image address
  frame: FrameStyle | null; // null: Basique, a plain line in the banner's colour
  frameImage?: string | null; // the frame's strip address
  className?: string;
  children?: ReactNode;
}) {
  const style = {
    '--banner': colour,
    '--banner-image': image ? `url("${image}")` : 'none',
    '--frame': frame?.couleur,
    '--frame-light': frame?.lumiere ?? frame?.couleur,
    '--frame-image': frameImage ? `url("${frameImage}")` : 'none',
  } as CSSProperties;
  return (
    <div
      className={`relative overflow-hidden ${image ? 'vs-banner-image' : 'vs-banner'} ${className}`}
      style={style}
    >
      {frame && (
        <>
          <span
            className={`absolute inset-x-0 top-0 ${frameImage ? 'h-5 vs-frame-strip' : 'h-2 vs-frame-band'}`}
          />
          <span
            className={`absolute inset-x-0 bottom-0 rotate-180 ${frameImage ? 'h-5 vs-frame-strip' : 'h-2 vs-frame-band'}`}
          />
        </>
      )}
      {frame?.scintille && <span className="pointer-events-none absolute inset-0 vs-frame-glow" />}
      {children}
    </div>
  );
}
