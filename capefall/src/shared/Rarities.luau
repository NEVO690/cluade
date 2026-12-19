-- Rarity ladder, lowest to highest.
-- "Season" exists in the ladder but is not obtainable yet.
local Rarities = {}

Rarities.Order = { "Common", "Rare", "SuperRare", "Epic", "Mythic", "Season", "Legendary", "Chaos", "Cosmo" }

Rarities.Info = {
	Common = { Name = "Common", Color = Color3.fromRGB(170, 176, 186), Available = true },
	Rare = { Name = "Rare", Color = Color3.fromRGB(64, 156, 255), Available = true },
	SuperRare = { Name = "Super Rare", Color = Color3.fromRGB(46, 213, 115), Available = true },
	Epic = { Name = "Epic", Color = Color3.fromRGB(165, 94, 234), Available = true },
	Mythic = { Name = "Mythic", Color = Color3.fromRGB(255, 71, 87), Available = true },
	Season = { Name = "Season", Color = Color3.fromRGB(255, 159, 67), Available = false },
	Legendary = { Name = "Legendary", Color = Color3.fromRGB(255, 211, 42), Available = true },
	Chaos = { Name = "Chaos", Color = Color3.fromRGB(255, 0, 144), Available = true },
	Cosmo = { Name = "Cosmo", Color = Color3.fromRGB(120, 235, 255), Available = true },
}

Rarities.Rank = {}
for i, id in ipairs(Rarities.Order) do
	Rarities.Rank[id] = i
	Rarities.Info[id].Id = id
	Rarities.Info[id].Rank = i
end

-- Coins refunded when a crate rolls a character you already own.
Rarities.DuplicateRefund = {
	Common = 60, Rare = 120, SuperRare = 250, Epic = 500, Mythic = 1000,
	Season = 1500, Legendary = 2500, Chaos = 6000, Cosmo = 15000,
}

return Rarities
