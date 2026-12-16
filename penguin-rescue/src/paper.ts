// Procedural paper: fibre textures, die-cut cutouts and paper materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const rand = mulberry(20261124);
export const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];

export function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}
export const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d')!;

/** Draw at wrapped offsets only where a primitive actually crosses a tile edge. */
function wrapped(size: number, x: number, y: number, pad: number, fn: (x: number, y: number) => void) {
  const xs = [0];
  if (x < pad) xs.push(size);
  if (x > size - pad) xs.push(-size);
  const ys = [0];
  if (y < pad) ys.push(size);
  if (y > size - pad) ys.push(-size);
  for (const dx of xs) for (const dy of ys) fn(x + dx, y + dy);
}

/** Tileable greyscale paper: cloudy formation, fibres and specks. */
export function paperCanvas(size = 512, seed = 7, base = 244) {
  const r = mulberry(seed);
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  g.fillStyle = `rgb(${base},${base},${base})`;
  g.fillRect(0, 0, size, size);

  for (let i = 0; i < 110; i++) {
    const x = r() * size, y = r() * size, rad = 14 + r() * 70;
    const a = 0.02 + r() * 0.035, dark = r() < 0.6;
    wrapped(size, x, y, rad, (px, py) => {
      const grd = g.createRadialGradient(px, py, 0, px, py, rad);
      grd.addColorStop(0, dark ? `rgba(120,105,90,${a})` : `rgba(255,255,255,${a * 1.5})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    });
  }
  for (let i = 0; i < 1600; i++) {
    const x = r() * size, y = r() * size, len = 3 + r() * 16, ang = r() * Math.PI * 2;
    const bend = (r() - 0.5) * len * 0.8, a = 0.05 + r() * 0.12, dark = r() < 0.7;
    const w = 0.5 + r() * 1.1;
    wrapped(size, x, y, len + Math.abs(bend) + w, (px, py) => {
      g.strokeStyle = dark ? `rgba(95,80,65,${a})` : `rgba(255,255,255,${a * 1.6})`;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(px, py);
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
      g.quadraticCurveTo((px + ex) / 2 - Math.sin(ang) * bend, (py + ey) / 2 + Math.cos(ang) * bend, ex, ey);
      g.stroke();
    });
  }
  for (let i = 0; i < 380; i++) {
    const x = r() * size, y = r() * size, rr = 0.4 + r() * 1.1, a = 0.08 + r() * 0.2;
    wrapped(size, x, y, rr + 1, (px, py) => {
      g.fillStyle = `rgba(90,75,60,${a})`;
      g.beginPath();
      g.arc(px, py, rr, 0, Math.PI * 2);
      g.fill();
    });
  }
  return c;
}

export function canvasTex(c: HTMLCanvasElement, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

let _paperTex: THREE.Texture | null = null;
export function paperTex() {
  if (!_paperTex) {
    _paperTex = canvasTex(paperCanvas(512, 7, 244), true);
    _paperTex.userData.shared = true;
  }
  return _paperTex;
}

let _grain: HTMLCanvasElement | null = null;
function grain() {
  if (!_grain) _grain = paperCanvas(256, 11, 252);
  return _grain;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** Tinted paper material sharing one fibre texture (also used as a bump map). */
export function paperMat(color: string, rough = 0.95) {
  const k = color + rough;
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      map: paperTex(),
      bumpMap: paperTex(),
      bumpScale: 0.9,
      roughness: rough,
      metalness: 0,
    });
    m.userData.shared = true;
    matCache.set(k, m);
  }
  return m;
}

/** A thin box with randomised UVs so neighbouring tiles don't repeat the same fibres. */
export function tileGeometry(w: number, h: number, d: number) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const ou = rand(), ov = rand();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5 + ou, uv.getY(i) * 0.5 + ov);
  return geo;
}

function multiplyGrain(c: HTMLCanvasElement) {
  const mask = makeCanvas(c.width, c.height);
  ctx2d(mask).drawImage(c, 0, 0);
  const g = ctx2d(c);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = g.createPattern(grain(), 'repeat')!;
  g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';
}

function dilate(src: HTMLCanvasElement, W: number, H: number, ox: number, oy: number, r: number, color: string) {
  const c = makeCanvas(W, H);
  const g = ctx2d(c);
  const N = 28;
  g.drawImage(src, ox, oy);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    g.drawImage(src, ox + Math.cos(a) * r, oy + Math.sin(a) * r);
  }
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, W, H);
  return c;
}

/** Give art a white die-cut border, a faint cut edge and paper grain. Returns front and mirrored back. */
export function dieCut(art: HTMLCanvasElement, border = 7) {
  const pad = border + 4;
  const W = art.width + pad * 2, H = art.height + pad * 2;
  const edge = dilate(art, W, H, pad, pad, border + 1.6, 'rgba(110,90,70,0.6)');
  const sil = dilate(art, W, H, pad, pad, border, '#fbf7ee');

  const front = makeCanvas(W, H);
  const fg = ctx2d(front);
  fg.drawImage(edge, 0, 0);
  fg.drawImage(sil, 0, 0);
  fg.drawImage(art, pad, pad);
  multiplyGrain(front);

  const back = makeCanvas(W, H);
  const bg = ctx2d(back);
  bg.translate(W, 0);
  bg.scale(-1, 1);
  bg.drawImage(edge, 0, 0);
  bg.drawImage(sil, 0, 0);
  bg.setTransform(1, 0, 0, 1, 0, 0);
  multiplyGrain(back);
  return { front, back };
}

/**
 * A stand-up paper cutout: front art + plain paper back, pivot at the base centre.
 * Returns a group whose userData.front is the front mesh.
 */
// The same art reused (hearts, bubbles, lanterns) shares one die-cut and one pair of textures.
const cutCache = new WeakMap<HTMLCanvasElement, Map<number, { front: HTMLCanvasElement; tf: THREE.Texture; tb: THREE.Texture }>>();

export function makeCutout(art: HTMLCanvasElement, height: number, border = 7) {
  const model = models.get(art);
  if (model) return modelCutout(model, height);
  let byBorder = cutCache.get(art);
  if (!byBorder) cutCache.set(art, (byBorder = new Map()));
  let cut = byBorder.get(border);
  if (!cut) {
    const { front, back } = dieCut(art, border);
    const tf = canvasTex(front), tb = canvasTex(back);
    tf.userData.shared = true;
    tb.userData.shared = true;
    cut = { front, tf, tb };
    byBorder.set(border, cut);
  }
  const { front } = cut;
  const h = height, w = (h * front.width) / front.height;
  const geo = new THREE.PlaneGeometry(w, h);
  geo.translate(0, h / 2, 0);
  const mf = new THREE.MeshStandardMaterial({
    map: cut.tf,
    alphaTest: 0.5,
    roughness: 0.9,
    bumpMap: paperTex(),
    bumpScale: 0.5,
  });
  const mb = new THREE.MeshStandardMaterial({ map: cut.tb, alphaTest: 0.5, roughness: 0.95 });
  const fm = new THREE.Mesh(geo, mf);
  const bm = new THREE.Mesh(geo, mb);
  bm.rotation.y = Math.PI;
  bm.position.z = -0.006;
  fm.castShadow = true;
  fm.receiveShadow = true;
  bm.receiveShadow = true;
  const g = new THREE.Group();
  g.add(fm, bm);
  g.userData.front = fm;
  g.userData.w = w;
  g.userData.h = h;
  return g;
}

// Layered pop-up figures made in Blender (models/bake.py). Once one is registered for a piece of
// art, every cutout of that art is the model instead, so the rest of the game needn't know.
const models = new WeakMap<HTMLCanvasElement, THREE.Object3D>();

export function useModel(art: HTMLCanvasElement, model: THREE.Object3D) {
  models.set(art, model);
}

/** Load a baked figure; its art gets the same paper-fibre bump as every other cutout. */
export async function loadModel(url: string) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.userData.shared = true;
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const mat of mats) {
      mat.userData.shared = true;
      const m = mat as THREE.MeshStandardMaterial;
      if (m.map) {
        m.map.userData.shared = true;
        m.map.anisotropy = 8; // as sharp as the canvas cutouts at the camera's slant
        m.bumpMap = paperTex();
        m.bumpScale = 0.5;
      }
    }
  });
  return gltf.scene;
}

/** Dispose geometries, materials and textures owned by a removed subtree, skipping shared caches. */
export function disposeObject(root: THREE.Object3D) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry && !mesh.geometry.userData?.shared) geos.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of list) {
      if (m.userData?.shared) continue;
      mats.add(m);
      const std = m as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.alphaMap, std.bumpMap, std.roughnessMap, std.normalMap]) {
        if (tex && !tex.userData?.shared) texs.add(tex);
      }
    }
  });
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  for (const t of texs) t.dispose();
}

const SKIP_PORTRAIT = new Set(['hero', 'tuckSad']);

/** A picture of each baked figure for the dialogue box: standing, turned a little, lit like the lamp. */
export function modelPortraits(models: Record<string, THREE.Object3D>, w = 152, h = 192) {
  const out: Record<string, string> = {};
  const keys = Object.keys(models).filter((k) => !SKIP_PORTRAIT.has(k));
  if (!keys.length) return out;
  const canvas = document.createElement('canvas');
  let r: THREE.WebGLRenderer;
  try {
    r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return out; // no second context: the drawn portraits stay
  }
  r.setSize(w, h, false);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a6446, 1.3));
  const sun = new THREE.DirectionalLight(0xffe2bc, 2.4);
  sun.position.set(-1.5, 2.5, 3);
  scene.add(sun);
  const cam = new THREE.PerspectiveCamera(20, w / h, 0.01, 100);
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  const look = new THREE.Vector3(0.22, 0.18, 1).normalize();
  for (const k of keys) {
    const m = models[k].clone();
    scene.add(m);
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    // a long figure lying down (the seal, Grimfin) shows its head end, which faces +x
    const wide = Math.max(size.y * 1.6, size.x * 0.55);
    if (size.x > wide) {
      mid.x = box.max.x - wide / 2;
      size.x = wide;
    }
    const d = Math.max(size.y / 2 / tan, size.x / 2 / (tan * cam.aspect)) * 1.12 + size.z / 2;
    cam.position.copy(mid).addScaledVector(look, d);
    cam.lookAt(mid);
    r.render(scene, cam);
    out[k] = canvas.toDataURL('image/png');
    scene.remove(m);
  }
  r.forceContextLoss();
  r.dispose();
  return out;
}

/** A model standing in for a cutout: same height, pivot at the base centre, the same userData. */
function modelCutout(model: THREE.Object3D, height: number) {
  const m = model.clone();
  const box = new THREE.Box3().setFromObject(m);
  const size = box.getSize(new THREE.Vector3());
  const s = height / size.y;
  m.scale.setScalar(s);
  m.position.set((-(box.min.x + box.max.x) / 2) * s, -box.min.y * s, 0);
  const g = new THREE.Group();
  g.add(m);
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      g.userData.front ??= o;
    }
  });
  g.userData.w = size.x * s;
  g.userData.h = height;
  return g;
}

/** Wraps a cutout in a pivot so the pivot can fold while the inner part idles. */
export function standee(cut: THREE.Group) {
  const pivot = new THREE.Group();
  pivot.add(cut);
  pivot.userData.inner = cut;
  return pivot;
}
