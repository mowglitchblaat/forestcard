// The props of the modern effects, drawn once in Canvas 2D and kept (kit/draw.ts): the teeth, the
// knell's bell, the gear, the heart, the thorns and shards, the skull.

import type { Texture } from 'pixi.js';
import { canvasTexture } from '../kit/draw.ts';

type G = CanvasRenderingContext2D;
const lin = (
  g: G,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: readonly (readonly [number, string])[],
): CanvasGradient => {
  const l = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) l.addColorStop(o, c);
  return l;
};

/** A row of upper teeth in their gum (the lower one: the same, flipped). 1000 x 300. */
export const teethTexture = (): Texture =>
  canvasTexture('fx-teeth', 1000, 300, (g) => {
    // the teeth, uneven, the canines longer
    const long = [0.72, 0.8, 1, 0.82, 0.78, 0.8, 0.84, 1, 0.78, 0.72];
    const w = 1000 / long.length;
    long.forEach((l, i) => {
      const x = i * w + 4,
        x1 = (i + 1) * w - 4,
        m = (x + x1) / 2 + Math.sin(i * 4.1) * 8,
        y1 = 100 + 190 * l;
      g.save();
      g.shadowColor = 'rgba(0,0,0,.6)';
      g.shadowBlur = 14;
      g.shadowOffsetY = 6;
      g.beginPath();
      g.moveTo(x, 80);
      g.bezierCurveTo(x, 80 + (y1 - 80) * 0.5, m - w * 0.16, y1 - 24, m, y1);
      g.bezierCurveTo(m + w * 0.16, y1 - 24, x1, 80 + (y1 - 80) * 0.5, x1, 80);
      g.closePath();
      g.fillStyle = lin(g, x, 0, x1, 0, [
        [0, '#8d7a52'],
        [0.18, '#f3e6c4'],
        [0.42, '#fffdf3'],
        [0.7, '#e6d5a8'],
        [1, '#6f5c38'],
      ]);
      g.fill();
      g.restore();
      // the root stained, the enamel's light
      g.save();
      g.clip();
      g.fillStyle = lin(g, 0, 80, 0, y1, [
        [0, 'rgba(110,30,30,.75)'],
        [0.35, 'rgba(120,80,40,.15)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
      g.fillRect(x, 80, x1 - x, y1 - 80);
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(x + w * 0.26, 130);
      g.quadraticCurveTo(x + w * 0.3, 130 + (y1 - 130) * 0.5, m - 6, y1 - 34);
      g.stroke();
    });
    // the gum, wet, scalloped over the teeth
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(1000, 0);
    g.lineTo(1000, 108);
    for (let i = long.length - 1; i >= 0; i--)
      g.quadraticCurveTo(i * w + w / 2, 92 + 26 * Math.sin(i * 2.3) - 26, i * w, 128);
    g.closePath();
    g.fillStyle = lin(g, 0, 0, 0, 130, [
      [0, '#2a0410'],
      [0.5, '#7a1230'],
      [0.85, '#d1426a'],
      [1, '#8e1638'],
    ]);
    g.fill();
    g.fillStyle = 'rgba(255,200,215,.55)';
    for (let i = 0; i < long.length; i++) {
      g.beginPath();
      g.ellipse(i * w + w * 0.85, 82, w * 0.16, 7, -0.2, 0, 7);
      g.fill();
    }
  });

/** The knell's bell, spectral iron: 300 x 320, hung by its top (y = 10). Without its clapper. */
export const bellTexture = (): Texture =>
  canvasTexture('fx-bell', 300, 320, (g) => {
    g.lineJoin = 'round';
    // the crown it hangs by
    g.strokeStyle = '#4b3b70';
    g.lineWidth = 14;
    g.beginPath();
    g.arc(150, 34, 18, 0, 7);
    g.stroke();
    const body = () => {
      g.beginPath();
      g.moveTo(112, 64);
      g.bezierCurveTo(124, 44, 176, 44, 188, 64);
      g.bezierCurveTo(232, 120, 208, 206, 272, 262);
      g.quadraticCurveTo(150, 300, 28, 262);
      g.bezierCurveTo(92, 206, 68, 120, 112, 64);
      g.closePath();
    };
    body();
    g.save();
    g.shadowColor = '#a78bfa';
    g.shadowBlur = 24;
    g.fillStyle = lin(g, 40, 0, 262, 0, [
      [0, '#120a22'],
      [0.2, '#4a3a78'],
      [0.36, '#d9ccff'],
      [0.48, '#6d5aa6'],
      [0.75, '#281a48'],
      [0.94, '#8b74d0'],
      [1, '#1a1030'],
    ]);
    g.fill();
    g.restore();
    g.save();
    body();
    g.clip();
    g.fillStyle = lin(g, 0, 60, 0, 290, [
      [0, 'rgba(0,0,0,0)'],
      [1, 'rgba(8,2,20,.55)'],
    ]);
    g.fillRect(0, 0, 300, 320);
    // its bands
    for (const [y, w] of [
      [100, 4],
      [112, 2],
      [222, 4],
      [236, 8],
    ] as const) {
      g.strokeStyle = 'rgba(233,225,255,.55)';
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(20, y);
      g.quadraticCurveTo(150, y + 26, 280, y);
      g.stroke();
    }
    // a skull cast in it, its sockets lit
    g.translate(150, 172);
    g.fillStyle = 'rgba(10,3,24,.6)';
    skull(g, 34);
    g.restore();
    g.save();
    g.shadowColor = '#c4b5fd';
    g.shadowBlur = 16;
    g.fillStyle = '#ede9fe';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(150 + s * 13, 170, 6, 0, 7);
      g.fill();
    }
    g.restore();
    // its lip
    g.strokeStyle = '#c4b5fd';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(28, 262);
    g.quadraticCurveTo(150, 300, 272, 262);
    g.stroke();
  });

// A skull's outline around (0, 0), `r` its half width; filled by the caller's colour.
function skull(g: G, r: number): void {
  g.beginPath();
  g.arc(0, -r * 0.1, r, Math.PI * 0.86, Math.PI * 0.14);
  g.lineTo(r * 0.58, r * 0.72);
  g.lineTo(r * 0.5, r * 1.1);
  g.lineTo(-r * 0.5, r * 1.1);
  g.lineTo(-r * 0.58, r * 0.72);
  g.closePath();
  g.fill();
}

/** A pale skull, for what a curse leaves. 128 x 128. */
export const skullTexture = (): Texture =>
  canvasTexture('fx-skull', 128, 128, (g) => {
    g.translate(64, 58);
    g.shadowColor = '#a855f7';
    g.shadowBlur = 18;
    g.fillStyle = lin(g, 0, -44, 0, 50, [
      [0, '#faf5ff'],
      [0.6, '#d8b4fe'],
      [1, '#6b21a8'],
    ]);
    skull(g, 40);
    g.shadowBlur = 0;
    g.globalCompositeOperation = 'destination-out';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * 16, 2, 11, 13, s * 0.2, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.moveTo(0, 16);
    g.lineTo(6, 28);
    g.lineTo(-6, 28);
    g.fill();
    for (const x of [-11, 0, 11]) g.fillRect(x - 1.5, 34, 3, 14);
    g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) {
      const r = g.createRadialGradient(s * 16, 3, 0, s * 16, 3, 9);
      r.addColorStop(0, 'rgba(240,171,252,1)');
      r.addColorStop(1, 'rgba(168,85,247,0)');
      g.fillStyle = r;
      g.fillRect(s * 16 - 10, -8, 20, 22);
    }
  });

/** A gear of brushed metal, light in its hub's rim: white and grey, to be tinted. 256 x 256. */
export const gearTexture = (): Texture =>
  canvasTexture('fx-gear', 256, 256, (g) => {
    g.translate(128, 128);
    const teeth = 12,
      path = (R: number, r: number) => {
        g.beginPath();
        for (let i = 0; i < teeth; i++) {
          const a = (i / teeth) * Math.PI * 2,
            s = (Math.PI * 2) / teeth;
          for (const [u, q] of [
            [0.02, r],
            [0.14, R],
            [0.42, R],
            [0.54, r],
          ] as const)
            g.lineTo(Math.cos(a + s * u) * q, Math.sin(a + s * u) * q);
        }
        g.closePath();
      };
    path(118, 96);
    const c = g.createConicGradient(0.6, 0, 0);
    for (let i = 0; i <= 8; i++) c.addColorStop(i / 8, i % 2 ? '#8d97a5' : '#ffffff');
    g.fillStyle = c;
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.lineWidth = 3;
    g.stroke();
    // a darker inner plate, six holes, the hub
    g.beginPath();
    g.arc(0, 0, 80, 0, 7);
    g.fillStyle = 'rgba(20,28,40,.62)';
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 4;
    g.stroke();
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.beginPath();
      g.arc(Math.cos(a) * 58, Math.sin(a) * 58, 13, 0, 7);
      g.fill();
    }
    g.beginPath();
    g.arc(0, 0, 26, 0, 7);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    g.lineWidth = 6;
    g.strokeStyle = '#fff';
    g.beginPath();
    g.arc(0, 0, 29, 0, 7);
    g.stroke();
  });

/** A heart of pink glass, lit. 128 x 128. */
export const heartTexture = (): Texture =>
  canvasTexture('fx-heart', 128, 128, (g) => {
    const p = () => {
      g.beginPath();
      g.moveTo(64, 112);
      g.bezierCurveTo(-8, 62, 18, 4, 64, 36);
      g.bezierCurveTo(110, 4, 136, 62, 64, 112);
      g.closePath();
    };
    g.shadowColor = '#ff4fa0';
    g.shadowBlur = 14;
    p();
    const r = g.createRadialGradient(48, 44, 4, 64, 64, 62);
    r.addColorStop(0, '#ffe4f1');
    r.addColorStop(0.35, '#ff7ab8');
    r.addColorStop(0.8, '#e11d74');
    r.addColorStop(1, '#8c0c48');
    g.fillStyle = r;
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,205,230,.95)';
    p();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.beginPath();
    g.ellipse(43, 46, 11, 7, -0.7, 0, 7);
    g.fill();
  });

export type Dart = 'thorn' | 'ice' | 'stone';
/** A dart flying to the right: a thorn with its bloody point, a shard of ice, a splinter of stone. */
export const dartTexture = (kind: Dart): Texture =>
  canvasTexture('fx-dart-' + kind, 128, 64, (g) => {
    const colours = {
      thorn: ['#1e1008', '#6b4423', '#b98a5a'],
      ice: ['#2b86c5', '#9edcff', '#ffffff'],
      stone: ['#2c2926', '#8a837c', '#e2ddd7'],
    }[kind];
    if (kind === 'ice') {
      g.shadowColor = '#7dd3fc';
      g.shadowBlur = 10;
    }
    // two facets, the upper one lit
    const top = kind === 'stone' ? 6 : 14,
      bottom = kind === 'stone' ? 58 : 50;
    g.fillStyle = lin(g, 0, 0, 128, 0, [
      [0, colours[1]!],
      [1, colours[2]!],
    ]);
    g.beginPath();
    g.moveTo(124, 32);
    g.lineTo(38, top);
    g.lineTo(6, 26);
    g.lineTo(20, 34);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.fillStyle = lin(g, 0, 0, 128, 0, [
      [0, colours[0]!],
      [1, colours[1]!],
    ]);
    g.beginPath();
    g.moveTo(124, 32);
    g.lineTo(30, bottom);
    g.lineTo(4, 40);
    g.lineTo(20, 34);
    g.closePath();
    g.fill();
    if (kind === 'thorn') {
      g.fillStyle = '#dc2626';
      g.beginPath();
      g.moveTo(124, 32);
      g.lineTo(86, 25);
      g.lineTo(92, 32);
      g.lineTo(84, 39);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.6)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(122, 32);
    g.lineTo(38, top + 1);
    g.stroke();
  });
