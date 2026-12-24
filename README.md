# ألعاب الفسحة (Recess Arcade) 🎮

A light, ad-free games website **in Arabic** for children aged 5–11: a small Poki-style portal
with original browser games, all written from scratch for this site. The site and all of its
games are in Arabic, laid out right-to-left. The games scale from a 5-year-old who has never
held a mouse to an 11-year-old expert. Some games adjust their speed as children play on
each PC. All games use short sound effects and have a mute button.

- **No ads, no accounts, no profiles, no names, no ages, no chat, no third-party analytics, no links to other sites.**
  Children open a game and play; nothing they type is ever sent.
- Every game, sound, font and picture lives in this repo, and all games run locally in the browser.
  The only network use is **anonymous play statistics** (see [Privacy](#privacy)).
- **Made for Windows PCs with a mouse and keyboard.**
- Scores, progress and each game's difficulty are saved in each browser (localStorage).

## Privacy

The published fast version sends **anonymous play statistics** to the school's own statistics
server: which games are played on each PC, how they were opened, how long and how smoothly
they run, and how each round went (level, win or loss, score, hits and misses, reaction
times). There are no accounts, profiles, names or ages, so nothing says which child played;
a random code per PC and per page load ties the numbers together. Nothing typed, no error
text, no dates or times of day and no cookies are sent.

Only `js/telemetry.js` sends, and only when the fast build is given the server's address
(`SG_TELEMETRY_URL`, set in `.github/workflows/build.yml`). The source files, a build without
the address, the offline ZIP run from a folder and a browser with Global Privacy Control send
nothing. Details, the exact fields and how to turn it off: [`docs/TELEMETRY.md`](docs/TELEMETRY.md).

## The games (45)

Drift King, Road Hopper and Keyboard Obby keep their existing editions. The other
42 games open in 3D. Choose **العب** to continue, **المراحل** to pick any of six
stages or the player-count button for a local match when available. Use **Esc**
to pause. The browser saves stars and best scores per stage on this PC.

**اللعبة الأصلية** opens the earlier edition with its own modes and saved progress.
The detailed notes following the table describe those earlier editions.

| Game | English name | Players | Type |
|---|---|---|---|
| ابحث وكبّر | Seek & Zoom (hidden objects: a lens that follows the mouse, warmer/colder rim, hints, stickers) | 1 | ألغاز |
| سلك الشرارة | Steady Hand (guide a spark along wires with the mouse) | 1 | تحديات، أركيد |
| إكس أو | Tic-tac-toe | 1-2 | ألغاز، لاعبان على نفس الجهاز |
| مغامرة الكيبورد | Keyboard Obby (learn the keys: hop across a giant school keyboard) | 1 | تحديات، أركيد |
| زوووم +1 | Zooom +1 (silly +1-speed runner on a road of giant keycaps) | 1 | جري، أركيد |
| برج السندويش | Sandwich Tower (one-button sandwich stacker that a giant face eats + 2-player race) | 1-2 | أركيد، لاعبان |
| حديقة البونك | Bonk Garden (goofy whack-a-mole with a squeaky hammer) | 1 | أركيد، تحديات |
| نطّة السحاب | Cloud Hop (a bouncy marshmallow climbs the sky from cloud to cloud) | 1 | أركيد، تحديات |
| عاصفة الكرات | Ball Storm (brick breaker where a full storm meter turns every ball into three) | 1 | أركيد |
| بينبول الضفدع | Frog Pinball (swamp-party pinball with a ball-gulping giant frog) | 1 | أركيد |
| حديقة الكلمات | Word Garden (pick or type the missing letter, Arabic + English) | 1 | ألغاز، تحديات |
| ضربة الطلاء | Splat Strike (3D paint fight vs bots, first to 10 splats) | 1 | تصويب، تحدي الروبوتات |
| عدّاء السكة | Rail Rush | 1 | جري |
| الديناصور ثلاثي الأبعاد | Dino 3D (smooth low-poly 3D dinosaur journey) | 1 | جري، أركيد |
| منحدر النيون | Neon Slope | 1 | جري، أركيد |
| نفق السرعة | Tunnel Blitz | 1 | جري، أركيد |
| قفزة الإيقاع | Beat Dash | 1 | جري، أركيد |
| ملك الانزلاق | Drift King | 1 | سباقات |
| سباق المكاتب | Desk Karts (3D Micro Machines-style school-desk toy kart racing) | 1-2 | سباقات، لاعبان، أركيد |
| هجوم الروبوتات | Robo Swarm | 1-2 | تصويب، تحدي الروبوتات، لاعبان |
| معركة البالونات | Balloon Blast | 1-2 | تحدي الروبوتات، لاعبان |
| دبابات الألوان | Paint Tanks | 1-3 | لاعبان، تحدي الروبوتات |
| ضربة إلى الفضاء | Skybound Golf | 1 | رياضة، أركيد |
| سوق الحيوانات | Critter Mart | 1 | بناء وإدارة |
| مطبخ الفسحة | Recess Kitchen (3D isometric co-op school canteen rush) | 1-2 | لاعبان، أركيد، بناء وإدارة |
| سباق البيض | Egg Rush (3D school sports-day egg-and-spoon race) | 1-2 | لاعبان، جري، أركيد |
| بحيرة الحظ | Lucky Lake (fishing) | 1-2 | لاعبان، أركيد |
| عالم المكعبات | Block World | 1 | بناء وإدارة، أركيد |
| حرّاس الكعكة | Cake Guards (tower defense) | 1 | استراتيجية |
| انفجار المكعبات | Block Burst | 1 | ألغاز |
| دمج 2048 | 2048 | 1 | ألغاز |
| جزيرة الفوضى | Chaos Island (3D tropical island disaster survival) | 1-2 | لاعبان، أركيد |
| حبل الحلوى | Munch Rope | 1 | ألغاز |
| القلم السحري | Magic Crayon (draw crayon bridges, turbo and bounce lines on a notebook page for a monster truck) | 1 | ألغاز، أركيد |
| عبور الطريق | Road Hopper | 1 | أركيد |
| المراحل الماكرة | Sneaky Levels | 1 | أركيد |
| معركة الهلام | Blob Battle | 1 | تحدي الروبوتات |
| ساحة الثعابين | Snake Arena | 1 | تحدي الروبوتات، أركيد |

The original arcade games save best scores and unlocks in the browser, and have a title screen, P/Esc pause and a 🔊 mute button. Tic-tac-toe uses a DOM board with a cup of computer opponents and a same-PC two-player mode.

**معركة البالونات (Balloon Blast)** is a water-balloon maze. Drop a balloon, step away, and the splash pops crates and traps a rival in a bubble. Play against three computers, with a friend on the same keyboard, or through three adventure worlds. Stars and coins open more critters. Rounds are reported with the site's anonymous play statistics, the same way as every other game.

**هجوم الروبوتات (Robo Swarm)** is a recess-sized survivors game. You only move: the foam blaster fires by itself at the nearest wind-up robot. Popped robots drop bolts, and every level pauses for a choice of three upgrade cards (up to a rubber-duck tornado or a paint cannon). Survive four minutes to pop the King Robot, or pick a quick run when recess is short. Two players share one keyboard. Coins buy a heart, a little speed, or a card reroll, and beating a map opens the next arena. Rounds are reported with the site's anonymous play statistics, the same way as every other game.

**الديناصور ثلاثي الأبعاد (Dino 3D)** is a smooth low-poly 3D journey runner: a cute little dinosaur
runs home to reunite with its dino family across five distinct worlds (Golden Desert, Lush Jungle,
Snowy Peaks, Volcano Valley and the Royal Family Nest), three stages each (in the first world a bump
never takes the last heart, so every run reaches the nest), plus an Endless Run mode
with optional four-digit course codes. Space/↑/W or click jumps (with coyote time, jump buffering,
variable hop height and bouncy mushroom double-bounces), ↓/S ducks under swooping pterosaurs and low
arches (or fast-falls in midair), and →/D/Shift unleashes a glowing sonic-ring Roar that smashes
crates, cracked boulders and obstacles into confetti. Levels award 1–3 stars and eggs unlock 6
smooth dino colours and 6 cute 3D hats. P/Esc pauses, `Kit.dda` adapts obstacle cadence, and
software WebGL automatically drops MSAA, scales to 0.75× and fence-paces menus.

**سباق البيض (Egg Rush)** is a 3D school sports-day egg-and-spoon race built with Three.js. Chunky
cartoon runners sprint down colourful tracks holding a spoon with a wobbling egg: lean with ← → / A D
to balance the egg, hold ↑ / W to run faster (which makes it wobble more), and jump over hurdles,
puddles, sprinklers, rolling balls and crossing chickens with Space. Dropping the egg pops it into a
comic splat and respawns you at the last checkpoint. Nine tracks across three worlds (schoolyard, farm
and beach/snow), golden eggs, runner and egg skins, `Kit.dda` tuning, and 2-player local racing.

**بحيرة الحظ (Lucky Lake)** is a fishing game where the fish are visible under the water. Aim with
the mouse (or the arrows) and click or press Space to cast, wait for the «!» bite, then hold to
keep the fish inside the reel bar's green zone. Five places from the village pond to a magic night
lagoon each have three picture goals (stars); there are 33 species and funny junk, a fish book and
rod upgrades. Two players fish against the clock from a dock and a boat (Space and Enter).

**جزيرة الفوضى (Chaos Island)** is a 3D tropical-island disaster-survival party game built with Three.js. Viewed from an angled elevated 3D camera that frames the whole floating island for 1–2 players at once, each round announces one of six telegraphed disasters with a big picture banner: meteor showers (pulsing red target rings), rising lava floods (climb crates, rope bridge, bamboo hut or lighthouse), a swirling tornado (duck into the central stone shelter or run opposite), lightning storms, giant rolling coconuts, and earthquake magma cracks. Platforming includes coyote time, jump buffering, drop-through bridges, a bouncy tiki drum, and playful bumping. Survive a 5-round match for 1–3 stars and coins (standing still never earns stars), test your stamina in endless survival mode, and unlock character colours and 3D hats. P1 moves with WASD + W/Space jump, P2 with the arrow keys (in solo play either arrows or WASD + Space work), and `Kit.dda` adapts solo disaster intensity.

**حرّاس الكعكة (Cake Guards)** is a tower defense game played with the mouse. Jelly blobs march
along candy roads towards a birthday cake; click a round pad beside the road to build a popcorn
popper, bubble blower, cupcake cannon or candy-cane zapper, and click a tower to upgrade or sell
it. Twelve levels in three worlds add new towers and blobs (fast, big, splitting, armoured and a
jelly king), and each level gives up to three stars for the cake that is left. Finishing four
levels opens an endless mode, and stars unlock new cakes. Keys: 1–4 choose a tower, Space starts
the next wave, F plays faster, U/X upgrade or sell, P/Esc pauses. Level 1's two-step tutorial can be
skipped, and its first wave starts by itself 6 s after the first tower. `node games/cake-guards/verify.js`
checks that every level can be won and is lost when nothing is built.

### Tic-tac-toe

**إكس أو** opens straight onto a live board in «الرحلة»: twelve funny opponents across three
lands (beach, forest, volcano), each beaten by winning 2 rounds first, so a match takes about a
minute. The chick and the turtle point at the square that wins or blocks; later opponents bring
«المتلاشية» (each side keeps only its three newest marks), the 4×4 board (three in a row) and the
magic board (⭐ squares give an extra turn, 💣 squares wipe the opponent's marks next to them), and
the dragon and the king change board every round. The computer thinks for a moment and talks
back. A won match gives 1–3 stars and opens the next opponent; stars open eight mark sets. The map
also has a speed challenge (a shrinking move clock against a computer that gets sharper with
every win, best streak saved) and **👫 صديق** for a classmate on the same PC on any of the four
boards. Results show on the page itself (banner, turn line, next-opponent and rematch buttons).
Saves from the old cup keep their stars and mark set. No names, accounts or game server are
needed, and both modes work offline. The starting player alternates between rounds; R plays on,
1–9 place a mark and P/Esc pauses.
The fast build bundles each game into one HTML file, with the existing shared fonts,
and the offline cache updates the games on the next site visit.

**ضربة إلى الفضاء (Skybound Golf)** is a 9-hole 3D floating sky-island arcade golf game in
three.js ascending across three zones — Meadow Islands, Cloud Islands, and low-gravity Aurora &
Space (total Par 28). Pull back anywhere on the canvas to aim and charge with a live physics
trajectory preview (including bank bounces and jump arcs, cancellable by returning to the deadzone,
right-clicking, or pressing Esc), or play completely by keyboard (`←`/`→` or `A`/`D` with `Shift`
micro-aim, hold-and-release `Space`/`Enter` to shoot, `Q`/`E` to orbit, `V` for bird's-eye overview,
`R` to retry). Bank off golden boards, bounce off mushroom/cloud/UFO bumpers, time windmill and
laser gates, glide across aurora ice, and collect 3 golden stars per hole to unlock five 3D golf
balls.

**مغامرة الكيبورد (Keyboard Obby)** teaches where the keys are. Zarroor (زرّور), a little jelly,
sits on a giant copy of the school's Dell Arabic keyboard; press the key that glows and he hops onto
it (keys are matched by position, so either input language works). Each level adds one or two keys
(F and J with their bumps first, then the rest of the home row, the top row, the bottom row, the
digits and the Arabic-only keys) and its path keeps coming back to them, ending on the big Enter.
There is no losing: a wrong key only wobbles him, and after two misses or a few quiet seconds the
game names the finger to use. The last level of each world is a race against a slow jelly wave
that costs a star if it catches up. Quick hops build a combo, coins on the way buy colours, and the
big legend can be Arabic or Latin. `Kit.dda` sets the path length and the wave speed.

**زوووم +1 (Zooom +1)** is a silly speed runner, pure fun with no typing to learn. Hold ↑, W, Space or
the mouse button and a googly-eyed toast runs down a road of giant candy-coloured keycaps that pop up
under its feet. Every new keycap row clacks and adds **+1 speed** (more with bouncy shoes), and the
speed sets how fast it runs. Each stage ends at a giant space-bar ramp over a jelly sea. With the
stage's speed it flies over and wins trophies. Without it, the toast lands in the jelly with a bloop and
tries again, keeping all of its speed, until the bar fills. ← → dodge rubber ducks and sliding jelly
cubes (a bonk costs a little speed). Golden keys give ten steps at once, rainbow keys double every step
for a while, and chests hold trophies. Trophies buy bouncier shoes, a trophy multiplier and eight more
runners (a potato, a rubber duck, a pickle, a cupcake, a golden toaster…). From stage 11 a rebirth starts
again at stage 1 with more speed per step for good. Six candy themes, no end to the stages, `Kit.dda`
sets how busy the road is, and the light 2D canvas stays smooth on the lab PCs. P or Esc pauses.

**برج السندويش (Sandwich Tower)** is a goofy one-button stacker. A crane slides the next
ingredient over the plate; press Space, Enter, ↓, S or click to drop it. Its shadow on the tower
shows where it will land (wind included) and turns green when the drop would be **مثالي!**: it
snaps to the middle and the streak climbs a chime ladder. An off-centre piece stays crooked and the
whole tower sways like jelly; if the weight above any piece leans past its edge, that part topples,
and a piece dropped mostly off the edge tumbles away. Each of those costs one of three hearts (none
on levels 1 and 2, which also pull crooked pieces part of the way back). Three perfects in a row
slide the crooked pieces back towards the middle, and five give a heart back. Silly things land in
the sandwich too (a sleepy cat, a shoe, a rubber duck, a teddy…) for bonus points. At the goal the
top bun drops by itself and the eater comes in for three big bites. Twelve levels in three worlds
(the school kitchen, a windy park picnic, and a moon diner with low gravity and wind); stars count
misses, so a clean tower earns three. «إلى القمر» has no goal: the sky darkens into stars as the
tower climbs, and when the hearts run out the eater still eats what you built. «سباق لاعبين» puts
two towers side by side (S/Space against ↓/Enter, or a click on your half); a tower that runs out
of hearts crumbles and starts again, and the first to 10 wins. Stars unlock four more eaters (a
dog, a dinosaur, a shark and a robot). `Kit.dda` sets the crane speed and the perfect zone,
separately for levels and «إلى القمر». P or Esc pauses; R tries again from the result card.

**حديقة البونك (Bonk Garden)** is a goofy whack-a-mole game. Googly-eyed potatoes and carrots pop
out of a 3×3 garden (4×3 later); click one to bonk it with a squeaky toy hammer: «بونك!», it
squashes flat with stars spinning round its head, and the combo climbs a pitch ladder. Keyboard
players hit the holes with keys laid out like them (Q W E / A S D / Z X C, plus R F V on the bigger
fields). New critters arrive one at a time, each with a one-line hint: a mushroom in a helmet that
takes two bonks, a golden disco broccoli worth +5, a sneaky sock that hops to another hole, a pie
thrower that splats harmless cream on the screen, crabs on the beach and bouncing aliens on the
moon, and a cute bunny you must not bonk. Ten bonks in a row start a six-second «جنون!» frenzy:
every hole pops, points are doubled and a giant hammer bonks the neighbours too. Twelve timed levels
in three worlds (حقل الخضار، الشاطئ، قاعدة القمر) with three star goals each; level 1 is almost
impossible to lose. Winning level 4 opens «بلا نهاية», an endless garden with three hearts where
every critter that gets away costs one (except the bunny, which you must let go, and the frenzy's
critters). Stars unlock seven more silly hammers, each with its own sound (a rubber chicken, a
baguette, a giant spoon, a feather pillow, a fish, an inflatable hammer and a golden one). `Kit.dda`
sets how long critters stay up, how often they pop and how many are up at once. P or Esc pauses.

**عاصفة الكرات (Ball Storm)** is a goofy brick breaker where one ball becomes a storm. Move a
googly-eyed jelly paddle with the mouse or ← → / A D, and launch the ball with a click or Space (it
also serves by itself after three seconds). Each level is a picture made of smiling jelly bricks (a
cupcake, a lollipop, a rocket, Saturn, an alien, a whale, a treasure chest…). Popping bricks and
catching the ball charge the storm meter; when it is full, a click or Space turns every ball in play
into three. Rings sway under most pictures and copy each ball that flies through them once, gems
always drop a capsule (×3, +8 balls, a giant paddle, fireballs, slow motion or one more bubble),
tough bricks need two hits, steel never breaks and TNT pops its neighbours. There are no lives: the
last ball left bounces off the bubble floor a few times, and the try is lost only when the bubbles
are gone and it falls. When three bricks are left the balls lean toward them, so the end is never a
long hunt. Stars are for clearing the picture, for beating its time and for using at most one
bubble. 18 levels in three worlds of six (candy land, space, the deep sea) plus «بلا نهاية», which
opens at 8 stars: rows slide down faster and faster, extra balls fade after a few seconds, and the
round ends when the rows reach the bottom or the last ball falls. Stars unlock five more balls and
four more paddles. `Kit.dda` sets the ball speed, paddle width, how often capsules drop and one more
bubble for players who find it hard. Saves from the first version keep every star (its 15 levels
are the first five of each world). P or Esc pauses; R restarts.

**نطّة السحاب (Cloud Hop)** is a bouncy sky climber. Marshy the marshmallow bounces by himself every
time he lands on top of a cloud; children steer him left and right with ← → or A/D, or by moving the
mouse, and wrap from one side of the screen to the other, climbing as high as they can. Twelve
levels in three skies (سماء الصباح، غروب الحلوى، ليل الفضاء) end at a cloud castle. Along the way
are trampolines, jelly springs, cookie clouds that crumble and grow back, thunder clouds, grumpy
pigeons to stomp, UFO beams, and balloon, propeller-hat and rocket power-ups. Rescue bubbles catch a
fall: unlimited in level 1, a few later. Candies, with a streak multiplier, buy seven more
characters, each with its own boing. Winning level 4 opens an endless mode whose sky climbs from
morning to a candy galaxy and keeps the best height. `Kit.dda` sets the gaps, cloud widths and how
many moving, crumbling and grumpy things appear, and gives a PC that keeps struggling one extra
rescue bubble. P or Esc pauses.

**بينبول الضفدع (Frog Pinball)** is a goofy swamp-party pinball table. ← / A / Z and → / D / / work
the flippers, and so do the left and right mouse buttons (alone or together); hold Space or ↓ to
pull the plunger (a quick tap always reaches the table); P or Esc pauses. Three googly-eyed lily-pad
bumpers go "بونغ!", three rubber-duck drop targets raise the multiplier (up to ×5) and light the
kickbacks, the orbit loop scores "لفّة!", and a giant frog gulps a ball shot into its mouth ("غلب!")
and burps it back out ("بُرررب!"); three feeds start «مطر الكرات» multiball. Nine mission levels
(bumpers, ducks, feed the frog, 5,000 points, a loop, three feeds, ×3 multiplier, 20,000 points, two
ball rains), each opened by the one before, and free play with a saved best, which opens once level
1 is won. Level 1 cannot be lost: every ball comes back, both kickbacks stay lit, the slope is
gentler and a lily bud springs balls back. Stars unlock 6 ball skins and night and candy ponds.
`Kit.dda` sets gravity, ball save and bumper kick; physics run at 480 Hz.

**حديقة الكلمات (Word Garden)** is a spelling game in Arabic or English: a picture and its word
with a missing letter, and the letter floats in two to four big bubbles. Click the right bubble, or
press its key (the school keyboard's physical key counts even when Windows is set to the other
language); the word blooms a flower and the next one comes. A level is five words (about half a
minute); each world's six levels go first letter, any letter, two letters, spelling the whole word
from bubbles, look-alike letters (ب/ت/ث, b/d), and spelling with a trick bubble; world 5 is two-word
phrases. A wrong bubble fades, and after two misses or six quiet seconds the right one wiggles.
`Kit.dda` (one dial per language) sets the number of bubbles and how alike they look; every word
ever finished is a flower in the garden on the title screen.

**ابحث وكبّر (Seek & Zoom)** is a short-round hidden-object game. A magnifying glass follows the
mouse over a place drawn in code (park, beach, toy room, space; four rounds each) and the 4 or 5
things to find are shown as pictures in a tray at the bottom, so no reading is needed. Click what
you see under the lens (or steer it with the arrow keys and press Space); the wheel zooms the lens
in and out. The lens rim warms from blue to red as it nears something still to find, a lightbulb
hint (H) recharges every ten seconds and circles the nearest thing, and clicking a look-alike in
the wrong colour says so. Round 1 of each place has big things and no look-alikes; later rounds
are busier, smaller and have things that move. Stars count wrong clicks and hints; every thing
found becomes a sticker in a 27-sticker album. `Kit.dda` sets how crowded and how small a round
is, and every layout is checked so nothing to find is ever covered or off the picture.

**سلك الشرارة (Steady Hand)** trains careful mouse control without holding a button: touch the
glowing spark with the pointer and it follows the mouse (or the arrow keys) along a neon wire to
wake a sleepy lamp at the end. Touching a wall, a gate or a shock orb gives a funny "bzzt" and the
spark flies back to the last lantern (lanterns sit every few hundred pixels and just before every
moving part); there is no game over. A pointer that rushes far ahead or leaves the picture simply
lets go, and the spark waits, safe, to be picked up again, so a flick can never jump a wall.
Thirty short levels (about 5 to 30 seconds) in five worlds that each teach one idea: wide gentle
curves, zigzags with round corners, sliding gates, bouncing shock orbs, and breathing walls that
always leave a safe middle lane, then mixes for the finale. Stars count touches (none for three),
fireflies on the way are a bonus, and stars unlock six spark colours. `Kit.dda` sets the track
width, the speed of the moving parts and the lantern spacing; a bot test plays every level. A new
class period at a shared PC starts again from 1-1 without erasing the stars.

**ضربة الطلاء (Splat Strike)** is a first-person paint fight against bots, built from scratch in
Dec 2026 around what kids played most: quick free-for-all matches on the playground. First to 10
splats (or the most when the two minutes run out) wins, and any podium place (top three) counts as a
win; teams play 4 v 4 to 20. The bots' sharpness follows how the last matches went (`Kit.dda`, no
difficulty menu), they fire slower and softer than you, and a gentle aim help sends a nearly-on-target
shot to the painter. Every blob leaves a splat on the floor or wall, so the arena ends the match
covered in colour. Three arenas (playground, snow fort, paint factory), pickups (cleaner, rapid
blaster, giant blobs, paint balloons on `G` or right-click), a start bubble that keeps you safe until
you move or fire, and coins and levels for colours and hats in the locker. Mouse to aim (click the
game to capture it, or drag to look where the browser refuses), `WASD` to move, `←` `→` to turn,
`F` or click to fire, `Space` to jump, `Tab` for the scoreboard, `P`/`Esc` to pause. Old saves keep
their coins, level, unlocks and settings.

**مطبخ الفسحة (Recess Kitchen)** is a sunlit 3D isometric cooperative school-canteen rush for one or
two players. Picture order tickets line the top bar (burgers, cheeseburgers, fresh salads, crispy
fries, pizza slices and fruit juice): grab ingredients from crates, chop on animated cutting boards,
sizzle on stoves with a forgiving burn-warning grace window, blend fresh fruit juice, assemble onto
plates and serve through the conveyor window in combo streaks. Nine handcrafted kitchens across three
canteens plus Endless Rush can be played solo (arrows/WASD + Space/E + Shift/Q dash, paced by
`Kit.dda`) or by two chefs sharing one keyboard (WASD + Space/E + Q and Arrows + Enter/. + /). Stars
and coins unlock colorful aprons and chef hats.

**سباق المكاتب (Desk Karts)** is a sunlit 3D three.js Micro Machines-style toy kart racer across giant
school desks. Race chunky toy karts with spinning wheels, bobbing helmets, Blue/Gold drift mini-turbos
and exhaust flames around yellow pencil and wooden ruler barriers, stacked textbook jump ramps, bouncy
pink erasers, glossy ink-spill puddles and golden boost pads across six 3-lap circuits in two cups
(Math Desk, Art Table, Science Bench, Library Stack, Geometry Loop, Principal's Mega Desk). Solo play
uses an elevated overhead chase camera (`↑↓←→` / `WASD` + `Space`/`Shift` drift & items) against
`Kit.dda`-tuned CPU racers; local 2P shares one keyboard (`WASD` + `Space` vs Arrows + `Enter`/`/`)
with a smooth framing zoom camera and automatic catch-up warp. Stars and coins unlock 4 kart bodies
and 6 vibrant paints.

**القلم السحري (Magic Crayon)** is a 2D physics puzzle on a page of a notebook. Draw crayon lines
with the mouse (Bridge `1`, Turbo `2`, Bounce `3`), then press `Space` to send the monster truck to
the flag, picking up three stars on the way. A crash puts the truck back at the start with the drawing
kept, so the next try is one key away; `Z` or right-click undoes a line, `R` starts the level over,
and after two crashes `H` shows the solving lines dotted on the page. 24 levels in three worlds (a
meadow, a candy valley with spikes and ready-made pads, and the moon with low gravity, fans, moving
bars and no-crayon zones); `Kit.dda` sets how much ink a level gives, and stars open eight trucks.
Every level ships with a drawing that solves it, checked in the engine tests.

## Putting it online (GitHub Pages, free)

1. Push the changes to `main`.
2. **If the repository is private:** on GitHub's free plan, Pages only works for public
   repositories. Open **Settings** → **General**, scroll to the bottom (**Danger Zone**) →
   **Change visibility** → **Public**. The repo contains only the games (no passwords, no
   student data), so this is safe. (With a paid GitHub plan you can skip this step.)
3. On GitHub, open the repo → **Settings** → **Pages**.
4. Under **Build and deployment**, **GitHub Actions** is the recommended **Source**.
   An existing site publishing from the `main` branch's **/(root)** folder also works
   without changing its settings, with the update limitation explained below.
5. Open **Actions** → **Build fast site**. A push to `main` starts it automatically;
   after changing the Pages setting, you can also select **Run workflow** on `main`.
6. When the deployment succeeds, share `https://<your-username>.github.io/school-games/`
   with your class. Students do not need GitHub accounts. Every later push to `main`
   runs the checks and deploys the tested fast version.

### The fast version (recommended for PCs with slow hard disks)

The GitHub Actions workflow tests pull requests and builds the faster copy into `_site/`.
This workflow deploys only a tested `main` build; pull requests validate changes without
publishing them. It deploys that folder directly with GitHub's Pages artifact and deployment actions
(see `.github/workflows/build.yml` and `tools/build.mjs`). The build keeps game-specific code in each page and
caches the common controls, audio, styles and 3D renderer across games. The home
page includes the featured artwork and loads the rest as you approach it.

After the first visit, the **offline cache** downloads the catalog and games.
Later visits reuse unchanged files. You can also install the site from Chrome
or Edge, or use the [offline ZIP](#running-it-without-the-internet) on PCs without internet.

For updates that publish only after checks pass, use **Settings → Pages → Source:
GitHub Actions**. Keep editing `main` as usual (for example `js/catalog.js`); the fast
copy deploys after the regression, smoke, and offline checks pass. With this publishing
source, failed checks leave the previous deployment online.

An existing **Deploy from a branch → main → /(root)** site is also compatible because
this workflow deploys from `main`. However, GitHub's separate built-in Pages workflow
can publish the ordinary source version immediately after a push, even if these checks
later fail. Selecting **GitHub Actions** as the source removes that independent publish
path. The workflow checks the current Pages setting without changing it; other source
branches or folders are rejected. No `gh-pages` branch or personal access token is needed.

To return to the ordinary source version, first open **Actions → Build fast site** and
choose **Disable workflow** from its menu, then set Pages to **Deploy from a branch →
main → /(root)**. Disabling the workflow prevents a later fast build from replacing it.
The `sw.js` file in `main` is an "off switch": PCs remove the offline cache on their next
visit and use the normal site again.

If the school web filter blocks it, ask IT to allow that address. The site contains no ads.

### Running it without the internet

Download the fast version as one ZIP file (under 3 MB):
**<https://farmercarry.github.io/school-games/school-games-offline.zip>**
(a copy of the site published from your own account has it at
`https://<your-username>.github.io/school-games/school-games-offline.zip`).

1. Right-click the downloaded file → **Extract All…** (Arabic Windows: **استخراج الكل…**) →
   **Extract**. Do not open `index.html` from inside the ZIP window: Windows then opens
   that one file on its own, and the games cannot load.
2. Windows extracts into a new folder named after the file, `school-games-offline`, and
   opens it. Inside it, open the `school-games` folder and double-click `index.html`.

Everything works straight from the `school-games` folder, without internet or installation.
You can copy that folder to other PCs, a USB stick or a shared drive.

**Updating:** the folder never updates itself. For new games and fixes, delete the old ZIP
and the old `school-games-offline` folder, then download and extract the ZIP again as above,
so the games are back in the same place. (If the old ZIP is still there, the new download
and its folder get ` (1)` added to their names.) Replace any copies of the `school-games`
folder on other PCs, USB sticks or shared drives with the new one too.
Saved progress stays, because the browser keeps it, not the folder.
The ZIP is part of the fast version, so it is there only while GitHub Pages publishes it.

For developers, GitHub's **Code → Download ZIP** gives the editable source instead. It also
runs from a folder, but each game loads several separate files (slower on slow hard
disks), and it includes the development tools and documentation.

## Managing games

The home page puts recent games and favorites first. The extra filters show short
rounds, one-button games, or games for friends. `roundMinutes` in the catalog is an
estimate for choosing a game, not a time limit; `inputStyle` describes its controls.
Returning from a game restores the originating tile and browsing position.

The topbar 🔊 button mutes the portal and the games. Games pause when focus leaves their
playing window, including Shift+Tab back to the portal and leaving fullscreen; Resume is
explicit.

The fast site's footer shows whether every file is verified for offline use.
“جاهز دون إنترنت” means the active version is complete; an incomplete installation
or cleared cache offers Retry. Keep the first visit open until it is ready. A
downloaded folder instead reports that it is running locally. Each file's bytes are
hashed when it is cached; later visits only confirm that every verified file is
still there, so slow disks are not re-read on every visit. Retry hashes them again.

When a newer complete version is cached, tabs on the games list reload into it automatically; running or paused games and game menus keep
their session uninterrupted, then reload automatically as soon as the player returns to
the games list. Before reloading, the controller verifies cache completeness again and
defers if a game opened during that check. It also works offline. The first installation
never triggers an update reload. A game-only update includes the changed game and the
portal's new build identity.

A game is never reloaded by itself. Between rounds (after a round ends, on the game's own
menus, or in a game that has no rounds) the game bar under it shows a yellow
«✨ نسخة جديدة! اضغط للتحديث 🔄» button; it hides again as soon as a round starts. A tap
reloads the page, which opens the same game again in the new version. Games tell the
portal when a round starts and ends through `Kit.stats.round` / `Kit.stats.end`.

Lab PCs often keep one tab open all day, and a cache between the school and the site can
keep handing out an old `sw.js`. So while the portal is visible it asks for the newest
version every 10 minutes (and on focus, at most every 2): the offline worker fetches the
site's own `version.json`, written by the build, past every cache. When it differs from
the PC's version the browser checks `sw.js`; if that still brings nothing new, the worker
is fetched again at `sw.js?v=<version>`, an address no cache can hold yet, and the PC keeps
that address. Nothing is sent, and no other server is asked.

See [Performance evidence and measurement](docs/PERFORMANCE.md) for retained/reverted
experiments, exact byte costs, reproducible measurement commands and timing limits.

Critter Mart shows a persistent warning if saving is blocked or
storage is full. Retry keeps the current session and clears the warning only after
the pending data is saved. Block World's final celebration survives a reload until
the player acknowledges it.

### Sound

The portal and all game editions use a single collection of short OpenAI Sound
recordings. The 🔊 button mutes them everywhere. There is no music, including on
menus and result screens. The cache and downloadable ZIP include the effects,
so playing never needs a sound service or an API key.

Run `node --test tools/tests/juice.test.mjs tools/tests/zero-bgm.test.mjs`
to check the mixer, action sounds and silence on title and pause screens.

Everything the home page shows comes from **`js/catalog.js`**:

- **Hide a game:** add `hidden: true` to its entry.
- **Feature a game** first in the catalog: set `hot: <rank>` (1 leads) or `hot: true`.
- **Rename the site:** change `name` in `window.SITE` (currently "ألعاب الفسحة").

## For developers

### The 3D editions

Each `games/<slug>/arcade.js` defines a title and builds a new round. The round
handles input, steps at 60 Hz and draws through the perspective camera in
`shared/scene.js`. The geometry, character rigs and scenery are in `shared/toys.js`.
`shared/arcade.js` manages the menu, HUD, pause, results and storage. Only the
overlay and controls use Canvas 2D and HTML. Load `track.js`, `arena.js`,
`rally.js` or `football.js` for games with shared movement or ball physics.

Run `npm run check` for the current catalog and `SG_CLASSIC=1 npm run check`
for the earlier editions. Both entry points ship in the offline ZIP. The 3D
editions use the separate `arcade` storage key under each game's namespace.

```
index.html, css/, js/     the portal (plain HTML/CSS/JS, no build step)
js/catalog.js             list of games, categories and site name
js/offline.js             the fast build's offline cache controller (footer status, update prompt)
js/telemetry.js           the only network sender: anonymous play statistics to the school's server (off without an address)
games/<slug>/             one folder per game (index.html + thumb.svg + its own files)
shared/kit.js             tiny helper library all games use (sound, saving, input, scaling, lifecycle,
                          difficulty control Kit.dda, play statistics Kit.stats and Kit.track)
shared/foley.js           cached OpenAI Sound recordings and game profiles
shared/juice.js           one-shot mixer (Kit.juice in games, Juice in the portal)
shared/artkit.js          2D cartoon drawing kit (Kit.art; kept as one shared file in the fast build)
shared/webgl.js           school-PC WebGL guardrails for 3D games (Kit.webgl; kept as one shared file in the fast build)
shared/game.css           shared game page styles + the Fredoka font
lib/three/                three.js r159 (MIT) for the 3D games
docs/ARCHITECTURE.md      the platform contract: runtime, Kit, the portal, sound, difficulty
docs/GAME_SPEC.md         the rules every game follows
docs/PERFORMANCE.md       size limits per game, slow-disk rules and how the fast build is measured
docs/TELEMETRY.md         the anonymous play statistics: when they are sent, the exact fields, turning them on or off
tools/playtest.mjs        headless Chromium playtest harness (Playwright)
tools/build.mjs           builds the fast version, shared bundles, offline cache and offline ZIP
```

Use Node.js 22 or newer (the CI workflow uses Node 22), then install the pinned
development tools and Chromium once:

```
npm ci
npm run browsers:install          # downloads Playwright's Chromium
# Linux machines missing browser libraries: npx playwright install --with-deps --no-shell chromium
```

Preview locally over HTTP with any static server, for example `python3 -m http.server 8000`.
Test a game automatically with `node tools/playtest.mjs <slug>`. Failed browser actions,
evaluations, page errors, or missing assets return a nonzero exit status.
If Chromium is already installed, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its absolute
executable path instead of downloading another browser (for example `/usr/bin/chromium`).
`PLAYWRIGHT_EXECUTABLE_PATH` is also supported. Tests use the full Chromium browser in
headless mode through the shared launcher; the install command includes that browser.

Performance and the fast build:

```
npm test                        # deterministic bug regressions and browser checks
npm run test:unit                # the regression files under tools/tests/
npm run test:shared              # source-independent rules, build safety and tool fixtures
npm run test:browser             # gameplay and portal checks for the selected SG_ROOT
npm run test:tooling             # test server, playtest report, sharding, browser-reuse and classroom-nav checks
npm run test:scenarios           # prove inert Start/Pause buttons or input fail the gameplay checks
npm run test:classroom           # downloaded folder, Arabic/spaced paths, denied storage
npm run test:regressions         # additional gameplay and portal keyboard checks
npm run check                   # smoke-test all source games
npm run build                   # fast build into _site/ (the Pages artifact, with the offline ZIP)
npm run perf:assets              # enforce raw-byte page, font, library and offline-cache budgets
SG_ROOT=_site npm run test:browser # run gameplay/portal regressions against optimized games
SG_ROOT=_site npm run check      # smoke-test all optimized games
npm run test:offline             # cache installation, offline games, updates, and kill switch
npm run test:board-games         # local turns, computer opponents, rematches and controls
SG_ROOT=_site npm run test:board-games # same flows in the single-file fast build
node tools/perf.mjs [slug]       # files, load/script time, stutters, memory, saves per page
```

The offline tests use disposable working copies, so their simulated updates leave the
checkout and existing `_site/` output intact. The browser regression suite uses isolated
profiles and test saves; it does not overwrite your normal browser progress.
Smoke runs keep per-game screenshots and a `report.json` in a separate temporary directory.
Failures print diagnostics immediately, including the browser action that failed.
Set `SG_ARTIFACT_DIR` to retain smoke screenshots, failure DOM and the summary at a
known path. CI uploads source/built diagnostics even on failure. Every catalog game
has a scenario in `tools/game-scenarios.mjs` that starts it through visible controls,
checks meaningful input, verifies pause, and restarts a round or resumes a persistent
world. The Windows Edge job checks the downloaded source and the offline ZIP of the
fast build, unzipped with PowerShell, including denied browser storage, and must pass
before deployment.

For real hardware measurements, run on the school's weakest supported Windows PC:

```
npm run perf -- --native-gpu --headed --seconds 30 rail-rush splat-strike --json report.json
```

This mode records the actual renderer, cold/warm browser startup and frame/memory
measurements during active gameplay. Use repeated runs on the same hardware to set
budgets; headless software-renderer CI timings are not school-PC performance claims.
The headed run must retain focus while measuring because games now pause on blur.

CI runs source rules and level verifiers, asset-optimizer/budget tests, build-safety checks,
offline controller/worker unit checks and harness fixtures once. It runs gameplay, portal, smoke and board-game browser checks
against both source and the optimized build, then checks offline installation and updates.
`npm test` still runs the complete regression set for the selected root. The suite selector
discovers every `tools/tests/*.test.mjs` file; new tests default to both source/build passes.
Only tests explicitly listed as source-independent in `tools/test-suite.mjs` run once.
The shared suite includes browser-based harness fixtures, so it also needs Chromium.
`test:browser` passes `--browser-only` to the extra gameplay regression runner because
its source engine checks already run in the shared suite. Running `test:regressions`
directly still covers both its source engine and browser checks; `--unit-only` remains
available for its source engine checks without a browser.

`node tools/audio-probe.mjs <slug>` records game sound. Custom `--actions` files or
`--actions-json` lists support `wait`, `click`, `move`, `press`, `hold`, `drag`, `eval`
and nested `repeat`/`do`, using the playtest action format. `hold` accepts `ms`, while
`move` and `drag` accept `steps`. Other playtest actions (such as `clickSel`, `holdMany`,
`assert`, `shot` and `reload`) are rejected before the browser opens, including inside
repeat blocks. Invalid values and unknown action fields also fail with a nonzero status.

The builder accepts new or empty output directories and recognized generated builds.
It refuses source directories, Git metadata, symlinks, tracked files, and unrelated files
added to an output directory. Custom output uses `node tools/build.mjs --out <directory>`.
Builds are staged before replacement, so a failed build preserves the previous output.
The generated ownership marker and the offline ZIP are excluded from the offline cache.
The ZIP (`tools/lib/zip.mjs`, no library) holds every other built file except `.nojekyll`
inside one `school-games/` folder, with fixed dates, so unchanged builds give the same bytes.

Regression tests cover storage exhaustion and failed-save recovery, inventory conservation
across reloads, pending completion screens, actual browser Back cache restoration, native
keyboard controls, and game rules. Additive save fields remain compatible with older saves.

If you add or remove games or cached assets, regenerate the committed emergency switch
so its legacy-cache cleanup knows the current file paths:

```
node tools/build.mjs --out .work/kill-switch --kill-sw
cp .work/kill-switch/sw.js sw.js
```

Level-specific verifiers live beside their games. Block Burst's verifier exits nonzero for
unsolved levels, and its default check also fails its statistical balance thresholds. On
every change CI runs the Sneaky Levels, Skybound Golf and Cake Guards verifiers, and Block
Burst on one level (`tools/tests/level-verifiers.test.mjs`). Block Burst's full balance check (about 4
minutes) runs on every push to `main`, and on pull requests that change `games/block-burst/`
or the workflow:

```
node games/block-burst/verify-levels.js
node games/cake-guards/verify.js
node games/block-burst/verify-levels.js --report-balance
```

The last command reports balance thresholds as warnings while still failing invalid boards
and levels with no successful smart-bot runs. All current levels pass the default check;
report mode is useful while changing levels, to see every threshold without treating a
warning as proof that a level is impossible.

Block Burst's policies now have independent seeded randomness, and search clones
preserve the simulated random state. Use `--json` for failed seeds and remaining
goals; replay one noisy-policy attempt with:

```
ONLY=20 node games/block-burst/verify-levels.js 1 --bot=kid --seed=19007 --report-balance --json
```

The `kid` label is a noisy simulation policy, not a measurement of children. See
[`docs/BLOCK_BURST_BALANCE.md`](docs/BLOCK_BURST_BALANCE.md) for changes, samples and
independent holdouts. Actual student playtests remain necessary for difficulty feel.

## Credits and licenses

- Games, art, sounds and site: original work made for this project.
- [three.js](https://threejs.org) r159, MIT license (`lib/three/LICENSE`).
- Fredoka font (Latin) and Baloo Bhaijaan 2 font (Arabic), SIL Open Font License
  (`shared/fonts/LICENSE-*.txt`).
