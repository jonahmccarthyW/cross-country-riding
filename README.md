# Cross Country Riding

A horse racing game for phones, played in the browser. Pick a breed, a coat and a rider, then race over a
steeplechase track or a hilly cross-country course. Race solo, or against friends where everyone
rides on their own phone and sees the others racing alongside.

Made with TypeScript, Vite, React Three Fiber (Three.js), and a small Node WebSocket server.

## Run it

You need Node.js 24.

```
npm install
npm start
```

`npm start` builds the game and serves it at http://localhost:8080, on this computer only. To play with
friends, use the online address (see below).

**Test:** `npm test` has computer riders play every stage of Ride Together with 2, 4 and 8 of them. Clumsy ones play too: how hard it all is is set at the top of `server/coop/fight.ts`.

**Develop:** run `npm run server` in one window and `npm run dev` in another. Vite (port 5173)
forwards the game connection to the server.

**Look over the models:** with `npm run dev` going, open `/sheet.html`: every horse, rider, outfit, weapon,
animal, soldier, knight, fence and building from four sides, against a scale and the size of the real thing. Look there after changing one.

**Add a model:** put it in `public/models/animals`, shrunk first with [gltfpack](https://meshoptimizer.org/gltf/)
(not part of the project; the game can already read what it makes). `-kv` matters: without it some scenery turns black.

```
npx gltfpack@1.3.0 -i in.glb -o out.glb -cc -kn -km -kv -vpf -vtf -vc 16
```

**Add to Ride Together:** a mission is a list of stages in `shared/coop.ts`. Each kind of enemy is a file in
`server/coop/mobs`, each kind of job a file in `server/coop/goals`; each folder's `index.ts` says what else to add.

## How to play

- **Ride solo:** pick your horse and rider, the course (type, where, sky), then Start. Length,
  obstacles, curves, hills and course number are under **More options**. Each Start makes a new random
  course. Its course number shows on the results: type it in to ride that same course again, or share
  it with a friend.
- **Daily course:** two races a day, **Short** (600 m) and **Medium** (1200 m), the same for everyone
  (they change at midnight UTC). Your best ride in each goes on its own leaderboard under your name.
  The server keeps the boards in
  `server/data/daily.json` (or in the folder `DATA_DIR` names). Each player's
  best is sent again the next time they open the daily course. Times come from the players' own games, so
  only impossible ones are refused.
- **Joust:** a tournament against four computer knights, each better than the last, in full plate armour.
  A bout is three passes. Hit the helm for 3, the shield for 2 or the body for 1, but only if your lance
  breaks, so ride fast. Knocking the other knight off wins the bout at once.
  - **Spur** as the ring closes on the button to go faster; off the beat it does little but make your lance shake.
  - **Aim** with the stick (or arrow keys / WASD): the red dot on the target is your lance's point.
  - **Brace** (once a pass) just before you meet, or you may be knocked off. Keys: Space spurs, B or Shift braces.
  - **Joust a friend:** tap Joust, then Play a friend, and send them the room code. They join the same way as
    for a race. Each player's own game rides their knight; the server judges the blows (`server/joust.ts`).
- **Ride Together:** missions for 2 to 8 friends, each of five stages of a minute or two. Nobody can do one alone.
  The host picks the mission in the lobby, and taps the stage to start at. Friends can leave, and jump in from
  the lobby, at any time: how many enemies there are and how tough they are follows how many of you are riding. Every stage starts and ends with a ride together over some fences, with what
  to do shown on the way. Lose a stage and it's a bit easier the next time.
  - **The Wild Ride**
    - **The Pack:** beat the wolves. A pinned rider is only freed by a friend hitting the wolf.
    - **The Gate:** hit the winch on each side to wind it up.
    - **The Wagon:** one pulls it and can't fight; the others keep the crocodiles off.
    - **The Cliff:** a bull can only be hurt while someone holds it.
    - **The Great Bear:** its front can't be hurt. One draws it, the others get behind.
  - **The Siege**
    - **The Raid:** keep torches off three houses at once. Lose two and it's over.
    - **The Catapults:** rope one and drag it till it falls apart, while friends guard you. Rocks land where you bunch
      together.
    - **The Ram:** it only rolls while one of you is beside it; the others clear its road.
    - **The Two Champions:** nothing hurts them near each other. Lead them apart.
    - **The Black Knight:** dodge his charge and hit him while he's dazed. When he shields, smash both banners together.
  - Tap the weapon button for a quick hit, or hold it and let go as the ring closes for a big one. Ride beside
    a friend who's down to get them up. If everyone's down, only that stage starts again.
  - **Weapons:** the sword is fast and hits all round, the lance runs through a line and breaks shields, the magic
    book hits a group from afar, the lasso holds one still for friends to hit twice as hard, the war hammer is slow but
    throws them all back, and the bow shoots the furthest.
  - **Arrows** at the edge of the screen point to friends and to the job. A friend who's pinned or down turns theirs
    red, with an alarm.
- **Outfits:** Rider, Knight, Wizard or Cowboy, under **Change**, then Outfit. Looks only.
- **On a computer** each button shows the key that does the same.
- **Sky:** day, sunset, night, rain or fog. It only changes how a ride looks and sounds.
- **Online:** enter your name and press **Host a race**. You're straight in your own lobby, as the
  host and a rider. It shows a 4-digit **room code** and a QR code. Friends scan the QR code (or
  open its link), or type the code on the menu and press **Join**. The host picks the course
  settings and presses Play, and everyone in the room races at the same time on the same course.
  The host can remove a rider from the lobby list or the race menu (they can rejoin with the code).
  Several races can run on one server at once, each in its own room.
- **Horse and rider:** press **Change** to pick one of the 21 breeds, 27 coats and 6 riders from
  their pictures. They only look different:
  every horse rides the same. Your choice is saved on your phone, and online everyone sees it.
- **Paces:** halt, walk, trot, canter, gallop. The horse stands at the start and is off at a gallop on GO. It keeps
  its pace until you change it.
- **Controls:** pace on your left thumb: the up arrow names the next pace (say ▲ GALLOP) and the
  down arrow the one below, with your current pace in between. At a gallop there's no up arrow, and
  standing still no down arrow. Steering and **Jump** are on your right thumb, so you can hold a pace
  and jump together. On a keyboard: Up/W (or Shift) faster, Down/S slower, Left/Right or A/D to
  steer, Space to jump. The slower the pace, the tighter the horse turns.
- **Timing a jump:** be at the top of your jump right over the fence. **Perfect** always clears it, and
  you land running: faster for 2 seconds, with a little stamina back. **Good** is a normal jump. **Too
  early** or **too late** stumbles on landing, if you clear the fence at all. The faster you go, the
  further from the fence you take off: about 4 m at a canter, 6 m at a gallop.
- **Other horses (online):** horses are solid, so you can't ride through each other: bump them
  out of the way or go round. Your horse **kicks** by itself at one
  that's close, once every 5 seconds: it gets knocked aside, slowed and stumbles for a moment. Kicks
  never cost time, only speed.
- **Getting off:** at a walk or standing still, press **Get off** (F or M on a keyboard). The horse
  waits where you left it and gets its breath back. On foot you stand, walk or run (the pace
  buttons), steer the same way, and **Jump** hops logs and other small fences; hedges, tables and
  other big fences block you. Walking past a fence outside its flags still costs 10 s. Wolves,
  coyotes, bears and crocodiles still come for you, and if one gets you, you're back on your horse at
  the last checkpoint. Go up to your horse and press **Get on**.
- **Riding double (online):** on foot, go up to another rider whose horse is walking or standing and
  press **Ride with** (their name shows on the button). You climb on behind them: they steer and set
  the pace. Their horse carries two, so it's a little slower and tires
  faster. Missed fences don't count against you while you're riding double, and if they finish, you
  finish too, with your own time. Press **Get off** to drop down beside them. If they're thrown or
  get off, you're off too. Only one passenger per horse.
- **Stamina:** only galloping uses it (more uphill), and slowly: a full gallop lasts about half a
  minute. You can canter all the way round. Cantering, trotting and walking bring it back (the
  slower, the quicker). At 0% the horse can only trot until it recovers to 30%.
- **Fences are solid:** you can't run through one. Come to a fence too slowly (slower than a
  canter), or don't jump in time, and the horse refuses: it stops, then circles back by
  itself and brings you round to the fence again at a canter. Then it's yours: jump!
- **Where (cross country):** pick the biome. Each has its own ground, trees and dangers:

  | Biome | What's there |
  |---|---|
  | Meadow | open farmland, a few trees, barns and windmills; sheep, cows, deer, foxes, ducks |
  | Forest | thick woods each side of the lane; deer, stags, foxes, wild boar and wild horses, wolves and the odd bear |
  | Swamp | flat and wet: rivers right across the course, mud, reeds, dead trees; ducks, frogs, deer, stags, wild boar and crocodiles |
  | Mountain | a narrow track along a cliff edge, steep hills, big boulders; sheep, alpacas, donkeys, stags, foxes and bears |
  | Snow | snowy pines, icy patches; stags, foxes, huskies, wild horses and wolves |
  | Desert | sand, cacti and red rocks; stags, foxes, wild horses, donkeys, zebras, rattlesnakes and coyotes |

- **Getting thrown:** some animals can throw you off. You lie on the ground a moment and start
  again, standing, from the last checkpoint (yellow posts each side of the lane, every 250 m).
  There's no penalty: the time you lose is the penalty. Afterwards the animals near there leave you
  alone long enough to get past them.
- **Animals (cross country):** they graze, stroll, rest and look about, each in its own time, until
  something frightens them or you look like dinner.
  - **Deer, stags, sheep, cows, donkeys, alpacas, pigs, wild boar, wild horses, zebras, foxes, dogs and
    huskies** are harmless. They look up as you come near, then run, and
    the fright spreads through the herd. Now and then one bolts across the lane. All but foxes and
    dogs are solid: bump one and the horse spooks. They run from wolves, coyotes and bears too.
  - **Ducks** take off from the water as you come; **frogs** hop out of the way.
  - **Wolves** roam in packs beside the lane. Come near and they run alongside, then go in one after
    another: faster than a canter, slower than a gallop. A bite slows you and makes the horse stumble;
    two bites close together throw you off. **Coyotes** (desert) are the same but smaller and slower,
    and their bites do less harm.
  - **Bears** forage near the lane, often by the quick route of a route choice. Get within 15 m and
    one rears up, then charges: if it reaches you, you're thrown. Bears are solid and your
    horse can't kick them: give them room.
  - **Bulls** graze out in the meadows. Get within 13 m and one paws the ground, then charges like a bear,
    but slower and turning wider.
  - **Crocodiles** swim in ponds, water jumps and rivers with their backs showing and a wake behind
    them. One turns to watch you from 24 m off. Go in the water near it and it hisses for a moment,
    then lunges in a straight line: get out of its way, or jump it. The first bite slows you; a
    second one straight after throws you.
  - **Rattlesnakes** lie on the lane and rattle as you come near. Ride too close to one and the horse
    rears and stops for a second.
  - The **crowd** at the finish cheers you in, and gets out of your way if you ride at it.
  - **Health:** a wolf's or crocodile's bite, a sword or a fireball takes half, a coyote's bite a fifth. It comes
    back after 4 seconds without being hurt. At 0% you're thrown off; a bear, a bull or a cliff does that at once.
  - A **spooked** horse shies to one side and bolts at a canter for a moment, and won't jump.
  - Your horse **kicks** by itself, about once a second, and kills any animal or person that close. Not
    bears, bulls, crocodiles or snakes.
- **Ground (cross country):** on **ice** the horse turns badly, is slow to speed up or slow down,
  and can't change pace. **Mud** holds you below a gallop. **Rivers** are shallow but slow you
  down, and have no flags: you just ride through. On the mountain, one side of the field is a
  **cliff edge** with no rail: ride over it and you're thrown.
- **Route choices (cross country):** at some fences a white rope on the ground runs out to a
  second, smaller log well off to the side. The direct fence on the lane is quicker but narrow and
  taller (best taken at a gallop); the long way round is an easy log but costs a couple of seconds.
  Jump either one. Passing between them or outside both is a missed fence.
- **Cross-country field:** trees, rocks and flag posts are solid: you slide round them, and running into one at speed makes the horse stumble. Bushes and reeds are
  soft but slow you to a trot. A big jump clears a low rock.
- **Penalties:** a refusal adds none: turning round costs time enough. Knocking a fence (jumping too low) or landing in a ditch costs
  no time, just a stumble. Missing a cross-country fence (passing outside its flags) adds 10 s.
  The fastest total time wins.

## Mancala

The same server has a separate two-player game of mancala, at any address that starts with `mancala.`
(on your own computer, http://mancala.localhost:8080). Play on one phone, or make an online game and send the other
player its 4-digit code or link.

Touch a pit to see where its last stone lands, slide to compare others, and let go to play (with a mouse:
point, then click). A last stone in your own store gives you another turn. One in an empty pit on your side takes
that stone and the ones opposite. Anywhere else the turn ends. When one side is empty, the other
player keeps the stones left on theirs, and most stones wins. If you drop out of an online game you
have two minutes to come back to it in the same browser tab.

## Put it online

One Node process serves both games. It listens on `127.0.0.1` only, so it needs a web server in front
(such as Caddy) that sends both addresses, the horse game's and `mancala.`'s, to it.

- The server needs Node.js 24 too. Build on your own computer (`npm run build`), then copy `dist/`, `server/`, `shared/` and
  `package*.json` up and run `npm ci --omit=dev` there.
- Start it with `node server/server.ts` and `NODE_ENV=production`, `PORT`, and `DATA_DIR` (a folder it
  may write to, for the daily leaderboard).
- Put it behind Cloudflare, and let only Cloudflare connect to the web server: the game tells players'
  networks apart by the `Cf-Connecting-Ip` header.

**Play:** open the address on any phone or computer, enter your name and press **Host a race**,
then share the room code or QR code. Anyone can make a room. If the
host leaves, the next player in the room hosts. If the host won't start or keeps cancelling races, the other players can press **Vote for a new
host** (on the lobby screen or in the race menu). Votes are counted per network, so several phones
on one Wi-Fi have one vote, and people on the host's own Wi-Fi can't vote (they can just ask).
When more than half of the other networks vote, the next player in the room becomes host. At
most 8 riders can join a room from one network, and one network can have 3 rooms open.

If the log says "No Cf-Connecting-Ip header", players aren't coming through Cloudflare. Everything still
works, but each connection then counts as its own network, so only the overall limits (16 riders a room,
100 rooms, 200 connections) apply.

A room holds up to 16 riders and closes when the last one leaves. Restarting the server ends any race
running at that moment.

## Credits

- Horse: the body, hair and textures are based on ["Horse"](https://sketchfab.com/3d-models/horse-a6f860e43e364619bccb174a1ac7d0c9)
  by henrysteve973, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed; the skeleton and
  animations are the CC0 sample rig from [afk.ai](https://afk.ai/auto-rig/quadruped).
- Deer, stag, wolf, fox, cow, sheep, donkey, alpaca, pig, bull, wild horse, zebra, dog, husky, snake, frog, trees, plants, rocks, buildings and people:
  [Quaternius](https://poly.pizza/u/Quaternius) and other artists on [Poly Pizza](https://poly.pizza), CC0.
- [Alligator](https://poly.pizza/m/152velOiyX) by Google Data Arts Team,
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); recoloured and made smaller.
- [Bear](https://poly.pizza/m/kLLBpmcw0w) and [duck](https://poly.pizza/m/4plJcFXhim) by madtrollstudio,
  [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/); the bear was given moving legs, the duck
  recoloured.
- Ground, bark and board photos (`public/textures`): [ambientCG](https://ambientcg.com) and
  [Poly Haven](https://polyhaven.com), CC0, recoloured.
- Sounds: recordings from [Freesound](https://freesound.org) and
  [OpenGameArt](https://opengameart.org), all CC0.  The lance, armour and trumpet sounds are made in code.

Everything else (water, fences, riders, the crowd's clothes, the grandstand) is made in code.
