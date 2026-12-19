-- Builds the lobby and the five battle maps out of parts at runtime.
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Maps = require(Shared.Maps)
local Crates = require(Shared.Crates)

local WorldBuilder = {}

local world = Instance.new("Folder")
world.Name = "World"
world.Parent = workspace
WorldBuilder.Folder = world

local function part(parent, size, cframe, color, material, props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size = size
	p.CFrame = cframe
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	if props then
		for k, v in pairs(props) do
			p[k] = v
		end
	end
	p.Parent = parent
	return p
end

local function sign(parent, cframe, size, text, color)
	local board = part(parent, size, cframe, Color3.fromRGB(18, 20, 30), Enum.Material.SmoothPlastic)
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 30
	gui.LightInfluence = 0
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.GothamBlack
	label.TextScaled = true
	label.Text = text
	label.TextColor3 = color
	label.Parent = gui
	gui.Parent = board
	return board
end

local function prompt(parent, action, object, attrName, attrValue)
	local p = Instance.new("ProximityPrompt")
	p.ActionText = action
	p.ObjectText = object
	p.HoldDuration = 0
	p.MaxActivationDistance = 12
	p.RequiresLineOfSight = false
	p:SetAttribute(attrName, attrValue)
	p.Parent = parent
	return p
end

-- ------------------------------------------------------------------- lobby

function WorldBuilder.BuildLobby()
	local lobby = Instance.new("Folder")
	lobby.Name = "Lobby"
	local o = CFrame.new(Config.LobbyOrigin)
	local dark = Color3.fromRGB(26, 28, 40)
	local blue = Color3.fromRGB(64, 156, 255)
	local red = Color3.fromRGB(255, 71, 87)

	-- The place file already contains a floor and a spawn pad (so there is always
	-- somewhere to stand); blend them into the plaza
	local floor = workspace:FindFirstChild("LobbyFloor")
	if floor then
		floor.Color = dark
		floor.Material = Enum.Material.Slate
	end
	local pad = workspace:FindFirstChild("LobbySpawn")
	if pad then
		pad.Transparency = 1
		pad.CanCollide = false
		for _, child in ipairs(pad:GetChildren()) do
			if child:IsA("Decal") then
				child:Destroy()
			end
		end
	end

	-- Floor: round plaza with a glowing ring, half hero-blue / half villain-red trim
	part(lobby, Vector3.new(4.1, 150, 150), o * CFrame.Angles(0, 0, math.rad(90)), dark, Enum.Material.Slate, { Shape = Enum.PartType.Cylinder })
	part(lobby, Vector3.new(4.2, 60, 60), o * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(40, 44, 62), Enum.Material.Marble, { Shape = Enum.PartType.Cylinder })
	part(lobby, Vector3.new(4.4, 20, 20), o * CFrame.Angles(0, 0, math.rad(90)), Color3.fromRGB(255, 211, 42), Enum.Material.Neon, { Shape = Enum.PartType.Cylinder })

	-- Rim wall (segments) so nobody falls off
	local segments = 28
	for i = 1, segments do
		local a = (i / segments) * math.pi * 2
		local pos = Vector3.new(math.cos(a) * 75, 6, math.sin(a) * 75)
		local color = math.cos(a) < 0 and blue or red
		local cf = o * CFrame.new(pos) * CFrame.Angles(0, -a + math.pi / 2, 0)
		part(lobby, Vector3.new(17.5, 12, 2), cf, dark, Enum.Material.Metal)
		part(lobby, Vector3.new(17.5, 0.6, 2.2), cf * CFrame.new(0, 6.2, 0), color, Enum.Material.Neon)
	end

	-- Title sign
	sign(lobby, o * CFrame.new(0, 24, -70) * CFrame.Angles(0, math.pi, 0), Vector3.new(60, 12, 1), Config.GameName, Color3.fromRGB(255, 211, 42))
	sign(lobby, o * CFrame.new(0, 14, -70) * CFrame.Angles(0, math.pi, 0), Vector3.new(40, 5, 1), string.upper(Config.Subtitle), Color3.new(1, 1, 1))

	-- Crate stands along the left side
	for i, crateId in ipairs(Crates.Order) do
		local crate = Crates.Info[crateId]
		local base = o * CFrame.new(-48, 2, (i - 2) * 22)
		part(lobby, Vector3.new(10, 1.5, 10), base * CFrame.new(0, 0.75, 0), Color3.fromRGB(50, 54, 74), Enum.Material.Metal)
		local box = part(lobby, Vector3.new(6, 6, 6), base * CFrame.new(0, 4.5, 0) * CFrame.Angles(0, math.rad(20), 0), crate.Color, Enum.Material.DiamondPlate)
		box.Name = crateId .. "Crate"
		part(lobby, Vector3.new(6.3, 0.8, 6.3), box.CFrame * CFrame.new(0, 1.4, 0), Color3.fromRGB(20, 20, 26), Enum.Material.Metal)
		part(lobby, Vector3.new(1.4, 1.4, 0.4), box.CFrame * CFrame.new(0, 1.4, -3.1), Color3.fromRGB(255, 211, 42), Enum.Material.Neon)
		local light = Instance.new("PointLight")
		light.Color = crate.Color
		light.Range = 18
		light.Brightness = 2
		light.Parent = box
		prompt(box, "Open (" .. crate.Price .. " coins)", crate.Name, "CrateId", crateId)
		sign(lobby, base * CFrame.new(0, 10.5, 0) * CFrame.Angles(0, math.rad(-90), 0), Vector3.new(11, 2.6, 0.4), string.upper(crate.Name), crate.Color)
	end

	-- Collection kiosk on the right side
	local kiosk = o * CFrame.new(48, 2, 0)
	part(lobby, Vector3.new(14, 1.5, 14), kiosk * CFrame.new(0, 0.75, 0), Color3.fromRGB(50, 54, 74), Enum.Material.Metal)
	local screen = part(lobby, Vector3.new(1, 9, 12), kiosk * CFrame.new(2, 6, 0), Color3.fromRGB(120, 235, 255), Enum.Material.Neon, { Transparency = 0.25 })
	screen.Name = "CollectionKiosk"
	prompt(screen, "Open", "Hero Collection", "OpenUI", "Collection")
	sign(lobby, kiosk * CFrame.new(2, 12.5, 0) * CFrame.Angles(0, math.rad(90), 0), Vector3.new(13, 2.6, 0.4), "COLLECTION", Color3.fromRGB(120, 235, 255))

	-- Team banners
	sign(lobby, o * CFrame.new(-30, 16, 64) * CFrame.Angles(0, 0, 0), Vector3.new(24, 6, 1), "HEROES", blue)
	sign(lobby, o * CFrame.new(30, 16, 64) * CFrame.Angles(0, 0, 0), Vector3.new(24, 6, 1), "VILLAINS", red)

	lobby.Parent = world
	WorldBuilder.Lobby = lobby
	WorldBuilder.ApplyLobbyLighting()
	return lobby
end

function WorldBuilder.LobbySpawn(index)
	local a = (index or math.random(1, 12)) / 12 * math.pi * 2
	local pos = Config.LobbyOrigin + Vector3.new(math.cos(a) * 16, 6, math.sin(a) * 16)
	return CFrame.lookAt(pos, Vector3.new(Config.LobbyOrigin.X, pos.Y, Config.LobbyOrigin.Z - 70))
end

function WorldBuilder.ApplyLobbyLighting()
	Lighting.ClockTime = 19.4
	Lighting.Ambient = Color3.fromRGB(110, 110, 140)
	Lighting.OutdoorAmbient = Color3.fromRGB(110, 110, 140)
	Lighting.Brightness = 2
	Lighting.FogColor = Color3.fromRGB(30, 26, 60)
	Lighting.FogEnd = 1500
end

-- -------------------------------------------------------------------- maps

local HALF_X, HALF_Z = 120, 80 -- arena half extents

-- Places a block and its mirror image so both teams get the same layout.
local function mirrored(parent, size, pos, color, material, props)
	local o = Config.MapOrigin
	part(parent, size, CFrame.new(o + pos), color, material, props)
	if math.abs(pos.X) > 1 or math.abs(pos.Z) > 1 then
		part(parent, size, CFrame.new(o + Vector3.new(-pos.X, pos.Y, -pos.Z)), color, material, props)
	end
end

local STYLE = {}

function STYLE.Rooftops(map, info, rng)
	-- Air-conditioning units, billboards and neon strips
	for _ = 1, 9 do
		local w, h, d = rng:NextInteger(8, 16), rng:NextInteger(6, 12), rng:NextInteger(8, 16)
		local pos = Vector3.new(rng:NextInteger(15, 95), h / 2, rng:NextInteger(-65, 65))
		mirrored(map, Vector3.new(w, h, d), pos, info.Cover, info.CoverMaterial)
		mirrored(map, Vector3.new(w + 0.4, 0.5, d + 0.4), pos + Vector3.new(0, h / 2, 0), rng:NextNumber() < 0.5 and info.Accent or info.Accent2, Enum.Material.Neon)
	end
	for z = -60, 60, 40 do
		mirrored(map, Vector3.new(1, 0.2, 30), Vector3.new(6, 0.1, z), info.Accent, Enum.Material.Neon, { CanCollide = false })
	end
	-- Skyline around the roof
	for i = 1, 16 do
		local a = i / 16 * math.pi * 2
		local h = rng:NextInteger(60, 160)
		part(map, Vector3.new(50, h, 50), CFrame.new(Config.MapOrigin + Vector3.new(math.cos(a) * 230, h / 2 - 90, math.sin(a) * 190)), Color3.fromRGB(24, 26, 40), Enum.Material.Concrete)
	end
end

function STYLE.Harbor(map, info, rng)
	local containerColors = { info.Cover, info.Accent2, Color3.fromRGB(190, 60, 60), Color3.fromRGB(240, 200, 80) }
	for _ = 1, 10 do
		local long = rng:NextNumber() < 0.5
		local size = long and Vector3.new(24, 9, 9) or Vector3.new(9, 9, 24)
		local pos = Vector3.new(rng:NextInteger(14, 96), 4.5, rng:NextInteger(-62, 62))
		local color = containerColors[rng:NextInteger(1, #containerColors)]
		mirrored(map, size, pos, color, info.CoverMaterial)
		if rng:NextNumber() < 0.35 then
			mirrored(map, size, pos + Vector3.new(0, 9, 0), containerColors[rng:NextInteger(1, #containerColors)], info.CoverMaterial)
		end
	end
	-- Ice spikes
	for _ = 1, 8 do
		local h = rng:NextInteger(8, 18)
		mirrored(map, Vector3.new(4, h, 4), Vector3.new(rng:NextInteger(5, 110), h / 2, rng:NextInteger(-72, 72)), info.Accent, Enum.Material.Glacier, { Transparency = 0.2 })
	end
end

function STYLE.Volcano(map, info, rng, hazards)
	for _ = 1, 10 do
		local s = rng:NextInteger(8, 18)
		local h = rng:NextInteger(5, 14)
		mirrored(map, Vector3.new(s, h, s), Vector3.new(rng:NextInteger(14, 98), h / 2, rng:NextInteger(-64, 64)), info.Cover, info.CoverMaterial)
	end
	-- Lava pools (damage zones)
	for _ = 1, 3 do
		local size = Vector3.new(rng:NextInteger(14, 24), 0.4, rng:NextInteger(14, 24))
		local pos = Vector3.new(rng:NextInteger(20, 90), 0.25, rng:NextInteger(-55, 55))
		mirrored(map, size, pos, info.Accent, Enum.Material.Neon, { CanCollide = false })
		table.insert(hazards, { Position = Config.MapOrigin + pos, Size = size, Damage = 8 })
		table.insert(hazards, { Position = Config.MapOrigin + Vector3.new(-pos.X, pos.Y, -pos.Z), Size = size, Damage = 8 })
	end
	local centre = Vector3.new(18, 0.4, 18)
	part(map, centre, CFrame.new(Config.MapOrigin + Vector3.new(0, 0.25, 0)), info.Accent2, Enum.Material.Neon, { CanCollide = false })
	table.insert(hazards, { Position = Config.MapOrigin, Size = centre, Damage = 8 })
end

function STYLE.Temple(map, info, rng)
	-- Columns in two rings plus raised platforms
	for i = 1, 6 do
		local x = 16 + i * 14
		for _, z in ipairs({ -40, 40 }) do
			mirrored(map, Vector3.new(5, 26, 5), Vector3.new(x, 13, z), info.Cover, info.CoverMaterial)
			mirrored(map, Vector3.new(7, 1.5, 7), Vector3.new(x, 26.5, z), info.Accent, Enum.Material.Neon)
		end
	end
	for _ = 1, 5 do
		local w = rng:NextInteger(14, 22)
		local pos = Vector3.new(rng:NextInteger(20, 90), 8, rng:NextInteger(-25, 25))
		mirrored(map, Vector3.new(w, 1.5, w), pos, info.Floor, info.FloorMaterial)
		mirrored(map, Vector3.new(6, 1.5, 6), pos + Vector3.new(-w / 2 - 3, -3, 0), info.Floor, info.FloorMaterial)
		mirrored(map, Vector3.new(6, 1.5, 6), pos + Vector3.new(-w / 2 - 9, -6, 0), info.Floor, info.FloorMaterial)
	end
	part(map, Vector3.new(14, 1, 14), CFrame.new(Config.MapOrigin + Vector3.new(0, 0.6, 0)), info.Accent2, Enum.Material.Neon)
end

function STYLE.Scrapyard(map, info, rng)
	local colors = { info.Cover, Color3.fromRGB(96, 96, 104), Color3.fromRGB(150, 60, 50), Color3.fromRGB(70, 110, 120) }
	for _ = 1, 8 do
		-- Scrap pile: a few stacked random boxes
		local base = Vector3.new(rng:NextInteger(14, 96), 0, rng:NextInteger(-62, 62))
		local y = 0
		for _ = 1, rng:NextInteger(2, 4) do
			local size = Vector3.new(rng:NextInteger(7, 14), rng:NextInteger(3, 6), rng:NextInteger(7, 14))
			mirrored(map, size, base + Vector3.new(rng:NextInteger(-2, 2), y + size.Y / 2, rng:NextInteger(-2, 2)), colors[rng:NextInteger(1, #colors)], info.CoverMaterial)
			y += size.Y
		end
	end
	-- Crane arms
	mirrored(map, Vector3.new(4, 40, 4), Vector3.new(70, 20, -70), info.Accent, Enum.Material.Metal)
	mirrored(map, Vector3.new(50, 3, 3), Vector3.new(47, 39, -70), info.Accent, Enum.Material.Metal)
	for _ = 1, 4 do
		mirrored(map, Vector3.new(3, 3, 3), Vector3.new(rng:NextInteger(10, 100), 1.5, rng:NextInteger(-70, 70)), info.Accent2, Enum.Material.Neon)
	end
end

-- Returns: mapFolder, { Heroes = {CFrame...}, Villains = {CFrame...} }, hazards
function WorldBuilder.BuildMap(mapId)
	WorldBuilder.DestroyMap()
	local info = Maps.Info[mapId]
	local map = Instance.new("Folder")
	map.Name = "Map"
	local o = Config.MapOrigin
	local rng = Random.new(#mapId * 7919 + string.byte(mapId, 1) * 31)
	local hazards = {}

	-- Floor and boundary walls
	part(map, Vector3.new(HALF_X * 2, 4, HALF_Z * 2), CFrame.new(o + Vector3.new(0, -2, 0)), info.Floor, info.FloorMaterial)
	local wall = { Transparency = 1, CanQuery = false }
	part(map, Vector3.new(HALF_X * 2, 80, 2), CFrame.new(o + Vector3.new(0, 40, HALF_Z + 1)), info.Cover, nil, wall)
	part(map, Vector3.new(HALF_X * 2, 80, 2), CFrame.new(o + Vector3.new(0, 40, -HALF_Z - 1)), info.Cover, nil, wall)
	part(map, Vector3.new(2, 80, HALF_Z * 2), CFrame.new(o + Vector3.new(HALF_X + 1, 40, 0)), info.Cover, nil, wall)
	part(map, Vector3.new(2, 80, HALF_Z * 2), CFrame.new(o + Vector3.new(-HALF_X - 1, 40, 0)), info.Cover, nil, wall)
	-- Glowing edge trim
	part(map, Vector3.new(HALF_X * 2, 0.6, 1), CFrame.new(o + Vector3.new(0, 0.3, HALF_Z - 0.5)), info.Accent, Enum.Material.Neon)
	part(map, Vector3.new(HALF_X * 2, 0.6, 1), CFrame.new(o + Vector3.new(0, 0.3, -HALF_Z + 0.5)), info.Accent, Enum.Material.Neon)

	-- Team bases
	local blue, red = Color3.fromRGB(64, 156, 255), Color3.fromRGB(255, 71, 87)
	part(map, Vector3.new(16, 0.4, 60), CFrame.new(o + Vector3.new(-HALF_X + 10, 0.2, 0)), blue, Enum.Material.Neon, { Transparency = 0.4, CanCollide = false })
	part(map, Vector3.new(16, 0.4, 60), CFrame.new(o + Vector3.new(HALF_X - 10, 0.2, 0)), red, Enum.Material.Neon, { Transparency = 0.4, CanCollide = false })

	STYLE[info.Style](map, info, rng, hazards)

	local spawns = { Heroes = {}, Villains = {} }
	for i = -3, 3 do
		local hero = o + Vector3.new(-HALF_X + 10, 4, i * 8)
		local villain = o + Vector3.new(HALF_X - 10, 4, i * 8)
		table.insert(spawns.Heroes, CFrame.lookAt(hero, hero + Vector3.new(1, 0, 0)))
		table.insert(spawns.Villains, CFrame.lookAt(villain, villain + Vector3.new(-1, 0, 0)))
	end

	map.Parent = world
	WorldBuilder.Map = map

	Lighting.ClockTime = info.ClockTime
	Lighting.Ambient = info.Ambient
	Lighting.OutdoorAmbient = info.Ambient
	Lighting.FogColor = info.Fog
	Lighting.FogEnd = info.FogEnd

	return map, spawns, hazards
end

function WorldBuilder.DestroyMap()
	if WorldBuilder.Map then
		WorldBuilder.Map:Destroy()
		WorldBuilder.Map = nil
	end
	WorldBuilder.ApplyLobbyLighting()
end

return WorldBuilder
