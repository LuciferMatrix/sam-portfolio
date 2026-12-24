# SAM Portfolio

Interactive 3D portfolio featuring a Three.js torii-gate water walkthrough, Lenis + GSAP scroll choreography, cursor-reactive lighting, interactive 3D cubes, and live Discord presence powered by Lanyard.

## Run Locally

```powershell
npm start
```

Open `http://127.0.0.1:3000`. Override the port with `$env:PORT=8080; npm start`.

## Deploy on Vercel

1. Import this repository at https://vercel.com/new.
2. Leave Framework Preset as **Other** (no build command needed).
3. Click **Deploy**.

`/presence` automatically rewrites to `api/presence.js` (Lanyard live status → `japi.rest` public profile → `presence.json` fallback).

## Configuration

- Set `DISCORD_USER_ID` as an environment variable on Vercel or locally to track a different Discord account (default: `1370961679206318094`).
- For live online/idle/DnD status, games, custom status, and Spotify, join https://discord.gg/lanyard.
