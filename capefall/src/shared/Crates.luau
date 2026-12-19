-- Crates sold in the lobby. Weights are relative chances per rarity.
local Rarities = require(script.Parent.Rarities)
local Characters = require(script.Parent.Characters)

local Crates = {}

Crates.Order = { "Street", "Elite", "Cosmic" }

Crates.Info = {
	Street = {
		Id = "Street", Name = "Street Crate", Price = 250, Color = Color3.fromRGB(120, 144, 156),
		Weights = { Common = 62, Rare = 26, SuperRare = 9, Epic = 2.5, Mythic = 0.45, Legendary = 0.04, Chaos = 0.009, Cosmo = 0.001 },
	},
	Elite = {
		Id = "Elite", Name = "Elite Crate", Price = 900, Color = Color3.fromRGB(165, 94, 234),
		Weights = { Common = 20, Rare = 38, SuperRare = 26, Epic = 12, Mythic = 3.4, Legendary = 0.5, Chaos = 0.08, Cosmo = 0.02 },
	},
	Cosmic = {
		Id = "Cosmic", Name = "Cosmic Crate", Price = 3500, Color = Color3.fromRGB(120, 235, 255),
		Weights = { Rare = 15, SuperRare = 35, Epic = 30, Mythic = 14, Legendary = 4.5, Chaos = 1.2, Cosmo = 0.3 },
	},
}

-- Only rarities that are available AND have at least one character can roll.
local function rollable(rarityId)
	return Rarities.Info[rarityId].Available and #Characters.ByRarity(rarityId) > 0
end

-- Returns { {Rarity=id, Chance=percent}, ... } from lowest to highest rarity.
function Crates.Odds(crateId)
	local crate = Crates.Info[crateId]
	local total = 0
	for rarityId, w in pairs(crate.Weights) do
		if rollable(rarityId) then
			total += w
		end
	end
	local odds = {}
	for _, rarityId in ipairs(Rarities.Order) do
		local w = crate.Weights[rarityId]
		if w and rollable(rarityId) then
			table.insert(odds, { Rarity = rarityId, Chance = w / total * 100 })
		end
	end
	return odds
end

-- Returns a character id.
function Crates.Roll(crateId, rng)
	local odds = Crates.Odds(crateId)
	local pick = rng:NextNumber() * 100
	local chosen = odds[1].Rarity
	local acc = 0
	for _, entry in ipairs(odds) do
		acc += entry.Chance
		if pick <= acc then
			chosen = entry.Rarity
			break
		end
	end
	local pool = Characters.ByRarity(chosen)
	return pool[rng:NextInteger(1, #pool)].Id
end

return Crates
