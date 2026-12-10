// The matters of the modern effects, in GLSL (engine/shader.ts: vUV 0..1 across the quad, finalColor
// premultiplied). Each is a fragment body; the effects that use them make their mesh and drive its
// uniforms. Noise: fbm(), whose octaves the quality lowers.

// A bone, or one of its halves (uSide -1 / 1; 0: whole): ivory lit from above, fine grooves along it;
// uCrack: the crack in its middle opens, light leaking; uHeat: the broken end still glows.
// Quad: 2.4 wide for 1 high.
export const BONE = `
float sm(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
float bone(vec2 p) {
  float s = max(abs(p.y) - mix(0.115, 0.165, smoothstep(0.1, 0.9, abs(p.x))), abs(p.x) - 0.9);
  float k = length(abs(p) - vec2(0.91, 0.16)) - 0.2;
  return sm(s, k, 0.12);
}
float jag(float y) { return 0.07 * (abs(fract(y * 5.0 + 0.25) - 0.5) * 4.0 - 1.0) + 0.03 * sin(y * 43.0); }
void main(void) {
  vec2 p = (vUV - 0.5) * vec2(2.4, 1.0);
  float d = bone(p), cut = p.x - jag(p.y);
  float keep = uSide == 0.0 ? 1.0 : smoothstep(0.0, 0.015, cut * uSide);
  float a = smoothstep(0.012, -0.012, d) * keep;
  if (a <= 0.0) { finalColor = vec4(0.0); return; }
  vec2 e = vec2(0.012, 0.0);
  vec2 g = vec2(bone(p + e.xy) - bone(p - e.xy), bone(p + e.yx) - bone(p - e.yx)) / 0.024;
  float depth = clamp(-d / 0.15, 0.0, 1.0);
  vec3 n = normalize(vec3(g * (1.0 - depth), 0.25 + depth));
  float dif = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, -0.75, 0.55)));
  float grain = fbm(vec2(p.x * 5.0, p.y * 26.0));
  vec3 c = mix(vec3(0.42, 0.31, 0.2), vec3(1.0, 0.96, 0.85), dif) * (0.82 + 0.3 * grain);
  c += pow(max(dot(n, normalize(vec3(-0.3, -0.6, 0.9))), 0.0), 26.0) * 0.55;
  float near = abs(cut);
  // the crack before it breaks: a dark zigzag, light in it
  float open = (1.0 - abs(uSide)) * uCrack;
  float hair = exp(-near * near / (0.00012 + 0.0007 * open)) * step(0.02, open);
  c = mix(c, vec3(0.16, 0.06, 0.03), hair * 0.8);
  c += vec3(1.0, 0.75, 0.4) * exp(-near * 26.0) * open * open * 1.3;
  // the broken end: marrow, dark and porous, hot for a moment
  float end = abs(uSide) * exp(-near * 16.0);
  float pores = noise(p * 46.0);
  c = mix(c, mix(vec3(0.45, 0.08, 0.06), vec3(0.8, 0.35, 0.25), pores), end * 0.85);
  c += vec3(1.0, 0.8, 0.45) * exp(-near * 30.0) * uHeat * abs(uSide) * 1.4;
  finalColor = vec4(c * a * uAlpha, a * uAlpha);
}`;

// An execution's blade, its point down: a black steel sword (uBig 1) or a broken shard (0), a red vein
// burning in its fuller, a glint sliding along it. Quad: the blade's box; uAspect its width / height.
export const BLADE = `
float box(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); }
void main(void) {
  vec2 p = vec2((vUV.x - 0.5) * uAspect, vUV.y);
  float w = uAspect;
  // the blade: its half width along it, then its point
  float top = uBig > 0.5 ? 0.25 : 0.03 + 0.035 * abs(fract(p.x / w * 4.0) - 0.5) * 2.0;
  float y = clamp((p.y - top) / (1.0 - top), 0.0, 1.0);
  float hw = (uBig > 0.5 ? 0.17 : 0.24) * w * mix(1.0, 0.78, y) * (1.0 - smoothstep(0.74, 1.0, y));
  float blade = max(abs(p.x) - hw, max(top - p.y, p.y - 0.995));
  float d = blade, hilt = 1.0;
  if (uBig > 0.5) {
    float guard = box(p - vec2(0.0, 0.235 - 0.6 * p.x * p.x / w), vec2(0.45 * w, 0.02)) - 0.006;
    float grip = box(p - vec2(0.0, 0.135), vec2(0.075 * w, 0.085)) - 0.008;
    float pommel = length(p - vec2(0.0, 0.036)) - 0.033;
    hilt = min(guard, min(grip, pommel));
    d = min(blade, hilt);
  }
  float px = 0.0035;
  float a = smoothstep(px, -px, d);
  float rimX = smoothstep(0.5, 0.36, abs(vUV.x - 0.5));
  float halo = exp(-max(d, 0.0) * 60.0) * (0.25 + 0.45 * uPulse) * rimX * smoothstep(0.0, 0.03, vUV.y) * smoothstep(1.0, 0.98, vUV.y);
  // steel: two facets, one lit, brushed along the blade
  float side = p.x / max(hw, 0.001);
  float brush = fbm(vec2(p.x * 190.0, p.y * 9.0));
  vec3 steel = mix(vec3(0.05, 0.045, 0.065), vec3(0.34, 0.32, 0.4), smoothstep(-0.15, 0.15, -side) * (0.55 + 0.45 * abs(side)));
  steel *= 0.7 + 0.6 * brush;
  steel += vec3(0.75, 0.68, 0.78) * smoothstep(0.75, 0.97, abs(side)) * 0.6;
  float glint = exp(-pow((p.y + p.x * 0.8 - mod(uTime * 0.55, 2.2) + 0.2) * 13.0, 2.0));
  steel += vec3(1.0, 0.9, 0.95) * glint * 0.75;
  // the red vein in the fuller, beating, brighter toward the point
  float vein = exp(-pow(p.x / (0.035 * w), 2.0)) * smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.86, 0.97, y));
  float flow = 0.55 + 0.45 * sin(p.y * 34.0 - uTime * 5.0) * noise(vec2(p.y * 18.0, uTime));
  vec3 red = vec3(1.0, 0.12, 0.16) * vein * (0.7 + 0.9 * uPulse) * flow * 1.6;
  vec3 c = steel + red + vec3(0.8, 0.02, 0.05) * smoothstep(0.72, 1.0, y) * 0.8 * (0.5 + 0.5 * uPulse);
  if (uBig > 0.5 && hilt < blade) {
    float wrap = step(0.5, fract((p.y + p.x * 0.6) * 34.0));
    c = mix(vec3(0.09, 0.07, 0.09), vec3(0.2, 0.15, 0.17), wrap) + 0.5 * smoothstep(-0.02, 0.0, hilt) * vec3(0.5, 0.42, 0.45);
    float gem = length(p - vec2(0.0, 0.235)) - 0.02;
    c = mix(c, vec3(0.95, 0.08, 0.16) * (0.8 + 0.9 * uPulse), smoothstep(0.004, -0.004, gem));
  }
  vec3 glow = vec3(1.0, 0.1, 0.14) * halo * (1.0 - a);
  finalColor = vec4(c * a + glow, a + halo * 0.15 * (1.0 - a));
}`;

// A great slash, along the quad (its head at uProg): white edge, red body in streaks, a black shadow
// around, thinning and burning out as uFade falls.
export const SLASH = `
void main(void) {
  float x = vUV.x, v = (vUV.y - 0.5) * 2.0;
  float lead = smoothstep(uProg, uProg - 0.04, x);
  float body = pow(max(sin(3.14159 * clamp(x, 0.0, 1.0)), 0.0), 0.6);
  v += 0.06 * sin(x * 3.1);
  float n = fbm(vec2(x * 7.0 - uTime * 5.0, v * 5.0));
  float th = body * (0.1 + 0.34 * uFade);
  float edge = abs(v) + (n - 0.5) * 0.28;
  float red = smoothstep(th, th * 0.2, edge);
  float core = exp(-v * v / (0.0006 + 0.006 * uFade * body)) * body;
  float dark = smoothstep(th * 2.1, th * 0.7, edge) * 0.7;
  float lit_ = exp(-abs(v) * (5.0 - 2.0 * uFade)) * body * 0.7;
  vec3 c = vec3(1.0, 0.06, 0.1) * (red * (0.6 + 1.3 * n) + lit_) + vec3(1.0, 0.9, 0.88) * core * 2.0;
  float a = max(dark, max(red, core)) * lead * uFade;
  finalColor = vec4(c * lead * uFade, a);
}`;

// One side (uSide) of a card cut along the line A-B (uLine: ax, ay, bx, by in card widths), its edge
// glowing (uEdge, uHeat) with charred matter next to it. uAsp: the card's height / width.
export const CUT = `
void main(void) {
  vec2 p = vec2(vUV.x, vUV.y * uAsp), A = uLine.xy, B = uLine.zw;
  vec2 d = normalize(B - A);
  float s = dot(p - A, vec2(-d.y, d.x)) * uSide;
  vec4 c = texture(uFace, vUV);
  float keep = smoothstep(0.0, 0.006, s);
  float n = fbm(p * 9.0 + uTime * 0.6);
  c.rgb *= mix(1.0, 0.25 + 0.75 * smoothstep(0.0, 0.16, s + (n - 0.5) * 0.12), uChar);
  c.rgb += uEdge * exp(-max(s, 0.0) * (22.0 + 26.0 * n)) * uHeat * c.a * 1.7;
  c.rgb += vec3(1.0) * exp(-max(s, 0.0) * 130.0) * uHeat * c.a;
  finalColor = c * keep * uAlpha;
}`;

// A card going: eaten along uDir as uQ goes 0..1, an edge of light (uEdge) at the front, charred before
// it; its colours lost on the way (uGrey, uChar 0..1).
export const DISSOLVE = `
void main(void) {
  vec2 uv = vUV;
  float way = dot(uv - 0.5, uDir) + 0.5;
  float n = fbm(uv * vec2(6.0, 8.5) + uSeed), fine = fbm(uv * vec2(22.0, 30.0) + uSeed);
  float f = way * 0.66 + n * 0.28 + fine * 0.1;
  float d = f - uQ * 1.12 + 0.04;
  // near the front the matter is drawn out, like sand in the wind
  uv -= uDir * exp(-max(d, 0.0) * 26.0) * 0.035 * (fine - 0.3) * step(0.001, uQ);
  vec4 c = texture(uFace, clamp(uv, 0.0, 1.0));
  float l = dot(c.rgb, vec3(0.3, 0.59, 0.11));
  c.rgb = mix(c.rgb, vec3(l) * uTone, uGrey);
  c.rgb *= mix(1.0, 0.16 + 0.3 * l + 0.12 * fine, uChar);
  float on = step(0.001, uQ);
  c.rgb *= mix(1.0, smoothstep(0.0, 0.16, d), 0.85 * on);
  // embers already running through the matter before the front
  c.rgb += uEdge * pow(max(1.0 - abs(n * 2.0 - 1.0), 0.0), 14.0) * uChar * c.a * (0.5 + 0.5 * sin(uTime * 7.0 + n * 30.0)) * 0.9;
  float keep = smoothstep(0.0, 0.012, d);
  c.rgb += (uEdge * exp(-max(d, 0.0) * 36.0) * 1.9 + vec3(1.0, 0.95, 0.85) * exp(-max(d, 0.0) * 110.0)) * on * c.a;
  finalColor = c * mix(1.0, keep, on) * uAlpha;
}`;

// A wet tongue along a ribbon: round flesh, a groove down its middle, papillae, saliva that shines.
// uLen / uWide: its length over its width (its round tip).
export const TONGUE = `
void main(void) {
  float v = (vUV.y - 0.5) * 2.0, x = vUV.x;
  float toTip = (1.0 - x) * uLong, r = 0.62;
  float half_ = toTip < r ? sqrt(max(0.0, 1.0 - pow(1.0 - toTip / r, 2.0))) : 1.0;
  float q = abs(v) / max(half_, 0.001);
  float a = smoothstep(1.0, 0.93, q);
  if (a <= 0.0) { finalColor = vec4(0.0); return; }
  float nz = sqrt(max(0.0, 1.0 - q * q));
  float s = x * uLong;
  float pap = noise(vec2(s * 9.0, v * 9.0));
  vec3 c = mix(vec3(0.32, 0.02, 0.1), vec3(0.95, 0.36, 0.5), pow(nz, 0.8));
  c *= 0.86 + 0.26 * pap;
  c = mix(c, vec3(0.5, 0.05, 0.16), exp(-pow((v - 0.05) * 9.0, 2.0)) * 0.6);
  float light = exp(-pow((v + 0.42 + 0.1 * sin(s * 1.4 - uTime * 3.0)) * 5.5, 2.0));
  float wet = smoothstep(0.35, 0.7, noise(vec2(s * 2.4 - uTime * 2.0, v * 2.0)));
  c += vec3(1.0, 0.82, 0.88) * light * (0.2 + 0.75 * wet);
  c += vec3(1.0) * pow(max(0.0, noise(vec2(s * 5.0 - uTime * 1.4, v * 6.0)) - 0.78), 1.0) * 2.6 * nz;
  c *= 0.35 + 0.65 * smoothstep(0.0, 0.12, x);
  finalColor = vec4(c * a, a);
}`;

// A parasite's tendril along a ribbon: dark wet flesh in rings, veins, a glow that travels along it.
export const TENDRIL = `
void main(void) {
  float x = vUV.x, v = (vUV.y - 0.5) * 2.0;
  float s = x * uLong;
  float w = 0.62 + 0.16 * sin(s * 1.5 + uSeed) + 0.2 * exp(-pow(fract(x * 1.5 - uTime * 0.32 + uSeed) - 0.5, 2.0) * 60.0);
  float q = abs(v) / w;
  float a = smoothstep(1.0, 0.86, q);
  float halo = exp(-max(abs(v) - w, 0.0) * 5.0) * 0.28 * (1.0 - a) * (1.0 - smoothstep(0.75, 1.0, abs(v)));
  float nz = sqrt(max(0.0, 1.0 - q * q));
  float rings = 0.5 + 0.5 * sin(s * 5.2 - uTime * 1.6 + v * v * 2.4);
  vec3 c = mix(vec3(0.1, 0.01, 0.04), vec3(0.62, 0.1, 0.24), nz * (0.55 + 0.45 * rings));
  float vein = pow(1.0 - abs(2.0 * noise(vec2(s * 1.6, v * 2.2 + uSeed)) - 1.0), 7.0);
  float beat = exp(-pow(fract(x * 1.5 - uTime * 0.32 + uSeed) - 0.5, 2.0) * 60.0);
  c += vec3(1.0, 0.24, 0.42) * vein * (0.35 + 0.9 * beat) * nz;
  c += vec3(1.0, 0.75, 0.82) * exp(-pow((v + 0.34) * 6.0, 2.0)) * (0.25 + 0.4 * rings) * a;
  c = mix(c, vec3(0.35, 1.0, 0.5), uHeal * (0.35 + 0.65 * beat) * nz * 0.6);
  vec3 g = mix(vec3(0.85, 0.12, 0.3), vec3(0.3, 1.0, 0.5), uHeal) * halo;
  float ends = smoothstep(0.0, 0.03, x) * smoothstep(1.0, 0.97, x) * uAlpha;
  finalColor = vec4((c * a + g) * ends, (a + halo * 0.5) * ends);
}`;

// The stomach's window: the swallowed card seen through it, bent, in juices that slosh and bubble; a
// rim of flesh. uFace: its picture; uDrop: the light of a bite.
export const BELLY = `
void main(void) {
  vec2 p = (vUV - 0.5) * 2.0 * 1.35;
  float ang = atan(p.y, p.x);
  float r = length(p) * (1.0 + 0.02 * sin(ang * 5.0 + uTime * 2.2) + 0.015 * sin(ang * 9.0 - uTime * 3.1));
  float in_ = smoothstep(1.0, 0.98, r);
  vec2 q = p * (0.66 + 0.2 * r * r);
  q += 0.025 * vec2(sin(uTime * 1.7 + p.y * 4.0), cos(uTime * 1.4 + p.x * 4.0));
  vec3 c = texture(uFace, clamp(vec2(0.5) + q * vec2(0.5, 0.5 / uAsp), 0.0, 1.0)).rgb;
  c = mix(c, vec3(dot(c, vec3(0.333))) * vec3(1.15, 0.6, 0.68), 0.35);
  float level = 0.1 + 0.06 * sin(p.x * 4.0 + uTime * 2.3) + 0.03 * sin(p.x * 9.0 - uTime * 3.4) - 0.1 * uBite;
  float juice = smoothstep(0.0, 0.04, p.y - level);
  c = mix(c, c * vec3(0.75, 1.0, 0.35) + vec3(0.12, 0.2, 0.0), juice * 0.75);
  c += vec3(0.9, 1.0, 0.45) * exp(-abs(p.y - level) * 45.0) * 0.8;
  vec2 cell = vec2(p.x * 5.0, p.y * 5.0 + uTime * 1.1), id = floor(cell);
  float bub = length(fract(cell) - 0.5 - 0.25 * (hash2(id) - 0.5)) - 0.1 - 0.14 * hash(id);
  c += vec3(0.85, 1.0, 0.5) * exp(-abs(bub) * 34.0) * step(0.62, hash(id + 3.0)) * juice * 0.8;
  c *= 1.0 - 0.75 * smoothstep(0.45, 1.0, r);
  c += vec3(1.0, 0.85, 0.92) * exp(-pow(length((p - vec2(-0.36, -0.52)) * vec2(1.0, 2.2)) * 3.4, 2.0)) * 0.6;
  float rim = smoothstep(0.96, 1.0, r) * smoothstep(1.16, 1.13, r);
  float fold = noise(vec2(cos(ang), sin(ang)) * 6.0 + vec2(r * 4.0, uTime * 0.4));
  float ridge = 1.0 - abs((r - 1.06) / 0.1);
  vec3 flesh = mix(vec3(0.3, 0.02, 0.12), vec3(0.98, 0.45, 0.66), ridge * (0.5 + 0.6 * fold)) + vec3(1.0, 0.85, 0.9) * exp(-pow((r - 1.035) * 60.0, 2.0)) * (0.2 + 0.6 * fold) * step(p.y, 0.4);
  float glow = exp(-max(r - 1.14, 0.0) * 12.0) * (1.0 - in_) * (1.0 - rim) * smoothstep(1.35, 1.2, r) * (0.45 + 0.6 * uBite);
  finalColor = vec4(mix(c * in_, flesh, rim) + vec3(0.96, 0.4, 0.7) * glow, max(in_, max(rim, glow * 0.4)));
}`;

// The scythe of the knell: a spectral crescent on a circle (its radius: 0.4 of the quad), its point
// ahead, smoke trailing behind. Turned by its mesh.
export const SCYTHE = `
void main(void) {
  vec2 p = (vUV - 0.5) / 0.4;
  float r = length(p), a = atan(p.y, p.x);
  float x = a / 1.0; // 0: the point, 1: the heel; then the trail
  float n = fbm(vec2(a * 6.0 - uTime * 2.0, r * 14.0));
  float th = 0.21 * pow(max(sin(3.14159 * clamp(x, 0.0, 1.0)), 0.0), 0.75);
  float on = step(0.0, x) * step(x, 1.0);
  float blade = on * smoothstep(1.005, 0.997, r) * smoothstep(1.0 - th - 0.006, 1.0 - th, r);
  float edge = on * exp(-abs(r - 1.0) * 110.0);
  float bevel = (r - (1.0 - th)) / max(th, 0.001);
  vec3 steel = mix(vec3(0.24, 0.14, 0.45), vec3(0.96, 0.94, 1.0), pow(clamp(bevel, 0.0, 1.0), 1.6)) * (0.8 + 0.4 * n);
  float tr = smoothstep(0.1, 0.6, x) * (1.0 - smoothstep(0.5, 1.9, x));
  float smoke = tr * smoothstep(0.72, 0.98, r) * smoothstep(1.02 + 0.03 * n, 0.98, r) * smoothstep(0.25, 0.75, n);
  float halo = exp(-abs(r - 0.95) * 13.0) * smoothstep(-0.12, 0.1, x) * (1.0 - smoothstep(0.7, 1.7, x));
  vec3 c = steel * blade + vec3(0.8, 0.72, 1.0) * edge * 1.2 + vec3(0.48, 0.28, 0.98) * (smoke * 0.8 * (1.0 - blade) + halo * 0.4);
  float al = max(blade, smoke * 0.55);
  finalColor = vec4(c, al) * uAlpha;
}`;

// Mist around a card: curls of fog that turn (uSpin) around its rim, its middle left clear. The quad is
// the card's box times uGrow.
export const MIST = `
void main(void) {
  vec2 p = (vUV - 0.5) * uGrow * 2.0; // 1: the card's edge
  vec2 q = abs(p) - vec2(0.86);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.14; // the card's rim at 0
  float a = atan(p.y, p.x), t = uTime * uSpin;
  vec2 sw = vec2(cos(a + t), sin(a + t)) * (1.6 + d * 1.3);
  float w = fbm(sw * 1.5 + vec2(uTime * 0.12, 0.0));
  float n = fbm(sw * 2.2 + w * 1.6 - vec2(0.0, uTime * 0.18));
  float band = smoothstep(-0.55, 0.02, d) * (1.0 - smoothstep(0.1, 0.62 + 0.2 * w, d));
  float fog = band * smoothstep(0.28, 0.72, n);
  // the turned wind: bright streaks racing around
  float st = pow(noise(vec2(cos(a + t * 2.4), sin(a + t * 2.4)) * 2.4 + vec2(d * 9.0 + 4.0, 7.0)), 3.0) * exp(-pow((d - 0.1) * 5.5, 2.0)) * uWind;
  float edge = smoothstep(1.0, 0.8, max(abs(vUV.x - 0.5), abs(vUV.y - 0.5)) * 2.0);
  vec3 c = mix(vec3(0.6, 0.72, 0.86), vec3(0.97, 0.99, 1.0), smoothstep(0.3, 0.8, n));
  float al = (fog * 0.62 + st * 0.9) * uAlpha * edge;
  finalColor = vec4((c * fog * 0.62 + vec3(0.9, 0.97, 1.0) * st) * uAlpha * edge, al * 0.9);
}`;

// The charm's lock: a heart of rose neon, glass inside, lit along its rim. uGlow: its beat.
export const HEART = `
float dot2(vec2 v) { return dot(v, v); }
float sdHeart(vec2 p) { p.x = abs(p.x);
  if (p.y + p.x > 1.0) return sqrt(dot2(p - vec2(0.25, 0.75))) - sqrt(2.0) / 4.0;
  return sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y); }
void main(void) {
  vec2 p = vec2((vUV.x - 0.5) * 1.9, (0.82 - vUV.y) * 1.9 );
  float d = sdHeart(p + vec2(0.0, 0.06));
  float n = noise(vec2(atan(p.y - 0.5, abs(p.x)) * 4.0 + uTime * 3.0, uTime));
  float line = exp(-pow(d / 0.018, 2.0)), glow = exp(-abs(d) * 11.0) * (0.5 + 0.45 * n) * (0.7 + 0.4 * uGlow);
  float in_ = smoothstep(0.0, -0.05, d);
  float glass = in_ * (0.07 + 0.16 * exp(d * 9.0)) * (0.6 + 0.5 * uGlow);
  float shine = in_ * exp(-pow(length((p - vec2(-0.26, 0.78)) * vec2(1.0, 1.7)) * 5.5, 2.0));
  float run = exp(-pow(fract(atan(p.y - 0.5, abs(p.x)) / 3.1416 + 0.5 - uTime * 0.6) - 0.5, 2.0) * 240.0) * exp(-abs(d) * 26.0);
  vec3 c = vec3(1.0, 0.95, 0.98) * line + vec3(1.0, 0.25, 0.62) * (glow + glass) + vec3(1.0, 0.8, 0.92) * (shine * 0.16 + run);
  float al = max(line, glass * 0.8);
  finalColor = vec4(c, al) * uAlpha;
}`;

// A skin's matter swelling where it was touched: a half disc on the card's side (uDir: the way out),
// cracks of light (uHot) in a dark body (uDark), its border torn. uSwell 0..1.
export const SKIN = `
void main(void) {
  vec2 p = (vUV - 0.5) * 2.0;
  float n = fbm(p * 3.4 + uSeed), m = fbm(p * 8.0 - uTime * uFlow + uSeed * 3.0);
  float out_ = p.x * uDir;
  float r = length(p * vec2(out_ > 0.0 ? 2.3 - 1.0 * uSwell : 1.2, 1.0)) + (n - 0.5) * 0.65;
  float body = smoothstep(uSwell * 0.95, uSwell * 0.95 - 0.12, r);
  float vein = pow(max(1.0 - abs(2.0 * m - 1.0), 0.0), uSharp);
  float rim = exp(-pow((r - uSwell * 0.9) * 14.0, 2.0));
  vec3 c = mix(uDark, uMid, n * 0.9) + uHot * (vein * 1.2 + rim * 0.9) * (0.75 + 0.25 * sin(uTime * 11.0 + n * 9.0));
  float a = max(body, rim * 0.8) * uAlpha;
  finalColor = vec4(c * a, a * 0.95);
}`;

// A wisp of the curse, along a ribbon: black smoke with a violet heart, unravelling at its tail.
export const WISP = `
void main(void) {
  float v = (vUV.y - 0.5) * 2.0, x = vUV.x;
  float n = fbm(vec2(x * 7.0 - uTime * 4.0, v * 2.4 + uSeed));
  float body = smoothstep(1.0, 0.15, abs(v) + (n - 0.5) * 1.3) * smoothstep(0.0, 0.35, x) * smoothstep(1.0, 0.95, x);
  float heart = exp(-v * v * 12.0) * (0.35 + 0.9 * n) * body;
  vec3 c = mix(vec3(0.09, 0.02, 0.16), vec3(0.35, 0.1, 0.6), n) * body + vec3(0.75, 0.4, 1.0) * heart;
  finalColor = vec4(c, body * 0.9) * uAlpha;
}`;
