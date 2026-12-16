// All character, prop and scenery art, drawn as layered cut paper in canvas.
// These are stand-ins for painted or generated textures: each returns a canvas.
import { makeCanvas, ctx2d, mulberry } from './paper';
import { tr } from './i18n';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Each paper layer casts a small shadow on the one beneath it. */
function layer(g: G, fn: () => void, depth = 1) {
  g.save();
  g.shadowColor = 'rgba(45,28,12,0.34)';
  g.shadowBlur = 3.5 * depth;
  g.shadowOffsetX = 1.2 * depth;
  g.shadowOffsetY = 2.2 * depth;
  fn();
  g.restore();
}
function ell(g: G, x: number, y: number, rx: number, ry: number, rot: number, fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, TAU);
  g.fill();
}
const circ = (g: G, x: number, y: number, r: number, fill: string) => ell(g, x, y, r, r, 0, fill);
function poly(g: G, pts: number[], fill: string) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
}
function fold(g: G, x1: number, y1: number, x2: number, y2: number, a = 0.18) {
  g.strokeStyle = `rgba(90,70,50,${a})`;
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
}

export interface PenguinOpts {
  scarf: string;
  bow?: string;
  beanie?: string;
  tuft?: boolean;
  sad?: boolean;
}

export function penguin(o: PenguinOpts) {
  const c = makeCanvas(240, 310);
  const g = ctx2d(c);
  const navy = '#24344a', cream = '#fbf5e6', orange = '#f0962c';
  layer(g, () => {
    ell(g, 92, 290, 27, 12, 0, orange);
    ell(g, 148, 290, 27, 12, 0, orange);
  });
  layer(g, () => {
    ell(g, 47, 190, 20, 60, 0.38, '#1c2a3b');
    ell(g, 193, 190, 20, 60, -0.38, '#1c2a3b');
  });
  layer(g, () => ell(g, 120, 178, 80, 108, 0, navy), 1.5);
  if (o.tuft) {
    layer(g, () => poly(g, [112, 76, 106, 52, 120, 68, 128, 46, 132, 74], navy));
  }
  layer(g, () => ell(g, 120, 206, 56, 78, 0, cream));
  layer(g, () => {
    g.fillStyle = cream;
    g.beginPath();
    g.arc(99, 116, 31, 0, TAU);
    g.moveTo(172, 116);
    g.arc(141, 116, 31, 0, TAU);
    g.fill();
  });
  circ(g, 84, 132, 9, 'rgba(240,130,130,0.55)');
  circ(g, 156, 132, 9, 'rgba(240,130,130,0.55)');
  for (const ex of [101, 139]) {
    circ(g, ex, 112, 8, '#141a22');
    circ(g, ex + 2.5, 109, 2.8, '#ffffff');
  }
  if (o.sad) {
    g.strokeStyle = '#141a22';
    g.lineWidth = 3.5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(88, 96); g.lineTo(108, 100);
    g.moveTo(152, 96); g.lineTo(132, 100);
    g.stroke();
  }
  layer(g, () => poly(g, [107, 124, 133, 124, 120, 142], orange));
  layer(g, () => {
    g.fillStyle = o.scarf;
    g.beginPath();
    g.roundRect(54, 148, 132, 22, 11);
    g.fill();
    poly(g, [146, 160, 170, 162, 176, 214, 156, 216], o.scarf);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 4; i++) g.fillRect(70 + i * 30, 150, 10, 18);
  });
  if (o.bow) {
    layer(g, () => {
      poly(g, [150, 74, 182, 58, 178, 92], o.bow!);
      poly(g, [150, 74, 128, 52, 132, 88], o.bow!);
      circ(g, 152, 74, 8, o.bow!);
    });
  }
  if (o.beanie) {
    layer(g, () => {
      g.fillStyle = o.beanie!;
      g.beginPath();
      g.ellipse(120, 84, 58, 36, 0, Math.PI, TAU);
      g.fill();
      g.fillStyle = '#f4ead4';
      g.beginPath();
      g.roundRect(60, 78, 120, 16, 8);
      g.fill();
      circ(g, 120, 44, 14, '#f4ead4');
    });
  }
  return c;
}

/** The hero: a small explorer in a red parka. */
export function hero() {
  const c = makeCanvas(220, 300);
  const g = ctx2d(c);
  const parka = '#d24d2b', fur = '#f2e4c6', skin = '#f1c49c';
  layer(g, () => {
    ell(g, 86, 286, 25, 12, 0, '#4a2e1f');
    ell(g, 134, 286, 25, 12, 0, '#4a2e1f');
  });
  layer(g, () => {
    g.fillStyle = '#2d3a55';
    g.fillRect(74, 236, 22, 50);
    g.fillRect(124, 236, 22, 50);
  });
  layer(g, () => {
    poly(g, [40, 180, 30, 222, 58, 224, 66, 176], parka);
    poly(g, [180, 180, 190, 222, 162, 224, 154, 176], parka);
    circ(g, 42, 226, 14, '#6b3b23');
    circ(g, 178, 226, 14, '#6b3b23');
  });
  layer(g, () => {
    g.fillStyle = parka;
    g.beginPath();
    g.moveTo(68, 140);
    g.lineTo(152, 140);
    g.quadraticCurveTo(176, 200, 180, 250);
    g.lineTo(40, 250);
    g.quadraticCurveTo(44, 200, 68, 140);
    g.fill();
  }, 1.4);
  layer(g, () => {
    g.fillStyle = fur;
    g.fillRect(40, 238, 140, 14);
  });
  fold(g, 110, 150, 110, 238, 0.3);
  for (let i = 0; i < 3; i++) {
    g.fillStyle = '#f2e4c6';
    g.fillRect(114, 166 + i * 22, 12, 6);
  }
  layer(g, () => circ(g, 110, 100, 62, parka), 1.4);
  layer(g, () => {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      circ(g, 110 + Math.cos(a) * 44, 102 + Math.sin(a) * 44, 11, fur);
    }
    circ(g, 110, 102, 44, fur);
  });
  layer(g, () => circ(g, 110, 104, 35, skin));
  circ(g, 97, 100, 4.5, '#2a1d15');
  circ(g, 123, 100, 4.5, '#2a1d15');
  circ(g, 90, 114, 7, 'rgba(230,110,100,0.45)');
  circ(g, 130, 114, 7, 'rgba(230,110,100,0.45)');
  g.strokeStyle = '#2a1d15';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(110, 110, 9, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  return c;
}

/** Grimfin: an orca in a pirate's tricorn, facing right. */
export function orca() {
  const c = makeCanvas(580, 320);
  const g = ctx2d(c);
  const black = '#161a22';
  layer(g, () => {
    g.fillStyle = black;
    g.beginPath();
    g.moveTo(118, 172);
    g.quadraticCurveTo(80, 120, 26, 92);
    g.quadraticCurveTo(70, 140, 96, 170);
    g.quadraticCurveTo(66, 210, 30, 250);
    g.quadraticCurveTo(84, 226, 124, 182);
    g.fill();
  });
  layer(g, () => {
    g.fillStyle = black;
    g.beginPath();
    g.moveTo(262, 104);
    g.quadraticCurveTo(286, 60, 318, 22);
    g.quadraticCurveTo(326, 70, 352, 98);
    g.fill();
  });
  layer(g, () => {
    g.fillStyle = black;
    g.beginPath();
    g.moveTo(104, 172);
    g.bezierCurveTo(170, 116, 310, 92, 430, 112);
    g.bezierCurveTo(510, 126, 556, 168, 546, 198);
    g.bezierCurveTo(532, 236, 440, 256, 340, 254);
    g.bezierCurveTo(232, 252, 150, 216, 104, 172);
    g.fill();
  }, 1.6);
  ell(g, 330, 118, 44, 10, -0.05, 'rgba(120,128,140,0.6)');
  layer(g, () => {
    g.fillStyle = '#f3efe4';
    g.beginPath();
    g.moveTo(236, 244);
    g.bezierCurveTo(330, 212, 450, 206, 534, 210);
    g.bezierCurveTo(516, 238, 430, 258, 336, 254);
    g.closePath();
    g.fill();
  });
  layer(g, () => ell(g, 422, 150, 34, 14, -0.25, '#f3efe4'));
  layer(g, () => ell(g, 330, 232, 46, 16, 0.6, black));
  // teeth and grin
  g.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) poly(g, [478 + i * 9, 202, 486 + i * 9, 202, 482 + i * 9, 212], '#ffffff');
  g.strokeStyle = '#000';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(470, 201);
  g.quadraticCurveTo(510, 206, 540, 196);
  g.stroke();
  // eye, angry brow
  circ(g, 466, 170, 9, '#ffffff');
  circ(g, 468, 171, 5, '#c42b2e');
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(448, 150);
  g.lineTo(482, 160);
  g.stroke();
  // tricorn hat
  layer(g, () => {
    g.fillStyle = '#20202a';
    g.beginPath();
    g.moveTo(398, 126);
    g.quadraticCurveTo(410, 64, 452, 58);
    g.quadraticCurveTo(494, 64, 510, 132);
    g.quadraticCurveTo(454, 108, 398, 126);
    g.fill();
    g.strokeStyle = '#d9a441';
    g.lineWidth = 4;
    g.stroke();
    circ(g, 454, 94, 10, '#f3efe4');
    g.strokeStyle = '#f3efe4';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(440, 108); g.lineTo(468, 116);
    g.moveTo(468, 106); g.lineTo(440, 116);
    g.stroke();
  }, 1.3);
  return c;
}

export function lantern() {
  const c = makeCanvas(140, 210);
  const g = ctx2d(c);
  g.strokeStyle = '#3b2a1e';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(70, 40, 20, Math.PI, TAU);
  g.stroke();
  layer(g, () => {
    g.fillStyle = '#3b2a1e';
    g.fillRect(44, 40, 52, 14);
    g.fillRect(48, 166, 44, 12);
  });
  layer(g, () => ell(g, 70, 110, 52, 60, 0, '#e2562f'), 1.4);
  const grd = g.createRadialGradient(70, 112, 4, 70, 112, 50);
  grd.addColorStop(0, 'rgba(255,240,170,1)');
  grd.addColorStop(0.5, 'rgba(255,190,90,0.75)');
  grd.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(70, 110, 50, 58, 0, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(120,40,20,0.45)';
  g.lineWidth = 2;
  for (const k of [-0.6, -0.25, 0.25, 0.6]) {
    g.beginPath();
    g.ellipse(70, 110, Math.abs(k) * 52, 60, 0, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2);
    g.stroke();
  }
  poly(g, [64, 178, 76, 178, 74, 204, 66, 204], '#c9a23f');
  return c;
}

export function boat() {
  const c = makeCanvas(270, 180);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [134, 8, 70, 104, 198, 104], '#efe6d1');
    poly(g, [134, 8, 134, 104, 198, 104], '#e0d4bb');
  });
  layer(g, () => {
    poly(g, [14, 100, 256, 100, 212, 164, 58, 164], '#f7f0e0');
    poly(g, [135, 100, 256, 100, 212, 164, 135, 164], '#e8dec8');
  }, 1.4);
  g.fillStyle = '#c8413b';
  poly(g, [34, 116, 244, 116, 238, 126, 40, 126], '#c8413b');
  fold(g, 135, 100, 135, 164, 0.3);
  fold(g, 134, 8, 134, 104, 0.25);
  return c;
}

export function bucket() {
  const c = makeCanvas(190, 200);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [60, 74, 46, 22, 78, 34, 82, 70], '#7d93a8');
    poly(g, [104, 70, 98, 12, 128, 30, 120, 72], '#94a9bc');
    poly(g, [128, 76, 150, 30, 160, 58, 140, 82], '#7d93a8');
  });
  g.strokeStyle = '#5a4a3a';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(95, 84, 62, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
  layer(g, () => {
    poly(g, [28, 80, 162, 80, 146, 190, 44, 190], '#3f7db3');
    g.fillStyle = '#6fa3d1';
    g.fillRect(24, 74, 142, 14);
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.fillRect(36, 130, 120, 10);
  }, 1.4);
  return c;
}

export function fish() {
  const c = makeCanvas(150, 80);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [18, 18, 44, 40, 18, 62], '#7d93a8');
    ell(g, 86, 40, 52, 24, 0, '#94a9bc');
  });
  circ(g, 118, 34, 5, '#1b222c');
  return c;
}

/** A rock with a cap of snow (or, in autumn, of moss). */
export function rock(seed: number, cap = '#f5f7fa') {
  const r = mulberry(seed);
  const c = makeCanvas(210, 170);
  const g = ctx2d(c);
  const pts: number[] = [];
  const n = 9;
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    const rad = 80 + r() * 22;
    pts.push(105 + Math.cos(a) * rad * 1.1, 165 + Math.sin(a) * rad * (0.95 + r() * 0.3));
  }
  layer(g, () => poly(g, pts, '#878a92'), 1.4);
  for (let i = 0; i < 4; i++) {
    const x = 30 + r() * 140, y = 70 + r() * 70;
    poly(g, [x, y, x + 30 + r() * 20, y + 10, x + 10, y + 40], i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)');
  }
  layer(g, () => {
    const top = pts.slice(6, 14);
    poly(g, [...top, top[top.length - 2], top[top.length - 1] + 16, top[0], top[1] + 20], cap);
  });
  return c;
}

export function iceberg(seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(230, 280);
  const g = ctx2d(c);
  const pts = [10, 275];
  const peaks = 4;
  for (let i = 1; i < peaks * 2; i++) {
    const x = 10 + (i / (peaks * 2)) * 210;
    const y = i % 2 ? 30 + r() * 90 : 120 + r() * 60;
    pts.push(x, y);
  }
  pts.push(220, 275);
  layer(g, () => poly(g, pts, '#e7f2fb'), 1.5);
  for (let i = 2; i < pts.length - 2; i += 2) {
    if ((i / 2) % 2 === 1) poly(g, [pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i] + 10, 275], 'rgba(120,170,215,0.32)');
  }
  return c;
}

export function igloo() {
  const c = makeCanvas(280, 180);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#f4f8fb';
    g.beginPath();
    g.ellipse(140, 176, 128, 160, 0, Math.PI, TAU);
    g.fill();
  }, 1.5);
  g.strokeStyle = 'rgba(110,150,190,0.45)';
  g.lineWidth = 2;
  for (const y of [146, 112, 78, 46]) {
    const w = 128 * Math.sqrt(1 - Math.pow((176 - y) / 160, 2));
    g.beginPath();
    g.moveTo(140 - w, y);
    g.lineTo(140 + w, y);
    g.stroke();
    for (let x = 140 - w + 28; x < 140 + w; x += 40) {
      g.beginPath();
      g.moveTo(x + ((y / 34) % 2) * 20, y);
      g.lineTo(x + ((y / 34) % 2) * 20, y + 32);
      g.stroke();
    }
  }
  layer(g, () => {
    g.fillStyle = '#2d4f7a';
    g.beginPath();
    g.ellipse(176, 178, 34, 52, 0, Math.PI, TAU);
    g.fill();
  });
  return c;
}

export function cage() {
  const c = makeCanvas(220, 250);
  const g = ctx2d(c);
  const wood = '#7a5232';
  layer(g, () => {
    g.fillStyle = wood;
    g.fillRect(8, 20, 204, 18);
    g.fillRect(8, 222, 204, 22);
    for (let i = 0; i < 6; i++) g.fillRect(14 + i * 38, 30, 10, 196);
  }, 1.3);
  layer(g, () => {
    circ(g, 30, 140, 12, '#d8b56b');
    g.strokeStyle = '#d8b56b';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(24, 150); g.lineTo(14, 176);
    g.moveTo(36, 150); g.lineTo(42, 178);
    g.stroke();
  });
  return c;
}

export function post() {
  const c = makeCanvas(60, 190);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#7a5232';
    g.fillRect(16, 10, 28, 178);
    g.fillStyle = '#d8b56b';
    g.fillRect(12, 40, 36, 8);
    g.fillRect(12, 56, 36, 8);
  });
  return c;
}

export function sun() {
  const c = makeCanvas(240, 240);
  const g = ctx2d(c);
  layer(g, () => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      poly(g, [120 + Math.cos(a - 0.14) * 70, 120 + Math.sin(a - 0.14) * 70, 120 + Math.cos(a) * 112, 120 + Math.sin(a) * 112, 120 + Math.cos(a + 0.14) * 70, 120 + Math.sin(a + 0.14) * 70], '#f2b441');
    }
  });
  layer(g, () => circ(g, 120, 120, 72, '#f7cf5c'), 1.4);
  circ(g, 98, 112, 6, '#7a4a1e');
  circ(g, 142, 112, 6, '#7a4a1e');
  g.strokeStyle = '#7a4a1e';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(120, 128, 20, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  return c;
}

export function moon() {
  const c = makeCanvas(220, 220);
  const g = ctx2d(c);
  const tmp = makeCanvas(220, 220);
  const t = ctx2d(tmp);
  circ(t, 110, 110, 90, '#f6e7b0');
  t.globalCompositeOperation = 'destination-out';
  circ(t, 160, 84, 80, '#000');
  layer(g, () => g.drawImage(tmp, 0, 0), 1.4);
  circ(g, 60, 120, 5, '#8a7440');
  return c;
}

export function star() {
  const c = makeCanvas(70, 70);
  const g = ctx2d(c);
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 13 : 32;
    pts.push(35 + Math.cos(a) * r, 35 + Math.sin(a) * r);
  }
  layer(g, () => poly(g, pts, '#f6e39a'));
  return c;
}

export function cloud() {
  const c = makeCanvas(280, 130);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (const [x, y, r] of [[70, 82, 44], [128, 62, 56], [190, 78, 46], [232, 96, 30], [36, 102, 26]]) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
    }
    g.rect(36, 90, 200, 36);
    g.fill();
  }, 1.4);
  return c;
}

function ridge(w: number, h: number, seed: number, peaks: number, fill: string, cap: string | null, minY: number) {
  const r = mulberry(seed);
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  const pts = [0, h];
  const tops: [number, number][] = [];
  for (let i = 0; i <= peaks * 2; i++) {
    const x = (i / (peaks * 2)) * w;
    const y = i % 2 ? minY + r() * (h * 0.35) : h * 0.55 + r() * h * 0.25;
    pts.push(x, y);
    if (i % 2) tops.push([x, y]);
  }
  pts.push(w, h);
  layer(g, () => poly(g, pts, fill), 2);
  if (cap) {
    for (let i = 2; i < pts.length - 2; i += 4) {
      const [x0, y0, x1, y1, x2, y2] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3], pts[i + 4], pts[i + 5]];
      if (x2 === undefined) break;
      const k = 0.3;
      poly(g, [x1, y1, x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, x1 + (x2 - x1) * k * 0.5, y1 + (y2 - y1) * k + 10, x1, y1 + 22, x1 + (x0 - x1) * k * 0.5, y1 + (y0 - y1) * k + 8, x1 + (x0 - x1) * k, y1 + (y0 - y1) * k], cap);
    }
  }
  return c;
}

export const mountainsBack = () => ridge(1300, 340, 5, 6, '#a9bcd3', '#eef3f9', 20);
export const mountainsFront = () => ridge(1300, 260, 9, 8, '#d7e3ef', '#ffffff', 40);
export const cliff = () => ridge(800, 420, 3, 4, '#5b74a0', '#9fb4d6', 20);

export function wave(night: boolean) {
  const c = makeCanvas(260, 70);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = night ? '#3b679b' : '#87bde4';
    g.beginPath();
    g.moveTo(0, 70);
    g.lineTo(0, 40);
    for (let x = 0; x <= 260; x += 65) {
      g.quadraticCurveTo(x + 16, 4, x + 32, 30);
      g.quadraticCurveTo(x + 48, 52, x + 65, 34);
    }
    g.lineTo(260, 70);
    g.fill();
  });
  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x < 260; x += 65) {
    g.moveTo(x + 10, 30);
    g.quadraticCurveTo(x + 18, 14, x + 30, 24);
  }
  g.stroke();
  return c;
}

export function flag() {
  const c = makeCanvas(80, 150);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#6b4a2e';
    g.fillRect(12, 10, 7, 138);
    poly(g, [19, 12, 74, 32, 19, 54], '#d9443a');
  });
  const f = fish();
  g.drawImage(f, 22, 22, 40, 20);
  return c;
}

/** Plain dark silhouette (for the lantern shadow play). No die-cut border. */
export function silhouette(src: HTMLCanvasElement) {
  const c = makeCanvas(src.width, src.height);
  const g = ctx2d(c);
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#05070d';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

export function planks() {
  const c = makeCanvas(256, 256);
  const g = ctx2d(c);
  g.fillStyle = '#b07d45';
  g.fillRect(0, 0, 256, 256);
  const r = mulberry(4);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = `rgba(${90 + r() * 40},${55 + r() * 20},25,0.35)`;
    g.fillRect(0, i * 64 + 2, 256, 60);
    g.fillStyle = 'rgba(60,35,15,0.6)';
    g.fillRect(0, i * 64, 256, 3);
    for (let k = 0; k < 6; k++) {
      g.fillStyle = 'rgba(70,40,15,0.25)';
      g.fillRect(r() * 256, i * 64 + 6 + r() * 50, 40 + r() * 80, 1.5);
    }
    circ(g, 20, i * 64 + 32, 3, 'rgba(50,30,10,0.6)');
    circ(g, 236, i * 64 + 32, 3, 'rgba(50,30,10,0.6)');
  }
  return c;
}

/** Auntie Puffin, a knitter. */
export function puffin() {
  const c = makeCanvas(230, 300);
  const g = ctx2d(c);
  layer(g, () => {
    ell(g, 90, 288, 24, 11, 0, '#f07a2a');
    ell(g, 140, 288, 24, 11, 0, '#f07a2a');
  });
  layer(g, () => {
    ell(g, 44, 190, 18, 56, 0.35, '#1d2026');
    ell(g, 186, 190, 18, 56, -0.35, '#1d2026');
  });
  layer(g, () => ell(g, 115, 186, 76, 100, 0, '#22262e'), 1.5);
  layer(g, () => ell(g, 115, 214, 52, 70, 0, '#fbf5e6'));
  layer(g, () => ell(g, 115, 112, 46, 40, 0, '#ece6da'));
  // beak: striped
  layer(g, () => {
    poly(g, [112, 106, 168, 118, 112, 140], '#e8542c');
    poly(g, [112, 106, 128, 109, 128, 137, 112, 140], '#f2c443');
    poly(g, [128, 109, 140, 112, 140, 134, 128, 137], '#3d4652');
  });
  circ(g, 94, 104, 7, '#141a22');
  circ(g, 96, 101, 2.4, '#ffffff');
  g.strokeStyle = '#c0392b';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(84, 96); g.lineTo(90, 92);
  g.stroke();
  circ(g, 82, 124, 8, 'rgba(240,130,130,0.5)');
  // knitting needles and a half-made scarf
  layer(g, () => {
    g.strokeStyle = '#b08850';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(70, 186); g.lineTo(160, 156);
    g.moveTo(74, 160); g.lineTo(162, 188);
    g.stroke();
    poly(g, [96, 172, 136, 172, 132, 236, 100, 236], '#e2b13c');
    g.fillStyle = 'rgba(255,255,255,0.3)';
    for (let y = 182; y < 232; y += 12) g.fillRect(100, y, 32, 4);
  });
  return c;
}

export function yarn(color = '#c8413b') {
  const c = makeCanvas(150, 150);
  const g = ctx2d(c);
  layer(g, () => circ(g, 75, 78, 58, color), 1.4);
  g.strokeStyle = 'rgba(255,220,210,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    g.beginPath();
    g.ellipse(75, 78, 56, 18 + i * 7, -0.6 + i * 0.25, 0, Math.PI * 2);
    g.stroke();
  }
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(120, 112);
  g.quadraticCurveTo(140, 140, 112, 146);
  g.stroke();
  return c;
}

/** A snowy paper pine. */
/** A pine of cut card tiers: snow on every tier, a little left on top (spring), or none (summer). */
export function pine(seed: number, snow: 'full' | 'cap' | 'none' = 'full') {
  const r = mulberry(seed);
  const c = makeCanvas(200, 300);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#6b4a2e';
    g.fillRect(90, 240, 20, 56);
  });
  const greens = ['#2f5d4e', '#356a58', '#2a5446'];
  for (let i = 0; i < 4; i++) {
    const y = 30 + i * 55, w = 46 + i * 22 + r() * 8;
    layer(g, () => {
      poly(g, [100, y - 30, 100 - w, y + 70, 100 + w, y + 70], greens[i % 3]);
      if (snow === 'full') poly(g, [100, y - 30, 100 - w * 0.55, y + 22, 100 - w * 0.2, y + 14, 100, y + 26, 100 + w * 0.3, y + 12, 100 + w * 0.6, y + 24], '#f6f9fb');
      else if (snow === 'cap' && i === 0) poly(g, [100, y - 30, 100 - w * 0.3, y + 4, 100, y + 10, 100 + w * 0.3, y + 2], '#f6f9fb');
    }, 1.3);
  }
  return c;
}

/** Bobble, a seal pup. */
export function seal() {
  const c = makeCanvas(260, 220);
  const g = ctx2d(c);
  const grey = '#9aa7b4';
  layer(g, () => {
    poly(g, [30, 190, 4, 160, 18, 200, 4, 214, 40, 206], '#7f8c99');
    ell(g, 76, 200, 26, 12, -0.3, '#7f8c99');
  });
  layer(g, () => {
    g.fillStyle = grey;
    g.beginPath();
    g.moveTo(30, 196);
    g.bezierCurveTo(60, 130, 120, 90, 170, 80);
    g.bezierCurveTo(230, 70, 252, 120, 236, 156);
    g.bezierCurveTo(220, 196, 150, 210, 30, 206);
    g.fill();
  }, 1.5);
  ell(g, 120, 186, 70, 18, -0.08, 'rgba(255,255,255,0.35)');
  for (let i = 0; i < 8; i++) circ(g, 70 + i * 18, 150 + (i % 3) * 10, 3.5, 'rgba(90,100,110,0.45)');
  circ(g, 186, 112, 10, '#141a22');
  circ(g, 214, 116, 10, '#141a22');
  circ(g, 189, 108, 3.5, '#fff');
  circ(g, 217, 112, 3.5, '#fff');
  ell(g, 206, 134, 9, 6, 0, '#2a2f38');
  g.strokeStyle = 'rgba(40,45,55,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(206 + s * 8, 138); g.lineTo(206 + s * 34, 132);
    g.moveTo(206 + s * 8, 142); g.lineTo(206 + s * 32, 146);
  }
  g.stroke();
  circ(g, 176, 134, 8, 'rgba(240,130,130,0.5)');
  return c;
}

export function ball() {
  const c = makeCanvas(140, 140);
  const g = ctx2d(c);
  layer(g, () => circ(g, 70, 72, 56, '#f4f0e4'), 1.4);
  const cols = ['#d9443a', '#f2b441', '#3f7db3'];
  for (let i = 0; i < 3; i++) {
    g.fillStyle = cols[i];
    g.beginPath();
    g.moveTo(70, 72);
    g.arc(70, 72, 56, -Math.PI / 2 + (i * 2 * Math.PI) / 3, -Math.PI / 2 + (i * 2 * Math.PI) / 3 + Math.PI / 3);
    g.fill();
  }
  circ(g, 70, 72, 9, '#f4f0e4');
  return c;
}

/** Wider ridges so the scenery spans the bigger book. */
export const ridgeBack = (seed: number) => ridge(1300, 340, seed, 6, '#a9bcd3', '#eef3f9', 20);
export const ridgeFront = (seed: number) => ridge(1300, 260, seed, 8, '#d7e3ef', '#ffffff', 40);
export const cliffWide = () => ridge(1300, 460, 3, 6, '#5b74a0', '#9fb4d6', 20);

// ------------------------------------------------------------------ extra-cute bits

/** Grimfin with a little brass spyglass held up to his eye. */
export function orcaSpyglass() {
  const c = orca();
  const g = ctx2d(c);
  layer(g, () => {
    g.save();
    g.translate(470, 168);
    g.rotate(-0.12);
    g.fillStyle = '#c99a3c';
    g.beginPath();
    g.roundRect(-6, -13, 74, 26, 6);
    g.fill();
    g.fillStyle = '#e3bb5c';
    g.fillRect(14, -15, 8, 30);
    g.fillRect(44, -16, 8, 32);
    g.fillStyle = '#8fd0ff';
    g.beginPath();
    g.ellipse(68, 0, 6, 13, 0, 0, TAU);
    g.fill();
    g.restore();
  }, 1.3);
  return c;
}

export function heart(color = '#f06a8a') {
  const c = makeCanvas(90, 84);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(45, 78);
    g.bezierCurveTo(4, 50, 2, 18, 24, 10);
    g.bezierCurveTo(36, 6, 44, 14, 45, 22);
    g.bezierCurveTo(46, 14, 54, 6, 66, 10);
    g.bezierCurveTo(88, 18, 86, 50, 45, 78);
    g.fill();
  });
  circ(g, 30, 26, 6, 'rgba(255,255,255,0.55)');
  return c;
}

function bubble(text: string, color: string) {
  const c = makeCanvas(110, 120);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.ellipse(55, 50, 46, 44, 0, 0, TAU);
    g.moveTo(40, 86);
    g.lineTo(34, 116);
    g.lineTo(62, 90);
    g.fill();
  }, 1.4);
  g.fillStyle = color;
  g.font = 'bold 72px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 55, 54);
  return c;
}
export const bang = () => bubble('!', '#d9443a');
export const question = () => bubble('?', '#3f6fb0');

/** A striped lighthouse with a face; asleep until you light it. */
export function lighthouse(awake: boolean) {
  const c = makeCanvas(160, 320);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [40, 312, 120, 312, 106, 100, 54, 100], '#f4efe4');
    for (const y of [130, 190, 250]) {
      const t = (y - 100) / 212, w0 = 26 + t * 14, t2 = (y + 30 - 100) / 212, w1 = 26 + t2 * 14;
      poly(g, [80 - w0, y, 80 + w0, y, 80 + w1, y + 30, 80 - w1, y + 30], '#d9443a');
    }
  }, 1.5);
  layer(g, () => {
    g.fillStyle = '#3b3a48';
    g.fillRect(46, 88, 68, 14);
    g.fillStyle = awake ? '#ffe58a' : '#8b93a8';
    g.fillRect(56, 50, 48, 40);
    poly(g, [48, 52, 112, 52, 80, 14], '#d9443a');
    circ(g, 80, 12, 6, '#3b3a48');
  });
  if (awake) {
    const grd = g.createRadialGradient(80, 70, 4, 80, 70, 60);
    grd.addColorStop(0, 'rgba(255,240,170,0.9)');
    grd.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = grd;
    g.fillRect(20, 10, 120, 120);
  }
  // face on the white stripe
  g.strokeStyle = '#2a2433';
  g.fillStyle = '#2a2433';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  if (awake) {
    circ(g, 68, 172, 5, '#2a2433');
    circ(g, 92, 172, 5, '#2a2433');
    circ(g, 70, 170, 1.8, '#fff');
    circ(g, 94, 170, 1.8, '#fff');
    g.beginPath();
    g.arc(80, 178, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(68, 170, 6, 0.1 * Math.PI, 0.9 * Math.PI);
    g.moveTo(98, 170);
    g.arc(92, 170, 6, 0.1 * Math.PI, 0.9 * Math.PI);
    g.stroke();
    g.font = 'bold 22px Georgia, serif';
    g.fillText('z', 112, 150);
    g.font = 'bold 15px Georgia, serif';
    g.fillText('z', 124, 134);
  }
  circ(g, 60, 182, 6, 'rgba(240,130,130,0.55)');
  circ(g, 100, 182, 6, 'rgba(240,130,130,0.55)');
  return c;
}

/** A drowsy little fog cloud. */
export function fogCloud() {
  const c = cloud();
  const g = ctx2d(c);
  g.strokeStyle = '#6a7390';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(112, 80, 7, 0.1 * Math.PI, 0.9 * Math.PI);
  g.moveTo(152, 80);
  g.arc(146, 80, 7, 0.1 * Math.PI, 0.9 * Math.PI);
  g.stroke();
  circ(g, 104, 92, 6, 'rgba(240,150,170,0.55)');
  circ(g, 156, 92, 6, 'rgba(240,150,170,0.55)');
  g.beginPath();
  g.arc(130, 96, 4, 0, Math.PI);
  g.stroke();
  return c;
}

/** A floating crate with a fish peeking out. */
export function crate() {
  const c = makeCanvas(170, 160);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [104, 40, 140, 14, 150, 30, 118, 52], '#94a9bc');
    circ(g, 132, 26, 4, '#1b222c');
  });
  layer(g, () => {
    g.fillStyle = '#b07d45';
    g.fillRect(16, 44, 138, 104);
    g.fillStyle = 'rgba(70,40,15,0.45)';
    g.fillRect(16, 76, 138, 4);
    g.fillRect(16, 110, 138, 4);
    g.fillStyle = '#8a5d30';
    g.fillRect(16, 44, 14, 104);
    g.fillRect(140, 44, 14, 104);
  }, 1.4);
  g.fillStyle = '#fbf5e6';
  g.font = 'bold 26px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(tr('FISH', 'РЫБА'), 85, 102);
  return c;
}

export function footprint() {
  const c = makeCanvas(64, 64);
  const g = ctx2d(c);
  ell(g, 22, 34, 9, 14, -0.2, 'rgba(90,110,150,0.5)');
  ell(g, 42, 30, 9, 14, 0.2, 'rgba(90,110,150,0.5)');
  return c;
}

export const seaIceberg = (seed: number) => iceberg(seed);

// ------------------------------------------------------------------ the glacier and the party

/** Grandpa Walrus, in a knitted cap, with or without his spectacles. */
export function walrus(specs: boolean) {
  const c = makeCanvas(300, 270);
  const g = ctx2d(c);
  const brown = '#a8724c', dark = '#8a5a3a';
  layer(g, () => {
    ell(g, 70, 250, 46, 14, -0.15, dark);
    ell(g, 236, 252, 40, 13, 0.2, dark);
  });
  layer(g, () => {
    g.fillStyle = brown;
    g.beginPath();
    g.moveTo(30, 252);
    g.bezierCurveTo(10, 170, 60, 70, 150, 64);
    g.bezierCurveTo(240, 58, 290, 140, 276, 252);
    g.closePath();
    g.fill();
  }, 1.6);
  // wrinkles
  g.strokeStyle = 'rgba(90,55,30,0.35)';
  g.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(150, 250 + i * 6, 70 + i * 22, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  }
  // muzzle, tusks, whiskers
  layer(g, () => {
    poly(g, [124, 168, 120, 236, 134, 232, 140, 170], '#fbf5e6');
    poly(g, [176, 168, 180, 236, 166, 232, 160, 170], '#fbf5e6');
  });
  layer(g, () => {
    circ(g, 132, 160, 26, '#e3c29f');
    circ(g, 168, 160, 26, '#e3c29f');
  });
  for (const [x, y] of [[118, 152], [126, 166], [138, 172], [182, 152], [174, 166], [162, 172], [140, 150], [160, 150]]) circ(g, x, y, 2.6, 'rgba(90,55,30,0.6)');
  ell(g, 150, 138, 13, 9, 0, '#5a3423');
  circ(g, 146, 135, 3, 'rgba(255,255,255,0.5)');
  if (specs) {
    for (const ex of [118, 182]) {
      circ(g, ex, 112, 8, '#141a22');
      circ(g, ex + 2.5, 109, 2.8, '#ffffff');
    }
  }
  circ(g, 100, 136, 10, 'rgba(240,130,130,0.45)');
  circ(g, 200, 136, 10, 'rgba(240,130,130,0.45)');
  if (specs) {
    g.strokeStyle = '#2a2420';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(118, 112, 19, 0, TAU);
    g.moveTo(201, 112);
    g.arc(182, 112, 19, 0, TAU);
    g.moveTo(137, 108); g.quadraticCurveTo(150, 100, 163, 108);
    g.stroke();
    g.fillStyle = 'rgba(200,230,255,0.25)';
    circ(g, 118, 112, 17, 'rgba(200,230,255,0.25)');
    circ(g, 182, 112, 17, 'rgba(200,230,255,0.25)');
  } else {
    // squinting hard, trying to see
    g.strokeStyle = '#141a22';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(106, 114); g.quadraticCurveTo(118, 104, 130, 114);
    g.moveTo(170, 114); g.quadraticCurveTo(182, 104, 194, 114);
    g.stroke();
  }
  // knitted cap with a bobble
  layer(g, () => {
    g.fillStyle = '#3f8a6a';
    g.beginPath();
    g.ellipse(150, 78, 56, 34, 0, Math.PI, TAU);
    g.fill();
    g.fillStyle = '#f2d98c';
    g.beginPath();
    g.roundRect(92, 70, 116, 14, 7);
    g.fill();
    circ(g, 150, 40, 13, '#f2d98c');
  });
  return c;
}

/** An arctic fox: Mama in a lilac shawl, or one of her kits. */
export function fox(kit: boolean) {
  const c = makeCanvas(240, 260);
  const g = ctx2d(c);
  const white = '#f7f9fc', shade = '#dfe6f0';
  const hs = kit ? 1.15 : 1; // kits are mostly head
  layer(g, () => {
    // the big fluffy tail curled round the side
    g.fillStyle = white;
    g.beginPath();
    g.moveTo(150, 240);
    g.bezierCurveTo(240, 236, 238, 150, 200, 120);
    g.bezierCurveTo(226, 170, 196, 214, 140, 214);
    g.fill();
    circ(g, 204, 126, 15, '#c9d6e6');
  });
  layer(g, () => ell(g, 116, 196, kit ? 52 : 62, kit ? 54 : 64, 0, white), 1.4);
  ell(g, 116, 214, kit ? 30 : 38, kit ? 34 : 42, 0, shade);
  layer(g, () => {
    ell(g, 92, 248, 16, 9, 0, shade);
    ell(g, 140, 248, 16, 9, 0, shade);
  });
  if (!kit) {
    layer(g, () => {
      poly(g, [58, 150, 174, 150, 150, 214, 116, 196, 82, 214], '#b49ad6');
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 5; i++) g.fillRect(70 + i * 20, 154, 8, 10);
    });
  }
  g.save();
  g.translate(116, 104);
  g.scale(hs, hs);
  layer(g, () => {
    poly(g, [-50, -20, -44, -82, -12, -40], white);
    poly(g, [50, -20, 44, -82, 12, -40], white);
  });
  poly(g, [-44, -30, -40, -68, -20, -42], '#f2b6c2');
  poly(g, [44, -30, 40, -68, 20, -42], '#f2b6c2');
  layer(g, () => {
    g.fillStyle = white;
    g.beginPath();
    g.moveTo(-58, -20);
    g.bezierCurveTo(-60, 30, -20, 50, 0, 52);
    g.bezierCurveTo(20, 50, 60, 30, 58, -20);
    g.bezierCurveTo(40, -48, -40, -48, -58, -20);
    g.fill();
  }, 1.3);
  for (const ex of [-22, 22]) {
    circ(g, ex, 0, 7.5, '#141a22');
    circ(g, ex + 2.5, -3, 2.6, '#ffffff');
  }
  ell(g, 0, 26, 8, 6, 0, '#141a22');
  circ(g, -36, 20, 8, 'rgba(240,130,130,0.5)');
  circ(g, 36, 20, 8, 'rgba(240,130,130,0.5)');
  g.strokeStyle = '#141a22';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-8, 36); g.quadraticCurveTo(0, 42, 8, 36);
  g.stroke();
  g.restore();
  return c;
}

/** A snowdrift with a fluffy fox tail sticking up behind it: someone is hiding! */
export function hidingTail() {
  const c = makeCanvas(220, 180);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#e6ecf5';
    g.beginPath();
    g.moveTo(132, 120);
    g.bezierCurveTo(130, 70, 160, 20, 196, 18);
    g.bezierCurveTo(206, 50, 178, 90, 168, 120);
    g.fill();
    circ(g, 194, 22, 13, '#c9d6e6');
  });
  layer(g, () => {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(6, 176);
    g.bezierCurveTo(20, 92, 90, 70, 130, 96);
    g.bezierCurveTo(170, 76, 214, 110, 214, 176);
    g.closePath();
    g.fill();
  }, 1.5);
  g.strokeStyle = 'rgba(140,170,205,0.45)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(40, 150); g.quadraticCurveTo(90, 128, 140, 144);
  g.stroke();
  return c;
}

export function spectacles() {
  const c = makeCanvas(150, 80);
  const g = ctx2d(c);
  layer(g, () => {
    g.strokeStyle = '#2a2420';
    g.lineWidth = 7;
    g.beginPath();
    g.arc(42, 44, 26, 0, TAU);
    g.moveTo(134, 44);
    g.arc(108, 44, 26, 0, TAU);
    g.moveTo(66, 38); g.quadraticCurveTo(75, 28, 84, 38);
    g.stroke();
  });
  circ(g, 42, 44, 22, 'rgba(200,230,255,0.45)');
  circ(g, 108, 44, 22, 'rgba(200,230,255,0.45)');
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(36, 38, 12, Math.PI * 1.1, Math.PI * 1.5);
  g.moveTo(96, 34);
  g.arc(102, 38, 12, Math.PI * 1.1, Math.PI * 1.5);
  g.stroke();
  return c;
}

const PARTY = ['#d9443a', '#f2b441', '#3f8ac4', '#e58fb0', '#4fa36e', '#9a7bd0'];

/** One scattered piece of paper bunting. */
export function bunting() {
  const c = makeCanvas(220, 120);
  const g = ctx2d(c);
  layer(g, () => {
    g.strokeStyle = '#8a6a4a';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(8, 20); g.quadraticCurveTo(110, 50, 212, 20);
    g.stroke();
    for (let i = 0; i < 4; i++) {
      const x = 30 + i * 48, y = 20 + Math.sin((i + 0.5) / 4 * Math.PI) * 22;
      poly(g, [x - 18, y - 2, x + 18, y - 2, x, y + 52], PARTY[i]);
    }
  });
  return c;
}

/** The whole garland, strung between two poles over the party. */
export function garland() {
  const c = makeCanvas(1400, 330);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#7a5232';
    g.fillRect(10, 30, 22, 296);
    g.fillRect(1368, 30, 22, 296);
    circ(g, 21, 28, 16, '#d9443a');
    circ(g, 1379, 28, 16, '#d9443a');
  }, 1.4);
  layer(g, () => {
    g.strokeStyle = '#8a6a4a';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(21, 50); g.quadraticCurveTo(700, 190, 1379, 50);
    g.stroke();
    for (let i = 0; i < 18; i++) {
      const t = (i + 0.5) / 18, x = 21 + t * 1358, y = 50 + 4 * t * (1 - t) * 70;
      poly(g, [x - 30, y - 2, x + 30, y - 2, x, y + 84], PARTY[i % PARTY.length]);
      circ(g, x, y + 22, 7, 'rgba(255,255,255,0.45)');
    }
  });
  return c;
}

/** A snowy bush, with or without its snowberries. */
export function berryBush(berries: boolean) {
  const c = makeCanvas(190, 150);
  const g = ctx2d(c);
  layer(g, () => {
    circ(g, 60, 100, 46, '#2f5d4e');
    circ(g, 130, 100, 46, '#356a58');
    circ(g, 95, 70, 50, '#2a5446');
  }, 1.4);
  layer(g, () => {
    ell(g, 95, 28, 46, 14, 0, '#f6f9fb');
    ell(g, 40, 66, 24, 9, -0.4, '#f6f9fb');
    ell(g, 152, 68, 24, 9, 0.4, '#f6f9fb');
  });
  if (berries) {
    for (const [x, y] of [[56, 96], [74, 116], [100, 92], [124, 112], [140, 88], [88, 62], [112, 66], [46, 120], [150, 122]]) {
      circ(g, x, y, 9, '#d63a4a');
      circ(g, x - 3, y - 3, 3, 'rgba(255,255,255,0.6)');
    }
  }
  return c;
}

export function snowman() {
  const c = makeCanvas(190, 270);
  const g = ctx2d(c);
  layer(g, () => circ(g, 95, 196, 70, '#ffffff'), 1.5);
  layer(g, () => circ(g, 95, 96, 52, '#ffffff'), 1.4);
  g.strokeStyle = 'rgba(140,170,205,0.4)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(95, 196, 60, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  layer(g, () => {
    g.strokeStyle = '#6b4a2e';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(40, 170); g.lineTo(4, 136); g.moveTo(16, 148); g.lineTo(8, 128);
    g.moveTo(150, 170); g.lineTo(186, 136); g.moveTo(174, 148); g.lineTo(184, 128);
    g.stroke();
  });
  for (const ex of [78, 112]) circ(g, ex, 86, 6, '#2a2a30');
  for (let i = 0; i < 5; i++) circ(g, 72 + i * 11.5, 116 + Math.sin((i / 4) * Math.PI) * 8, 3.5, '#2a2a30');
  layer(g, () => poly(g, [92, 94, 136, 104, 92, 106], '#f0962c'));
  circ(g, 66, 102, 8, 'rgba(240,130,130,0.45)');
  circ(g, 124, 102, 8, 'rgba(240,130,130,0.45)');
  layer(g, () => {
    g.fillStyle = '#3f6fb0';
    g.beginPath();
    g.roundRect(44, 138, 102, 18, 9);
    g.fill();
    poly(g, [112, 150, 132, 152, 138, 196, 118, 196], '#3f6fb0');
  });
  layer(g, () => {
    g.fillStyle = '#2a2a30';
    g.fillRect(66, 20, 58, 30);
    g.fillRect(52, 46, 86, 9);
    g.fillStyle = '#d9443a';
    g.fillRect(66, 38, 58, 7);
  });
  return c;
}

export function present() {
  const c = makeCanvas(150, 150);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#3f8ac4';
    g.fillRect(16, 56, 118, 88);
    g.fillStyle = '#5aa3d8';
    g.fillRect(8, 40, 134, 24);
  }, 1.4);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 4; i++) circ(g, 34 + i * 28, 104 + (i % 2) * 18, 6, 'rgba(255,255,255,0.35)');
  g.fillStyle = '#f2b441';
  g.fillRect(66, 40, 18, 104);
  g.fillRect(8, 46, 134, 12);
  layer(g, () => {
    ell(g, 56, 30, 24, 14, -0.4, '#f2b441');
    ell(g, 94, 30, 24, 14, 0.4, '#f2b441');
    circ(g, 75, 38, 10, '#e0a030');
  });
  return c;
}

/** Auntie Puffin's snowberry fish cake, with one candle. */
export function cake() {
  const c = makeCanvas(220, 200);
  const g = ctx2d(c);
  layer(g, () => ell(g, 110, 184, 100, 14, 0, '#e8eef5'));
  layer(g, () => {
    g.fillStyle = '#f6d7b0';
    g.beginPath();
    g.roundRect(30, 104, 160, 76, 14);
    g.fill();
  }, 1.4);
  layer(g, () => {
    g.fillStyle = '#fff6f8';
    g.beginPath();
    g.roundRect(26, 96, 168, 26, 13);
    g.fill();
    for (let i = 0; i < 6; i++) ell(g, 40 + i * 28, 124, 10, 12, 0, '#fff6f8');
  });
  for (let i = 0; i < 7; i++) circ(g, 38 + i * 24, 98, 7, '#d63a4a');
  const f = fish();
  g.drawImage(f, 70, 52, 80, 40);
  layer(g, () => {
    g.fillStyle = '#e58fb0';
    g.fillRect(104, 18, 12, 40);
  });
  ell(g, 110, 10, 7, 11, 0, '#f2b441');
  return c;
}

export function confetti(color: string) {
  const c = makeCanvas(36, 22);
  const g = ctx2d(c);
  g.fillStyle = color;
  g.fillRect(0, 0, 36, 22);
  return c;
}
export const PARTY_COLORS = PARTY;

/** The scarf Auntie Puffin knits for Grimfin. */
export function scarf() {
  const c = makeCanvas(220, 150);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#c8413b';
    g.beginPath();
    g.roundRect(10, 20, 200, 38, 19);
    g.fill();
    poly(g, [140, 40, 178, 44, 186, 136, 150, 138], '#c8413b');
  }, 1.3);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 6; i++) g.fillRect(28 + i * 30, 22, 12, 34);
  for (let i = 0; i < 3; i++) g.fillRect(152, 64 + i * 22, 30, 8);
  g.strokeStyle = '#c8413b';
  g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 5; i++) {
    g.moveTo(152 + i * 8, 136);
    g.lineTo(150 + i * 8, 148);
  }
  g.stroke();
  return c;
}

// ---------------------------------------------------------------- Book Two: spring

/** Mama Eider: a round brown duck on a downy nest. */
export function eider() {
  const c = makeCanvas(260, 240);
  const g = ctx2d(c);
  layer(g, () => ell(g, 130, 212, 104, 26, 0, '#efe6d6'), 1.2);
  g.fillStyle = 'rgba(160,140,110,0.35)';
  for (let i = 0; i < 14; i++) ell(g, 40 + i * 13, 206 + (i % 3) * 5, 9, 4, 0.4, 'rgba(160,140,110,0.3)');
  layer(g, () => {
    g.fillStyle = '#8a6440';
    g.beginPath();
    g.moveTo(34, 190);
    g.bezierCurveTo(30, 120, 90, 96, 150, 104);
    g.bezierCurveTo(214, 112, 238, 150, 226, 196);
    g.closePath();
    g.fill();
  }, 1.5);
  // scalloped feathers
  g.strokeStyle = 'rgba(60,40,20,0.35)';
  g.lineWidth = 2.5;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(70 + i * 26 + row * 8, 140 + row * 18, 11, 0.1, Math.PI - 0.1);
      g.stroke();
    }
  }
  layer(g, () => {
    poly(g, [176, 170, 236, 150, 230, 196], '#6e4e30');
  });
  layer(g, () => ell(g, 78, 92, 42, 40, 0, '#9a7450'), 1.3);
  // a wedge-shaped bill
  layer(g, () => poly(g, [40, 88, 4, 108, 44, 112], '#6f7a5a'));
  circ(g, 66, 82, 7, '#141a22');
  circ(g, 68, 79, 2.4, '#ffffff');
  circ(g, 60, 104, 7, 'rgba(240,130,130,0.45)');
  return c;
}

/** An eider egg: pale olive with a few freckles. */
export function egg() {
  const c = makeCanvas(90, 110);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#d9dfc0';
    g.beginPath();
    g.moveTo(45, 8);
    g.bezierCurveTo(80, 10, 86, 70, 80, 82);
    g.bezierCurveTo(72, 104, 18, 104, 10, 82);
    g.bezierCurveTo(4, 70, 10, 10, 45, 8);
    g.fill();
  });
  for (const [x, y, r] of [[32, 40, 3], [56, 52, 2.5], [40, 70, 3.5], [62, 30, 2], [26, 62, 2]]) circ(g, x, y, r, 'rgba(120,110,70,0.45)');
  ell(g, 34, 28, 8, 12, -0.4, 'rgba(255,255,255,0.45)');
  return c;
}

/** An eider chick: a fluffy brown ball. */
export function chick() {
  const c = makeCanvas(120, 120);
  const g = ctx2d(c);
  layer(g, () => ell(g, 62, 78, 40, 34, 0, '#8e7454'));
  layer(g, () => circ(g, 50, 44, 26, '#9e8462'));
  poly(g, [28, 44, 10, 52, 30, 54], '#6f7a5a');
  circ(g, 44, 38, 4.5, '#141a22');
  circ(g, 45, 36, 1.5, '#ffffff');
  return c;
}

/** The hare, still half in her white winter coat. */
export function hare() {
  const c = makeCanvas(220, 300);
  const g = ctx2d(c);
  const fur = '#b08a62', winter = '#f4f1ea';
  layer(g, () => {
    ell(g, 86, 60, 15, 54, -0.12, fur);
    ell(g, 128, 60, 15, 54, 0.12, fur);
  });
  ell(g, 86, 64, 7, 40, -0.12, '#f0c8c8');
  ell(g, 128, 64, 7, 40, 0.12, '#f0c8c8');
  circ(g, 80, 14, 9, '#3a2e24');
  circ(g, 134, 14, 9, '#3a2e24');
  layer(g, () => ell(g, 110, 220, 66, 70, 0, fur), 1.5);
  ell(g, 110, 236, 40, 48, 0, winter);
  layer(g, () => {
    ell(g, 76, 286, 24, 10, 0, winter);
    ell(g, 144, 286, 24, 10, 0, winter);
  });
  layer(g, () => ell(g, 108, 140, 50, 44, 0, fur), 1.3);
  ell(g, 108, 158, 26, 20, 0, winter);
  for (const ex of [88, 128]) {
    circ(g, ex, 134, 7, '#141a22');
    circ(g, ex + 2, 131, 2.4, '#ffffff');
  }
  ell(g, 108, 152, 7, 5, 0, '#c9727a');
  circ(g, 78, 154, 8, 'rgba(240,130,130,0.45)');
  circ(g, 138, 154, 8, 'rgba(240,130,130,0.45)');
  return c;
}

/** A lift-the-flap of felt turf: an irregular cut, a little darker than the grass, with one corner curled up. */
export function flap(seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(160, 140);
  const g = ctx2d(c);
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, rad = 1 - r() * 0.12;
    pts.push(80 + Math.cos(a) * 70 * rad, 70 + Math.sin(a) * 58 * rad);
  }
  layer(g, () => poly(g, pts, '#93bf5f'), 1.6);
  g.strokeStyle = 'rgba(52,84,36,0.8)';
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.stroke();
  // felt fibres and blades of grass
  g.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x = 20 + r() * 120, y = 20 + r() * 100;
    g.strokeStyle = `rgba(${50 + r() * 30},${95 + r() * 30},${40 + r() * 20},0.55)`;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (r() - 0.5) * 5, y - 5 - r() * 5);
    g.stroke();
  }
  // a dashed glue line along the back edge, where it's stuck down
  g.strokeStyle = 'rgba(60,80,40,0.45)';
  g.setLineDash([6, 5]);
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(26, 30);
  g.quadraticCurveTo(80, 14, 134, 30);
  g.stroke();
  g.setLineDash([]);
  // the front corner, curled up to show the paler underside: lift here
  layer(g, () => poly(g, [152, 84, 108, 136, 136, 100], '#f1f4e4'), 1.4);
  g.strokeStyle = 'rgba(80,100,60,0.5)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(152, 84);
  g.lineTo(108, 136);
  g.stroke();
  return c;
}

/** A spring flower on a stem. */
export function flower(color: string, seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(70, 110);
  const g = ctx2d(c);
  g.strokeStyle = '#4f8a3c';
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(35, 106);
  g.quadraticCurveTo(30 + r() * 10, 70, 35, 40);
  g.stroke();
  layer(g, () => ell(g, 24, 80, 12, 5, -0.6, '#5f9a48'));
  layer(g, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + r();
      ell(g, 35 + Math.cos(a) * 13, 30 + Math.sin(a) * 13, 11, 7, a, color);
    }
    circ(g, 35, 30, 7, '#f4d35e');
  });
  return c;
}

/** The dark way into a burrow, seen from above. */
export function burrow() {
  const c = makeCanvas(120, 90);
  const g = ctx2d(c);
  ell(g, 60, 48, 52, 36, 0, '#7a5e3e');
  ell(g, 60, 52, 38, 24, 0, '#2c2016');
  return c;
}


/** One hand-cut plate of ice (a slightly irregular square, a little wider than a cell so neighbours meet). */
function icePlate(r: () => number, inset: number) {
  const pts: number[] = [];
  const corners = [[inset, inset], [160 - inset, inset], [160 - inset, 160 - inset], [inset, 160 - inset]];
  corners.forEach(([x, y], i) => {
    const [nx, ny] = corners[(i + 1) % 4];
    pts.push(x + (r() - 0.5) * 10, y + (r() - 0.5) * 10);
    pts.push((x + nx) / 2 + (r() - 0.5) * 12, (y + ny) / 2 + (r() - 0.5) * 12);
  });
  return pts;
}

/** Thin ice: a pale glassy plate, with cracks that grow once you've stood on it. */
export function thinIce(cracked: boolean, seed = 1) {
  const r = mulberry(seed);
  const c = makeCanvas(160, 160);
  const g = ctx2d(c);
  const pts = icePlate(r, 4);
  poly(g, pts, 'rgba(176,216,242,0.84)');
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.stroke();
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(34, 62); g.lineTo(70, 38);
  g.moveTo(98, 128); g.lineTo(126, 110);
  g.stroke();
  g.strokeStyle = cracked ? 'rgba(30,70,120,0.9)' : 'rgba(50,100,150,0.55)';
  g.lineWidth = cracked ? 3.5 : 2.2;
  const lines = cracked
    ? [[80, 80, 20, 40], [80, 80, 150, 50], [80, 80, 110, 150], [80, 80, 14, 120], [80, 80, 70, 8], [50, 60, 30, 90], [120, 66, 140, 100]]
    : [[60, 90, 100, 110], [100, 110, 118, 140]];
  g.beginPath();
  for (const [x1, y1, x2, y2] of lines) {
    g.moveTo(x1, y1);
    g.lineTo((x1 + x2) / 2 + (y2 - y1) * 0.08, (y1 + y2) / 2 - (x2 - x1) * 0.08);
    g.lineTo(x2, y2);
  }
  g.stroke();
  return c;
}

/** One face of a pushable ice block: clear blue ice with a frosted rim, glints and a hairline crack. */
export function iceBlockFace(seed = 1) {
  const r = mulberry(seed);
  const c = makeCanvas(256, 256);
  const g = ctx2d(c);
  const grd = g.createLinearGradient(0, 0, 256, 256);
  grd.addColorStop(0, '#e4f4fb');
  grd.addColorStop(0.5, '#bfe2f2');
  grd.addColorStop(1, '#9fcde6');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  // frosted rim, like the edge of a cut ice cube
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 16;
  g.strokeRect(8, 8, 240, 240);
  g.strokeStyle = 'rgba(120,175,210,0.35)';
  g.lineWidth = 3;
  g.strokeRect(19, 19, 218, 218);
  // glints
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 9;
  g.beginPath();
  g.moveTo(46, 96); g.lineTo(96, 46);
  g.stroke();
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(52, 128); g.lineTo(126, 54);
  g.moveTo(176, 214); g.lineTo(212, 178);
  g.stroke();
  // a hairline crack and a few tiny bubbles
  g.strokeStyle = 'rgba(70,130,180,0.45)';
  g.lineWidth = 2;
  g.beginPath();
  let x = 150 + r() * 40, y = 30;
  g.moveTo(x, y);
  for (let i = 0; i < 5; i++) g.lineTo((x += (r() - 0.5) * 40), (y += 22 + r() * 14));
  g.stroke();
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(40 + r() * 176, 40 + r() * 176, 2 + r() * 3, 0, TAU);
    g.stroke();
  }
  return c;
}

/** A cut-paper snow drift for a pop-up snow hill: a soft lumpy mound, cool blue in its hollows. */
export function snowMound(night: boolean, seed = 1) {
  const r = mulberry(seed);
  const W = 300, H = 170;
  const c = makeCanvas(W, H);
  const g = ctx2d(c);
  // the outline: two or three soft, rounded humps of different sizes
  const humps = 2 + Math.floor(r() * 2);
  const hs = Array.from({ length: humps }, (_, i) => ({ c: (i + 0.5) / humps + (r() - 0.5) * 0.12, a: 0.6 + r() * 0.4, s: 0.2 + r() * 0.08 }));
  const pts: [number, number][] = [];
  for (let x = 0; x <= W; x += 4) {
    const t = x / W;
    let y = 0;
    for (const h of hs) y += h.a * Math.exp(-(((t - h.c) / h.s) ** 2));
    const edge = Math.min(1, t / 0.22, (1 - t) / 0.22);
    pts.push([x, H - 2 - Math.min(1, y * 0.85) * (H - 14) * edge * edge * (3 - 2 * edge)]);
  }
  const path = () => {
    g.beginPath();
    g.moveTo(0, H);
    for (const [x, y] of pts) g.lineTo(x, y);
    g.lineTo(W, H);
    g.closePath();
  };
  path();
  const grd = g.createLinearGradient(0, 10, 0, H);
  grd.addColorStop(0, night ? '#eef2fa' : '#ffffff');
  grd.addColorStop(0.7, night ? '#dbe3f3' : '#f7fbfe');
  grd.addColorStop(1, night ? '#bccae4' : '#ddebf5');
  g.fillStyle = grd;
  g.fill();
  // a cool shadow tucked under each hump, and a bright rim along the top
  g.save();
  path();
  g.clip();
  for (let i = 0; i < 3; i++) {
    const x = W * (0.2 + r() * 0.6), y = H * (0.7 + r() * 0.2);
    const sh = g.createRadialGradient(x, y, 4, x, y, 70);
    sh.addColorStop(0, night ? 'rgba(110,130,180,0.25)' : 'rgba(150,190,225,0.22)');
    sh.addColorStop(1, 'rgba(140,180,215,0)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
  }
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y + 3) : g.moveTo(x, y + 3)));
  g.stroke();
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(255,255,255,${0.7 + r() * 0.3})`;
    const [x, y] = pts[2 + Math.floor(r() * (pts.length - 4))];
    g.beginPath();
    g.arc(x, y + 8 + r() * 40, 1 + r() * 2, 0, TAU);
    g.fill();
  }
  return c;
}

/** Thick ice: an opaque white-blue plate with a darker cut edge, too solid to crack underfoot. */
export function thickIce(seed = 1) {
  const r = mulberry(seed);
  const c = makeCanvas(160, 160);
  const g = ctx2d(c);
  const pts = icePlate(r, 2);
  poly(g, pts, '#8fb3cf');
  const top = pts.map((v, i) => v + (i % 2 ? -6 : 0));
  poly(g, top, '#c9e0f2');
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const x = 30 + r() * 100, y = 30 + r() * 90;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 18 + r() * 14, y + (r() - 0.5) * 16);
    g.stroke();
  }
  return c;
}

// ---------------------------------------------------------------- Book Two: summer

const SAND = '#e6c98c', SAND_DK = '#c9a865';

/** The sandcastle: built, washed flat by a wave, or rebuilt grander (with the crab's flag and Tuck's shells). */
export function sandcastle(state: 'built' | 'flat' | 'grand', flag = false, shells = false) {
  const c = makeCanvas(300, 280);
  const g = ctx2d(c);
  if (state === 'flat') {
    layer(g, () => {
      g.fillStyle = SAND;
      g.beginPath();
      g.moveTo(20, 270);
      g.bezierCurveTo(60, 200, 240, 196, 282, 270);
      g.fill();
    });
    layer(g, () => poly(g, [190, 268, 194, 226, 216, 222, 222, 268], SAND));   // one sad stump of a tower
    g.strokeStyle = 'rgba(150,110,60,0.5)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(60, 250); g.quadraticCurveTo(150, 226, 240, 250);
    g.stroke();
    return c;
  }
  const grand = state === 'grand';
  const tower = (x: number, w: number, top: number) => {
    layer(g, () => {
      g.fillStyle = SAND;
      g.fillRect(x, top, w, 270 - top);
      for (let k = 0; k < 3; k++) g.fillRect(x + k * (w / 3) + 2, top - 14, w / 3 - 6, 16);   // crenellations
    });
    g.strokeStyle = 'rgba(150,110,60,0.45)';
    g.lineWidth = 2;
    for (let y = top + 24; y < 266; y += 22) {
      g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + w - 4, y); g.stroke();
    }
  };
  if (grand) tower(14, 56, 110);
  tower(grand ? 230 : 40, grand ? 56 : 50, grand ? 110 : 130);
  if (!grand) tower(210, 50, 130);
  layer(g, () => {
    g.fillStyle = SAND_DK;
    g.fillRect(70, 160, 160, 110);
  }, 1.4);
  tower(110, 80, grand ? 50 : 80);
  layer(g, () => {
    g.fillStyle = '#7a5a3a';
    g.beginPath();
    g.moveTo(132, 270); g.lineTo(132, 225); g.arc(150, 225, 18, Math.PI, 0); g.lineTo(168, 270);
    g.fill();
  });
  if (shells) {
    for (const [x, y, col] of [[150, 120, '#f4a9b8'], [40, 150, '#f6d27a'], [258, 150, '#bfe0f0'], [100, 200, '#f4a9b8'], [200, 200, '#f6d27a']] as const) {
      layer(g, () => {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x, y + 9);
        g.arc(x, y, 10, Math.PI * 0.9, Math.PI * 0.1);
        g.closePath();
        g.fill();
      }, 0.6);
    }
  }
  if (flag || grand) {
    g.strokeStyle = '#6b4a2e';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(150, grand ? 36 : 66); g.lineTo(150, grand ? -2 : 28); g.stroke();
    if (flag) layer(g, () => poly(g, [152, grand ? 0 : 30, 196, grand ? 10 : 40, 152, grand ? 22 : 52], '#d9443a'));
  }
  return c;
}

/** A red paper bucket with a little spade. */
export function bucket2() {
  const c = makeCanvas(140, 150);
  const g = ctx2d(c);
  layer(g, () => {
    g.strokeStyle = '#6b6f76';
    g.lineWidth = 5;
    g.beginPath(); g.arc(70, 50, 44, Math.PI, 0); g.stroke();
  });
  layer(g, () => poly(g, [22, 50, 118, 50, 104, 140, 36, 140], '#d9443a'), 1.3);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(30, 62, 80, 10);
  layer(g, () => {
    g.strokeStyle = '#b08850';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(112, 30); g.lineTo(96, 120); g.stroke();
    poly(g, [88, 112, 106, 116, 100, 146, 84, 140], '#3f8ac4');
  });
  return c;
}

/** A small pretty shell (a scallop). */
export function shell(color = '#f4a9b8') {
  const c = makeCanvas(90, 80);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(45, 74);
    g.lineTo(8, 32);
    g.arc(45, 34, 37, Math.PI, 0);
    g.closePath();
    g.fill();
  });
  g.strokeStyle = 'rgba(120,60,60,0.35)';
  g.lineWidth = 2;
  for (let i = -3; i <= 3; i++) {
    g.beginPath(); g.moveTo(45, 72); g.lineTo(45 + i * 11, 4 + Math.abs(i) * 4); g.stroke();
  }
  return c;
}

/** The big whelk shell, roomy enough for a growing crab. */
export function whelk() {
  const c = makeCanvas(150, 130);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#f2e2c4';
    g.beginPath();
    g.moveTo(10, 100);
    g.bezierCurveTo(10, 30, 90, 10, 140, 40);
    g.bezierCurveTo(130, 70, 110, 120, 60, 124);
    g.closePath();
    g.fill();
  });
  g.strokeStyle = '#c7a37a';
  g.lineWidth = 3;
  g.beginPath();
  for (let t = 0; t < 22; t++) {
    const r = 40 * (1 - t / 22), x = 70 + r * Math.cos(t * 0.6), y = 72 + r * 0.8 * Math.sin(t * 0.6);
    if (t) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.stroke();
  ell(g, 40, 98, 16, 12, 0.4, '#e9b9a4');
  return c;
}

/** A starfish, flat on the sand. */
export function starfish(color = '#ef8a5a') {
  const c = makeCanvas(80, 80);
  const g = ctx2d(c);
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU, r = i % 2 ? 12 : 34;
    pts.push(40 + Math.cos(a) * r, 40 + Math.sin(a) * r);
  }
  layer(g, () => poly(g, pts, color), 0.7);
  for (let i = 0; i < 5; i++) circ(g, 40 + Math.cos(-Math.PI / 2 + (i / 5) * TAU) * 18, 40 + Math.sin(-Math.PI / 2 + (i / 5) * TAU) * 18, 2.5, 'rgba(255,255,255,0.6)');
  return c;
}

/** A hermit crab in a too-small shell (the flat cutout, used if its model can't load). */
export function crab() {
  const c = makeCanvas(260, 160);
  const g = ctx2d(c);
  layer(g, () => ell(g, 80, 92, 64, 56, 0, '#f0dcc0'));
  layer(g, () => ell(g, 160, 100, 46, 44, 0, '#e0703f'), 1.3);
  layer(g, () => ell(g, 218, 116, 30, 20, 0, '#e0703f'));
  for (const x of [148, 172]) {
    g.strokeStyle = '#a8482a'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 4, 30); g.stroke();
    circ(g, x + 4, 26, 9, '#141a22');
  }
  return c;
}

/**
 * The tide wheel: eight notches round a paper disc, one per move. Low tide is sand with a shell,
 * high tide deep blue waves, and the turns between are paler blue with an arrow up or down, so it
 * reads by shape as well as colour.
 */
export function tideWheel(phases: readonly string[]) {
  const S = 220, c = makeCanvas(S, S);
  const g = ctx2d(c);
  const R = S / 2 - 6, step = TAU / phases.length;
  phases.forEach((ph, i) => {
    const a0 = -Math.PI / 2 + i * step - step / 2;
    g.fillStyle = ph === 'low' ? '#ecd49c' : ph === 'high' ? '#3d7fb4' : '#9fd0ea';
    g.beginPath(); g.moveTo(S / 2, S / 2); g.arc(S / 2, S / 2, R, a0, a0 + step); g.closePath(); g.fill();
    g.strokeStyle = '#7a5f3e'; g.lineWidth = 2; g.stroke();
    const mx = S / 2 + Math.cos(a0 + step / 2) * R * 0.66, my = S / 2 + Math.sin(a0 + step / 2) * R * 0.66;
    g.save();
    g.translate(mx, my);
    g.rotate(a0 + step / 2 + Math.PI / 2);
    g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round';
    if (ph === 'low') {
      g.fillStyle = '#f4a9b8';
      g.beginPath(); g.moveTo(0, 8); g.arc(0, 0, 9, Math.PI * 0.9, Math.PI * 0.1); g.closePath(); g.fill();
    } else if (ph === 'high') {
      g.strokeStyle = '#ffffff';
      for (const y of [-5, 5]) { g.beginPath(); g.moveTo(-11, y); g.quadraticCurveTo(-5, y - 6, 0, y); g.quadraticCurveTo(5, y + 6, 11, y); g.stroke(); }
    } else {
      g.strokeStyle = '#21507a';
      const up = ph === 'rising' ? -1 : 1;
      g.beginPath(); g.moveTo(0, -10 * up); g.lineTo(0, 10 * up); g.moveTo(-7, -3 * up); g.lineTo(0, -10 * up); g.lineTo(7, -3 * up); g.stroke();
    }
    g.restore();
  });
  g.strokeStyle = '#7a5f3e'; g.lineWidth = 5;
  g.beginPath(); g.arc(S / 2, S / 2, R, 0, TAU); g.stroke();
  layer(g, () => circ(g, S / 2, S / 2, 14, '#c8413b'));
  return c;
}


// ---------------------------------------------------------------- autumn

/** A birch in autumn: a white trunk with dark marks and a crown of gold tissue-paper clumps. */
export function birch(seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(220, 320);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#f3efe6';
    g.beginPath();
    g.moveTo(98, 318); g.lineTo(104, 120); g.lineTo(116, 120); g.lineTo(124, 318);
    g.closePath(); g.fill();
    g.strokeStyle = '#f3efe6'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(108, 190); g.lineTo(70, 140); g.moveTo(112, 170); g.lineTo(150, 128); g.stroke();
  }, 1.2);
  for (let i = 0; i < 9; i++) {
    const y = 140 + i * 19 + r() * 8;
    g.fillStyle = '#3a3430';
    g.fillRect(100 + r() * 10, y, 6 + r() * 10, 2.5);
  }
  const golds = ['#f2b441', '#e8962e', '#f6c95c', '#d9772a'];
  const clumps: [number, number, number][] = [[110, 70, 58], [62, 108, 42], [158, 104, 44], [86, 52, 36], [138, 48, 38], [110, 118, 40]];
  clumps.sort(() => r() - 0.5);
  for (const [x, y, rad] of clumps) {
    layer(g, () => {
      const col = golds[Math.floor(r() * golds.length)];
      g.fillStyle = col;
      g.beginPath();
      for (let j = 0; j < 14; j++) {
        const a = (j / 14) * TAU, rr = rad * (0.82 + r() * 0.22);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.86;
        if (j) g.lineTo(px, py); else g.moveTo(px, py);
      }
      g.closePath(); g.fill();
      // tissue: a lighter sheet showing through on top
      g.fillStyle = 'rgba(255,240,190,0.28)';
      g.beginPath(); g.ellipse(x - rad * 0.25, y - rad * 0.3, rad * 0.45, rad * 0.3, -0.4, 0, TAU); g.fill();
    }, 1.2);
  }
  return c;
}

/** A single paper leaf, pointing up. `vein` draws its midrib; white leaves are tinted later. */
export function leaf(color = '#ffffff', vein = true) {
  const c = makeCanvas(64, 64);
  const g = ctx2d(c);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(32, 4);
  g.bezierCurveTo(54, 18, 54, 44, 32, 58);
  g.bezierCurveTo(10, 44, 10, 18, 32, 4);
  g.fill();
  if (vein) {
    g.strokeStyle = 'rgba(90,40,10,0.35)';
    g.lineWidth = 2;
    g.beginPath(); g.moveTo(32, 10); g.lineTo(32, 62); g.stroke();
  }
  return c;
}

/** The windsock: a striped paper cone on a post, blowing to the right. */
export function windsock() {
  const c = makeCanvas(260, 300);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#7a5a3a';
    g.fillRect(36, 40, 12, 258);
    circ(g, 42, 38, 10, '#c8413b');
  }, 1.2);
  // the sock tapers from the ring at the post to its open tail
  const stripes = ['#e8742e', '#fbf3e4', '#e8742e', '#fbf3e4', '#e8742e'];
  stripes.forEach((col, i) => {
    const x0 = 48 + i * 40, x1 = x0 + 40, h0 = 42 - i * 6, h1 = 42 - (i + 1) * 6, y = 70 + i * 6, y1 = 70 + (i + 1) * 6;
    layer(g, () => poly(g, [x0, y - h0, x1, y1 - h1, x1, y1 + h1, x0, y + h0], col), 0.8);
  });
  g.strokeStyle = 'rgba(90,50,20,0.5)'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(50, 70, 6, 42, 0, 0, TAU); g.stroke();
  return c;
}

/** The HUD windsock card: a paper disc with the sock blowing right, turned to point downwind. */
export function windCard() {
  const S = 220, c = makeCanvas(S, S);
  const g = ctx2d(c);
  layer(g, () => circ(g, S / 2, S / 2, S / 2 - 8, '#fbf3e4'), 1.2);
  g.strokeStyle = '#7a5f3e'; g.lineWidth = 5;
  g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 8, 0, TAU); g.stroke();
  // little leaves round the rim
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.save();
    g.translate(S / 2 + Math.cos(a) * 88, S / 2 + Math.sin(a) * 88);
    g.rotate(a + Math.PI / 2);
    g.drawImage(leaf(['#e8962e', '#c8413b', '#f2b441', '#9a7b3a'][i % 4], false), -9, -9, 18, 18);
    g.restore();
  }
  const stripes = ['#e8742e', '#fbf3e4', '#e8742e', '#fbf3e4', '#e8742e'];
  stripes.forEach((col, i) => {
    const x0 = 62 + i * 24, x1 = x0 + 24, h0 = 26 - i * 4, h1 = 26 - (i + 1) * 4;
    poly(g, [x0, S / 2 - h0, x1, S / 2 - h1, x1, S / 2 + h1, x0, S / 2 + h0], col);
  });
  g.strokeStyle = '#7a5f3e'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(62, S / 2 - 26); g.lineTo(182, S / 2 - 6); g.lineTo(182, S / 2 + 6); g.lineTo(62, S / 2 + 26); g.closePath(); g.stroke();
  layer(g, () => circ(g, 56, S / 2, 12, '#c8413b'));
  return c;
}

/** Mama Goose: a barnacle goose with a white face, packed for the long flight in a teal knitted scarf. */
export function goose() {
  const c = makeCanvas(260, 300);
  const g = ctx2d(c);
  // tail and body: soft grey with darker scalloped bars
  layer(g, () => {
    g.fillStyle = '#9aa1a8';
    g.beginPath();
    g.moveTo(60, 230);
    g.bezierCurveTo(40, 180, 90, 150, 150, 156);
    g.bezierCurveTo(220, 162, 250, 200, 236, 236);
    g.bezierCurveTo(214, 270, 90, 276, 60, 230);
    g.fill();
  }, 1.5);
  g.strokeStyle = 'rgba(40,45,55,0.35)'; g.lineWidth = 3;
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
    g.beginPath(); g.arc(110 + i * 24 + row * 6, 186 + row * 18, 11, 0.15, Math.PI - 0.15); g.stroke();
  }
  ell(g, 140, 252, 62, 18, 0, '#f4f1ea');
  // the neck, black
  layer(g, () => {
    g.fillStyle = '#26282c';
    g.beginPath();
    g.moveTo(70, 196); g.bezierCurveTo(60, 150, 70, 110, 84, 84);
    g.lineTo(112, 90); g.bezierCurveTo(100, 120, 100, 160, 108, 190);
    g.closePath(); g.fill();
  }, 1.2);
  // a teal knitted scarf with a fringe
  layer(g, () => {
    g.fillStyle = '#2f8f83';
    g.beginPath(); g.ellipse(90, 160, 30, 13, -0.1, 0, TAU); g.fill();
    poly(g, [104, 164, 126, 204, 110, 208, 92, 170], '#2a7e74');
  });
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(66 + i * 9, 152); g.lineTo(70 + i * 9, 168); g.stroke(); }
  g.strokeStyle = '#2a7e74'; g.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(110 + i * 5, 207); g.lineTo(112 + i * 5, 218); g.stroke(); }
  // head: black with a white face
  layer(g, () => ell(g, 92, 70, 36, 32, 0, '#26282c'), 1.3);
  ell(g, 84, 74, 26, 22, 0, '#f6f3ec');
  layer(g, () => poly(g, [60, 72, 36, 80, 60, 86], '#26282c'), 0.6);
  circ(g, 78, 66, 6.5, '#141a22');
  circ(g, 80, 63, 2.2, '#ffffff');
  circ(g, 82, 86, 7, 'rgba(240,130,130,0.45)');
  // feet
  layer(g, () => {
    poly(g, [118, 270, 104, 296, 134, 296], '#3a3632');
    poly(g, [168, 270, 156, 296, 186, 296], '#3a3632');
  });
  return c;
}

/** Fluff, the littlest gosling: a round ball of yellow-grey down with a tuft on top. */
export function gosling() {
  const c = makeCanvas(170, 170);
  const g = ctx2d(c);
  layer(g, () => ell(g, 92, 112, 58, 48, 0, '#e9d58a'), 1.3);
  // downy edge
  g.fillStyle = '#e9d58a';
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    circ(g, 92 + Math.cos(a) * 56, 112 + Math.sin(a) * 46, 7, '#e9d58a');
  }
  ell(g, 112, 120, 30, 22, 0.3, 'rgba(160,150,120,0.35)');
  layer(g, () => circ(g, 62, 66, 36, '#f0de98'), 1.2);
  poly(g, [58, 30, 64, 14, 70, 32], '#e0c870');
  poly(g, [66, 32, 80, 18, 76, 36], '#e0c870');
  layer(g, () => poly(g, [30, 66, 10, 74, 32, 80], '#3a3632'), 0.5);
  circ(g, 52, 60, 7, '#141a22');
  circ(g, 54, 57, 2.6, '#ffffff');
  circ(g, 48, 80, 7, 'rgba(240,130,130,0.5)');
  return c;
}

/** The ptarmigan, halfway into her white winter coat: brown speckled back, white wings, a red brow. */
export function ptarmigan() {
  const c = makeCanvas(220, 200);
  const g = ctx2d(c);
  layer(g, () => ell(g, 120, 124, 86, 60, 0, '#a8875e'), 1.5);
  for (let i = 0; i < 40; i++) {
    const a = (i * 2.4) % TAU, rr = 20 + ((i * 37) % 50);
    circ(g, 130 + Math.cos(a) * rr, 108 + Math.sin(a) * rr * 0.5, 3, 'rgba(70,50,30,0.45)');
  }
  layer(g, () => ell(g, 140, 148, 62, 34, 0.1, '#f4f1ea'), 1.1);
  layer(g, () => ell(g, 112, 168, 74, 24, 0, '#f6f3ee'));
  layer(g, () => circ(g, 58, 82, 38, '#a8875e'), 1.3);
  for (let i = 0; i < 10; i++) circ(g, 48 + (i * 13) % 40, 64 + (i * 7) % 30, 2.6, 'rgba(70,50,30,0.45)');
  ell(g, 50, 60, 14, 6, -0.2, '#d8443c');
  layer(g, () => poly(g, [24, 84, 8, 92, 26, 96], '#3a3632'), 0.5);
  circ(g, 44, 76, 6, '#141a22');
  circ(g, 46, 73, 2.2, '#ffffff');
  circ(g, 46, 96, 7, 'rgba(240,130,130,0.45)');
  // fluffy white feet, like little slippers
  layer(g, () => {
    ell(g, 96, 190, 18, 9, 0, '#ffffff');
    ell(g, 140, 190, 18, 9, 0, '#ffffff');
  });
  return c;
}

/** Pip's paper kite: a teal and coral diamond with a tail of little bows. */
export function kite() {
  const c = makeCanvas(160, 240);
  const g = ctx2d(c);
  layer(g, () => {
    poly(g, [80, 8, 140, 80, 80, 150, 20, 80], '#2f8f83');
    poly(g, [80, 8, 140, 80, 80, 80], '#e58fb0');
    poly(g, [80, 80, 20, 80, 80, 150], '#e58fb0');
  }, 1.2);
  g.strokeStyle = 'rgba(70,50,30,0.5)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(80, 8); g.lineTo(80, 150); g.moveTo(20, 80); g.lineTo(140, 80); g.stroke();
  g.strokeStyle = '#7a5a3a'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(80, 150); g.bezierCurveTo(100, 180, 60, 200, 84, 236); g.stroke();
  for (const [x, y, col] of [[88, 172, '#f2b441'], [72, 198, '#c8413b'], [84, 224, '#f2b441']] as const) {
    poly(g, [x - 12, y - 7, x, y, x - 12, y + 7], col);
    poly(g, [x + 12, y - 7, x, y, x + 12, y + 7], col);
  }
  circ(g, 64, 60, 5, '#141a22');
  circ(g, 96, 60, 5, '#141a22');
  g.strokeStyle = '#141a22'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(80, 72, 9, 0.2, Math.PI - 0.2); g.stroke();
  return c;
}

/** A sprig of lingonberries: glossy little leaves and a cluster of red berries. */
export function lingonberry() {
  const c = makeCanvas(140, 140);
  const g = ctx2d(c);
  g.strokeStyle = '#6b4a2e'; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(70, 132); g.quadraticCurveTo(66, 80, 78, 30); g.stroke();
  for (const [x, y, a] of [[60, 104, -0.9], [84, 88, 0.9], [62, 66, -0.8], [86, 48, 0.8], [74, 30, 0]] as const) {
    layer(g, () => ell(g, x, y, 15, 8, a, '#3f7a4a'), 0.6);
  }
  for (const [x, y] of [[52, 84], [66, 92], [58, 100], [80, 70], [92, 76], [86, 62]] as const) {
    layer(g, () => circ(g, x, y, 10, '#d23a3a'), 0.7);
    circ(g, x - 3, y - 3, 3, 'rgba(255,255,255,0.6)');
  }
  return c;
}

/** A little red-capped mushroom with white spots, the kind in fairy tales. */
export function mushroom(seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(120, 130);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#f4efe2';
    g.beginPath();
    g.moveTo(48, 126); g.quadraticCurveTo(44, 90, 52, 62); g.lineTo(70, 62); g.quadraticCurveTo(78, 90, 74, 126);
    g.closePath(); g.fill();
  });
  layer(g, () => {
    g.fillStyle = '#d23a3a';
    g.beginPath();
    g.moveTo(10, 70); g.bezierCurveTo(14, 14, 106, 14, 110, 70); g.closePath(); g.fill();
  }, 1.2);
  for (let i = 0; i < 6; i++) circ(g, 26 + r() * 68, 34 + r() * 30, 4 + r() * 4, '#fbf6ea');
  return c;
}

/** A heap of fallen leaves, gold and red. */
export function leafPile(seed: number) {
  const r = mulberry(seed);
  const c = makeCanvas(180, 100);
  const g = ctx2d(c);
  const cols = ['#d9772a', '#c8413b', '#f2b441', '#e8962e', '#a8482a'];
  layer(g, () => ell(g, 90, 78, 80, 22, 0, '#b9692c'));
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI, rad = r();
    const x = 90 + Math.cos(a) * 74 * rad, y = 80 - Math.sin(a) * 58 * rad;
    g.save();
    g.translate(x, y);
    g.rotate(r() * TAU);
    g.drawImage(leaf(cols[Math.floor(r() * cols.length)], true), -14, -14, 28, 28);
    g.restore();
  }
  return c;
}

// ---------------------------------------------------------------- first frost

/** The snowy owl: round and white with dark flecks, golden eyes, and a lilac knitted shawl. */
export function owl() {
  const c = makeCanvas(240, 300);
  const g = ctx2d(c);
  layer(g, () => ell(g, 120, 190, 86, 100, 0, '#f6f4ee'), 1.5);
  for (let i = 0; i < 26; i++) {
    const x = 60 + ((i * 47) % 120), y = 150 + ((i * 31) % 110);
    ell(g, x, y, 6, 3, 0.2, 'rgba(60,60,70,0.55)');
  }
  // wings folded at the sides
  layer(g, () => {
    ell(g, 48, 200, 26, 70, 0.15, '#ecebe4');
    ell(g, 192, 200, 26, 70, -0.15, '#ecebe4');
  });
  // a lilac shawl with a knitted edge
  layer(g, () => {
    g.fillStyle = '#9a7bd0';
    g.beginPath();
    g.moveTo(48, 132); g.quadraticCurveTo(120, 112, 192, 132); g.lineTo(152, 196); g.lineTo(120, 176); g.lineTo(88, 196);
    g.closePath(); g.fill();
  });
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(60 + i * 15, 128); g.lineTo(64 + i * 15, 142); g.stroke(); }
  layer(g, () => circ(g, 120, 84, 70, '#f8f6f0'), 1.3);
  for (const [x, y] of [[84, 46], [150, 40], [120, 30], [70, 70], [170, 66]]) ell(g, x, y, 5, 2.5, 0, 'rgba(60,60,70,0.5)');
  // big round golden eyes and a little hooked beak
  for (const ex of [92, 148]) {
    circ(g, ex, 86, 22, '#f2c23a');
    circ(g, ex, 88, 12, '#141a22');
    circ(g, ex + 4, 83, 4, '#ffffff');
  }
  layer(g, () => poly(g, [112, 100, 128, 100, 120, 118], '#3a3632'), 0.5);
  circ(g, 76, 110, 9, 'rgba(240,130,130,0.4)');
  circ(g, 164, 110, 9, 'rgba(240,130,130,0.4)');
  layer(g, () => {
    for (const fx of [96, 144]) for (let t = -1; t <= 1; t++) ell(g, fx + t * 9, 286, 6, 10, 0, '#4a4440');
  }, 0.6);
  return c;
}

/** Mama Lemming: a round little ball of golden-brown fur with a dark stripe down her back. */
export function lemming() {
  const c = makeCanvas(180, 140);
  const g = ctx2d(c);
  layer(g, () => ell(g, 96, 88, 72, 46, 0, '#c8964e'), 1.3);
  ell(g, 104, 60, 42, 14, -0.1, '#5a3e26');
  ell(g, 90, 108, 48, 22, 0, '#f0e2c4');
  layer(g, () => circ(g, 44, 82, 34, '#cf9f58'), 1.1);
  circ(g, 40, 54, 10, '#b07c3e');
  circ(g, 66, 52, 10, '#b07c3e');
  circ(g, 30, 78, 6, '#141a22');
  circ(g, 31, 76, 2, '#ffffff');
  circ(g, 14, 88, 5, '#c9727a');
  circ(g, 34, 96, 7, 'rgba(240,130,130,0.45)');
  layer(g, () => { ell(g, 60, 132, 14, 7, 0, '#e8b98a'); ell(g, 130, 132, 14, 7, 0, '#e8b98a'); }, 0.5);
  return c;
}

/** A tuft of cotton grass: soft white puffs on thin stalks. */
export function cottonGrass() {
  const c = makeCanvas(120, 150);
  const g = ctx2d(c);
  g.strokeStyle = '#6f7d4a'; g.lineWidth = 3; g.lineCap = 'round';
  const tops: [number, number][] = [[40, 40], [64, 22], [88, 44], [56, 60]];
  for (const [x, y] of tops) { g.beginPath(); g.moveTo(60, 146); g.quadraticCurveTo(60, 100, x, y); g.stroke(); }
  for (const [x, y] of tops) {
    layer(g, () => {
      for (let i = 0; i < 7; i++) circ(g, x + Math.cos(i) * 9, y + Math.sin(i * 1.3) * 8, 9, '#ffffff');
    }, 0.6);
  }
  return c;
}

/** The owl's star chart: a rolled-up sheet of midnight blue with gold stars and a ribbon. */
export function starChart() {
  const c = makeCanvas(180, 120);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#23395c';
    g.fillRect(30, 26, 120, 70);
    ell(g, 30, 61, 14, 35, 0, '#2c4670');
    ell(g, 150, 61, 14, 35, 0, '#1c2f4e');
  });
  g.fillStyle = '#f2c23a';
  for (const [x, y] of [[56, 44], [80, 60], [104, 40], [122, 70], [92, 82], [68, 76]]) circ(g, x, y, 3, '#f2c23a');
  g.strokeStyle = 'rgba(242,194,58,0.6)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(56, 44); g.lineTo(80, 60); g.lineTo(104, 40); g.moveTo(80, 60); g.lineTo(92, 82); g.stroke();
  layer(g, () => { g.fillStyle = '#c8413b'; g.fillRect(84, 24, 12, 74); }, 0.5);
  return c;
}

/** A lantern on a wooden post: dark until it's lit, then a warm glow behind the glass. */
export function lampPost(lit: boolean) {
  const c = makeCanvas(140, 320);
  const g = ctx2d(c);
  layer(g, () => { g.fillStyle = '#6b4a2e'; g.fillRect(62, 110, 16, 208); g.fillRect(40, 300, 60, 16); }, 1.2);
  layer(g, () => {
    poly(g, [40, 40, 100, 40, 92, 26, 48, 26], '#3a3430');
    g.fillStyle = lit ? '#ffd98a' : '#4a5a74';
    g.fillRect(44, 42, 52, 58);
    g.fillStyle = '#3a3430';
    g.fillRect(40, 100, 60, 10);
    g.fillRect(68, 42, 4, 58);
  });
  if (lit) {
    ell(g, 70, 74, 8, 13, 0, '#fff6d8');
  } else {
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(48, 46, 10, 30);
  }
  circ(g, 70, 20, 7, '#3a3430');
  return c;
}

/**
 * A plate of new lake ice with frost lace across it, a little bigger than a cell so neighbours
 * overlap into one sheet. `outline` draws just a dashed lace edge, for the ring that freezes next.
 */
export function frostPlate(seed: number, outline = false) {
  const r = mulberry(seed);
  const S = 128, c = makeCanvas(S, S);
  const g = ctx2d(c);
  const pts: number[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + r() * 0.2, rad = 56 + r() * 8;
    pts.push(S / 2 + Math.cos(a) * rad, S / 2 + Math.sin(a) * rad);
  }
  if (outline) {
    g.strokeStyle = 'rgba(235,245,255,0.9)';
    g.lineWidth = 4;
    g.setLineDash([9, 8]);
    g.beginPath();
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath();
    g.stroke();
    return c;
  }
  poly(g, pts, '#bcd6ee');
  g.save();
  g.clip();
  // frost ferns: little branching feathers of white lace
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) {
    let x = 20 + r() * 88, y = 20 + r() * 88, a = r() * TAU;
    g.lineWidth = 2;
    for (let s = 0; s < 6; s++) {
      const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      for (const side of [-1, 1]) {
        g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(a + side * 0.9) * 6, ny + Math.sin(a + side * 0.9) * 6); g.stroke();
      }
      x = nx; y = ny; a += (r() - 0.5) * 0.6;
    }
  }
  for (let k = 0; k < 14; k++) circ(g, 14 + r() * 100, 14 + r() * 100, 1.5 + r() * 1.5, 'rgba(255,255,255,0.9)');
  g.restore();
  return c;
}

/** A curtain of northern lights: soft green rays fading up into pink, for the night sky. */
export function aurora(seed: number) {
  const r = mulberry(seed);
  const W = 640, H = 300, c = makeCanvas(W, H);
  const g = ctx2d(c);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 120; i++) {
    const x = (i / 120) * W + r() * 6, base = 200 + Math.sin(i * 0.11 + seed) * 40, top = 40 + r() * 60;
    const grd = g.createLinearGradient(0, base, 0, top);
    grd.addColorStop(0, 'rgba(120,255,180,0.0)');
    grd.addColorStop(0.15, 'rgba(110,240,170,0.32)');
    grd.addColorStop(0.6, 'rgba(90,200,190,0.18)');
    grd.addColorStop(1, 'rgba(230,120,200,0)');
    g.fillStyle = grd;
    g.fillRect(x, top, 4 + r() * 5, base - top + 30);
  }
  return c;
}

// ---------------------------------------------------------------- Book Two: winter

/** Her colours for the festival: teal, sky blue, ice blue, and warm gold for the lantern light. */
export const WINTER = ['#2f8f83', '#7cc4e0', '#bfe3f0', '#f2c86a'];

/** A marker post with a brass bell on one arm and a little teal paper lantern on the other. */
export function bellPost(lit: boolean) {
  const c = makeCanvas(200, 320);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#6b4a2e';
    g.fillRect(92, 60, 16, 258);
    g.fillRect(70, 300, 60, 16);
    g.fillRect(30, 60, 140, 12);
  }, 1.2);
  // snow along the arm and on the post's foot
  ell(g, 100, 58, 74, 7, 0, '#f6f9fb');
  ell(g, 100, 300, 34, 6, 0, '#f6f9fb');
  // the bell
  layer(g, () => {
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(52, 72); g.lineTo(52, 86); g.stroke();
    g.fillStyle = '#d9a63a';
    g.beginPath();
    g.moveTo(34, 128); g.quadraticCurveTo(36, 86, 52, 84); g.quadraticCurveTo(68, 86, 70, 128);
    g.closePath(); g.fill();
    ell(g, 52, 128, 22, 6, 0, '#b8862a');
    circ(g, 52, 136, 6, '#8a6420');
  }, 1);
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(42, 94, 5, 24);
  // the lantern
  layer(g, () => {
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(148, 72); g.lineTo(148, 84); g.stroke();
    poly(g, [132, 92, 164, 92, 158, 84, 138, 84], '#2f8f83');
    g.fillStyle = lit ? '#ffd98a' : '#4a6070';
    g.beginPath(); g.roundRect(130, 92, 36, 42, 8); g.fill();
    g.fillStyle = '#2f8f83';
    g.fillRect(130, 132, 36, 7);
    g.fillRect(146, 92, 4, 40);
  });
  if (lit) {
    // a warm halo round the glass
    const halo = g.createRadialGradient(148, 112, 6, 148, 112, 40);
    halo.addColorStop(0, 'rgba(255,220,140,0.55)');
    halo.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = halo;
    g.fillRect(108, 72, 80, 80);
    ell(g, 148, 112, 7, 11, 0, '#fff6d8');
  }
  return c;
}

/** A cream speech bubble with a gold note in it: a bell ringing somewhere in the snow. */
export function bellNote() {
  const c = makeCanvas(120, 130);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = '#fffaf0';
    g.beginPath();
    g.ellipse(60, 54, 50, 48, 0, 0, TAU);
    g.moveTo(44, 94); g.lineTo(38, 126); g.lineTo(68, 98);
    g.fill();
  }, 1.4);
  layer(g, () => {
    ell(g, 48, 78, 15, 11, -0.4, '#c98f1e');
    g.fillStyle = '#c98f1e';
    g.fillRect(58, 22, 7, 58);
    g.beginPath();
    g.moveTo(65, 22); g.quadraticCurveTo(92, 34, 84, 62); g.quadraticCurveTo(82, 44, 65, 40);
    g.fill();
  }, 0.6);
  return c;
}

/** The long striped scarf Auntie Puffin knits for the guest of honour. */
export function longScarf() {
  const c = makeCanvas(300, 170);
  const g = ctx2d(c);
  const stripes = [WINTER[0], WINTER[1], '#f4f1ea', WINTER[2]];
  layer(g, () => {
    g.save();
    g.beginPath();
    g.roundRect(10, 20, 280, 40, 20);
    g.rect(190, 40, 42, 112);
    g.clip();
    for (let i = 0; i < 14; i++) {
      g.fillStyle = stripes[i % stripes.length];
      g.fillRect(10 + i * 20, 20, 20, 40);
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = stripes[(i + 1) % stripes.length];
      g.fillRect(190, 60 + i * 16, 42, 16);
    }
    g.restore();
  }, 1.3);
  // knitted stitches
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    g.beginPath(); g.moveTo(16 + i * 10.5, 30); g.lineTo(21 + i * 10.5, 40); g.lineTo(26 + i * 10.5, 30); g.stroke();
  }
  g.strokeStyle = WINTER[0]; g.lineWidth = 4;
  g.beginPath();
  for (let i = 0; i < 6; i++) { g.moveTo(194 + i * 7, 152); g.lineTo(192 + i * 7, 166); }
  g.stroke();
  return c;
}

/** The festival tree: a snowy pine hung with little paper lanterns and seashells, a star on top. */
export function festivalTree() {
  const c = makeCanvas(260, 400);
  const g = ctx2d(c);
  g.drawImage(pine(42, 'full'), 0, 40, 260, 390);
  const r = mulberry(7);
  // a garland of tiny lanterns, swinging down each tier
  for (let i = 0; i < 4; i++) {
    const y = 120 + i * 70, w = 50 + i * 26;
    g.strokeStyle = 'rgba(90,70,50,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(130 - w, y); g.quadraticCurveTo(130, y + 26, 130 + w, y); g.stroke();
    const n = 3 + i;
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = 130 - w + t * w * 2, yy = y + 4 * t * (1 - t) * 13 + 4;
      layer(g, () => {
        g.fillStyle = WINTER[(k + i) % 3];
        g.beginPath(); g.roundRect(x - 8, yy, 16, 20, 5); g.fill();
      }, 0.5);
      ell(g, x, yy + 10, 3.5, 6, 0, '#fff3c4');
    }
  }
  for (let i = 0; i < 6; i++) {
    const s = shell(i % 2 ? '#f4a9b8' : '#f6d9c8');
    g.drawImage(s, 70 + r() * 110, 150 + i * 36 + r() * 10, 30, 30);
  }
  layer(g, () => g.drawImage(star(), 98, 0, 64, 64), 1.2);
  return c;
}

/** A jar of the ptarmigan's lingonberry jam, with a gingham lid. */
export function jamJar() {
  const c = makeCanvas(120, 150);
  const g = ctx2d(c);
  layer(g, () => {
    g.fillStyle = 'rgba(220,235,245,0.9)';
    g.beginPath(); g.roundRect(22, 40, 76, 100, 16); g.fill();
    g.fillStyle = '#b8283a';
    g.beginPath(); g.roundRect(28, 60, 64, 74, 12); g.fill();
  }, 1.2);
  layer(g, () => {
    poly(g, [14, 44, 106, 44, 96, 22, 24, 22], WINTER[0]);
  }, 0.8);
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 5; i++) g.fillRect(24 + i * 16, 24, 8, 18);
  g.fillStyle = '#fffaf0';
  g.fillRect(38, 82, 44, 26);
  for (const [x, y] of [[50, 95], [60, 92], [70, 96]]) circ(g, x, y, 5, '#d63a4a');
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.fillRect(30, 48, 6, 70);
  return c;
}

/**
 * The festival backdrop that folds out behind the party: bunting along the top, a string of paper
 * lanterns, and the year's photos pegged on a line. `photos` are the scrapbook snapshots (null for a
 * page with no photo yet), `captions` their season names. Drawn again as each photo loads.
 */
export function festivalBackdrop(c: HTMLCanvasElement, photos: (HTMLImageElement | null)[], captions: string[], banner: string) {
  const W = c.width, H = c.height;
  const g = ctx2d(c);
  g.clearRect(0, 0, W, H);
  // cream card with a soft teal wash toward the bottom
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#f8f1e4');
  grd.addColorStop(1, '#dcecef');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(47,143,131,0.5)'; g.lineWidth = 6;
  g.strokeRect(14, 14, W - 28, H - 28);
  // little snowflakes printed on the card
  const r = mulberry(11);
  g.fillStyle = 'rgba(124,196,224,0.35)';
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * H, s = 3 + r() * 4;
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s * 2, y + Math.sin(a) * s * 2); }
    g.strokeStyle = 'rgba(124,196,224,0.35)'; g.lineWidth = 1.5; g.stroke();
  }
  // bunting
  g.strokeStyle = '#8a6a4a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(20, 40); g.quadraticCurveTo(W / 2, 110, W - 20, 40); g.stroke();
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22, x = 20 + t * (W - 40), y = 40 + 4 * t * (1 - t) * 35;
    layer(g, () => poly(g, [x - 24, y - 2, x + 24, y - 2, x, y + 60], [WINTER[0], WINTER[1], '#f4f1ea', WINTER[2], '#e58fb0'][i % 5]), 0.7);
  }
  // the banner
  g.font = 'bold 64px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(45,28,12,0.25)';
  g.fillText(banner, W / 2 + 3, 158 + 4);
  g.fillStyle = WINTER[0];
  g.fillText(banner, W / 2, 158);
  // the photo line, with a paper print pegged on for each season
  const n = photos.length, lineY = 230;
  g.strokeStyle = '#8a6a4a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(30, lineY); g.quadraticCurveTo(W / 2, lineY + 50, W - 30, lineY); g.stroke();
  const pw = 270, ph = 210, gap = (W - 60 - n * pw) / (n + 1);
  photos.forEach((img, i) => {
    const x = 30 + gap + i * (pw + gap), t = (x + pw / 2 - 30) / (W - 60), y = lineY + 4 * t * (1 - t) * 25;
    const tilt = (i % 2 ? 1 : -1) * 0.04;
    g.save();
    g.translate(x + pw / 2, y);
    g.rotate(tilt);
    layer(g, () => { g.fillStyle = '#fffdf8'; g.fillRect(-pw / 2, 6, pw, ph); }, 1.4);
    if (img) g.drawImage(img, -pw / 2 + 14, 20, pw - 28, (pw - 28) * 0.625);
    else {
      g.fillStyle = '#e7eef2';
      g.fillRect(-pw / 2 + 14, 20, pw - 28, (pw - 28) * 0.625);
      g.drawImage(heart('#e58fb0'), -24, 50, 48, 48);
    }
    g.fillStyle = '#4a3a2a';
    g.font = 'italic 26px Georgia, serif';
    g.fillText(captions[i], 0, 20 + (pw - 28) * 0.625 + 26);
    // a little wooden peg
    layer(g, () => { g.fillStyle = '#c99a5e'; g.fillRect(-7, -6, 14, 30); }, 0.6);
    g.restore();
  });
  // paper lanterns hanging along the bottom
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * ((W - 180) / 8), y = H - 110 + (i % 2) * 14;
    g.strokeStyle = 'rgba(90,70,50,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, H - 150); g.lineTo(x, y); g.stroke();
    layer(g, () => ell(g, x, y + 30, 26, 32, 0, WINTER[i % 3]), 0.9);
    ell(g, x, y + 30, 12, 18, 0, 'rgba(255,240,190,0.85)');
    g.fillStyle = '#4a3a2a';
    g.fillRect(x - 12, y - 4, 24, 6);
    g.fillRect(x - 12, y + 60, 24, 6);
  }
  return c;
}
