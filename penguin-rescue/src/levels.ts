// Chapter maps, 24 columns by 14 rows; the spine runs between columns 11 and 12.
//   .  snow / land     ~  water          o  ice floe (walkable)
//   #  rock / iceberg  ^  snow hill      =  raised snowbank
//   Y  snowy pine      I  igloo          K  ice block (push it)
//   v  sea iceberg: blocks the way and hides you from Grimfin
//   A  Pip             B  Pebble         T  Tuck in his cage
//   U  Auntie Puffin   Q  Bobble the seal pup
//   S  paper boat      b  Bobble's ball  *  paper star     %  paper star on a floe
//   D  dock            E  moored boat    H  fishing hole
//   L  sleepy lighthouse (chapter three)  c  floating fish crate
//   g  harbour gate    G  home harbour
//   P  where you start
// The glacier (chapter two) and the party (chapter five):
//   _  slick ice: you slide until you bump into something     +  paper star on the ice
//   W  Grandpa Walrus  F  Mama Fox       k  a fox kit hiding behind a snowdrift
//   e  the walrus's spectacles (on the ice)                   X  the far side of the glacier
//   t  Tuck, free      n  a piece of party bunting            r  a snowberry bush
//   m  a snowman
// Book Two, spring (chapter six):
//   s  a meltwater stream: push an ice block into its source (listed in `dams`) and it runs dry
//   :  thin ice: holds you once, then breaks     ;  a paper star on thin ice
//   z  thick ice, too hard for penguin feet      Z  a paper star on thick ice
//   M  Mama Eider     f  a paper flap (lift it)   q  a flap with an eider egg under it
//   h  the hare       t  Tuck
// Book Two, summer (chapter seven). The tide comes and goes (see `tide`):
//   w  a sandbar: dry except at high tide        u  the seabed: dry only at low tide
//   l  a pretty shell on a sandbar               i  a pretty shell on the seabed
//   d  a paper star on a sandbar                 p  a paper star on the seabed
//   O  the big whelk shell, in a tide pool       J  the bucket, on Seal Rock
//   C  the sandcastle  x  the hermit crab        D  a jetty (always dry)
// Book Two, autumn (chapter eight). A gust blows every few moves (see `wind` and WIND in rules.ts):
//   '  a gully: you can't walk into it, but a gust carries you over   -  a log bridge
//   y  the windsock    a  Pip's kite             R  a sprig of lingonberries
//   N  Fluff the gosling, lost on a ledge         V  Mama Goose      &  a goose of the flock
//   j  the ptarmigan
// Book Two, first frost (chapter nine), at night. The lake freezes ring by ring (see `frost`):
//   $  lake water: freezes into slick ice     )  the channel: freezes too, unless a lit lantern is near
//   !  a lantern post (light it)              @  the snowy owl    ]  Mama Lemming
//   {  a tuft of cotton grass                 [  the owl's star chart    X  the owl's hill
// Book Two, winter (chapter ten). A whiteout hides the page except right around you:
//   |  a marker bell (ring it)                 0  a ball of Auntie Puffin's wool
//   k  a fox kit hiding in the snow            X  the festival gate (opens when every bell rings)
import type { Cell, Lane } from './rules';

export type { Cell };

export type ChapterId = 'shore' | 'glacier' | 'cove' | 'fog' | 'party' | 'spring' | 'summer' | 'autumn' | 'frost' | 'winter';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn' | 'frost';

export interface LevelDef {
  id: ChapterId;
  /** Which book the chapter is in. */
  book: 1 | 2;
  /** Ground, weather and light. */
  season: Season;
  title: string;
  titleRu: string;
  night: boolean;
  /** 'walk' on land and floes, or 'sail' the paper boat across open water. */
  mode: 'walk' | 'sail';
  /** Characters drawn as water rather than land. */
  water: string;
  map: string[];
  /** Where Pip and Pebble wait when you reach the dock. */
  dockFriends?: [Cell, Cell];
  /** Grimfin swims each lane in turn, diving for two turns between. */
  orca?: { lanes: Lane[]; start: number };
  /** Dry places a catch sends you back to; the farthest one you've passed is used. */
  checkpoints?: Cell[];
  finale?: { orcaRise: Cell; boatTo: Cell; spots: Cell[] };
  /** The party: where Grimfin watches from, and where everyone gathers at the end. */
  party?: { orcaWatch: Cell; orcaDock: Cell; garland: Cell; cake: Cell; gather: Cell[] };
  /** Stream sources: an ice block pushed onto one dams that stream, and everything below it runs dry. */
  dams?: Cell[];
  /** Spring: where Grimfin hums in the water, and where the hare's burrow is under the pond. */
  spring?: { grim: Cell; burrow: Cell };
  /**
   * Summer: the tide turns one notch each move (`start` is the first notch, see TIDE in rules.ts).
   * Grimfin starts in the `cove` by the sandcastle, then waits at `ride` between the two jetties.
   */
  tide?: { start: number; cove: Cell; ride: Cell };
  /** Autumn: which way the first gust blows (an index into WIND), and where Grimfin waits in the sea. */
  wind?: { start: number; grim: Cell; farewell: Cell };
  /** First frost: the hole Grimfin keeps open by paddling round and round (it never freezes). */
  frost?: { grim: Cell };
  /**
   * Winter: where Grimfin waits at the start and where he comes in to the harbour for the festival,
   * where Pip, Pebble and Tuck start in line behind you, and the festival: the tree, where you stand,
   * and a place for each guest (in the order the festival calls them).
   */
  winter?: { grim: Cell; harbour: Cell; line: Cell[]; tree: Cell; stand: Cell; gather: Cell[] };
}

const ALL: LevelDef[] = [
  {
    id: 'shore',
    book: 1,
    season: 'winter',
    title: 'Chapter One · The Snowy Shore',
    titleRu: 'Глава первая · Снежный берег',
    night: false,
    mode: 'walk',
    water: '~oHDv%',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~~*.....Y.==..^^...Y*.~~',
      '~.~~~~~..Q==.......Y..~~',
      '~.~~b~~.*.....A..B..#.~~',
      '~.~~~~~.I.==..........~~',
      '~...........==..#..U..~~',
      '~*...K....Y.....^^....~~',
      '~..#....^^.....#......D~',
      '~~~~...#.......Y.*..#.~~',
      '~~~~.K...==.........^*~~',
      '~~~~....*==...Y.......~~',
      '~~S~.......P.....#..*.~~',
      '~~~~..^^.......~~~..Y.~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    dockFriends: [[21, 6], [21, 8]],
  },
  {
    id: 'glacier',
    book: 1,
    season: 'winter',
    title: 'Chapter Two · The Glittering Glacier',
    titleRu: 'Глава вторая · Сверкающий ледник',
    night: false,
    mode: 'walk',
    water: '~oHDv%',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~Y..+______=___________~',
      '~.F.__Y___#=______Y__..~',
      '~....#________*___#=_.Y~',
      '~^.._______=___.k____..~',
      '~...______==_Y_=_#_#_.k~',
      '~...______#=_______#...~',
      '~P..__#____=_##_____..X~',
      '~...__=______#______...~',
      '~.W.____.__=Y___#_e__..~',
      '~Y..______#=______Y__..~',
      '~..._______=_#__#___.Y.~',
      '~^kY~~~~_____##____+~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    dockFriends: [[22, 6], [22, 8]],
  },
  {
    id: 'cove',
    book: 1,
    season: 'winter',
    title: "Chapter Three · Grimfin's Cove",
    titleRu: 'Глава третья · Бухта Гримфина',
    night: true,
    mode: 'walk',
    water: '~oHDv%',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~^..~~~~~~~~~~~~~~~~..^~',
      '~A..~~~~~~~~~~~~~~~~#..~',
      '~...~~~~~~~~~~~~~~~~...~',
      '~B..~~~~~~~~~~~~~~~~.#.~',
      '~...%voooo~~~~~~~~~~...~',
      '~..Pooo~~oo..~~~~~~~...~',
      '~...~~~~~~~..oo~~ooo.T.~',
      '~...~~~~~~~H~~oooov%.#.~',
      '~E.Q~~~~~~~~~~~~~~~~...~',
      '~...H~~~~~~~~~~~~~~~...~',
      '~.^.~~~~~~~~~~~~~~~~.^.~',
      '~...~~~~~~~~~~~~~~~~#..~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    orca: { lanes: [{ from: [4, 4], to: [10, 4] }, { from: [19, 9], to: [12, 9] }], start: 12 },
    checkpoints: [[3, 6], [11, 6]],
    finale: { orcaRise: [19, 6], boatTo: [19, 9], spots: [[20, 6], [20, 8], [22, 6], [22, 8], [20, 5]] },
  },
  {
    id: 'fog',
    book: 1,
    season: 'winter',
    title: 'Chapter Four · The Way Home',
    titleRu: 'Глава четвёртая · Дорога домой',
    night: true,
    mode: 'sail',
    water: '~vc*gGP',
    map: [
      '~~~~~~~~~~~~~~~~~~~~....',
      '~~~~~~~~~~~~~~~~~~~~.Y..',
      '~~*~~.Y.~~~~~~~~~~c~....',
      '~~~~~#.L~~~~~v~~~~~~.#..',
      '~~~~~~~~~~~~~~~~~~~~....',
      '~~~~~~~~~~~~~~~~~~v~.Y..',
      '~~~~~~~~~~~.L.~~~~~~..U.',
      '~~P~~~~~~~~#.Y~~~~~~g~G.',
      '~~~~~~~~~~~~~~~~~~~~..Y.',
      '~~~~v~~~~~~~~~~~~~~~#...',
      '~~~~~~~~~~~v~~~~.L.*....',
      '~~~~~~~~c~~~~~~~Y.#~.Y..',
      '~~~c~~~~~~~~~*~~~~~~....',
      '~~~~~~~~~~~~~~~~~~~~....',
    ],
    orca: { lanes: [{ from: [9, 1], to: [9, 12] }, { from: [15, 12], to: [15, 1] }], start: 3 },
    finale: { orcaRise: [19, 8], boatTo: [22, 7], spots: [[21, 6], [21, 8], [23, 7], [20, 8], [23, 8], [20, 6]] },
  },
  {
    id: 'party',
    book: 1,
    season: 'winter',
    title: 'Chapter Five · The Welcome-Home Party',
    titleRu: 'Глава пятая · Праздник в честь возвращения',
    night: false,
    mode: 'walk',
    water: '~oHDv%',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~n.Y..r..^^..m....Y.n.~~',
      '~..........Y.....I....~~',
      '~..F............U....*~~',
      '~*...Y................~~',
      '~.........B........W..~~',
      '~.m.....A...t..#.....Y~~',
      '~..K................r.~~',
      '~.................~~~~~~',
      '~~~~~~~Q.........D~~~~~~',
      '~~~n~~~....P....m.~~~~~~',
      '~~~~~~~.......r...~~~~~~',
      '~~~~~~#...*..Y....~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    party: {
      orcaWatch: [20, 11],
      orcaDock: [18, 9],
      garland: [10, 3],
      cake: [11, 7],
      gather: [[16, 8], [15, 9], [15, 8], [14, 9], [16, 7], [14, 8], [13, 9], [15, 7], [13, 8], [12, 9]],
    },
  },
  {
    id: 'spring',
    book: 2,
    season: 'spring',
    title: 'Chapter Six · Spring · The Great Thaw',
    titleRu: 'Глава шестая · Весна · Большая оттепель',
    night: false,
    mode: 'walk',
    water: '~s:;zZ',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~Y..^.Ks#.Y...s.Y*Y~~~~~',
      '~......s.f....s....~~~~~',
      '~.^..Y.s...YK#sY...~~~~~',
      '~..t...s......s....~Zz~A',
      '~......s..M..qsss..zzzX.',
      '~.P..^.s....Y.sss.#~~~..',
      '~Y.....s..q...sss..~~~B.',
      '~..#..Ys.Y...hsssY.~~~.Y',
      '~..:;:.s...*...s~~~~~~~~',
      '~.Y....sf..Yq..s~~~~~~~~',
      '~*..^..s.....Y.s~~~~~~~~',
      '~....Y.s......#s~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    dams: [[7, 1], [14, 1]],
    spring: { grim: [19, 7], burrow: [15, 7] },
  },
  {
    id: 'summer',
    book: 2,
    season: 'summer',
    title: 'Chapter Seven · Summer · Midnight-Sun Beach',
    titleRu: 'Глава седьмая · Лето · Пляж полуночного солнца',
    night: false,
    mode: 'walk',
    water: '~wludpiO',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~^^...#.~~~~~~~~~~~~~~~~',
      '~^.....Y~~~~p~~~~~~...~~',
      '~.......~.l.u~~~~~..#..~',
      '~.......~.~~~~~~~~...J.~',
      '~...A.B.~w~~~~~~~~.....~',
      '~....C..www..dwwD~D...Y~',
      '~.P.....~~w~~~l~~~.....~',
      '~...t...~~.~~~.~~~.....~',
      '~Y......~~w.~~wd~~.#.*.~',
      '~.....x.~~~iO~~~~~.....~',
      '~.#.....~~~~~~~~~~~...~~',
      '~*.....#~~~~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    tide: { start: 7, cove: [8, 5], ride: [17, 6] },
  },
  {
    id: 'autumn',
    book: 2,
    season: 'autumn',
    title: 'Chapter Eight · Autumn · The Blustery Bluffs',
    titleRu: 'Глава восьмая · Осень · Ветреные утёсы',
    night: false,
    mode: 'walk',
    water: "~'",
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      "~*.^Y.#'''.R.*Y''''''''~",
      "~..Y...'''....#''''''''~",
      "~..A...'a'.^...''''''''~",
      "~Y....#'''..Y..''''''''~",
      "~.^..y.'''.#...'*#'''''~",
      "~.P....'''.....'.N'''''~",
      "~...B..'''..Y..'..'''''~",
      "~t.#...---...#.''''''''~",
      "~.Y..#.'''.R...''''''''~",
      "~..^R..'''..Y..'..Y..V&~",
      "~~~....'*'...#.'......&~",
      "~~~~...'''.....'.j..&.*~",
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    wind: { start: 0, grim: [3, 12], farewell: [23, 11] },
  },
  {
    id: 'frost',
    book: 2,
    season: 'frost',
    title: 'Chapter Nine · First Frost · Northern Lights',
    titleRu: 'Глава девятая · Первые заморозки · Северное сияние',
    night: true,
    mode: 'walk',
    water: '~$)',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~*..Y.$$$$$$$$#..*...Y.~',
      '~t....$$$$$$$$.....^@..~',
      '~..^..$${$$$$$.Y.....X.~',
      '~.....$$$$$#$$...#.....~',
      '~.A..Y$$$$$$$$....Y....~',
      '~.....$$$*[$$$..!.....!~',
      '~.P...$$$$$$$$)))))))))~',
      '~...B.$$#$$$$$.....!...~',
      '~Y....$$$$$$$$..Y......~',
      '~.]...$$$${$$$....#..{.~',
      '~..^..$$$$$$$$...*.....~',
      '~.....$$$*$$$$#.....Y..~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    frost: { grim: [14, 7] },
  },
  {
    id: 'winter',
    book: 2,
    season: 'winter',
    title: 'Chapter Ten · Winter · The Blizzard Homecoming',
    titleRu: 'Глава десятая · Зима · Домой сквозь метель',
    night: false,
    mode: 'walk',
    water: '~o',
    map: [
      '~~~~~~~~~~~~~~~~~~~~~~~~',
      '~*.Y..^.Y#Y#Y#..Y....I.~',
      '~...|...Y__+__..#......~',
      '~0.^..Y.Y_#___|.^.....~~',
      '~....^...___#_..Y.....~~',
      '~Y..Y..^#____#..#.....~~',
      '~.F.....Y__#__..Y......~',
      '~..Y....YY^^Y#..#Y^X^Y#~',
      '~....^..#..0.Y..~......~',
      '~..P..U.Y.Y.....~0Y..k*~',
      '~Y.....Y^k..#..K~...|..~',
      '~~~..k..#.*..Y..~.#..Y.~',
      '~~~~..^*Y..^...Y~...^..~',
      '~~~~~~~~~~~~~~~~~~~~~~~~',
    ],
    winter: {
      grim: [2, 11],
      harbour: [22, 4],
      line: [[2, 9], [1, 9], [1, 8]],
      tree: [19, 3],
      stand: [19, 5],
      // pip, pebble, tuck, puffin, fox, three kits, bobble, walrus, eider, hare, crab, ptarmigan, owl, lemming
      gather: [
        [18, 4], [18, 3], [20, 4], [17, 3], [20, 3], [17, 5], [21, 5], [21, 3],
        [17, 2], [21, 2], [18, 2], [17, 4], [18, 5], [21, 4], [20, 2], [20, 5],
      ],
    },
  },
];

/** The book being read: `?book=2` opens Book Two, which has its own save. */
export const BOOK: 1 | 2 = new URLSearchParams(location.search).get('book') === '2' ? 2 : 1;

/** This book's chapters, in order. */
export const LEVELS: LevelDef[] = ALL.filter((l) => l.book === BOOK);
