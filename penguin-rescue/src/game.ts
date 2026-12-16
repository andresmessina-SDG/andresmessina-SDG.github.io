// The adventure itself: building each chapter's pop-up board, walking and sailing, quests, Grimfin, and the story.
import * as THREE from 'three';
import { tween, wait, setFast, easeOutBack, easeInOut, easeOut, easeIn, linear, type Ease } from './tween';
import * as A from './art';
import { makeCutout, useModel, modelPortraits, standee, paperMat, tileGeometry, rand, pick, canvasTex, makeCanvas, ctx2d, paperCanvas, mulberry, disposeObject } from './paper';
import { LEVELS, type LevelDef, type Cell, type ChapterId } from './levels';
import { buildTerrain, cellMask, LAND_Y, ICE } from './terrain';
import {
  buildPath, orcaStep, sightCells, farLaneBefore, manhattan, same, SAFE_RADIUS, TIDE, tideAt, tideLevel, TIDAL,
  WIND, GUST_EVERY, SHELTER, gustTo, FROST_EVERY, frostLevel, frostRings, isFrozen,
  type OrcaPath, type OrcaState, type TurnWorld,
} from './rules';
import type { Sound } from './audio';
import type { UI, Speaker, Line, Quest, Journal, JournalSide, JournalPage } from './ui';
import { tr, t, touch, hops, fishes, pl } from './i18n';
import { loadScrapbook, type Page } from './scrapbook';

export type { Cell };
export const COLS = LEVELS[0].map[0].length;
export const ROWS = LEVELS[0].map.length;
export const toWorld = (x: number, z: number, y = 0) => new THREE.Vector3(x - (COLS - 1) / 2, y, z - (ROWS - 1) / 2);
const key = (c: Cell) => `${c[0]},${c[1]}`;
const WALK = new Set(['.', 'P', 'S', 'D', 'o', '*', 'b', '%', '_', '+', 'e', 'X', 'n', ':', ';', ',', '-', 'a', 'R', '{', '[', '0']);
/** Spring's thin ice (with or without a star on it): it holds you once. */
const THIN = ':;';
const SAIL = new Set(['~', 'c', '*', 'G', 'P']);
const DIRS: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SURFACE = -0.3;
const DEEP = -1.35;
const FISH_TURNS = 6;
const BACK_Z = -ROWS / 2 - 0.2;
const FOG_PX = 40;
// Art used over and over (hearts, speech bubbles) is drawn once.
const artCache = new Map<string, HTMLCanvasElement>();
const cachedArt = (k: string, make: () => HTMLCanvasElement) => artCache.get(k) ?? artCache.set(k, make()).get(k)!;
/** Side-quest things that belong to one chapter: never carried over the page, or into its save. */
const CHAPTER_ITEMS = new Set(['eggs', 'shells', 'kite', 'lingon', 'tuft', 'chart', 'bunting', 'berries', 'wool']);
/** Winter: how high the whiteout floats over the page, and how far a ground point seems to shift toward
 *  the reader at that height (the camera looks down at about 48°), so a hole in it sits over the right cell. */
const WHITE_Y = 1.0;
const WHITE_SHIFT = WHITE_Y * (0.67 / 0.74);
const flatMatCache = new WeakMap<HTMLCanvasElement, THREE.MeshStandardMaterial>();
const flatGeoCache = new Map<string, THREE.PlaneGeometry>();
/** Art lying flat on the page, `size` cells across. */
function makeFlat(art: HTMLCanvasElement, size: number) {
  let mat = flatMatCache.get(art);
  if (!mat) {
    const tex = canvasTex(art);
    tex.userData.shared = true;
    mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.9 });
    mat.userData.shared = true;
    flatMatCache.set(art, mat);
  }
  const h = (size * art.height) / art.width;
  const gk = `${size.toFixed(4)}x${h.toFixed(4)}`;
  let geo = flatGeoCache.get(gk);
  if (!geo) {
    geo = new THREE.PlaneGeometry(size, h).rotateX(-Math.PI / 2);
    geo.userData.shared = true;
    flatGeoCache.set(gk, geo);
  }
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  return m;
}

/** A speaker whose name follows the chosen language. */
const sp = (en: string, ru: string, portrait: string, voice: number): Speaker => ({
  get name() {
    return tr(en, ru);
  },
  portrait,
  voice,
});

const starsIn = (def: LevelDef) => (def.map.join('').match(/[*%+;Zdp]/g) ?? []).length;
export const STAR_TOTAL = LEVELS.reduce((n, l) => n + starsIn(l), 0);

type Pair = [string, string];
interface SideDef {
  id: string;
  chapter: ChapterId;
  giver: string;
  title: Pair;
  desc: Pair;
  reward: Pair;
}
/** Every side quest in both books, for the tracker, the pop-ups and the journal. */
const ALL_SIDE: SideDef[] = [
  {
    id: 'yarn', chapter: 'shore', giver: 'puffin',
    title: ["Auntie Puffin's yarn", 'Пряжа тётушки Тупик'],
    desc: ["Her ball of red yarn rolled into the dark igloo. You'll need a light.", 'Клубок красной пряжи укатился в тёмное иглу. Понадобится свет.'],
    reward: ['three of her best fish', 'три её лучшие рыбки'],
  },
  {
    id: 'ball', chapter: 'shore', giver: 'bobble',
    title: ["Bobble's ball", 'Мячик Бобла'],
    desc: ["Bobble's ball bounced onto the little island in the pond.", 'Мячик Бобла ускакал на островок в пруду.'],
    reward: ['one big splash, saved for Grimfin', 'один большой плюх для Гримфина'],
  },
  {
    id: 'specs', chapter: 'glacier', giver: 'walrus',
    title: ["Grandpa Walrus's spectacles", 'Очки Дедушки Моржа'],
    desc: ['They slid away across the slippery ice. Everything looks like a blurry sardine!', 'Очки уехали по скользкому льду. Всё вокруг как размытая сардинка!'],
    reward: ['a sardine, and a dancing guest for the party', 'сардинка и весёлый гость на празднике'],
  },
  {
    id: 'kits', chapter: 'glacier', giver: 'fox',
    title: ['Hide-and-seek', 'Прятки'],
    desc: ["Mama Fox's three kits are hiding on the glacier. Look for a fluffy tail!", 'Трое лисят Мамы Лисы спрятались на леднике. Ищи пушистый хвостик!'],
    reward: ['three little helpers for the party', 'три маленьких помощника на празднике'],
  },
  {
    id: 'crates', chapter: 'fog', giver: 'puffin',
    title: ['Floating fish crates', 'Плавучие ящики с рыбой'],
    desc: ["Three of Auntie Puffin's fish crates are bobbing somewhere in the fog.", 'Три ящика с рыбой тётушки Тупик качаются где-то в тумане.'],
    reward: ['a fish from every crate', 'по рыбке из каждого ящика'],
  },
  {
    id: 'cake', chapter: 'party', giver: 'puffin',
    title: ['A cake for Tuck', 'Торт для Тука'],
    desc: ["Pick three snowberries for Auntie Puffin's welcome-home cake.", 'Собери три снежные ягоды для праздничного торта тётушки Тупик.'],
    reward: ['the yummiest fish cake in the book', 'самый вкусный рыбный торт в книжке'],
  },
  {
    id: 'present', chapter: 'party', giver: 'pip',
    title: ['The forgotten present', 'Забытый подарок'],
    desc: ["Pip hid Tuck's present inside a snowman, and can't remember which one.", 'Пип спрятал подарок для Тука в снеговика и забыл, в какого.'],
    reward: ['one very happy Tuck', 'очень счастливый Тук'],
  },
  {
    id: 'eggs', chapter: 'spring', giver: 'eider',
    title: ["Mama Eider's eggs", 'Яйца Мамы Гаги'],
    desc: ['A big splash sent her three eggs rolling away. They are hiding under the paper flaps.', 'Большой плюх раскатил три её яйца. Они спрятались под бумажными клапанами.'],
    reward: ['three chicks, hatched in their own time', 'три птенца, которые вылупятся в своё время'],
  },
  {
    id: 'burrow', chapter: 'spring', giver: 'hare',
    title: ["The hare's burrow", 'Норка зайчихи'],
    desc: ["The thaw filled the pond, and the hare's burrow is at the bottom of it.", 'Оттепель наполнила пруд, и норка зайчихи оказалась на самом дне.'],
    reward: ['a dry, cosy burrow', 'сухая уютная норка'],
  },
  {
    id: 'crab', chapter: 'summer', giver: 'crab',
    title: ["The hermit crab's new home", 'Новый домик рака-отшельника'],
    desc: ['His shell pinches: he has grown. A big whelk shell lies in a tide pool, only reachable at low tide.', 'Раковина ему жмёт: он подрос. В приливной луже лежит большая раковина трубача, до неё можно добраться только в отлив.'],
    reward: ['his old flag, for the top of the sandcastle', 'его старый флажок на верхушку замка'],
  },
  {
    id: 'shells', chapter: 'summer', giver: 'tuck',
    title: ["Tuck's pretty shells", 'Красивые ракушки Тука'],
    desc: ['Tuck wants three pretty shells for the castle windows. They wash up on the sandbars and the seabed.', 'Туку нужны три красивые ракушки для окошек замка. Их выносит на отмели и на морское дно.'],
    reward: ['shell windows, shared with everyone', 'окошки из ракушек — для всех'],
  },
  {
    id: 'kite', chapter: 'autumn', giver: 'pip',
    title: ["Tuck's kite", 'Воздушный змей Тука'],
    desc: ['A gust snatched the paper kite Pip gave Tuck at the party and dropped it on a rock in the middle of the gully.', 'Порыв ветра вырвал бумажного змея, которого Пип подарил Туку на празднике, и уронил его на скалу посреди оврага.'],
    reward: ['a kite to fly at the winter festival', 'змей, который полетит на зимнем празднике'],
  },
  {
    id: 'lingon', chapter: 'autumn', giver: 'ptarmigan',
    title: ["The ptarmigan's lingonberries", 'Брусника куропатки'],
    desc: ['The wind scattered the lingonberries she picked for winter. Find three sprigs.', 'Ветер раскидал бруснику, которую она собрала на зиму. Найди три веточки.'],
    reward: ['a jar of lingonberry jam for the festival', 'баночка брусничного варенья к празднику'],
  },
  {
    id: 'nest', chapter: 'frost', giver: 'lemming',
    title: ["The lemmings' winter nest", 'Зимнее гнёздышко леммингов'],
    desc: ['Mama Lemming needs three tufts of soft cotton grass to line the nest before the snow. They grow on the little islands.', 'Маме-леммингу нужно три пучка мягкой пушицы, чтобы выстелить гнёздышко до снега. Пушица растёт на островках.'],
    reward: ['a warm nest, and four sleepy pups', 'тёплое гнёздышко и четверо сонных малышей'],
  },
  {
    id: 'chart', chapter: 'frost', giver: 'owl',
    title: ["The owl's star chart", 'Звёздная карта совы'],
    desc: ['The wind blew her star chart onto an island in the middle of the lake.', 'Ветер унёс её звёздную карту на островок посреди озера.'],
    reward: ['the names of the stars, told on the hill', 'имена звёзд, рассказанные на холме'],
  },
  {
    id: 'scarf', chapter: 'winter', giver: 'puffin',
    title: ["A scarf for the guest of honour", 'Шарф для почётного гостя'],
    desc: ["Auntie Puffin is knitting Grimfin a festival scarf, but the blizzard blew three balls of her wool away.", 'Тётушка Тупик вяжет Гримфину праздничный шарф, но метель унесла три её клубка.'],
    reward: ['the longest, cosiest scarf on the page', 'самый длинный и уютный шарф на всей странице'],
  },
  {
    id: 'snowkits', chapter: 'winter', giver: 'fox',
    title: ['Lost in the snow', 'Потерялись в снегу'],
    desc: ["Mama Fox's three kits ran off to play in the blizzard. Look for a fluffy tail poking out of the snow!", 'Трое лисят Мамы Лисы убежали играть в метель. Ищи, где из снега торчит пушистый хвостик!'],
    reward: ['three kits home in time for the festival', 'трое лисят дома как раз к празднику'],
  },
];
/** This book's side quests. */
const SIDE = ALL_SIDE.filter((d) => LEVELS.some((l) => l.id === d.chapter));

/** What each finished chapter looks like in the journal. */
const SUMMARY: Record<ChapterId, Pair> = {
  shore: ['You rescued the paper boat and set sail with Pip and Pebble.', 'Бумажный кораблик спасён, и все отплыли вместе с Пипом и Галькой.'],
  glacier: ['You belly-slid all the way across the Glittering Glacier.', 'Скольжение на животе через весь Сверкающий ледник — готово!'],
  cove: ['You crept past Grimfin and freed Tuck from his cage.', 'Мимо Гримфина — на цыпочках, и Тук свободен!'],
  fog: ['You woke the sleepy lighthouses and sailed home at dawn.', 'Сонные маяки проснулись, и на рассвете кораблик приплыл домой.'],
  party: ['Everyone came to the party. Even Grimfin.', 'На праздник пришли все. Даже Гримфин.'],
  spring: ['You dammed the meltwater streams, forgave Grimfin, and found the first flower of spring.', 'Ручьи перекрыты, Гримфин прощён, и первый весенний цветок найден.'],
  summer: ['Grimfin washed the sandcastle away, said sorry, and helped build it grander than before.', 'Гримфин смыл песочный замок, попросил прощения и помог построить новый — ещё лучше.'],
  frost: ['You lit the lanterns, kept the channel open for Grimfin, and watched the northern lights.', 'Ты зажгла фонари, не дала протоке замёрзнуть, и Гримфин выплыл. А потом все смотрели на северное сияние.'],
  winter: ['You rang the bells through the blizzard, and everyone came home for the winter festival.', 'Ты звонила в колокольчики сквозь метель, и все вернулись домой на зимний праздник.'],
  autumn: ["Grimfin's spout frightened little Fluff away. You rode the wind to find her and waved the geese goodbye.", 'Фонтан Гримфина напугал малышку Пушинку. Ты долетела до неё на ветру и помахала гусям на прощание.'],
};

/**
 * One thing you did in a chapter, for the save: a step (n: it began a new move), waiting a
 * turn, using something, a fish tossed overboard, the lantern, undo, or Gentle mode switched.
 */
export type Move = { s: Cell; n?: 1 } | { w: 1 } | { i: string; c: Cell } | { f: Cell } | { l: 1 } | { u: 1 } | { g: boolean };

/** Partway through a chapter: everything done since it began, to replay on Continue. */
export interface Mid {
  moves: Move[];
  answers: number[];
  /** Which map the moves were made on, so a changed map starts the chapter afresh. */
  map: number;
}

/** A saved game: the state at the start of a chapter, and what has happened in it since. */
export interface Progress {
  v: 2;
  chapter: number;
  inv: string[];
  fish: number;
  stars: number;
  puffin: boolean;
  bobble: boolean;
  splashUsed: boolean;
  gentle: boolean;
  covered: boolean;
  walrus: boolean;
  foxes: boolean;
  crates: number;
  /** Book Two: friends helped in spring, for the homecoming. */
  eider?: boolean;
  hare?: boolean;
  crab?: boolean;
  shells?: boolean;
  kite?: boolean;
  lingon?: boolean;
  nest?: boolean;
  chart?: boolean;
  mid?: Mid;
}

interface Pop {
  delay: number;
  dur: number;
  ease: Ease;
  set: (k: number) => void;
}

interface Block {
  id: string;
  cell: Cell;
  origin: Cell;
  obj: THREE.Group;
  /** The item this block is meant to reach, so a fresh block appears if it sinks in the wrong place. */
  goal: string;
}

/** The board as it stood before one move, for undo. */
interface Turn {
  pos: Cell;
  face: number;
  orca: OrcaState;
  blocks: [string, Cell][];
  fish: number;
  splashUsed: boolean;
  checkpoint: Cell | null;
  /** Spring: the thin ice broken so far, and where you stepped onto it. */
  broken: string[];
  iceEntry: Cell | null;
  /** Summer: how far the tide has turned, and the last spot the tide can't reach. */
  tide: number;
  safe: Cell;
  /** Autumn: moves until the next gust, and how many have blown. */
  wind: [number, number];
  /** First frost: moves so far (the frost ring follows from it), and the lanterns lit. */
  frost: number;
  lit: string[];
  /** Winter: the squares Pip, Pebble and Tuck are walking on behind you. */
  trail: Cell[];
}

/** A meltwater stream: dam its source and every cell below runs dry, showing stepping stones. */
interface Stream {
  dam: Cell;
  /** The stream below the source, nearest first. */
  cells: Cell[];
  dry: boolean;
  /** The cut-paper running water (a three-frame flipbook) and the stony bed beneath it. Each layer's
   *  alpha map runs from the source downstream, so raising or lowering alphaTest drains or fills it. */
  water: THREE.Mesh;
  frames: THREE.Texture[];
  bed: THREE.Mesh;
  /** The hare's front door, on the pond bed (only shown when dry). */
  burrow: THREE.Object3D | null;
  /** Bumped on every change, so an unfinished animation can tell it's out of date. */
  v: number;
}

interface Level {
  index: number;
  def: LevelDef;
  root: THREE.Group;
  grid: string[][];
  start: Cell;
  pops: Pop[];
  pick: THREE.Object3D[];
  items: Map<string, { id: string; name: string; obj: THREE.Group }>;
  stars: Map<string, THREE.Group>;
  actors: Map<string, THREE.Group>;
  actorCell: Map<string, Cell>;
  blocks: Map<string, Block>;
  beacons: Map<string, { cell: Cell; pv: THREE.Group; lit: boolean; light: THREE.PointLight }>;
  idlers: { obj: THREE.Object3D; phase: number; kind: 'waddle' | 'bob' | 'wave' | 'float' | 'spin' | 'sway' | 'drift' }[];
  rings: Map<string, THREE.Mesh>;
  ringMat: THREE.MeshBasicMaterial;
  shadows: THREE.Object3D[];
  fog: { ctx: CanvasRenderingContext2D; tex: THREE.CanvasTexture } | null;
  bigLight: THREE.PointLight | null;
  /** True once the page has finished unfolding. */
  ready: boolean;
  /** The party garland and cake, hidden until they're earned. */
  garland: THREE.Group | null;
  cake: THREE.Group | null;
  /** Spring: thin ice by cell (faces: whole, cracked), thick ice by cell, and the streams. */
  thin: Map<string, THREE.Group>;
  /** Ripple rings spreading round Grimfin. */
  ripples: THREE.Mesh[];
  /** Summer: the cut-paper sand the tide covers: sandbars, and the seabed. */
  tideSand: { bar: THREE.Mesh | null; bed: THREE.Mesh | null; v: number };
  /** Autumn: leaf markers on the cells sheltered from each wind direction, and where the next gust would take you. */
  shelter: THREE.Group[];
  gustMark: THREE.Mesh | null;
  /** First frost: each lake cell's ring, its ice plate and the dashed outline shown just before it freezes. */
  frostRing: number[][];
  ice: Map<string, { cell: Cell; ch: string; plate: THREE.Object3D; outline: THREE.Object3D; frozen: boolean }>;
  lamps: Map<string, { cell: Cell; pv: THREE.Group; lit: boolean; light: THREE.PointLight }>;
  auroras: THREE.Mesh[];
  thick: Map<string, THREE.Object3D>;
  streams: Stream[];
}

export class Game {
  level: Level | null = null;
  player = new THREE.Group();
  private hopper = new THREE.Group();
  private stride = 1; // which foot the next waddle step rocks onto
  private facing = new THREE.Group();
  private boatRig = new THREE.Group();
  private lanternLight = new THREE.PointLight(0xffa955, 0, 0, 1.7);
  private marker: THREE.Mesh;
  private markerMat: THREE.MeshBasicMaterial;
  private gaze: THREE.Mesh[] = [];
  private gazeMat: THREE.MeshBasicMaterial;
  private prints: { mesh: THREE.Mesh; born: number }[] = [];
  private printMat: THREE.MeshBasicMaterial;
  private printGeo: THREE.PlaneGeometry;
  private follower: THREE.Group | null = null;
  pos: Cell = [0, 0];
  inv = new Set<string>();
  fish = 0;
  stars = 0;
  crates = 0;
  gentle = false;
  lanternCovered = false;
  private talked = false;
  private puffinMet = false;
  puffinHelped = false;
  private yarnFound = false;
  // the glacier
  private walrusMet = false;
  walrusHelped = false;
  private foxMet = false;
  foxHelped = false;
  private kitsFound = 0;
  // the party
  private partyStep = 0;
  private bunting = 0;
  private berries = 0;
  private cakeMet = false;
  cakeDone = false;
  private presentMet = false;
  presentFound = false;
  private snowmenSearched = new Set<string>();
  private bobbleMet = false;
  bobbleHelped = false;
  private bobbleSplashUsed = false;
  private tuckFree = false;
  private gateOpen = false;
  private checkpoint: Cell | null = null;
  // spring
  private broken = new Set<string>();
  private iceEntry: Cell | null = null;
  private eiderMet = false;
  eiderHelped = false;
  private eggsFound = 0;
  private eggsHome = 0;
  private hareMet = false;
  hareHelped = false;
  private iceCracked = false;
  // summer
  private tideTurn = 0;
  private safeCell: Cell = [0, 0];
  private crabMet = false;
  crabHelped = false;
  private shellsMet = false;
  private shellsFound = 0;
  private shellsGiven = 0;
  shellsHelped = false;
  private castleBuilt = false;
  // autumn
  private gustIn = GUST_EVERY;
  private gusts = 0;
  /** A gust nudged you one cell while walking: the walk carries on from there. */
  private nudged = false;
  private rodeGust = false;
  private kiteMet = false;
  kiteHelped = false;
  private ptarmiganMet = false;
  private lingonFound = 0;
  private lingonGiven = 0;
  lingonHelped = false;
  private fluffCarried = false;
  /** Everything done this chapter, for the save. */
  moves: Move[] = [];
  private replaying = false;
  /** Called after each move, so the game can be saved. */
  onSave: () => void = () => {};
  /** Times Grimfin caught you in this chapter (for ?playtest). */
  catches = 0;
  /** Moves that can be undone, oldest first. Finding something or a story moment clears it. */
  private history: Turn[] = [];
  busy = true;
  walking = false;
  private pending: { cell: Cell; act?: string } | null = null;
  private opath: OrcaPath = { cells: [], heads: [], starts: [] };
  private orca: OrcaState = { i: 0, pos: null, head: [1, 0], alert: false, distracted: 0 };
  shake = 0;
  /** 0..1: how far the camera tilts up toward the scenery flats (used in the finale). */
  camLift = 0;
  /** When true the camera pulls back to show the whole spread. */
  camWide = true;
  /** 0..1: morning arriving at the very end. */
  dawn = 0;
  private lanternPower = 1;
  private finish: (() => void) | null = null;
  private ray = new THREE.Raycaster();
  private icons: Record<string, string>;
  private art: Record<string, HTMLCanvasElement>;
  private S: Record<string, Speaker>;
  private chat = 0;
  private now = 0;
  /** Autumn: a gust blows this way (for the falling leaves). */
  onGust: (d: Cell) => void = () => {};
  private windCardUrl = '';
  private fluffRide: THREE.Object3D | null = null;
  private farewellDone = false;
  private windTold = false;
  // first frost
  private frostTurn = 0;
  /** The step being taken begins a new move (a slide's later squares don't count as moves). */
  private freshMove = true;
  private frostLantern: THREE.Object3D | null = null;
  private owlMet = false;
  chartHelped = false;
  private nestMet = false;
  private tuftsFound = 0;
  private tuftsGiven = 0;
  nestHelped = false;
  private grimFree = false;
  private auroraGlow = 0;
  // winter
  /** Pip, Pebble and Tuck walking in a line behind you through the blizzard, and the squares you just left. */
  private line: THREE.Group[] = [];
  private trail: Cell[] = [];
  private bellsRung = 0;
  private woolFound = 0;
  private woolGiven = 0;
  scarfHelped = false;
  private puffinWinterMet = false;
  /** The whiteout: the snow-cloud canvas (with its unchanging pattern) floating over the page. */
  private white: { ctx: CanvasRenderingContext2D; base: HTMLCanvasElement; tex: THREE.CanvasTexture; mesh: THREE.Mesh; streaks: THREE.Mesh } | null = null;
  private bellNotes: THREE.Group[] = [];
  private nextBellAt = 0;
  /** 0..1, read by the page: how hard the blizzard blows, and how far evening has fallen. */
  blizzard = 0;
  dusk = 0;
  /** Where the camera looks instead of at you, and what it keeps in view (the festival). */
  focusAt: THREE.Vector3 | null = null;
  private festPts: THREE.Vector3[] = [];
  /** Called when the lantern is covered or uncovered, so the HUD button can follow. */
  onLantern: (covered: boolean) => void = () => {};

  /** `models`: baked paper figures by art name (see models/bake.py) that replace those cutouts. */
  constructor(private scene: THREE.Scene, private camera: THREE.Camera, private sound: Sound, private ui: UI, models: Record<string, THREE.Object3D> = {}) {
    this.art = {
      pip: A.penguin({ scarf: '#c8413b', tuft: true }),
      pebble: A.penguin({ scarf: '#2f8f83', bow: '#e58fb0' }),
      tuck: A.penguin({ scarf: '#e2b13c', beanie: '#3f6fb0' }),
      tuckSad: A.penguin({ scarf: '#e2b13c', beanie: '#3f6fb0', sad: true }),
      puffin: A.puffin(),
      bobble: A.seal(),
      hero: A.hero(),
      orca: A.orcaSpyglass(),
      lighthouse: A.lighthouse(true),
      walrus: A.walrus(false),
      walrusSpecs: A.walrus(true),
      fox: A.fox(false),
      kit: A.fox(true),
      eider: A.eider(),
      hare: A.hare(),
      crab: A.crab(),
      goose: A.goose(),
      fluff: A.gosling(),
      ptarmigan: A.ptarmigan(),
      owl: A.owl(),
      lemming: A.lemming(),
    };
    for (const [k, m] of Object.entries(models)) if (this.art[k]) useModel(this.art[k], m);
    // dialogue portraits: the baked figure where there is one, else the drawn cutout
    const pics = modelPortraits(models);
    const face = (k: string) => pics[k] ?? this.art[k].toDataURL();
    this.S = {
      nar: { name: '', voice: 520 },
      pip: sp('Pip', 'Пип', face('pip'), 700),
      pebble: sp('Pebble', 'Галька', face('pebble'), 860),
      tuck: sp('Tuck', 'Тук', face('tuck'), 620),
      puffin: sp('Auntie Puffin', 'Тётушка Тупик', face('puffin'), 560),
      bobble: sp('Bobble', 'Бобл', face('bobble'), 960),
      grim: sp('Grimfin', 'Гримфин', face('orca'), 80),
      light: sp('Lighthouse', 'Маяк', face('lighthouse'), 420),
      walrus: sp('Grandpa Walrus', 'Дедушка Морж', face('walrusSpecs'), 160),
      fox: sp('Mama Fox', 'Мама Лиса', face('fox'), 760),
      kit: sp('Fox kit', 'Лисёнок', face('kit'), 1150),
      eider: sp('Mama Eider', 'Мама Гага', face('eider'), 640),
      hare: sp('Hare', 'Зайчиха', face('hare'), 1020),
      crab: sp('Hermit crab', 'Рак-отшельник', face('crab'), 900),
      goose: sp('Mama Goose', 'Мама Гусыня', face('goose'), 380),
      fluff: sp('Fluff', 'Пушинка', face('fluff'), 1250),
      ptarmigan: sp('Ptarmigan', 'Куропатка', face('ptarmigan'), 820),
      owl: sp('Snowy Owl', 'Белая сова', face('owl'), 480),
      lemming: sp('Mama Lemming', 'Мама-лемминг', face('lemming'), 1100),
    };
    this.icons = {
      lantern: A.lantern().toDataURL(),
      boat: A.boat().toDataURL(),
      yarn: A.yarn().toDataURL(),
      ball: A.ball().toDataURL(),
      fish: A.bucket().toDataURL(),
      specs: A.spectacles().toDataURL(),
      bunting: A.bunting().toDataURL(),
      berries: A.berryBush(true).toDataURL(),
      present: A.present().toDataURL(),
      eggs: A.egg().toDataURL(),
      bucket: A.bucket2().toDataURL(),
      whelk: A.whelk().toDataURL(),
      shells: A.shell().toDataURL(),
      kite: A.kite().toDataURL(),
      lingon: A.lingonberry().toDataURL(),
      tuft: A.cottonGrass().toDataURL(),
      chart: A.starChart().toDataURL(),
      wool: A.yarn(A.WINTER[0]).toDataURL(),
    };
    this.refreshInventory();

    this.facing.add(makeCutout(this.art.hero, 0.95));
    this.hopper.add(this.facing);
    this.player.add(this.hopper);
    this.lanternLight.position.set(0.26, 0.5, 0.2);
    this.facing.add(this.lanternLight);
    // The boat you sail in chapter three, with friends aboard.
    const hull = makeCutout(A.boat(), 0.6, 5);
    hull.position.set(0, -0.02, 0.12);
    const pipRide = makeCutout(this.art.pip, 0.42, 5);
    pipRide.position.set(-0.32, 0.12, 0.04);
    const pebRide = makeCutout(this.art.pebble, 0.4, 5);
    pebRide.position.set(0.34, 0.12, 0.04);
    const tuckRide = makeCutout(this.art.tuck, 0.36, 5);
    tuckRide.position.set(0.14, 0.18, -0.06);
    this.boatRig.add(hull, pipRide, pebRide, tuckRide);
    this.boatRig.visible = false;
    this.player.add(this.boatRig);
    this.player.visible = false;
    scene.add(this.player);

    // A paper-square cursor showing where a click will lead.
    this.markerMat = new THREE.MeshBasicMaterial({ color: 0xfff3d0, transparent: true, opacity: 0.75, depthWrite: false });
    this.marker = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.62, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2), this.markerMat);
    this.marker.visible = false;
    this.marker.renderOrder = 6;
    scene.add(this.marker);

    // Grimfin's spyglass view: soft squares of moonlight on the water.
    const gc = makeCanvas(64, 64);
    const gg = ctx2d(gc);
    const grd = gg.createRadialGradient(32, 32, 6, 32, 32, 34);
    grd.addColorStop(0, 'rgba(255,255,255,0.95)');
    grd.addColorStop(1, 'rgba(255,255,255,0.15)');
    gg.fillStyle = grd;
    gg.beginPath();
    gg.roundRect(4, 4, 56, 56, 14);
    gg.fill();
    this.gazeMat = new THREE.MeshBasicMaterial({ map: canvasTex(gc), color: 0xffe58a, transparent: true, opacity: 0.4, depthWrite: false });
    const gGeo = new THREE.PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(gGeo, this.gazeMat);
      m.visible = false;
      m.renderOrder = 5;
      scene.add(m);
      this.gaze.push(m);
    }

    // Little footprints left in the snow.
    const printTex = canvasTex(A.footprint());
    printTex.userData.shared = true;
    this.printMat = new THREE.MeshBasicMaterial({ map: printTex, transparent: true, depthWrite: false });
    this.printGeo = new THREE.PlaneGeometry(0.28, 0.28).rotateX(-Math.PI / 2);
    this.printGeo.userData.shared = true;
  }

  /** World-space point the camera and tilt-shift should follow. */
  get focusPoint() {
    return this.focusAt ?? this.player.position;
  }

  /** What the camera should also keep in view: Grimfin and his look-out squares while he is close.
   *  Only the camera reads this, so it may look at what the render loop shows. */
  get threats(): THREE.Vector3[] {
    // the festival: keep the whole party in view
    if (this.festPts.length) return this.festPts;
    const L = this.level;
    const pv = L?.ready && L.def.orca && this.orca.pos && !this.camWide ? L.actors.get('orca') : undefined;
    if (!pv?.visible) return (this.leaning = false), [];
    this.threatPts[0] = pv.getWorldPosition(this.threatPts[0] ?? new THREE.Vector3());
    let n = 1;
    for (const m of this.gaze) if (m.visible) this.threatPts[n++] = m.position;
    this.threatPts.length = n;
    // near: Grimfin or one of his look-out squares within a few squares of the penguin
    // (lets go a little further out than it leans in, so it doesn't flicker)
    const me = this.player.position, reach = this.leaning ? 5.5 : 4.5;
    this.leaning = this.orca.alert || this.threatPts.some((q) => Math.abs(q.x - me.x) + Math.abs(q.z - me.z) <= reach);
    return this.leaning ? this.threatPts : [];
  }
  private threatPts: THREE.Vector3[] = [];
  private leaning = false;

  get stats() {
    const done = SIDE.filter((d) => this.sideStatus(d).state === 'done');
    const missed = SIDE.filter((d) => this.sideStatus(d).state !== 'done').map((d) => tr(...d.title));
    return { stars: this.stars, starTotal: STAR_TOTAL, sideDone: done.length, sideTotal: SIDE.length, missed };
  }

  private get chapterIndex() {
    return this.level?.index ?? 0;
  }

  /** How a side quest stands right now. */
  private sideStatus(d: SideDef): { state: JournalSide['state']; progress?: [number, number] } {
    let done = false, met = false;
    let progress: [number, number] | undefined;
    switch (d.id) {
      case 'yarn': done = this.puffinHelped; met = this.puffinMet || this.yarnFound; break;
      case 'ball': done = this.bobbleHelped; met = this.bobbleMet || this.inv.has('ball'); break;
      case 'specs': done = this.walrusHelped; met = this.walrusMet || this.inv.has('specs'); break;
      case 'kits': done = this.foxHelped; met = this.foxMet || this.kitsFound > 0; progress = [this.kitsFound, 3]; break;
      case 'crates': done = this.crates >= 3; met = true; progress = [this.crates, 3]; break;
      case 'cake': done = this.cakeDone; met = this.cakeMet; progress = [Math.min(3, this.berries), 3]; break;
      case 'present': done = this.presentFound; met = this.presentMet; break;
      case 'eggs': done = this.eiderHelped; met = this.eiderMet || this.eggsFound > 0; progress = [this.eggsFound, 3]; break;
      case 'burrow': done = this.hareHelped; met = this.hareMet; break;
      case 'crab': done = this.crabHelped; met = this.crabMet || this.inv.has('whelk'); break;
      case 'shells': done = this.shellsHelped; met = this.shellsMet || this.shellsFound > 0; progress = [this.shellsFound, 3]; break;
      case 'kite': done = this.kiteHelped; met = this.kiteMet || this.inv.has('kite'); break;
      case 'nest': done = this.nestHelped; met = this.nestMet || this.tuftsFound > 0; progress = [this.tuftsFound, 3]; break;
      case 'chart': done = this.chartHelped; met = this.owlMet || this.inv.has('chart'); break;
      case 'scarf': done = this.scarfHelped; met = this.puffinWinterMet || this.woolFound > 0; progress = [this.woolFound, 3]; break;
      case 'snowkits': done = this.foxHelped; met = this.foxMet || this.kitsFound > 0; progress = [this.kitsFound, 3]; break;
      case 'lingon': done = this.lingonHelped; met = this.ptarmiganMet || this.lingonFound > 0; progress = [this.lingonFound, 3]; break;
    }
    const at = LEVELS.findIndex((l) => l.id === d.chapter);
    const state = done ? 'done' : at < this.chapterIndex ? 'missed' : met && at === this.chapterIndex ? 'active' : 'locked';
    return { state, progress };
  }

  private sideQuest(id: string, text: string): Quest {
    const d = SIDE.find((x) => x.id === id)!;
    const st = this.sideStatus(d);
    const done = st.state === 'done';
    return { id: 's:' + id, kind: 'side', optional: true, text, title: tr(...d.title), icon: this.S[d.giver].portrait, done, progress: done ? undefined : st.progress };
  }

  /** Everything the journal shows. */
  /** This chapter's stickers so far: paper stars found here and side quests finished here. */
  pageNow(): Page {
    const L = this.level;
    if (!L) return { stars: 0, sides: [] };
    return {
      stars: starsIn(L.def) - L.stars.size,
      sides: SIDE.filter((d) => d.chapter === L.def.id && this.sideStatus(d).state === 'done').map((d) => d.id),
    };
  }

  journal(): Journal {
    const cur = this.chapterIndex;
    const chapters = LEVELS.slice(0, cur + 1).map((def, i) => ({
      title: tr(def.title, def.titleRu),
      state: (i < cur ? 'done' : 'current') as 'done' | 'current',
      summary: tr(...SUMMARY[def.id]),
      steps: i === cur && this.level ? this.questList(this.level).filter((q) => q.kind === 'main') : [],
    }));
    const side = SIDE.filter((d) => LEVELS.findIndex((l) => l.id === d.chapter) <= cur).map((d): JournalSide => {
      const st = this.sideStatus(d);
      const def = LEVELS.find((l) => l.id === d.chapter)!;
      return {
        id: d.id, title: tr(...d.title), desc: tr(...d.desc), reward: tr(...d.reward), icon: this.S[d.giver].portrait,
        chapter: tr(def.title, def.titleRu), state: st.state, progress: st.progress,
      };
    });
    // the scrapbook: what's pasted in from before, plus what this game has done so far
    const saved = loadScrapbook();
    const now = this.pageNow();
    const book = LEVELS.map((def, i): JournalPage => {
      const s = saved[def.id];
      const done = new Set(s?.sides ?? []);
      if (i <= cur) for (const d of SIDE) if (d.chapter === def.id && this.sideStatus(d).state === 'done') done.add(d.id);
      return {
        title: tr(def.title, def.titleRu),
        photo: s?.photo,
        stars: [Math.max(s?.stars ?? 0, i === cur ? now.stars : 0), starsIn(def)],
        sides: SIDE.filter((d) => d.chapter === def.id).map((d) => ({ icon: this.S[d.giver].portrait, title: tr(...d.title), done: done.has(d.id) })),
        visited: !!s || i <= cur,
      };
    });
    return {
      chapters, side, book, stars: [this.stars, STAR_TOTAL],
      labels: { stars: t('stars'), locked: t('locked'), lockedHint: t('lockedHint'), stampDone: t('stampDone'), stampMissed: t('stampMissed'), bookBlank: t('bookBlank'), bookNoPhoto: t('bookNoPhoto'), playPage: t('playPage') },
    };
  }

  private get sail() {
    return this.level?.def.mode === 'sail';
  }

  private get sightRange() {
    return Math.max(1, (this.lanternCovered ? 2 : 4) - (this.gentle ? 1 : 0));
  }

  toggleLantern() {
    if (!this.inv.has('lantern') || !this.level) return;
    this.log({ l: 1 });
    this.lanternCovered = !this.lanternCovered;
    this.sound.rustle(0.4);
    this.ui.toast(this.lanternCovered
      ? tr('Lantern covered: Grimfin can only spot you up close, but glowing stars stay hidden.', 'Фонарик прикрыт: Гримфин заметит тебя только вблизи, но светящиеся звёздочки не видны.')
      : tr('Lantern uncovered: you see more, and so does Grimfin.', 'Фонарик открыт: тебе видно дальше, и Гримфину тоже.'));
    this.onLantern(this.lanternCovered);
    this.updateGaze();
    if (this.sail) this.revealAround(this.pos);
    this.refreshQuests();
    this.save();
  }

  // ---------------------------------------------------------------- cute effects

  /** A little burst of paper hearts. */
  hearts(at: THREE.Vector3, n = 7) {
    const colors = ['#f06a8a', '#f58aa6', '#ff9e7a', '#e2557a'];
    for (let i = 0; i < n; i++) {
      const color = colors[i % colors.length];
      const h = makeCutout(cachedArt('heart' + color, () => A.heart(color)), 0.18 + rand() * 0.1, 3);
      h.position.copy(at).add(new THREE.Vector3((rand() - 0.5) * 0.5, 0.5 + rand() * 0.3, 0.1));
      h.scale.setScalar(0.001);
      this.scene.add(h);
      const x0 = h.position.x, y0 = h.position.y, ph = rand() * 6;
      tween(1500 + rand() * 500, (k) => {
        h.position.y = y0 + k * 1.3;
        h.position.x = x0 + Math.sin(k * 7 + ph) * 0.12;
        h.scale.setScalar(Math.max(0.001, k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85));
      }, linear, i * 70).then(() => {
        this.scene.remove(h);
        disposeObject(h);
      });
    }
  }

  private popBubble(art: HTMLCanvasElement, at: THREE.Vector3) {
    const b = makeCutout(art, 0.5, 3);
    b.position.copy(at);
    b.scale.setScalar(0.001);
    this.scene.add(b);
    tween(300, (k) => b.scale.setScalar(Math.max(0.001, k)), easeOutBack)
      .then(() => wait(900))
      .then(() => tween(200, (k) => b.scale.setScalar(Math.max(0.001, 1 - k)), easeIn))
      .then(() => {
        this.scene.remove(b);
        disposeObject(b);
      });
  }

  private footprint(c: Cell) {
    const L = this.level!;
    if (L.def.night || L.def.mode !== 'walk' || 'o:;,'.includes(L.grid[c[1]][c[0]]) || TIDAL[L.grid[c[1]][c[0]]] || this.isIce(c)) return;
    const m = new THREE.Mesh(this.printGeo, this.printMat.clone());
    m.position.copy(toWorld(c[0], c[1], LAND_Y + 0.004));
    m.rotation.y = (rand() - 0.5) * 0.5;
    L.root.add(m);
    this.prints.push({ mesh: m, born: this.now });
    if (this.prints.length > 40) {
      const old = this.prints.shift()!;
      old.mesh.parent?.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }

  // ---------------------------------------------------------------- building

  private addPop(L: Level, delay: number, dur: number, ease: Ease, set: (k: number) => void) {
    set(0);
    L.pops.push({ delay, dur, ease, set });
  }

  /** Stand-ups fold up from flat on the page about their base. */
  private addUp(L: Level, obj: THREE.Object3D, delay: number) {
    this.addPop(L, delay, 560, easeOutBack, (k) => {
      obj.visible = k > 0.02;
      obj.rotation.x = (-Math.PI / 2) * (1 - k);
    });
  }

  private addScale(L: Level, obj: THREE.Object3D, delay: number) {
    this.addPop(L, delay, 420, easeOutBack, (k) => {
      obj.visible = k > 0.02;
      obj.scale.setScalar(Math.max(0.001, k));
    });
  }

  private stand(L: Level, art: HTMLCanvasElement, h: number, p: THREE.Vector3, delay: number, border = 7) {
    const cut = makeCutout(art, h, border);
    const pv = standee(cut);
    pv.position.copy(p);
    L.root.add(pv);
    this.addUp(L, pv, delay);
    return pv;
  }

  private actor(L: Level, id: string, art: HTMLCanvasElement, h: number, c: Cell, delay: number, idle: 'waddle' | 'bob' | null) {
    const pv = this.stand(L, art, h, toWorld(c[0], c[1], LAND_Y), delay);
    const cut = pv.userData.inner as THREE.Group;
    pv.userData.act = id;
    L.actors.set(id, pv);
    L.actorCell.set(id, c);
    L.pick.push(cut.userData.front);
    if (idle) L.idlers.push({ obj: cut, phase: rand() * 6, kind: idle });
    return pv;
  }

  /** A blocking stand-up (rock, tree, iceberg): clicking it walks you next to it. */
  private obstacle(L: Level, art: HTMLCanvasElement, h: number, c: Cell, delay: number, y = LAND_Y, idle?: 'sway' | 'float') {
    const p = toWorld(c[0], c[1], y).add(new THREE.Vector3((rand() - 0.5) * 0.12, 0, (rand() - 0.5) * 0.12));
    const pv = this.stand(L, art, h, p, delay);
    pv.userData.cell = c;
    L.pick.push((pv.userData.inner as THREE.Group).userData.front);
    if (idle) L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: idle });
    return pv;
  }

  private tent(L: Level, c: Cell, color: string, delay: number, snow?: 'day' | 'night') {
    if (snow) return this.snowHill(L, c, snow === 'night', delay);
    const w = 0.78, len = 0.6, d = 0.78;
    const theta = Math.acos(w / 2 / len);
    const mat = paperMat(color).clone();
    mat.side = THREE.DoubleSide;
    const mk = (sign: number) => {
      const geo = new THREE.PlaneGeometry(len, d);
      geo.rotateX(-Math.PI / 2);
      geo.translate((sign * len) / 2, 0, 0);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = true;
      m.position.x = -sign * (w / 2);
      return m;
    };
    const a = mk(1), b = mk(-1);
    const g = new THREE.Group();
    g.add(a, b);
    g.position.copy(toWorld(c[0], c[1], LAND_Y));
    g.userData.cell = c;
    L.root.add(g);
    L.pick.push(a, b);
    this.addPop(L, delay, 600, easeOutBack, (k) => {
      g.visible = k > 0.02;
      a.rotation.z = theta * k;
      b.rotation.z = -theta * k;
    });
  }

  /** A snow hill: two cut-paper drifts, back to front, that pop up one after another. */
  private snowHill(L: Level, c: Cell, night: boolean, delay: number) {
    const base = toWorld(c[0], c[1], LAND_Y);
    const layers: [number, number, number][] = [[-0.16, 0.05, 0.74], [0.18, -0.06, 0.5]];
    layers.forEach(([dz, dx, h], i) => {
      const pv = this.stand(L, A.snowMound(night, c[0] * 11 + c[1] * 5 + i), h, base.clone().add(new THREE.Vector3(dx, 0, dz)), delay + i * 70, 3);
      pv.userData.cell = c;
      const front = (pv.userData.inner as THREE.Group).userData.front as THREE.Mesh;
      // snow facing the reader stays bright even though the lamp only grazes it
      const m = front.material as THREE.MeshStandardMaterial;
      m.emissive.set(0xffffff);
      m.emissiveMap = m.map;
      m.emissiveIntensity = night ? 0.12 : 0.3;
      L.pick.push(front);
    });
  }

  private onStick(L: Level, art: HTMLCanvasElement, h: number, x: number, z: number, height: number, delay: number) {
    const pv = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, height, 6), paperMat('#7a5a3a'));
    stick.position.y = height / 2;
    stick.castShadow = true;
    const cut = makeCutout(art, h, 5);
    cut.position.y = height - h * 0.5;
    pv.add(stick, cut);
    pv.position.set(x, 0, z);
    L.root.add(pv);
    this.addUp(L, pv, delay);
    L.idlers.push({ obj: cut, phase: rand() * 6, kind: 'wave' });
    return pv;
  }

  private makeFloe(L: Level, c: Cell) {
    const night = L.def.night;
    const shape = new THREE.Shape();
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = 0.36 + rand() * 0.08;
      if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const floe = new THREE.Mesh(geo, paperMat(night ? '#d6e2f2' : '#f4f9fd'));
    floe.castShadow = floe.receiveShadow = true;
    floe.userData.cell = c;
    const fg = new THREE.Group();
    fg.position.copy(toWorld(c[0], c[1], 0.03));
    fg.add(floe);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.33, 28).rotateX(-Math.PI / 2), L.ringMat);
    ring.position.y = 0.095;
    ring.visible = false;
    fg.add(ring);
    L.rings.set(key(c), ring);
    L.root.add(fg);
    L.pick.push(floe);
    L.idlers.push({ obj: floe, phase: rand() * 6, kind: 'float' });
    return fg;
  }

  private makeBlock(L: Level, id: string, c: Cell) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.56, 0.74), this.iceBlockMat(c[0] + c[1]));
    m.position.y = 0.28;
    m.rotation.y = (rand() - 0.5) * 0.1;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    g.position.copy(toWorld(c[0], c[1], LAND_Y));
    g.userData.act = id;
    L.root.add(g);
    L.pick.push(m);
    L.actorCell.set(id, c);
    L.grid[c[1]][c[0]] = 'K';
    return g;
  }

  /** A paper star standing on a cell, lifted a little off whatever is there. */
  private paperStar(L: Level, c: Cell, y: number, delay: number) {
    const pv = this.stand(L, A.star(), 0.46, toWorld(c[0], c[1], y), delay, 4);
    L.stars.set(key(c), pv);
    L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'spin' });
  }

  private iceBlockMats: THREE.Material[] = [];
  /** Ice-block faces: a few painted variations, shared. */
  private iceBlockMat(n: number) {
    if (!this.iceBlockMats.length) {
      for (let i = 0; i < 3; i++) {
        const tex = canvasTex(A.iceBlockFace(i + 1));
        tex.userData.shared = true;
        const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
        m.userData.shared = true;
        this.iceBlockMats.push(m);
      }
    }
    return this.iceBlockMats[n % 3];
  }

  private thinMats = new Map<string, THREE.Material>();
  /** Thin-ice materials, one per plate shape and face, shared by every pane. */
  private thinMat(cracked: boolean, plate: number) {
    const k = `${cracked}${plate}`;
    let m = this.thinMats.get(k);
    if (!m) {
      const tex = canvasTex(A.thinIce(cracked, plate + 1));
      tex.userData.shared = true;
      m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.1, roughness: 0.25 });
      m.userData.shared = true;
      this.thinMats.set(k, m);
    }
    return m;
  }

  /** A pane of thin ice over the water. Its two faces: whole, and cracked (while you stand on it). */
  private makeThin(L: Level, c: Cell) {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    const geo = new THREE.PlaneGeometry(1.06, 1.06).rotateX(-Math.PI / 2);
    const plate = (c[0] * 3 + c[1]) % 4;
    const faces = [false, true].map((cracked) => {
      const m = new THREE.Mesh(geo, this.thinMat(cracked, plate));
      m.receiveShadow = true;
      m.userData.cell = c;
      m.visible = !cracked;
      inner.add(m);
      L.pick.push(m);
      return m;
    });
    inner.position.y = 0.055;
    inner.userData.faces = faces;
    g.add(inner);
    g.position.copy(toWorld(c[0], c[1]));
    L.root.add(g);
    L.thin.set(key(c), inner);
    return g;
  }

  /** A lift-the-flap, glued along its back edge. Lifting it swings it up and over. */
  private makeFlap(L: Level, c: Cell, egg: boolean, delay: number) {
    const id = `flap:${key(c)}`;
    const hinge = new THREE.Group();
    const geo = new THREE.PlaneGeometry(0.9, 0.78, 6, 6).rotateX(-Math.PI / 2).translate(0, 0, 0.39);
    // curl the front-right corner up off the page, so it reads as something to lift
    const gp = geo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const t = Math.max(0, (gp.getX(i) - 0.05) / 0.4 + gp.getZ(i) / 0.78 - 1.2);
      gp.setY(i, gp.getY(i) + t * t * 0.16);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: canvasTex(A.flap(c[0] * 5 + c[1])), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
    m.castShadow = m.receiveShadow = true;
    hinge.add(m);
    hinge.position.copy(toWorld(c[0], c[1], LAND_Y + 0.012)).add(new THREE.Vector3(0, 0, -0.37));
    hinge.userData.act = id;
    hinge.userData.egg = egg;
    L.root.add(hinge);
    L.pick.push(m);
    L.actors.set(id, hinge);
    L.actorCell.set(id, c);
    this.addScale(L, hinge, delay);
  }

  /**
   * Each stream runs from its source (a dam spot) through every connected stream cell. The terrain
   * already cuts the channel into the page; on top go two cut-paper layers: running water, and the
   * stony bed it hides. Their alpha maps hold how far downstream each spot is, for draining.
   */
  private makeStreams(L: Level, dams: Cell[]) {
    const PX = 40;
    const W = COLS * PX, H = ROWS * PX;
    dams.forEach((dam, si) => {
      // walk the stream outward from its source, remembering which way the water flows
      const order: { c: Cell; dir: Cell }[] = [{ c: dam, dir: [0, 1] }];
      const seen = new Map([[key(dam), 0]]);
      for (let i = 0; i < order.length; i++) {
        for (const d of DIRS) {
          const n: Cell = [order[i].c[0] + d[0], order[i].c[1] + d[1]];
          if (!this.inBounds(n) || seen.has(key(n)) || L.grid[n[1]][n[0]] !== 's') continue;
          seen.set(key(n), order.length);
          order.push({ c: n, dir: d });
        }
      }
      const seed = L.index * 31 + si * 7 + 3;
      const mask = cellMask(COLS, ROWS, (x, z) => seen.has(`${x},${z}`), PX, seed, 0.56);
      const r = mulberry(seed);
      // how far downstream each pixel is (0 at the source, 1 at the far end), with a ragged front
      const along = (x: number, y: number) => {
        const i = seen.get(`${Math.floor(x / PX)},${Math.floor(y / PX)}`);
        return i === undefined ? 1 : Math.min(1, Math.max(0, (i + 0.5) / order.length + (r() - 0.5) * 0.03));
      };
      const ramp = (flip: boolean) => {
        const c = makeCanvas(W, H);
        const g = ctx2d(c);
        const img = g.createImageData(W, H);
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const a = along(x, y), v = Math.round(255 * (flip ? 1 - a * 0.92 : 0.06 + a * 0.92));
            const j = (y * W + x) * 4;
            img.data[j] = img.data[j + 1] = img.data[j + 2] = v;
            img.data[j + 3] = 255;
          }
        }
        g.putImageData(img, 0, 0);
        return canvasTex(c);
      };
      const cut = (paint: (g: CanvasRenderingContext2D) => void) => {
        const c = makeCanvas(W, H);
        const g = ctx2d(c);
        paint(g);
        const m = makeCanvas(W, H);
        const mi = ctx2d(m).createImageData(W, H);
        for (let i = 0; i < W * H; i++) mi.data[i * 4 + 3] = mask.alpha[i];
        ctx2d(m).putImageData(mi, 0, 0);
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = g.createPattern(paperCanvas(256, seed, 246), 'repeat')!;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'destination-in';
        g.drawImage(m, 0, 0);
        return c;
      };
      // the bed: sandy card scattered with pebbles
      const bedCanvas = cut((g) => {
        g.fillStyle = '#bba783';
        g.fillRect(0, 0, W, H);
        for (const { c } of order) {
          for (let k = 0; k < 7; k++) {
            const x = (c[0] + r()) * PX, y = (c[1] + r()) * PX, rx = 3 + r() * 5;
            g.fillStyle = 'rgba(70,55,35,0.35)';
            g.beginPath();
            g.ellipse(x + 1.5, y + 2, rx, rx * 0.75, 0, 0, Math.PI * 2);
            g.fill();
            g.fillStyle = ['#a3a6a4', '#c4bfae', '#8e918c', '#b5ab95'][k % 4];
            g.beginPath();
            g.ellipse(x, y, rx, rx * 0.75, r() * 3, 0, Math.PI * 2);
            g.fill();
          }
        }
      });
      // the water: lighter than the lake, with ripple marks that move downstream frame by frame
      const strokes = order.flatMap(({ c, dir }) => [0, 1].map(() => ({ x: c[0] + 0.2 + r() * 0.6, y: c[1] + 0.2 + r() * 0.6, dir })));
      const frames = [0, 1, 2].map((f) => canvasTex(cut((g) => {
        g.fillStyle = '#7fbde0';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = 'rgba(255,255,255,0.6)';
        g.lineWidth = 2.5;
        g.lineCap = 'round';
        for (const s of strokes) {
          const [dx, dz] = s.dir, px = (dx * f) / 3, pz = (dz * f) / 3;
          const x = (s.x + px) * PX, y = (s.y + pz) * PX;
          // a soft ripple across the current, bowed downstream
          g.beginPath();
          g.moveTo(x - dz * 7 - dx * 2, y - dx * 7 - dz * 2);
          g.quadraticCurveTo(x + dx * 3, y + dz * 3, x + dz * 7 - dx * 2, y + dx * 7 - dz * 2);
          g.stroke();
        }
      })));
      const plane = new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2);
      const bed = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: canvasTex(bedCanvas), alphaMap: ramp(true), alphaTest: 1.01, roughness: 0.95 }));
      bed.position.y = 0.02;
      bed.receiveShadow = true;
      bed.visible = false;
      const water = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ map: frames[0], alphaMap: ramp(false), alphaTest: 0.02, roughness: 0.4 }));
      water.position.y = 0.028;
      water.receiveShadow = true;
      const g = new THREE.Group();
      g.add(bed, water);
      L.root.add(g);
      this.addPop(L, 950 + si * 80, 300, linear, (k) => (g.visible = k > 0.5));
      let burrow: THREE.Object3D | null = null;
      const bc = L.def.spring?.burrow;
      if (bc && seen.has(key(bc))) {
        burrow = makeFlat(A.burrow(), 0.8);
        burrow.position.copy(toWorld(bc[0], bc[1], 0.035));
        burrow.visible = false;
        g.add(burrow);
      }
      L.streams.push({ dam, cells: order.slice(1).map((o) => o.c), dry: false, water, frames, bed, burrow, v: 0 });
    });
  }

  private makeFog(L: Level) {
    const W = COLS * FOG_PX, H = ROWS * FOG_PX;
    const c = makeCanvas(W, H);
    const g = ctx2d(c);
    g.fillStyle = 'rgba(178,190,224,0.96)';
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(235,240,255,0.16)';
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) {
      const x = rand() * W, y = rand() * H, r = 20 + rand() * 50;
      g.lineWidth = 3 + rand() * 4;
      g.beginPath();
      g.arc(x, y, r, rand() * 6, rand() * 6 + 2.5);
      g.stroke();
    }
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = g.createPattern(paperCanvas(256, 77, 248), 'repeat')!;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    const tex = canvasTex(c);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
    );
    mesh.position.y = 0.55;
    mesh.renderOrder = 4;
    L.root.add(mesh);
    const mat = mesh.material as THREE.MeshBasicMaterial;
    this.addPop(L, 1600, 900, easeInOut, (k) => {
      mat.opacity = k;
      mesh.visible = k > 0.01;
    });
    L.fog = { ctx: g, tex };
    // drowsy fog clouds drifting above it all
    for (let i = 0; i < 5; i++) {
      const cloud = makeCutout(A.fogCloud(), 0.7 + rand() * 0.3, 4);
      cloud.position.set(-10 + i * 5 + rand() * 2, 0.9 + rand() * 0.5, -5 + rand() * 9);
      L.root.add(cloud);
      L.idlers.push({ obj: cloud, phase: rand() * 6, kind: 'drift' });
      this.addScale(L, cloud, 1800 + i * 120);
    }
  }

  /** Clear the vellum fog in a soft circle. */
  private reveal(c: Cell, radius: number) {
    const fog = this.level?.fog;
    if (!fog) return;
    const x = (c[0] + 0.5) * FOG_PX, y = (c[1] + 0.5) * FOG_PX, R = radius * FOG_PX;
    const g = fog.ctx;
    g.globalCompositeOperation = 'destination-out';
    const grd = g.createRadialGradient(x, y, R * 0.45, x, y, R);
    grd.addColorStop(0, 'rgba(0,0,0,1)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - R, y - R, R * 2, R * 2);
    g.globalCompositeOperation = 'source-over';
    fog.tex.needsUpdate = true;
  }

  private revealAround(c: Cell) {
    this.reveal(c, this.lanternCovered ? 1.6 : 2.7);
  }

  private build(index: number): Level {
    const def = LEVELS[index];
    const night = def.night;
    const last = def.id === 'fog';
    const root = new THREE.Group();
    this.scene.add(root);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.8, depthWrite: false });
    const L: Level = {
      index, def, root, grid: def.map.map((r) => r.split('')), start: [1, 1], pops: [], pick: [], items: new Map(),
      stars: new Map(), actors: new Map(), actorCell: new Map(), blocks: new Map(), beacons: new Map(), idlers: [],
      rings: new Map(), ringMat, shadows: [], fog: null, bigLight: null, ready: false, garland: null, cake: null,
      thin: new Map(), thick: new Map(), streams: [], ripples: [], tideSand: { bar: null, bed: null, v: 0 },
      shelter: [], gustMark: null,
      frostRing: def.frost ? frostRings(def.map, def.water) : [], ice: new Map(), lamps: new Map(), auroras: [],
    };
    // Friends you never helped don't turn up later.
    // At the party, the kits have already found the bunting out on the island in the bay.
    const withFriends = def.id === 'cove' || def.id === 'fog';
    L.grid.forEach((r, z) => r.forEach((ch, x) => {
      if (ch === 'Q' && withFriends && !this.bobbleHelped) r[x] = '.';
      if (ch === 'U' && withFriends && !this.puffinHelped) r[x] = '.';
      if ((ch === 'W' && !this.walrusHelped) || (ch === 'F' && !this.foxHelped)) {
        if (def.id === 'party') r[x] = '.';
      }
      if (ch === 'n' && this.foxHelped && DIRS.every(([dx, dz]) => def.water.includes(def.map[z + dz]?.[x + dx] ?? '~'))) r[x] = '.';
    }));

    // The board: two page halves of cut paper that fold out from the spine.
    const terrain = buildTerrain(L.grid, night, index * 101 + 5, def.water, def.season);
    terrain.halves.forEach((hinge, h) => {
      const side = h === 0 ? -1 : 1;
      root.add(hinge);
      this.addPop(L, h * 120, 900, easeInOut, (k) => (hinge.rotation.z = side * Math.PI * (1 - k)));
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false }));
    board.position.y = LAND_Y;
    board.userData.board = true;
    root.add(board);
    L.pick.push(board);

    const delayOf = (x: number, z: number) => 850 + Math.abs(x - (COLS - 1) / 2) * 55 + z * 14;
    let blockN = 0;
    for (let z = 0; z < ROWS; z++) {
      for (let x = 0; x < COLS; x++) {
        const ch = L.grid[z][x];
        const c: Cell = [x, z];
        const p = toWorld(x, z);
        const later = delayOf(x, z);
        switch (ch) {
          case '~': {
            const edge = x === 0 || z === 0 || x === COLS - 1 || z === ROWS - 1;
            if (rand() < (edge ? 0.25 : 0.3)) {
              const pv = this.stand(L, cachedArt('wave' + (night ? 1 : 0), () => A.wave(night)), 0.28, p.clone().add(new THREE.Vector3((rand() - 0.5) * 0.3, 0.012, 0.3)), later, 3);
              (pv.userData.inner.userData.front as THREE.Mesh).castShadow = false;
              L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'wave' });
            }
            break;
          }
          case 'o':
            this.addScale(L, this.makeFloe(L, c), later);
            break;
          case '%': {
            this.addScale(L, this.makeFloe(L, c), later);
            const pv = this.stand(L, A.star(), 0.46, p.clone().setY(0.14), later + 60, 4);
            L.stars.set(key(c), pv);
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'spin' });
            break;
          }
          case 'v':
            this.obstacle(L, A.seaIceberg(x * 13 + z * 7), 0.95, c, later, 0.02, 'float');
            break;
          case 'H': {
            const id = `hole:${key(c)}`;
            const ice = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.44, 20).rotateX(-Math.PI / 2), paperMat('#e8f1fa'));
            ice.position.copy(p).setY(0.04);
            ice.receiveShadow = true;
            ice.userData.act = id;
            root.add(ice);
            L.pick.push(ice);
            this.addScale(L, ice, later);
            const flag = this.stand(L, A.flag(), 0.5, p.clone().add(new THREE.Vector3(0.3, 0.03, -0.25)), later + 80, 4);
            flag.userData.act = id;
            L.pick.push((flag.userData.inner as THREE.Group).userData.front);
            L.actorCell.set(id, c);
            break;
          }
          case '#':
            this.obstacle(L, night ? A.iceberg(x * 31 + z) : A.rock(x * 17 + z, def.season === 'autumn' ? '#9c9a4e' : undefined), night ? 1.25 : 0.85, c, later);
            break;
          case 'Y':
            if (def.season === 'autumn') {
              this.obstacle(L, A.birch(x * 7 + z * 3), 1.55 + rand() * 0.3, c, later, LAND_Y, 'sway');
              break;
            }
            this.obstacle(L, A.pine(x * 7 + z * 3, def.season === 'spring' ? 'cap' : def.season === 'summer' ? 'none' : 'full'), 1.5 + rand() * 0.3, c, later, LAND_Y, 'sway');
            break;
          case '^':
            this.tent(L, c, night ? '#d3deef' : def.season === 'summer' ? '#f1dcaa' : def.season === 'autumn' ? '#b9884a' : '#ffffff', later,
              def.season === 'summer' || def.season === 'autumn' ? undefined : night ? 'night' : 'day');
            break;
          case 'I':
            this.actor(L, 'igloo', A.igloo(), 0.95, c, later, null);
            break;
          case 'K': {
            const id = `block:${blockN++}`;
            const b = this.makeBlock(L, id, c);
            L.blocks.set(id, { id, cell: c, origin: c, obj: b, goal: '' });
            this.addScale(L, b, later);
            break;
          }
          case 'A':
            this.actor(L, 'pip', this.art.pip, 0.82, c, later, 'waddle');
            break;
          case 'B':
            this.actor(L, 'pebble', this.art.pebble, 0.78, c, later, 'waddle');
            break;
          case 'U':
            this.actor(L, 'puffin', this.art.puffin, 0.78, c, later, 'waddle');
            break;
          case 'Q':
            this.actor(L, 'bobble', this.art.bobble, 0.6, c, later, 'waddle');
            break;
          case 'T': {
            const pv = this.actor(L, 'tuck', this.art.tuckSad, 0.78, c, later, 'waddle');
            const happy = makeCutout(this.art.tuck, 0.78);
            happy.visible = false;
            pv.add(happy);
            pv.userData.faces = [pv.userData.inner, happy];
            L.pick.push(happy.userData.front);
            const cage = this.stand(L, A.cage(), 0.95, toWorld(x, z, LAND_Y).add(new THREE.Vector3(0, 0, 0.24)), later + 120);
            cage.userData.act = 'tuck';
            L.pick.push((cage.userData.inner as THREE.Group).userData.front);
            L.actors.set('cage', cage);
            break;
          }
          case 'L': {
            const id = `beacon:${key(c)}`;
            const pv = this.actor(L, id, A.lighthouse(false), 1.35, c, later, null);
            const awake = makeCutout(A.lighthouse(true), 1.35);
            awake.visible = false;
            pv.add(awake);
            pv.userData.faces = [pv.userData.inner, awake];
            L.pick.push(awake.userData.front);
            const light = new THREE.PointLight(0xffd27a, 0, 0, 1.6);
            light.position.set(0, 1.15, 0.3);
            pv.add(light);
            L.beacons.set(id, { cell: c, pv, lit: false, light });
            break;
          }
          case 'g': {
            const gate = this.obstacle(L, A.cage(), 0.9, c, later, 0.02);
            L.actors.set('gate', gate);
            break;
          }
          case 'G': {
            const deck = new THREE.Mesh(tileGeometry(0.98, 0.06, 0.9), new THREE.MeshStandardMaterial({ map: canvasTex(A.planks()), roughness: 0.85 }));
            deck.position.copy(p).setY(0.03);
            deck.castShadow = deck.receiveShadow = true;
            root.add(deck);
            this.addScale(L, deck, later);
            this.stand(L, A.flag(), 0.7, p.clone().add(new THREE.Vector3(0.36, 0.06, -0.34)), later + 60, 4);
            break;
          }
          case 'E':
            this.actor(L, 'boat', A.boat(), 0.62, c, later, null);
            break;
          case 'S':
          case 'b': {
            const boat = ch === 'S';
            const pv = this.stand(L, boat ? A.boat() : A.ball(), boat ? 0.5 : 0.34, p.clone().setY(LAND_Y), later);
            L.items.set(key(c), boat ? { id: 'boat', name: tr('the paper boat', 'бумажный кораблик'), obj: pv } : { id: 'ball', name: tr("Bobble's ball", 'мячик Бобла'), obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'bob' });
            break;
          }
          case 'c': {
            const pv = this.stand(L, A.crate(), 0.42, p.clone().setY(0.02), later, 4);
            L.items.set(key(c), { id: 'crate', name: 'a crate of fish', obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'float' });
            break;
          }
          case '*': {
            const pv = this.stand(L, A.star(), 0.46, p.clone().setY(def.mode === 'sail' ? 0.06 : LAND_Y + 0.03), later, 4);
            L.stars.set(key(c), pv);
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'spin' });
            break;
          }
          case 'D': {
            const deck = new THREE.Mesh(tileGeometry(0.98, 0.06, 0.8), new THREE.MeshStandardMaterial({ map: canvasTex(A.planks()), roughness: 0.85 }));
            deck.position.copy(p).setY(0.05);
            deck.castShadow = deck.receiveShadow = true;
            root.add(deck);
            this.addScale(L, deck, later);
            this.stand(L, A.post(), 0.55, p.clone().add(new THREE.Vector3(0.36, 0.08, -0.32)), later + 60);
            break;
          }
          case '+': {
            const pv = this.stand(L, A.star(), 0.46, p.clone().setY(LAND_Y + 0.04), later, 4);
            L.stars.set(key(c), pv);
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'spin' });
            break;
          }
          case 'e': {
            const pv = this.stand(L, A.spectacles(), 0.26, p.clone().setY(LAND_Y + 0.02), later, 4);
            L.items.set(key(c), { id: 'specs', name: tr("Grandpa Walrus's spectacles", 'очки Дедушки Моржа'), obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'spin' });
            break;
          }
          case 'n': {
            const pv = this.stand(L, A.bunting(), 0.34, p.clone().setY(LAND_Y), later, 4);
            L.items.set(key(c), { id: 'bunting', name: tr('a piece of party bunting', 'кусочек праздничных флажков'), obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'bob' });
            break;
          }
          case 'W': {
            const glasses = this.walrusHelped;
            const pv = this.actor(L, 'walrus', glasses ? this.art.walrusSpecs : this.art.walrus, 0.95, c, later, 'waddle');
            const other = makeCutout(glasses ? this.art.walrus : this.art.walrusSpecs, 0.95);
            other.visible = false;
            pv.add(other);
            pv.userData.faces = glasses ? [other, pv.userData.inner] : [pv.userData.inner, other];
            L.pick.push(other.userData.front);
            break;
          }
          case 'F':
            this.actor(L, 'fox', this.art.fox, 0.78, c, later, 'waddle');
            break;
          case 'k': {
            const id = `kit:${key(c)}`;
            const pv = this.actor(L, id, A.hidingTail(), 0.5, c, later, null);
            const kit = makeCutout(this.art.kit, 0.5);
            kit.visible = false;
            pv.add(kit);
            pv.userData.faces = [pv.userData.inner, kit];
            L.pick.push(kit.userData.front);
            break;
          }
          case 't':
            this.actor(L, 'tuck', this.art.tuck, 0.78, c, later, 'waddle');
            break;
          case 'r': {
            const id = `bush:${key(c)}`;
            const pv = this.actor(L, id, A.berryBush(true), 0.6, c, later, null);
            const bare = makeCutout(A.berryBush(false), 0.6);
            bare.visible = false;
            pv.add(bare);
            pv.userData.faces = [pv.userData.inner, bare];
            L.pick.push(bare.userData.front);
            break;
          }
          case 'm':
            this.actor(L, `snowman:${key(c)}`, A.snowman(), 0.95, c, later, null);
            break;
          case 'X':
            // winter's gate is an arch of bunting; everywhere else a flag marks the way on
            if (def.winter) this.stand(L, cachedArt('gate', A.garland), 0.95, p.clone().setY(LAND_Y), later, 4);
            else this.stand(L, A.flag(), 0.7, p.clone().add(new THREE.Vector3(0.3, LAND_Y, -0.3)), later, 4);
            break;
          case '|': {
            const id = `bell:${key(c)}`;
            const pv = this.actor(L, id, A.bellPost(false), 1.25, c, later, null);
            const on = makeCutout(A.bellPost(true), 1.25);
            on.visible = false;
            pv.add(on);
            pv.userData.faces = [pv.userData.inner, on];
            L.pick.push(on.userData.front);
            const light = new THREE.PointLight(0xffc070, 0, 0, 1.6);
            light.position.set(0.3, 0.95, 0.25);
            pv.add(light);
            L.lamps.set(id, { cell: c, pv, lit: false, light });
            break;
          }
          case '0': {
            const color = A.WINTER[(x + z) % 3];
            const pv = this.stand(L, cachedArt('wool' + color, () => A.yarn(color)), 0.3, p.clone().setY(LAND_Y), later, 4);
            L.items.set(key(c), { id: 'wool', name: tr('a ball of wool', 'клубок шерсти'), obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'bob' });
            break;
          }
          case 'P':
            L.start = c;
            break;
          case ':':
          case ';':
            this.addScale(L, this.makeThin(L, c), later);
            if (ch === ';') this.paperStar(L, c, 0.12, later + 60);
            break;
          case 'z':
          case 'Z': {
            const g = new THREE.Group();
            const m = makeFlat(cachedArt('thick' + ((x + z) % 3), () => A.thickIce((x + z) % 3 + 1)), 1.08);
            m.position.y = 0.13;
            m.castShadow = true;
            m.userData.cell = c;
            // a slab of blue card under the plate, so its cut edge shows how thick it is
            const slab = new THREE.Mesh(tileGeometry(0.94, 0.11, 0.94), paperMat('#8fb6d6'));
            slab.position.y = 0.065;
            slab.castShadow = slab.receiveShadow = true;
            g.add(m, slab);
            g.position.copy(p);
            root.add(g);
            L.pick.push(m);
            L.thick.set(key(c), g);
            this.addScale(L, g, later);
            if (ch === 'Z') this.paperStar(L, c, 0.16, later + 60);
            break;
          }
          case 'M':
            this.actor(L, 'eider', this.art.eider, 0.72, c, later, null);
            break;
          case 'h':
            this.actor(L, 'hare', this.art.hare, 0.8, c, later, 'waddle');
            break;
          case 'f':
          case 'q':
            this.makeFlap(L, c, ch === 'q', later);
            break;
          case 'C': {
            const pv = this.actor(L, 'castle', A.sandcastle('built'), 1.05, c, later, null);
            const flat = makeCutout(A.sandcastle('flat'), 1.05);
            flat.visible = false;
            pv.add(flat);
            pv.userData.faces = [pv.userData.inner, flat];
            L.pick.push(flat.userData.front);
            break;
          }
          case 'x':
            this.actor(L, 'crab', this.art.crab, 0.42, c, later, 'waddle');
            break;
          case 'y': {
            // the windsock pops up on the page and swings to show the next gust
            const pv = this.obstacle(L, A.windsock(), 1.25, c, later);
            L.actors.set('windsock', pv);
            break;
          }
          case '-': {
            // one plank footbridge over the whole gully, with a post at each end
            if (L.grid[z][x - 1] === '-') break;
            let n = 1;
            while (L.grid[z][x + n] === '-') n++;
            const tex = canvasTex(A.planks());
            tex.wrapS = THREE.RepeatWrapping;
            tex.repeat.set(n, 1);
            const deck = new THREE.Mesh(tileGeometry(n + 0.3, 0.06, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }));
            deck.position.copy(toWorld(x + (n - 1) / 2, z, LAND_Y));
            deck.castShadow = deck.receiveShadow = true;
            root.add(deck);
            this.addScale(L, deck, later);
            for (const end of [x - 0.62, x + n - 0.38]) this.stand(L, A.post(), 0.5, toWorld(end, z, LAND_Y).add(new THREE.Vector3(0, 0, -0.3)), later + 60);
            break;
          }
          case 'a':
          case 'R': {
            const [art, h, id, name] = ch === 'a' ? [A.kite(), 0.5, 'kite', tr("Tuck's kite", 'змей Тука')] : [cachedArt('lingon', A.lingonberry), 0.32, 'lingon', tr('a sprig of lingonberries', 'веточка брусники')];
            const pv = this.stand(L, art, h, p.clone().setY(LAND_Y), later, 4);
            L.items.set(key(c), { id, name, obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: ch === 'a' ? 'sway' : 'bob' });
            break;
          }
          case 'N':
            this.actor(L, 'fluff', this.art.fluff, 0.36, c, later, 'waddle');
            break;
          case 'V':
            this.actor(L, 'goose', this.art.goose, 0.95, c, later, 'waddle');
            break;
          case '&': {
            // the rest of the flock, gathered on the headland ready to fly south
            const f = this.obstacle(L, this.art.goose, 0.78 + rand() * 0.1, c, later);
            if (x % 2) (f.userData.inner as THREE.Group).scale.x = -1;
            L.idlers.push({ obj: f.userData.inner, phase: rand() * 6, kind: 'waddle' });
            f.userData.act = `flock:${key(c)}`;
            L.actors.set(f.userData.act, f);
            L.actorCell.set(f.userData.act, c);
            break;
          }
          case 'j':
            this.actor(L, 'ptarmigan', this.art.ptarmigan, 0.64, c, later, 'waddle');
            break;
          case '$':
          case ')': {
            // new ice, hidden until the frost reaches it, and the dashed lace that shows it's next
            const plate = makeFlat(cachedArt('frost' + ((x * 7 + z * 3) % 5), () => A.frostPlate((x * 7 + z * 3) % 5)), 1.6);
            plate.position.copy(p).setY(0.035 + ((x + z) % 2) * 0.004);
            plate.rotation.y = ((x + z) % 4) * (Math.PI / 2);
            const pg = new THREE.Group();
            pg.add(plate);
            pg.visible = false;
            const outline = makeFlat(cachedArt('frostLine' + (x % 3), () => A.frostPlate(x % 3, true)), 1.0);
            outline.position.copy(p).setY(0.03);
            outline.visible = false;
            root.add(pg, outline);
            L.ice.set(key(c), { cell: c, ch, plate: pg, outline, frozen: false });
            break;
          }
          case '!': {
            const id = `lamp:${key(c)}`;
            const pv = this.actor(L, id, A.lampPost(false), 1.15, c, later, null);
            const on = makeCutout(A.lampPost(true), 1.15);
            on.visible = false;
            pv.add(on);
            pv.userData.faces = [pv.userData.inner, on];
            L.pick.push(on.userData.front);
            const light = new THREE.PointLight(0xffc070, 0, 0, 1.6);
            light.position.set(0, 0.95, 0.25);
            pv.add(light);
            L.lamps.set(id, { cell: c, pv, lit: false, light });
            break;
          }
          case '@':
            this.actor(L, 'owl', this.art.owl, 0.95, c, later, null);
            break;
          case ']':
            this.actor(L, 'lemming', this.art.lemming, 0.6, c, later, 'waddle');
            break;
          case '{':
          case '[': {
            const [art, h, id, name] = ch === '{' ? [cachedArt('tuft', A.cottonGrass), 0.42, 'tuft', tr('a tuft of cotton grass', 'пучок пушицы')] : [A.starChart(), 0.36, 'chart', tr("the owl's star chart", 'звёздная карта совы')];
            const pv = this.stand(L, art, h, p.clone().setY(LAND_Y), later, 4);
            L.items.set(key(c), { id, name, obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: ch === '{' ? 'sway' : 'bob' });
            break;
          }
          case 'J':
          case 'O':
          case 'l':
          case 'i': {
            const [art, h, id, name] = ch === 'J' ? [A.bucket2(), 0.42, 'bucket', tr('the bucket', 'ведёрко')]
              : ch === 'O' ? [A.whelk(), 0.36, 'whelk', tr('a big whelk shell', 'большая раковина трубача')]
                : [cachedArt('shell', A.shell), 0.24, 'shell', tr('a pretty shell', 'красивая ракушка')];
            const pv = this.stand(L, art, h, p.clone().setY(LAND_Y), later, 4);
            L.items.set(key(c), { id, name, obj: pv });
            L.idlers.push({ obj: pv.userData.inner, phase: rand() * 6, kind: 'bob' });
            break;
          }
          case 'd':
          case 'p':
            this.paperStar(L, c, LAND_Y + 0.02, later);
            break;
        }
        // summer: shells and starfish printed on the sand
        if (def.season === 'summer' && ch === '.' && rand() < 0.07) {
          const deco = makeFlat(rand() < 0.5 ? cachedArt('star' + (x % 2), () => A.starfish(x % 2 ? '#ef8a5a' : '#e9b04a')) : cachedArt('shellf', () => A.shell('#f6d9c8')), 0.26);
          deco.position.copy(p).add(new THREE.Vector3((rand() - 0.5) * 0.5, LAND_Y + 0.004, (rand() - 0.5) * 0.5));
          deco.rotation.y = rand() * 6;
          const dg = new THREE.Group();
          dg.add(deco);
          root.add(dg);
          this.addScale(L, dg, later + 150);
        }
        // autumn: fairy-tale mushrooms and heaps of fallen leaves
        if (def.season === 'autumn' && ch === '.' && rand() < 0.09) {
          const art = rand() < 0.45 ? cachedArt('mush' + (x % 3), () => A.mushroom(x % 3)) : cachedArt('pile' + (z % 3), () => A.leafPile(z % 3 + 4));
          this.stand(L, art, art.width > 150 ? 0.3 : 0.24, p.clone().add(new THREE.Vector3((rand() - 0.5) * 0.6, LAND_Y, 0.26 + rand() * 0.1)), later + 200, 3);
        }
        // spring: the first flowers, popping up here and there in the grass
        if (def.season === 'spring' && ch === '.' && rand() < 0.1) {
          const colors = ['#e58fb0', '#f4f1ea', '#9a7bd0', '#f2b441'];
          const f = this.stand(L, A.flower(pick(colors), x * 7 + z), 0.36, p.clone().add(new THREE.Vector3((rand() - 0.5) * 0.6, LAND_Y, 0.28 + rand() * 0.1)), later + 200, 3);
          L.idlers.push({ obj: f.userData.inner, phase: rand() * 6, kind: 'sway' });
        }
      }
    }

    // Each ice block is there to reach whichever item it is nearest to.
    for (const b of L.blocks.values()) {
      let best = Infinity;
      for (const [k, it] of L.items) {
        const [ix, iz] = k.split(',').map(Number);
        const d = manhattan([ix, iz], b.cell);
        if (d < best) {
          best = d;
          b.goal = it.id;
        }
      }
    }

    if (def.dams) this.makeStreams(L, def.dams);
    if (def.tide) this.makeTideSand(L);
    if (def.wind) this.makeShelter(L);
    if (def.spring || def.tide || def.wind || def.frost || def.winter) {
      const g = def.spring?.grim ?? def.tide?.cove ?? def.wind?.grim ?? def.frost?.grim ?? def.winter!.grim;
      const pv = this.actor(L, 'grim', this.art.orca, 1.0, g, 1300, null);
      pv.position.y = 0;
      (pv.userData.inner as THREE.Group).position.y = SURFACE;
      L.idlers.push({ obj: pv, phase: 0, kind: 'float' });
      for (let i = 0; i < 2; i++) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.56, 40).rotateX(-Math.PI / 2).scale(1.5, 1, 0.7),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
        ring.position.y = 0.03;
        ring.userData.phase = i / 2;
        root.add(ring);
        L.ripples.push(ring);
      }
    }

    // scenery flats along the back edge of the spread
    if (!night) {
      this.stand(L, A.ridgeBack(5), 2.6, new THREE.Vector3(-6, 0, BACK_Z - 0.15), 1300, 5);
      this.stand(L, A.ridgeBack(11), 2.9, new THREE.Vector3(6.2, 0, BACK_Z - 0.15), 1380, 5);
      this.stand(L, A.ridgeFront(9), 1.7, new THREE.Vector3(-5, 0, BACK_Z + 0.05), 1450, 5);
      this.stand(L, A.ridgeFront(14), 1.6, new THREE.Vector3(5.6, 0, BACK_Z + 0.05), 1520, 5);
      if (!def.winter) this.onStick(L, A.sun(), 1.4, -9.5, BACK_Z + 0.3, 3.4, 1600);
      this.onStick(L, A.cloud(), 0.7, -2.5, BACK_Z + 0.25, 3.2, 1660);
      this.onStick(L, A.cloud(), 0.6, 3.5, BACK_Z + 0.2, 3.7, 1720);
      this.onStick(L, A.cloud(), 0.5, 9.5, BACK_Z + 0.25, 3.0, 1780);
    } else {
      const cliff = this.stand(L, A.cliffWide(), 3.8, new THREE.Vector3(6.3, 0, BACK_Z - 0.1), 1300, 5);
      if (def.frost) {
        // the northern lights: glowing tissue curtains hung high behind the page
        ([[-6.5, 4.2, 0], [1.5, 4.8, 1], [8.5, 4.4, 2]] as const).forEach(([ax, ay, i]) => {
          const tex = canvasTex(A.aurora(i + 1));
          const m = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 4.4), new THREE.MeshBasicMaterial({
            map: tex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
          }));
          m.position.set(ax, ay, BACK_Z - 0.6 - i * 0.15);
          m.userData.phase = i * 2.1;
          root.add(m);
          L.auroras.push(m);
        });
      }
      this.onStick(L, A.moon(), 1.3, -8.6, BACK_Z + 0.3, 3.5, 1450);
      const stars: [number, number, number][] = [[-10.5, 2.4, 0.3], [-6.2, 3.8, 0.34], [-3.8, 2.9, 0.26], [-1.2, 3.6, 0.32], [1.2, 2.6, 0.24]];
      stars.forEach(([sx, sy, sh], i) => this.onStick(L, A.star(), sh, sx, BACK_Z + 0.2, sy, 1500 + i * 70));
      if (last) {
        // the great harbour lighthouse on the cliff, dark until the very end
        const big = this.stand(L, A.lighthouse(false), 3.2, new THREE.Vector3(10.2, 0, BACK_Z + 0.2), 1400, 6);
        const bigAwake = makeCutout(A.lighthouse(true), 3.2, 6);
        bigAwake.visible = false;
        big.add(bigAwake);
        big.userData.faces = [big.userData.inner, bigAwake];
        L.actors.set('bigLighthouse', big);
        L.bigLight = new THREE.PointLight(0xffd27a, 0, 0, 1.4);
        L.bigLight.position.set(0, 2.7, 0.6);
        big.add(L.bigLight);
        // The shadow army: everyone you helped stands behind you in the finale.
        const army = [this.art.pip, this.art.hero, this.art.tuck, this.art.pebble];
        if (this.puffinHelped) army.push(this.art.puffin);
        if (this.bobbleHelped) army.push(this.art.bobble);
        if (this.walrusHelped) army.push(this.art.walrusSpecs);
        if (this.foxHelped) army.push(this.art.fox);
        const span = army.length > 6 ? 8.6 : 6.6;
        army.forEach((art, i) => {
          const sil = A.silhouette(art);
          const h = art === this.art.bobble ? 1.9 : art === this.art.walrusSpecs ? 2.4 : 2.7, w = (h * sil.width) / sil.height;
          const geo = new THREE.PlaneGeometry(w, h);
          geo.translate(0, h / 2, 0);
          const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: canvasTex(sil), transparent: true, opacity: 0.62, depthWrite: false }));
          const g = new THREE.Group();
          g.add(m);
          g.position.set(-span / 2 - 0.6 + (span * i) / (army.length - 1), 0.35, 0.05);
          g.scale.setScalar(0.001);
          cliff.add(g);
          L.shadows.push(g);
        });
      }
    }
    // The glacier: Pip and Pebble wave from the far side. The party: kits, garland and cake.
    if (def.id === 'glacier' && def.dockFriends) {
      const [a, b] = def.dockFriends;
      this.actor(L, 'pip', this.art.pip, 0.82, a, 1200, 'waddle');
      this.actor(L, 'pebble', this.art.pebble, 0.78, b, 1260, 'waddle');
      L.grid[a[1]][a[0]] = 'A';
      L.grid[b[1]][b[0]] = 'B';
    }
    if (def.party) {
      const fox = L.actorCell.get('fox');
      if (fox) {
        [[1, 0], [0, 1], [-1, 1]].forEach(([dx, dz], i) => {
          const kc: Cell = [fox[0] + dx, fox[1] + dz];
          if (L.grid[kc[1]][kc[0]] !== '.') return;
          this.actor(L, `kitp:${i}`, this.art.kit, 0.48, kc, 1300 + i * 60, 'waddle');
          L.grid[kc[1]][kc[0]] = 'j';
        });
      }
      const gp = toWorld(def.party.garland[0], def.party.garland[1], LAND_Y);
      L.garland = standee(makeCutout(A.garland(), 1.6, 6));
      L.garland.position.copy(gp);
      L.garland.visible = false;
      root.add(L.garland);
      if (this.cakeDone) L.cake = this.placeCake(L);
    }
    if (def.orca || def.party) {
      const orca = standee(makeCutout(this.art.orca, 1.0));
      (orca.userData.inner as THREE.Group).position.y = DEEP;
      orca.visible = false;
      root.add(orca);
      L.actors.set('orca', orca);
    }
    if (def.mode === 'sail') this.makeFog(L);
    if (def.winter) this.buildWinter(L);
    return L;
  }

  /** Winter: Pip, Pebble and Tuck in a line behind you, the whiteout, the ringing notes and the festival light. */
  private buildWinter(L: Level) {
    const W = L.def.winter!;
    this.line = ([[this.art.pip, 0.82], [this.art.pebble, 0.78], [this.art.tuck, 0.78]] as const).map(([art, h], i) => {
      const f = standee(makeCutout(art, h));
      f.position.copy(toWorld(W.line[i][0], W.line[i][1], LAND_Y));
      L.root.add(f);
      this.addUp(L, f, 1150 + i * 60);
      L.idlers.push({ obj: f.userData.inner, phase: i * 2, kind: 'waddle' });
      return f;
    });
    this.trail = W.line.map((c): Cell => [...c]);
    // the whiteout: a sheet of driving snow just above the figures, with a hole where you can see
    const Wd = COLS * FOG_PX, H = ROWS * FOG_PX;
    const base = makeCanvas(Wd, H);
    const b = ctx2d(base);
    // bluer than it looks: the warm paper grade turns it to snow-white
    b.fillStyle = 'rgba(196,216,246,0.97)';
    b.fillRect(0, 0, Wd, H);
    b.lineCap = 'round';
    for (let i = 0; i < 160; i++) {
      // slanting swirls of blown snow, some white and some in soft blue shadow
      const x = rand() * Wd, y = rand() * H, len = 40 + rand() * 90;
      b.strokeStyle = i % 3 ? 'rgba(255,255,255,0.7)' : 'rgba(150,180,220,0.22)';
      b.lineWidth = 2 + rand() * 5;
      b.beginPath();
      b.moveTo(x, y);
      b.quadraticCurveTo(x + len * 0.6, y - 10 - rand() * 14, x + len, y + 8);
      b.stroke();
    }
    const c = makeCanvas(Wd, H);
    const tex = canvasTex(c);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
    );
    mesh.position.y = WHITE_Y;
    mesh.renderOrder = 4;
    mesh.visible = false;
    L.root.add(mesh);
    // streaks of blown snow racing across it, in front of everything, even where you can see
    const sc = makeCanvas(256, 256);
    const sg = ctx2d(sc);
    sg.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = rand() * 256, y = rand() * 256, len = 30 + rand() * 60;
      sg.strokeStyle = `rgba(255,255,255,${0.35 + rand() * 0.5})`;
      sg.lineWidth = 1.5 + rand() * 2.5;
      for (const ox of [-256, 0]) {
        sg.beginPath();
        sg.moveTo(x + ox, y);
        sg.lineTo(x + ox + len, y + len * 0.18);
        sg.stroke();
      }
    }
    const stex = canvasTex(sc, true);
    stex.repeat.set(5, 3);
    const streaks = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: stex, transparent: true, depthWrite: false, opacity: 0 }),
    );
    streaks.renderOrder = 5;
    mesh.add(streaks);
    streaks.position.y = 0.35;
    this.white = { ctx: ctx2d(c), base, tex, mesh, streaks };
    this.drawWhiteout(L.start, L);
    // a note above each bell that rings out over the snow (only the next one to ring shows)
    this.bellNotes = [...L.lamps.values()].sort((a, b2) => a.cell[0] - b2.cell[0]).map((bell) => {
      const n = makeCutout(cachedArt('note', A.bellNote), 0.55, 4);
      const front = n.userData.front as THREE.Mesh;
      front.renderOrder = 7;
      n.position.copy(bell.pv.position).add(new THREE.Vector3(0.3, 1.45, 0));
      n.visible = false;
      n.userData.bell = bell;
      L.root.add(n);
      return n;
    });
    // the festival's warm glow, dark until the very end (made now so the lights never change in number)
    L.bigLight = new THREE.PointLight(0xffc98a, 0, 0, 1.4);
    L.bigLight.position.copy(toWorld(W.tree[0], W.tree[1] + 1.5, 2.4));
    L.root.add(L.bigLight);
  }

  /** The bells in the order you meet them along the path. */
  private get bells() {
    return [...this.level!.lamps.entries()].sort((a, b) => a[1].cell[0] - b[1].cell[0]);
  }

  /** Redraw the whiteout with clear holes where you are and round every lit bell. */
  private drawWhiteout(at: Cell, L = this.level!) {
    const w = this.white;
    if (!w) return;
    const g = w.ctx;
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.drawImage(w.base, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    const hole = (c: Cell, radius: number) => {
      const x = (c[0] + 0.5) * FOG_PX, y = (c[1] + 0.5 + WHITE_SHIFT) * FOG_PX, R = radius * FOG_PX;
      const grd = g.createRadialGradient(x, y, R * 0.4, x, y, R);
      grd.addColorStop(0, 'rgba(0,0,0,1)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    };
    hole(at, this.gentle ? 3.2 : 2.5);
    for (const l of L.lamps.values()) if (l.lit) hole(l.cell, 2.2);
    g.globalCompositeOperation = 'source-over';
    w.tex.needsUpdate = true;
  }

  /** Put Pip, Pebble and Tuck on the squares behind you, straight away. */
  private placeLine() {
    this.line.forEach((f, i) => {
      const c = this.trail[i];
      if (c) f.position.copy(toWorld(c[0], c[1], this.cellY(c)));
    });
  }

  private unfold(L: Level) {
    let end = 0;
    const beats = new Set<number>();
    for (const p of L.pops) {
      tween(p.dur, p.set, p.ease, p.delay);
      end = Math.max(end, p.delay + p.dur);
      beats.add(Math.round((p.delay + p.dur * 0.6) / 160));
    }
    for (const b of beats) wait(b * 160).then(() => this.sound.fold(0.4));
    this.sound.pageTurn();
    return wait(end + 60);
  }

  private fold(L: Level) {
    const maxD = Math.max(...L.pops.map((p) => p.delay));
    let end = 0;
    const beats = new Set<number>();
    for (const p of L.pops) {
      const d = (maxD - p.delay) * 0.4;
      tween(p.dur * 0.6, (k) => p.set(1 - k), easeIn, d);
      end = Math.max(end, d + p.dur * 0.6);
      beats.add(Math.round((d + p.dur * 0.6) / 200));
    }
    for (const b of beats) wait(b * 200).then(() => this.sound.fold(0.35));
    return wait(end + 60);
  }

  // ---------------------------------------------------------------- chapters

  /** `resume`: carry on from a save partway through the chapter, with Gentle mode as now chosen. */
  async playChapter(i: number, resume?: { mid: Mid; gentle: boolean }) {
    if (this.level) {
      this.scene.remove(this.level.root);
      disposeObject(this.level.root);
    }
    this.camWide = true;
    this.dawn = 0;
    this.auroraGlow = 0;
    const L = this.build(i);
    this.level = L;
    this.pos = [...L.start];
    this.checkpoint = null;
    this.history = [];
    this.prints = [];
    this.broken = new Set();
    this.iceEntry = null;
    this.tideTurn = L.def.tide?.start ?? 0;
    this.safeCell = [...L.start];
    this.gustIn = GUST_EVERY;
    this.gusts = L.def.wind?.start ?? 0;
    this.nudged = false;
    this.frostTurn = 0;
    this.bellsRung = 0;
    this.focusAt = null;
    if (L.def.frost || L.def.winter) {
      if (L.def.frost) this.applyFrost(true);
      // a little lantern to see by in the night or the snow (it lights the way; the posts are for the frost)
      const lamp = makeCutout(A.lantern(), 0.32, 5);
      lamp.position.set(0.3, 0.22, 0.05);
      this.facing.add(lamp);
      this.frostLantern = lamp;
    }
    const sail = L.def.mode === 'sail';
    this.boatRig.visible = sail;
    this.facing.position.y = sail ? 0.12 : 0;
    this.player.position.copy(toWorld(L.start[0], L.start[1], this.cellY(L.start)));
    this.player.visible = true;
    this.addUp(L, this.player, 1100);
    if (sail && this.bobbleHelped) {
      const f = standee(makeCutout(this.art.bobble, 0.42, 5));
      f.position.copy(toWorld(L.start[0] - 1, L.start[1], 0.02));
      L.root.add(f);
      this.addUp(L, f, 1150);
      this.follower = f;
    } else {
      this.follower = null;
    }
    this.ui.banner(tr(L.def.title, L.def.titleRu));
    this.ui.setQuests([]);
    await this.unfold(L);
    L.ready = true;
    this.camWide = false;
    this.moves = [];
    this.catches = 0;
    this.ui.answers = [];
    const done = new Promise<void>((r) => (this.finish = () => {
      this.finish = null;
      r();
    }));
    // Continuing a save: everything since the chapter began happens again, instantly and silently.
    if (resume) {
      this.replaying = true;
      this.replayMuted = this.sound.muted;
      this.replayMoves = resume.mid.moves;
      this.ui.replay = [...resume.mid.answers];
      this.ui.onReplayDone = () => this.endReplay();
      this.sound.setMuted(true);
      setFast(true);
    }
    await wait(700);
    const intro: Record<ChapterId, () => Promise<void>> = {
      shore: () => this.introOne(),
      glacier: () => this.introGlacier(),
      cove: () => this.introTwo(),
      fog: () => this.introThree(),
      party: () => this.introParty(),
      spring: () => this.introSpring(),
      summer: () => this.introSummer(),
      autumn: () => this.introAutumn(),
      frost: () => this.introFrost(),
      winter: () => this.introWinter(),
    };
    await intro[L.def.id]();
    this.keep();
    this.busy = false;
    if (resume) {
      try {
        await this.replay(resume.mid.moves);
      } finally {
        this.endReplay();
      }
      if (resume.gentle !== this.gentle) this.setGentle(resume.gentle);
    }
    this.refreshQuests();
    await done;
    this.busy = true;
    this.marker.visible = false;
    this.hideGaze();
    this.ui.setQuests([]);
  }

  async closeChapter() {
    const L = this.level;
    if (!L) return;
    this.camWide = true;
    const orca = L.actors.get('orca');
    if (orca) orca.visible = false;
    this.hideRings();
    this.hideGaze();
    this.ui.setTide(null);
    this.ui.setWind(null);
    if (this.frostLantern) this.facing.remove(this.frostLantern);
    this.frostLantern = null;
    this.white = null;
    this.bellNotes = [];
    this.line = [];
    this.blizzard = 0;
    this.dusk = 0;
    this.focusAt = null;
    this.festPts = [];
    L.ready = false;
    await wait(500);
    await this.fold(L);
    this.player.visible = false;
    this.scene.remove(L.root);
    disposeObject(L.root);
    // Clear chapter-local collectibles so undelivered side-quest items don't leak into the next chapter's save.
    for (const id of CHAPTER_ITEMS) this.inv.delete(id);
    this.eggsFound = this.eggsHome = 0;
    this.shellsFound = this.shellsGiven = 0;
    this.lingonFound = this.lingonGiven = 0;
    this.tuftsFound = this.tuftsGiven = 0;
    this.woolFound = this.woolGiven = 0;
    this.bunting = this.berries = 0;
    this.refreshInventory();
  }

  private async introOne() {
    const { nar } = this.S;
    await this.ui.say([
      [nar, tr('Once upon a fold, on a snowy shore at the very edge of the page...', 'Давным-давно, на снежном берегу у самого краешка страницы...')],
      [nar, tr('two penguins were waiting for someone brave. Click or tap the snow to walk over and say hello.', '...два пингвина ждали кого-нибудь смелого. Нажми на снег, чтобы подойти и поздороваться.')],
    ]);
  }

  private async riseGrimfin() {
    this.initOrca();
    this.sound.growl();
    this.shake = 0.25;
    const L = this.level!;
    const at = this.orca.pos ?? L.def.orca!.lanes[0].from;
    await this.orcaRise(at);
    this.orca.pos = at;
    this.faceOrca();
    this.updateGaze();
  }

  private async introTwo() {
    const { nar, pip, pebble, bobble } = this.S;
    await this.riseGrimfin();
    const lines: Line[] = [
      [nar, tr('Night fell across the page. Out on the dark water, something with a very tall fin, and a very small spyglass, was circling.', 'На страницу опустилась ночь. В тёмной воде кружил кто-то с очень высоким плавником и очень маленькой подзорной трубой.')],
      [pebble, tr("There! Tuck is on that iceberg, all the way across. Rest on the little island halfway; Grimfin can't reach you on land.", 'Вон там! Тук на том айсберге, на другом краю. Передохни на островке посередине: на суше Гримфин тебя не достанет.')],
      [pip, tr('See the glowy squares? That is where Grimfin will look next. If he spots you, he shouts and charges next turn, so hop out of sight quick!', 'Видишь светящиеся квадратики? Туда Гримфин посмотрит в следующий ход. Если он тебя заметит, то закричит и на следующем ходу бросится в атаку, так что скорее прячься!')],
      [pebble, tr('Little icebergs block his spyglass. Hide behind them! And the red rings show where he can reach.', 'Маленькие айсберги закрывают ему обзор. Прячься за ними! А красные кольца показывают, куда он может дотянуться.')],
      [pip, touch
        ? tr('Tap the 🏮 button to cover your lantern. He can only spot you up close then, but you will miss the glowing stars.',
          'Нажми кнопку 🏮, чтобы прикрыть фонарик. Тогда он заметит тебя только вблизи, но светящихся звёздочек будет не видно.')
        : tr('Press L, or the 🏮 button, to cover your lantern. He can only spot you up close then, but you will miss the glowing stars.',
          'Нажми L или кнопку 🏮, чтобы прикрыть фонарик. Тогда он заметит тебя только вблизи, но светящихся звёздочек будет не видно.')],
      this.fish
        ? [pebble, tr(`You have ${this.fish} fish. Toss one in a fishing hole, by the little flags, and Grimfin will munch for ${FISH_TURNS} hops.`,
          `У тебя ${fishes(this.fish)}. Брось одну в лунку у флажка, и Гримфин будет жевать целых ${hops(FISH_TURNS)}.`)]
        : [pebble, tr("We haven't got any fish, so you'll have to time your hops. You can do it!", 'Рыбы у нас нет, так что придётся прыгать в нужный момент. У тебя получится!')],
    ];
    if (this.bobbleHelped) lines.push([bobble, tr("And if Grimfin gets you, I'll splash him right in the eye! Once, anyway.", 'А если Гримфин тебя поймает, я плесну ему прямо в глаз! Ну, один разок.')]);
    lines.push([nar, touch
      ? tr('Every hop you take, Grimfin swims one stroke. Tap where you stand, or the ⏳ button, to wait a turn.',
        'С каждым твоим прыжком Гримфин делает один гребок. Чтобы пропустить ход, нажми на себя или на кнопку ⏳.')
      : tr('Every hop you take, Grimfin swims one stroke. Click where you stand, press Space or the ⏳ button to wait a turn.',
        'С каждым твоим прыжком Гримфин делает один гребок. Чтобы пропустить ход, нажми на себя, на пробел или на кнопку ⏳.')]);
    await this.ui.say(lines);
  }

  private async introThree() {
    const { nar, pip, pebble, tuck, bobble } = this.S;
    this.revealAround(this.pos);
    await this.riseGrimfin();
    const lines: Line[] = [
      [nar, tr('The little paper boat slipped into a thick, sleepy fog. Somewhere ahead was home.', 'Бумажный кораблик скользнул в густой сонный туман. Где-то впереди был дом.')],
      [tuck, tr('I can hardly see my own flippers!', 'Я даже своих ласт не вижу!')],
      [pip, tr('Look, lighthouses! But they have all dozed off. Sail up beside each one and wake it with the lantern.', 'Смотрите, маяки! Только они все задремали. Подплыви к каждому и разбуди его фонариком.')],
      [pebble, tr("When all three are awake, the harbour gate will open. And Grimfin won't come anywhere near a lighthouse that's shining.", 'Когда проснутся все три, ворота гавани откроются. А к светящемуся маяку Гримфин и близко не подплывёт.')],
    ];
    lines.push([pip, this.fish
      ? tr(`No fishing holes out here, but you can toss a fish overboard with the 🐟 button${touch ? '' : ' or F'}. Grimfin will munch for ${FISH_TURNS} hops.`,
        `Лунок тут нет, но рыбку можно бросить за борт кнопкой 🐟${touch ? '' : ' или клавишей F'}. Гримфин будет жевать целых ${hops(FISH_TURNS)}.`)
      : tr(`Look out for floating crates of fish. Toss one overboard with the 🐟 button${touch ? '' : ' or F'} and Grimfin will stop to munch.`,
        `Ищи плавучие ящики с рыбой. Брось рыбку за борт кнопкой 🐟${touch ? '' : ' или клавишей F'}, и Гримфин остановится пожевать.`)]);
    if (this.bobbleHelped) lines.push([bobble, tr("I'll swim right behind you. Paddle paddle!", 'Я поплыву прямо за вами. Шлёп-шлёп!')]);
    lines.push([nar, tr('Grimfin hunts the fog the same way as before: watch for his glowing spyglass squares.', 'Гримфин охотится в тумане так же, как раньше: следи за светящимися квадратиками его подзорной трубы.')]);
    await this.ui.say(lines);
  }

  private refreshQuests() {
    const L = this.level;
    if (!L) return;
    this.ui.setQuests(this.questList(L), tr(L.def.title, L.def.titleRu).split(' · ').pop()!);
  }

  /** The tracker for this page: main goals, the side quests you know about, and the stars. */
  private questList(L: Level): Quest[] {
    const q: Quest[] = [];
    const main = (id: string, text: string, done?: boolean, progress?: [number, number]): Quest => ({ id: 'm:' + id, kind: 'main', text, done, progress });
    switch (L.def.id) {
      case 'shore':
        if (!this.talked) q.push(main('hello', tr('Say hello to the two penguins', 'Поздоровайся с двумя пингвинами')));
        else {
          q.push(main('boat', tr('Rescue the paper boat from the little island', 'Спаси бумажный кораблик с островка'), this.inv.has('boat')));
          if (this.puffinMet || this.yarnFound) {
            q.push(this.sideQuest('yarn', this.puffinHelped
              ? tr("Return Auntie Puffin's yarn", 'Верни пряжу тётушке Тупик')
              : this.yarnFound
                ? tr('Bring the red yarn back to Auntie Puffin', 'Отнеси красную пряжу тётушке Тупик')
                : tr("Find Auntie Puffin's yarn in the dark igloo", 'Найди пряжу тётушки Тупик в тёмном иглу')));
          }
          if (this.bobbleMet || this.inv.has('ball')) {
            q.push(this.sideQuest('ball', this.bobbleHelped
              ? tr("Fetch Bobble's ball", 'Достань мячик Бобла')
              : this.inv.has('ball')
                ? tr('Give Bobble back his ball', 'Верни Боблу его мячик')
                : tr("Fetch Bobble's ball from the pond island", 'Достань мячик Бобла с островка в пруду')));
          }
          if (this.inv.has('boat')) q.push(main('dock', tr('Meet Pip and Pebble at the dock →', 'Встреться с Пипом и Галькой у причала →')));
        }
        break;
      case 'glacier':
        q.push(main('cross', tr('Slide across the glacier to Pip and Pebble →', 'Скатись через ледник к Пипу и Гальке →')));
        if (this.walrusMet || this.inv.has('specs')) {
          q.push(this.sideQuest('specs', this.walrusHelped
            ? tr('Grandpa Walrus can see again', 'Дедушка Морж снова видит')
            : this.inv.has('specs')
              ? tr('Bring the spectacles back to Grandpa Walrus', 'Верни очки Дедушке Моржу')
              : tr("Find Grandpa Walrus's spectacles on the ice", 'Найди очки Дедушки Моржа на льду')));
        }
        if (this.foxMet || this.kitsFound > 0) q.push(this.sideQuest('kits', tr("Find Mama Fox's hiding kits", 'Найди спрятавшихся лисят')));
        break;
      case 'cove':
        q.push(main('tuck', tr('Cross the ice floes and free Tuck', 'Перейди по льдинам и освободи Тука'), this.tuckFree));
        if (!this.tuckFree) q.push({ ...this.orcaQuest(), kind: 'main' });
        if (this.bobbleHelped && !this.tuckFree) q.push({ kind: 'main', optional: true, icon: this.S.bobble.portrait, text: tr('Bobble will splash Grimfin once', 'Бобл один раз обрызгает Гримфина'), done: this.bobbleSplashUsed });
        break;
      case 'fog': {
        const lit = [...L.beacons.values()].filter((b) => b.lit).length;
        q.push(main('lights', tr('Wake the sleepy lighthouses', 'Разбуди сонные маяки'), lit === L.beacons.size, [lit, L.beacons.size]));
        if (this.gateOpen) q.push(main('harbour', tr('Sail into the home harbour →', 'Плыви в родную гавань →')));
        q.push({ ...this.orcaQuest(), kind: 'main' });
        q.push(this.sideQuest('crates', tr('Collect the floating fish crates', 'Собери плавучие ящики с рыбой')));
        if (this.bobbleHelped) q.push({ kind: 'main', optional: true, icon: this.S.bobble.portrait, text: tr('Bobble will splash Grimfin once', 'Бобл один раз обрызгает Гримфина'), done: this.bobbleSplashUsed });
        break;
      }
      case 'party':
        if (this.partyStep === 0) {
          q.push(main('bunting', this.bunting >= 3
            ? tr('Bring the bunting to Pebble', 'Отнеси флажки Гальке')
            : tr('Find the scattered party bunting', 'Найди разлетевшиеся флажки'), false, [Math.min(3, this.bunting), 3]));
        } else {
          q.push(main('bunting', tr('Hang up the party bunting', 'Повесь праздничные флажки'), true));
          q.push(main('invite', tr('Invite Grimfin to the party (at the dock) →', 'Позови Гримфина на праздник (у причала) →'), this.partyStep > 1));
        }
        if (this.cakeMet) {
          q.push(this.sideQuest('cake', this.cakeDone
            ? tr('Bake Tuck a cake', 'Испеки Туку торт')
            : this.berries >= 3
              ? tr('Bring the snowberries to Auntie Puffin', 'Отнеси ягоды тётушке Тупик')
              : tr("Pick snowberries for Auntie Puffin's cake", 'Собери снежные ягоды для торта')));
        }
        if (this.presentMet) {
          q.push(this.sideQuest('present', this.presentFound
            ? tr("Find Tuck's present", 'Найди подарок для Тука')
            : tr("Find Tuck's present in one of the snowmen", 'Найди подарок Тука в одном из снеговиков')));
        }
        break;
    }
    if (L.def.id === 'spring') {
      const [a, b] = L.streams.map((st) => st.dry);
      if (!a) q.push(main('dam', tr('Push the ice block into the top of the stream', 'Затолкай ледяной блок в самое начало ручья')));
      else if (!b) q.push(main('pond', this.hareMet
        ? tr('Dam the stream that fills the pond', 'Перекрой ручей, который наполняет пруд')
        : tr('Find a way past the pond', 'Найди, как пройти мимо пруда')));
      else if (!this.iceCracked) q.push(main('hum', tr('Find who is humming by the lake', 'Узнай, кто напевает у озера')));
      else q.push(main('meadow', tr('Cross the thin ice to the meadow →', 'Перейди по тонкому льду на луг →')));
      if (this.eiderMet || this.eggsFound > 0) {
        q.push(this.sideQuest('eggs', this.eiderHelped
          ? tr("Bring back Mama Eider's eggs", 'Верни яйца Маме Гаге')
          : this.eggsFound > this.eggsHome
            ? tr('Take the eggs back to Mama Eider', 'Отнеси яйца Маме Гаге')
            : tr("Look under the flaps for Mama Eider's eggs", 'Поищи яйца Мамы Гаги под клапанами')));
      }
      if (this.hareMet) {
        q.push(this.sideQuest('burrow', this.hareHelped
          ? tr('Help the hare home', 'Помоги зайчихе вернуться домой')
          : L.streams[1]?.dry
            ? tr('Tell the hare her burrow is dry', 'Скажи зайчихе, что норка высохла')
            : tr("Dry out the hare's burrow under the pond", 'Осуши норку зайчихи под прудом')));
      }
    }
    if (L.def.id === 'summer') {
      if (!this.castleBuilt) {
        q.push(main('bucket', this.inv.has('bucket')
          ? tr('Bring the bucket back to the sandcastle', 'Принеси ведёрко к песочному замку')
          : tr('Fetch the bucket from Seal Rock (Grimfin gives rides at high tide)', 'Достань ведёрко с Тюленьей скалы (в прилив Гримфин подвезёт)')));
      }
      q.push({ kind: 'main', text: this.tideText() });
      if (this.crabMet || this.inv.has('whelk')) {
        q.push(this.sideQuest('crab', this.crabHelped
          ? tr('Find the hermit crab a bigger shell', 'Найди раку-отшельнику раковину побольше')
          : this.inv.has('whelk')
            ? tr('Take the whelk shell to the hermit crab', 'Отнеси раковину раку-отшельнику')
            : tr('Find the big whelk shell in the tide pool (low tide)', 'Найди большую раковину в приливной луже (в отлив)')));
      }
      if (this.shellsMet || this.shellsFound > 0) {
        q.push(this.sideQuest('shells', this.shellsHelped
          ? tr('Find Tuck three pretty shells', 'Найди Туку три красивые ракушки')
          : this.shellsFound > this.shellsGiven
            ? tr('Give Tuck the pretty shells', 'Отдай Туку красивые ракушки')
            : tr('Find pretty shells on the sandbars and seabed', 'Найди красивые ракушки на отмелях и на дне')));
      }
    }
    if (L.def.id === 'autumn') {
      q.push(main('fluff', this.farewellDone
        ? tr('Fluff is home. Turn the page when you are ready', 'Пушинка дома. Переверни страницу, когда будешь готова')
        : this.fluffCarried
          ? tr('Take Fluff to Mama Goose on the headland', 'Отнеси Пушинку к Маме Гусыне на мыс')
          : tr('Find Fluff on the ledge in the big gully (ride a gust →)', 'Найди Пушинку на уступе в большом овраге (лети на порыве →)')));
      q.push({ kind: 'main', text: this.windText() });
      if (this.kiteMet || this.inv.has('kite')) {
        q.push(this.sideQuest('kite', this.inv.has('kite')
          ? tr('Take the kite back to Pip', 'Верни змея Пипу')
          : tr("Fetch Tuck's kite from the rock in the little gully", 'Достань змея Тука со скалы в маленьком овраге')));
      }
      if (this.ptarmiganMet || this.lingonFound > 0) {
        q.push(this.sideQuest('lingon', this.lingonFound > this.lingonGiven && this.ptarmiganMet
          ? tr('Give the ptarmigan her lingonberries', 'Отдай куропатке бруснику')
          : tr('Find three sprigs of lingonberries', 'Найди три веточки брусники')));
      }
    }
    if (L.def.frost) {
      const lit = [...L.lamps.values()].filter((l) => l.lit).length;
      q.push(this.auroraSeen
        ? main('page', tr("Turn the page when you're ready", 'Переверни страницу, когда будешь готова'))
        : this.grimFree
        ? main('hill', tr("Climb the owl's hill to watch the lights", 'Поднимись на холм совы смотреть на сияние'))
        : main('lamps', tr('Light the lanterns along the channel', 'Зажги фонари вдоль протоки'), false, [lit, L.lamps.size]));
      const lvl = frostLevel(this.frostTurn), max = Math.max(...L.frostRing.flat());
      if (lvl < max) {
        const n = FROST_EVERY - (this.frostTurn % FROST_EVERY);
        q.push({ kind: 'main', text: tr(`The frost spreads in ${hops(n)} (dashed lace)`, `Мороз продвинется через ${hops(n)} (пунктирное кружево)`) });
      }
      if (this.nestMet || this.tuftsFound > 0) {
        q.push(this.sideQuest('nest', this.tuftsFound > this.tuftsGiven && this.nestMet
          ? tr('Give Mama Lemming the cotton grass', 'Отдай маме-леммингу пушицу')
          : tr('Find three tufts of cotton grass on the islands', 'Найди три пучка пушицы на островках')));
      }
      if (this.owlMet || this.inv.has('chart')) {
        q.push(this.sideQuest('chart', this.inv.has('chart')
          ? tr('Take the star chart back to the owl', 'Верни звёздную карту сове')
          : tr("Find the owl's star chart on the island in the lake", 'Найди звёздную карту совы на островке посреди озера')));
      }
    }
    if (L.def.winter) {
      const n = this.bellsRung, all = L.lamps.size;
      q.push(n < all
        ? main('bells', tr('Follow the ringing note and ring the bells along the path home', 'Иди на звон и позвони в колокольчики вдоль дороги домой'), false, [n, all])
        : main('gate', tr('Go through the festival gate →', 'Пройди через праздничные ворота →')));
      if (this.puffinWinterMet || this.woolFound > 0) {
        q.push(this.sideQuest('scarf', this.woolFound >= 3
          ? tr('Bring the wool to the festival for Auntie Puffin', 'Принеси шерсть на праздник тётушке Тупик')
          : tr('Find three balls of wool in the snow', 'Найди в снегу три клубка шерсти')));
      }
      if (this.foxMet || this.kitsFound > 0) q.push(this.sideQuest('snowkits', tr("Find Mama Fox's kits in the snow", 'Найди в снегу лисят Мамы Лисы')));
    }
    q.push({ id: 'stars', kind: 'stars', optional: true, text: tr(`Paper stars ${this.stars}/${STAR_TOTAL}`, `Бумажные звёздочки ${this.stars}/${STAR_TOTAL}`), done: this.stars === STAR_TOTAL });
    return q;
  }

  private orcaQuest(): Quest {
    if (this.orca.distracted > 0) return { text: tr(`Grimfin is munching: ${hops(this.orca.distracted)} left`, `Гримфин жуёт: ${pl(this.orca.distracted, 'остался', 'осталось', 'осталось')} ${hops(this.orca.distracted)}`) };
    if (this.orca.alert) return { text: tr('Grimfin spotted you! Get out of sight NOW', 'Гримфин тебя заметил! Скорее прячься!') };
    return { text: this.lanternCovered ? tr('Lantern covered: Grimfin only sees you up close', 'Фонарик прикрыт: Гримфин видит тебя только вблизи') : tr('Keep out of the glowy squares and red rings', 'Не заходи в светящиеся квадратики и красные кольца') };
  }

  private refreshInventory() {
    const eggs = this.eggsFound - this.eggsHome;
    const shells = this.shellsFound - this.shellsGiven;
    const lingon = this.lingonFound - this.lingonGiven;
    const tuft = this.tuftsFound - this.tuftsGiven;
    const wool = this.woolFound - this.woolGiven;
    for (const [id, n] of [['bunting', this.bunting], ['berries', this.berries], ['eggs', eggs], ['shells', shells], ['lingon', lingon], ['tuft', tuft], ['wool', wool]] as const) {
      if (n > 0) this.inv.add(id);
      else this.inv.delete(id);
    }
    this.ui.setInventory(this.icons, this.inv, { fish: this.fish, bunting: this.bunting, berries: this.berries, eggs, shells, lingon, tuft, wool });
  }

  private give(id: string, message: string) {
    this.inv.add(id);
    this.refreshInventory();
    this.sound.chime();
    this.ui.toast(message);
    if (id === 'lantern') this.holdLantern();
    this.refreshQuests();
  }

  private holdLantern() {
    const cut = makeCutout(A.lantern(), 0.32, 5);
    cut.position.set(0.3, 0.22, 0.05);
    this.facing.add(cut);
    this.onLantern(this.lanternCovered);
  }

  // ---------------------------------------------------------------- saving

  /** Everything that carries over from one chapter to the next, as it stands now. */
  snapshot(chapter: number): Progress {
    return {
      v: 2, chapter, inv: [...this.inv].filter((id) => !CHAPTER_ITEMS.has(id)), fish: this.fish, stars: this.stars,
      puffin: this.puffinHelped, bobble: this.bobbleHelped, splashUsed: this.bobbleSplashUsed,
      gentle: this.gentle, covered: this.lanternCovered,
      walrus: this.walrusHelped, foxes: this.foxHelped, crates: this.crates,
      eider: this.eiderHelped, hare: this.hareHelped,
      crab: this.crabHelped, shells: this.shellsHelped, kite: this.kiteHelped, lingon: this.lingonHelped,
      nest: this.nestHelped, chart: this.chartHelped,
    };
  }

  /** Pick up where a saved game left off, at the start of its chapter. */
  restore(p: Progress) {
    this.inv = new Set(p.inv);
    this.fish = p.fish;
    if (this.fish > 0) this.inv.add('fish');
    this.stars = p.stars;
    this.puffinHelped = p.puffin;
    this.bobbleHelped = p.bobble;
    this.bobbleSplashUsed = p.splashUsed;
    this.gentle = p.gentle;
    this.lanternCovered = p.covered;
    this.walrusHelped = p.walrus;
    this.foxHelped = p.foxes;
    this.kitsFound = p.foxes ? 3 : 0;
    this.crates = p.crates;
    this.eiderHelped = !!p.eider;
    this.hareHelped = !!p.hare;
    this.crabHelped = !!p.crab;
    this.shellsHelped = !!p.shells;
    this.kiteHelped = !!p.kite;
    this.lingonHelped = !!p.lingon;
    this.nestHelped = !!p.nest;
    this.chartHelped = !!p.chart;
    this.talked = true;
    this.tuckFree = p.chapter > LEVELS.findIndex((l) => l.id === 'cove');
    if (this.inv.has('lantern')) this.holdLantern();
    this.refreshInventory();
  }

  // ---------------------------------------------------------------- input

  /** Resolve a screen point to a board target. */
  private target(ndc: THREE.Vector2): { cell: Cell; act?: string } | null {
    const L = this.level;
    if (!L) return null;
    this.ray.setFromCamera(ndc, this.camera);
    for (const h of this.ray.intersectObjects(L.pick, false)) {
      if (h.object.userData.board) {
        const c: Cell = [Math.round(h.point.x + (COLS - 1) / 2), Math.round(h.point.z + (ROWS - 1) / 2)];
        if (!this.inBounds(c)) continue;
        for (const [id, ac] of L.actorCell) if (same(ac, c) && id !== 'orca') return { cell: c, act: id };
        return { cell: c };
      }
      let o: THREE.Object3D | null = h.object;
      while (o && o.userData.act === undefined && o.userData.cell === undefined) o = o.parent;
      if (!o || !o.visible) continue;
      if (o.userData.act) {
        const c = L.actorCell.get(o.userData.act);
        if (c) return { cell: c, act: o.userData.act };
        continue;
      }
      return { cell: o.userData.cell as Cell };
    }
    return null;
  }

  click(ndc: THREE.Vector2) {
    if (this.busy || this.ui.open || !this.level) return;
    const t = this.target(ndc);
    if (t) this.go(t.cell, t.act);
  }

  /** Mouse hover: show where a click would go, dimmed if it can't be reached. */
  hover(ndc: THREE.Vector2 | null) {
    if (!ndc || this.busy || this.ui.open || !this.level) {
      this.marker.visible = false;
      return;
    }
    const t = this.target(ndc);
    if (!t) {
      this.marker.visible = false;
      return;
    }
    let ok: boolean;
    if (t.act) ok = true;
    else if (same(t.cell, this.pos)) ok = !!this.level.def.orca;
    else ok = this.walkable(t.cell) && !!(this.path(this.pos, [t.cell], this.icy ? 1 : Infinity) ?? (this.icy && this.slideToward(t.cell)));
    this.markerMat.color.set(t.act ? 0xffc94a : ok ? 0xfff3d0 : 0x6d6d78);
    this.marker.userData.dim = !t.act && !ok;
    this.marker.position.copy(toWorld(t.cell[0], t.cell[1], (this.sail ? 0.57 : this.cellY(t.cell)) + 0.012));
    this.marker.visible = true;
  }

  stepDir(dx: number, dz: number) {
    const L = this.level;
    if (this.busy || this.walking || this.ui.open || !L) return;
    const t: Cell = [this.pos[0] + dx, this.pos[1] + dz];
    for (const [id, c] of L.actorCell) if (same(c, t) && id !== 'orca') return this.go(t, id);
    const cells = this.slideFrom(this.pos, [dx, dz]);
    if (cells) return this.go(cells[cells.length - 1]);
    if (dx) this.facing.scale.x = dx;
    this.sound.bump();
  }

  waitTurn() {
    if (this.busy || this.walking || this.ui.open || !this.level) return;
    this.go(this.pos);
  }

  // ---------------------------------------------------------------- saving partway

  private replayMuted = false;
  private replayMoves: Move[] = [];

  /**
   * Back to normal play after a replay: at its end, or early when the save was made while a
   * question was waiting, so that question is asked again instead of answered for you.
   */
  private endReplay() {
    if (!this.replaying) return;
    setFast(false);
    this.sound.setMuted(this.replayMuted);
    this.ui.replay = null;
    this.replaying = false;
    this.moves = [...this.replayMoves];
  }

  private log(m: Move) {
    if (!this.replaying) this.moves.push(m);
  }

  /** Save now, unless the chapter has just ended or is being replayed. */
  save() {
    if (this.finish && !this.replaying) this.onSave();
  }

  setGentle(on: boolean) {
    this.gentle = on;
    this.log({ g: on });
    this.updateGaze();
  }

  /** Do a saved chapter's moves again, the same way they happened the first time. */
  private async replay(moves: Move[]) {
    for (const m of moves) {
      if (!this.finish) return; // the chapter already ended
      if ('s' in m) {
        this.freshMove = !!m.n;
        if (m.n) this.record();
        await this.step(m.s);
        await this.afterStep();
      } else if ('w' in m) await this.passTurn();
      else if ('i' in m) {
        this.face(m.c);
        await this.interact(m.i);
      } else if ('f' in m) await this.tossFish(m.f);
      else if ('l' in m) this.toggleLantern();
      else if ('u' in m) this.undo();
      else if ('g' in m) this.gentle = m.g;
    }
  }

  // ---------------------------------------------------------------- undo

  /** Chapters with something to get wrong (Grimfin, ice, ice blocks) show the undo button. */
  get undoable() {
    const L = this.level;
    return !!(L?.ready && (L.def.orca || this.icy || L.blocks.size || L.def.tide || L.def.wind || L.def.frost));
  }

  get canUndo() {
    return this.history.length > 0 && !this.busy && !this.walking && !this.ui.open;
  }

  private record() {
    const L = this.level!;
    const o = this.orca;
    this.history.push({
      pos: [...this.pos],
      face: this.facing.scale.x,
      orca: { ...o, pos: o.pos && [...o.pos], head: [...o.head] },
      blocks: [...L.blocks.values()].map((b): [string, Cell] => [b.id, [...b.cell]]),
      fish: this.fish,
      splashUsed: this.bobbleSplashUsed,
      checkpoint: this.checkpoint && [...this.checkpoint],
      broken: [...this.broken],
      iceEntry: this.iceEntry && [...this.iceEntry],
      tide: this.tideTurn,
      safe: [...this.safeCell],
      wind: [this.gustIn, this.gusts],
      frost: this.frostTurn,
      lit: [...L.lamps].filter(([, l]) => l.lit).map(([id]) => id),
      trail: this.trail.map((c): Cell => [...c]),
    });
    if (this.history.length > 300) this.history.shift();
  }

  /** Finding something or a story moment: undo can't reach back past it. */
  private keep() {
    this.history = [];
  }

  /** Step back one move: you, Grimfin, the ice blocks and your fish. */
  undo() {
    const L = this.level;
    if (!L || (this.replaying ? !this.history.length : !this.canUndo)) return;
    this.log({ u: 1 });
    const s = this.history.pop()!;
    this.marker.visible = false;
    this.pos = [...s.pos];
    this.player.position.copy(toWorld(s.pos[0], s.pos[1], this.cellY(s.pos)));
    this.facing.scale.x = s.face;
    this.hopper.rotation.z = 0;
    this.hopper.position.y = 0;
    if (this.follower) this.follower.position.copy(toWorld(s.pos[0] - 1, s.pos[1], 0.02));
    // blocks: clear every moved block's square first, so two blocks can trade places
    const moved = s.blocks.map(([id, c]) => [L.blocks.get(id), c] as const).filter(([b, c]) => b && !same(b.cell, c));
    for (const [b] of moved) L.grid[b!.cell[1]][b!.cell[0]] = this.isDam(b!.cell) ? 's' : '.';
    for (const [b, c] of moved) {
      b!.cell = [...c];
      L.grid[c[1]][c[0]] = 'K';
      L.actorCell.set(b!.id, b!.cell);
      b!.obj.position.copy(toWorld(c[0], c[1], LAND_Y));
    }
    this.fish = s.fish;
    if (this.fish > 0) this.inv.add('fish');
    else this.inv.delete('fish');
    this.refreshInventory();
    this.bobbleSplashUsed = s.splashUsed;
    this.checkpoint = s.checkpoint;
    this.flow(true);
    this.mendIce(new Set(s.broken));
    this.iceEntry = s.iceEntry;
    this.safeCell = s.safe;
    if (L.def.tide && s.tide !== this.tideTurn) {
      this.tideTurn = s.tide;
      this.showTide(true);
    }
    if (L.def.wind) {
      [this.gustIn, this.gusts] = s.wind;
      this.showWind();
    }
    if (L.def.frost) {
      this.frostTurn = s.frost;
      for (const [id, l] of L.lamps) this.setLamp(l, s.lit.includes(id));
      this.applyFrost(true);
    }
    if (L.def.winter) {
      this.trail = s.trail;
      this.placeLine();
      this.drawWhiteout(s.pos);
    }
    if (L.def.orca && L.actors.has('orca')) {
      this.orca = s.orca;
      const pv = this.orcaPv, inner = this.orcaInner;
      inner.rotation.z = s.orca.distracted > 0 ? 0.07 : 0;
      if (s.orca.pos) {
        pv.position.copy(toWorld(s.orca.pos[0], s.orca.pos[1], 0));
        pv.visible = true;
        inner.position.y = SURFACE;
        this.faceOrca();
      } else {
        inner.position.y = DEEP;
      }
      this.updateRings();
      this.updateGaze();
    }
    this.sound.rustle(0.3);
    tween(220, (k) => this.player.scale.setScalar(0.85 + 0.15 * k), easeOutBack);
    this.refreshQuests();
    this.save();
  }

  private go(cell: Cell, act?: string) {
    if (this.walking) {
      this.pending = { cell, act };
      return;
    }
    this.walk(cell, act);
  }

  private inBounds(c: Cell) {
    return c[0] >= 0 && c[1] >= 0 && c[0] < COLS && c[1] < ROWS;
  }

  private walkable(c: Cell) {
    if (!this.inBounds(c)) return false;
    const ch = this.level!.grid[c[1]][c[0]];
    if (this.sail) return SAIL.has(ch) || (ch === 'g' && this.gateOpen);
    const tidal = TIDAL[ch];
    if (tidal) return tideLevel(this.tideTurn) <= (tidal === 'bar' ? 1 : 0);
    // the festival gate opens once every bell is ringing, so nobody is left out in the snow
    if (ch === 'X' && this.level!.def.winter) return this.bellsRung === this.level!.lamps.size;
    return WALK.has(ch) || ch === 'J';
  }

  /** Slick glacier ice under this cell? */
  private isIce(c: Cell) {
    return this.inBounds(c) && ICE.includes(this.level!.grid[c[1]][c[0]]);
  }

  /** On the glacier a click gives you at most one slide, so the ice stays a puzzle. */
  private get icy() {
    return this.level?.def.id === 'glacier' || !!this.level?.def.frost || !!this.level?.def.winter;
  }

  /** One move in a direction: a single step, or a slide across the ice until something stops you. */
  private slideFrom(c: Cell, d: Cell): Cell[] | null {
    let n: Cell = [c[0] + d[0], c[1] + d[1]];
    if (!this.walkable(n)) return null;
    const cells: Cell[] = [n];
    while (this.isIce(n) && this.walkable([n[0] + d[0], n[1] + d[1]])) {
      n = [n[0] + d[0], n[1] + d[1]];
      cells.push(n);
    }
    return cells;
  }

  /** Slide (or step) one move in the direction of a tapped cell. */
  private slideToward(target: Cell): Cell[] | null {
    const dx = target[0] - this.pos[0], dz = target[1] - this.pos[1];
    if (!dx && !dz) return null;
    const d: Cell = Math.abs(dx) >= Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    return this.slideFrom(this.pos, d);
  }

  /** Shortest route as a list of cells, using at most maxSlides slides across the ice, and not through `avoid` cells unless they're a goal. */
  private path(from: Cell, goals: Cell[], maxSlides = Infinity, avoid?: (c: Cell) => boolean): Cell[] | null {
    const gs = new Set(goals.map(key));
    if (gs.has(key(from))) return [];
    const capped = Number.isFinite(maxSlides);
    const sk = (c: Cell, n: number) => (capped ? `${key(c)}|${n}` : key(c));
    const start = sk(from, 0);
    const prev = new Map<string, { from: string; cells: Cell[] } | null>([[start, null]]);
    const q: [Cell, number, string][] = [[from, 0, start]];
    while (q.length) {
      const [c, n, k] = q.shift()!;
      for (const d of DIRS) {
        const cells = this.slideFrom(c, d);
        if (!cells) continue;
        const end = cells[cells.length - 1];
        if (avoid?.(end) && !gs.has(key(end))) continue;
        const n2 = n + (this.isIce(c) || cells.some((x) => this.isIce(x)) ? 1 : 0);
        if (n2 > maxSlides) continue;
        const k2 = sk(end, n2);
        if (prev.has(k2)) continue;
        prev.set(k2, { from: k, cells });
        if (gs.has(key(end))) {
          const out: Cell[] = [];
          for (let e = prev.get(k2); e; e = prev.get(e.from)) out.unshift(...e.cells);
          return out;
        }
        q.push([end, n2, k2]);
      }
    }
    return null;
  }

  private async walk(target: Cell, act?: string) {
    this.walking = true;
    try {
      for (;;) {
        if (!act && same(target, this.pos)) {
          this.log({ w: 1 });
          await this.passTurn();
          return;
        }
        const goals = act || !this.walkable(target)
          ? DIRS.map((d): Cell => [target[0] + d[0], target[1] + d[1]]).filter((c) => this.walkable(c))
          : [target];
        // thin ice only when there's no other way, one careful step at a time
        let path = this.path(this.pos, goals, this.icy ? 1 : Infinity, (c) => this.isThin(c)) ?? this.path(this.pos, goals, this.icy ? 1 : Infinity);
        // too far to reach in one slide: slide that way instead
        if (!path && this.icy) path = this.slideToward(target);
        if (!path) {
          this.sound.bump();
          if (this.stuck()) return this.ui.toast(tr('Stuck on the ice! Press ⟲ to undo a step.', 'Застряла на льду! Нажми ⟲, чтобы отменить шаг.'));
          if (act?.startsWith('block')) this.ui.toast(tr("You can't reach that side of the ice block.", 'К этой стороне ледяного блока не подойти.'));
          else if (this.level!.def.winter && this.level!.grid[target[1]][target[0]] === 'X') {
            this.ui.toast(tr('The festival gate opens when every bell is ringing, so nobody gets lost in the snow.', 'Праздничные ворота откроются, когда зазвонят все колокольчики, чтобы никто не заблудился в снегу.'));
          }
          return;
        }
        let redirected = false;
        const from = this.pos;
        for (let i = 0; i < path.length; i++) {
          if (!this.walkable(path[i])) {
            this.sound.bump();
            if (this.level!.def.tide) this.ui.toast(tr('The tide has come in over that way. Watch the wheel!', 'Туда уже пришла вода. Следи за колесом!'));
            return;
          }
          const fresh = i === 0 || !this.midSlide(path, i - 1, from);
          this.freshMove = fresh;
          if (fresh) this.record();
          this.log(fresh ? { s: path[i], n: 1 } : { s: path[i] });
          await this.step(path[i]);
          if (await this.afterStep() || (this.isThin(this.pos) && i < path.length - 1)) {
            this.pending = null;
            return;
          }
          // a gust nudged you aside: carry on toward the same place from where it left you
          if (this.nudged && !this.pending) {
            this.nudged = false;
            if (!act && same(target, this.pos)) return;
            redirected = true;
            break;
          }
          // nobody can stop halfway across the ice
          if (this.pending && !this.midSlide(path, i, from)) {
            target = this.pending.cell;
            act = this.pending.act;
            this.pending = null;
            redirected = true;
            break;
          }
        }
        if (redirected) continue;
        if (act && manhattan(target, this.pos) === 1) {
          this.face(target);
          this.log({ i: act, c: target });
          await this.interact(act);
        }
        return;
      }
    } finally {
      this.walking = false;
      this.save();
    }
  }

  private midSlide(path: Cell[], i: number, from: Cell) {
    const c = path[i], next = path[i + 1];
    if (!next || !this.isIce(c)) return false;
    const p = i > 0 ? path[i - 1] : from;
    return next[0] - c[0] === c[0] - p[0] && next[1] - c[1] === c[1] - p[1];
  }

  private cellY(c: Cell) {
    const ch = this.level!.grid[c[1]][c[0]];
    if (ch === 'o' || ch === '%') return 0.11;
    if (THIN.includes(ch)) return 0.06;
    if (TIDAL[ch]) return 0.045;
    if (ch === ',') return 0.05;
    if (this.level!.def.water.includes(ch)) return 0.02;
    if (ch === '=') return 0.5;
    return LAND_Y;
  }

  private face(c: Cell) {
    if (c[0] !== this.pos[0]) this.facing.scale.x = c[0] > this.pos[0] ? 1 : -1;
  }

  private async step(c: Cell) {
    const from = this.player.position.clone();
    const to = toWorld(c[0], c[1], this.cellY(c));
    const old = this.pos;
    this.face(c);
    if (this.sail) this.sound.rustle(0.25);
    else if (this.isIce(c) || this.isIce(old)) this.sound.slide();
    else this.sound.step(this.level!.grid[c[1]][c[0]] !== 'o');
    this.footprint(old);
    this.pos = c;
    const fromIce = this.isThin(old);
    if (fromIce && !same(old, c)) this.breakIce(old);
    if (this.isThin(c)) {
      if (!fromIce) this.iceEntry = [...old];
      this.sound.crack(0.4);
    }
    this.crackFaces();
    const lean = -this.facing.scale.x;
    // belly-sliding on the ice: low, fast and leaning forward
    const sliding = this.isIce(c) || this.isIce(old);
    if (this.white) this.drawWhiteout(c);
    if (this.line.length && !same(old, c)) {
      this.trail.unshift([...old]);
      this.trail.length = this.line.length;
      this.line.forEach((f, i) => {
        const f0 = f.position.clone(), f1 = toWorld(this.trail[i][0], this.trail[i][1], this.cellY(this.trail[i]));
        tween(sliding ? 105 : 230, (k) => {
          f.position.lerpVectors(f0, f1, k);
          f.position.y += sliding ? 0 : Math.sin(Math.PI * k) * 0.09;
        }, linear, i * 40);
      });
    }
    if (this.follower) {
      const f = this.follower, f0 = f.position.clone(), f1 = toWorld(old[0], old[1], 0.02);
      tween(260, (k) => {
        f.position.lerpVectors(f0, f1, k);
        f.position.y = 0.02 + Math.sin(Math.PI * k) * 0.12;
      }, linear);
    }
    if (sliding) {
      await tween(105, (k) => {
        this.player.position.lerpVectors(from, to, k);
        this.hopper.position.y = 0;
        this.hopper.rotation.z = 0.32 * lean * (this.isIce(c) ? 1 : 1 - k);
      }, linear);
      if (!this.isIce(c)) this.hopper.rotation.z = 0;
    } else if (this.sail) {
      await tween(240, (k) => {
        this.player.position.lerpVectors(from, to, k);
        this.hopper.position.y = Math.sin(Math.PI * k) * 0.06;
        this.hopper.rotation.z = Math.sin(Math.PI * k) * 0.09 * lean;
      }, linear);
    } else {
      // a waddle: rock onto one foot, then the other on the next step
      const side = (this.stride = -this.stride);
      await tween(210, (k) => {
        this.player.position.lerpVectors(from, to, k);
        this.hopper.position.y = Math.sin(Math.PI * k) * 0.1;
        this.hopper.rotation.z = Math.sin(Math.PI * k) * 0.2 * side;
      }, linear);
      this.hopper.rotation.z = 0;
    }
    if (this.sail) this.revealAround(c);
  }

  /** Returns true when the step ended in an event that should stop walking. */
  private async afterStep() {
    const L = this.level!;
    this.nudged = false;
    this.collectHere();
    const ch = L.grid[this.pos[1]][this.pos[0]];
    if (L.def.id === 'shore' && ch === 'D') {
      this.keep();
      await this.atDock();
      return true;
    }
    if (L.def.id === 'glacier' && ch === 'X') {
      this.keep();
      await this.glacierEnd();
      return true;
    }
    if (L.def.frost && ch === 'X') {
      if (this.auroraSeen) {
        await this.frostEnd();
        return true;
      }
      if (!this.grimFree) {
        this.ui.toast(tr("What a view! But Grimfin is still stuck in the ice. Light the lanterns along the channel first.", 'Какой вид! Но Гримфин ещё во льду. Сначала зажги фонари вдоль протоки.'));
      } else {
        this.keep();
        await this.auroraScene();
        return true;
      }
    }
    if (L.def.winter && ch === 'X') {
      this.keep();
      await this.festival();
      return true;
    }
    if (L.def.id === 'spring' && ch === 'X') {
      this.keep();
      await this.springEnd();
      return true;
    }
    if (await this.stuckOnIce()) return true;
    if (L.def.id === 'party' && ch === 'D' && this.partyStep === 1) {
      this.keep();
      await this.inviteGrimfin();
      return true;
    }
    if (ch === 'G') {
      this.keep();
      await this.finale();
      return true;
    }
    if (L.def.tide) {
      if (!TIDAL[L.grid[this.pos[1]][this.pos[0]]]) this.safeCell = [...this.pos];
      return this.tideStep();
    }
    if (L.def.wind) return this.windStep(false);
    if (L.def.frost) {
      if (this.freshMove) this.frostStep();
      return false;
    }
    if (L.def.orca) return this.orcaTurn();
    return false;
  }

  /** Pick up whatever is lying where you stand. */
  private collectHere() {
    const L = this.level!;
    const k = key(this.pos);
    const it = L.items.get(k);
    if (it) this.pickup(it);
    const star = L.stars.get(k);
    if (star && this.starShowing(this.pos)) this.collectStar(star);
  }

  private async passTurn() {
    const L = this.level;
    if (!L?.def.orca && !L?.def.tide && !L?.def.wind && !L?.def.frost) return;
    this.record();
    if (this.sail) this.sound.rustle(0.2);
    else this.sound.step(false);
    await tween(160, (k) => (this.hopper.position.y = Math.sin(Math.PI * k) * 0.06), linear);
    if (L.def.wind) await this.windStep(true);
    else if (L.def.frost) this.frostStep();
    else if (L.def.tide) await this.tideStep();
    else await this.orcaTurn();
  }

  /**
   * Can the paper star on this cell be seen (and so picked up)? At night only in uncovered lantern
   * light. Worked out from the rules, not read off the picture, so a replayed save matches.
   */
  private starShowing(c: Cell) {
    return !this.level!.def.night || !!this.level!.def.frost || (!this.lanternCovered && manhattan(c, this.pos) <= 3);
  }

  private flyAway(obj: THREE.Object3D) {
    const L = this.level!;
    const y0 = obj.position.y;
    tween(520, (k) => {
      obj.position.y = y0 + k * 0.9;
      obj.scale.setScalar(Math.max(0.001, 1 - k));
      obj.rotation.y = k * Math.PI * 2;
    }, easeIn).then(() => L.root.remove(obj));
  }

  private pickup(it: { id: string; name: string; obj: THREE.Group }) {
    const L = this.level!;
    this.keep();
    L.items.delete(key(this.pos));
    const was = L.grid[this.pos[1]][this.pos[0]];
    L.grid[this.pos[1]][this.pos[0]] = ({ l: 'w', i: 'u', O: 'u' } as Record<string, string>)[was] ?? (this.isIce(this.pos) ? '_' : this.sail ? '~' : '.');
    this.flyAway(it.obj);
    if (it.id === 'shell') {
      this.shellsFound++;
      this.refreshInventory();
      this.sound.chime([7, 11, 14]);
      this.hearts(this.player.position, 2);
      this.ui.toast(this.shellsMet
        ? tr(`A pretty shell! ${this.shellsFound}/3`, `Красивая ракушка! ${this.shellsFound}/3`)
        : tr('A pretty shell! Somebody might like these.', 'Красивая ракушка! Кому-нибудь она точно пригодится.'));
      this.refreshQuests();
      return;
    }
    if (it.id === 'whelk' && !this.crabMet) {
      this.inv.add('whelk');
      this.refreshInventory();
      this.sound.chime();
      this.ui.toast(tr('A big, empty whelk shell. Somebody might like a roomier home.', 'Большая пустая раковина трубача. Кому-нибудь пригодится домик попросторнее.'));
      this.refreshQuests();
      return;
    }
    if (it.id === 'tuft') {
      this.tuftsFound++;
      this.refreshInventory();
      this.sound.chime([7, 11, 14]);
      this.hearts(this.player.position, 2);
      this.ui.toast(this.nestMet
        ? tr(`A tuft of cotton grass! ${this.tuftsFound}/3`, `Пучок пушицы! ${this.tuftsFound}/3`)
        : tr('A tuft of cotton grass, soft as a cloud. Somebody might want it for a nest.', 'Пучок пушицы, мягкий, как облачко. Кому-нибудь он пригодится для гнёздышка.'));
      this.refreshQuests();
      return;
    }
    if (it.id === 'wool') {
      this.woolFound++;
      this.refreshInventory();
      this.sound.chime([7, 11, 14]);
      this.hearts(this.player.position, 2);
      this.ui.toast(this.puffinWinterMet
        ? tr(`A ball of wool! ${this.woolFound}/3`, `Клубок шерсти! ${this.woolFound}/3`)
        : tr('A ball of soft wool, blown away by the blizzard. Somebody must be knitting something.', 'Клубок мягкой шерсти, его унесла метель. Наверное, кто-то что-то вяжет.'));
      this.refreshQuests();
      return;
    }
    if (it.id === 'lingon') {
      this.lingonFound++;
      this.refreshInventory();
      this.sound.chime([7, 11, 14]);
      this.hearts(this.player.position, 2);
      this.ui.toast(this.ptarmiganMet
        ? tr(`A sprig of lingonberries! ${this.lingonFound}/3`, `Веточка брусники! ${this.lingonFound}/3`)
        : tr('A sprig of lingonberries! Somebody must have dropped it.', 'Веточка брусники! Наверное, кто-то её обронил.'));
      this.refreshQuests();
      return;
    }
    if (it.id === 'bunting') {
      this.bunting++;
      this.refreshInventory();
      this.sound.chime([0, 4, 7, 12]);
      this.hearts(this.player.position, 3);
      this.ui.toast(tr(`A piece of party bunting! ${this.bunting}/3`, `Кусочек праздничных флажков! ${this.bunting}/3`));
      this.refreshQuests();
      return;
    }
    if (it.id === 'crate') {
      this.crates++;
      this.fish++;
      this.inv.add('fish');
      this.refreshInventory();
      this.sound.chime([0, 4, 7]);
      this.ui.toast(tr(`A floating crate of Auntie Puffin's fish! +1 fish (${this.fish})`, `Плавучий ящик с рыбой тётушки Тупик! +1 рыбка (${this.fish})`));
      this.refreshQuests();
      return;
    }
    this.give(it.id, tr(`You found ${it.name}!`, `Находка: ${it.name}!`));
  }

  private collectStar(obj: THREE.Group) {
    const L = this.level!;
    this.keep();
    L.stars.delete(key(this.pos));
    const ch = L.grid[this.pos[1]][this.pos[0]];
    L.grid[this.pos[1]][this.pos[0]] = ch === '%' ? 'o' : ch === '+' ? '_' : ch === ';' ? ':' : ch === 'd' ? 'w' : ch === 'p' ? 'u' : this.sail ? '~' : '.';
    this.stars++;
    this.flyAway(obj);
    this.sound.chime([7, 12, 16]);
    this.hearts(this.player.position, 3);
    this.ui.toast(this.stars === STAR_TOTAL
      ? tr(`All ${STAR_TOTAL} paper stars! What a sharp eye.`, `Все ${STAR_TOTAL} бумажных звёздочек! Вот это зоркость!`)
      : tr(`A paper star! ${this.stars}/${STAR_TOTAL}`, `Бумажная звёздочка! ${this.stars}/${STAR_TOTAL}`));
    this.refreshQuests();
  }

  private interact(act: string) {
    if (act.startsWith('block')) return this.pushBlock(act);
    if (act.startsWith('hole')) return this.tossFish(this.level!.actorCell.get(act)!);
    this.keep();
    if (act.startsWith('beacon')) return this.wakeLighthouse(act);
    if (act.startsWith('kit:')) return this.findKit(act);
    if (act.startsWith('kitp:')) return this.ui.say([[this.S.kit, pick([tr('Hee hee!', 'Хи-хи!'), tr('Is it cake time yet?', 'А торт уже скоро?'), tr('We found the bunting with our noses!', 'Мы нашли флажки по запаху!')])]]);
    if (act.startsWith('bush:')) return this.pickBerries(act);
    if (act.startsWith('snowman:')) return this.searchSnowman(act);
    if (act.startsWith('flap:')) return this.liftFlap(act);
    if (act.startsWith('lamp:')) return this.lightLamp(act);
    if (act.startsWith('bell:')) return this.ringBell(act);
    if (act.startsWith('flock:')) return this.ui.say([[this.S.goose, pick([tr('Honk! Nearly time to go.', 'Га-га! Скоро в путь.'), tr('We fly south, where the winter is warm.', 'Мы летим на юг, где зима тёплая.'), tr('Have you seen our littlest?', 'Вы не видели нашу младшенькую?')])]]);
    switch (act) {
      case 'eider':
        return this.talkEider();
      case 'hare':
        return this.talkHare();
      case 'grim':
        if (this.level!.def.wind) return this.talkGrimAutumn();
        if (this.level!.def.frost) return this.talkGrimFrost();
        if (this.level!.def.winter) return this.talkGrimWinter();
        return this.level!.def.tide ? this.talkGrimSummer() : this.talkGrimSpring();
      case 'owl':
        return this.talkOwl();
      case 'lemming':
        return this.talkLemming();
      case 'goose':
        return this.talkGoose();
      case 'fluff':
        return this.talkFluff();
      case 'ptarmigan':
        return this.talkPtarmigan();
      case 'crab':
        return this.talkCrab();
      case 'castle':
        return this.talkCastle();
      case 'walrus':
        return this.talkWalrus();
      case 'fox':
        return this.talkFox();
      case 'pip':
      case 'pebble':
        return this.talk(act);
      case 'puffin':
        return this.talkPuffin();
      case 'bobble':
        return this.talkBobble();
      case 'igloo':
        if (this.level!.def.winter) return this.ui.say([[this.S.nar, tr('Home! The igloo windows glow, and it smells of warm fish cake.', 'Дом! Окошки иглу светятся, и пахнет тёплым рыбным тортом.')]]);
        if (this.level!.def.id === 'party') {
          return this.ui.say([[this.S.nar, this.cakeDone
            ? tr("Auntie Puffin's igloo smells of warm fish cake.", 'В иглу тётушки Тупик пахнет тёплым рыбным тортом.')
            : tr("Auntie Puffin's igloo smells of fish. Lots and lots of fish.", 'В иглу тётушки Тупик пахнет рыбой. Очень-очень рыбой.')]]);
        }
        return this.searchIgloo();
      case 'tuck':
        if (this.level!.def.id === 'party') return this.talkTuckParty();
        if (this.level!.def.id === 'spring') return this.talkSpring('tuck');
        if (this.level!.def.id === 'summer') return this.talkSummer('tuck');
        if (this.level!.def.id === 'autumn') return this.talkAutumn('tuck');
        if (this.level!.def.id === 'frost') return this.talkFrost('tuck');
        return this.tuckFree ? this.ui.say([[this.S.tuck, tr('Thank you, thank you!', 'Спасибо, спасибо!')]]) : this.freeTuck();
      case 'boat':
        return this.ui.say([[this.S.pebble, tr("That's our boat. Once Tuck is free, we'll paddle over and fetch you both!", 'Это наша лодочка. Как только Тук будет на свободе, мы приплывём за вами обоими!')]]);
    }
  }

  private async hopActor(id: string, c: Cell) {
    const L = this.level!;
    const pv = L.actors.get(id)!;
    const from = pv.position.clone();
    const to = toWorld(c[0], c[1], LAND_Y);
    const hops = Math.max(1, Math.round(from.distanceTo(to) / 0.8));
    for (let h = 0; h < hops; h++) {
      const a = from.clone().lerp(to, h / hops), b = from.clone().lerp(to, (h + 1) / hops);
      this.sound.step();
      const side = h % 2 ? 1 : -1;
      await tween(180, (k) => {
        pv.position.lerpVectors(a, b, k);
        pv.position.y += Math.sin(Math.PI * k) * 0.1;
        pv.rotation.z = Math.sin(Math.PI * k) * 0.2 * side;
      }, linear);
    }
    pv.rotation.z = 0;
    L.actorCell.set(id, c);
  }

  // ---------------------------------------------------------------- chapter one

  private async talk(who: string) {
    const { pip, pebble } = this.S;
    const me = who === 'pip' ? pip : pebble;
    const L = this.level!;
    if (L.def.id === 'glacier') {
      return this.ui.say([[me, pick([
        tr('Rocks and snowbanks make the best brakes!', 'Камни и сугробы — лучшие тормоза!'),
        tr('Step on the flag when you are ready to go on.', 'Встань на флажок — и вперёд, в бухту!'),
      ])]]);
    }
    if (L.def.id === 'party') return this.talkParty(who);
    if (L.def.id === 'spring') return this.talkSpring(who);
    if (L.def.id === 'summer') return this.talkSummer(who);
    if (L.def.id === 'autumn') return this.talkAutumn(who);
    if (L.def.id === 'frost') return this.talkFrost(who);
    if (L.def.id !== 'shore') {
      const lines: Line[][] = [
        [[pip, tr('Watch the glowy squares: that is where his spyglass is pointing next.', 'Следи за светящимися квадратиками: туда он посмотрит в подзорную трубу в следующий ход.')]],
        [[pebble, this.fish
          ? tr(`One fish keeps him busy for ${FISH_TURNS} hops. Toss it into a fishing hole by a flag!`, `Одна рыбка займёт его на ${hops(FISH_TURNS)}. Брось её в лунку у флажка!`)
          : tr('He dives under for two strokes at the end of each swim. That is your chance!', 'В конце каждого заплыва он ныряет на два гребка. Тут-то и не зевай!')]],
        [[pip, tr('Hide behind the little icebergs. His spyglass cannot see through ice!', 'Прячься за маленькими айсбергами. Сквозь лёд его подзорная труба не видит!')]],
        [[pebble, tr('Be brave! Tuck is counting on you.', 'Смелее! Тук на тебя надеется.')]],
      ];
      return this.ui.say(lines[this.chat++ % lines.length]);
    }
    if (!this.talked) {
      this.talked = true;
      await this.ui.say([
        [pip, tr('Oh! A visitor! Please, you have to help us!', 'Ой! Гость! Пожалуйста, помоги нам!')],
        [pebble, tr('Grimfin the orca snatched our friend Tuck and carried him off to his cove!', 'Гримфин, злая косатка, схватил нашего друга Тука и утащил к себе в бухту!')],
        [pip, tr("It's dark out there. Here, take my lantern.", 'Там темно. Вот, возьми мой фонарик.')],
      ]);
      this.give('lantern', tr('Pip gave you the paper lantern!', 'Пип дал тебе бумажный фонарик!'));
      this.hearts(L.actors.get('pip')!.position, 4);
      await this.ui.say([
        [pebble, tr('We need my paper boat too, but the wind blew it onto the little island in the bottom-left corner.', 'Ещё нам нужен мой бумажный кораблик, но ветер унёс его на островок в левом нижнем углу.')],
        [pip, tr("Ice blocks float, you know. If you shoved one into the water, you'd have a stepping-stone.", 'А ледяные блоки, между прочим, плавают. Столкни один в воду, и получится мостик.')],
        [pebble, tr("And if you find fish, Grimfin can never resist them. Auntie Puffin always has a few, but she looks upset about something.", 'А перед рыбой Гримфин ни за что не устоит. У тётушки Тупик всегда есть парочка, только она чем-то расстроена.')],
        [pip, tr('Little Bobble is moping by the pond, too. Meet us at the dock on the right when you have the boat!', 'И малыш Бобл грустит у пруда. Как достанешь кораблик, приходи к причалу справа!')],
      ]);
      this.refreshQuests();
      return;
    }
    if (!this.inv.has('boat')) {
      return this.ui.say([
        [me, tr('Push an ice block by walking into it. Get one into the water right next to the little island in the bottom-left.', 'Чтобы толкнуть ледяной блок, просто иди на него. Столкни его в воду прямо рядом с островком слева внизу.')],
        [me, tr('If it gets stuck, click it and you can shove it back where it started.', 'Если он застрянет, нажми на него, и его можно будет вернуть на место.')],
      ]);
    }
    if (!this.puffinHelped) return this.ui.say([[me, tr('Have you talked to Auntie Puffin? Fish would make Grimfin much easier to sneak past.', 'Загляни к тётушке Тупик! С рыбой прокрасться мимо Гримфина куда проще.')]]);
    if (!this.bobbleHelped) return this.ui.say([[me, tr("Bobble's ball is stuck on the island in the pond. He's a brave little seal; he might help you one day.", 'Мячик Бобла застрял на островке в пруду. Бобл — смелый маленький тюлень, когда-нибудь он тебе поможет.')]]);
    if (this.stars < 8) return this.ui.say([[me, tr('There are paper stars tucked behind things all over the page. But only if you want to look! The dock is that way.', 'По всей странице спрятаны бумажные звёздочки. Но это если захочешь поискать! Причал вон там.')]]);
    return this.ui.say([[me, tr('You found everything! To the dock!', 'Всё найдено! Вперёд, к причалу!')]]);
  }

  private async talkPuffin() {
    const { puffin, nar } = this.S;
    if (this.level!.def.id === 'party') return this.talkPuffinParty();
    if (this.level!.def.winter) return this.talkPuffinWinter();
    if (this.level!.def.id !== 'shore') return this.ui.say([[puffin, tr('Welcome home, dears! Tuck, come here and let me wrap you up.', 'С возвращением, мои дорогие! Тук, иди сюда, я тебя укутаю.')]]);
    if (this.puffinHelped) return this.ui.say([[puffin, tr("Tell Tuck his scarf will be ready by the time he's home.", 'Передай Туку, что к его возвращению шарф будет готов.')]]);
    if (this.yarnFound) {
      await this.ui.say([
        [puffin, tr('My yarn! Oh, bless your mittens.', 'Моя пряжа! Ох, спасибо тебе, золотце.')],
        [puffin, tr('Here, take my fishing bucket. Three of my best fish.', 'Вот, возьми моё ведёрко. Тут три мои лучшие рыбки.')],
        [puffin, tr("Grimfin goes all silly for fish. Toss one into his fishing hole and he'll forget about you for a while.", 'Гримфин от рыбы просто голову теряет. Брось рыбку в лунку, и он ненадолго про тебя забудет.')],
      ]);
      this.inv.delete('yarn');
      this.puffinHelped = true;
      this.fish = 3;
      this.give('fish', tr('Auntie Puffin gave you 3 fish!', 'Тётушка Тупик дала тебе 3 рыбки!'));
      this.hearts(this.level!.actors.get('puffin')!.position);
      return;
    }
    if (!this.puffinMet) {
      this.puffinMet = true;
      await this.ui.say([
        [puffin, tr("Oh, hello, dear. You haven't seen a ball of red yarn, have you?", 'Ох, здравствуй, золотце. Тебе не попадался клубок красной пряжи?')],
        [puffin, tr("I was knitting Tuck a welcome-home scarf and it rolled away into the igloo. It's ever so dark in there.", 'Я вязала Туку шарф к его возвращению, а клубок укатился в иглу. А там так темно!')],
        [puffin, tr("Find it for me and I'll give you my fishing bucket.", 'Найди его, и я отдам тебе своё ведёрко с рыбой.')],
      ]);
      if (!this.inv.has('lantern')) await this.ui.say([[nar, tr('You will need a light to search the igloo.', 'Чтобы обыскать иглу, понадобится свет.')]]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[puffin, tr('The yarn rolled into the igloo, dear. Take a light with you.', 'Пряжа укатилась в иглу, золотце. Возьми с собой огонёк.')]]);
  }

  private async talkBobble() {
    const { bobble } = this.S;
    if (this.level!.def.id === 'party') {
      return this.ui.say([[bobble, pick([
        tr("I'm in charge of balloons! ...We don't have any balloons.", 'Я отвечаю за воздушные шарики! ...Только шариков у нас нет.'),
        tr('Did you know I can clap with my flippers? Listen! Flap flap flap!', 'А я умею хлопать ластами! Слушай: шлёп-шлёп-шлёп!'),
      ])]]);
    }
    if (this.level!.def.id === 'cove') return this.ui.say([[bobble, tr("I'm ready! One big splash, saved just for Grimfin.", 'Я готов! Один большой плюх, специально для Гримфина.')]]);
    if (this.bobbleHelped) return this.ui.say([[bobble, tr('Thank you! If that big bully ever bothers you, I will splash him right in the eye!', 'Спасибо! Если этот задира к тебе пристанет, я плесну ему прямо в глаз!')]]);
    if (this.inv.has('ball')) {
      await this.ui.say([
        [bobble, tr('My ball! You got my ball!', 'Мой мячик! Мой мячик вернулся!')],
        [bobble, tr("I can't swim very far yet, but I can splash REALLY hard.", 'Я пока не умею далеко плавать, но плескаться умею ОЧЕНЬ сильно.')],
        [bobble, tr("If Grimfin ever catches you, I'll splash him right in the eye! Once, anyway.", 'Если Гримфин тебя поймает, я плесну ему прямо в глаз! Ну, один разок.')],
      ]);
      this.inv.delete('ball');
      this.bobbleHelped = true;
      this.refreshInventory();
      this.sound.chime([0, 7, 12, 19]);
      this.hearts(this.level!.actors.get('bobble')!.position);
      this.ui.toast(tr('Bobble will come along and save you once from Grimfin!', 'Бобл пойдёт с тобой и один раз спасёт от Гримфина!'));
      this.refreshQuests();
      return;
    }
    if (!this.bobbleMet) {
      this.bobbleMet = true;
      await this.ui.say([
        [bobble, tr('Sniff. My ball bounced onto the little island in the pond.', 'Хнык. Мой мячик ускакал на островок в пруду.')],
        [bobble, tr("I'm too little to swim out there. Could you get it for me?", 'Я слишком маленький, чтобы туда доплыть. Достанешь его мне?')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[bobble, tr("There's an ice block near the pond. Maybe it could be a stepping-stone?", 'Возле пруда есть ледяной блок. Может, из него выйдет мостик?')]]);
  }

  private async searchIgloo() {
    const { nar } = this.S;
    if (!this.inv.has('lantern')) return this.ui.say([[nar, tr("It's pitch dark inside the igloo. You'd need a light to see anything.", 'В иглу темно, хоть глаз выколи. Без света ничего не разглядеть.')]]);
    if (this.yarnFound) return this.ui.say([[nar, tr('Just snow, and a very surprised beetle.', 'Только снег и очень удивлённый жучок.')]]);
    this.busy = true;
    tween(500, (k) => (this.lanternPower = 1 + Math.sin(Math.PI * k) * 3), linear);
    await this.ui.say([[nar, tr('You hold the lantern up to the doorway. Something red glints at the back of the igloo...', 'Ты поднимаешь фонарик у входа. В глубине иглу блестит что-то красное...')]]);
    this.yarnFound = true;
    this.give('yarn', tr('You found a ball of red yarn!', 'Находка: клубок красной пряжи!'));
    if (!this.puffinMet) await this.ui.say([[nar, tr('Somebody must be missing this.', 'Наверное, кто-то его ищет.')]]);
    this.busy = false;
  }

  private async pushBlock(id: string) {
    const L = this.level!;
    const b = L.blocks.get(id);
    if (!b) return;
    const d: Cell = [b.cell[0] - this.pos[0], b.cell[1] - this.pos[1]];
    if (Math.abs(d[0]) + Math.abs(d[1]) !== 1) return;
    if (this.isDam(b.cell)) {
      this.sound.bump();
      return this.ui.toast(tr('The ice block is snug in the stream. It is staying put.', 'Ледяной блок плотно сидит в ручье. Пусть там и остаётся.'));
    }
    const t: Cell = [b.cell[0] + d[0], b.cell[1] + d[1]];
    const ch = this.inBounds(t) ? L.grid[t[1]][t[0]] : '#';
    const occupied = [...L.actorCell.entries()].some(([aid, c]) => aid !== id && same(c, t));
    // spring blocks dam streams at their source; they never sink to make floes
    const dam = this.isDam(t) && ch === 's';
    const intoWater = ch === '~' && !L.def.dams;
    if (occupied || !(ch === '.' || ch === 'P' || intoWater || dam)) {
      this.sound.bump();
      const r = await this.ui.ask(this.S.nar, tr("The ice block won't budge that way. Shove it back to where it started?", 'Туда ледяной блок не сдвинуть. Вернуть его на место?'), [tr('Yes, reset it', 'Да, вернуть'), tr('No', 'Нет')]);
      if (r === 0) await this.resetBlock(b);
      return;
    }
    this.record();
    this.busy = true;
    this.sound.slide();
    const from = b.obj.position.clone();
    const to = toWorld(t[0], t[1], LAND_Y);
    const old = b.cell;
    L.grid[old[1]][old[0]] = '.';
    await Promise.all([tween(240, (k) => b.obj.position.lerpVectors(from, to, k), easeInOut), this.step(old)]);
    if (intoWater) {
      this.keep(); // the block becomes a new floe, which undo doesn't take back
      this.sound.splash(0.6);
      await tween(420, (k) => {
        b.obj.position.y = LAND_Y - k * 0.5;
        b.obj.scale.y = Math.max(0.001, 1 - k * 0.9);
      }, easeIn);
      L.root.remove(b.obj);
      L.actorCell.delete(id);
      L.blocks.delete(id);
      L.grid[t[1]][t[0]] = 'o';
      const fg = this.makeFloe(L, t);
      fg.scale.setScalar(0.001);
      await tween(380, (k) => fg.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      this.ui.toast(tr('Splash! The ice block makes a stepping-stone.', 'Плюх! Ледяной блок стал мостиком.'));
      const goal = [...L.items.entries()].find(([, v]) => v.id === b.goal);
      if (goal) {
        const [gx, gz] = goal[0].split(',').map(Number);
        if (!this.path(this.pos, [[gx, gz]])) {
          await wait(500);
          const nb = this.makeBlock(L, id, b.origin);
          L.blocks.set(id, { ...b, cell: b.origin, obj: nb });
          nb.scale.setScalar(0.001);
          this.sound.fold();
          tween(380, (k) => nb.scale.setScalar(Math.max(0.001, k)), easeOutBack);
          this.ui.toast(tr('Crack! A fresh block of ice pops up where the first one was.', 'Хрусть! На месте первого блока появился новый.'));
        }
      }
    } else {
      b.cell = t;
      L.grid[t[1]][t[0]] = 'K';
      L.actorCell.set(id, t);
      if (dam) await this.dammed(L.streams.findIndex((st) => same(st.dam, t)));
    }
    this.busy = false;
  }

  private async resetBlock(b: Block) {
    const L = this.level!;
    if (same(b.cell, b.origin)) return;
    if (same(this.pos, b.origin)) {
      this.ui.toast(tr('Step off that spot first.', 'Сначала сойди с этого места.'));
      return;
    }
    L.grid[b.cell[1]][b.cell[0]] = '.';
    await tween(260, (k) => b.obj.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
    b.cell = b.origin;
    b.obj.position.copy(toWorld(b.origin[0], b.origin[1], LAND_Y));
    L.grid[b.origin[1]][b.origin[0]] = 'K';
    L.actorCell.set(b.id, b.origin);
    this.sound.fold();
    await tween(320, (k) => b.obj.scale.setScalar(Math.max(0.001, k)), easeOutBack);
  }

  private async atDock() {
    const { nar, pip, pebble } = this.S;
    const L = this.level!;
    if (!this.talked) {
      await this.ui.say([[nar, tr('The little dock creaks over the cold water. Perhaps those penguins know where you are headed.', 'Маленький причал поскрипывает над холодной водой. Может, те пингвины знают, куда тебе дальше.')]]);
      return;
    }
    if (!this.inv.has('boat')) {
      await this.ui.say([[pip, tr("We can't sail without Pebble's boat! It's on the little island in the bottom-left corner.", 'Без кораблика Гальки нам не уплыть! Он на островке в левом нижнем углу.')]]);
      return;
    }
    this.busy = true;
    const [a, b] = L.def.dockFriends ?? [[this.pos[0] - 1, this.pos[1] - 1], [this.pos[0] - 1, this.pos[1] + 1]];
    for (const [id, ch, to] of [['pip', 'A', a], ['pebble', 'B', b]] as const) {
      const old = L.actorCell.get(id);
      if (old) L.grid[old[1]][old[0]] = '.';
      L.grid[to[1]][to[0]] = ch;
    }
    await Promise.all([this.hopActor('pip', a), this.hopActor('pebble', b)]);
    const prompt = this.fish
      ? tr(`Lantern, boat and ${this.fish} fish, all packed! Shall we set sail for Grimfin's Cove?`, `Фонарик, кораблик и ${fishes(this.fish)} — всё собрано! Отплываем в бухту Гримфина?`)
      : tr('We have the boat, but no fish for Grimfin. Auntie Puffin might help. Set sail anyway?', 'Кораблик есть, а рыбы для Гримфина нет. Может, тётушка Тупик поможет. Всё равно отплываем?');
    const choice = await this.ui.ask(pebble, prompt, [tr('Set sail!', 'Отплываем!'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[pip, tr('Hold on to your hood!', 'Держи капюшон!')]]);
      this.finish?.();
    } else {
      this.busy = false;
    }
  }

  // ---------------------------------------------------------------- Grimfin

  private get orcaPv() {
    return this.level!.actors.get('orca')!;
  }
  private get orcaInner() {
    return this.orcaPv.userData.inner as THREE.Group;
  }

  private exposed(c: Cell) {
    const L = this.level!;
    if (this.sail) return !this.inSafeZone(c);
    return 'o%'.includes(L.grid[c[1]][c[0]]);
  }

  private inSafeZone(c: Cell) {
    for (const b of this.level!.beacons.values()) if (b.lit && manhattan(b.cell, c) <= SAFE_RADIUS) return true;
    return false;
  }

  private blocksSight(c: Cell) {
    if (!this.inBounds(c)) return true;
    const L = this.level!;
    const ch = L.def.map[c[1]][c[0]];
    return !L.def.water.includes(ch) || ch === 'v';
  }

  private world(): TurnWorld {
    return {
      path: this.opath,
      player: this.pos,
      exposed: this.exposed(this.pos),
      range: this.sightRange,
      gentle: this.gentle,
      blocks: (c) => this.blocksSight(c),
      avoid: (c) => this.inSafeZone(c),
    };
  }

  private initOrca() {
    const def = this.level!.def.orca!;
    this.opath = buildPath(def.lanes);
    const i = def.start % this.opath.cells.length;
    this.orca = { i, pos: this.opath.cells[i], head: this.opath.heads[i], alert: false, distracted: 0 };
  }

  private faceOrca() {
    if (this.orca.head[0] !== 0) this.orcaInner.scale.x = this.orca.head[0];
  }

  private async orcaDive() {
    const inner = this.orcaInner;
    const y0 = inner.position.y;
    this.sound.splash(0.35);
    await tween(280, (k) => (inner.position.y = y0 + (DEEP - y0) * k), easeIn);
  }

  private async orcaRise(c: Cell) {
    const pv = this.orcaPv, inner = this.orcaInner;
    pv.position.copy(toWorld(c[0], c[1], 0));
    inner.position.y = DEEP;
    inner.rotation.z = 0;
    pv.visible = true;
    this.sound.splash(0.4);
    await tween(360, (k) => (inner.position.y = DEEP + (SURFACE - DEEP) * k), easeOutBack);
  }

  private async orcaSwim(from: Cell, to: Cell) {
    const pv = this.orcaPv;
    this.sound.swim();
    const a = toWorld(from[0], from[1]), b = toWorld(to[0], to[1]);
    await tween(200, (k) => {
      pv.position.x = a.x + (b.x - a.x) * k;
      pv.position.z = a.z + (b.z - a.z) * k;
    }, easeInOut);
  }

  private orcaTop() {
    return this.orcaPv.position.clone().add(new THREE.Vector3(0, 1.1, 0.1));
  }

  private async orcaTurn(): Promise<boolean> {
    const o = this.orca;
    const prev = o.pos;
    const wasAlert = o.alert;
    const r = orcaStep(o, this.world());
    switch (r) {
      case 'munch':
        this.orcaInner.rotation.z = o.distracted % 2 ? 0.07 : -0.07;
        this.sound.munch();
        break;
      case 'done-munching':
        this.orcaInner.rotation.z = 0;
        await this.orcaDive();
        this.ui.toast(tr('Grimfin finished his fish… and he is still hungry.', 'Гримфин доел рыбку… и всё ещё голоден.'));
        break;
      case 'lost':
        this.popBubble(cachedArt('question', A.question), this.orcaTop());
        this.sound.blip(150);
        this.ui.toast(tr('Grimfin lost sight of you. Phew!', 'Гримфин тебя потерял. Фух!'));
        break;
      case 'caught':
      case 'moved':
      case 'spotted':
        if (!wasAlert) {
          if (!o.pos) {
            if (prev) await this.orcaDive();
          } else if (!prev) await this.orcaRise(o.pos);
          else await this.orcaSwim(prev, o.pos);
        }
        this.faceOrca();
        if (r === 'spotted') {
          this.popBubble(cachedArt('bang', A.bang), this.orcaTop());
          this.sound.growl();
          this.shake = 0.12;
          this.ui.toast(tr('Grimfin spotted you! Hop out of his sight, or he charges next turn!', 'Гримфин тебя заметил! Скорее прячься, или на следующем ходу он бросится!'));
        }
        if (r === 'caught') {
          this.catches++;
          if (this.bobbleHelped && !this.bobbleSplashUsed) {
            await this.bobbleSave();
            return false;
          }
          await this.caughtSeq();
          return true;
        }
        break;
    }
    this.updateRings();
    // bubbles under the floes where he is about to come up
    if ([...this.level!.rings.values()].some((r) => r.visible)) this.sound.bubbles();
    this.updateGaze();
    this.refreshQuests();
    return false;
  }

  private hideRings() {
    this.level?.rings.forEach((r) => (r.visible = false));
  }

  private updateRings() {
    const L = this.level!;
    this.hideRings();
    const o = this.orca;
    if (!L.def.orca || o.distracted > 0 || this.tuckFree || o.alert) return;
    const ni = (o.i + 1) % this.opath.cells.length;
    const next = this.opath.cells[ni];
    if (!next || this.inSafeZone(next)) return;
    for (const [k, ring] of L.rings) {
      const [x, z] = k.split(',').map(Number);
      if (manhattan([x, z], next) <= 1) ring.visible = true;
    }
  }

  private hideGaze() {
    this.gaze.forEach((m) => (m.visible = false));
  }

  /** Show where Grimfin's spyglass will point next turn (or, in red, where he is staring now). */
  private updateGaze() {
    this.hideGaze();
    const L = this.level;
    const o = this.orca;
    if (!L?.def.orca || o.distracted > 0 || (L.def.mode === 'walk' && this.tuckFree)) return;
    let from: Cell | null, head: Cell;
    if (o.alert && o.pos) {
      from = o.pos;
      head = o.head;
      this.gazeMat.color.set(0xff8a6a);
    } else {
      const ni = (o.i + 1) % this.opath.cells.length;
      from = this.opath.cells[ni];
      head = this.opath.heads[ni];
      if (from && this.inSafeZone(from)) from = null;
      this.gazeMat.color.set(0xffe58a);
    }
    if (!from) return;
    const cells = sightCells(from, head, this.sightRange, (c) => this.blocksSight(c));
    cells.slice(0, this.gaze.length).forEach((c, i) => {
      const m = this.gaze[i];
      m.position.copy(toWorld(c[0], c[1], this.sail ? 0.58 : this.cellY(c) + 0.016));
      m.visible = true;
    });
  }

  private async bobbleSave() {
    this.busy = true;
    this.bobbleSplashUsed = true;
    const { bobble, grim } = this.S;
    const inner = this.orcaInner;
    this.sound.splash(1);
    this.shake = 0.2;
    await tween(400, (k) => (inner.rotation.z = Math.sin(k * Math.PI * 4) * 0.2), linear);
    await this.ui.say([
      [bobble, tr('Hey, big bully! SPLAAASH!', 'Эй, задира! ПЛЮ-У-УХ!')],
      [grim, tr('Blub! My EYE! Who threw a whole puddle at me?!', 'Буль! Мой ГЛАЗ! Кто швырнул в меня целую лужу?!')],
    ]);
    inner.rotation.z = 0;
    await this.orcaDive();
    this.hearts(this.player.position, 5);
    this.orca.pos = null;
    this.orca.alert = false;
    this.orca.i = farLaneBefore(this.opath, this.pos);
    this.ui.toast(tr("Bobble's splash sent Grimfin under. Keep going!", 'От плюха Бобла Гримфин ушёл под воду. Вперёд!'));
    this.updateRings();
    this.updateGaze();
    this.refreshQuests();
    this.busy = false;
  }

  /** Where a catch sends you: the last dry place or lit lighthouse you passed. */
  private returnPoint(): Cell {
    const L = this.level!;
    if (this.sail) return this.checkpoint ?? L.start;
    const cps = L.def.checkpoints ?? [L.start];
    let best = cps[0];
    for (const c of cps) if (c[0] <= this.pos[0] && c[0] >= best[0]) best = c;
    return best;
  }

  private async caughtSeq() {
    this.busy = true;
    const { grim } = this.S;
    const pv = this.orcaPv, inner = this.orcaInner;
    const from = pv.position.clone();
    const target = this.player.position.clone();
    this.sound.growl();
    if (target.x !== from.x) inner.scale.x = target.x > from.x ? 1 : -1;
    await tween(420, (k) => {
      pv.position.x = from.x + (target.x - from.x) * k * 0.7;
      pv.position.z = from.z + (target.z - from.z) * k * 0.7;
      inner.position.y = SURFACE + Math.sin(Math.PI * k) * 0.75;
      inner.rotation.z = Math.sin(Math.PI * k) * 0.35 * inner.scale.x;
    }, easeInOut);
    this.sound.splash();
    this.shake = 0.3;
    await tween(260, (k) => this.player.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
    const back = this.returnPoint();
    this.pos = [...back];
    this.player.position.copy(toWorld(back[0], back[1], this.cellY(back)));
    if (this.follower) this.follower.position.copy(toWorld(back[0] - 1, back[1], 0.02));
    pv.position.copy(from);
    inner.rotation.z = 0;
    await tween(360, (k) => this.player.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    await this.ui.say([[grim, pick([
      tr('HAR! Off my floes, little paper thing!', 'ХА! Прочь с моих льдин, бумажная мелюзга!'),
      tr('Splash! Back you go!', 'Плюх! А ну назад!'),
      tr('Nobody sneaks past Grimfin! HAR HAR HAR!', 'Мимо Гримфина никто не проскользнёт! ХА-ХА-ХА!'),
      tr('I spy, with my little spyglass... YOU!', 'Вижу-вижу в подзорную трубу... ТЕБЯ!'),
    ])]]);
    await this.orcaDive();
    this.orca.pos = null;
    this.orca.alert = false;
    this.orca.i = farLaneBefore(this.opath, this.pos);
    this.updateRings();
    this.updateGaze();
    this.refreshQuests();
    this.ui.toast(touch
      ? tr('Oops! Tap ⟲ to take that hop back.', 'Ой! Нажми ⟲, чтобы отменить этот ход.')
      : tr('Oops! Press Z (or ⟲) to take that hop back.', 'Ой! Нажми Z (или ⟲), чтобы отменить этот ход.'));
    this.busy = false;
  }

  /** The fish button (or F): toss into a nearby fishing hole, or overboard when sailing. */
  useFish() {
    const L = this.level;
    if (!L || this.busy || this.walking || this.ui.open) return;
    if (this.fish <= 0) {
      this.ui.toast(tr('Your fish bucket is empty.', 'Ведёрко с рыбой пусто.'));
      return;
    }
    if (!L.def.orca) {
      this.ui.toast(tr('Save your fish for Grimfin!', 'Прибереги рыбу для Гримфина!'));
      return;
    }
    if (!this.sail) {
      for (const [id, c] of L.actorCell) if (id.startsWith('hole') && manhattan(c, this.pos) === 1) return this.go(c, id);
      this.ui.toast(tr('Stand next to a fishing hole (the little flags) to toss a fish.', 'Чтобы бросить рыбку, встань рядом с лункой (у флажка).'));
      return;
    }
    // Overboard: the open water beside the boat, as far from the lighthouses' light as possible.
    const spots = DIRS.map((d): Cell => [this.pos[0] + d[0], this.pos[1] + d[1]])
      .filter((c) => this.inBounds(c) && '~*c'.includes(L.grid[c[1]][c[0]]) && !this.inSafeZone(c));
    if (!spots.length) {
      this.ui.toast(tr("Grimfin won't come this close to a shining lighthouse anyway.", 'Гримфин и так не подплывёт к светящемуся маяку.'));
      return;
    }
    this.walking = true;
    this.log({ f: spots[0] });
    this.tossFish(spots[0]).finally(() => {
      this.walking = false;
      this.save();
    });
  }

  private async tossFish(hole: Cell) {
    const L = this.level!;
    if (this.fish <= 0) {
      return this.ui.say([[this.S.nar, this.puffinHelped ? tr('Your bucket is empty. Time your hops with the glowy squares instead.', 'Ведёрко пусто. Придётся прыгать, следя за светящимися квадратиками.') : tr("You haven't got any fish. Time your hops with the glowy squares instead.", 'Рыбы у тебя нет. Придётся прыгать, следя за светящимися квадратиками.')]]);
    }
    this.record();
    this.busy = true;
    this.fish--;
    if (!this.fish) this.inv.delete('fish');
    this.refreshInventory();
    this.face(hole);
    const f = makeCutout(A.fish(), 0.2, 4);
    L.root.add(f);
    const a = this.player.position.clone().add(new THREE.Vector3(0, 0.35, 0));
    const b = toWorld(hole[0], hole[1], 0.03);
    this.sound.rustle(0.6);
    await tween(600, (k) => {
      f.position.lerpVectors(a, b, k);
      f.position.y += Math.sin(Math.PI * k) * 0.9;
      f.rotation.z = k * 6;
    }, linear);
    L.root.remove(f);
    this.sound.splash(0.5);
    const o = this.orca;
    const fresh = o.distracted === 0 || !o.pos || !same(o.pos, hole);
    if (o.pos && fresh) await this.orcaDive();
    o.distracted = Math.min(FISH_TURNS * 2, o.distracted + FISH_TURNS);
    o.alert = false;
    o.pos = hole;
    if (fresh) {
      await this.orcaRise(hole);
      this.orcaInner.scale.x = 1;
    }
    this.hearts(b, 3);
    this.ui.toast(fresh ? tr('Munch munch munch… Grimfin is busy!', 'Ням-ням-ням… Гримфин занят!') : tr('Another fish! Grimfin will be busy even longer.', 'Ещё рыбка! Гримфин будет занят ещё дольше.'));
    this.updateRings();
    this.updateGaze();
    this.refreshQuests();
    this.busy = false;
  }

  // ---------------------------------------------------------------- chapter two: Tuck

  private async freeTuck() {
    this.busy = true;
    this.tuckFree = true;
    this.hideRings();
    this.hideGaze();
    this.refreshQuests();
    const L = this.level!;
    const F = L.def.finale!;
    const { nar, pip, pebble, tuck, grim, bobble } = this.S;
    const tuckPv = L.actors.get('tuck')!;
    const cage = L.actors.get('cage')!;
    await this.ui.say([[tuck, tr('You came! You really came!', 'Ты здесь! Ты правда здесь!')], [tuck, tr('Quick, pull the knot on the cage door!', 'Скорее, дёрни узелок на дверце клетки!')]]);
    this.sound.rustle(1.2);
    this.sound.fold();
    await tween(520, (k) => (cage.rotation.x = (-Math.PI / 2) * k), easeIn);
    const [sad, happy] = tuckPv.userData.faces as THREE.Group[];
    sad.visible = false;
    happy.visible = true;
    L.idlers.push({ obj: happy, phase: 0, kind: 'waddle' });
    this.sound.chime([0, 4, 7, 12, 16]);
    this.hearts(tuckPv.position, 9);
    await tween(320, (k) => (happy.position.y = Math.sin(Math.PI * k) * 0.3), linear);
    await this.ui.say([[tuck, tr('Free! Free as a snowflake!', 'Свобода! Я свободен, как снежинка!')]]);

    // Grimfin isn't done yet
    const o = this.orca;
    if (o.pos) await this.orcaDive();
    o.distracted = 0;
    this.sound.growl();
    this.shake = 0.4;
    await this.orcaRise(F.orcaRise);
    this.orcaInner.scale.x = 1;
    o.pos = F.orcaRise;
    this.popBubble(cachedArt('bang', A.bang), this.orcaTop());
    await this.ui.say([
      [grim, tr('HAR! You think you can just sail away?', 'ХА! Думаете, можно просто взять и уплыть?')],
      [grim, tr('My fog bank lies between you and home. Nobody finds their way through it. NOBODY!', 'Между вами и домом лежит мой туман. Сквозь него никто не найдёт дорогу. НИКТО!')],
      [grim, tr('This isn’t over, little paper thing!', 'Это ещё не конец, бумажная мелюзга!')],
    ]);
    await this.orcaDive();
    this.orcaPv.visible = false;
    o.pos = null;

    // Pip and Pebble (and Bobble) paddle over to fetch everyone
    const boat = L.actors.get('boat')!;
    const bc = L.actorCell.get('boat')!;
    const riders = ['pip', 'pebble', ...(this.bobbleHelped ? ['bobble'] : [])];
    await Promise.all(riders.map((r) => this.hopActor(r, bc)));
    const riderPvs = riders.map((r) => L.actors.get(r)!);
    const b0 = boat.position.clone();
    const b1 = toWorld(F.boatTo[0], F.boatTo[1], 0.03);
    this.sound.rustle(1);
    const offsets = [new THREE.Vector3(-0.2, 0.12, 0.02), new THREE.Vector3(0.18, 0.12, 0.04), new THREE.Vector3(0, 0.1, 0.08)];
    await tween(3200, (k) => {
      boat.position.lerpVectors(b0, b1, k);
      boat.position.y += Math.abs(Math.sin(k * Math.PI * 7)) * 0.05;
      riderPvs.forEach((r, i) => r.position.copy(boat.position).add(offsets[i]));
    }, easeInOut);
    const cheer: Line[] = [
      [pip, tr('TUCK!', 'ТУК!')],
      [pebble, tr('We knew you could do it!', 'Мы знали, что у тебя получится!')],
      [tuck, tr('Thank you, friend. Now... how do we get home through all that fog?', 'Спасибо, друг. А теперь... как же мы доберёмся домой сквозь этот туман?')],
    ];
    if (this.bobbleHelped) cheer.push([bobble, tr('With a lantern, silly!', 'С фонариком, глупенький!')]);
    else cheer.push([pip, tr('With a lantern, of course!', 'С фонариком, конечно!')]);
    await this.ui.say(cheer);
    this.hearts(tuckPv.position, 6);
    await this.ui.say([[nar, this.bobbleHelped
      ? tr('So everyone squeezed into the little paper boat, and pushed off into the fog, with Bobble paddling bravely behind.', 'И все уместились в бумажном кораблике и отчалили в туман, а Бобл храбро поплыл следом.')
      : tr('So everyone squeezed into the little paper boat, and pushed off into the fog.', 'И все уместились в бумажном кораблике и отчалили в туман.')]]);
    this.finish?.();
  }

  // ---------------------------------------------------------------- chapter three: lighthouses

  private async wakeLighthouse(id: string) {
    const L = this.level!;
    const b = L.beacons.get(id)!;
    if (b.lit) return this.ui.say([[this.S.light, tr('All lit and wide awake! Off you go, little boat.', 'Горю и совсем не сплю! Плыви, кораблик.')]]);
    if (this.lanternCovered) {
      return this.ui.say([[this.S.nar, touch
        ? tr('You need to uncover your lantern to wake a lighthouse. Tap the 🏮 button.', 'Чтобы разбудить маяк, открой фонарик. Нажми кнопку 🏮.')
        : tr('You need to uncover your lantern to wake a lighthouse. Press L.', 'Чтобы разбудить маяк, открой фонарик. Нажми L.')]]);
    }
    this.busy = true;
    b.lit = true;
    this.checkpoint = [...this.pos];
    const [sleepy, awake] = b.pv.userData.faces as THREE.Group[];
    this.sound.flare();
    tween(500, (k) => (this.lanternPower = 1 + Math.sin(Math.PI * k) * 4), linear);
    await tween(300, (k) => sleepy.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
    sleepy.visible = false;
    awake.visible = true;
    awake.scale.setScalar(0.001);
    await tween(420, (k) => awake.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    tween(800, (k) => (b.light.intensity = 3.5 * k), easeOut);
    this.reveal(b.cell, 4.8);
    this.hearts(b.pv.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 6);
    const n = [...L.beacons.values()].filter((x) => x.lit).length;
    const yawns = [
      tr('Mmh? Oh! A light! I was having the loveliest nap.', 'М-м? Ой! Огонёк! Мне снился такой чудесный сон.'),
      tr('Hm-hmm? Is it night already? Shining now, shining!', 'Хм-м? Уже ночь? Свечу-свечу!'),
      tr('*yaaawn* Good morning! Er, good night! I mean: I am ON!', '*зева-а-аю* Доброе утро! То есть спокойной ночи! В общем, я ГОРЮ!'),
    ];
    await this.ui.say([[this.S.light, yawns[(n - 1) % yawns.length]]]);
    if (n === L.beacons.size) {
      this.gateOpen = true;
      const gate = L.actors.get('gate');
      if (gate) await tween(600, (k) => (gate.rotation.x = (-Math.PI / 2) * k), easeIn);
      this.sound.chime([0, 4, 7, 12, 16, 19]);
      this.reveal([21, 7], 3);
      await this.ui.say([[this.S.pip, tr('All three are shining! Listen, the harbour gate is opening! Home is that way →', 'Все три светят! Слышите? Ворота гавани открываются! Дом вон там →')]]);
    } else {
      this.ui.toast(tr(`Lighthouse awake! ${n}/${L.beacons.size}. Grimfin keeps clear of its light.`, `Маяк проснулся! ${n}/${L.beacons.size}. Гримфин держится подальше от его света.`));
    }
    this.updateRings();
    this.updateGaze();
    this.refreshQuests();
    this.busy = false;
  }

  // ---------------------------------------------------------------- finale

  private async finale() {
    this.busy = true;
    this.hideRings();
    this.hideGaze();
    const L = this.level!;
    const F = L.def.finale!;
    const { nar, pip, pebble, tuck, grim, bobble, puffin } = this.S;

    const o = this.orca;
    if (o.pos) await this.orcaDive();
    o.distracted = 0;
    this.sound.growl();
    this.shake = 0.4;
    await this.orcaRise(F.orcaRise);
    this.orcaInner.scale.x = 1;
    o.pos = F.orcaRise;
    this.popBubble(cachedArt('bang', A.bang), this.orcaTop());
    await this.ui.say([
      [grim, tr('HAR! Found your way through my fog, did you?', 'ХА! Нашли дорогу сквозь мой туман, да?')],
      [grim, tr("Well, you're not getting into that harbour. Not while Grimfin is around!", 'Но в гавань вам не попасть. Пока здесь Гримфин — ни за что!')],
    ]);
    await this.ui.ask(nar, tr('Grimfin rears up between you and home. The lantern flickers in your mittens…', 'Гримфин встаёт на дыбы между тобой и домом. Фонарик мерцает в твоих варежках…'), [tr('Raise the lantern high!', 'Поднять фонарик повыше!')]);

    this.lanternCovered = false;
    this.onLantern(false);
    this.sound.flare();
    this.shake = 0.3;
    this.camWide = true;
    const big = L.actors.get('bigLighthouse');
    if (big) {
      const [s, a] = big.userData.faces as THREE.Group[];
      s.visible = false;
      a.visible = true;
    }
    tween(700, (k) => {
      this.hopper.position.y = k * 0.35;
      this.lanternPower = 1 + k * 6;
      if (L.bigLight) L.bigLight.intensity = 6 * k;
    }, easeOut);
    tween(1200, (k) => (this.camLift = k), easeInOut);
    if (L.fog) this.reveal([COLS / 2, ROWS / 2], 30);
    L.shadows.forEach((s, i) => tween(1000, (k) => s.scale.setScalar(Math.max(0.001, k)), easeOutBack, 500 + i * 160));
    await wait(1900 + L.shadows.length * 120);
    const scared: Line[] = [[grim, tr('W-w-what?! A GIANT penguin army?!', 'Ч-ч-что?! ГИГАНТСКАЯ армия пингвинов?!')]];
    if (this.puffinHelped) scared.push([grim, tr('And a GIANT PUFFIN?! With KNITTING NEEDLES?!', 'И ГИГАНТСКИЙ ТУПИК?! Со СПИЦАМИ?!')]);
    if (this.bobbleHelped) scared.push([grim, tr('And a GIANT... wait, is that the little seal? He looks ENORMOUS!', 'И ГИГАНТСКИЙ... погодите, это что, тот малыш-тюлень? Да он ОГРОМНЫЙ!')]);
    if (this.walrusHelped) scared.push([grim, tr('And a GIANT WALRUS?! In SPECTACLES?! He can see me PERFECTLY!', 'И ГИГАНТСКИЙ МОРЖ?! В ОЧКАХ?! Он же видит меня НАСКВОЗЬ!')]);
    if (this.foxHelped) scared.push([grim, tr('And a GIANT FOX?! Is she... smiling at me?!', 'И ГИГАНТСКАЯ ЛИСА?! Она что... мне улыбается?!')]);
    scared.push([grim, tr('I just remembered I have to be fierce somewhere else. Very far away. Goodbye!', 'Я тут вспомнил, что мне надо быть грозным где-нибудь в другом месте. Очень далеко. До свидания!')]);
    await this.ui.say(scared);
    const pv = this.orcaPv, inner = this.orcaInner;
    const z0 = pv.position.z;
    this.sound.splash();
    inner.scale.x = -1;
    await tween(1000, (k) => {
      pv.position.z = z0 + k * 2.5;
      inner.position.y = SURFACE + (DEEP - SURFACE) * k;
    }, easeIn);
    pv.visible = false;
    o.pos = null;
    await tween(1000, (k) => {
      this.hopper.position.y = 0.35 * (1 - k);
      this.lanternPower = 7 - 6 * k;
      L.shadows.forEach((s) => s.scale.setScalar(Math.max(0.001, 1 - k)));
      this.camLift = 1 - k;
    }, easeInOut);

    // Morning comes.
    this.sound.chime([0, 4, 7, 11, 12, 16]);
    await tween(3500, (k) => (this.dawn = k), easeInOut);
    this.camWide = false;

    // Everyone hops ashore.
    this.boatRig.children.slice(1).forEach((c) => (c.visible = false));
    const friends: [string, HTMLCanvasElement, number][] = [['pip', this.art.pip, 0.82], ['pebble', this.art.pebble, 0.78], ['tuck', this.art.tuck, 0.78]];
    const spots = F.spots.filter((c) => !same(c, this.pos));
    const ashore: THREE.Group[] = [];
    for (const [i, [id, art, h]] of friends.entries()) {
      const pvF = this.actor(L, id, art, h, this.pos, 0, 'waddle');
      pvF.visible = true;
      pvF.rotation.x = 0;
      pvF.position.copy(this.player.position);
      ashore.push(pvF);
      await this.hopActor(id, spots[i]);
    }
    if (this.follower) {
      const f = this.follower, f0 = f.position.clone(), f1 = toWorld(spots[3][0], spots[3][1], LAND_Y);
      await tween(500, (k) => {
        f.position.lerpVectors(f0, f1, k);
        f.position.y += Math.sin(Math.PI * k) * 0.4;
      }, linear);
      ashore.push(f);
    }
    const lines: Line[] = [
      [pip, tr('HOME!', 'ДОМА!')],
      [tuck, tr('Thank you, friend. You were braver than a whole army of penguins.', 'Спасибо, друг. Ты храбрее целой армии пингвинов.')],
      [pebble, tr('...even a GIANT one.', '...даже ГИГАНТСКОЙ.')],
    ];
    if (this.puffinHelped) {
      lines.push([puffin, tr('Tuck! Come here, dear. I finished your welcome-home scarf!', 'Тук! Иди сюда, дорогой. Я довязала тебе шарф!')]);
      lines.push([tuck, tr('It is the cosiest scarf in the whole book!', 'Это самый уютный шарф во всей книжке!')]);
    }
    if (this.bobbleHelped) lines.push([bobble, tr('Did you see my splash? Did you SEE it? And I swam ALL the way home!', 'Видели мой плюх? Вы ВИДЕЛИ? И я сам доплыл до САМОГО дома!')]);
    await this.ui.say(lines);
    const puffinPv = L.actors.get('puffin');
    if (puffinPv) ashore.push(puffinPv);
    this.sound.chime([0, 4, 7, 12, 7, 12, 16, 19]);
    const jumpers = [...ashore, this.player];
    for (let j = 0; j < 3; j++) {
      this.hearts(this.player.position, 4);
      await Promise.all(jumpers.map((pvj, i) => {
        const y0 = pvj.position.y;
        return tween(300, (k) => (pvj.position.y = y0 + Math.sin(Math.PI * k) * 0.25), linear, i * 60);
      }));
    }
    await this.ui.say([[nar, tr('And so, with a lantern held high and your friends at your side, you came home across the folded sea, just as the sun came up.', 'Так, с высоко поднятым фонариком, все друзья вместе вернулись домой по сложенному бумажному морю — как раз когда взошло солнце.')]]);
    this.finish?.();
  }

  // ---------------------------------------------------------------- chapter two: the glacier

  private async introGlacier() {
    const { nar, pip, pebble } = this.S;
    await this.ui.say([
      [nar, tr("The little boat bumped ashore at the foot of a great glittering glacier. Grimfin's Cove lay somewhere on the other side.", 'Кораблик ткнулся в берег у подножия огромного сверкающего ледника. Бухта Гримфина лежала где-то по ту сторону.')],
      [pebble, tr("The wind's too strong to sail round the point! We'll paddle the long way and meet you on the far side.", 'Ветер слишком сильный, мыс не обогнуть! Мы поплывём в обход и встретим тебя на той стороне.')],
      [nar, tr('...and in no time at all, two small penguins were waving from across the ice.', '...и очень скоро два маленьких пингвина уже махали с той стороны льда.')],
      [pip, tr("Over here! Careful, it's slippery: once you start sliding, you won't stop until you bump into something!", 'Мы тут! Осторожно, скользко: как поедешь — не остановишься, пока во что-нибудь не врежешься!')],
      [pebble, tr('Rocks and snowbanks make good brakes. And little snowy patches stop you too.', 'Камни и сугробы — отличные тормоза. И снежные островки тоже останавливают.')],
      [nar, touch
        ? tr('Tap in a direction to slide that way. Each tap is one slide.', 'Нажми в нужную сторону, чтобы скатиться туда. Одно нажатие — одно скольжение.')
        : tr('Click in a direction, or press an arrow key, to slide that way. Each click is one slide.', 'Нажми в нужную сторону или стрелку на клавиатуре, чтобы скатиться туда. Одно нажатие — одно скольжение.')],
    ]);
  }

  private async talkWalrus() {
    const { walrus } = this.S;
    if (this.level!.def.id === 'party') {
      return this.ui.say([[walrus, this.partyStep > 1
        ? tr('Watch this! Wiggle, wiggle, and... TWIRL!', 'Смотрите! Покачаться, покачаться и... ПОВОРОТ!')
        : tr("I'm saving my marvellous dance for the party. And I can see everyone's lovely faces!", 'Свой чудесный танец я берегу для праздника. И я вижу все ваши милые мордашки!')]]);
    }
    if (this.walrusHelped) return this.ui.say([[walrus, tr('Lovely day for a slide! Mind the rocks.', 'Чудесный денёк, чтобы покататься! Берегись камней.')]]);
    if (this.inv.has('specs')) {
      await this.ui.say([[walrus, tr('Is that... my spectacles? Oh, you kind little blur!', 'Это... мои очки? Ах ты, доброе маленькое пятнышко!')]]);
      this.inv.delete('specs');
      this.walrusHelped = true;
      const pv = this.level!.actors.get('walrus')!;
      const [blur, sharp] = pv.userData.faces as THREE.Group[];
      this.sound.chime([0, 4, 7, 12]);
      await tween(200, (k) => blur.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
      blur.visible = false;
      sharp.visible = true;
      sharp.scale.setScalar(0.001);
      await tween(320, (k) => sharp.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      this.hearts(pv.position, 6);
      await this.ui.say([
        [walrus, tr('Ah! Now I can see! A small explorer, a big glacier and a lovely blue sky.', 'Ах! Теперь вижу! Маленькую путешественницу, большой ледник и чудесное голубое небо.')],
        [walrus, tr('Here, have a sardine from my lunchbox. Grimfin can never resist a sardine.', 'Вот, возьми сардинку из моего обеда. Гримфин перед сардинкой не устоит.')],
        [walrus, tr("And if there's ever a party, count me in. I do a marvellous dance!", 'А если будет праздник — зовите меня. Я чудесно танцую!')],
      ]);
      this.fish++;
      this.inv.add('fish');
      this.refreshInventory();
      this.ui.toast(tr('Grandpa Walrus gave you a sardine! +1 fish', 'Дедушка Морж дал тебе сардинку! +1 рыбка'));
      this.refreshQuests();
      return;
    }
    if (!this.walrusMet) {
      this.walrusMet = true;
      await this.ui.say([
        [walrus, tr('Hello? Is somebody there? You look like a small red blur.', 'Ау? Тут кто-то есть? Вижу только маленькое красное пятнышко.')],
        [walrus, tr('My spectacles slipped off my nose and slid away across the ice. Everything looks like a blurry sardine!', 'Мои очки соскользнули с носа и уехали по льду. Всё вокруг как размытая сардинка!')],
        [walrus, tr('They must have stopped somewhere out there. Could you fetch them for an old walrus?', 'Наверное, они где-то там остановились. Принесёшь их старому моржу?')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[walrus, tr('They went swish... swish... CLONK. Somewhere near a rock, I think.', 'Они поехали: вжик... вжик... БУМ. Где-то у камня, наверное.')]]);
  }

  private async talkFox() {
    const { fox } = this.S;
    if (this.level!.def.winter) return this.talkFoxWinter();
    if (this.level!.def.id === 'party') {
      return this.ui.say([[fox, tr("My kits are so excited, they can't sit still! They sniffed out a piece of bunting all by themselves.", 'Мои лисята так волнуются, что не могут усидеть на месте! Они сами нашли по запаху кусочек флажков.')]]);
    }
    if (this.foxHelped) return this.ui.say([[fox, tr('Thank you! All three are curled up for their nap.', 'Спасибо тебе! Все трое уже свернулись клубочком и спят.')]]);
    if (!this.foxMet) {
      this.foxMet = true;
      const lines: Line[] = [
        [fox, tr("Oh, hello! My three kits are playing hide-and-seek on the glacier, and it's nearly nap time.", 'Ой, здравствуй! Мои трое лисят играют в прятки на леднике, а уже пора спать.')],
        [fox, tr('They always forget to hide their tails. Look for something fluffy poking out!', 'Они вечно забывают спрятать хвостики. Ищи, где торчит что-то пушистое!')],
      ];
      if (this.kitsFound > 0) lines.push([fox, tr(`Oh! You've already found ${this.kitsFound}!`, `Ой! Уже найдено: ${this.kitsFound}!`)]);
      await this.ui.say(lines);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[fox, tr(`${this.kitsFound} of 3 found. The little rascals!`, `Найдено: ${this.kitsFound} из 3. Вот проказники!`)]]);
  }

  private async findKit(id: string) {
    const L = this.level!;
    const pv = L.actors.get(id)!;
    if (pv.userData.found) return this.ui.say([[this.S.kit, tr('Hee hee! You found me already!', 'Хи-хи! А меня уже нашли!')]]);
    pv.userData.found = true;
    this.busy = true;
    this.foxMet = true;
    const [tail, kit] = pv.userData.faces as THREE.Group[];
    const from = L.actorCell.get(id)!;
    this.sound.blip(1300);
    tail.visible = false;
    kit.visible = true;
    kit.scale.setScalar(0.001);
    await tween(360, (k) => {
      kit.scale.setScalar(Math.max(0.001, k));
      kit.position.y = Math.sin(Math.PI * k) * 0.35;
    }, easeOutBack);
    this.hearts(pv.position, 4);
    this.sound.chime([7, 12, 16]);
    const winter = !!L.def.winter;
    await this.ui.say([[this.S.kit, (winter ? [
      tr('Hee hee! We were playing snow-hide-and-seek!', 'Хи-хи! Мы играли в снежные прятки!'),
      tr('Is it the festival yet? Is there cake?', 'А праздник уже скоро? А торт будет?'),
      tr('My tail is all frosty. Brrr!', 'У меня хвостик весь в инее. Бррр!'),
    ] : [
      tr('Hee hee! You found me!', 'Хи-хи! Нашли!'),
      tr('Aww, my tail gave me away again!', 'Ну вот, опять хвостик меня выдал!'),
      tr('Found! Is it nap time already?', 'Нашли! Что, уже пора спать?'),
    ])[this.kitsFound % 3]]]);
    this.kitsFound++;
    // a big happy bound home to Mama
    const mama = L.actorCell.get('fox')!;
    const homes: Cell[] = winter
      ? ([[mama[0] - 1, mama[1]], [mama[0] + 1, mama[1]], [mama[0], mama[1] - 1], [mama[0], mama[1] + 1]] as Cell[]).filter((h) => L.grid[h[1]][h[0]] === '.' && !same(h, this.pos))
      : [[mama[0] - 1, mama[1] + 1], [mama[0] + 1, mama[1] + 1], [mama[0] + 1, mama[1] - 1]];
    const home = winter ? homes[0] : homes[(this.kitsFound - 1) % homes.length];
    const a = pv.position.clone(), b = toWorld(home[0], home[1], LAND_Y);
    this.sound.rustle(0.4);
    await tween(750, (k) => {
      pv.position.lerpVectors(a, b, k);
      pv.position.y += Math.sin(Math.PI * k) * 2.2;
      pv.rotation.y = k * Math.PI * 2;
    }, easeInOut);
    pv.rotation.y = 0;
    L.grid[from[1]][from[0]] = '.';
    L.grid[home[1]][home[0]] = 'j';
    L.actorCell.set(id, home);
    L.idlers.push({ obj: kit, phase: rand() * 6, kind: 'waddle' });
    if (this.kitsFound === 3 && winter) {
      this.foxHelped = true;
      this.hearts(L.actors.get('fox')!.position, 8);
      await this.ui.say([[this.S.fox, tr('All three, safe and snug. Thank you! Now we can all go to the festival together.', 'Все трое целы и в тепле. Спасибо тебе! Теперь мы все вместе пойдём на праздник.')]]);
    } else if (this.kitsFound === 3) {
      this.foxHelped = true;
      this.hearts(L.actors.get('fox')!.position, 8);
      await this.ui.say([
        [this.S.fox, tr('All three home, just in time for their nap. Thank you!', 'Все трое дома, как раз к тихому часу. Спасибо тебе!')],
        [this.S.fox, tr("My kits have the best noses on the page. If you ever lose anything, they'll sniff it out!", 'У моих лисят самые чуткие носы на всей странице. Если что-нибудь потеряется — они найдут по запаху!')],
      ]);
    } else {
      this.ui.toast(tr(`A fox kit! ${this.kitsFound}/3`, `Лисёнок! ${this.kitsFound}/3`));
    }
    this.refreshQuests();
    this.busy = false;
  }

  private async glacierEnd() {
    const { pip, pebble, nar } = this.S;
    this.busy = true;
    await this.ui.say([[pip, tr('You made it! That was the best sliding I have ever seen.', 'Получилось! Лучшего скольжения я в жизни не видел.')]]);
    const someoneWaiting = !this.walrusHelped || !this.foxHelped;
    const choice = await this.ui.ask(pebble, someoneWaiting
      ? tr("Grimfin's Cove is just below. But somebody on the glacier still needs help. Go on anyway?", 'Бухта Гримфина прямо внизу. Но на леднике кому-то ещё нужна помощь. Всё равно идём?')
      : tr("Grimfin's Cove is just below. Ready?", 'Бухта Гримфина прямо внизу. Готовы?'), [tr('To the cove!', 'В бухту!'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[nar, tr('From the top of the glacier, the cove looked very dark indeed...', 'С вершины ледника бухта казалась очень-очень тёмной...')]]);
      this.finish?.();
    } else {
      this.busy = false;
    }
  }

  // ---------------------------------------------------------------- chapter five: the party

  private async introParty() {
    const { nar, pebble, pip, tuck, fox, kit } = this.S;
    const lines: Line[] = [
      [nar, tr('After a long, cosy sleep, the whole shore was up and bustling. There was going to be a party!', 'Все хорошенько выспались, и вот уже весь берег хлопотал. Ведь сегодня праздник!')],
      [tuck, tr('A party? For ME?', 'Праздник? В честь МЕНЯ?')],
      [pebble, tr('A welcome-home party! But the wind blew our paper bunting all over the page.', 'Праздник в честь возвращения! Только ветер разнёс наши бумажные флажки по всей странице.')],
      [pebble, tr('Could you find all three pieces and bring them to me? Then we can hang them up!', 'Найдёшь все три кусочка и принесёшь мне? Тогда мы их развесим!')],
    ];
    if (this.foxHelped) {
      this.bunting = 1;
      lines.push([kit, tr('Hee hee! We sniffed one out on the little island in the bay! Here!', 'Хи-хи! Мы нашли один по запаху на островке в бухте! Держи!')]);
      lines.push([fox, tr('I told you they have the best noses on the page.', 'Я же говорила: у них самые чуткие носы на странице.')]);
    }
    lines.push([pip, tr("Everybody's coming. Well... almost everybody.", 'Придут все. Ну... почти все.')]);
    await this.ui.say(lines);
    this.refreshInventory();
  }

  private async talkParty(who: string) {
    const { pip, pebble } = this.S;
    if (who === 'pebble') {
      if (this.partyStep === 0 && this.bunting >= 3) return this.hangGarland();
      if (this.partyStep === 0) {
        const L = this.level!;
        const onIsland = [...L.items].some(([k, it]) => {
          const [x, z] = k.split(',').map(Number);
          return it.id === 'bunting' && DIRS.every(([dx, dz]) => L.def.water.includes(L.def.map[z + dz]?.[x + dx] ?? '~'));
        });
        return this.ui.say([[pebble, onIsland
          ? tr(`${this.bunting} of 3 so far! One blew all the way out to the little island in the bay.`, `Пока ${this.bunting} из 3! Один улетел аж на островок в бухте.`)
          : tr(`${this.bunting} of 3 so far! The wind blew the others up to the far corners of the page.`, `Пока ${this.bunting} из 3! Остальные ветер унёс в дальние уголки страницы.`)]]);
      }
      if (this.partyStep === 1) return this.ui.say([[pebble, tr("Go on, invite him! Grimfin's at the end of the dock.", 'Ну же, позови его! Гримфин у самого края причала.')]]);
      return this.ui.say([[pebble, tr('Best party ever!', 'Лучший праздник на свете!')]]);
    }
    // Pip and the forgotten present
    if (this.presentFound) return this.ui.say([[pip, tr("You found it! Shh, it's a surprise for later.", 'Нашёлся! Тсс, это сюрприз на потом.')]]);
    if (!this.presentMet) {
      this.presentMet = true;
      await this.ui.say([
        [pip, tr("Psst! I hid Tuck's present inside one of the snowmen, so he wouldn't find it.", 'Тсс! Я спрятал подарок для Тука в снеговика, чтобы он не нашёл.')],
        [pip, tr("...and now I can't remember which snowman. Can you help me look?", '...и теперь не помню, в какого. Поможешь поискать?')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[pip, tr("It's in one of the snowmen, I'm sure! Probably. Almost sure.", 'Он точно в одном из снеговиков! Наверное. Почти точно.')]]);
  }

  private async talkTuckParty() {
    const { tuck } = this.S;
    return this.ui.say([[tuck, pick([
      tr('Everyone did all this for me? I am the luckiest penguin on the page!', 'Это всё для меня? Я самый везучий пингвин на всей странице!'),
      tr('My flippers are still a bit cold from that cage. But my heart is all warm.', 'Ласты ещё немножко мёрзнут после клетки. Зато на сердце тепло.'),
      tr('Do you think Grimfin is lonely out there?', 'Как думаешь, Гримфину там не одиноко?'),
    ])]]);
  }

  private async talkPuffinParty() {
    const { puffin } = this.S;
    if (this.cakeDone) return this.ui.say([[puffin, tr("The cake's all ready, dear. Don't tell Tuck!", 'Торт готов, золотце. Только Туку ни слова!')]]);
    if (this.berries >= 3) {
      this.berries -= 3;
      this.refreshInventory();
      await this.ui.say([[puffin, tr('Three lovely snowberries! Into the bowl... a pinch of fish... and into the oven!', 'Три чудесные ягодки! В миску... щепотку рыбки... и в печку!')]]);
      this.cakeDone = true;
      this.sound.chime([0, 4, 7, 12, 16]);
      const L = this.level!;
      L.cake = this.placeCake(L);
      L.cake.scale.setScalar(0.001);
      await tween(450, (k) => L.cake!.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      this.hearts(L.cake.position, 6);
      await this.ui.say([[puffin, tr("Ta-da! The yummiest fish cake in the whole book. I'll put it on the party table.", 'Та-дам! Самый вкусный рыбный торт во всей книжке. Поставлю его на праздничный стол.')]]);
      this.refreshQuests();
      return;
    }
    if (!this.cakeMet) {
      this.cakeMet = true;
      await this.ui.say([
        [puffin, tr('Oh, there you are, dear! Tuck needs a welcome-home cake, and my fish cake needs snowberries.', 'А вот и ты, золотце! Туку нужен праздничный торт, а моему рыбному торту нужны снежные ягоды.')],
        [puffin, tr('Three of them, from the snowy bushes with the little red dots. Could you pick them for me?', 'Три штучки, с заснеженных кустиков с красными точечками. Соберёшь для меня?')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[puffin, tr(`${this.berries} of 3 snowberries. Keep looking, dear!`, `${this.berries} из 3 ягод. Ищи дальше, золотце!`)]]);
  }

  private placeCake(L: Level) {
    const c = L.def.party!.cake;
    const pv = standee(makeCutout(A.cake(), 0.62, 5));
    pv.position.copy(toWorld(c[0], c[1], LAND_Y));
    L.root.add(pv);
    L.grid[c[1]][c[0]] = 'C';
    return pv;
  }

  private async pickBerries(id: string) {
    const L = this.level!;
    const pv = L.actors.get(id)!;
    const [full, bare] = pv.userData.faces as THREE.Group[];
    if (bare.visible) return this.ui.say([[this.S.nar, tr('No berries left on this bush.', 'На этом кустике ягод больше нет.')]]);
    full.visible = false;
    bare.visible = true;
    this.berries++;
    this.refreshInventory();
    this.sound.chime([7, 11, 14]);
    this.hearts(pv.position, 2);
    this.ui.toast(this.cakeMet
      ? tr(`A snowberry! ${this.berries}/3`, `Снежная ягодка! ${this.berries}/3`)
      : tr('A snowberry! Somebody might need these.', 'Снежная ягодка! Кому-нибудь она точно пригодится.'));
    this.refreshQuests();
  }

  private async searchSnowman(id: string) {
    const { nar } = this.S;
    if (!this.presentMet) return this.ui.say([[nar, tr('A very proud snowman, in a very smart hat.', 'Очень гордый снеговик в очень нарядной шляпе.')]]);
    if (this.presentFound || this.snowmenSearched.has(id)) return this.ui.say([[nar, tr('Just snow, and a carrot.', 'Только снег и морковка.')]]);
    this.snowmenSearched.add(id);
    const total = [...this.level!.actors.keys()].filter((k) => k.startsWith('snowman:')).length;
    // of course it's always in the very last place you look
    if (this.snowmenSearched.size < total) {
      return this.ui.say([[nar, pick([
        tr('You peek inside the snowman. Just snow... and a very surprised carrot.', 'Ты заглядываешь в снеговика. Только снег... и очень удивлённая морковка.'),
        tr("Just snow. The snowman looks a little ticklish.", 'Только снег. Кажется, снеговик боится щекотки.'),
      ])]]);
    }
    this.presentFound = true;
    await this.ui.say([[nar, tr("You dig into the snowman's tummy... and find a present with a big yellow bow!", 'Ты копаешь у снеговика в животике... и находишь подарок с большим жёлтым бантом!')]]);
    this.give('present', tr("Found Tuck's present!", 'Подарок для Тука нашёлся!'));
    this.hearts(this.level!.actors.get(id)!.position, 5);
  }

  private async hangGarland() {
    const L = this.level!;
    const { pebble, pip, tuck } = this.S;
    this.busy = true;
    await this.ui.say([[pebble, tr('All three! You hold that end... up... a bit more... there!', 'Все три! Держи этот конец... выше... ещё чуть-чуть... вот так!')]]);
    this.bunting = 0;
    this.partyStep = 1;
    this.refreshInventory();
    const g = L.garland!;
    g.visible = true;
    this.sound.fold();
    await tween(700, (k) => (g.rotation.x = (-Math.PI / 2) * (1 - k)), easeOutBack);
    this.sound.chime([0, 4, 7, 12, 16, 19]);
    this.confetti(g.position.clone().add(new THREE.Vector3(0, 1.2, 0)));
    this.hearts(g.position.clone().add(new THREE.Vector3(0, 0.8, 0)), 8);
    await this.ui.say([
      [pip, tr('It looks wonderful!', 'Как красиво!')],
      [tuck, tr('Wait... look, out in the bay. Is that a spyglass?', 'Погодите... смотрите, там, в бухте. Это подзорная труба?')],
    ]);
    const watch = L.def.party!.orcaWatch;
    this.sound.splash(0.4);
    await this.orcaRise(watch);
    this.orcaInner.scale.x = -1;
    await this.ui.say([
      [tuck, tr("It's Grimfin. He's watching our party, all by himself.", 'Это Гримфин. Он смотрит на наш праздник, совсем один.')],
      [pebble, tr('He looks... lonely.', 'Он какой-то... одинокий.')],
      [tuck, tr('Maybe somebody should invite him. Somebody brave.', 'Может, кто-нибудь его позовёт? Кто-нибудь смелый.')],
    ]);
    this.refreshQuests();
    this.busy = false;
  }

  /** The very end: Grimfin comes to the party. */
  private async inviteGrimfin() {
    const L = this.level!;
    const P = L.def.party!;
    const { nar, grim, tuck, pip, puffin, walrus, bobble, fox } = this.S;
    this.busy = true;
    this.partyStep = 2;
    this.refreshQuests();
    await this.orcaSwim(P.orcaWatch, P.orcaDock);
    this.orcaInner.scale.x = -1;
    await this.ui.say([[grim, tr("Oh! Er. I wasn't watching your party. I was... counting fish. Yes. Lots of fish.", 'Ой! Э-э. Я вовсе не смотрел на ваш праздник. Я... рыбу считал. Да. Много рыбы.')]]);
    await this.ui.ask(nar, tr('Grimfin tries very hard not to look at the bunting.', 'Гримфин изо всех сил старается не смотреть на флажки.'), [tr('"Would you like to come to the party?"', '«Хочешь к нам на праздник?»')]);
    await this.ui.say([
      [grim, tr('M-me? To a PARTY?', 'М-меня? На ПРАЗДНИК?')],
      [grim, tr('Nobody has ever invited an orca to anything. I only ever watched parties through my spyglass. From very far away.', 'Косаток никогда никуда не зовут. Я только смотрел на чужие праздники в подзорную трубу. Издалека.')],
      [grim, tr("I only took Tuck because I wanted somebody to play with. That isn't how you make friends, is it?", 'Я утащил Тука только потому, что мне хотелось с кем-нибудь поиграть. Но так ведь друзей не заводят, правда?')],
      [grim, tr("I'm sorry I was so grumpy. And about the cage. And the fog. That was a lot of grumpy.", 'Простите, что я был такой вредный. И за клетку. И за туман. Вредности было многовато.')],
      [tuck, this.cakeDone ? tr('You can say sorry with cake!', 'Извиняйся тортом!') : tr('You can say sorry by dancing!', 'Извиняйся танцем!')],
      [grim, tr('HAR! I mean... hooray!', 'ХА! То есть... ура!')],
    ]);
    // everyone gathers round
    const guests = ['pip', 'pebble', 'tuck', 'puffin', 'bobble', 'walrus', 'fox', 'kitp:0', 'kitp:1', 'kitp:2'].filter((id) => L.actors.has(id));
    await Promise.all(guests.map((id, i) => wait(i * 120).then(() => this.hopActor(id, P.gather[i % P.gather.length]))));
    if (this.presentFound) {
      const t = L.actors.get('tuck')!;
      const gift = makeCutout(A.present(), 0.34, 4);
      gift.position.copy(t.position).add(new THREE.Vector3(0.45, 0, 0.15));
      gift.scale.setScalar(0.001);
      L.root.add(gift);
      await tween(380, (k) => gift.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      await this.ui.say([
        [pip, tr('Tuck! This is for you. I hid it in a snowman, and then I lost it, and then we found it!', 'Тук! Это тебе. Я спрятал его в снеговика, потом потерял, а потом мы нашли!')],
        [tuck, tr('A brand-new paper kite! I LOVE it!', 'Новенький бумажный воздушный змей! Я его ОБОЖАЮ!')],
      ]);
      this.hearts(t.position, 6);
    }
    await this.ui.say([
      [puffin, this.puffinHelped
        ? tr('And one more thing, Grimfin dear. I had a little red yarn left over...', 'И ещё кое-что, Гримфин, дорогой. У меня осталось немножко красной пряжи...')
        : tr('And one more thing, Grimfin dear. My lost red yarn turned up this morning, so I knitted you a little something...', 'И ещё кое-что, Гримфин, дорогой. Сегодня утром нашлась моя потерянная красная пряжа, и я тебе кое-что связала...')],
      [grim, tr('A SCARF? For ME? *sniff* Nobody ever knitted me anything.', 'ШАРФ? МНЕ? *шмыг* Мне никто никогда ничего не вязал.')],
    ]);
    const scarf = makeCutout(A.scarf(), 0.42, 4);
    scarf.position.set(0, 0.34, 0.08);
    scarf.scale.setScalar(0.001);
    this.orcaInner.add(scarf);
    this.sound.chime([0, 4, 7, 12]);
    await tween(400, (k) => scarf.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    this.hearts(this.orcaTop(), 8);
    const extra: Line[] = [];
    if (this.walrusHelped) extra.push([walrus, tr('And now... my marvellous dance!', 'А теперь... мой чудесный танец!')]);
    if (this.bobbleHelped) extra.push([bobble, tr("Grimfin, want to see my splash? Don't worry, a little one!", 'Гримфин, хочешь посмотреть мой плюх? Не бойся, маленький!')]);
    if (this.foxHelped) extra.push([fox, tr('Kits, no climbing on the orca!', 'Лисята, на косатку не залезать!')]);
    if (extra.length) await this.ui.say(extra);
    // the party!
    this.sound.chime([0, 4, 7, 12, 7, 12, 16, 19]);
    const jumpers = [...guests.map((id) => L.actors.get(id)!), this.player];
    for (let j = 0; j < 3; j++) {
      this.confetti(this.player.position.clone().add(new THREE.Vector3((rand() - 0.5) * 4, 2, (rand() - 0.5) * 2)));
      this.hearts(this.player.position, 4);
      this.sound.splash(0.2);
      const o = this.orcaInner;
      await Promise.all([
        ...jumpers.map((pv, i) => {
          const y0 = pv.position.y;
          return tween(300, (k) => (pv.position.y = y0 + Math.sin(Math.PI * k) * 0.25), linear, i * 50);
        }),
        tween(500, (k) => (o.position.y = SURFACE + Math.sin(Math.PI * k) * 0.5), linear),
      ]);
    }
    await this.ui.say([[nar, this.cakeDone
      ? tr('And so the little book ended the way all the best stories do: with friends, with cake, and with a lantern glowing long into the evening.', 'Так и закончилась эта маленькая книжка — как и все лучшие истории: с друзьями, с тортом и с фонариком, который светил до самого вечера.')
      : tr('And so the little book ended the way all the best stories do: with friends, with dancing, and with a lantern glowing long into the evening.', 'Так и закончилась эта маленькая книжка — как и все лучшие истории: с друзьями, с танцами и с фонариком, который светил до самого вечера.')]]);
    this.finish?.();
  }

  /** A burst of paper confetti that flutters down. */
  private confetti(at: THREE.Vector3, n = 36) {
    this.sound.pop();
    const geo = new THREE.PlaneGeometry(0.08, 0.12);
    let left = n;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: A.PARTY_COLORS[i % A.PARTY_COLORS.length], side: THREE.DoubleSide, transparent: true });
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(at);
      this.scene.add(m);
      const vx = (rand() - 0.5) * 3, vz = (rand() - 0.5) * 2, vy = 1 + rand() * 2, spin = (rand() - 0.5) * 20;
      tween(1800 + rand() * 600, (k) => {
        const tt = k * 2;
        m.position.set(at.x + vx * tt * 0.6, at.y + vy * tt - 1.6 * tt * tt, at.z + vz * tt * 0.6);
        m.rotation.set(spin * k, spin * 0.7 * k, spin * 0.3 * k);
        mat.opacity = k > 0.8 ? (1 - k) / 0.2 : 1;
      }, linear, i * 8).then(() => {
        this.scene.remove(m);
        mat.dispose();
        if (--left === 0) geo.dispose();
      });
    }
  }

  // ---------------------------------------------------------------- Book Two: spring

  private isThin(c: Cell) {
    return this.inBounds(c) && THIN.includes(this.level!.grid[c[1]][c[0]]);
  }

  /** A stream's source, where an ice block makes a dam. */
  private isDam(c: Cell) {
    return !!this.level?.def.dams?.some((d) => same(d, c));
  }

  /** You've stepped off this pane of thin ice: it gives way into the water. */
  private breakIce(c: Cell) {
    const L = this.level!;
    const k = key(c);
    L.grid[c[1]][c[0]] = '~';
    this.broken.add(k);
    const inner = L.thin.get(k);
    if (!inner) return;
    const v = (inner.userData.v = (inner.userData.v ?? 0) + 1);
    this.sound.crack(0.8);
    this.sound.splash(0.3);
    tween(380, (k2) => {
      if (inner.userData.v !== v) return;
      inner.position.y = 0.055 - k2 * 0.16;
      inner.scale.setScalar(Math.max(0.001, 1 - k2 * 0.5));
    }, easeIn).then(() => {
      if (inner.userData.v === v) inner.visible = false;
    });
  }

  /** The pane you're standing on shows its cracks. */
  private crackFaces() {
    const L = this.level;
    if (!L) return;
    for (const [k, inner] of L.thin) {
      const [whole, cracked] = inner.userData.faces as THREE.Mesh[];
      const on = k === key(this.pos);
      whole.visible = !on;
      cracked.visible = on;
    }
  }

  /** Put back every pane of thin ice not in `keep` (for undo, and for folding the ice back). */
  private mendIce(keep: Set<string>) {
    const L = this.level!;
    for (const k of this.broken) {
      if (keep.has(k)) continue;
      const [x, z] = k.split(',').map(Number);
      L.grid[z][x] = L.stars.has(k) ? ';' : ':';
      const inner = L.thin.get(k);
      if (!inner) continue;
      inner.userData.v = (inner.userData.v ?? 0) + 1;
      inner.visible = true;
      inner.position.y = 0.055;
      inner.scale.setScalar(1);
    }
    this.broken = new Set(keep);
    this.crackFaces();
  }

  /** On thin ice with nowhere left to step, or back on the bank with the way across broken? */
  private stuck() {
    if (this.isThin(this.pos)) return DIRS.every(([dx, dz]) => !this.walkable([this.pos[0] + dx, this.pos[1] + dz]));
    return this.iceCracked && this.broken.size > 0 && !this.path(this.pos, [this.exitCell()]);
  }

  /** Where the chapter ends (the X on the map). */
  private exitCell(): Cell {
    const def = this.level!.def;
    const z = def.map.findIndex((r) => r.includes('X'));
    return [def.map[z].indexOf('X'), z];
  }

  /** Stranded on the ice: offer to fold it back into place (the page can do that). */
  private async stuckOnIce() {
    if (!this.stuck()) return false;
    const L = this.level!;
    const onIce = this.isThin(this.pos);
    const options = [tr('Fold the ice back', 'Сложить лёд обратно')];
    if (onIce && this.history.length) options.push(tr("I'll undo", 'Я отменю ход'));
    const r = await this.ui.ask(this.S.nar, onIce
      ? tr("Oh no, you're stuck on the thin ice! Shall the page fold the ice back into place?", 'Ой, ты застряла на тонком льду! Пусть страница сложит лёд обратно?')
      : tr("Oh no, the ice bridge is broken! Shall the page fold the ice back into place?", 'Ой, ледяной мостик сломался! Пусть страница сложит лёд обратно?'), options);
    if (r !== 0) return true;
    this.keep();
    const back = onIce ? this.iceEntry ?? L.start : this.pos;
    this.mendIce(new Set());
    this.pos = [...back];
    this.iceEntry = null;
    this.player.position.copy(toWorld(back[0], back[1], this.cellY(back)));
    this.crackFaces();
    this.sound.fold(0.9);
    this.sound.rustle(0.6);
    tween(260, (k) => this.player.scale.setScalar(0.85 + 0.15 * k), easeOutBack);
    this.ui.toast(tr('Fold, crease, smooth: the ice is whole again.', 'Сгиб, складка, разгладить — и лёд снова целый.'));
    this.refreshQuests();
    return true;
  }

  /** Streams run or stand dry depending on whether an ice block sits in their source. */
  private flow(instant: boolean) {
    const L = this.level;
    if (!L) return;
    for (const st of L.streams) {
      const dry = L.grid[st.dam[1]][st.dam[0]] === 'K';
      if (dry === st.dry) continue;
      st.dry = dry;
      const v = ++st.v;
      for (const c of st.cells) L.grid[c[1]][c[0]] = dry ? ',' : 's';
      const wm = st.water.material as THREE.MeshStandardMaterial, bm = st.bed.material as THREE.MeshStandardMaterial;
      if (instant || !dry) {
        st.water.visible = !dry;
        wm.alphaTest = 0.02;
        st.bed.visible = dry;
        bm.alphaTest = 0.02;
        if (st.burrow) st.burrow.visible = dry;
        continue;
      }
      // like a pull-tab sliding back: the water draws away downstream and the stony bed shows
      st.bed.visible = true;
      tween(1100, (k) => {
        if (st.v !== v) return;
        wm.alphaTest = 0.02 + k * 1.0;
        bm.alphaTest = 1.01 - k * 1.0;
      }, easeInOut).then(() => {
        if (st.v !== v) return;
        st.water.visible = false;
        if (st.burrow) st.burrow.visible = true;
      });
    }
  }

  /** An ice block has just dammed stream `i`. */
  private async dammed(i: number) {
    this.flow(false);
    this.sound.splash(0.5);
    this.sound.chime([0, 4, 7]);
    this.refreshQuests();
    if (i === 0) {
      this.ui.toast(tr('The stream stops! Stepping stones peek out of its bed.', 'Ручей остановился! Из русла выглянули камушки.'));
      return;
    }
    await this.ui.say([[this.S.nar, tr('Glug... glug... GLUG! Far down the stream, the whole pond drained away.', 'Буль... буль... БУЛЬ! Далеко внизу по ручью весь пруд утёк.')]]);
  }

  private async introSpring() {
    const { nar, tuck } = this.S;
    await this.ui.say([
      [nar, tr('In the very last snow of winter, Tuck wondered out loud what the shore looked like the rest of the year.', 'В самый последний снег зимы Тук вслух задумался: а какой берег в остальное время года?')],
      [tuck, tr("We've only ever seen it white! Is it green in spring? Is it sunny in summer?", 'Мы видели его только белым! Весной он зелёный? А летом солнечный?')],
      [nar, tr('So the friends turned the page to find out. The snow was melting into puddles, and rain went pitter-pat on the paper.', 'И друзья перевернули страницу, чтобы узнать. Снег таял и превращался в лужи, а по бумаге стучал дождик.')],
      [tuck, tr('Pip and Pebble ran ahead to find the first flower of spring. They are waiting in the meadow, way over on the right.', 'Пип и Галька убежали вперёд искать первый весенний цветок. Они ждут на лугу, далеко справа.')],
      [tuck, tr('That stream is in the way. Push the ice block into the very top of it, where the water starts!', 'Ручей мешает пройти. Затолкай ледяной блок в самое начало ручья, туда, где начинается вода!')],
      [tuck, tr('And mind the thin ice on the puddles. It holds you once... then CRACK!', 'И осторожно с тонким льдом на лужах. Один раз выдержит... а потом ХРУСЬ!')],
      [nar, tr('Somewhere by the big lake, somebody was humming. Hmm-hmm-hmm...', 'Где-то у большого озера кто-то напевал. Мм-мм-мм...')],
    ]);
  }

  private async talkSpring(who: string) {
    const { tuck, pip, pebble } = this.S;
    const L = this.level!;
    if (who === 'tuck') {
      return this.ui.say([[tuck, !L.streams[0]?.dry
        ? tr('Push the ice block into the very top of the stream, where the water starts. That should stop it!', 'Затолкай ледяной блок в самое начало ручья, туда, где начинается вода. Тогда он остановится!')
        : pick([tr('Splish, splash! I love spring puddles.', 'Шлёп, плюх! Обожаю весенние лужи.'), tr('Everything smells green!', 'Всё пахнет зеленью!')])]]);
    }
    return this.ui.say([[who === 'pip' ? pip : pebble, tr("We waited all morning for the first flower to open. You can't hurry a flower!", 'Мы всё утро ждали, когда раскроется первый цветок. Цветок не поторопишь!')]]);
  }

  private async talkEider() {
    const { eider } = this.S;
    const lines: Line[] = [];
    if (!this.eiderMet) {
      this.eiderMet = true;
      lines.push(
        [eider, tr('Oh, my eggs, my eggs! A great big SPLASH in the night sent all three rolling away down the thaw.', 'Ой, мои яички, мои яички! Ночью кто-то так ПЛЮХНУЛ, что все три укатились по талой воде.')],
        [eider, tr("They'll be hiding under the paper flaps, I'm sure. Could you lift them and look?", 'Наверняка они спрятались под бумажными клапанами. Приподнимешь их и поищешь?')],
      );
    }
    const carrying = this.eggsFound - this.eggsHome;
    if (carrying > 0) {
      this.eggsHome += carrying;
      this.refreshInventory();
      this.sound.chime([0, 4, 7, 12]);
      this.hearts(this.level!.actors.get('eider')!.position, 5);
      if (this.eggsHome >= 3) {
        this.eiderHelped = true;
        lines.push(
          [eider, tr('All three, safe and warm in the nest! Thank you, little one.', 'Все три в гнёздышке, в тепле и в безопасности! Спасибо тебе, малышка.')],
          [eider, tr("Now we wait. They'll hatch in their own time. You can't hurry spring.", 'Теперь будем ждать. Они вылупятся в своё время. Весну не поторопишь.')],
        );
      } else {
        lines.push([eider, tr(`Back in the nest, safe and warm! That's ${this.eggsHome} of 3.`, `Снова в гнёздышке, в тепле! Уже ${this.eggsHome} из 3.`)]);
      }
    } else if (!lines.length) {
      lines.push([eider, this.eiderHelped
        ? tr("Shh... they're nearly ready. Any day now.", 'Тсс... они почти готовы. Со дня на день.')
        : tr(`${this.eggsHome} of 3 home. Try lifting another flap!`, `Дома ${this.eggsHome} из 3. Приподними ещё какой-нибудь клапан!`)]);
    }
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private async liftFlap(id: string) {
    const L = this.level!;
    const hinge = L.actors.get(id)!;
    if (hinge.userData.open) return this.ui.say([[this.S.nar, tr('Only grass under this flap now.', 'Под этим клапаном теперь только трава.')]]);
    hinge.userData.open = true;
    this.busy = true;
    this.sound.rustle(0.7);
    await tween(460, (k) => (hinge.rotation.x = -1.75 * k), easeOutBack);
    const c = L.actorCell.get(id)!;
    const found = standee(makeCutout(hinge.userData.egg ? cachedArt('egg', A.egg) : A.flower('#9a7bd0', c[0] + c[1]), 0.32, 4));
    found.position.copy(toWorld(c[0], c[1], LAND_Y));
    found.scale.setScalar(0.001);
    L.root.add(found);
    await tween(320, (k) => found.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    if (hinge.userData.egg) {
      this.eggsFound++;
      this.refreshInventory();
      this.sound.chime([7, 12, 16]);
      this.hearts(found.position, 3);
      this.ui.toast(this.eiderMet
        ? tr(`An eider egg! ${this.eggsFound}/3`, `Яйцо гаги! ${this.eggsFound}/3`)
        : tr('An egg! Somebody must be missing it.', 'Яичко! Кто-то, наверное, его ищет.'));
      await wait(300);
      this.flyAway(found);
    } else {
      this.sound.blip(1100);
      L.idlers.push({ obj: found.userData.inner, phase: 0, kind: 'sway' });
      this.ui.toast(tr('No egg here. Just a crocus, waking up.', 'Яйца тут нет. Только крокус просыпается.'));
    }
    this.busy = false;
    this.refreshQuests();
  }

  private async talkHare() {
    const { hare } = this.S;
    const L = this.level!;
    if (!L.streams[1]?.dry) {
      const first = !this.hareMet;
      this.hareMet = true;
      await this.ui.say(first
        ? [
          [hare, tr('Oh dear, oh dear. My burrow is right at the bottom of that pond! The thaw filled it to the brim.', 'Ой-ой-ой. Моя норка на самом дне этого пруда! Оттепель наполнила его до краёв.')],
          [hare, tr('All that water trickles down the stream from the top of the page. If only somebody could stop it...', 'Вся эта вода стекает по ручью с самого верха страницы. Вот бы кто-нибудь его остановил...')],
        ]
        : [[hare, tr('Still soggy. Somebody needs to stop that stream right at the top.', 'Всё ещё сыро. Надо остановить этот ручей на самом верху.')]]);
      this.refreshQuests();
      return;
    }
    this.hareMet = true;
    const burrow = L.def.spring!.burrow;
    this.busy = true;
    await this.ui.say([[hare, tr('The pond is gone, and there is my front door! Thank you, thank you!', 'Пруд исчез, и вот мой порог! Спасибо, спасибо!')]]);
    const was = L.actorCell.get('hare')!;
    await this.hopActor('hare', burrow);
    const pv = L.actors.get('hare')!;
    this.sound.rustle(0.5);
    await tween(420, (k) => pv.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
    pv.visible = false;
    L.actors.delete('hare');
    L.actorCell.delete('hare');
    L.grid[was[1]][was[0]] = '.';
    this.hareHelped = true;
    this.hearts(toWorld(burrow[0], burrow[1], LAND_Y), 6);
    this.sound.chime([0, 4, 7, 12]);
    this.ui.toast(tr('The hare is home, snug and dry.', 'Зайчиха дома, в сухой уютной норке.'));
    this.busy = false;
    this.refreshQuests();
  }

  private async talkGrimSpring() {
    const { grim } = this.S;
    if (this.iceCracked) {
      return this.ui.say([[grim, pick([
        tr('Thank you for giving me another chance.', 'Спасибо, что дала мне ещё один шанс.'),
        tr("Careful on the thin ice! Step where you haven't stepped before.", 'Осторожно на тонком льду! Наступай туда, где ещё не была.'),
      ])]]);
    }
    this.busy = true;
    this.sound.chime([-12, -8, -5]);
    await this.ui.say([
      [grim, tr("Hmm-hmm-hmm... oh! Hello, little friend! Isn't spring lovely?", 'Мм-мм-мм... ой! Привет, дружочек! Правда, весна чудесная?')],
      [grim, tr('Last night I was so happy the ice was melting, I did my biggest belly-flop ever. SPLOOSH!', 'Ночью я так радовался, что лёд тает, что плюхнулся пузом изо всех сил. ПЛЮХ!')],
      [grim, tr("...and my splash sent things rolling all over the page. Mama Eider's eggs too. I heard her crying all morning.", '...и от моего плюха всё покатилось по странице. И яйца Мамы Гаги тоже. Я всё утро слышал, как она плачет.')],
      [grim, tr("That was me. I didn't mean to, but I did it, and I'm very sorry.", 'Это был я. Я не хотел, но так получилось, и мне очень стыдно.')],
    ]);
    const choice = await this.ui.ask(grim, tr('Can you forgive a clumsy old orca?', 'Простишь неуклюжую старую косатку?'), [tr('Of course I forgive you', 'Конечно, прощаю'), tr("That wasn't very careful", 'Это было неосторожно')]);
    await this.ui.say(choice === 0
      ? [[grim, tr('Oh, thank you! That makes my fins feel all warm.', 'Ой, спасибо! От этого у меня даже плавники потеплели.')]]
      : [
        [grim, tr("No... it wasn't. Next time I'll look before I leap.", 'Да... это было неосторожно. В следующий раз я сначала посмотрю, а потом прыгну.')],
        [grim, tr('Thank you for telling me true. And for giving me another chance.', 'Спасибо, что сказала честно. И что даёшь мне ещё один шанс.')],
      ]);
    await this.ui.say([[grim, tr('Let me help put things right. That thick ice is too hard for penguin feet, but not for my nose!', 'Давай я помогу всё исправить. Толстый лёд пингвинам не по силам, а моему носу — запросто!')]]);
    await this.crackThickIce();
    this.iceCracked = true;
    await this.ui.say([
      [grim, tr("There! It's thin now, so tread carefully: it holds you once, then CRACK. Step where you haven't stepped before!", 'Вот! Теперь он тонкий, так что ступай осторожно: один раз выдержит, а потом ХРУСЬ. Наступай туда, где ещё не была!')],
      this.eiderHelped
        ? [grim, tr("You found all of Mama Eider's eggs? Oh, I am glad. I'll go and say sorry to her myself.", 'Ты нашла все яйца Мамы Гаги? Ох, как я рад. Пойду сам попрошу у неё прощения.')]
        : [grim, tr("And if you find Mama Eider's eggs, I'll go and say sorry to her myself.", 'А если найдёшь яйца Мамы Гаги, я сам попрошу у неё прощения.')],
    ]);
    this.busy = false;
    this.refreshQuests();
  }

  /** Grimfin noses up under the thick ice, one pane at a time, until it's thin enough to cross. */
  private async crackThickIce() {
    const L = this.level!;
    const pv = L.actors.get('grim')!;
    const home = pv.position.clone();
    const cells = [...L.thick.keys()].map((k) => k.split(',').map(Number) as Cell).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    for (const c of cells) {
      const g = L.thick.get(key(c))!;
      const to = toWorld(c[0], c[1] + 1);
      const from = pv.position.clone();
      await tween(320, (k) => pv.position.lerpVectors(from, to, k), easeInOut);
      this.shake = 0.18;
      this.sound.crack(1);
      this.sound.splash(0.35);
      L.thick.delete(key(c));
      L.pick = L.pick.filter((o) => o.parent !== g);
      L.grid[c[1]][c[0]] = L.grid[c[1]][c[0]] === 'Z' ? ';' : ':';
      tween(260, (k) => g.scale.setScalar(Math.max(0.001, 1 - k)), easeIn).then(() => L.root.remove(g));
      const thin = this.makeThin(L, c);
      thin.scale.setScalar(0.001);
      this.addScale(L, thin, 0);
      thin.visible = true;
      await tween(300, (k) => thin.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    }
    const from = pv.position.clone();
    await tween(400, (k) => pv.position.lerpVectors(from, home, k), easeInOut);
  }

  private async springEnd() {
    const { pip, pebble, tuck, nar } = this.S;
    const L = this.level!;
    this.busy = true;
    if (!L.actors.has('bloom')) {
      // the first flower of spring, opening at last; and Tuck, puddle-splashing up behind you
      const at: Cell = [this.pos[0] + 1, this.pos[1] + 1];
      const bloom = this.stand(L, A.flower('#f2b441', 99), 0.7, toWorld(at[0], at[1], LAND_Y), 0, 4);
      L.actors.set('bloom', bloom);
      bloom.rotation.x = 0;
      bloom.visible = true;
      bloom.scale.setScalar(0.001);
      this.sound.chime([0, 4, 7, 12, 16]);
      await tween(700, (k) => bloom.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      this.hearts(bloom.position, 8);
    }
    const lines: Line[] = [
      [pip, tr('You made it! Look, look: the very first flower of spring!', 'Ты дошла! Смотри, смотри: самый первый весенний цветок!')],
      [pebble, tr("We waited all morning for it to open. You can't hurry a flower, but it was worth the wait.", 'Мы всё утро ждали, когда он раскроется. Цветок не поторопишь, но он того стоил.')],
    ];
    if (this.eiderHelped) {
      lines.push(
        [nar, tr("And back at her nest, Mama Eider's three eggs went peep... peep... PEEP!", 'А в гнёздышке у Мамы Гаги три яйца сказали: пи... пи... ПИ!')],
        [nar, tr('When Grimfin swam by to say sorry, she even let him peek at the chicks.', 'А когда Гримфин приплыл попросить прощения, она даже разрешила ему взглянуть на птенцов.')],
      );
    }
    if (this.hareHelped) lines.push([nar, tr('Deep in her dry burrow, the hare had her first good sleep since the thaw.', 'В сухой норке зайчиха наконец-то выспалась впервые с начала оттепели.')]);
    await this.ui.say(lines);
    const t = L.actors.get('tuck'), tc: Cell = [this.pos[0] + 1, this.pos[1] + 2];
    if (t && !same(L.actorCell.get('tuck')!, tc)) {
      const was = L.actorCell.get('tuck')!;
      L.grid[was[1]][was[0]] = '.';
      t.position.copy(toWorld(tc[0], tc[1], LAND_Y));
      L.actorCell.set('tuck', tc);
      L.grid[tc[1]][tc[0]] = 't';
      this.sound.splash(0.3);
      await tween(360, (k) => t.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    }
    await this.ui.say([[tuck, tr('Wait for me! Splish, splash, splosh! Spring is green and wet and wonderful.', 'Подождите меня! Шлёп, плюх, хлюп! Весна зелёная, мокрая и чудесная.')]]);
    const waiting = !this.eiderHelped || !this.hareHelped;
    const choice = await this.ui.ask(tuck, waiting
      ? tr('I wonder what summer looks like! Somebody back there still needs help, though. Turn the page anyway?', 'Интересно, какое оно, лето! Но там ещё кому-то нужна помощь. Всё равно перевернём страницу?')
      : tr('I wonder what summer looks like! Shall we turn the page?', 'Интересно, какое оно, лето! Перевернём страницу?'), [tr('Turn the page', 'Перевернуть страницу'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[nar, tr('And so the friends turned the page, toward summer...', 'И друзья перевернули страницу, навстречу лету...')]]);
      this.finish?.();
    } else {
      // the bridge broke behind you: fold it back so you can go and help
      if (this.broken.size) {
        this.mendIce(new Set());
        this.iceEntry = null;
        this.sound.fold(0.9);
        this.ui.toast(tr('Fold, crease, smooth: the ice bridge is whole again.', 'Сгиб, складка, разгладить — и ледяной мостик снова целый.'));
      }
      this.busy = false;
    }
  }

  // ---------------------------------------------------------------- Book Two: summer

  /**
   * The sand the tide covers, as two cut-paper layers over the water the terrain cuts: the sandbars,
   * and the lower seabed. Each layer's alpha map holds how far a spot is from the beach, so the sand
   * shows from the shore outward as the tide goes out, and is covered from the far edge inward.
   */
  private makeTideSand(L: Level) {
    const PX = 40, W = COLS * PX, H = ROWS * PX;
    const kind = (x: number, z: number) => TIDAL[L.grid[z][x]];
    // steps from dry land, across the tidal cells
    const dist = new Map<string, number>();
    const q: Cell[] = [];
    for (let z = 0; z < ROWS; z++) {
      for (let x = 0; x < COLS; x++) {
        if (kind(x, z) || L.def.water.includes(L.grid[z][x])) continue;
        for (const [dx, dz] of DIRS) {
          const n: Cell = [x + dx, z + dz];
          if (this.inBounds(n) && kind(n[0], n[1]) && !dist.has(key(n))) {
            dist.set(key(n), 1);
            q.push(n);
          }
        }
      }
    }
    for (let i = 0; i < q.length; i++) {
      for (const [dx, dz] of DIRS) {
        const n: Cell = [q[i][0] + dx, q[i][1] + dz];
        if (this.inBounds(n) && kind(n[0], n[1]) && !dist.has(key(n))) {
          dist.set(key(n), dist.get(key(q[i]))! + 1);
          q.push(n);
        }
      }
    }
    const far = Math.max(1, ...dist.values());
    const r = mulberry(L.index * 17 + 5);
    const layer = (which: 'bar' | 'bed', seed: number, color: string, y: number, paint: (g: CanvasRenderingContext2D) => void) => {
      const cells = (x: number, z: number) => (which === 'bar' ? !!kind(x, z) : kind(x, z) === 'bed');
      const mask = cellMask(COLS, ROWS, cells, PX, seed, 0.56);
      const c = makeCanvas(W, H);
      const g = ctx2d(c);
      g.fillStyle = color;
      g.fillRect(0, 0, W, H);
      paint(g);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = g.createPattern(paperCanvas(256, seed, 246), 'repeat')!;
      g.fillRect(0, 0, W, H);
      const img = g.getImageData(0, 0, W, H);
      for (let i = 0; i < W * H; i++) img.data[i * 4 + 3] = mask.alpha[i];
      g.putImageData(img, 0, 0);
      // the alpha map: near the beach high (shows first, covered last), far out low
      const a = makeCanvas(W, H);
      const ag = ctx2d(a);
      const ai = ag.createImageData(W, H);
      for (let yy = 0; yy < H; yy++) {
        for (let xx = 0; xx < W; xx++) {
          const d = dist.get(`${Math.floor(xx / PX)},${Math.floor(yy / PX)}`) ?? far;
          const v = Math.round(255 * (1 - 0.9 * Math.min(1, (d - 0.5) / far + (r() - 0.5) * 0.04)));
          const j = (yy * W + xx) * 4;
          ai.data[j] = ai.data[j + 1] = ai.data[j + 2] = v;
          ai.data[j + 3] = 255;
        }
      }
      ag.putImageData(ai, 0, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(COLS, ROWS).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ map: canvasTex(c), alphaMap: canvasTex(a), alphaTest: 0.02, roughness: 0.9 }));
      m.position.y = y;
      m.receiveShadow = true;
      const grp = new THREE.Group();
      grp.add(m);
      L.root.add(grp);
      this.addPop(L, 950, 300, linear, (k) => (grp.visible = k > 0.5));
      return m;
    };
    const ripples = (g: CanvasRenderingContext2D, col: string) => {
      g.strokeStyle = col;
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      for (const [k, d] of dist) {
        const [x, z] = k.split(',').map(Number);
        for (let j = 0; j < 3; j++) {
          const yy = (z + 0.2 + j * 0.3) * PX + (r() - 0.5) * 4, xx = x * PX;
          g.beginPath();
          g.moveTo(xx + 4, yy);
          g.quadraticCurveTo(xx + PX / 2, yy - 5, xx + PX - 4, yy);
          g.stroke();
        }
        if (d && r() < 0.25) {   // a pebble or a strand of seaweed
          g.fillStyle = r() < 0.5 ? 'rgba(120,110,95,0.6)' : 'rgba(60,110,70,0.6)';
          g.beginPath();
          g.ellipse((x + r()) * PX, (z + r()) * PX, 4, 3, r() * 3, 0, Math.PI * 2);
          g.fill();
        }
      }
    };
    L.tideSand.bar = layer('bar', L.index * 13 + 1, '#dcc189', 0.03, (g) => ripples(g, 'rgba(160,125,70,0.4)'));
    L.tideSand.bed = layer('bed', L.index * 13 + 2, '#bfa071', 0.036, (g) => ripples(g, 'rgba(120,90,55,0.45)'));
  }

  /** Show the sand and what's on it as far as the tide allows. */
  private showTide(instant: boolean) {
    const L = this.level;
    if (!L?.def.tide) return;
    const level = tideLevel(this.tideTurn);
    const v = ++L.tideSand.v;
    for (const [m, dry] of [[L.tideSand.bar, level <= 1], [L.tideSand.bed, level === 0]] as const) {
      if (!m) continue;
      const mat = m.material as THREE.MeshStandardMaterial;
      const to = dry ? 0.02 : 1.01;
      if (instant) {
        mat.alphaTest = to;
        m.visible = dry;
        continue;
      }
      if (dry) m.visible = true;
      const from = mat.alphaTest;
      tween(700, (k) => {
        if (L.tideSand.v === v) mat.alphaTest = from + (to - from) * k;
      }, easeInOut).then(() => {
        if (L.tideSand.v === v) m.visible = dry;
      });
    }
    // shells and stars out on the flats only show while their sand is dry
    for (const map of [L.items, L.stars] as Map<string, THREE.Object3D | { obj: THREE.Object3D }>[]) {
      for (const [k, it] of map) {
        const [x, z] = k.split(',').map(Number);
        const t = TIDAL[L.def.map[z][x]];
        if (!t) continue;
        const obj = 'obj' in it ? it.obj : it;
        obj.visible = level <= (t === 'bar' ? 1 : 0);
      }
    }
    this.ui.setTide(this.tideTurn, cachedArt('tideWheel', () => A.tideWheel(TIDE)).toDataURL(), this.tideLabel());
  }

  private tideName(turn: number) {
    return ({
      low: tr('Low tide', 'Отлив'),
      rising: tr('Tide coming in', 'Прилив идёт'),
      high: tr('High tide', 'Полная вода'),
      falling: tr('Tide going out', 'Вода уходит'),
    })[tideAt(turn)];
  }

  private tideLabel() {
    return this.tideName(this.tideTurn);
  }

  /** For the tracker: now, and what the next move brings. */
  private tideText() {
    return tr(`${this.tideName(this.tideTurn)} · next: ${this.tideName(this.tideTurn + 1).toLowerCase()}`,
      `${this.tideName(this.tideTurn)} · дальше: ${this.tideName(this.tideTurn + 1).toLowerCase()}`);
  }

  /** One move has passed: the tide turns a notch. Returns true if a wave carried you back. */
  private async tideStep() {
    const before = tideLevel(this.tideTurn);
    this.tideTurn++;
    if (tideLevel(this.tideTurn) !== before) this.sound.splash(0.25);
    this.showTide(false);
    this.refreshQuests();
    if (this.walkable(this.pos)) return false;
    // the water came in over you: a wave carries you gently back to dry sand
    this.busy = true;
    this.sound.splash(0.7);
    const from = this.player.position.clone(), to = toWorld(this.safeCell[0], this.safeCell[1], this.cellY(this.safeCell));
    await tween(700, (k) => {
      this.player.position.lerpVectors(from, to, k);
      this.player.position.y += Math.sin(Math.PI * k) * 0.5;
      this.hopper.rotation.z = Math.sin(Math.PI * k * 2) * 0.3;
    }, easeInOut);
    this.hopper.rotation.z = 0;
    this.pos = [...this.safeCell];
    this.ui.toast(tr('Whoosh! A wave carried you back to dry sand. Watch the tide wheel!', 'Шшух! Волна вынесла тебя обратно на сухой песок. Следи за колесом прилива!'));
    this.busy = false;
    return true;
  }

  private async introSummer() {
    const { nar, pip, pebble, tuck, grim } = this.S;
    const L = this.level!;
    this.showTide(true);
    await this.ui.say([
      [nar, tr('Over the page it was summer, and the sun never set. It just rolled along the edge of the sky, gold all night long.', 'А за страницей было лето, и солнце совсем не садилось. Оно катилось по краю неба, золотое всю ночь.')],
      [tuck, tr("It's warm! And the sand is all wavy, like cardboard.", 'Тепло! А песок весь волнистый, как картон.')],
      [pebble, tr('Look what we built while we waited for you: the finest sandcastle on the page!', 'Смотри, что мы построили, пока тебя ждали: лучший песочный замок на всей странице!')],
      [pip, tr('It has three towers. THREE.', 'У него три башни. ТРИ.')],
    ]);
    this.sound.splash(0.5);
    await this.ui.say([[grim, tr('Hello, friends! Summer at last! Watch my biggest wave, just for you!', 'Привет, друзья! Наконец-то лето! Смотрите, какую волну я сделаю — специально для вас!')]]);
    await this.bigWave();
    await this.ui.say([
      [pebble, tr('Our castle...', 'Наш замок...')],
      [tuck, tr("It's all flat.", 'Он совсем плоский.')],
      [grim, tr("Oh no. I did it again, didn't I? I only wanted to show you my wave. I'm so sorry.", 'Ой-ой. Я опять, да? Я просто хотел показать вам волну. Мне очень жаль.')],
    ]);
    const r = await this.ui.ask(grim, tr('Will you forgive me?', 'Вы меня простите?'), [tr('Of course, Grimfin', 'Конечно, Гримфин'), tr('You knocked it right down', 'Ты же всё смыл')]);
    await this.ui.say(r === 0
      ? [[grim, tr('You are the kindest friends an orca ever had.', 'Вы самые добрые друзья, какие только бывают у косатки.')]]
      : [
        [grim, tr("I did. I'll think before I splash next time.", 'Смыл. В следующий раз я сначала подумаю, а потом плюхну.')],
        [pebble, tr("We know you didn't mean it. Saying sorry is a good start.", 'Мы знаем, что ты не нарочно. Попросить прощения — хорошее начало.')],
      ]);
    await this.ui.say([
      [grim, tr('Let me help build it again, bigger and better! The best bucket on the page is on Seal Rock, across the deep channel.', 'Давайте я помогу построить замок заново, ещё больше и лучше! Самое лучшее ведёрко на странице лежит на Тюленьей скале, за глубокой протокой.')],
      [grim, tr('At high tide I can swim right up to the jetty and carry you over. Meet me there!', 'В прилив я могу подплыть к самой пристани и перевезти тебя. Жду там!')],
      [pebble, tr('Watch the tide wheel in the corner. The sandbars only show when the tide is out, and the seabed only at the very lowest.', 'Следи за колесом прилива в углу. Отмели видно, только когда вода уходит, а дно — только в самый отлив.')],
      [nar, touch
        ? tr('Every hop turns the tide one notch. Tap where you stand, or the ⏳ button, to wait for it.', 'Каждый прыжок поворачивает прилив на одну зарубку. Чтобы подождать, нажми на себя или на кнопку ⏳.')
        : tr('Every hop turns the tide one notch. Click where you stand, press Space or the ⏳ button to wait for it.', 'Каждый прыжок поворачивает прилив на одну зарубку. Чтобы подождать, нажми на себя, на пробел или на кнопку ⏳.')],
    ]);
    // off to wait between the jetties
    await this.grimSwim(L.def.tide!.ride);
  }

  /** Grimfin's big summer wave rolls up the beach and flattens the sandcastle. */
  private async bigWave() {
    const L = this.level!;
    const from = L.actors.get('grim')!.position.clone(), to = L.actors.get('castle')!.position.clone();
    const wave = standee(makeCutout(A.wave(false), 0.9, 4));
    wave.position.copy(from);
    wave.scale.setScalar(0.3);
    L.root.add(wave);
    this.sound.splash(0.8);
    await tween(900, (k) => {
      wave.position.lerpVectors(from, to, k);
      wave.scale.setScalar(0.3 + Math.sin(Math.PI * Math.min(1, k * 1.2)) * 1.6 + k * 0.4);
    }, easeIn);
    this.shake = 0.3;
    this.sound.splash(1);
    const pv = L.actors.get('castle')!;
    const [built, flat] = pv.userData.faces as THREE.Group[];
    built.visible = false;
    flat.visible = true;
    await tween(400, (k) => wave.scale.setScalar(Math.max(0.001, 2.3 * (1 - k))), easeIn);
    L.root.remove(wave);
  }

  /** Grimfin dives, and comes up somewhere else. */
  private async grimSwim(c: Cell) {
    const L = this.level!;
    const pv = L.actors.get('grim')!;
    const inner = pv.userData.inner as THREE.Group;
    this.sound.splash(0.4);
    await tween(300, (k) => (inner.position.y = SURFACE + (DEEP - SURFACE) * k), easeIn);
    pv.position.copy(toWorld(c[0], c[1], 0));
    L.actorCell.set('grim', c);
    this.sound.splash(0.4);
    await tween(400, (k) => (inner.position.y = DEEP + (SURFACE - DEEP) * k), easeOutBack);
  }

  /** At high tide, Grimfin carries you across the deep channel between the two jetties. */
  private async talkGrimSummer() {
    const { grim } = this.S;
    const L = this.level!;
    const ride = L.actorCell.get('grim')!;
    if (!same(ride, L.def.tide!.ride)) {
      // he's guarding the castle: he goes back to the crossing so Seal Rock is never cut off
      await this.ui.say([[grim, tr("On guard! Not a single wave gets past me. But if you need to cross to Seal Rock, I'll wait at the crossing.", 'На страже! Ни одна волна мимо меня не пройдёт. Но если тебе нужно на Тюленью скалу, я подожду у переправы.')]]);
      await this.grimSwim(L.def.tide!.ride);
      return;
    }
    if (tideLevel(this.tideTurn) < 2) {
      return this.ui.say([[grim, tr("The water's too shallow for me to come close. Come back at high tide! Watch the wheel, or wait a few turns.", 'Тут слишком мелко, мне не подплыть. Приходи в полную воду! Следи за колесом или подожди несколько ходов.')]]);
    }
    const across: Cell = [ride[0] + (ride[0] - this.pos[0]), ride[1] + (ride[1] - this.pos[1])];
    const toRock = across[0] > ride[0];
    const r = await this.ui.ask(grim, toRock ? tr('Hop on! Off to Seal Rock?', 'Залезай! Плывём к Тюленьей скале?') : tr('Hop on! Back to the beach?', 'Залезай! Обратно на пляж?'),
      [tr('Yes please!', 'Да, пожалуйста!'), tr('Not yet', 'Ещё нет')]);
    if (r !== 0) return;
    this.busy = true;
    this.sound.splash(0.5);
    const a = this.player.position.clone(), mid = toWorld(ride[0], ride[1], 0.35), b = toWorld(across[0], across[1], this.cellY(across));
    await tween(500, (k) => this.player.position.lerpVectors(a, mid, k), easeOut);
    const pv = L.actors.get('grim')!;
    const g0 = pv.position.clone();
    await tween(700, (k) => {
      pv.position.x = g0.x + Math.sin(Math.PI * k) * 0.15 * Math.sign(b.x - a.x);
      this.player.position.x = mid.x + Math.sin(Math.PI * k) * 0.15 * Math.sign(b.x - a.x);
    }, easeInOut);
    await tween(500, (k) => {
      this.player.position.lerpVectors(mid, b, k);
      this.player.position.y += Math.sin(Math.PI * k) * 0.3;
    }, easeIn);
    pv.position.copy(g0);
    this.face(across);
    this.pos = across;
    this.safeCell = [...across];
    this.busy = false;
    this.ui.toast(toRock ? tr('Seal Rock! Grimfin will wait here for the next high tide.', 'Тюленья скала! Гримфин подождёт здесь до следующей полной воды.') : tr('Back on the mainland!', 'Снова на большой земле!'));
    await this.tideStep();
  }

  private async talkCrab() {
    const { crab } = this.S;
    if (this.crabHelped) return this.ui.say([[crab, tr('Room to wiggle! Thank you, thank you.', 'Есть где развернуться! Спасибо, спасибо.')]]);
    if (this.inv.has('whelk')) {
      this.crabMet = true;
      this.inv.delete('whelk');
      this.crabHelped = true;
      this.refreshInventory();
      this.sound.chime([0, 4, 7, 12]);
      this.hearts(this.level!.actors.get('crab')!.position, 5);
      await this.ui.say([
        [crab, tr('Is that... a whelk shell? A big roomy one? Oh, it fits perfectly!', 'Это... раковина трубача? Большая и просторная? Ой, она мне как раз!')],
        [crab, tr("Here, take my old flag for your sandcastle. I won't need it in my grand new home.", 'Вот, возьми мой старый флажок для песочного замка. В новом просторном домике он мне не нужен.')],
      ]);
      this.ui.toast(tr("The crab's flag will fly on top of the new sandcastle!", 'Флажок рака будет развеваться на верхушке нового замка!'));
      this.refreshQuests();
      return;
    }
    if (!this.crabMet) {
      this.crabMet = true;
      await this.ui.say([
        [crab, tr("Ow, ow! This shell pinches. I've grown out of it!", 'Ой-ой! Эта раковина мне жмёт. Я из неё вырос!')],
        [crab, tr('There\'s a big roomy whelk shell in the tide pool out on the flats. But you can only reach it when the tide is all the way out.', 'В приливной луже на отмели лежит большая просторная раковина трубача. Но добраться до неё можно, только когда вода уйдёт совсем.')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[crab, tr('The tide pool, at the very lowest tide. Pinch, pinch!', 'Приливная лужа, в самый отлив. Щип, щип!')]]);
  }

  private async talkSummer(who: string) {
    const { tuck, pip, pebble } = this.S;
    if (who !== 'tuck') {
      if (this.inv.has('bucket')) return this.rebuildCastle();
      if (this.castleBuilt) return this.summerEnd();
      return this.ui.say([[who === 'pip' ? pip : pebble, who === 'pip'
        ? tr('Grimfin can carry you to Seal Rock at high tide. Bring back that bucket!', 'В полную воду Гримфин отвезёт тебя на Тюленью скалу. Принеси ведёрко!')
        : tr("Don't be sad for us. We'll build an even better one!", 'Не грусти за нас. Мы построим замок ещё лучше!')]]);
    }
    const carrying = this.shellsFound - this.shellsGiven;
    if (this.shellsHelped) return this.ui.say([[tuck, tr('One shell window for everybody!', 'По окошку из ракушки для каждого!')]]);
    const lines: Line[] = [];
    if (!this.shellsMet) {
      this.shellsMet = true;
      lines.push([tuck, tr("I'm collecting pretty shells for the new castle's windows! Can you find three? They wash up on the sandbars and the seabed.", 'Я собираю красивые ракушки для окошек нового замка! Найдёшь три? Их выносит на отмели и на дно.')]);
    }
    if (carrying > 0) {
      this.shellsGiven += carrying;
      this.refreshInventory();
      this.sound.chime([0, 4, 7]);
      if (this.shellsGiven >= 3) {
        this.shellsHelped = true;
        this.hearts(this.level!.actors.get('tuck')!.position, 6);
        lines.push([tuck, tr("Three! They're too pretty to keep to myself. I'll share them: one window for everybody!", 'Три! Они слишком красивые, чтобы оставить их себе. Поделюсь со всеми: каждому по окошку!')]);
      } else {
        lines.push([tuck, tr(`Ooh, pretty! That's ${this.shellsGiven} of 3.`, `Ух, красота! Уже ${this.shellsGiven} из 3.`)]);
      }
    } else if (!lines.length) {
      lines.push([tuck, tr(`${this.shellsGiven} of 3 shells. Look out on the flats when the tide is low!`, `Ракушек ${this.shellsGiven} из 3. Поищи на отмелях в отлив!`)]);
    }
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private async talkCastle() {
    if (this.inv.has('bucket')) return this.rebuildCastle();
    if (this.castleBuilt) return this.summerEnd();
    return this.ui.say([[this.S.nar, tr('A flat, sad heap of sand, waiting for a bucket.', 'Плоская грустная кучка песка ждёт ведёрко.')]]);
  }

  /** Everyone scoops: the sandcastle goes up again, grander than before. */
  private async rebuildCastle() {
    const { pebble, pip, tuck, grim, nar } = this.S;
    const L = this.level!;
    this.busy = true;
    this.inv.delete('bucket');
    this.refreshInventory();
    this.castleBuilt = true;
    await this.ui.say([[pebble, tr('The bucket from Seal Rock! Everybody, scoop!', 'Ведёрко с Тюленьей скалы! Все копаем!')]]);
    const pv = L.actors.get('castle')!;
    const [, flat] = pv.userData.faces as THREE.Group[];
    for (let i = 0; i < 3; i++) {
      this.sound.rustle(0.6);
      this.shake = 0.08;
      await tween(260, (k) => flat.scale.set(1, 1 + Math.sin(Math.PI * k) * 0.15, 1), linear);
    }
    flat.visible = false;
    const grand = makeCutout(A.sandcastle('grand', this.crabHelped, this.shellsHelped), 1.35);
    grand.scale.setScalar(0.001);
    pv.add(grand);
    this.sound.chime([0, 4, 7, 12, 16]);
    await tween(700, (k) => grand.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    this.confetti(pv.position.clone().setY(1.2));
    this.hearts(pv.position, 8);
    const lines: Line[] = [[pip, tr("FOUR towers! It's even better than before!", 'ЧЕТЫРЕ башни! Он даже лучше прежнего!')]];
    if (this.crabHelped) lines.push([nar, tr("And on top, the hermit crab's little red flag flapped in the warm wind.", 'А на верхушке трепетал на тёплом ветру красный флажок рака-отшельника.')]);
    if (this.shellsHelped) lines.push([tuck, tr('And a shell window for everybody!', 'И окошко из ракушки — каждому!')]);
    await this.ui.say(lines);
    await this.grimSwim(L.def.tide!.cove);
    await this.ui.say([
      [grim, tr("Oh, it's wonderful! I'll be extra careful with my waves from now on.", 'Ой, какая красота! Теперь я буду очень осторожен со своими волнами.')],
      [pebble, tr('Thank you for helping, Grimfin. Would you like to be the castle guard?', 'Спасибо, что помог, Гримфин. Хочешь быть стражем замка?')],
      [grim, tr('Me? A guard? Oh, hooray!', 'Я? Стражем? Ура!')],
    ]);
    this.refreshQuests();
    await this.summerEnd();
  }

  private async summerEnd() {
    const { tuck, nar } = this.S;
    this.busy = true;
    const waiting = !this.crabHelped || !this.shellsHelped;
    const choice = await this.ui.ask(tuck, waiting
      ? tr('What a summer! I wonder what autumn looks like. Somebody might still need us here, though. Turn the page anyway?', 'Вот это лето! Интересно, какая она, осень. Но здесь ещё кому-то может быть нужна помощь. Всё равно перевернём страницу?')
      : tr('What a summer! I wonder what autumn looks like. Shall we turn the page?', 'Вот это лето! Интересно, какая она, осень. Перевернём страницу?'), [tr('Turn the page', 'Перевернуть страницу'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[nar, tr('And so the friends turned the page, toward autumn...', 'И друзья перевернули страницу, навстречу осени...')]]);
      this.finish?.();
    } else {
      this.busy = false;
    }
  }


  // ---------------------------------------------------------------- autumn

  /** Teal leaves on every cell sheltered from each wind direction, and a marker for where the next gust takes you. */
  private makeShelter(L: Level) {
    for (const g of L.shelter) L.root.remove(g);
    const art = cachedArt('shelterLeaf', () => A.leaf('#2f8f83'));
    L.shelter = WIND.map((d) => {
      const g = new THREE.Group();
      for (let z = 0; z < ROWS; z++) {
        for (let x = 0; x < COLS; x++) {
          const up = L.grid[z - d[1]]?.[x - d[0]] ?? '~';
          if (!WALK.has(L.grid[z][x]) || !SHELTER.includes(up)) continue;
          const m = makeFlat(art, 0.26);
          m.position.copy(toWorld(x, z, LAND_Y + 0.006)).add(new THREE.Vector3(-d[0] * 0.28 + 0.2, 0, -d[1] * 0.28 + 0.24));
          m.rotation.y = Math.atan2(d[0], d[1]) + Math.PI;
          g.add(m);
        }
      }
      g.visible = false;
      L.root.add(g);
      return g;
    });
    if (!L.gustMark) {
      L.gustMark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xe8742e, transparent: true, opacity: 0.8, depthWrite: false }));
      L.gustMark.renderOrder = 6;
      L.gustMark.visible = false;
      L.root.add(L.gustMark);
    }
  }

  private cellAt = (c: Cell) => (this.inBounds(c) ? this.level!.grid[c[1]][c[0]] : '~');

  /** The windsock, the shelter leaves and the HUD card, for the gust to come. */
  private showWind() {
    const L = this.level!;
    const dir = this.gusts % WIND.length, d = WIND[dir];
    this.windCardUrl ||= A.windCard().toDataURL();
    this.ui.setWind(this.gusts * 90, this.windCardUrl,
      `${'●'.repeat(this.gustIn)}${'○'.repeat(GUST_EVERY - this.gustIn)}  ${tr(`gust in ${hops(this.gustIn)}`, `порыв через ${hops(this.gustIn)}`)}`);
    const sock = L.actors.get('windsock');
    if (sock) {
      const inner = sock.userData.inner as THREE.Group;
      inner.scale.x = d[0] < 0 ? -1 : 1;
      inner.rotation.y = d[1] > 0 ? -0.9 : d[1] < 0 ? 0.9 : 0;
    }
    L.shelter.forEach((g, i) => (g.visible = i === dir));
    // where the coming gust would carry you if you waited here
    const to = this.gustIn === 1 ? gustTo(this.pos, d, this.cellAt, (c) => this.walkable(c)) : null;
    if (L.gustMark) {
      L.gustMark.visible = !!to;
      if (to) L.gustMark.position.copy(toWorld(to[0], to[1], LAND_Y + 0.02));
    }
  }

  private windText() {
    const arrow = '→↓←↑'[this.gusts % WIND.length];
    return tr(`Next gust ${arrow} in ${hops(this.gustIn)}`, `Следующий порыв ${arrow} через ${hops(this.gustIn)}`);
  }

  /**
   * One move has passed: the wind counts down, and every few moves a gust blows. It pushes you a cell
   * downwind, or right across a gully, unless something just upwind shelters you. In Gentle mode it only
   * carries you when you're standing still on purpose. Returns true when it carried you over a gully.
   */
  private async windStep(waited: boolean) {
    this.gustIn--;
    if (this.gustIn > 0) {
      this.showWind();
      this.refreshQuests();
      return false;
    }
    const d = WIND[this.gusts % WIND.length];
    this.gusts++;
    this.gustIn = GUST_EVERY;
    this.onGust(d);
    this.sound.gust();
    const to = this.gentle && !waited ? null : gustTo(this.pos, d, this.cellAt, (c) => this.walkable(c));
    let ride = false;
    if (to) {
      ride = manhattan(to, this.pos) > 1;
      this.busy = true;
      const from = this.player.position.clone(), end = toWorld(to[0], to[1], this.cellY(to));
      this.face(to);
      const lift = ride ? 0.85 : 0.16;
      await tween(ride ? 500 + 160 * manhattan(to, this.pos) : 280, (k) => {
        this.player.position.lerpVectors(from, end, k);
        this.player.position.y += Math.sin(Math.PI * k) * lift;
        this.hopper.rotation.z = Math.sin(k * Math.PI * (ride ? 4 : 2)) * (ride ? 0.35 : 0.2);
      }, easeInOut);
      this.hopper.rotation.z = 0;
      this.pos = to;
      this.busy = false;
      this.collectHere();
    }
    this.showWind();
    this.refreshQuests();
    if (!to) return false;
    if (ride) {
      this.sound.chime([0, 7, 12]);
      this.ui.toast(tr('Wheee! The wind carried you right over the gully!', 'Уиии! Ветер перенёс тебя прямо через овраг!'));
      return true;
    }
    if (!this.windTold) {
      this.windTold = true;
      this.ui.toast(tr('Whoosh! A gust pushed you along. The teal leaves show where you are sheltered.', 'Ффух! Порыв подтолкнул тебя. Бирюзовые листики показывают, где можно укрыться.'));
    }
    this.nudged = true;
    return false;
  }

  private async introAutumn() {
    const { nar, pip, pebble, tuck, grim } = this.S;
    this.showWind();
    await this.ui.say([
      [nar, tr('Over the page, autumn had painted the bluffs red and gold, and the wind was in a playful mood.', 'А за страницей осень раскрасила утёсы в красный и золотой, и ветер был в игривом настроении.')],
      [tuck, tr('Leaves! Hundreds of them, and every one a different colour!', 'Листья! Сотни листьев, и все разного цвета!')],
      [pebble, tr('Look, the geese are gathering on the headland. They are getting ready to fly south for the winter.', 'Смотрите, гуси собираются на мысу. Они готовятся улететь на юг на зиму.')],
    ]);
    this.sound.splash(0.6);
    await this.ui.say([
      [grim, tr("Hello, friends! I wanted to give the geese a goodbye they'd never forget, so I blew my biggest spout ever. FWOOSH!", 'Привет, друзья! Я хотел устроить гусям такие проводы, чтобы они их никогда не забыли, и выпустил самый большой фонтан в своей жизни. ФШШУХ!')],
      [grim, tr("...and little Fluff, the youngest gosling, got such a fright that she fluttered off into the bluffs. Now she can't find her way back, and the flock leaves today.", '...А малышка Пушинка, самая младшая в стае, так испугалась, что упорхнула в утёсы. Теперь она не может найти дорогу назад, а стая улетает сегодня.')],
      [pip, tr('Oh, Grimfin...', 'Ох, Гримфин...')],
    ]);
    const r = await this.ui.ask(grim, tr('It was my fault. Will you forgive me?', 'Это я виноват. Вы меня простите?'), [tr('Of course, Grimfin', 'Конечно, Гримфин'), tr('You frightened her!', 'Ты же её напугал!')]);
    await this.ui.say(r === 0
      ? [[grim, tr("Thank you. I'll help put it right, I promise.", 'Спасибо. Я помогу всё исправить, обещаю.')]]
      : [
        [grim, tr("I did. Next time I'll look who's nearby before I go FWOOSH.", 'Напугал. В следующий раз я сначала посмотрю, кто рядом, а потом уже ФШШУХ.')],
        [pebble, tr("Being sorry and helping is what counts. Let's find her together.", 'Главное, что тебе жаль и ты помогаешь. Давайте найдём её вместе.')],
      ]);
    this.kiteMet = true;
    await this.ui.say([
      [grim, tr("I saw her from the water: she's on a little ledge in the middle of the big gully. Nobody can walk there. Only the wind can carry you.", 'Я видел её с воды: она на маленьком уступе посреди большого оврага. Пешком туда не дойти. Туда может донести только ветер.')],
      [pip, tr('And a gust snatched Tuck\'s kite, the one I gave him at the party! It landed on the rock in the middle of the little gully.', 'А порыв ветра вырвал змея Тука, которого я подарил ему на празднике! Он упал на скалу посреди маленького оврага.')],
      [pebble, tr('Watch the windsock in the corner! It points where the next gust will blow, and the dots count down the hops until it comes.', 'Следи за ветроуказателем в углу! Он показывает, куда подует следующий порыв, а точки считают ходы до него.')],
      [pebble, tr("Stand behind a rock or a tree and the gust can't push you. The teal leaves on the ground show the safe spots.", 'Встань за камень или дерево, и порыв тебя не сдвинет. Бирюзовые листики на земле показывают, где можно укрыться.')],
      [tuck, tr('Or stand right at the edge of a gully, and let the wind carry you across like a leaf. Wheee!', 'А можно встать на самый край оврага, и ветер перенесёт тебя, как листик. Уиии!')],
      [nar, touch
        ? tr('Every hop brings the next gust closer. Tap where you stand, or the ⏳ button, to wait for it. An orange square shows where it will carry you.', 'Каждый прыжок приближает следующий порыв. Чтобы подождать, нажми на себя или на кнопку ⏳. Оранжевый квадратик покажет, куда тебя унесёт.')
        : tr('Every hop brings the next gust closer. Click where you stand, press Space or the ⏳ button to wait for it. An orange square shows where it will carry you.', 'Каждый прыжок приближает следующий порыв. Чтобы подождать, нажми на себя, на пробел или на кнопку ⏳. Оранжевый квадратик покажет, куда тебя унесёт.')],
    ]);
    this.refreshQuests();
  }

  private async talkAutumn(who: string) {
    const { pip, pebble, tuck } = this.S;
    const L = this.level!;
    if (who === 'pip' && this.inv.has('kite')) {
      this.inv.delete('kite');
      this.kiteHelped = true;
      this.refreshInventory();
      this.sound.chime([0, 4, 7, 12]);
      this.hearts(L.actors.get('pip')!.position, 6);
      await this.ui.say([[pip, tr("Tuck's kite! Thank you! We'll fly it at the winter festival, high enough for everyone to see.", 'Змей Тука! Спасибо! Мы запустим его на зимнем празднике, так высоко, чтобы все видели.')]]);
      this.refreshQuests();
      return;
    }
    if (this.farewellDone && who !== 'tuck') return this.autumnEnd();
    if (who === 'pip') {
      return this.ui.say([[pip, this.kiteHelped
        ? tr('Look how it dances in the wind!', 'Смотри, как он танцует на ветру!')
        : tr('Stand at the edge of the little gully and wait for a gust that blows →. It will carry you onto the rock.', 'Встань на край маленького оврага и дождись порыва →. Он донесёт тебя до скалы.')]]);
    }
    if (who === 'pebble') {
      return this.ui.say([[pebble, pick([
        tr('The wind turns round like a clock hand: →, then ↓, then ←, then ↑.', 'Ветер поворачивается, как стрелка часов: →, потом ↓, потом ←, потом ↑.'),
        tr('If a gust is about to push you the wrong way, hide behind something. Look for the teal leaves.', 'Если порыв вот-вот толкнёт тебя не туда, спрячься за чем-нибудь. Ищи бирюзовые листики.'),
        tr('Fluff is so small. She must be very frightened out there.', 'Пушинка такая маленькая. Ей, наверное, очень страшно там одной.'),
      ])]]);
    }
    return this.ui.say([[tuck, this.farewellDone
      ? tr("I'll keep the reddest leaf in the scrapbook, to remember the geese.", 'Самый красный листик я положу в альбом, на память о гусях.')
      : tr("I'm collecting the prettiest leaves for our scrapbook! This one is redder than a lingonberry.", 'Я собираю самые красивые листья для нашего альбома! Вот этот краснее брусники.')]]);
  }

  private async talkGrimAutumn() {
    const { grim } = this.S;
    return this.ui.say([[grim, this.fluffCarried || this.farewellDone
      ? tr("You found her! Oh, I'm so glad.", 'Ты её нашла! Ой, как я рад.')
      : tr('She is on the ledge in the big gully. Stand at the edge and ride a gust →!', 'Она на уступе в большом овраге. Встань на край и лети на порыве →!')]]);
  }

  private async talkFluff() {
    const { fluff } = this.S;
    const L = this.level!;
    await this.ui.say([[fluff, tr("Peep! The big FWOOSH scared me, and the wind blew me all the way here. Now I can't get back to Mama!", 'Пи! Большой ФШШУХ меня напугал, и ветер занёс меня сюда. А теперь я не могу вернуться к маме!')]]);
    await this.ui.ask(fluff, tr('Can I ride with you?', 'Можно мне с тобой?'), [tr('Hop into my hood!', 'Залезай ко мне в капюшон!'), tr('Hold on tight!', 'Держись крепче!')]);
    this.fluffCarried = true;
    const c = L.actorCell.get('fluff')!;
    const pv = L.actors.get('fluff')!;
    L.actors.delete('fluff');
    L.actorCell.delete('fluff');
    L.grid[c[1]][c[0]] = '.';
    this.flyAway(pv);
    const ride = makeCutout(this.art.fluff, 0.26, 4);
    ride.position.set(-0.2, 0.58, -0.04);
    ride.scale.x = -1; // she looks the way you're going
    this.facing.add(ride);
    this.fluffRide = ride;
    this.sound.chime([0, 4, 7, 12]);
    this.hearts(this.player.position, 5);
    this.makeShelter(L);
    this.showWind();
    this.ui.toast(tr('Fluff is snug in your hood. Now to the headland: from the bottom of the ledge, a gust ↓ will carry you there.', 'Пушинке тепло и уютно в капюшоне. Теперь на мыс: с нижнего края уступа порыв ↓ донесёт тебя туда.'));
    this.refreshQuests();
  }

  private async talkPtarmigan() {
    const { ptarmigan } = this.S;
    const L = this.level!;
    if (this.lingonHelped) return this.ui.say([[ptarmigan, tr("Jam for your festival! I won't forget.", 'Варенье к вашему празднику! Я не забуду.')]]);
    const lines: Line[] = [];
    if (!this.ptarmiganMet) {
      this.ptarmiganMet = true;
      lines.push([ptarmigan, tr('Oh dear, oh dear! I picked lingonberries all autumn for my winter larder, and the wind blew every sprig away. Could you find three?', 'Ох, батюшки! Я всю осень собирала бруснику на зиму, а ветер раскидал все веточки. Найдёшь три?')]);
    }
    const carrying = this.lingonFound - this.lingonGiven;
    if (carrying > 0) {
      this.lingonGiven += carrying;
      this.refreshInventory();
      this.sound.chime([0, 4, 7]);
      if (this.lingonGiven >= 3) {
        this.lingonHelped = true;
        this.hearts(L.actors.get('ptarmigan')!.position, 6);
        lines.push([ptarmigan, tr("All three! I'll make lingonberry jam, and save a jar for your winter festival.", 'Все три! Я сварю брусничное варенье и оставлю баночку к вашему зимнему празднику.')]);
      } else {
        lines.push([ptarmigan, tr(`Lovely! That's ${this.lingonGiven} of 3.`, `Чудесно! Уже ${this.lingonGiven} из 3.`)]);
      }
    } else if (!lines.length) {
      lines.push([ptarmigan, tr(`${this.lingonGiven} of 3 sprigs. The wind scattered them all over the bluffs.`, `Веточек ${this.lingonGiven} из 3. Ветер разбросал их по всем утёсам.`)]);
    }
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private async talkGoose() {
    const { goose } = this.S;
    if (!this.fluffCarried) {
      return this.ui.say([[goose, tr("Have you seen my littlest, Fluff? We can't fly south without her.", 'Вы не видели мою младшенькую, Пушинку? Мы не можем улететь на юг без неё.')]]);
    }
    return this.farewell();
  }

  /** Fluff goes home, everyone says goodbye, and the geese fly south over the page. */
  private async farewell() {
    const { goose, fluff, grim, pip, pebble, tuck, nar } = this.S;
    const L = this.level!;
    this.busy = true;
    this.keep();
    this.fluffCarried = false;
    const mama = L.actors.get('goose')!;
    // Fluff hops down from your hood to her mama
    if (this.fluffRide) this.facing.remove(this.fluffRide);
    this.fluffRide = null;
    const baby = this.stand(L, this.art.fluff, 0.36, mama.position.clone().add(new THREE.Vector3(-0.45, 0, 0.3)), 0, 4);
    baby.visible = true;
    baby.rotation.x = 0;
    this.sound.chime([0, 4, 7, 12, 16]);
    this.hearts(mama.position, 9);
    await this.ui.say([
      [goose, tr('Fluff! My littlest! Oh, thank you, thank you.', 'Пушинка! Моя младшенькая! Ох, спасибо тебе, спасибо.')],
      [fluff, tr('Mama, I rode in a hood! And I flew over a gully on the wind!', 'Мама, я ехала в капюшоне! И перелетела через овраг на ветру!')],
    ]);
    // the friends come round the point on Grimfin's back, and he waits just offshore
    const spots = ([[19, 11], [18, 11], [18, 12], [19, 12], [17, 12]] as Cell[]).filter((c) => !same(c, this.pos));
    const who: [string, string][] = [['pip', 'A'], ['pebble', 'B'], ['tuck', 't']];
    await this.grimSwim(L.def.wind!.farewell);
    for (const [i, [id, ch]] of who.entries()) {
      const pv = L.actors.get(id)!;
      const old = L.actorCell.get(id)!;
      const to = spots[i];
      await tween(160, (k) => pv.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
      L.grid[old[1]][old[0]] = '.';
      L.grid[to[1]][to[0]] = ch;
      L.actorCell.set(id, to);
      pv.position.copy(toWorld(to[0], to[1], LAND_Y));
      this.sound.fold(0.3);
      await tween(260, (k) => pv.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    }
    await this.ui.say([
      [nar, tr('Grimfin gave the others a ride round the point, so they could say goodbye too.', 'Гримфин довёз остальных вокруг мыса, чтобы они тоже успели попрощаться.')],
      [grim, tr("Little Fluff, I'm very sorry I frightened you with my spout.", 'Малышка Пушинка, прости, что я напугал тебя своим фонтаном.')],
      [fluff, tr("That's alright, Uncle Grimfin. It was a very big spout. And a little bit beautiful.", 'Ничего, дядя Гримфин. Фонтан был очень большой. И даже немножко красивый.')],
      [goose, tr('Now we can fly south together. Thank you all, and you too, Grimfin.', 'Теперь мы можем лететь на юг все вместе. Спасибо вам всем, и тебе тоже, Гримфин.')],
      [tuck, tr('Will you come back?', 'А вы вернётесь?')],
      [goose, tr('Every spring, when the snow melts. Look up and listen for us.', 'Каждую весну, когда растает снег. Смотрите в небо и слушайте.')],
    ]);
    // up and away, one after another, over the top of the page
    const flyers = [mama, baby, ...[...L.actors.entries()].filter(([id]) => id.startsWith('flock:')).map(([, f]) => f)];
    for (const [id, c] of [...L.actorCell.entries()]) {
      if (id === 'goose' || id.startsWith('flock:')) {
        L.grid[c[1]][c[0]] = '.';
        L.actorCell.delete(id);
      }
    }
    this.camWide = true;
    await Promise.all(flyers.map((f, i) => {
      const p0 = f.position.clone();
      return wait(i * 260).then(() => {
        this.sound.honk();
        return tween(2600, (k) => {
          f.position.set(p0.x - k * 9 - Math.sin(k * 6) * 0.2, p0.y + k * 6, p0.z - k * 7);
          (f.userData.inner as THREE.Group).rotation.z = Math.sin(k * 20) * 0.12;
        }, easeIn);
      }).then(() => (f.visible = false));
    }));
    this.camWide = false;
    this.makeShelter(L);
    this.showWind();
    await this.ui.say([
      [pebble, tr('Goodbye! Fly safe!', 'До свидания! Счастливого пути!')],
      [tuck, tr("I'll miss them.", 'Я буду по ним скучать.')],
      [pebble, tr("Me too. We only miss the ones we love. That's how you know they were good friends.", 'Я тоже. Скучают только по тем, кого любят. Значит, они были хорошими друзьями.')],
      [pip, tr('Brr. Did anyone else feel that? The wind is getting cold.', 'Брр. Чувствуете? Ветер становится холодным.')],
    ]);
    this.farewellDone = true;
    this.refreshQuests();
    await this.autumnEnd();
  }

  private async autumnEnd() {
    const { tuck, nar } = this.S;
    this.busy = true;
    const waiting = !this.kiteHelped || !this.lingonHelped;
    const choice = await this.ui.ask(tuck, waiting
      ? tr("The geese are on their way. It's getting chilly... I wonder what comes next. Somebody might still need us here, though. Turn the page anyway?", 'Гуси уже в пути. Становится зябко... Интересно, что дальше? Но здесь ещё кому-то может быть нужна помощь. Всё равно перевернём страницу?')
      : tr("The geese are on their way. It's getting chilly... I wonder what comes next. Shall we turn the page?", 'Гуси уже в пути. Становится зябко... Интересно, что дальше? Перевернём страницу?'),
    [tr('Turn the page', 'Перевернуть страницу'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[nar, tr('And so the friends turned the page, toward the first frost...', 'И друзья перевернули страницу, навстречу первым заморозкам...')]]);
      this.finish?.();
    } else {
      this.busy = false;
    }
  }

  // ---------------------------------------------------------------- first frost

  /** Freeze (or thaw) every lake cell to match the frost ring and the lit lanterns, and outline the next ring. */
  private applyFrost(instant: boolean) {
    const L = this.level!;
    const level = frostLevel(this.frostTurn);
    const lit = [...L.lamps.values()].filter((l) => l.lit).map((l) => l.cell);
    const hole = L.def.frost!.grim;
    let froze = false;
    for (const ice of L.ice.values()) {
      const [x, z] = ice.cell;
      const ring = L.frostRing[z][x];
      const f = isFrozen(ice.cell, ice.ch, ring, level, lit, hole);
      ice.outline.visible = !f && isFrozen(ice.cell, ice.ch, ring, level + 1, lit, hole);
      L.grid[z][x] = f ? '_' : ice.ch;
      const pg = ice.plate;
      if (instant) {
        pg.visible = f;
        pg.scale.setScalar(1);
      } else if (f !== ice.frozen) {
        if (f) {
          froze = true;
          pg.visible = true;
          tween(420, (k) => pg.scale.setScalar(Math.max(0.001, k)), easeOutBack);
        } else {
          tween(420, (k) => pg.scale.setScalar(Math.max(0.001, 1 - k)), easeIn).then(() => {
            if (!ice.frozen) pg.visible = false;
            else pg.scale.setScalar(1);
          });
        }
      }
      ice.frozen = f;
    }
    if (froze) {
      this.sound.crack(0.3);
      this.sound.chime([12, 16, 19]);
    }
  }

  /** One move has passed: every few moves the frost creeps out another ring. */
  private frostStep() {
    const before = frostLevel(this.frostTurn);
    this.frostTurn++;
    this.applyFrost(frostLevel(this.frostTurn) === before);
    this.refreshQuests();
  }

  private setLamp(l: { pv: THREE.Group; lit: boolean; light: THREE.PointLight }, on: boolean) {
    l.lit = on;
    const [off, glow] = l.pv.userData.faces as THREE.Object3D[];
    off.visible = !on;
    glow.visible = on;
    l.light.intensity = on ? 2.4 : 0;
  }

  private async lightLamp(id: string) {
    const { nar } = this.S;
    const L = this.level!;
    const l = L.lamps.get(id)!;
    if (l.lit) return this.ui.say([[nar, tr('The lantern glows warm, and the water beside it stays open.', 'Фонарь светит тепло, и вода рядом с ним не замерзает.')]]);
    const here = L.ice.get(key(this.pos));
    if (here?.ch === ')' && here.frozen && manhattan(l.cell, this.pos) <= 2) {
      return this.ui.toast(tr('Step onto the bank first, or the melting ice will give you wet feet!', 'Сначала встань на берег, а то лёд растает, и ноги промокнут!'));
    }
    this.setLamp(l, true);
    this.sound.flare();
    this.hearts(l.pv.position, 3);
    this.applyFrost(false);
    const n = [...L.lamps.values()].filter((x) => x.lit).length;
    if (n === L.lamps.size) return this.freeGrimfin();
    this.ui.toast(tr(`A lantern lit! ${n}/${L.lamps.size}. The ice beside it melts back into water.`, `Фонарь зажжён! ${n}/${L.lamps.size}. Лёд рядом с ним снова становится водой.`));
    this.refreshQuests();
  }

  private async introFrost() {
    const { nar, pip, pebble, tuck, grim } = this.S;
    await this.ui.say([
      [nar, tr('Over the page, the nights grew long. The first frost crept across the lake, and the stars came out to watch.', 'А за страницей ночи стали длинными. Первый мороз пополз по озеру, и звёзды вышли посмотреть.')],
      [tuck, tr("It's so quiet. Listen, the ice is singing!", 'Как тихо. Слушайте, лёд поёт!')],
    ]);
    this.sound.splash(0.6);
    await this.ui.say([
      [grim, tr('Help! Friends! Over here!', 'Помогите! Друзья! Я здесь!')],
      [grim, tr('I took a shortcut up the river to watch the northern lights from the lake. But the frost is closing in, and the channel back to the sea is freezing over!', 'Я срезал путь по реке в озеро, чтобы посмотреть на северное сияние. А мороз всё ближе, и протока к морю замерзает!')],
      [grim, tr("I'm paddling round and round to keep this hole open, but I can't hold the whole channel.", 'Я плаваю по кругу, чтобы эта полынья не замёрзла, но всю протоку мне не удержать.')],
      [pebble, tr("The owl's lanterns! There are three posts along the channel. Their warmth keeps the water from freezing.", 'Фонари совы! Вдоль протоки стоят три фонаря. Их тепло не даёт воде замёрзнуть.')],
      [pip, tr("But the lake is in the way. The new ice is slippery: once you start sliding, you won't stop until something stops you!", 'Но на пути озеро. Новый лёд скользкий: как разгонишься — не остановишься, пока во что-нибудь не упрёшься!')],
      [pebble, tr('The frost spreads out from every shore, a ring at a time. The dashed lace shows where it freezes next.', 'Мороз ползёт от каждого берега, кольцо за кольцом. Пунктирное кружево показывает, где замёрзнет дальше.')],
      [nar, touch
        ? tr('Every hop lets the frost creep further. Tap where you stand, or the ⏳ button, to wait for it.', 'С каждым прыжком мороз ползёт дальше. Чтобы подождать, нажми на себя или на кнопку ⏳.')
        : tr('Every hop lets the frost creep further. Click where you stand, press Space or the ⏳ button to wait for it.', 'С каждым прыжком мороз ползёт дальше. Чтобы подождать, нажми на себя, на пробел или на кнопку ⏳.')],
    ]);
    this.refreshQuests();
  }

  private async talkFrost(who: string) {
    const { pip, pebble, tuck } = this.S;
    if (this.auroraSeen) return this.frostEnd();
    if (this.grimFree) {
      return this.ui.say([[who === 'pip' ? pip : who === 'tuck' ? tuck : pebble, tr("Up the owl's hill! The lights are starting!", 'На холм совы! Сияние начинается!')]]);
    }
    if (who === 'pip') {
      return this.ui.say([[pip, pick([
        tr('Rocks frozen in the ice make good brakes. So do the little islands.', 'Камни во льду — хорошие тормоза. И островки тоже.'),
        tr('If the ice doesn\'t reach far enough yet, wait a little. It grows every few hops.', 'Если лёд ещё не дотянулся, подожди немножко. Он растёт каждые несколько ходов.'),
      ])]]);
    }
    if (who === 'tuck') return this.ui.say([[tuck, tr('My flippers are cold. But look how the ice sparkles!', 'Ласты мёрзнут. Зато как лёд сверкает!')]]);
    return this.ui.say([[pebble, tr('One lantern on each side of the channel, and one at the far end, by the sea.', 'Один фонарь с этой стороны протоки, один с той, и ещё один в самом конце, у моря.')]]);
  }

  private async talkGrimFrost() {
    const { grim } = this.S;
    return this.ui.say([[grim, this.grimFree
      ? tr("Thank you! I'll watch the lights from the channel, right beside you.", 'Спасибо! Я буду смотреть на сияние из протоки, прямо рядом с вами.')
      : tr('Round and round and round... The lanterns, please!', 'Кругом, кругом, кругом... Фонари, пожалуйста!')]]);
  }

  /** All three lanterns lit: the channel is open water again, and Grimfin swims free. */
  private async freeGrimfin() {
    const { grim, pebble } = this.S;
    const L = this.level!;
    this.busy = true;
    this.sound.chime([0, 4, 7, 12, 16]);
    await this.ui.say([[grim, tr("The channel's open! I can feel the sea!", 'Протока открыта! Я чувствую море!')]]);
    await this.grimSwim([23, 7]);
    await wait(500);
    await this.grimSwim([20, 7]);
    this.hearts(L.actors.get('grim')!.position, 6);
    await this.ui.say([[grim, tr('I took a shortcut without telling anyone, and you all had to come out in the cold to rescue me.', 'Я срезал путь, никому не сказав, и вам всем пришлось выйти на мороз, чтобы меня спасать.')]]);
    const r = await this.ui.ask(grim, tr("I'm sorry I gave you such a fright. Will you forgive me?", 'Простите, что я вас так напугал. Вы меня простите?'), [tr('Of course, Grimfin', 'Конечно, Гримфин'), tr('You had us so worried!', 'Мы так за тебя волновались!')]);
    await this.ui.say(r === 0
      ? [[grim, tr('You are the best friends a silly orca ever had.', 'Вы самые лучшие друзья, какие только бывают у глупенькой косатки.')]]
      : [
        [grim, tr("I know. Next time I'll ask before I take a shortcut.", 'Знаю. В следующий раз я сначала спрошу, а потом уже буду срезать путь.')],
        [pebble, tr("We're just glad you're safe.", 'Главное, что ты цел.')],
      ]);
    await this.ui.say([[grim, tr("Look up! The lights are beginning. Go up the owl's hill, quick!", 'Смотрите вверх! Начинается сияние. Скорее на холм совы!')]]);
    // on the far bank from the hill: he gives you a ride over the open channel
    if (this.pos[1] > L.def.frost!.grim[1]) {
      await this.ui.say([[grim, tr("Hop on, I'll carry you across!", 'Залезай, я перевезу тебя на тот берег!')]]);
      const to: Cell = [this.pos[0], L.def.frost!.grim[1] - 1];
      if (L.grid[to[1]][to[0]] !== '.') to[0] = 19;
      const a = this.player.position.clone(), mid = toWorld(this.pos[0], L.def.frost!.grim[1], 0.35), b = toWorld(to[0], to[1], LAND_Y);
      this.sound.splash(0.5);
      await tween(450, (k) => this.player.position.lerpVectors(a, mid, k), easeOut);
      await tween(450, (k) => {
        this.player.position.lerpVectors(mid, b, k);
        this.player.position.y += Math.sin(Math.PI * k) * 0.3;
      }, easeIn);
      this.pos = to;
    }
    this.grimFree = true;
    this.busy = false;
    this.refreshQuests();
  }

  private async talkOwl() {
    const { owl } = this.S;
    const L = this.level!;
    if (this.inv.has('chart')) {
      this.inv.delete('chart');
      this.chartHelped = true;
      this.refreshInventory();
      this.sound.chime([0, 4, 7, 12]);
      this.hearts(L.actors.get('owl')!.position, 6);
      await this.ui.say([[owl, tr('My star chart! Hoo, thank you. Now I can tell you every star by name. Come up the hill when the lights begin.', 'Моя звёздная карта! Ух, спасибо. Теперь я назову тебе каждую звезду. Поднимайся на холм, когда начнётся сияние.')]]);
      this.refreshQuests();
      return;
    }
    if (this.chartHelped) return this.ui.say([[owl, tr('Hoo-hoo. Soon, soon.', 'Ух-ху. Скоро, скоро.')]]);
    if (!this.owlMet) {
      this.owlMet = true;
      await this.ui.say([
        [owl, tr('Hoo! Welcome, little ones. Tonight the sky will dance: the first lights of winter.', 'Ух! Добро пожаловать, малыши. Сегодня небо будет танцевать: первое сияние зимы.')],
        [owl, tr('But the wind took my star chart, and now it lies on the island in the middle of the lake. Without it I muddle up all the stars!', 'Но ветер унёс мою звёздную карту, и теперь она лежит на островке посреди озера. Без неё я путаю все звёзды!')],
      ]);
      this.refreshQuests();
      return;
    }
    return this.ui.say([[owl, tr('The island in the middle of the lake, little one. Mind the slippery ice.', 'На островке посреди озера, малышка. Осторожнее, лёд скользкий.')]]);
  }

  private async talkLemming() {
    const { lemming } = this.S;
    const L = this.level!;
    if (this.nestHelped) return this.ui.say([[lemming, tr('Shh... the pups are fast asleep in the softest nest on the page.', 'Тсс... малыши крепко спят в самом мягком гнёздышке на странице.')]]);
    const lines: Line[] = [];
    if (!this.nestMet) {
      this.nestMet = true;
      lines.push([lemming, tr("Oh, hello! The snow is coming, and our nest is so thin. Four little pups, and not a scrap of fluff to keep them warm! Could you find three tufts of cotton grass? They grow on the islands.", 'Ой, здравствуй! Скоро снег, а гнёздышко у нас совсем тоненькое. Четверо малышей, и ни пушинки, чтобы их согреть! Найдёшь три пучка пушицы? Она растёт на островках.')]);
    }
    const carrying = this.tuftsFound - this.tuftsGiven;
    if (carrying > 0) {
      this.tuftsGiven += carrying;
      this.refreshInventory();
      this.sound.chime([0, 4, 7]);
      if (this.tuftsGiven >= 3) {
        this.nestHelped = true;
        this.hearts(L.actors.get('lemming')!.position, 6);
        lines.push([lemming, tr('Three! The softest nest on the whole page. Sleep tight, my darlings.', 'Три! Самое мягкое гнёздышко на всей странице. Спите сладко, мои хорошие.')]);
      } else {
        lines.push([lemming, tr(`So soft! That's ${this.tuftsGiven} of 3.`, `Какая мягкая! Уже ${this.tuftsGiven} из 3.`)]);
      }
    } else if (!lines.length) {
      lines.push([lemming, tr(`${this.tuftsGiven} of 3 tufts. They grow on the little islands in the lake.`, `Пучков ${this.tuftsGiven} из 3. Пушица растёт на островках в озере.`)]);
    }
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private auroraSeen = false;

  /** Everyone on the owl's hill, quiet, watching the northern lights. */
  private async auroraScene() {
    const { nar, owl, pip, pebble, tuck, grim } = this.S;
    const L = this.level!;
    this.busy = true;
    // the friends come up the hill to sit beside you
    const spots = ([[20, 4], [21, 4], [22, 3], [22, 4], [19, 3]] as Cell[]).filter((c) => !same(c, this.pos) && L.grid[c[1]][c[0]] === '.');
    const who: [string, string][] = [['pip', 'A'], ['pebble', 'B'], ['tuck', 't']];
    for (const [i, [id, ch]] of who.entries()) {
      const pv = L.actors.get(id), old = L.actorCell.get(id), to = spots[i];
      if (!pv || !old || !to) continue;
      await tween(160, (k) => pv.scale.setScalar(Math.max(0.001, 1 - k)), easeIn);
      L.grid[old[1]][old[0]] = '.';
      L.grid[to[1]][to[0]] = ch;
      L.actorCell.set(id, to);
      pv.position.copy(toWorld(to[0], to[1], LAND_Y));
      this.sound.fold(0.3);
      await tween(260, (k) => pv.scale.setScalar(Math.max(0.001, k)), easeOutBack);
    }
    this.camWide = true;
    tween(1600, (k) => (this.camLift = k), easeInOut);
    tween(3000, (k) => (this.auroraGlow = k), easeInOut);
    this.sound.chime([0, 7, 12, 16, 19]);
    await wait(1800);
    const lines: Line[] = [
      [nar, tr('And then, all at once, the whole sky began to glow.', 'И вдруг всё небо засветилось.')],
      [owl, tr('Green, like new moss in spring. Pink, like the inside of a shell. And violet, like the evening before snow.', 'Зелёный, как молодой мох весной. Розовый, как раковина изнутри. А фиолетовый — как вечер перед снегом.')],
    ];
    if (this.chartHelped) lines.push([owl, tr('And above them, the stars: the Great Bear, the Little Bear, and the North Star that never moves. Whenever you are lost, it shows the way home.', 'А над ними звёзды: Большая Медведица, Малая Медведица и Полярная звезда, которая никогда не сходит с места. Если заблудишься, она покажет дорогу домой.')]);
    lines.push([pebble, tr("Let's not say anything for a while. Let's just look.", 'Давайте немножко помолчим. Просто посмотрим.')]);
    await this.ui.say(lines);
    // a quiet moment, with nothing to do but look
    await wait(4500);
    await this.ui.say([
      [tuck, tr('...', '...')],
      [grim, tr('This was worth the shortcut. Well... almost.', 'Ради такого стоило срезать путь. Ну... почти.')],
      [pip, tr("It's getting colder. I think I can smell snow.", 'Становится холоднее. Кажется, пахнет снегом.')],
    ]);
    await tween(1400, (k) => (this.camLift = 1 - k), easeInOut);
    this.camWide = false;
    this.auroraSeen = true;
    this.refreshQuests();
    await this.frostEnd();
  }

  private async frostEnd() {
    const { tuck, nar } = this.S;
    this.busy = true;
    const waiting = !this.nestHelped || !this.chartHelped;
    const choice = await this.ui.ask(tuck, waiting
      ? tr('Winter is coming. And winter means home. Somebody might still need us here, though. Turn the page anyway?', 'Скоро зима. А зима — это значит домой. Но здесь ещё кому-то может быть нужна помощь. Всё равно перевернём страницу?')
      : tr('Winter is coming. And winter means home. Shall we turn the page?', 'Скоро зима. А зима — это значит домой. Перевернём страницу?'),
    [tr('Turn the page', 'Перевернуть страницу'), tr('Not yet', 'Ещё нет')]);
    if (choice === 0) {
      await this.ui.say([[nar, tr('And so the friends turned the page, toward winter, and home...', 'И друзья перевернули страницу, навстречу зиме и дому...')]]);
      this.finish?.();
    } else {
      this.busy = false;
    }
  }

  // ---------------------------------------------------------------- Book Two: winter

  private async introWinter() {
    const { nar, pip, pebble, tuck, grim, puffin } = this.S;
    const L = this.level!;
    await this.ui.say([
      [nar, tr('And so the year came all the way round. Snow fell on the shore again, and everyone the friends had met was coming home for the winter festival.', 'Так год прошёл полный круг. На берег снова падал снег, и все, с кем друзья познакомились за этот год, собирались домой на зимний праздник.')],
      [tuck, tr('Home! I can almost smell the fish cake.', 'Домой! Я уже почти чувствую запах рыбного торта.')],
    ]);
    this.sound.splash(0.6);
    await this.ui.say([
      [grim, tr('Hello, friends! Everyone says I am the guest of honour tonight. Me!', 'Привет, друзья! Все говорят, что сегодня я почётный гость. Я!')],
      [grim, tr("But after all the trouble I made this year... I'm not sure I should come.", 'Но после всех бед, что я натворил за этот год... Даже не знаю, стоит ли мне приходить.')],
      [pebble, tr('Grimfin, every time something went wrong, you said sorry and helped put it right. Of course you should come!', 'Гримфин, каждый раз, когда что-то шло не так, ты просил прощения и помогал всё исправить. Конечно, приходи!')],
      [grim, tr("Then... I'll swim round by sea and meet you at the harbour. See you there!", 'Тогда... я поплыву морем и встречу вас у гавани. До встречи!')],
    ]);
    const pv = L.actors.get('grim')!, inner = pv.userData.inner as THREE.Group;
    this.sound.splash(0.4);
    await tween(500, (k) => (inner.position.y = SURFACE + (DEEP - SURFACE) * k), easeIn);
    pv.visible = false;
    L.actorCell.delete('grim');
    // the blizzard blows in, and the page goes white
    this.sound.gust();
    const fog = this.white!.mesh.material as THREE.MeshBasicMaterial;
    this.white!.mesh.visible = true;
    await tween(1600, (k) => {
      fog.opacity = k;
      this.blizzard = k;
    }, easeInOut);
    await this.ui.say([
      [nar, tr('But then the wind turned, and a blizzard came whirling over the page. Everything went white.', 'Но тут ветер переменился, и над страницей закружила метель. Всё стало белым-бело.')],
      [pip, tr("I can't see a thing! Everybody, hold on to the one in front!", 'Ничего не видно! Держитесь все друг за друга!')],
      [puffin, tr('There you are, my dears! I came out to meet you. I hung bells on the marker posts along the path home.', 'Вот вы где, мои дорогие! Я вышла вас встречать. Я повесила колокольчики на столбики вдоль дороги домой.')],
      [puffin, tr('Ring each one and its lantern will light, so everyone lost in the snow can follow the sound home too.', 'Позвони в каждый, и его фонарик зажжётся, чтобы все, кто заблудился в снегу, тоже пошли домой на звон.')],
      [nar, tr('Listen for the bell, and follow the ringing note above the snow.', 'Прислушайся к колокольчику и иди за звенящей ноткой над снегом.')],
    ]);
    this.refreshQuests();
  }

  private async talkPuffinWinter() {
    const { puffin } = this.S;
    if (this.puffinWinterMet) {
      return this.ui.say([[puffin, this.woolFound >= 3
        ? tr('All three! Keep them safe, dear. I will knit like the wind at the festival.', 'Все три! Береги их, дорогая. На празднике я буду вязать быстрее ветра.')
        : tr(`${this.woolFound} of 3. Bring them to the festival, dear. Teal, sky blue and ice blue!`, `Клубков ${this.woolFound} из 3. Неси их на праздник, дорогая. Бирюзовый, голубой и ледяной!`)]]);
    }
    this.puffinWinterMet = true;
    const lines: Line[] = [
      [puffin, tr("And oh dear, the blizzard snatched my wool right out of my basket! Three balls: teal, sky blue and ice blue.", 'И ой-ой, метель выхватила шерсть прямо у меня из корзинки! Три клубка: бирюзовый, голубой и ледяной.')],
      [puffin, tr("I'm knitting Grimfin a scarf for the festival. He's never had a really long one. If you find them in the snow, bring them along to the festival.", 'Я вяжу Гримфину шарф к празднику. У него никогда не было по-настоящему длинного. Найдёшь клубки в снегу — неси их на праздник.')],
    ];
    if (this.woolFound > 0) lines.push([puffin, tr(`Oh! You already have ${this.woolFound}!`, `Ой! У тебя уже есть ${this.woolFound}!`)]);
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private async talkFoxWinter() {
    const { fox } = this.S;
    if (this.foxHelped) return this.ui.say([[fox, tr('All three home. Now, nobody wander off before the festival!', 'Все трое дома. Теперь чтобы никто не убегал до праздника!')]]);
    if (this.foxMet) return this.ui.say([[fox, tr(`${this.kitsFound} of 3 found. Oh, those rascals!`, `Найдено: ${this.kitsFound} из 3. Ох уж эти проказники!`)]]);
    this.foxMet = true;
    const lines: Line[] = [
      [fox, tr('Oh, thank goodness, a friend! My three kits dashed off to play in the snow, and now I can\'t see them anywhere.', 'Ох, как хорошо, что ты здесь! Мои трое лисят убежали играть в снегу, и теперь я нигде их не вижу.')],
      [fox, tr("Look for a fluffy tail poking out of the snow. They'll come bounding straight back to me.", 'Ищи, где из снега торчит пушистый хвостик. Они сразу прибегут ко мне.')],
    ];
    if (this.kitsFound > 0) lines.push([fox, tr(`Oh! ${this.kitsFound} of them are home already!`, `Ой! ${this.kitsFound} уже вернулись!`)]);
    await this.ui.say(lines);
    this.refreshQuests();
  }

  private talkGrimWinter() {
    return this.ui.say([[this.S.grim, tr('See you at the harbour!', 'Увидимся у гавани!')]]);
  }

  /** Ring a marker bell: its lantern lights, the snow clears round it, and friends lost in the blizzard come out to follow it home. */
  private async ringBell(id: string) {
    const { nar, pebble, pip } = this.S;
    const L = this.level!;
    const bell = L.lamps.get(id)!;
    if (bell.lit) return this.ui.say([[nar, tr('The bell rings out, clear and bright, over the snow.', 'Колокольчик звенит над снегом, звонко и ясно.')]]);
    this.busy = true;
    const order = this.bells.findIndex(([bid]) => bid === id);
    for (let i = 0; i < 3; i++) wait(i * 260).then(() => this.sound.bell(0, 1.3));
    this.setLamp(bell, true);
    this.bellsRung++;
    this.hearts(bell.pv.position, 4);
    this.drawWhiteout(this.pos);
    this.refreshQuests();
    await wait(700);
    await this.emerge(order, bell.cell);
    if (this.bellsRung === L.lamps.size) {
      this.sound.chime([0, 4, 7, 12, 16]);
      await this.ui.say([
        [pebble, tr('That\'s every bell! Listen... music! The festival must be just through the gate.', 'Это все колокольчики! Слышите... музыка! Праздник, наверное, сразу за воротами.')],
      ]);
    } else if (this.bellsRung === 1) {
      await this.ui.say([[pip, tr("It works! And listen, there's another bell, further on.", 'Получилось! И слушайте, дальше звенит ещё один колокольчик.')]]);
    } else {
      this.ui.toast(tr(`A bell rings! ${this.bellsRung}/${L.lamps.size}`, `Колокольчик звенит! ${this.bellsRung}/${L.lamps.size}`));
    }
    this.busy = false;
    this.refreshQuests();
  }

  /** Two friends lost in the blizzard hear a bell and come out of the snow beside it, then hurry on home. */
  private async emerge(order: number, at: Cell) {
    const L = this.level!;
    const S = this.S;
    type Guest = [string, HTMLCanvasElement, number, string, HTMLCanvasElement[]];
    const groups: Guest[][] = [
      [['eider', this.art.eider, 0.72, this.eiderHelped
        ? tr('We heard the bell! The chicks hatched in their own time, just as I said they would. Say hello, little ones!', 'Мы услышали колокольчик! Птенцы вылупились в своё время, как я и говорила. Поздоровайтесь, малыши!')
        : tr('We heard the bell! Is this the way to the festival?', 'Мы услышали колокольчик! Это дорога на праздник?'), this.eiderHelped ? [cachedArt('chick', A.chick), cachedArt('chick', A.chick)] : []],
      ['hare', this.art.hare, 0.8, this.hareHelped
        ? tr("My burrow stayed dry and cosy all year. Thank you! I'll hop ahead and tell everyone you're coming.", 'Моя норка весь год была сухой и уютной. Спасибо! Поскачу вперёд и скажу всем, что ты идёшь.')
        : tr("What a blizzard! I'll hop ahead and tell everyone you're coming.", 'Ну и метель! Поскачу вперёд и скажу всем, что ты идёшь.'), []]],
      [['crab', this.art.crab, 0.42, this.crabHelped
        ? tr('Clack-clack! My new shell is SO roomy. I brought the flag from our sandcastle for the festival!', 'Щёлк-щёлк! Моя новая раковина ТАКАЯ просторная. Я принёс флажок с нашего песочного замка на праздник!')
        : tr('Clack-clack! I followed the bell sideways. Crabs always do.', 'Щёлк-щёлк! Я шёл на звон боком. Крабы всегда так ходят.'), []],
      ['ptarmigan', this.art.ptarmigan, 0.64, this.lingonHelped
        ? tr("I've got the lingonberry jam, every last drop! The wind won't take it this time.", 'Брусничное варенье со мной, до последней капельки! На этот раз ветер его не унесёт.')
        : tr("I've a little jam left. There's always enough to share.", 'У меня осталось немножко варенья. Поделиться всегда хватит.'), []]],
      [['owl', this.art.owl, 0.95, this.chartHelped
        ? tr('Hoo! Above the snow clouds, the North Star is shining. Whenever you are lost, it shows the way home. And so do friends.', 'Ух! Над снежными тучами светит Полярная звезда. Если заблудишься, она покажет дорогу домой. И друзья тоже.')
        : tr("Hoo! I couldn't see a thing until the lantern lit. Thank you, little one.", 'Ух! Я ничего не видела, пока не зажёгся фонарь. Спасибо, малышка.'), []],
      ['lemming', this.art.lemming, 0.6, this.nestHelped
        ? tr("The pups wanted to come too! They've slept in the warm nest since the first frost, and now they're wide awake.", 'Малыши тоже захотели пойти! С первых заморозков они спали в тёплом гнёздышке, а теперь совсем проснулись.')
        : tr('The pups want to see the festival. Hold paws, everyone!', 'Малыши хотят на праздник. Держитесь за лапки, все!'), this.nestHelped ? [this.art.lemming, this.art.lemming] : []]],
    ];
    const guests = groups[order];
    if (!guests) return;
    // two free squares near the bell, out of your way
    const free: Cell[] = [];
    for (let r = 1; r <= 2 && free.length < 2; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const c: Cell = [at[0] + dx, at[1] + dz];
        if (free.length < 2 && Math.abs(dx) + Math.abs(dz) === r && this.inBounds(c) && L.grid[c[1]][c[0]] === '.' && !same(c, this.pos) && !this.trail.some((t) => same(t, c))) free.push(c);
      }
    }
    const shown: THREE.Group[] = [];
    for (const [i, [id, art, h, line, kids]] of guests.entries()) {
      const c = free[i] ?? at;
      const pv = standee(makeCutout(art, h));
      pv.position.copy(toWorld(c[0], c[1], LAND_Y));
      kids.forEach((kart, j) => {
        const kid = makeCutout(kart, kart === this.art.lemming ? 0.3 : 0.28);
        kid.position.set((j ? 1 : -1) * 0.42, 0, 0.18);
        pv.add(kid);
      });
      pv.scale.setScalar(0.001);
      L.root.add(pv);
      shown.push(pv);
      this.sound.fold(0.5);
      await tween(360, (k) => pv.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      await this.ui.say([[S[id], line]]);
    }
    // off they go toward home, into the snow
    await Promise.all(shown.map((pv, i) => {
      const a = pv.position.clone(), b = a.clone().add(new THREE.Vector3(2.5, 0, 0));
      return tween(900, (k) => {
        pv.position.lerpVectors(a, b, k);
        pv.position.y = LAND_Y + Math.abs(Math.sin(k * Math.PI * 4)) * 0.12;
        pv.scale.setScalar(Math.max(0.001, 1 - k * k));
      }, linear, i * 150).then(() => {
        L.root.remove(pv);
        disposeObject(pv);
      });
    }));
  }

  /** Run pop-ups added to the page after it unfolded (their delays count from now), with paper sounds. */
  private popNew(L: Level, from: number) {
    let end = 0;
    const beats = new Set<number>();
    for (const p of L.pops.slice(from)) {
      tween(p.dur, p.set, p.ease, p.delay);
      end = Math.max(end, p.delay + p.dur);
      beats.add(Math.round((p.delay + p.dur * 0.6) / 160));
    }
    for (const b of beats) wait(b * 160).then(() => this.sound.fold(0.4));
    return wait(end + 60);
  }

  /** The gatefold behind the festival: it stands up folded, then opens out to show the year's photos. */
  private makeBackdrop(L: Level) {
    const W = L.def.winter!;
    const c = makeCanvas(1600, 800);
    const pages = LEVELS.filter((l) => l.book === 2 && l.id !== 'winter');
    const caps = pages.map((l) => tr(...({ spring: ['Spring', 'Весна'], summer: ['Summer', 'Лето'], autumn: ['Autumn', 'Осень'], frost: ['First Frost', 'Первые заморозки'] } as Record<string, Pair>)[l.id]));
    const imgs: (HTMLImageElement | null)[] = pages.map(() => null);
    const texL = canvasTex(c), texR = canvasTex(c);
    texL.repeat.set(0.5, 1);
    texR.repeat.set(0.5, 1);
    texR.offset.x = 0.5;
    const draw = () => {
      A.festivalBackdrop(c, imgs, caps, tr('Winter Festival', 'Зимний праздник'));
      texL.needsUpdate = texR.needsUpdate = true;
    };
    draw();
    const book = loadScrapbook();
    pages.forEach((l, i) => {
      const url = book[l.id]?.photo;
      if (!url) return;
      const img = new Image();
      img.onload = () => {
        if (this.level !== L) return;
        imgs[i] = img;
        draw();
      };
      img.src = url;
    });
    const leaf = (tex: THREE.Texture, dx: number) => {
      const geo = new THREE.PlaneGeometry(4, 4).translate(dx, 2, 0);
      const front = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }));
      const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#efe6d6', roughness: 0.95, side: THREE.BackSide }));
      front.castShadow = true;
      const g = new THREE.Group();
      g.add(front, back);
      return g;
    };
    const pivot = new THREE.Group();
    const hinge = new THREE.Group();
    pivot.add(leaf(texL, -2));
    hinge.add(leaf(texR, 2));
    pivot.add(hinge);
    pivot.position.set(toWorld(W.tree[0] + 0.5, 0).x, 0, BACK_Z + 0.55);
    L.root.add(pivot);
    // stands up still folded, then the right-hand leaf swings open
    this.addPop(L, 0, 700, easeOutBack, (k) => {
      pivot.visible = k > 0.02;
      pivot.rotation.x = (-Math.PI / 2) * (1 - k);
    });
    this.addPop(L, 750, 1000, easeInOut, (k) => (hinge.rotation.y = -Math.PI * (1 - k)));
  }

  /** The very end of Book Two: the blizzard blows out and the winter festival pops up, with everyone there. */
  private async festival() {
    const { nar, pip, pebble, tuck, grim, puffin, fox, walrus, bobble, ptarmigan, eider } = this.S;
    const L = this.level!;
    const W = L.def.winter!;
    this.busy = true;
    this.marker.visible = false;
    await this.ui.say([[nar, tr('As the friends stepped through the gate, the blizzard blew itself out, and the snow began to fall softly instead.', 'Едва друзья прошли через ворота, метель утихла, и снег стал падать тихо-тихо.')]]);
    // the snow settles, the whiteout lifts and evening falls
    const fog = this.white!.mesh.material as THREE.MeshBasicMaterial;
    this.sound.chime([0, 4, 7, 12, 16]);
    tween(2400, (k) => {
      this.blizzard = 1 - k;
      fog.opacity = 1 - k;
    }, easeInOut).then(() => (this.white!.mesh.visible = false));
    tween(3200, (k) => (this.dusk = 0.75 * k), easeInOut);
    for (const n of this.bellNotes) n.visible = false;
    this.focusAt = toWorld(W.tree[0], W.tree[1] + 1.6, 0);
    this.festPts = [toWorld(W.tree[0] - 4, 0), toWorld(W.tree[0] + 4, 0), toWorld(W.tree[0] - 4, 7), toWorld(W.tree[0] + 4, 7)];
    this.ui.setQuests([]);
    // the old cast at the start of the page slip away; everyone pops up at the festival
    for (const id of [...L.actors.keys()]) if (id === 'puffin' || id === 'fox' || id.startsWith('kit:')) L.actors.get(id)!.visible = false;
    await wait(1400);
    const from = L.pops.length;
    this.makeBackdrop(L);
    this.onStick(L, A.moon(), 1.1, toWorld(W.tree[0] - 5, 0).x, BACK_Z + 0.25, 3.9, 500);
    ([[-3.2, 3.3], [-1.6, 4.1], [2.2, 4.3], [3.6, 3.5], [-4.6, 4.4]] as const).forEach(([dx, y], i) => this.onStick(L, A.star(), 0.3, toWorld(W.tree[0] + dx, 0).x, BACK_Z + 0.2, y, 600 + i * 70));
    this.stand(L, A.festivalTree(), 2.5, toWorld(W.tree[0], W.tree[1], LAND_Y), 300, 6);
    this.stand(L, A.cake(), 0.5, toWorld(W.tree[0], W.tree[1] + 1.1, LAND_Y), 900, 4);
    let si = 0;
    const guest = (id: string, art: HTMLCanvasElement, h: number) => this.actor(L, `fest:${id}`, art, h, W.gather[si++], 900 + si * 90, 'waddle');
    const pipPv = guest('pip', this.art.pip, 0.82);
    guest('pebble', this.art.pebble, 0.78);
    guest('tuck', this.art.tuck, 0.78);
    guest('puffin', this.art.puffin, 0.78);
    guest('fox', this.art.fox, 0.78);
    for (let i = 0; i < 3; i++) guest('kit' + i, this.art.kit, 0.48);
    guest('bobble', this.art.bobble, 0.6);
    guest('walrus', this.art.walrusSpecs, 0.95);
    const eiderPv = guest('eider', this.art.eider, 0.72);
    guest('hare', this.art.hare, 0.8);
    guest('crab', this.art.crab, 0.42);
    const ptarPv = guest('ptarmigan', this.art.ptarmigan, 0.64);
    guest('owl', this.art.owl, 0.95);
    const lemPv = guest('lemming', this.art.lemming, 0.6);
    const kids = (pv: THREE.Group, art: HTMLCanvasElement, h: number, n: number) => {
      for (let j = 0; j < n; j++) {
        const kid = makeCutout(art, h);
        kid.position.set(-0.4 + j * 0.27, 0, 0.3 + (j % 2) * 0.08);
        pv.add(kid);
      }
    };
    if (this.eiderHelped) kids(eiderPv, cachedArt('chick', A.chick), 0.26, 3);
    if (this.nestHelped) kids(lemPv, this.art.lemming, 0.28, 4);
    if (this.lingonHelped) {
      const jar = makeCutout(A.jamJar(), 0.32, 4);
      jar.position.set(0.45, 0, 0.2);
      ptarPv.add(jar);
    }
    // the friends who walked with you join the party, and you walk in to stand by the tree
    this.line.forEach((f) => (f.visible = false));
    (async () => {
      for (const z of [W.stand[1] + 1, W.stand[1]]) await this.step([W.stand[0], z]);
    })();
    L.bigLight!.intensity = 0;
    tween(1500, (k) => (L.bigLight!.intensity = 3.2 * k), easeInOut, 600);
    tween(1600, (k) => (this.camLift = 0.35 * k), easeInOut);
    await this.popNew(L, from);
    await this.ui.say([
      [pebble, tr('Everyone came home.', 'Все вернулись домой.')],
      [puffin, tr("Welcome home, my dears! Come in, come in. There's fish cake for everyone.", 'С возвращением, мои дорогие! Заходите, заходите. Рыбного торта хватит на всех.')],
      [walrus, tr('Marvellous! And I can see every one of you perfectly.', 'Чудесно! И я прекрасно вижу каждого из вас.')],
      [bobble, tr('Is it time for the splash? Is it? Is it?', 'А уже пора плюхаться? Пора? Пора?')],
      [fox, this.foxHelped
        ? tr('And my kits are all here, thanks to you.', 'И мои лисята все здесь, благодаря тебе.')
        : tr('My kits found their own way home, following the bells. Clever things!', 'Мои лисята сами нашли дорогу домой, по звону колокольчиков. Умнички!')],
    ]);
    if (this.kiteHelped) {
      // Tuck's kite (Pip's present), rescued in autumn, flies over the festival
      const kite = makeCutout(A.kite(), 0.6, 4);
      const k0 = new THREE.Vector3(0.1, 0.5, 0), k1 = new THREE.Vector3(-1.0, 2.3, -0.8);
      kite.position.copy(k0);
      pipPv.add(kite);
      const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.2, 0.45, 0.05), k0]), new THREE.LineBasicMaterial({ color: '#7a5a3a' }));
      pipPv.add(string);
      L.idlers.push({ obj: kite, phase: 0, kind: 'sway' });
      this.sound.gust();
      await tween(1200, (k) => {
        kite.position.lerpVectors(k0, k1, k);
        string.geometry.setFromPoints([new THREE.Vector3(0.2, 0.45, 0.05), kite.position.clone().add(new THREE.Vector3(0, 0.1, 0))]);
      }, easeOut);
      await this.ui.say([[pip, tr('Look, Tuck\'s kite! I said it would fly at the winter festival!', 'Смотрите, змей Тука! Я же говорил, что он полетит на зимнем празднике!')]]);
    }
    const extra: Line[] = [];
    if (this.lingonHelped) extra.push([ptarmigan, tr('Lingonberry jam, everyone! On the fish cake? Why not!', 'Брусничное варенье для всех! На рыбный торт? А почему бы и нет!')]);
    if (this.eiderHelped) extra.push([eider, tr('Wave to everyone, chicks!', 'Помашите всем, малыши!')]);
    extra.push([tuck, tr("But wait... where's Grimfin?", 'Погодите... а где Гримфин?')]);
    await this.ui.say(extra);
    // the guest of honour comes in to the harbour
    const gpv = L.actors.get('grim')!, ginner = gpv.userData.inner as THREE.Group;
    gpv.position.copy(toWorld(W.harbour[0], W.harbour[1], 0));
    gpv.visible = true;
    ginner.scale.x = -1;
    this.sound.splash(0.7);
    await tween(700, (k) => (ginner.position.y = DEEP + (SURFACE - DEEP) * k), easeOutBack);
    await this.ui.say([
      [grim, tr("I... I came. I wasn't sure you'd really want me here.", 'Я... я пришёл. Я не был уверен, что вы правда меня ждёте.')],
      [grim, tr('This year I splashed the eider\'s eggs away, and washed your castle into the sea, and frightened little Fluff, and got stuck in the ice.', 'За этот год я раскатил яйца гаги, смыл ваш замок в море, напугал малышку Пушинку и застрял во льду.')],
      [tuck, tr('And every single time, you said sorry and helped put it right.', 'И каждый раз ты просил прощения и помогал всё исправить.')],
      [pebble, tr('That\'s what friends do. You belong here, Grimfin.', 'Так и поступают друзья. Твоё место здесь, Гримфин.')],
    ]);
    await this.ui.ask(nar, tr('Everyone turns to look at you.', 'Все поворачиваются к тебе.'), [tr('"Welcome home, Grimfin!"', '«С возвращением домой, Гримфин!»'), tr('"You\'re our guest of honour!"', '«Ты наш почётный гость!»')]);
    this.hearts(this.orcaTopOf(gpv), 8);
    this.sound.chime([0, 4, 7, 12]);
    await this.ui.say([[grim, tr('Home... I never had one of those before. *sniff*', 'Дом... У меня никогда раньше его не было. *шмыг*')]]);
    // the scarf, knitted from the wool you found
    this.woolGiven = this.woolFound;
    this.refreshInventory();
    if (this.woolFound > 0) {
      const full = this.woolFound >= 3;
      if (full) this.scarfHelped = true;
      await this.ui.say([[puffin, full
        ? tr('And for our guest of honour: a scarf, knitted from all the wool you found in the snow. The longest on the page!', 'А для нашего почётного гостя — шарф из всей шерсти, что ты нашла в снегу. Самый длинный на всей странице!')
        : tr("I only had a little wool, so it's a short scarf... but every stitch is knitted with love.", 'Шерсти было совсем немножко, так что шарф коротенький... но каждая петелька связана с любовью.')]]);
      const scarf = makeCutout(A.longScarf(), full ? 0.5 : 0.32, 4);
      scarf.position.set(0, 0.36, 0.1);
      scarf.scale.setScalar(0.001);
      ginner.add(scarf);
      this.sound.chime([0, 4, 7, 12, 16]);
      await tween(450, (k) => scarf.scale.setScalar(Math.max(0.001, k)), easeOutBack);
      this.hearts(this.orcaTopOf(gpv), 8);
      await this.ui.say([[grim, full
        ? tr("It's SO long, I can wrap it round twice! Thank you, thank you!", 'Он ТАКОЙ длинный, что можно обмотать два раза! Спасибо, спасибо!')
        : tr("It's perfect. It's the nicest scarf in the sea!", 'Он чудесный. Самый лучший шарф во всём море!')]]);
    } else {
      await this.ui.say([
        [puffin, tr("I meant to knit you a scarf, Grimfin, but the blizzard took my wool. I'll make you one this winter, I promise.", 'Я собиралась связать тебе шарф, Гримфин, но метель унесла мою шерсть. Я свяжу его этой зимой, обещаю.')],
        [grim, tr("I'll help look for it! Orcas are very good at finding things. Well... wet things.", 'Я помогу искать! Косатки отлично всё находят. Ну... мокрое.')],
      ]);
    }
    // a letter from the south, and the year's photos on their string
    await this.ui.say([
      [pebble, tr("Oh! And a letter came from the south. It's from Fluff!", 'Ой! И ещё пришло письмо с юга. От Пушинки!')],
      [pebble, tr('"Dear friends. It is warm here, but I miss the snow. Save me a snowflake, and I\'ll be back in the spring. Love, Fluff."', '«Дорогие друзья! Здесь тепло, но я скучаю по снегу. Сберегите для меня снежинку, а весной я вернусь. Целую, Пушинка».')],
      [tuck, tr('In the spring! Then the whole year begins again.', 'Весной! И тогда весь год начнётся сначала.')],
    ]);
    await tween(1600, (k) => (this.camLift = 0.35 + 0.55 * k), easeInOut);
    await this.ui.say([
      [tuck, tr('Look, everyone. Our whole year, hanging on a string.', 'Смотрите все. Наш целый год, на ниточке.')],
      [pip, tr('The thaw, when we found the first flower. The summer sandcastle. The geese flying south. And the night of the northern lights.', 'Оттепель, когда мы нашли первый цветок. Летний песочный замок. Гуси улетают на юг. И ночь северного сияния.')],
      [pebble, tr('And now winter. And home.', 'А теперь зима. И дом.')],
    ]);
    await tween(1400, (k) => (this.camLift = 0.9 - 0.55 * k), easeInOut);
    // the festival!
    this.sound.chime([0, 4, 7, 12, 7, 12, 16, 19]);
    const jumpers = [...[...L.actors.keys()].filter((id) => id.startsWith('fest:')).map((id) => L.actors.get(id)!), this.player];
    for (let j = 0; j < 3; j++) {
      this.confetti(this.focusAt.clone().add(new THREE.Vector3((rand() - 0.5) * 4, 2.2, (rand() - 0.5) * 2)));
      this.hearts(this.player.position, 4);
      this.sound.splash(0.2);
      await Promise.all([
        ...jumpers.map((pv, i) => {
          const y0 = pv.position.y;
          return tween(300, (k) => (pv.position.y = y0 + Math.sin(Math.PI * k) * 0.25), linear, i * 40);
        }),
        tween(500, (k) => (ginner.position.y = SURFACE + Math.sin(Math.PI * k) * 0.5), linear),
      ]);
    }
    await this.ui.say([[nar, tr('And so the year came all the way round, to winter and to home. The snow fell softly, the lanterns glowed teal and gold, and everyone they loved was there.', 'Так год прошёл полный круг — к зиме и к дому. Тихо падал снег, фонарики светились бирюзой и золотом, и все, кого они любили, были рядом.')]]);
    this.finish?.();
  }

  /** Just above Grimfin's head, for hearts. */
  private orcaTopOf(pv: THREE.Group) {
    return pv.position.clone().add(new THREE.Vector3(0, 0.8, 0));
  }

  // ---------------------------------------------------------------- per frame

  update(t: number) {
    this.now = t;
    const L = this.level;
    if (!L) return;
    for (const i of L.idlers) {
      const s = t + i.phase;
      switch (i.kind) {
        case 'waddle':
          // shifting weight from foot to foot, with a little lift between
          i.obj.rotation.z = Math.sin(s * 2.4) * 0.08;
          i.obj.position.y = Math.abs(Math.cos(s * 2.4)) * 0.012;
          break;
        case 'bob':
          i.obj.position.y = 0.04 + Math.sin(s * 2) * 0.04;
          break;
        case 'wave':
          i.obj.position.x = Math.sin(s * 0.9) * 0.07;
          break;
        case 'float':
          i.obj.position.y = Math.sin(s * 1.3) * 0.012;
          i.obj.rotation.y = Math.sin(s * 0.4) * 0.12;
          break;
        case 'spin':
          i.obj.position.y = 0.05 + Math.sin(s * 2.4) * 0.05;
          i.obj.rotation.y = Math.sin(s * 1.1) * 0.6;
          break;
        case 'sway':
          i.obj.rotation.z = Math.sin(s * 0.8) * 0.025;
          break;
        case 'drift':
          i.obj.position.x += 0.003;
          if (i.obj.position.x > 13) i.obj.position.x = -13;
          i.obj.position.y += Math.sin(s * 0.7) * 0.0008;
          break;
      }
    }
    // friends bounce happily when you stand next to them
    for (const id of ['pip', 'pebble', 'puffin', 'bobble']) {
      const pv = L.actors.get(id), c = L.actorCell.get(id);
      if (!pv || !c) continue;
      const inner = pv.userData.inner as THREE.Group;
      if (!this.busy && manhattan(c, this.pos) === 1) inner.position.y = Math.abs(Math.sin(t * 7)) * 0.07;
    }
    // glowing stars at night only show in uncovered lantern light
    if (L.def.night && L.ready) {
      for (const [k, star] of L.stars) {
        const [x, z] = k.split(',').map(Number);
        star.visible = this.starShowing([x, z]);
      }
    }
    // footprints fade
    for (const p of this.prints) {
      const op = Math.max(0, 1 - (t - p.born) / 8);
      p.mesh.visible = op > 0;
      if (op > 0) (p.mesh.material as THREE.MeshBasicMaterial).opacity = op;
    }
    const flicker = 1 + Math.sin(t * 13) * 0.04 + Math.sin(t * 7.3) * 0.05;
    const base = this.inv.has('lantern') || this.frostLantern ? (L.def.night ? 2.6 : 0.6) : 0;
    this.lanternLight.intensity = base * this.lanternPower * flicker * (this.lanternCovered ? 0.3 : 1);
    const orca = L.actors.get('orca');
    if (orca) orca.position.y = Math.sin(t * 1.6) * 0.03;
    const grimPv = L.actors.get('grim');
    for (const r of L.ripples) {
      if (grimPv) r.position.set(grimPv.position.x, 0.03, grimPv.position.z);
      const k = (t * 0.35 + r.userData.phase) % 1;
      r.scale.setScalar(0.6 + k * 0.9);
      (r.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - k);
      r.visible = L.ready;
    }
    // the northern lights ripple, faint at first and bright on the owl's hill
    for (const m of L.auroras) {
      m.visible = L.ready;
      if (!L.ready) continue;
      const ph = m.userData.phase as number;
      (m.material as THREE.MeshBasicMaterial).opacity = (0.3 + 0.7 * this.auroraGlow) * (0.75 + 0.25 * Math.sin(t * 0.5 + ph));
      m.scale.x = 1 + 0.05 * Math.sin(t * 0.3 + ph);
      m.position.y += Math.sin(t * 0.7 + ph) * 0.0006;
    }
    // winter: the snow streaks race across the page with the wind
    if (this.white) {
      const sm = this.white.streaks.material as THREE.MeshBasicMaterial;
      sm.opacity = 0.7 * this.blizzard;
      sm.map!.offset.set((-t * 0.55) % 1, (-t * 0.1) % 1);
    }
    // winter: the next bell to ring shows a note over the snow, and rings now and then from its direction
    if (this.bellNotes.length) {
      const next = this.bellNotes.find((n) => !(n.userData.bell as { lit: boolean }).lit);
      for (const n of this.bellNotes) {
        n.visible = L.ready && n === next && this.blizzard > 0.5;
        if (!n.visible) continue;
        n.scale.setScalar(1 + 0.12 * Math.max(0, Math.sin(t * 5)));
        n.position.y = 1.45 + Math.sin(t * 2) * 0.06;
        if (t > this.nextBellAt && !this.busy && !this.ui.open) {
          this.nextBellAt = t + 2.6;
          const bc = (n.userData.bell as { cell: Cell }).cell, d = Math.hypot(bc[0] - this.pos[0], bc[1] - this.pos[1]);
          this.sound.bell((bc[0] - this.pos[0]) / 6, 0.35 + 0.65 / (1 + d / 5));
        }
      }
    }
    // meltwater runs downstream, a flipbook of three frames
    const frame = Math.floor(t * 5) % 3;
    for (const st of L.streams) (st.water.material as THREE.MeshStandardMaterial).map = st.frames[frame];
    L.ringMat.opacity = 0.55 + 0.3 * Math.sin(t * 6);
    this.gazeMat.opacity = (this.orca.alert ? 0.5 : 0.32) + 0.12 * Math.sin(t * 5);
    this.markerMat.opacity = (this.marker.userData.dim ? 0.3 : 0.55) + (this.marker.userData.dim ? 0.08 : 0.2) * Math.sin(t * 4);
    this.shake *= 0.9;
  }
}
