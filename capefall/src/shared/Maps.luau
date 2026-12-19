-- The five battle maps. Three are offered for voting each intermission.
-- Image: paste a decal id ("rbxassetid://123") to show a thumbnail on the vote card.
local Maps = {}

Maps.Order = { "NeonRooftops", "FrozenHarbor", "VolcanoCore", "SkyTemple", "Scrapyard" }

Maps.Info = {
	NeonRooftops = {
		Id = "NeonRooftops", Name = "Neon Rooftops", Image = "",
		Floor = Color3.fromRGB(38, 40, 54), FloorMaterial = Enum.Material.Concrete,
		Cover = Color3.fromRGB(58, 62, 84), CoverMaterial = Enum.Material.Metal,
		Accent = Color3.fromRGB(0, 229, 255), Accent2 = Color3.fromRGB(255, 0, 170),
		ClockTime = 0, Ambient = Color3.fromRGB(70, 70, 110), Fog = Color3.fromRGB(20, 16, 40), FogEnd = 700,
		Style = "Rooftops",
	},
	FrozenHarbor = {
		Id = "FrozenHarbor", Name = "Frozen Harbor", Image = "",
		Floor = Color3.fromRGB(200, 226, 240), FloorMaterial = Enum.Material.Ice,
		Cover = Color3.fromRGB(52, 96, 140), CoverMaterial = Enum.Material.CorrugatedMetal,
		Accent = Color3.fromRGB(160, 230, 255), Accent2 = Color3.fromRGB(255, 120, 60),
		ClockTime = 8, Ambient = Color3.fromRGB(140, 160, 190), Fog = Color3.fromRGB(190, 215, 235), FogEnd = 500,
		Style = "Harbor",
	},
	VolcanoCore = {
		Id = "VolcanoCore", Name = "Volcano Core", Image = "",
		Floor = Color3.fromRGB(44, 34, 34), FloorMaterial = Enum.Material.Basalt,
		Cover = Color3.fromRGB(70, 48, 44), CoverMaterial = Enum.Material.Rock,
		Accent = Color3.fromRGB(255, 96, 0), Accent2 = Color3.fromRGB(255, 200, 0),
		ClockTime = 18.2, Ambient = Color3.fromRGB(130, 70, 50), Fog = Color3.fromRGB(70, 24, 10), FogEnd = 450,
		Style = "Volcano",
	},
	SkyTemple = {
		Id = "SkyTemple", Name = "Sky Temple", Image = "",
		Floor = Color3.fromRGB(236, 228, 208), FloorMaterial = Enum.Material.Marble,
		Cover = Color3.fromRGB(214, 200, 168), CoverMaterial = Enum.Material.Sandstone,
		Accent = Color3.fromRGB(255, 214, 90), Accent2 = Color3.fromRGB(120, 200, 255),
		ClockTime = 13, Ambient = Color3.fromRGB(170, 170, 180), Fog = Color3.fromRGB(200, 225, 255), FogEnd = 1200,
		Style = "Temple",
	},
	Scrapyard = {
		Id = "Scrapyard", Name = "Scrapyard", Image = "",
		Floor = Color3.fromRGB(110, 92, 70), FloorMaterial = Enum.Material.Ground,
		Cover = Color3.fromRGB(136, 84, 52), CoverMaterial = Enum.Material.CorrodedMetal,
		Accent = Color3.fromRGB(255, 190, 60), Accent2 = Color3.fromRGB(120, 255, 120),
		ClockTime = 16.5, Ambient = Color3.fromRGB(150, 130, 110), Fog = Color3.fromRGB(170, 140, 100), FogEnd = 600,
		Style = "Scrapyard",
	},
}

-- Picks `count` distinct random map ids.
function Maps.PickOptions(count, rng)
	local pool = table.clone(Maps.Order)
	local picked = {}
	for _ = 1, math.min(count, #pool) do
		table.insert(picked, table.remove(pool, rng:NextInteger(1, #pool)))
	end
	return picked
end

return Maps
