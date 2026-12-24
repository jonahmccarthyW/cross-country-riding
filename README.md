# Cross Country Riding

A horse racing game for phones, played in the browser. Pick a breed and a coat, dress your rider, then race over a
steeplechase track or a hilly cross-country course. Race solo, or against friends where everyone
rides on their own phone and sees the others racing alongside.

Made with TypeScript, Vite, React Three Fiber (Three.js), and a small Node WebSocket server.

## Run it

You need Node.js 22 or newer.

```
npm install
npm start
```

`npm start` builds the game and serves it on port 8080. It prints the addresses to open:

- On this computer: http://localhost:8080
- Phones on the same Wi-Fi: the `http://192.168.x.x:8080` address it shows, or scan the QR code in
  the lobby.

If Windows asks, allow Node.js on private networks. Use the addresses it prints: opening the game
by another name for this computer (such as its network name, or a VPN address) shows the page, but
the game connection is refused.

**Develop:** run `npm run server` in one window and `npm run dev` in another. Vite (port 5173)
forwards the game connection to the server.

## How to play

- **Ride solo:** pick your horse and rider, the course (type, where, sky), then Start. Length,
  obstacles, curves, hills and course number are under **More options**. Each Start makes a new random
  course. Its course number shows on the results: type it in to ride that same course again, or share
  it with a friend.
- **Daily course:** two races a day, **Short** (600 m) and **Medium** (1200 m), the same for everyone
  (they change at midnight UTC). Your best ride in each goes on its own leaderboard under your name.
  The server keeps the boards in
  `server/data/daily.json`; on Render's free plan that file is lost when the server sleeps or
  redeploys, and each player's best is sent again the next time they open the daily course. Times come
  from the players' own games, so only impossible ones are refused.
- **Joust:** a tournament against four computer knights, each better than the last, in full plate armour.
  A bout is three passes. Hit the helm for 3, the shield for 2 or the body for 1, but only if your lance
  breaks, so ride fast. Knocking the other knight off wins the bout at once.
  - **Spur** as the ring closes on the button to go faster; off the beat it does little but make your lance shake.
  - **Aim** with the stick (or arrow keys / WASD): the red dot on the target is your lance's point.
  - **Brace** (once a pass) just before you meet, or you may be knocked off. Keys: Space spurs, B or Shift braces.
  - **Joust a friend:** tap Joust, then Play a friend, and send them the room code. They join the same way as
    for a race. Each player's own game rides their knight; the server judges the blows (`server/joust.ts`).
- **On a computer** each button shows the key that does the same.
- **Sky:** day, sunset, night, rain or fog. It only changes how a ride looks and sounds.
- **Online:** enter your name and press **Host a race**. You're straight in your own lobby, as the
  host and a rider. It shows a 5-letter **room code** and a QR code. Friends scan the QR code (or
  open its link), or type the code on the menu and press **Join**. The host picks the course
  settings and presses Play, and everyone in the room races at the same time on the same course.
  The host can remove a rider from the lobby list or the race menu (they can rejoin with the code).
  Several races can run on one server at once, each in its own room.
- **Horse and rider:** pick one of the 20 breeds and a ready-made rider from the menus, and
  tap a dot for your horse's colour. They only look different:
  every horse rides the same. Your choice is saved on your phone, and online everyone sees it.
- **Paces:** the horse starts standing still and goes halt, walk, trot, canter, gallop. It keeps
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
  out of the way or go round. Press **Kick** (K or E on a keyboard) when another
  horse is close to kick it: it gets knocked aside, slowed and stumbles for a moment. You can kick
  about once a second. Kicks never cost time, only speed.
- **Getting off:** at a walk or standing still, press **Get off** (F or M on a keyboard). The horse
  waits where you left it and gets its breath back. On foot you stand, walk or run (the pace
  buttons), steer the same way, and **Jump** hops logs and other small fences; hedges, tables and
  other big fences block you. Walking past a fence outside its flags still costs 10 s. Wolves,
  coyotes, bears and crocodiles still come for you, and if one gets you, you're back on your horse at
  the last checkpoint. Go up to your horse and press **Get on**.
- **Riding double (online):** on foot, go up to another rider whose horse is walking or standing and
  press **Ride with** (their name shows on the button). You climb on behind them: they steer and set
  the pace, and you can still kick. Their horse carries two, so it's a little slower and tires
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
    and never throw you.
  - **Bears** forage near the lane, often by the quick route of a route choice. Get within 15 m and
    one rears up, then charges: if it reaches you, you're thrown. Bears are solid and can't be
    kicked away: give them room.
  - **Bulls** graze out in the meadows. Get within 13 m and one paws the ground, then charges like a bear,
    but slower and turning wider.
  - **Crocodiles** swim in ponds, water jumps and rivers with their backs showing and a wake behind
    them. One turns to watch you from 24 m off. Go in the water near it and it hisses for a moment,
    then lunges in a straight line: get out of its way, or jump it. The first bite slows you; a
    second one straight after throws you.
  - **Rattlesnakes** lie on the lane and rattle as you come near. Ride too close to one and the horse
    rears and stops for a second.
  - The **crowd** at the finish cheers you in, and gets out of your way if you ride at it.
  - A **spooked** horse shies to one side and bolts at a canter for a moment, and won't jump.
  - **Kick** (shown whenever there's something to kick) drives off a wolf, coyote or herd animal that's
    close.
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

The same site has a separate two-player game of mancala: put `/mancala` after the address (for
example http://localhost:8080/mancala). Play on one phone, or make an online game and send the other
player its 5-letter code or link.

Touch a pit to see where its last stone lands, slide to compare others, and let go to play (with a mouse:
point, then click). A last stone in your own store gives you another turn. One in an empty pit on your side takes
that stone and the ones opposite. Anywhere else the turn ends. When one side is empty, the other
player keeps the stones left on theirs, and most stones wins. If you drop out of an online game you
have two minutes to come back to it in the same browser tab.

## Play online (Cloudflare Tunnel)

To play with people who aren't on your Wi-Fi, a free Cloudflare Tunnel gives the game a public
`https://` address. It needs no Cloudflare account and no router changes.

**Install cloudflared (once):**

```
winget install --id Cloudflare.cloudflared
```

Then open a new PowerShell window so the `cloudflared` command is found.

**Host a game online.** You need two windows.

1. **Window 1, start the tunnel:**

   ```
   cloudflared tunnel --url http://localhost:8080
   ```

   After a few seconds it prints an address like `https://some-random-words.trycloudflare.com`.
   Copy it.

2. **Window 2, start the game with that address**, from the project folder:

   ```
   npm start -- --public-url=https://some-random-words.trycloudflare.com
   ```

3. On this computer, open http://localhost:8080, enter your name and press **Host a race**. The
   QR code in the lobby now uses the online address, so anyone can join from anywhere. Send them
   the link, or the room code. People on your Wi-Fi can use it too.

4. When you're done, press Ctrl+C in both windows. The address stops working as soon as the tunnel
   stops.

Every time you start `cloudflared` this way you get a new random address, so repeat steps 1 and 2.

**What people online can do:** join a room and race. Only this computer or its Wi-Fi can make a
room and host it (choose the course, start or cancel a race). If the host leaves and only online
players are left, they see "Waiting for a host".

## Host it on Render (always online)

Render runs the game on its own server, so people can play while your computer is off. The free
plan sleeps after about 15 minutes with nobody on it; the next visit wakes it in under a minute.

**Set up (once):**

1. Sign up at render.com with your GitHub account.
2. New > Web Service, pick the cross-country-riding repo.
3. Settings: Language **Node**, Branch **main**, Build command `npm ci --include=dev && npm run build`,
   Start command `npm run server`, Instance type **Free**. No environment variables are needed.
   Create it.
4. When the log says "Cross Country Riding is running online", the address at the top of the page
   (like `https://cross-country-riding.onrender.com`) is live.

**Play:** open the address on any phone or computer, enter your name and press **Host a race**,
then share the room code or QR code (it uses the online address). Anyone can make a room. If the
host leaves, the next player in the room hosts. If the host won't start or keeps cancelling races, the other players can press **Vote for a new
host** (on the lobby screen or in the race menu). Votes are counted per network, so several phones
on one Wi-Fi have one vote, and people on the host's own Wi-Fi can't vote (they can just ask).
When more than half of the other networks vote, the next player in the room becomes host. At
most 8 riders can join a room from one network, and one network can have 3 rooms open.

If the log says "No Cf-Connecting-Ip header" when the first player connects, Render isn't telling
the game which network each player is on. Everything still works, but each connection then counts
as its own network: one person with several tabs gets several votes (including the host's own
other tabs), and the per-network limits don't apply. Only the overall limits (16 riders a room,
100 rooms, 200 connections) do, so someone determined could fill the server and keep others out.

A room holds up to 16 riders and closes when the last one leaves. Every push to `main` redeploys it (a race running at that moment is lost, as with a restart), and the free plan
going to sleep also ends it.

## Credits

- Horse: CC0, the sample rig from [afk.ai](https://afk.ai/auto-rig/quadruped).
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

Everything else (water, fences, riders, the grandstand) is made in code.
