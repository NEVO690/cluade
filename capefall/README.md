# CAPEFALL — Heroes vs Villains (Roblox)

A team brawler for Roblox: **Team Heroes** fights **Team Villains** with an
original roster of 21 characters (11 heroes, 10 villains). Everything in the
game — characters, names, models, animations and VFX — is original to this project.

## Open it

- **Fastest:** open `Capefall.rbxl` in **Roblox Studio** (File → Open from File)
  and press **Play**. `Capefall.rbxlx` is the same place in XML form.
  The file only opens in Roblox Studio on a PC or Mac — it will not open in the
  Roblox player app, and the game only appears on Roblox after you
  *File → Publish to Roblox*.
- **With Rojo:** `rojo serve` in this folder and connect from the Studio plugin
  (or `rojo build -o Capefall.rbxlx` to rebuild the place file).

To save player data in Studio enable *Game Settings → Security → Enable Studio
Access to API Services* (without it the game still runs, data just isn't saved).

### If something goes wrong

- A red box at the bottom of the screen shows the first script error (client or
  server). The same text is in *View → Output*. Send that line and it can be fixed.
- Characters spawn the standard Roblox way on a spawn pad that is part of the
  place file, so there is always a character and a floor even if a script
  fails; the costume is applied on top. A broken round restarts the lobby.
- "Loading CAPEFALL..." stays on screen until the client has started; if the
  server script never starts the box says so after about 20 seconds.

## What is in the game

| Feature | Details |
| --- | --- |
| Teams | Heroes (blue) vs Villains (red), first to 25 knockouts or most after 4:00 |
| Lobby | Plaza with 3 crate stands, a collection kiosk and the map vote |
| Collection | `HEROES` / `VILLAINS` tabs, square cards, right column with the icon slot, stats, 5 ability rows and `EQUIP` |
| Starters | Volt Kid (hero) and Grimjack (villain) are owned from the start |
| Abilities | 5 slots: Punch `M1`, `Q`, `E`, `R`, Ultimate `G` (charges separately from damage dealt) |
| "Coming Soon" | Stonewall, Emberfist, Ironhowl, Riftwalker, Toxin, Scrapjaw and Voidmaw ship with fewer than 5 abilities; the empty slots show *Coming Soon* |
| Map vote | 3 random maps out of 5 are shown as square cards with a 3D preview every intermission; `X` closes the panel and the `MAPS` button re-opens it |
| AFK | `AFK` switch on the right with a timer counting up; while it is on you stay in the lobby and are not sent into rounds |
| Maps | Neon Rooftops, Frozen Harbor, Volcano Core, Sky Temple, Scrapyard |
| Crates | Street (250), Elite (900), Cosmic (3500) — duplicates refund coins |
| Bots | Fill each team up to 2 fighters so a round can be tested alone |

### Rarity ladder

`Common → Rare → Super Rare → Epic → Mythic → Season → Legendary → Chaos → Cosmo`

*Season* is in the ladder but not obtainable yet (`Available = false` in
`src/shared/Rarities.luau`) and shows as *Coming Soon* in the crate odds.
*Cosmo* is the rarest tier in the game.

## Skins (Roblox avatar style)

Every character is a classic blocky Roblox avatar: default face, blocky hair,
and a suit built from its own colours (collar, chest emblem, belt, gloves,
boots, stripes) plus accessories such as capes, horns, crowns and wings.

For real classic clothing, `skins/make_skins.py` generates a Shirt and Pants
template (585x559) for every character into `skins/out/`. Upload them to Roblox
and paste the ids into the `SKINS` table in `src/shared/Characters.luau`; the
game then puts that Shirt and Pants on the avatar.

## Things left for you to fill in

| What | Where |
| --- | --- |
| Shirt / Pants ids | `SKINS` table in `src/shared/Characters.luau` (optional) |
| Hero icons | `ICONS` table at the top of `src/shared/Characters.luau` (`VoltKid = "rbxassetid://..."`). Empty icons show a placeholder square with initials. |
| Map thumbnails | `Image = ""` per map in `src/shared/Maps.luau` |
| Animation ids | `Animations` in `src/shared/Config.luau` (0 = built-in procedural pose) |
| Balance / timers / prices | `src/shared/Config.luau`, `Crates.luau`, `Characters.luau` |

### Adding the remaining abilities later

Open `src/shared/Characters.luau` and add the missing slot to the kit, e.g.

```lua
Stonewall = {
    ...
    Ability2 = ab("AoE", "Quake", 9, { Damage = 20, Radius = 14, Stun = 1 }),
},
```

Ability kinds: `Melee`, `Projectile`, `Beam`, `Dash`, `AoE`, `Leap`, `Heal`, `Buff`.
Adding a new character = one entry in `src/shared/CharacterLooks.json` + one kit.

## Blender 5.3 assets

`blender/build_assets.py` generates every character and VFX mesh from the same
`CharacterLooks.json` the game uses:

```bash
blender --background --python blender/build_assets.py
```

(or `pip install "bpy==5.3.*"` and `python blender/build_assets.py`)

Output in `blender/out/`:

- `characters/<Id>.fbx` — rigged model with 10 animation takes: Idle, Run,
  Punch, Cast, Slam, Dash, Channel, Ultimate, Hit, Victory
- `characters/<Id>.blend` — the editable Blender scene
- `previews/<Id>.png` — rendered portrait (usable as a temporary icon)
- `vfx/*.fbx` + `vfx/vfx.blend` — Ring, Orb, Beam, Spikes, Slash, Bolt, Shield, Tornado

### Using the Blender assets in Roblox

The game runs without this step: it dresses a blocky R15 avatar in each
character's skin and draws VFX from parts and particles.

1. **Models:** *Avatar → Import 3D* the `.fbx`, make sure the model has a
   `Humanoid` and `HumanoidRootPart`, and put it in
   `ServerStorage.CharacterModels` named after the character id (`VoltKid`).
   The game then spawns that model instead of the default rig.
2. **Animations:** import the takes with the Animation Editor, publish them and
   paste the ids into `Config.Animations`.
3. **VFX:** import `vfx/*.fbx` as MeshParts into `ReplicatedStorage.Assets.VFX`
   keeping the names; `src/client/Fx.luau` picks them up automatically.

## Project layout

```
src/shared   Config, Rarities, Characters (+ CharacterLooks.json), Crates, Maps, Remotes
src/server   DataService, CharacterService, CombatService, WorldBuilder, RoundService
src/client   Hud, Collection, CrateShop, Fx, Ui
skins        make_skins.py and the generated clothing templates
blender      build_assets.py and its output
```

## Not verified

The Luau code is syntax-checked and the place file builds with Rojo, but it has
not been play-tested inside Roblox Studio from this environment — expect a
first round of tuning once you press Play.
