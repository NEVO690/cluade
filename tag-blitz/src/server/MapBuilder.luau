--!strict
-- Builds the lobby and the arenas from code, so the place file stays tiny
-- and every map can be tuned by editing numbers.

local CollectionService = game:GetService("CollectionService")

local MapBuilder = {}

export type MapDef = {
	Name: string,
	Build: (origin: CFrame) -> Model,
	KillY: number, -- relative to origin; below this you are out
	Lighting: { [string]: any },
	Atmosphere: { [string]: any },
}

local function part(parent: Instance, props: { [string]: any }): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Material = Enum.Material.SmoothPlastic
	for k, v in props do
		(p :: any)[k] = v
	end
	p.Parent = parent
	return p
end

-- Flat disc lying on the XZ plane.
local function disc(parent: Instance, cf: CFrame, radius: number, height: number, props: { [string]: any }): Part
	props.Shape = Enum.PartType.Cylinder
	props.Size = Vector3.new(height, radius * 2, radius * 2)
	props.CFrame = cf * CFrame.Angles(0, 0, math.rad(90))
	return part(parent, props)
end

-- Upright column.
local function column(parent: Instance, cf: CFrame, radius: number, height: number, props: { [string]: any }): Part
	return disc(parent, cf * CFrame.new(0, height / 2, 0), radius, height, props)
end

-- Squashed sphere. Ball parts are always uniform, so this uses a sphere mesh
-- on a non-colliding block instead (decoration only).
local function blob(parent: Instance, props: { [string]: any }): Part
	props.CanCollide = false
	local p = part(parent, props)
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Parent = p
	return p
end

local function wedge(parent: Instance, props: { [string]: any }): WedgePart
	local w = Instance.new("WedgePart")
	w.Anchored = true
	w.TopSurface = Enum.SurfaceType.Smooth
	w.BottomSurface = Enum.SurfaceType.Smooth
	w.Material = Enum.Material.SmoothPlastic
	for k, v in props do
		(w :: any)[k] = v
	end
	w.Parent = parent
	return w
end

local function light(parent: BasePart, color: Color3, range: number, brightness: number)
	local l = Instance.new("PointLight")
	l.Color = color
	l.Range = range
	l.Brightness = brightness
	l.Parent = parent
end

local function spawnPoint(folder: Instance, cf: CFrame)
	local s = part(folder, {
		Name = "Spawn",
		Size = Vector3.new(4, 1, 4),
		CFrame = cf,
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
		CanTouch = false,
	})
	return s
end

local function jumpPad(parent: Instance, cf: CFrame, power: number, color: Color3)
	local base = disc(parent, cf, 4, 0.6, {
		Name = "JumpPadBase",
		Color = Color3.fromRGB(25, 25, 35),
		Material = Enum.Material.Metal,
	})
	local pad = disc(parent, cf * CFrame.new(0, 0.4, 0), 3.2, 0.4, {
		Name = "JumpPad",
		Color = color,
		Material = Enum.Material.Neon,
	})
	pad:SetAttribute("Power", power)
	CollectionService:AddTag(pad, "JumpPad")
	light(pad, color, 14, 2)
	return base
end

-- A ring made of straight segments (used for neon trims and glass walls).
local function ring(
	parent: Instance,
	center: CFrame,
	radius: number,
	segments: number,
	height: number,
	thickness: number,
	props: { [string]: any }
)
	local segLen = 2 * radius * math.tan(math.pi / segments) + 0.05
	for i = 0, segments - 1 do
		local a = (i / segments) * math.pi * 2
		local p: { [string]: any } = table.clone(props)
		p.Size = Vector3.new(segLen, height, thickness)
		p.CFrame = center * CFrame.Angles(0, a, 0) * CFrame.new(0, height / 2, -radius)
		part(parent, p)
	end
end

local function spawnsFolder(model: Model): Folder
	local f = Instance.new("Folder")
	f.Name = "Spawns"
	f.Parent = model
	return f
end

local function ringSpawns(folder: Instance, origin: CFrame, radius: number, count: number, y: number)
	for i = 0, count - 1 do
		local a = (i / count) * math.pi * 2
		local pos = (origin * CFrame.new(math.sin(a) * radius, y, math.cos(a) * radius)).Position
		spawnPoint(folder, CFrame.lookAt(pos, Vector3.new(origin.X, pos.Y, origin.Z)))
	end
end

----------------------------------------------------------------------
-- LOBBY
----------------------------------------------------------------------
function MapBuilder.BuildLobby(origin: CFrame): Model
	local m = Instance.new("Model")
	m.Name = "Lobby"

	local cyan = Color3.fromRGB(60, 220, 255)
	local purple = Color3.fromRGB(170, 90, 255)

	disc(m, origin * CFrame.new(0, -1, 0), 60, 2, {
		Name = "Floor",
		Color = Color3.fromRGB(32, 30, 48),
		Material = Enum.Material.Slate,
	})
	disc(m, origin * CFrame.new(0, -0.95, 0), 44, 2, {
		Color = Color3.fromRGB(46, 42, 70),
		Material = Enum.Material.Marble,
	})
	disc(m, origin * CFrame.new(0, -0.9, 0), 14, 2, {
		Color = purple,
		Material = Enum.Material.Neon,
		Transparency = 0.25,
	})
	disc(m, origin * CFrame.new(0, -0.85, 0), 12.5, 2, {
		Color = Color3.fromRGB(24, 22, 36),
		Material = Enum.Material.Marble,
	})
	ring(m, origin, 44, 40, 0.3, 1, { Color = cyan, Material = Enum.Material.Neon })
	ring(m, origin, 59.5, 48, 5, 1, {
		Color = Color3.fromRGB(40, 38, 60),
		Material = Enum.Material.Slate,
	})
	ring(m, origin * CFrame.new(0, 5, 0), 59.5, 48, 0.4, 1.2, { Color = purple, Material = Enum.Material.Neon })

	-- Invisible wall so nobody leaves the lobby
	ring(m, origin, 58, 32, 40, 1, { Transparency = 1, Name = "Barrier" })

	-- Central monument: stacked pedestal with a floating crystal
	column(m, origin, 7, 1.5, { Color = Color3.fromRGB(60, 56, 88), Material = Enum.Material.Marble })
	column(m, origin * CFrame.new(0, 1.5, 0), 5, 1.5, { Color = Color3.fromRGB(80, 74, 116), Material = Enum.Material.Marble })
	column(m, origin * CFrame.new(0, 3, 0), 1.2, 6, { Color = Color3.fromRGB(240, 200, 90), Material = Enum.Material.Metal })
	local crystal = part(m, {
		Name = "Crystal",
		Size = Vector3.new(5, 5, 5),
		CFrame = origin * CFrame.new(0, 13, 0) * CFrame.Angles(math.rad(45), 0, math.rad(35.26)),
		Color = cyan,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	CollectionService:AddTag(crystal, "Spinner")
	light(crystal, cyan, 50, 3)
	local halo = part(m, {
		Size = Vector3.new(7, 7, 7),
		CFrame = crystal.CFrame,
		Color = purple,
		Material = Enum.Material.ForceField,
		Transparency = 0.4,
		CanCollide = false,
	})
	CollectionService:AddTag(halo, "Spinner")

	-- Pillars with lanterns
	for i = 0, 7 do
		local a = (i / 8) * math.pi * 2 + math.pi / 8
		local cf = origin * CFrame.new(math.sin(a) * 50, 0, math.cos(a) * 50)
		column(m, cf, 2.2, 1, { Color = Color3.fromRGB(70, 66, 100), Material = Enum.Material.Marble })
		column(m, cf * CFrame.new(0, 1, 0), 1.5, 16, { Color = Color3.fromRGB(52, 48, 78), Material = Enum.Material.Marble })
		column(m, cf * CFrame.new(0, 17, 0), 2.2, 1, { Color = Color3.fromRGB(70, 66, 100), Material = Enum.Material.Marble })
		local orb = part(m, {
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(3, 3, 3),
			CFrame = cf * CFrame.new(0, 20, 0),
			Color = if i % 2 == 0 then cyan else purple,
			Material = Enum.Material.Neon,
			CanCollide = false,
		})
		light(orb, orb.Color, 36, 2.2)
	end

	-- Benches and planters for a lived-in feel
	for i = 0, 3 do
		local a = (i / 4) * math.pi * 2 + math.pi / 4
		local cf = origin * CFrame.Angles(0, a, 0) * CFrame.new(0, 0, -36)
		part(m, { Size = Vector3.new(10, 1, 3), CFrame = cf * CFrame.new(0, 1.5, 0), Color = Color3.fromRGB(120, 84, 60), Material = Enum.Material.WoodPlanks })
		part(m, { Size = Vector3.new(1, 1.5, 3), CFrame = cf * CFrame.new(-4, 0.75, 0), Color = Color3.fromRGB(40, 40, 52), Material = Enum.Material.Metal })
		part(m, { Size = Vector3.new(1, 1.5, 3), CFrame = cf * CFrame.new(4, 0.75, 0), Color = Color3.fromRGB(40, 40, 52), Material = Enum.Material.Metal })
		local planter = cf * CFrame.new(9, 0, 0)
		column(m, planter, 2.4, 2, { Color = Color3.fromRGB(64, 60, 92), Material = Enum.Material.Slate })
		part(m, { Shape = Enum.PartType.Ball, Size = Vector3.new(5, 5, 5), CFrame = planter * CFrame.new(0, 4, 0), Color = Color3.fromRGB(60, 190, 130), Material = Enum.Material.Grass })
	end

	-- Jump pads just for fun while waiting
	jumpPad(m, origin * CFrame.new(22, 0.3, 22), 80, cyan)
	jumpPad(m, origin * CFrame.new(-22, 0.3, -22), 80, purple)

	local spawn = Instance.new("SpawnLocation")
	spawn.Name = "LobbySpawn"
	spawn.Anchored = true
	spawn.Size = Vector3.new(12, 1, 12)
	spawn.CFrame = origin * CFrame.new(0, 0.2, 26)
	spawn.Transparency = 1
	spawn.CanCollide = false
	spawn.Neutral = true
	spawn.Duration = 0
	spawn.Parent = m

	return m
end

----------------------------------------------------------------------
-- MAP 1: NEON ARENA
----------------------------------------------------------------------
local function buildNeonArena(origin: CFrame): Model
	local m = Instance.new("Model")
	m.Name = "Neon Arena"
	local pink = Color3.fromRGB(255, 60, 170)
	local cyan = Color3.fromRGB(40, 230, 255)
	local dark = Color3.fromRGB(18, 18, 28)

	disc(m, origin * CFrame.new(0, -2, 0), 70, 4, { Name = "Floor", Color = dark, Material = Enum.Material.Metal })
	-- Glowing grid lines
	for i = -6, 6 do
		local len = 2 * math.sqrt(70 ^ 2 - (i * 10) ^ 2) - 2
		part(m, { Size = Vector3.new(len, 0.1, 0.4), CFrame = origin * CFrame.new(0, 0.02, i * 10), Color = cyan, Material = Enum.Material.Neon, Transparency = 0.5, CanCollide = false })
		part(m, { Size = Vector3.new(0.4, 0.1, len), CFrame = origin * CFrame.new(i * 10, 0.02, 0), Color = pink, Material = Enum.Material.Neon, Transparency = 0.5, CanCollide = false })
	end
	ring(m, origin, 69, 44, 1.2, 1.2, { Color = pink, Material = Enum.Material.Neon })
	ring(m, origin * CFrame.new(0, 1.2, 0), 69.4, 44, 16, 0.6, { Color = cyan, Material = Enum.Material.Glass, Transparency = 0.75, Name = "GlassWall" })
	ring(m, origin * CFrame.new(0, 17.2, 0), 69.4, 44, 60, 0.6, { Transparency = 1, Name = "Barrier" })
	ring(m, origin * CFrame.new(0, 17.2, 0), 69, 44, 0.6, 1.2, { Color = cyan, Material = Enum.Material.Neon })

	-- Centre tower with four ramps
	column(m, origin, 13, 6, { Color = Color3.fromRGB(30, 30, 46), Material = Enum.Material.DiamondPlate })
	disc(m, origin * CFrame.new(0, 6.05, 0), 11, 0.1, { Color = pink, Material = Enum.Material.Neon, CanCollide = false })
	disc(m, origin * CFrame.new(0, 6.1, 0), 10, 0.1, { Color = Color3.fromRGB(30, 30, 46), Material = Enum.Material.DiamondPlate, CanCollide = false })
	for i = 0, 3 do
		local cf = origin * CFrame.Angles(0, i * math.pi / 2, 0)
		wedge(m, {
			Size = Vector3.new(9, 6, 14),
			CFrame = cf * CFrame.new(0, 3, -19),
			Color = Color3.fromRGB(40, 40, 60),
			Material = Enum.Material.DiamondPlate,
		})
	end
	local core = part(m, {
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(6, 6, 6),
		CFrame = origin * CFrame.new(0, 16, 0),
		Color = pink,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	light(core, pink, 60, 3)

	-- Pillars and cover walls
	for i = 0, 7 do
		local a = (i / 8) * math.pi * 2 + math.pi / 8
		local cf = origin * CFrame.Angles(0, a, 0) * CFrame.new(0, 0, -44)
		local c = if i % 2 == 0 then cyan else pink
		column(m, cf, 3, 20, { Color = Color3.fromRGB(26, 26, 40), Material = Enum.Material.Metal })
		for h = 1, 3 do
			disc(m, cf * CFrame.new(0, h * 5, 0), 3.2, 0.5, { Color = c, Material = Enum.Material.Neon })
		end
		local lamp = part(m, { Size = Vector3.new(1, 1, 1), CFrame = cf * CFrame.new(0, 12, 0), Transparency = 1, CanCollide = false })
		light(lamp, c, 40, 1.6)
	end
	for i = 0, 3 do
		local cf = origin * CFrame.Angles(0, i * math.pi / 2 + math.pi / 4, 0) * CFrame.new(0, 0, -28)
		part(m, { Size = Vector3.new(16, 7, 1.5), CFrame = cf * CFrame.new(0, 3.5, 0), Color = Color3.fromRGB(34, 34, 52), Material = Enum.Material.Metal })
		part(m, { Size = Vector3.new(16, 0.5, 1.7), CFrame = cf * CFrame.new(0, 7.2, 0), Color = cyan, Material = Enum.Material.Neon })
		-- floating platform above the wall
		part(m, { Size = Vector3.new(12, 1, 12), CFrame = cf * CFrame.new(0, 13, -12), Color = Color3.fromRGB(34, 34, 52), Material = Enum.Material.DiamondPlate })
		part(m, { Size = Vector3.new(12.4, 0.4, 12.4), CFrame = cf * CFrame.new(0, 12.4, -12), Color = pink, Material = Enum.Material.Neon })
		jumpPad(m, cf * CFrame.new(0, 0.3, -26), 75, cyan)
	end

	ringSpawns(spawnsFolder(m), origin, 56, 12, 3)
	return m
end

----------------------------------------------------------------------
-- MAP 2: SKY TEMPLE
----------------------------------------------------------------------
local function island(m: Model, cf: CFrame, radius: number)
	disc(m, cf * CFrame.new(0, -1.5, 0), radius, 3, { Color = Color3.fromRGB(226, 214, 190), Material = Enum.Material.Marble })
	disc(m, cf * CFrame.new(0, -4, 0), radius * 0.85, 3, { Color = Color3.fromRGB(150, 130, 110), Material = Enum.Material.Slate })
	disc(m, cf * CFrame.new(0, -7.5, 0), radius * 0.6, 4, { Color = Color3.fromRGB(120, 104, 90), Material = Enum.Material.Slate })
	disc(m, cf * CFrame.new(0, -11.5, 0), radius * 0.3, 4, { Color = Color3.fromRGB(100, 86, 76), Material = Enum.Material.Slate })
	disc(m, cf * CFrame.new(0, 0.03, 0), radius - 1.5, 0.1, { Color = Color3.fromRGB(255, 205, 90), Material = Enum.Material.Neon, CanCollide = false, Transparency = 0.2 })
	disc(m, cf * CFrame.new(0, 0.06, 0), radius - 2.2, 0.1, { Color = Color3.fromRGB(236, 226, 204), Material = Enum.Material.Marble, CanCollide = false })
end

local function templeColumn(m: Model, cf: CFrame, height: number)
	local stone = Color3.fromRGB(240, 234, 220)
	part(m, { Size = Vector3.new(5, 1, 5), CFrame = cf * CFrame.new(0, 0.5, 0), Color = stone, Material = Enum.Material.Marble })
	column(m, cf * CFrame.new(0, 1, 0), 1.6, height, { Color = stone, Material = Enum.Material.Marble })
	part(m, { Size = Vector3.new(5, 1, 5), CFrame = cf * CFrame.new(0, height + 1.5, 0), Color = stone, Material = Enum.Material.Marble })
	local flame = part(m, {
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.4, 2.4, 2.4),
		CFrame = cf * CFrame.new(0, height + 3.4, 0),
		Color = Color3.fromRGB(255, 190, 70),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	light(flame, flame.Color, 30, 2)
end

local function buildSkyTemple(origin: CFrame): Model
	local m = Instance.new("Model")
	m.Name = "Sky Temple"
	local gold = Color3.fromRGB(255, 205, 90)

	island(m, origin, 34)
	-- Temple at the centre: raised dais and columns
	column(m, origin, 14, 2, { Color = Color3.fromRGB(214, 200, 174), Material = Enum.Material.Marble })
	column(m, origin * CFrame.new(0, 2, 0), 11, 2, { Color = Color3.fromRGB(226, 214, 190), Material = Enum.Material.Marble })
	for i = 0, 5 do
		local a = (i / 6) * math.pi * 2
		templeColumn(m, origin * CFrame.new(math.sin(a) * 22, 0, math.cos(a) * 22), 14)
	end
	local sun = part(m, {
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(7, 7, 7),
		CFrame = origin * CFrame.new(0, 14, 0),
		Color = gold,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	light(sun, gold, 60, 2.5)
	CollectionService:AddTag(sun, "Spinner")

	local spawns = spawnsFolder(m)
	for i = 0, 3 do
		local rot = origin * CFrame.Angles(0, i * math.pi / 2, 0)
		-- Outer island
		local isl = rot * CFrame.new(0, 0, -78)
		island(m, isl, 20)
		templeColumn(m, isl * CFrame.new(-11, 0, -8), 10)
		templeColumn(m, isl * CFrame.new(11, 0, -8), 10)
		part(m, { Size = Vector3.new(10, 5, 2), CFrame = isl * CFrame.new(0, 2.5, 4), Color = Color3.fromRGB(214, 200, 174), Material = Enum.Material.Marble })
		jumpPad(m, isl * CFrame.new(0, 0.3, -10), 85, gold)
		spawnPoint(spawns, CFrame.lookAt((isl * CFrame.new(-6, 3, 0)).Position, Vector3.new(origin.X, origin.Y + 3, origin.Z)))
		spawnPoint(spawns, CFrame.lookAt((isl * CFrame.new(6, 3, 0)).Position, Vector3.new(origin.X, origin.Y + 3, origin.Z)))
		-- Bridge from the centre
		part(m, { Name = "Bridge", Size = Vector3.new(10, 1.2, 28), CFrame = rot * CFrame.new(0, -0.6, -46), Color = Color3.fromRGB(200, 186, 160), Material = Enum.Material.Marble })
		for s = -1, 1, 2 do
			part(m, { Size = Vector3.new(0.6, 1.2, 28), CFrame = rot * CFrame.new(s * 5.3, 0.6, -46), Color = gold, Material = Enum.Material.Neon })
		end
		-- Stepping stones to the next island (risky shortcut)
		local diag = origin * CFrame.Angles(0, i * math.pi / 2 + math.pi / 4, 0)
		for k = -2, 2 do
			local stone = diag * CFrame.new(k * 13, 1 - math.abs(k) * 0.5, -58)
			disc(m, stone, 5, 1.5, { Color = Color3.fromRGB(226, 214, 190), Material = Enum.Material.Marble })
			disc(m, stone * CFrame.new(0, -2, 0), 3, 2.5, { Color = Color3.fromRGB(130, 112, 96), Material = Enum.Material.Slate })
		end
	end
	ringSpawns(spawns, origin, 28, 4, 3)

	-- Drifting clouds below
	for i = 1, 14 do
		local a = i * 2.399
		local r = 40 + (i * 37) % 90
		blob(m, {
			Size = Vector3.new(40 + (i * 13) % 30, 14, 30 + (i * 7) % 20),
			CFrame = origin * CFrame.new(math.sin(a) * r, -34 - (i % 4) * 5, math.cos(a) * r),
			Color = Color3.fromRGB(255, 255, 255),
			Material = Enum.Material.SmoothPlastic,
			Transparency = 0.35,
			CanCollide = false,
			CastShadow = false,
		})
	end
	return m
end

----------------------------------------------------------------------
-- MAP 3: FROST YARD
----------------------------------------------------------------------
local function pine(m: Model, cf: CFrame, scale: number)
	column(m, cf, 0.9 * scale, 4 * scale, { Color = Color3.fromRGB(92, 64, 46), Material = Enum.Material.Wood })
	for i = 0, 3 do
		local r = (5 - i * 1.1) * scale
		disc(m, cf * CFrame.new(0, (4 + i * 2.6) * scale, 0), r, 2.4 * scale, { Color = Color3.fromRGB(38, 110, 84), Material = Enum.Material.Grass, CanCollide = i == 0 })
		disc(m, cf * CFrame.new(0, (5.3 + i * 2.6) * scale, 0), r * 0.8, 0.4 * scale, { Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow, CanCollide = false })
	end
end

local function crate(m: Model, cf: CFrame, size: number)
	part(m, { Size = Vector3.new(size, size, size), CFrame = cf * CFrame.new(0, size / 2, 0), Color = Color3.fromRGB(150, 104, 66), Material = Enum.Material.WoodPlanks })
	part(m, { Size = Vector3.new(size + 0.2, 0.5, size + 0.2), CFrame = cf * CFrame.new(0, size + 0.2, 0), Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })
end

local function buildFrostYard(origin: CFrame): Model
	local m = Instance.new("Model")
	m.Name = "Frost Yard"
	local ice = Color3.fromRGB(150, 215, 255)
	local half = 62

	part(m, { Name = "Floor", Size = Vector3.new(half * 2, 4, half * 2), CFrame = origin * CFrame.new(0, -2, 0), Color = Color3.fromRGB(236, 244, 252), Material = Enum.Material.Snow })
	-- Slippery frozen lake in the middle
	local lake = disc(m, origin * CFrame.new(0, -0.9, 0), 26, 2, { Name = "Ice", Color = ice, Material = Enum.Material.Ice, Reflectance = 0.15 })
	lake.CustomPhysicalProperties = PhysicalProperties.new(0.9, 0.04, 0, 100, 1)
	ring(m, origin, 26.5, 28, 0.6, 1.4, { Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })

	-- Stone walls with icy tops
	for i = 0, 3 do
		local cf = origin * CFrame.Angles(0, i * math.pi / 2, 0) * CFrame.new(0, 0, -half)
		part(m, { Size = Vector3.new(half * 2 + 4, 14, 4), CFrame = cf * CFrame.new(0, 7, 0), Color = Color3.fromRGB(96, 108, 130), Material = Enum.Material.Cobblestone })
		part(m, { Size = Vector3.new(half * 2 + 4, 1, 5), CFrame = cf * CFrame.new(0, 14.5, 0), Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })
		part(m, { Size = Vector3.new(half * 2 + 4, 70, 1), CFrame = cf * CFrame.new(0, 50, 0), Transparency = 1, Name = "Barrier" })
		-- Corner watchtower
		local corner = cf * CFrame.new(half, 0, 0)
		column(m, corner, 6, 22, { Color = Color3.fromRGB(84, 96, 118), Material = Enum.Material.Cobblestone })
		column(m, corner * CFrame.new(0, 22, 0), 7.5, 1.5, { Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })
		local lamp = part(m, { Shape = Enum.PartType.Ball, Size = Vector3.new(3, 3, 3), CFrame = corner * CFrame.new(0, 26, 0), Color = ice, Material = Enum.Material.Neon, CanCollide = false })
		light(lamp, ice, 60, 2.4)
	end

	-- Cabins you can run on top of, with ramps
	for i = 0, 1 do
		local cf = origin * CFrame.Angles(0, i * math.pi, 0) * CFrame.new(-36, 0, -36)
		part(m, { Size = Vector3.new(18, 9, 14), CFrame = cf * CFrame.new(0, 4.5, 0), Color = Color3.fromRGB(124, 84, 58), Material = Enum.Material.WoodPlanks })
		part(m, { Size = Vector3.new(19.5, 1, 15.5), CFrame = cf * CFrame.new(0, 9.5, 0), Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })
		part(m, { Size = Vector3.new(4, 5, 0.4), CFrame = cf * CFrame.new(0, 3, 7.1), Color = Color3.fromRGB(255, 200, 110), Material = Enum.Material.Neon })
		wedge(m, { Size = Vector3.new(7, 10, 14), CFrame = cf * CFrame.new(16, 5, 0) * CFrame.Angles(0, -math.pi / 2, 0), Color = Color3.fromRGB(236, 244, 252), Material = Enum.Material.Snow })
		local win = part(m, { Size = Vector3.new(1, 1, 1), CFrame = cf * CFrame.new(0, 4, 10), Transparency = 1, CanCollide = false })
		light(win, Color3.fromRGB(255, 200, 110), 26, 2)
	end

	-- Crate stacks
	local crates = {
		{ 30, -20, 6 }, { 36, -20, 5 }, { 31, -26, 5 }, { -30, 22, 6 }, { -36, 24, 5 }, { -29, 29, 4 },
		{ 0, 42, 6 }, { 6, 44, 5 }, { 0, -42, 6 }, { -6, -44, 5 }, { 44, 30, 6 }, { -44, -30, 6 },
	}
	for i, c in crates do
		crate(m, origin * CFrame.new(c[1], 0, c[2]) * CFrame.Angles(0, i * 0.4, 0), c[3])
	end
	crate(m, origin * CFrame.new(31, 6, -21), 4)
	crate(m, origin * CFrame.new(-31, 6, 23), 4)

	-- Snow mounds, pines and ice spikes
	for i = 1, 8 do
		local a = i * 0.785 + 0.3
		blob(m, { Size = Vector3.new(12, 6, 12), CFrame = origin * CFrame.new(math.sin(a) * 52, -0.6, math.cos(a) * 52), Color = Color3.fromRGB(240, 248, 255), Material = Enum.Material.Snow })
	end
	local pines = { { 50, 8 }, { -50, -8 }, { 12, 54 }, { -12, -54 }, { 52, -44 }, { -52, 44 }, { 24, -52 }, { -24, 52 } }
	for i, p in pines do
		pine(m, origin * CFrame.new(p[1], 0, p[2]), 1 + (i % 3) * 0.25)
	end
	for i = 0, 5 do
		local a = (i / 6) * math.pi * 2
		local cf = origin * CFrame.new(math.sin(a) * 31, 0, math.cos(a) * 31)
		local spike = wedge(m, { Size = Vector3.new(3, 9, 3), CFrame = cf * CFrame.new(0, 4.5, 0) * CFrame.Angles(0, a, 0), Color = ice, Material = Enum.Material.Ice, Transparency = 0.2 })
		wedge(m, { Size = Vector3.new(3, 9, 3), CFrame = spike.CFrame * CFrame.new(0, 0, 3) * CFrame.Angles(0, math.pi, 0), Color = ice, Material = Enum.Material.Ice, Transparency = 0.2 })
	end

	jumpPad(m, origin * CFrame.new(44, 0.3, -44), 80, ice)
	jumpPad(m, origin * CFrame.new(-44, 0.3, 44), 80, ice)

	ringSpawns(spawnsFolder(m), origin, 46, 12, 3)
	return m
end

MapBuilder.Maps = {
	{
		Name = "Neon Arena",
		Build = buildNeonArena,
		KillY = -30,
		Lighting = {
			ClockTime = 0,
			Brightness = 1.5,
			Ambient = Color3.fromRGB(70, 50, 110),
			OutdoorAmbient = Color3.fromRGB(50, 40, 90),
			EnvironmentDiffuseScale = 0.4,
			EnvironmentSpecularScale = 1,
		},
		Atmosphere = { Density = 0.32, Color = Color3.fromRGB(110, 60, 170), Decay = Color3.fromRGB(40, 20, 80), Haze = 1.5, Glare = 0 },
	},
	{
		Name = "Sky Temple",
		Build = buildSkyTemple,
		KillY = -22,
		Lighting = {
			ClockTime = 16.6,
			Brightness = 2.6,
			Ambient = Color3.fromRGB(120, 100, 90),
			OutdoorAmbient = Color3.fromRGB(150, 130, 120),
			EnvironmentDiffuseScale = 1,
			EnvironmentSpecularScale = 1,
		},
		Atmosphere = { Density = 0.28, Color = Color3.fromRGB(255, 214, 170), Decay = Color3.fromRGB(255, 150, 100), Haze = 1.2, Glare = 0.4 },
	},
	{
		Name = "Frost Yard",
		Build = buildFrostYard,
		KillY = -30,
		Lighting = {
			ClockTime = 20.5,
			Brightness = 2,
			Ambient = Color3.fromRGB(90, 110, 150),
			OutdoorAmbient = Color3.fromRGB(100, 120, 170),
			EnvironmentDiffuseScale = 0.8,
			EnvironmentSpecularScale = 1,
		},
		Atmosphere = { Density = 0.36, Color = Color3.fromRGB(190, 215, 255), Decay = Color3.fromRGB(110, 140, 200), Haze = 2, Glare = 0 },
	},
} :: { MapDef }

MapBuilder.LobbyLighting = {
	Lighting = {
		ClockTime = 19.2,
		Brightness = 2,
		Ambient = Color3.fromRGB(80, 70, 120),
		OutdoorAmbient = Color3.fromRGB(90, 80, 140),
		EnvironmentDiffuseScale = 0.8,
		EnvironmentSpecularScale = 1,
	},
	Atmosphere = { Density = 0.3, Color = Color3.fromRGB(150, 120, 220), Decay = Color3.fromRGB(70, 50, 130), Haze = 1.4, Glare = 0.1 },
}

return MapBuilder
