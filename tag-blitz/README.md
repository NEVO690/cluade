# TAG BLITZ (Roblox)

Hot-potato tag with ability timing, in the spirit of arena "deflect" games.
One player carries the **curse**. Tag someone to pass it on. When the fuse
runs out the carrier explodes; last one standing wins. Every pass makes the
carrier faster.

- **Q** – equipped ability (Dash, Blink, Aegis, Frost Nova, Phantom, Sky Leap)
- **F** – Deflect: press just before you get tagged to stun and knock back the tagger
- Coins for surviving, deflecting and winning; spend them in the **ABILITIES** shop
- 3 maps built from code (Neon Arena, Sky Temple, Frost Yard) plus a lobby
- Bots fill the round, so it is playable alone in Studio

## Open it

Open `TagBlitz.rbxlx` in Roblox Studio and press **Play**. To keep it, use
*File → Publish to Roblox*. Saving coins needs *Game Settings → Security →
Enable Studio Access to API Services* (the game runs without it).

## Edit it

Everything tunable (timers, speeds, prices, sound and image ids) is in
`src/shared/Config.luau`. Rebuild the place with [Rojo](https://rojo.space):

```bash
rojo build default.project.json -o TagBlitz.rbxlx
```

## Assets

The logo and the Dash/Blink icons were generated with ForgeGUI and uploaded
to Roblox. The other icons are glyphs and the sounds are Roblox built-ins;
swap in your own ids in `Config.Images`, `Config.Sounds` and `Config.Music`.
