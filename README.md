# Cross Country Riding

A horse racing game for phones, played in the browser. Pick a breed and a coat, then race over a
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

- **Solo:** press Solo, pick your horse and the course (type, length, obstacles, curves, hills),
  then Start. Each Start makes a new random course. Its course number shows on the results: type
  it into **Course number** to ride that same course again, or share it with a friend.
- **Online:** enter your name and press Play online. The host picks the course settings and presses
  Play, and everyone races at the same time on the same course.
- **Paces:** the horse starts standing still and goes halt, walk, trot, canter, gallop. It keeps
  its pace until you change it.
- **Controls:** pace on your left thumb: the up arrow names the next pace (say ▲ GALLOP) and the
  down arrow the one below, with your current pace in between. At a gallop there's no up arrow, and
  standing still no down arrow. Steering and **Jump** are on your right thumb, so you can hold a pace
  and jump together. On a keyboard: Up/W (or Shift) faster, Down/S slower, Left/Right or A/D to
  steer, Space to jump. The slower the pace, the tighter the horse turns.
- **Other horses (online):** horses are solid, so you can't ride through each other: bump them
  out of the way or go round. Press **Kick** (K or E on a keyboard) when another
  horse is close to kick it: it gets knocked aside, slowed and stumbles for a moment. You can kick
  about once a second. Kicks never cost time, only speed.
- **Stamina:** only galloping uses it (more uphill), and slowly: a full gallop lasts about half a
  minute. You can canter all the way round. Cantering, trotting and walking bring it back (the
  slower, the quicker). At 0% the horse can only trot until it recovers to 30%.
- **Fences are solid:** you can't run through one. Come to a fence too slowly (slower than a
  canter), or don't jump in time, and the horse refuses: it stops (+4 s), then circles back by
  itself and brings you round to the fence again at a canter. Then it's yours: jump!
- **Animals and getting thrown (cross country):** packs of wolves lie in the grass beside the
  lane. Come near and they chase you: they're faster than a canter but slower than a gallop. A bite
  slows you and makes the horse stumble; two bites close together throw you off. Thrown, you lie on
  the ground a moment and start again, standing, from the last checkpoint (yellow posts each side of
  the lane, every 250 m). There's no penalty: the time you lose is the penalty. An animal coming for
  you can spook the horse: it shies to one side and bolts at a canter for a moment, and won't jump.
  **Kick** (shown whenever there's something to kick) drives off a wolf that's close.
- **Route choices (cross country):** at some fences a white rope on the ground runs out to a
  second, smaller log well off to the side. The direct fence on the lane is quicker but narrow and
  taller (best taken at a gallop); the long way round is an easy log but costs a couple of seconds.
  Jump either one. Passing between them or outside both is a missed fence.
- **Cross-country field:** trees, rocks, flag posts and the crowd at the finish are solid: you
  slide round them, and running into one at speed makes the horse stumble. Bushes are soft but
  slow you to a trot. A big jump clears a low rock.
- **Penalties:** a refusal adds 4 s. Knocking a fence (jumping too low) or landing in a ditch costs
  no time, just a stumble. Missing a cross-country fence (passing outside its flags) adds 10 s.
  The fastest total time wins.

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

3. On this computer, open http://localhost:8080, enter your name and press Play online. The QR code
   in the lobby now uses the online address, so anyone can join from anywhere. Send them the link.
   People on your Wi-Fi can use it too.

4. When you're done, press Ctrl+C in both windows. The address stops working as soon as the tunnel
   stops.

Every time you start `cloudflared` this way you get a new random address, so repeat steps 1 and 2.

**What people online can do:** join and race. Only a player on this computer or its Wi-Fi can be
the host (choose the course, start or cancel a race), so always join from this computer first. If
only online players are in the lobby, they see "Waiting for a host".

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

**Play:** open the address on any phone or computer, enter your name and press Play online. The
first player in the lobby is the host, and the QR code in the lobby uses the online address. If
the host won't start or keeps cancelling races, the other players can press **Vote for a new
host** (on the lobby screen or in the race menu). Votes are counted per network, so several phones
on one Wi-Fi have one vote, and people on the host's own Wi-Fi can't vote (they can just ask).
When more than half of the other networks vote, the next player in the lobby becomes host. At
most 8 riders can join from one network.

If the log says "No Cf-Connecting-Ip header" when the first player connects, Render isn't telling
the game which network each player is on. Everything still works, but each connection then counts
as its own network: one person with several tabs gets several votes (including the host's own
other tabs), and the per-network limits don't apply. Only the overall limits of 16 riders and 64
connections do, so someone determined could fill all 64 and keep others out.

Everyone who opens the address shares one lobby, which holds up to 16 riders. Every push to
`main` redeploys it (a race running at that moment is lost, as with a restart), and the free plan
going to sleep also ends it.

## Credits

Horse model: CC0, the sample rig from [afk.ai](https://afk.ai/auto-rig/quadruped). Everything else
(scenery, textures, fences) is made in code.
