# Cross Country Racing

A horse racing game for phones, played in the browser. Pick a breed and a coat, then race over a
steeplechase track or a hilly cross-country course. Race solo, or against friends where everyone
rides on their own phone and sees the others as ghost horses.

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

If Windows asks, allow Node.js on private networks.

**Develop:** run `npm run server` in one window and `npm run dev` in another. Vite (port 5173)
forwards the game connection to the server.

## How to play

- **Solo:** press Solo, pick your horse and the course (type, length, obstacles, curves, hills),
  then Start.
- **Online:** enter your name and press Play online. The host picks the course settings and presses
  Play, and everyone races at the same time on the same course.
- **Controls:** steer with the arrows, Gallop and Ease set the pace, Jump jumps. On a keyboard, use
  the arrow keys or WASD, Shift to gallop and Space to jump.
- **Stamina:** galloping uses it up and cantering or easing off brings it back. At 0% the horse is
  out of stamina and can only go slowly until it recovers to 30%.
- **Penalties:** hitting a fence adds 4 s. Missing a cross-country fence (passing outside its
  flags) adds 20 s. The fastest total time wins.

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

## Credits

Horse model: CC0, the sample rig from [afk.ai](https://afk.ai/auto-rig/quadruped). Everything else
(scenery, textures, fences) is made in code.
