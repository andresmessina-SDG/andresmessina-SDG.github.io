// The book covers: cloth, gold foil, and a little cut-paper picture of the friends.
import type * as THREE from 'three';
import { makeCanvas, ctx2d, mulberry } from './paper';
import * as A from './art';
import { tr } from './i18n';
import { BOOK } from './levels';

const W = 1100, H = 1300;
const TAU = Math.PI * 2;
type G = CanvasRenderingContext2D;

// The friends as they look in the game: the baked Blender figures' own art, cut out of its black backing.
const figs: Record<string, HTMLCanvasElement> = {};

/** Take the figures' pictures from their loaded models (no extra download); then redraw the cover. */
export function setCoverFigures(models: Record<string, THREE.Object3D>) {
  for (const name of ['hero', 'pip', 'pebble', 'tuck']) {
    let img: CanvasImageSource | undefined;
    models[name]?.traverse((o) => {
      const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
      if (!img && map?.image) img = map.image as CanvasImageSource;
    });
    if (img) figs[name] = cutOut(img);
  }
}

/** Clear the black outside the sticker's cream border; its soft rim is un-blended from the black. */
function cutOut(img: CanvasImageSource) {
  const { width, height } = img as { width: number; height: number };
  const c = makeCanvas(width, height);
  const g = ctx2d(c);
  g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height);
  const p = d.data, w = c.width, h = c.height;
  const lum = (i: number) => Math.max(p[i], p[i + 1], p[i + 2]);
  const bg = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const k = stack.pop()!;
    if (bg[k] || lum(k * 4) > 40) continue;
    bg[k] = 1;
    const x = k % w, y = (k - x) / w;
    if (x > 0) stack.push(k - 1);
    if (x < w - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - w);
    if (y < h - 1) stack.push(k + w);
  }
  for (let k = 0; k < w * h; k++) {
    const i = k * 4;
    if (bg[k]) { p[i + 3] = 0; continue; }
    const x = k % w, y = (k - x) / w;
    const rim = (x > 1 && bg[k - 2]) || (x < w - 2 && bg[k + 2]) || (y > 1 && bg[k - 2 * w]) || (y < h - 2 && bg[k + 2 * w])
      || (x > 0 && bg[k - 1]) || (x < w - 1 && bg[k + 1]) || (y > 0 && bg[k - w]) || (y < h - 1 && bg[k + w]);
    if (!rim) continue;
    const a = Math.min(1, lum(i) / 245);
    p[i + 3] = Math.round(a * 255);
    if (a > 0) for (let j = 0; j < 3; j++) p[i + j] = Math.min(255, p[i + j] / a);
  }
  g.putImageData(d, 0, 0);
  return c;
}

/** Brushed gold leaf, lighter where the lamp catches it. */
function goldFoil(g: G) {
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, '#f3dc9a');
  grd.addColorStop(0.3, '#d2a550');
  grd.addColorStop(0.55, '#f0d48a');
  grd.addColorStop(0.8, '#bf9244');
  grd.addColorStop(1, '#e9c777');
  return grd;
}

/** Stamp into the cloth: a pressed shadow underneath, then the foil. */
function stamp(g: G, draw: () => void) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 3;
  g.shadowOffsetY = 2;
  draw();
  g.restore();
}

function fitFont(g: G, text: string, style: string, size: number, maxW: number) {
  g.font = `${style} ${size}px Georgia, serif`;
  while (g.measureText(text).width > maxW && size > 20) g.font = `${style} ${--size}px Georgia, serif`;
}

function cloth(g: G, color: string) {
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  const r = mulberry(5);
  for (let y = 0; y < H; y += 3) {
    g.fillStyle = `rgba(255,255,255,${0.018 + r() * 0.03})`;
    g.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 3) {
    g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`;
    g.fillRect(x, 0, 1, H);
  }
  // softly worn, darker toward the edges like a well-loved book
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.32)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------- gold ornaments
function snowflake(g: G, x: number, y: number, r: number) {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    for (const k of [0.45, 0.7]) {
      g.moveTo(0, -r * k);
      g.lineTo(-r * 0.22, -r * (k + 0.18));
      g.moveTo(0, -r * k);
      g.lineTo(r * 0.22, -r * (k + 0.18));
    }
    g.stroke();
  }
  g.restore();
}
function flowerMark(g: G, x: number, y: number, r: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.42, r * 0.26, a, 0, TAU);
    g.fill();
  }
}
function sunMark(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.arc(x, y, r * 0.42, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.stroke();
  }
}
function leafMark(g: G, x: number, y: number, r: number, vein = '#295e6e') {
  g.save();
  g.translate(x, y);
  g.rotate(-0.6);
  g.beginPath();
  g.moveTo(0, -r);
  g.quadraticCurveTo(r * 0.85, -r * 0.2, 0, r * 0.8);
  g.quadraticCurveTo(-r * 0.85, -r * 0.2, 0, -r);
  g.fill();
  g.strokeStyle = vein;
  g.lineWidth = Math.max(1.2, r * 0.12);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(0, -r * 0.7);
  g.lineTo(0, r * 1.05);
  g.stroke();
  g.restore();
}
function heartMark(g: G, x: number, y: number, r: number) {
  g.beginPath();
  g.moveTo(x, y + r * 0.8);
  g.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.55, y - r, x, y - r * 0.35);
  g.bezierCurveTo(x + r * 0.55, y - r, x + r * 1.3, y - r * 0.1, x, y + r * 0.8);
  g.fill();
}

/** Double gold rule, a seasonal mark in each corner, and a little heart top and bottom. */
function frame(g: G, two: boolean) {
  const foil = goldFoil(g);
  stamp(g, () => {
    g.strokeStyle = foil;
    g.fillStyle = foil;
    g.lineWidth = 5;
    g.strokeRect(58, 58, W - 116, H - 116);
    g.lineWidth = 1.6;
    g.strokeRect(80, 80, W - 160, H - 160);
    const corners: [number, number][] = [[80, 80], [W - 80, 80], [80, H - 80], [W - 80, H - 80]];
    corners.forEach(([x, y], i) => {
      // a little cloth-coloured clearing so the mark sits on the rules
      g.save();
      g.shadowColor = 'transparent';
      g.fillStyle = two ? '#295e6e' : '#23395c';
      g.beginPath();
      g.arc(x, y, 30, 0, TAU);
      g.fill();
      g.restore();
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 30, 0, TAU);
      g.stroke();
      g.lineWidth = 2.6;
      if (!two) snowflake(g, x, y, 19);
      else [flowerMark, sunMark, leafMark, snowflake][i](g, x, y, i === 3 ? 19 : 18);
    });
    heartMark(g, W / 2, 58, 11);
    heartMark(g, W / 2, H - 58, 11);
  });
}

/** A gold flourish under the title: two curling lines and a mark between them. */
function flourish(g: G, y: number, two: boolean) {
  const foil = goldFoil(g);
  stamp(g, () => {
    g.strokeStyle = foil;
    g.fillStyle = foil;
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(W / 2 + s * 30, y);
      g.bezierCurveTo(W / 2 + s * 90, y - 14, W / 2 + s * 140, y + 14, W / 2 + s * 200, y);
      g.stroke();
      g.beginPath();
      g.arc(W / 2 + s * 206, y, 4, 0, TAU);
      g.fill();
    }
    if (two) heartMark(g, W / 2, y + 2, 12);
    else snowflake(g, W / 2, y, 14);
  });
}

// ------------------------------------------------------------- the picture
// An arched window in the cover, like a picture glued into a storybook.
const PX = 205, PW = 690, PY = 560, PH = 560, PR = PW / 2;
function archPath(g: G, inset = 0) {
  const x0 = PX + inset, x1 = PX + PW - inset, y1 = PY + PH - inset, r = PR - inset;
  g.beginPath();
  g.moveTo(x0, y1);
  g.lineTo(x0, PY + PR);
  g.arc(PX + PR, PY + PR, r, Math.PI, 0);
  g.lineTo(x1, y1);
  g.closePath();
}

/** A layer of cut paper with a wavy top edge, casting a soft shadow on the layer behind. */
function hill(g: G, seed: number, top: number, amp: number, color: string, waves = 2.2) {
  const r = mulberry(seed);
  const ph = r() * TAU;
  // drawn on its own sheet first: Chrome's canvas can wipe the cover when this shadow is cast
  // straight onto it inside the arch's clip
  const sheet = makeCanvas(PW + 40, PH + 40);
  const s = ctx2d(sheet);
  s.translate(20 - PX, 20 - PY);
  s.shadowColor = 'rgba(20,30,50,0.28)';
  s.shadowBlur = 14;
  s.shadowOffsetY = -4;
  s.fillStyle = color;
  s.beginPath();
  s.moveTo(PX - 10, PY + PH + 10);
  for (let x = PX - 10; x <= PX + PW + 10; x += 8) {
    const t = (x - PX) / PW;
    s.lineTo(x, top - Math.sin(t * Math.PI * waves + ph) * amp - Math.sin(t * 17 + ph) * amp * 0.08);
  }
  s.lineTo(PX + PW + 10, PY + PH + 10);
  s.closePath();
  s.fill();
  g.drawImage(sheet, PX - 20, PY - 20);
}

function fallbackFigure(name: string) {
  if (name === 'hero') return A.hero();
  if (name === 'pip') return A.penguin({ scarf: '#c8413b', tuft: true });
  if (name === 'pebble') return A.penguin({ scarf: '#2f8f83', bow: '#e58fb0' });
  if (name === 'tuck') return A.penguin({ scarf: '#e2b13c', beanie: '#3f6fb0' });
  return undefined;
}

/** A figure standing on the snow, with its own little cast shadow. */
function figure(g: G, name: string, cx: number, foot: number, h: number, flip = false) {
  const f = figs[name] ?? fallbackFigure(name);
  if (!f) return;
  const w = (f.width / f.height) * h;
  g.save();
  g.fillStyle = 'rgba(30,40,60,0.22)';
  g.beginPath();
  g.ellipse(cx + w * 0.12, foot - 4, w * 0.42, 10, 0, 0, TAU);
  g.fill();
  g.translate(cx, 0);
  if (flip) g.scale(-1, 1);
  g.shadowColor = 'rgba(20,20,40,0.3)';
  g.shadowBlur = 10;
  g.shadowOffsetY = 4;
  g.drawImage(f, -w / 2, foot - h, w, h);
  g.restore();
}

function glow(g: G, x: number, y: number, r: number, a: number) {
  const grd = g.createRadialGradient(x, y, 0, x, y, r);
  grd.addColorStop(0, `rgba(255,214,140,${a})`);
  grd.addColorStop(0.45, `rgba(255,180,100,${a * 0.4})`);
  grd.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = grd;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Book One: a starry winter night, northern lights, and a lantern held up in the snow. */
function winterNight(g: G) {
  const r = mulberry(11);
  const sky = g.createLinearGradient(0, PY, 0, PY + PH);
  sky.addColorStop(0, '#152448');
  sky.addColorStop(0.45, '#22466e');
  sky.addColorStop(0.75, '#3f8492');
  sky.addColorStop(1, '#8cc9cf');
  g.fillStyle = sky;
  g.fillRect(PX, PY, PW, PH);
  // northern lights: two soft ribbons of celeste and teal
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const [y0, col, a] of [[PY + 210, '120,230,215', 0.38], [PY + 250, '150,200,255', 0.22]] as [number, string, number][]) {
    for (let i = 0; i < 140; i++) {
      const t = i / 139, x = PX + 40 + t * (PW - 80), y = y0 + Math.sin(t * 5 + y0) * 34 - t * 40;
      const grd = g.createLinearGradient(x, y - 90, x, y + 20);
      grd.addColorStop(0, `rgba(${col},0)`);
      grd.addColorStop(0.75, `rgba(${col},${a * 0.5 * Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.sin(t * 40))})`);
      grd.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grd;
      g.fillRect(x - 6, y - 90, 12, 110);
    }
  }
  g.restore();
  // stars: a few twinkly ones and lots of tiny ones
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(255,248,220,${0.35 + r() * 0.6})`;
    g.beginPath();
    g.arc(PX + r() * PW, PY + r() * PH * 0.55, 0.8 + r() * 1.8, 0, TAU);
    g.fill();
  }
  const st = A.star();
  for (const [x, y, s] of [[PX + 150, PY + 120, 34], [PX + 520, PY + 90, 42], [PX + 600, PY + 200, 26], [PX + 250, PY + 230, 22]]) {
    g.drawImage(st, x - s / 2, y - s / 2, s, s);
  }
  const moon = A.moon();
  g.drawImage(moon, PX + 420, PY + 120, 96, 96);
  // snowy hills, back to front, in ice blues; a pine and an igloo on the way
  hill(g, 3, PY + 400, 26, '#a8cbdc', 1.6);
  const pine = A.pine(4, 'full');
  g.drawImage(pine, PX + 70, PY + 300, 70, 105);
  g.drawImage(A.pine(9, 'full'), PX + 128, PY + 330, 52, 78);
  hill(g, 7, PY + 450, 20, '#d3e8f0', 2.4);
  g.drawImage(A.igloo(), PX + 520, PY + 380, 120, 84);
  hill(g, 12, PY + 500, 14, '#f4f8fa', 1.4);
  // the friends, and the lantern's warm light around them
  const foot = PY + PH - 30;
  glow(g, PX + 360, foot - 120, 230, 0.55);
  figure(g, 'pip', PX + 205, foot - 6, 205);
  figure(g, 'pebble', PX + 505, foot - 6, 195, true);
  figure(g, 'hero', PX + 352, foot + 6, 250);
  const lan = A.lantern();
  g.drawImage(lan, PX + 398, foot - 150, 50, 75);
  g.save();
  g.globalCompositeOperation = 'screen';
  glow(g, PX + 423, foot - 108, 90, 0.75);
  g.restore();
  // falling snow
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`;
    g.beginPath();
    g.arc(PX + r() * PW, PY + r() * PH, 1.5 + r() * 3, 0, TAU);
    g.fill();
  }
}

/** Book Two: one hillside through the year, blossom on one side and snow on the other. */
function yearRound(g: G) {
  const r = mulberry(17);
  const sky = g.createLinearGradient(0, PY, 0, PY + PH);
  sky.addColorStop(0, '#8fcfe0');
  sky.addColorStop(0.6, '#cdebf0');
  sky.addColorStop(1, '#f4f6e6');
  g.fillStyle = sky;
  g.fillRect(PX, PY, PW, PH);
  g.drawImage(A.sun(), PX + 470, PY + 70, 130, 130);
  const cl = A.cloud();
  g.drawImage(cl, PX + 90, PY + 150, 170, (cl.height / cl.width) * 170);
  // a soft rainbow
  g.save();
  g.globalAlpha = 0.28;
  g.lineWidth = 12;
  ['#e58fb0', '#f2b441', '#9fd38a', '#7cc6d6', '#9a8fd6'].forEach((c, i) => {
    g.strokeStyle = c;
    g.beginPath();
    g.arc(PX + PW / 2, PY + 480, 300 - i * 12, Math.PI * 1.08, Math.PI * 1.92);
    g.stroke();
  });
  g.restore();
  hill(g, 21, PY + 390, 28, '#8fc0a4', 1.5);
  g.drawImage(A.pine(5, 'none'), PX + 90, PY + 290, 66, 99);
  g.drawImage(A.pine(8, 'cap'), PX + 560, PY + 300, 62, 93);
  hill(g, 25, PY + 445, 18, '#b4d98e', 2.2);
  hill(g, 29, PY + 498, 12, '#d3eaa6', 1.3);
  // flowers and shells in the grass
  const fl: [string, number, number][] = [['#e58fb0', 60, 520], ['#f2b441', 120, 540], ['#f4a9b8', 590, 515], ['#ffffff', 640, 545], ['#e58fb0', 30, 548]];
  fl.forEach(([c, x, y], i) => g.drawImage(A.flower(c, i + 3), PX + x, PY + y - 70, 40, 63));
  g.drawImage(A.shell(), PX + 470, PY + 530, 34, 34);
  g.drawImage(A.starfish(), PX + 190, PY + 528, 36, 36);
  const foot = PY + PH - 24;
  figure(g, 'pip', PX + 200, foot - 8, 190);
  figure(g, 'pebble', PX + 500, foot - 8, 182, true);
  figure(g, 'tuck', PX + 350, foot + 4, 245);
  // the year turning: blossom petals on the left, autumn leaves and snow on the right
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(244,169,184,${0.6 + r() * 0.4})`;
    g.beginPath();
    g.ellipse(PX + 30 + r() * 230, PY + 80 + r() * 330, 6, 3.5, r() * TAU, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 9; i++) {
    const c = ['#e0703a', '#e3a83c', '#c9562f'][i % 3];
    g.fillStyle = c;
    g.save();
    g.shadowColor = 'rgba(60,40,20,0.25)';
    g.shadowBlur = 3;
    g.shadowOffsetY = 2;
    leafMark(g, PX + 560 + r() * 110, PY + 190 + r() * 150, 11 + r() * 5, 'rgba(120,50,20,0.45)');
    g.restore();
  }
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgba(255,255,255,${0.7 + r() * 0.3})`;
    g.beginPath();
    g.arc(PX + 560 + r() * 120, PY + 60 + r() * 380, 1.5 + r() * 2.5, 0, TAU);
    g.fill();
  }
}

/** The picture, clipped into its arch, with a paper mount and a gold edge. */
function picture(g: G, two: boolean) {
  // the cream paper mount, slightly raised off the cloth
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 18;
  g.shadowOffsetY = 6;
  g.fillStyle = '#f3ead6';
  archPath(g, -16);
  g.fill();
  g.restore();
  g.save();
  archPath(g);
  g.clip();
  (two ? yearRound : winterNight)(g);
  // inner shadow: the picture sits a little below the mount
  g.lineWidth = 26;
  g.strokeStyle = 'rgba(40,30,20,0.18)';
  g.filter = 'blur(8px)';
  archPath(g);
  g.stroke();
  g.filter = 'none';
  g.restore();
  stamp(g, () => {
    g.strokeStyle = goldFoil(g);
    g.lineWidth = 3;
    archPath(g, -16);
    g.stroke();
  });
}

export function coverCanvas() {
  const c = makeCanvas(W, H);
  const g = ctx2d(c);
  const two = BOOK === 2;
  cloth(g, two ? '#295e6e' : '#23395c');
  frame(g, two);
  const foil = goldFoil(g);
  g.textAlign = 'center';
  const kicker = two ? tr('The Penguin Rescue · Book Two', 'Спасение пингвина · Книга вторая') : tr('A pop-up adventure', 'Книжка-раскладушка');
  const t1 = two ? tr('A Year', 'Год') : tr('The Penguin', 'Спасение');
  const t2 = two ? tr('on the Page', 'на странице') : tr('Rescue', 'пингвина');
  stamp(g, () => {
    g.fillStyle = foil;
    fitFont(g, kicker, 'italic', 50, W - 300);
    g.fillText(kicker, W / 2, 200);
    fitFont(g, t1.length > t2.length ? t1 : t2, 'bold', 122, W - 260);
    g.fillText(t1, W / 2, 330);
    g.fillText(t2, W / 2, 452);
  });
  flourish(g, 505, two);
  picture(g, two);
  const sub = two ? tr('in which the seasons turn', 'в которой сменяются времена года') : tr('in which a lantern is raised', 'в которой поднимают фонарик');
  stamp(g, () => {
    g.fillStyle = foil;
    fitFont(g, sub, 'italic', 42, W - 300);
    g.fillText(sub, W / 2, 1182);
  });
  return c;
}
