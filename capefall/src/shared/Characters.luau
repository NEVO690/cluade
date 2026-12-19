-- Character roster: looks come from CharacterLooks.json (shared with the
-- Blender asset script), gameplay kits are defined here.
--
-- Every character has 5 ability slots: Punch, Ability1, Ability2, Ability3, Ultimate.
-- A slot left out of a kit shows as "Coming Soon" in game (planned for a later update).
--
-- Icon: paste a decal id ("rbxassetid://123") per character in ICONS below.
local Looks = require(script.Parent.CharacterLooks)

local ICONS = {
	-- VoltKid = "rbxassetid://0000000",
}

-- Optional classic Roblox clothing per character. Upload the generated
-- templates from skins/ (see README) and paste the image ids here.
local SKINS = {
	-- VoltKid = { Shirt = "rbxassetid://0000000", Pants = "rbxassetid://0000000" },
}

local function ab(kind, name, cooldown, t)
	t = t or {}
	t.Kind = kind
	t.Name = name
	t.Cooldown = cooldown
	return t
end

local function punch(name, damage, extra)
	local t = extra or {}
	t.Damage = damage
	t.Range = t.Range or 7
	t.Knockback = t.Knockback or 10
	return ab("Melee", name, t.Cooldown or 0.45, t)
end

-- Ability kinds:
--   Melee      Damage, Range
--   Projectile Damage, Speed, Range, Radius, Count, Spread, Explode(radius), Pierce
--   Beam       Damage, Range, Radius
--   Dash       Damage, Range, Radius
--   AoE        Damage, Radius           (around the user)
--   Leap       Damage, Range, Radius    (jump to the aimed spot, then slam)
--   Heal       Heal, Radius             (self + nearby allies)
--   Buff       Duration, Shield(damage multiplier), Haste(true)
-- Optional on any damaging ability: Knockback, Stun, Slow, Burn (seconds)
local KITS = {
	-- ===================== HEROES =====================
	VoltKid = {
		Punch = punch("Jolt Jab", 8),
		Ability1 = ab("Projectile", "Spark Shot", 5, { Damage = 18, Speed = 110, Range = 90, Radius = 1.5 }),
		Ability2 = ab("Dash", "Static Dash", 7, { Damage = 14, Range = 28 }),
		Ability3 = ab("AoE", "Thunder Clap", 10, { Damage = 22, Radius = 14, Stun = 0.8, Knockback = 25 }),
		Ultimate = ab("Beam", "Megavolt Cannon", 2, { Damage = 70, Range = 110, Radius = 5, Stun = 1 }),
	},
	Stonewall = {
		Punch = punch("Boulder Fist", 11, { Knockback = 18 }),
		Ability1 = ab("Buff", "Rock Skin", 12, { Duration = 4, Shield = 0.4 }),
		Ultimate = ab("Leap", "Avalanche Drop", 2, { Damage = 65, Range = 45, Radius = 18, Stun = 1.2, Knockback = 40 }),
	},
	Frostbyte = {
		Punch = punch("Frost Jab", 8),
		Ability1 = ab("Projectile", "Ice Shards", 5, { Damage = 9, Speed = 120, Range = 80, Count = 3, Spread = 10, Slow = 2 }),
		Ability2 = ab("AoE", "Frozen Ring", 9, { Damage = 16, Radius = 16, Slow = 3 }),
		Ability3 = ab("Buff", "Ice Armor", 14, { Duration = 4, Shield = 0.5 }),
		Ultimate = ab("AoE", "Absolute Zero", 2, { Damage = 55, Radius = 30, Stun = 2 }),
	},
	Emberfist = {
		Punch = punch("Cinder Hook", 10, { Burn = 2 }),
		Ability1 = ab("Projectile", "Fireball", 6, { Damage = 24, Speed = 90, Range = 90, Radius = 2, Explode = 9, Burn = 3 }),
		Ability2 = ab("Dash", "Blaze Rush", 8, { Damage = 18, Range = 30, Burn = 2 }),
		Ultimate = ab("Leap", "Meteor Smash", 2, { Damage = 75, Range = 55, Radius = 20, Burn = 4, Knockback = 45 }),
	},
	GaleRunner = {
		Punch = punch("Quick Strike", 7, { Cooldown = 0.35 }),
		Ability1 = ab("Dash", "Slipstream", 4, { Damage = 12, Range = 35 }),
		Ability2 = ab("Projectile", "Air Cutter", 6, { Damage = 16, Speed = 140, Range = 100, Radius = 3, Pierce = true }),
		Ability3 = ab("Buff", "Tailwind", 12, { Duration = 5, Haste = true }),
		Ultimate = ab("AoE", "Cyclone", 2, { Damage = 50, Radius = 26, Knockback = 70 }),
	},
	Lumina = {
		Punch = punch("Glint Palm", 8),
		Ability1 = ab("Beam", "Light Lance", 6, { Damage = 22, Range = 80, Radius = 2.5 }),
		Ability2 = ab("Heal", "Radiance", 14, { Heal = 35, Radius = 18 }),
		Ability3 = ab("Projectile", "Prism Orbs", 8, { Damage = 8, Speed = 100, Range = 80, Count = 5, Spread = 9 }),
		Ultimate = ab("Beam", "Dawnbreaker", 2, { Damage = 85, Range = 130, Radius = 7 }),
	},
	Ironhowl = {
		Punch = punch("Steel Claw", 12),
		Ability1 = ab("AoE", "War Howl", 10, { Damage = 15, Radius = 15, Stun = 1 }),
		Ultimate = ab("Dash", "Iron Stampede", 2, { Damage = 70, Range = 55, Radius = 7, Knockback = 50 }),
	},
	ChronoKnight = {
		Punch = punch("Clockwork Slash", 9),
		Ability1 = ab("AoE", "Time Lock", 12, { Damage = 10, Radius = 14, Stun = 1.8 }),
		Ability2 = ab("Dash", "Rewind Step", 5, { Damage = 15, Range = 30 }),
		Ability3 = ab("Projectile", "Hourglass Bolt", 7, { Damage = 26, Speed = 100, Range = 100, Radius = 2, Slow = 3 }),
		Ultimate = ab("AoE", "Epoch Collapse", 2, { Damage = 70, Radius = 32, Stun = 2.5 }),
	},
	SolarTitan = {
		Punch = punch("Sunforged Fist", 13, { Burn = 2 }),
		Ability1 = ab("Beam", "Sun Ray", 6, { Damage = 28, Range = 90, Radius = 3, Burn = 2 }),
		Ability2 = ab("Leap", "Solar Leap", 9, { Damage = 30, Range = 45, Radius = 14, Knockback = 30 }),
		Ability3 = ab("Buff", "Corona", 14, { Duration = 5, Shield = 0.35 }),
		Ultimate = ab("Projectile", "Supernova", 2, { Damage = 110, Speed = 70, Range = 120, Radius = 4, Explode = 28, Burn = 4 }),
	},
	Riftwalker = {
		Punch = punch("Phase Strike", 9),
		Ability1 = ab("Dash", "Blink", 3.5, { Damage = 10, Range = 45 }),
		Ability2 = ab("Projectile", "Rift Bolts", 6, { Damage = 18, Speed = 130, Range = 100, Count = 2, Spread = 6 }),
		Ultimate = ab("Leap", "Dimensional Tear", 2, { Damage = 90, Range = 80, Radius = 22, Stun = 1.5 }),
	},
	AstralSovereign = {
		Punch = punch("Starfall Palm", 12),
		Ability1 = ab("Projectile", "Star Volley", 6, { Damage = 10, Speed = 120, Range = 100, Count = 7, Spread = 7 }),
		Ability2 = ab("Leap", "Comet Dive", 8, { Damage = 35, Range = 60, Radius = 16, Knockback = 35 }),
		Ability3 = ab("Heal", "Nebula Veil", 15, { Heal = 50, Radius = 20 }),
		Ultimate = ab("Beam", "Galactic Judgment", 2, { Damage = 130, Range = 150, Radius = 9, Stun = 1.5 }),
	},

	-- ===================== VILLAINS =====================
	Grimjack = {
		Punch = punch("Knuckle Duster", 9),
		Ability1 = ab("Projectile", "Throwing Knife", 5, { Damage = 17, Speed = 130, Range = 90, Radius = 1.2 }),
		Ability2 = ab("Dash", "Shoulder Charge", 7, { Damage = 16, Range = 26, Stun = 0.5 }),
		Ability3 = ab("AoE", "Smoke Bomb", 10, { Damage = 12, Radius = 14, Slow = 3 }),
		Ultimate = ab("Projectile", "Crime Spree", 2, { Damage = 12, Speed = 130, Range = 90, Count = 9, Spread = 8 }),
	},
	Toxin = {
		Punch = punch("Venom Swipe", 8, { Burn = 2 }),
		Ability1 = ab("Projectile", "Acid Spit", 6, { Damage = 16, Speed = 90, Range = 80, Radius = 2, Explode = 8, Burn = 3 }),
		Ultimate = ab("AoE", "Toxic Cloud", 2, { Damage = 45, Radius = 24, Burn = 5, Slow = 3 }),
	},
	Hexa = {
		Punch = punch("Hex Touch", 7),
		Ability1 = ab("Projectile", "Hex Bolt", 5, { Damage = 20, Speed = 110, Range = 90, Radius = 1.8, Slow = 2 }),
		Ability2 = ab("AoE", "Curse Circle", 10, { Damage = 18, Radius = 15, Stun = 1 }),
		Ability3 = ab("Heal", "Soul Siphon", 14, { Heal = 30, Radius = 0 }),
		Ultimate = ab("Beam", "Doom Ray", 2, { Damage = 80, Range = 120, Radius = 6 }),
	},
	Scrapjaw = {
		Punch = punch("Wrench Smash", 12, { Knockback = 16 }),
		Ability1 = ab("Dash", "Buzzsaw Rush", 7, { Damage = 20, Range = 28 }),
		Ability2 = ab("AoE", "Scrap Blast", 9, { Damage = 22, Radius = 13, Knockback = 30 }),
		Ultimate = ab("Leap", "Junk Crusher", 2, { Damage = 78, Range = 50, Radius = 20, Stun = 1 }),
	},
	Nightshade = {
		Punch = punch("Shade Cut", 8, { Cooldown = 0.38 }),
		Ability1 = ab("Dash", "Shadow Step", 4, { Damage = 14, Range = 40 }),
		Ability2 = ab("Projectile", "Night Daggers", 6, { Damage = 10, Speed = 140, Range = 90, Count = 3, Spread = 8 }),
		Ability3 = ab("Buff", "Veil", 13, { Duration = 4, Haste = true, Shield = 0.7 }),
		Ultimate = ab("Dash", "Eclipse Strike", 2, { Damage = 85, Range = 70, Radius = 8 }),
	},
	PyreLord = {
		Punch = punch("Brimstone Fist", 12, { Burn = 2 }),
		Ability1 = ab("Projectile", "Hellfire Orb", 6, { Damage = 28, Speed = 85, Range = 90, Radius = 2.5, Explode = 10, Burn = 3 }),
		Ability2 = ab("AoE", "Flame Ring", 9, { Damage = 20, Radius = 16, Burn = 3 }),
		Ability3 = ab("Leap", "Infernal Leap", 10, { Damage = 28, Range = 45, Radius = 13 }),
		Ultimate = ab("AoE", "Inferno", 2, { Damage = 75, Radius = 30, Burn = 5 }),
	},
	DreadBaron = {
		Punch = punch("Cane Strike", 11),
		Ability1 = ab("Beam", "Blood Lance", 6, { Damage = 26, Range = 85, Radius = 2.5 }),
		Ability2 = ab("Heal", "Crimson Feast", 14, { Heal = 40, Radius = 0 }),
		Ability3 = ab("AoE", "Dread Aura", 11, { Damage = 14, Radius = 16, Stun = 1.5 }),
		Ultimate = ab("Projectile", "Baron's Decree", 2, { Damage = 100, Speed = 75, Range = 120, Radius = 4, Explode = 26 }),
	},
	Voidmaw = {
		Punch = punch("Maw Bite", 14),
		Ability1 = ab("AoE", "Void Pull", 9, { Damage = 18, Radius = 20, Knockback = -45 }),
		Ability2 = ab("Leap", "Maw Slam", 9, { Damage = 34, Range = 45, Radius = 15 }),
		Ultimate = ab("Beam", "Devour", 2, { Damage = 115, Range = 120, Radius = 8 }),
	},
	Entropy = {
		Punch = punch("Glitch Jab", 10),
		Ability1 = ab("Projectile", "Chaos Shards", 5, { Damage = 11, Speed = 130, Range = 90, Count = 5, Spread = 9 }),
		Ability2 = ab("Dash", "Glitch", 3.5, { Damage = 12, Range = 42 }),
		Ability3 = ab("AoE", "Unravel", 10, { Damage = 24, Radius = 18, Slow = 3, Burn = 3 }),
		Ultimate = ab("AoE", "Heat Death", 2, { Damage = 95, Radius = 36, Stun = 2 }),
	},
	NullKing = {
		Punch = punch("Royal Backhand", 13, { Knockback = 20 }),
		Ability1 = ab("Beam", "Erase", 6, { Damage = 32, Range = 95, Radius = 3 }),
		Ability2 = ab("Leap", "Throne Fall", 8, { Damage = 38, Range = 60, Radius = 17, Stun = 0.8 }),
		Ability3 = ab("Buff", "Null Field", 14, { Duration = 5, Shield = 0.25 }),
		Ultimate = ab("Projectile", "Oblivion", 2, { Damage = 70, Speed = 80, Range = 120, Radius = 3.5, Count = 3, Spread = 14, Explode = 20 }),
	},
}

local BASE_HEALTH = {
	Common = 100, Rare = 110, SuperRare = 120, Epic = 130, Mythic = 145,
	Season = 150, Legendary = 160, Chaos = 175, Cosmo = 190,
}
local BUILD_HEALTH = { Slim = -10, Normal = 0, Bulk = 15 }
local BUILD_SPEED = { Slim = 21, Normal = 19, Bulk = 17 }

local Characters = {}
Characters.List = {} -- ordered
Characters.ById = {}

for _, look in ipairs(Looks) do
	local def = {
		Id = look.Id,
		Name = look.Name,
		Category = look.Category, -- "Hero" | "Villain"
		Rarity = look.Rarity,
		Element = look.Element,
		Build = look.Build,
		Acc = look.Acc,
		Primary = Color3.fromHex(look.Primary),
		Secondary = Color3.fromHex(look.Secondary),
		Glow = Color3.fromHex(look.Glow),
		Skin = Color3.fromHex(look.Skin),
		Hair = look.Hair or "None", -- None | Bald | Short | Spiky | Mohawk | Long | Swept
		HairColor = Color3.fromHex(look.HairColor or "#333333"),
		Shirt = SKINS[look.Id] and SKINS[look.Id].Shirt or "",
		Pants = SKINS[look.Id] and SKINS[look.Id].Pants or "",
		Icon = ICONS[look.Id] or "", -- left empty on purpose: add your own icons
		ModelName = look.Id, -- ServerStorage.CharacterModels[ModelName] overrides the default rig
		Health = BASE_HEALTH[look.Rarity] + BUILD_HEALTH[look.Build],
		Speed = BUILD_SPEED[look.Build],
		Abilities = KITS[look.Id] or {},
	}
	table.insert(Characters.List, def)
	Characters.ById[def.Id] = def
end

function Characters.Get(id)
	return Characters.ById[id]
end

function Characters.ByRarity(rarityId)
	local out = {}
	for _, def in ipairs(Characters.List) do
		if def.Rarity == rarityId then
			table.insert(out, def)
		end
	end
	return out
end

function Characters.ByCategory(category)
	local out = {}
	for _, def in ipairs(Characters.List) do
		if def.Category == category then
			table.insert(out, def)
		end
	end
	return out
end

return Characters
