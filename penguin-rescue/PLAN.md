# The Penguin Rescue: design plan

A living document. We add to it as we decide things, and keep a log of what was decided and why
at the bottom. Nothing here is built yet unless it says so.

**Status:** Book One (five chapters) is finished and live, with every section 2 improvement built (the playtest questions in 2.6 still need a real player). Book Two is finished too: Spring, Summer, Autumn, First Frost and Winter (Chapters Six to Ten), ending at the winter festival. Both title cards carry the dedication "For Eolin", and Andy's letter appears after the Book Two finale (the dedication reopens it from then on). Star unlocks (outfits) are planned in 3.6, not built.

---

## 1. What the game is for

Before adding anything, it helps to say what the game is trying to be, so every idea can be
checked against it.

**The feeling we want:** a cozy bedtime storybook that you play. It's warm and kind, with small
puzzles. You finish a chapter feeling clever and fond of the characters, never stressed or
punished.

**Who plays it:**
- **Little readers** (about 5–8), often with a grown-up beside them. They need short text, big
  targets, no fail states that feel like failing, and Gentle mode.
- **Grown-ups and older kids** who enjoy small turn-based puzzles. They need puzzles with a real
  "aha", optional harder goals, and no padding.

**Design pillars.** Every new feature should serve at least one of these and break none:

1. **It's a pop-up book.** The page, paper and folds are the world. Mechanics should feel like
   paper mechanisms, not video-game systems pasted on.
2. **Readable at a glance.** Turn-based means nothing should surprise you. Anything that will
   change next turn is shown beforehand, like Grimfin's glowing squares are now.
3. **Kind failure.** Mistakes cost a moment, never progress. Nobody loses more than one move
   by accident.
4. **Few verbs, many interactions.** Walk, push, talk and a few items. New chapters add new
   *situations* for those verbs rather than new buttons.
5. **Character first.** Every puzzle belongs to someone with a reason to want it solved.

---

## 2. Improving the game we already have

These help Book One now and are groundwork for Book Two. They're ordered by how much they'd
improve the experience for the effort.

### 2.1 Undo (high value, small effort) — built
Right now a mistake near Grimfin means a catch and a walk back from a checkpoint, and there's
no undo at all. In a turn-based puzzle game, undo is the single biggest kindness. It turns
"I failed" into "let me try that again".

- An **⟲ Undo** button (and the Z key) steps back one move: your position, Grimfin, blocks,
  items and stars. Hold it to rewind further.
- Being caught still plays its funny scene, then offers "⟲ Undo that hop" next to
  "Back to the flag".
- It's possible because every turn is a small, known state change. We'd snapshot the state
  each turn.
- It makes Book Two's one-way mechanics (cracking ice, spreading frost) fair without a solver
  having to forbid every trap.

### 2.2 Save in the middle of a chapter — built
Saves only happen at the start of a chapter, so closing the tab mid-chapter loses progress.
Kids play in short bursts, often 10–15 minutes.
- Autosave after each completed side quest and each checkpoint, and when the page is hidden.
- Continue resumes at the last of those points.
- *As built:* it saves after every move (and when the page is hidden) by recording the moves and
  answers made since the chapter began. Continue rebuilds the chapter and replays them instantly
  and silently, so you resume exactly where you stopped, story scenes included. New chapters
  and mechanics get this for free, as long as their rules don't use randomness.
- *Rule for new code:* game logic must never read anything that only the render loop updates
  (such as an object's `visible`), because a replay runs between frames. The night stars broke
  this once: whether a star could be picked up was read off the picture; now it's `starShowing()`.
- A save made while a question is waiting replays up to that question and then asks it for
  real, instead of answering it.

### 2.3 Give paper stars a purpose — built (scrapbook and snapshots; no unlocks yet)
Stars are only counted. A collectible that unlocks nothing is easy to ignore.
- **A sticker scrapbook** in the journal. Each chapter has a page, and stars and finished side
  quests fill in stickers and little scenes. It suits the paper theme and gives a reason to
  explore.
- At the end of each chapter, a **"snapshot" moment**: the friends pose, a paper photo is
  taken and pasted into the scrapbook. It's a natural pause and a reward.
- Maybe later: stars unlock outfits (a hat, a scarf colour) or a bonus page.

### 2.4 Chapter select — built
After finishing the book, let players replay any chapter from the scrapbook, with that
chapter's stars and quests shown. This helps with missed side quests, which the end card
already lists.

### 2.5 Camera that leans toward danger — built
The closer camera makes the figures lovely but hides some of Grimfin's look-out squares. When
a threat is near (or, in Book Two, a tide or gust is about to hit), the camera eases
back and over to show both you and the threat. The rest of the time it stays close.
- *As built:* `Game.threats` lists Grimfin and his look-out squares while one of them is within
  4½ squares of the penguin (it lets go past 5½, so it doesn't flicker), or while he has spotted
  you. The camera frames them all with the penguin, never further out than the whole spread.
  It is camera-only, so it can't change what happens in a turn. Book Two's tides and gusts can
  add their own points to the same list.

### 2.6 Things to check by playtesting (unconfirmed)
These are guesses until someone, ideally a child, plays:
- Are any dialogue scenes too long before you get control back? (Rule of thumb: no more than
  4–5 lines in a row, about 15 words each, for little readers.)
- Do players notice the journal and side quests without being told twice?
- Is the cove too hard without Gentle mode, or the fog too long?
- On a phone, are the buttons and figures big enough with the new camera?

A light way to learn this: a hidden `?playtest` mode that counts moves, undos, catches and time
per chapter and shows them at the end. It stays on the device and sends nothing.
- *As built:* `?playtest` counts moves (steps and waits), undos, catches and minutes in each
  chapter (minutes survive Continue). A card at each chapter's end lists every chapter played
  that way, newest first; the log is `penguin-rescue-playtest` in localStorage.

---

## 3. Book Two: A Year on the Page

### 3.1 The idea
Book One ends happily ("The End", and Grimfin has a scarf). Book Two is a new book with its own
cover, picked on the title screen.

**Story:** in the last snow of winter, Tuck wonders out loud what the shore looks like the rest
of the year, since penguins in their book have only ever seen it white. The friends decide to
find out. They travel through spring, summer, autumn and the first frost, and come home for
winter. Grimfin, now a friend, comes too: he's clumsy at being nice and keeps getting better.
He still causes trouble along the way, never meanly: an over-excited splash, a careless
shortcut. Each time he owns up, says sorry and helps put it right, and the friends forgive
him. That gives every chapter a small story of doing wrong, apologising and being forgiven,
and it pays off in Winter, where he belongs.

**The big idea: the book's own paper mechanisms are the mechanics.** Real pop-up books have:
- **pull-tabs**, which slide something across the page
- **flaps** you lift to see what's under them
- **wheels** (volvelles), which turn to change a picture
- **fold-outs**, which open to make the page bigger
- **pop-ups** that stand up as the page opens

Each season's weather is shown as one of these. That's more memorable and more "us" than
generic weather effects, and it gives each mechanic a visible control the player can read.

### 3.2 A gentle theme for each season
Each chapter quietly carries one idea, shown through what the characters do and never spelled
out as a moral:
- **Spring:** patience. Things grow in their own time, and you can't hurry the thaw.
- **Summer:** generosity. Sharing what you have, like the long day and the shade.
- **Autumn:** goodbyes. Helping someone go even though you'll miss them, like the geese.
- **First Frost:** wonder. Stopping to look at something beautiful.
- **Winter:** home and welcome. Everyone you helped all year comes back, including Grimfin,
  who once wasn't welcome anywhere. Being forgiven and belonging is the heart of his story.

### 3.3 How each chapter is built
Every chapter follows the same shape, so it feels familiar while the content changes:

1. **Arrive (calm):** a short scene, a wide view of the new season, and a friend to greet.
2. **Learn (safe):** the new mechanic shown somewhere it can't hurt you, with one obvious use.
3. **Explore (the hub):** an open area with side quests and stars, where you use the
   mechanic freely.
4. **Test:** a puzzle stretch where the mechanic matters and is combined with an older verb.
5. **Twist:** one surprising use of the mechanic: the "aha".
6. **Celebrate:** a set piece, the snapshot and the page turn.

Pacing across the book alternates harder and gentler chapters, so the tension doesn't keep
climbing: Spring (medium), Summer (relaxed), Autumn (harder), Frost (medium), Winter (a
celebration finale with a light challenge).

### 3.4 The chapters

Each mechanic is checked against the pillars: is it shown beforehand, can it be undone, does it
reuse an existing verb, and does it look like paper?

#### Chapter Six · Spring · The Great Thaw
- **Look and weather:** rain showers on tissue-paper puddles, melting snow showing green felt
  grass, first flowers popping up. Rain comes and goes. Soft, damp light.
- **Paper mechanism: pull-tab streams.** Meltwater streams are pull-tabs across the page.
  Push a snow block into a stream to dam it, and the tab slides back to show dry stones
  downstream.
- **Mechanic: cracking ice.** Thin, cracked ice holds for one step, then breaks into water.
  This is the first "your path changes behind you" puzzle. With undo it's fair.
- **Reuses:** pushing blocks (dams), Book One's floe hopping.
- **Twist:** a dam you built upstream drains a pond that was blocking you, so the order you
  build dams in matters.
- **Friends and side quests:** Mama Eider, whose eggs rolled away down the thaw (find 3
  hidden under flaps); a hare who lost its burrow under the melt.
- **Grimfin:** hums under the ice and politely cracks a path when you ask, once.
- **Risk:** cracking ice is unforgiving. Undo (2.1) is required before this chapter.
- *As built (trial):* `?book=2`, map in `levels.ts` (`spring`). Two streams, each with its own
  ice block; a block can only reach its own stream's source, so there's no wrong dam, and a
  dam stays put once built (undo can still take it back). The second dam is far up the page
  and drains the pond in the middle: that's the twist. The "order of dams matters" idea is
  left for a later chapter. Thin ice is never used by auto-walking when there's another way,
  and walking stops on each pane. If you're on thin ice with nowhere left to step, the page
  offers to fold the ice back and puts you on the bank where you stepped on (undo works too).
  Grimfin's trouble: his spring belly-flop scattered Mama Eider's eggs. He confesses, you
  answer (forgive, or "that wasn't very careful": both end in forgiveness), and he cracks the
  thick ice into a thin-ice bridge with a star in a pocket you have to loop through. Mama Eider
  carries the patience theme ("you can't hurry spring"): her eggs hatch in the ending. The hare
  (the eider and hare are Blender figures, like the rest of the cast) goes home when the pond
  drains. Rain is soft streaks that come and go. Five stars.
- *Look pass (after the first play):* streams, the pond and ice are drawn as cut paper, not square
  tiles. The terrain already cuts the channels. Each stream adds a running-water layer (a
  three-frame flipbook of ripples) and a pebbly bed, whose alpha maps hold how far downstream each
  spot is, so draining is a ragged front moving from the source downstream. Ice is
  irregular hand-cut plates; thick ice sits on a blue card slab. Snow lingers in the shade of rocks
  and trees, spring pines keep only a little snow, the flaps are felt turf with a curled corner, and
  Grimfin has ripple rings round him.

#### Chapter Seven · Summer · Midnight-Sun Beach
- **Look and weather:** the sun never sets (a warm, low gold light all chapter), now and then
  a soft sea mist. Corrugated-card sand, shells, tide pools.
- **Paper mechanism: the tide wheel.** A wheel in the corner of the page turns one notch each
  turn. Where the arrow points shows low, rising, high or falling tide, so you always know
  what's next.
- **Mechanic: tides.** Sandbars and pools appear and disappear with the tide. At high tide,
  ice blocks float and can be pushed across water. At low tide you walk the seabed.
- **Reuses:** pushing blocks (floating them), sailing the paper boat (high tide only).
- **Twist:** wait on purpose. Some places can only be reached by standing still while the
  tide turns. It teaches waiting as a move, which the game already has but rarely needs.
- **Friends and side quests:** a hermit crab who needs a bigger shell (a trade chain); build
  a sandcastle with flags for the bunting from Book One.
- **Grimfin:** gives rides across the deep at high tide. The relaxed chapter: lots of
  exploring, little danger.

- *As built:* map in `levels.ts` (`summer`), tide rules in `rules.ts` (`TIDE`: low ×3, rising,
  high ×3, falling; `TIDAL` for which cells a sandbar or seabed is). The tide turns once per move
  or wait, inside the move, so saves replay it and undo winds it back. The wheel is an HTML card in
  the corner (bottom-left on an upright phone) with icons as well as colours. Sand is drawn as two
  cut-paper layers that the tide sweeps over from the far edge inward. **Rule learned from testing:**
  every trip onto the flats must start and end on dry sand: at most three sandbar steps between dry
  islets, and seabed pools a quick in-and-out. Longer stretches can never be crossed in one tide.
  Caught by the tide, a wave carries you back to the last dry spot (no penalty beyond the walk).
  Grimfin's trouble is the sandcastle wave; forgiveness is asked in the opening scene, and he ends
  as the castle guard. Not built from the plan: floating ice blocks at high tide, sailing the paper
  boat, and sea mist (kept for later). Blender figure: the hermit crab. Five stars.

#### Chapter Eight · Autumn · The Blustery Bluffs
- **Look and weather:** falling paper leaves, orange and red tissue trees, geese overhead.
  Gusty: the leaves show which way the wind blows.
- **Paper mechanism: the windsock pop-up.** A windsock stands up on the page and swings to
  show the next gust's direction. Pips count down the turns until it blows.
- **Mechanic: gusts.** When a gust blows, you and anything loose (leaf piles, blocks, the
  boat) slide one cell downwind, unless you're sheltered behind a rock or tree. Sheltered
  cells get a small leaf marker.
- **Reuses:** sliding (glacier rules for how far things move), pushing blocks.
- **Twist:** ride a gust on purpose to cross a gap you can't walk. The wind stops being a
  nuisance and becomes a tool.
- **Friends and side quests:** a gosling who missed the flock and must reach the cliff top
  before they leave (gentle time pressure, counted in turns, with undo); a ptarmigan's
  scattered berries.
- **Theme moment:** saying goodbye to the geese as they fly south.
- **Risk:** being pushed is the most surprising mechanic. The countdown has to be very clear,
  and Gentle mode makes gusts weaker (half as often, or only pushing objects).
- *As built:* map in `levels.ts` (`autumn`), wind rules in `rules.ts` (`WIND`, `gustTo`). A gust every
  three moves, turning round like a clock hand (→ ↓ ← ↑), counted inside the move so saves replay
  it and undo winds it back. A gust pushes you one cell, or carries you over up to three cells of
  gully; a rock, tree, hill, the windsock or a friend just upwind shelters you. Teal leaves on the
  ground mark the cells sheltered from the next gust, and an orange square shows where it will take
  you if you wait. Gentle mode: gusts only move you when you wait on purpose. A nudge while walking
  carries on to where you were going; a ride over a gully stops you. The HUD card reuses the tide
  wheel's corner, with dots counting down. Story: Grimfin's farewell spout frightened Fluff the
  gosling onto a ledge in the big gully; ride → onto it, she climbs into your hood, ride ↓ to the
  headland, and the geese fly south (goodbyes theme). Side quests: Tuck's kite (Pip's Book One present) on the rock in the
  little gully (you can only be blown back, which is the point), and the ptarmigan's three sprigs
  of lingonberries (jam for the winter festival). Not built: pushing blocks or the boat with the
  wind. Mama Goose, Fluff and the ptarmigan are Blender figures (`models/cast.py`), facing left like
  their drawings; Fluff is mirrored in your hood so she looks where you're going. A map checker
  (BFS over position and wind state) found every star and quest reachable and no trap states.
  Five stars.

#### Chapter Nine · First Frost · Northern Lights
- **Look and weather:** night with the aurora rippling across the sky in coloured tissue,
  frost creeping over the page as white paper lace.
- **Paper mechanism: the frost flap.** Frost spreads as lace-paper overlays unfold one ring
  at a time. The next ring to freeze is shown as a faint outline.
- **Mechanic: spreading frost.** Each turn the pond freezes a little more in a set pattern.
  New ice is slippery (glacier sliding), so paths open and change as you go.
- **Reuses:** glacier sliding, the lantern (frost doesn't spread into lantern light, which
  gives the lantern a new job).
- **Twist:** use the lantern to keep a channel open while the rest freezes, so the boat can
  get through.
- **Friends and side quests:** a lemming family to help dig out before the snow; an owl who
  names the aurora's colours and asks you to find a lost star chart.
- **Theme moment:** everyone stops to watch the lights. A quiet scene with no puzzle.
- *As built:* map in `levels.ts` (`frost`), frost rules in `rules.ts` (`frostRings`, `isFrozen`).
  A lake between two shores. Every lake cell has a ring (its distance from land); every three
  moves the frost reaches one more ring, and frozen cells slide like the glacier. The next ring is
  shown as dashed lace. Only fresh moves count, not each square of a slide, so saves replay it and
  undo winds it back (the turn and the lit lanterns are in the undo snapshot). The channel to the
  sea (`)`) stays open within two cells of a lit lantern post; lighting one costs no move, and it
  won't thaw the ice you're standing on. The boat twist became Grimfin: he took a shortcut up the
  river to watch the lights, and the frost closed the channel behind him. Light all three posts and
  he swims free, says sorry (he gave everyone a fright), and carries you over the channel if you're
  on the far bank. Then the owl's hill (`X`) plays the quiet scene: the friends gather, the aurora
  brightens, the owl names the colours (and the stars, if you found her chart), and a pause with
  nothing to do but look. The hero carries a small lantern for light; it has no cover button here,
  and night stars show without it. Side quests: the owl's star chart (on the island in the middle)
  and three tufts of cotton grass for Mama Lemming's winter nest (the plan's "dig out" became
  lining the nest, which fits sliding better). A map checker (BFS over position and frost turn)
  found everything reachable and no trap states. Five stars. The owl (in a lilac knitted
  shawl) and Mama Lemming are Blender figures; Mama Lemming sits up front on, because a low side-on
  animal flattens into a puck under the steep camera near the front of the page. Lantern posts,
  frost plates and the aurora stay drawn paper, like the props in Book One.

#### Chapter Ten · Winter · The Blizzard Homecoming
- **Look and weather:** heavy snow, a whiteout, then a clear starry sky for the finale.
- **Paper mechanism: the fold-out.** The page folds out wider as you push through the
  blizzard. The finale opens the biggest pop-up spread in the game: the winter festival.
- **Mechanic: the whiteout.** You can only see a few cells around you, using the fog reveal
  the sailing chapter already has. Marker bells ring from the right direction, so you can
  hear the way. Every friend from the year helps on the path (ducks quack, the crab clacks).
- **Kept light on purpose:** whiteout plus the closer camera could be frustrating, so this
  chapter is short, well guided, and mostly a celebration.
- **Finale:** a winter festival where everyone from both books comes. Grimfin is the guest
  of honour. The year's snapshots hang on a string as a scrapbook spread.
- *As built:* map in `levels.ts` (`winter`). The whiteout is a canvas sheet floating above the
  figures, with a clear patch round you and round every rung bell (holes shifted for the camera
  angle), and a layer of snow streaks racing across it. Pip, Pebble and Tuck walk in a line
  behind you, along your trail (saved in the undo snapshot). Three bells (`|`) lead home: the next
  one shows a note over the snow and rings now and then, panned from where it is. Ringing one
  brings friends from the year out of the snow for a line each (the eider, hare, crab,
  ptarmigan, owl and lemming, with babies if you helped them). One frozen pond to slide across,
  and one block to push into the inlet as a floe. The festival gate (`X`) opens once all three
  bells ring. The fold-out became a gatefold backdrop that rises behind the festival ground and
  swings open: bunting, "Winter Festival", and the scrapbook photos from each chapter pegged on a
  string (a heart where one is missing). The blizzard clears to dusk, the tree lights up, and every
  guest from both books gathers, with the camera fitted to the whole party. Grimfin comes into the
  harbour as guest of honour and you welcome him. Side quests: three balls of wool for Auntie Puffin
  (knitted into Grimfin's scarf at the festival: long with all three, short with fewer) and Mama
  Fox's three kits again. Five stars. A map checker found everything reachable and no trap states;
  a mid-chapter save replays exactly.

### 3.5 Alternatives we considered (keep for later)
- Spring: deep mud that takes two turns to wade through.
- Summer: a kite that lets you glide over one gap.
- Autumn: leaf piles you can hide in (similar to Book One's hiding, so less new).
- Winter: snow drifts that build up and must be dug (adds a verb; maybe in Gentle mode only).
- A mischievous skua bird who steals items, as a light trouble-maker if Book Two needs a
  "villain".

### 3.6 Outfits to collect (planned, not built)
Paper stars will unlock outfits as well as stickers. The idea, to settle before building:
- One outfit per season, shown on its scrapbook page: a raincoat and wellies for Spring, a sun
  hat for Summer, a knitted scarf for Autumn, earmuffs for First Frost, a party hat for Winter.
- A season's outfit unlocks when you've found enough of its stars (for example, all but one),
  so it rewards exploring without asking for perfection. Replaying a chapter can still earn it.
- Pick what to wear from a wardrobe page in the scrapbook; it's only for looks and never changes
  how the game plays. Kept with the scrapbook, apart from the save, so it's never lost.
- Needs: outfit cutouts (or Blender models) layered on the hero, a wardrobe page, and saving
  the choice.

---

## 4. Technical plan (what needs building)

1. **Undo and mid-chapter saves** (section 2): snapshot game state each turn.
2. **Seasons system:** each chapter sets a season, which controls:
   - ground materials: felt grass, corrugated sand, mud, leaf litter, snow
   - background, light colour and scenery
   - outfits: raincoat, sun hat, scarf
3. **Weather particles:** `weather.ts` grows from snow only to rain, leaves, mist,
   fireflies and blizzard, plus a wind direction. New ambient sounds: rain, waves, wind,
   bells.
4. **World turns:** one shared step after each move runs the tide, wind, frost and so on,
   just as Grimfin's turn runs now. The rules live in `rules.ts` so the solver can use them.
5. **Forecasts:** every timed mechanic shows next turn's change (the tide wheel, windsock,
   frost outline) using shape and pattern as well as colour, for colour-blind players.
6. **Solver checks:** each map is checked by a script to prove it can be finished and has no
   traps that undo can't fix, like the glacier.
7. **New characters in Blender:** eiders, hare, crab, geese, ptarmigan, lemmings, owl, and the
   seasonal outfits, using `models/cast.py` and `bake.py`.
8. **Book choice:** a second cover on the title screen, saves per book, and the scrapbook.
9. **Translation and phones:** Russian for everything, and testing on phones.

**Build order:**
1. Undo, mid-chapter saves and camera lean. These improve Book One right away.
2. Scrapbook and snapshots, so Book Two's rewards have somewhere to go.
3. Seasons system plus Spring, as a complete trial chapter to play and adjust. *(Built.)*
4. Summer, Autumn, Frost, Winter, each checked and merged on its own.

---

## 5. Open questions

1. ~~Book Two with its own cover, or more chapters in Book One?~~ Book Two, with its own cover.
2. ~~Keep all five mechanics, or swap any for the alternatives in 3.5?~~ Keep all five.
3. ~~Is Grimfin a friend throughout Book Two, or is there a new gentle trouble-maker?~~ Grimfin,
   friendly but still causing trouble, with a forgiveness story each time (3.1).
4. ~~Should we build the Book One improvements first?~~ Yes, done.
5. ~~What do stars unlock?~~ Stickers, and outfits too, later (3.6).
6. Are there real young players who could playtest Spring now that it's ready?

---

## 6. Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-11-26 | Stay in planning; keep this document as the plan of record | Asked to plan before building |
| 2026-11-26 | Book Two travels through the seasons, with weather-based mechanics | Asked for chapters in different seasons with different weather and mechanics |
| 2026-11-26 | Build the Book One improvements first, starting with undo | Agreed; Spring's cracking ice depends on undo |
| 2026-11-26 | Chapter select lives in the scrapbook on the title card; a replay is its own visit (`?replay=`) and never touches the story save | Keeps the story save simple; replays add stickers and photos only |
| 2026-11-26 | A replayed chapter starts with the usual kit and the friends helped in *earlier* chapters | That chapter's own quests start fresh, so they can be done again |
| 2026-11-26 | The scrapbook is stored apart from the save and keeps the best ever (stars, quests) and the latest photo | Survives Start over and the end of the book, so replaying a chapter can still add stickers |
| 2026-11-26 | No star unlocks (outfits) yet | Open question 5 is still undecided |
| 2026-11-26 | Mid-chapter saves replay recorded moves instead of saving every story flag | Exact resume anywhere, no restore code per scene, and Book Two's mechanics are covered automatically. Rule: game logic must stay deterministic (randomness only for looks) |
| 2026-11-26 | Undo covers moves only: position, Grimfin, ice blocks, fish. It stops at finding things, conversations and sunk blocks | Collecting is never a mistake, and taking back story scenes or new floes would be fragile; caught-then-undo is the case that matters |
| 2026-11-27 | Book Two gets its own cover and save (`?book=2`); all five season mechanics stay | Agreed with the recommendations |
| 2026-11-27 | Grimfin is friendly in Book Two but keeps causing trouble, and each time he says sorry and is forgiven | Asked for: stories of forgiveness and reconciliation after doing something wrong |
| 2026-11-27 | Stars will unlock outfits too, but not yet: planned in 3.6 | Asked to plan outfit unlocks without building them |
| 2026-11-27 | Spring's dams can't be reset, and stuck-on-thin-ice offers to fold the ice back | Each block only fits its own stream, so a dam is never wrong; folding back means no trap, even after undo history is cleared |
| 2026-11-27 | Summer's Grimfin trouble: his wave washes the sandcastle away; he says sorry and helps rebuild it | Agreed |
| 2026-11-27 | Summer leaves out floating ice blocks, the boat and mist | Kept the relaxed chapter simple; the tide and waiting are its idea |
| 2026-12-15 | The game is a gift, played in Russian; polish what exists first, then Autumn, in a 10-day plan | Asked: a finished product to hand over in 10 days |
| 2026-12-15 | In Russian, the explorer is a girl (дошла, нашла, застряла) | Agreed; the player is the person it is made for |
| 2026-12-15 | New covers: cloth, gold foil and an arched cut-paper picture of the friends (the baked figures), with seasonal corner marks on Book Two; Book Two's cloth is teal; the title card sits beside the closed book | Asked for beauty, coziness and cuteness on the covers; teal, celeste and ice blue are her colours |
| 2026-12-15 | Book One look pass: painted ice blocks, snow hills as two pop-up cut-paper drifts (spring keeps them as last snow), cooler winter daylight | The plain cubes and folded cards read as placeholders next to Book Two |
| 2026-12-15 | Book Two's end card no longer says the next page is "still being drawn": "Until the next page" | A gift should feel finished |
| 2026-12-15 | Autumn: the wind turns like a clock, gusts carry you over gullies, the lost gosling rides in your hood | Clock order makes gusts readable without a big forecast UI; carrying Fluff avoids a follower that the wind would also have to push |
| 2026-12-15 | First Frost: the lake freezes ring by ring, lit lantern posts keep the channel open, and Grimfin is the one stuck in the ice | Keeps Grimfin's trouble-then-forgiveness thread; the boat twist would have needed the sailing mode in a night level |
| 2026-12-16 | Audio rebuilt from public-domain (CC0) recordings: sampled glockenspiel and vibraphone music box, real paper, snow, water, wind and bells; every sound levelled to -20 LUFS at build time (sounds/make.py) and mixed in one table (LEVELS in audio.ts) | Some synthesized sounds were 20 dB louder than the music; the user chose recorded sounds over refined synthesis |
| 2026-12-16 | Title and end cards restyled as keepsake cards matching the covers (laid paper, gold rule and corners, cloth-coloured buttons, a teal ribbon for the dedication) | The user loved the new covers and wanted the menu to match |
| 2026-12-16 | Dedication "For Eolin" (Latin script in Russian too) and Andy's note in his own English words, shown before Book Two's end card | His words and spelling, as he wrote them |
| 2026-12-16 | Winter: bells you follow by sound through a whiteout; the fold-out became a gatefold photo backdrop at the festival; wool for Grimfin's scarf | Hearing the way is gentler than a maze in fog; the backdrop pays off the scrapbook photos she took all year |
| 2026-12-16 | Story audit fixes: the autumn kite is Tuck's (Pip's party present), Grimfin says he took Tuck for want of a playmate, Bobble swims home, and lines now match skipped quests (Puffin's yarn, the bunting hint) | Keeps the two books one story; every line must stay true whichever side quests she did |
| 2026-12-16 | Book One's end card hands on to Book Two (two cloth spines on a shelf, Book Two's tipping out, a teaser line and a teal "Open Book Two" button); the title card's Book Two link stays hidden until Book One is finished; end cards sit beside the closed book on wide screens | Finishing Book One was a dead end and Book Two could be opened first; now the second book is a reveal |
| 2026-12-15 | Blender figures for Mama Goose, Fluff, the ptarmigan, the snowy owl and Mama Lemming; every Book Two character is now a baked figure | Asked for; props stay drawn paper, as in Book One |
