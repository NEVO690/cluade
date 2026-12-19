-- Small 3D preview of a battle map, drawn in a ViewportFrame so the vote cards
-- show what each map looks like without needing uploaded thumbnails.
local MapPreview = {}

local function block(parent, size, position, color, material)
	local p = Instance.new("Part")
	p.Anchored = true
	p.Size = size
	p.Position = position
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = parent
	return p
end

-- Places a block and its mirror image, like the real map generator does.
local function pair(parent, size, position, color, material)
	block(parent, size, position, color, material)
	block(parent, size, Vector3.new(-position.X, position.Y, -position.Z), color, material)
end

local STYLE = {}

function STYLE.Rooftops(world, map, rng)
	for _ = 1, 6 do
		local w, h = rng:NextInteger(3, 6), rng:NextInteger(2, 5)
		local pos = Vector3.new(rng:NextInteger(4, 20), h / 2, rng:NextInteger(-12, 12))
		pair(world, Vector3.new(w, h, w), pos, map.Cover)
		pair(world, Vector3.new(w + 0.3, 0.4, w + 0.3), pos + Vector3.new(0, h / 2, 0), rng:NextNumber() < 0.5 and map.Accent or map.Accent2, Enum.Material.Neon)
	end
	for i = -3, 3 do
		local h = rng:NextInteger(14, 30)
		block(world, Vector3.new(8, h, 6), Vector3.new(i * 9, h / 2 - 8, -26), Color3.fromRGB(30, 32, 52))
		block(world, Vector3.new(1, 1, 0.3), Vector3.new(i * 9 + 1, h - 12, -22.9), map.Accent, Enum.Material.Neon)
	end
end

function STYLE.Harbor(world, map, rng)
	local colors = { map.Cover, map.Accent2, Color3.fromRGB(190, 60, 60), Color3.fromRGB(240, 200, 80) }
	for _ = 1, 7 do
		local long = rng:NextNumber() < 0.5
		local size = long and Vector3.new(8, 3, 3) or Vector3.new(3, 3, 8)
		local pos = Vector3.new(rng:NextInteger(4, 20), 1.5, rng:NextInteger(-12, 12))
		pair(world, size, pos, colors[rng:NextInteger(1, #colors)])
		if rng:NextNumber() < 0.4 then
			pair(world, size, pos + Vector3.new(0, 3, 0), colors[rng:NextInteger(1, #colors)])
		end
	end
	for _ = 1, 5 do
		local h = rng:NextInteger(3, 7)
		pair(world, Vector3.new(1.5, h, 1.5), Vector3.new(rng:NextInteger(2, 22), h / 2, rng:NextInteger(-14, 14)), map.Accent, Enum.Material.Glacier)
	end
end

function STYLE.Volcano(world, map, rng)
	for _ = 1, 7 do
		local s, h = rng:NextInteger(3, 6), rng:NextInteger(2, 6)
		pair(world, Vector3.new(s, h, s), Vector3.new(rng:NextInteger(5, 20), h / 2, rng:NextInteger(-12, 12)), map.Cover)
	end
	for _ = 1, 3 do
		pair(world, Vector3.new(rng:NextInteger(5, 8), 0.3, rng:NextInteger(5, 8)), Vector3.new(rng:NextInteger(5, 18), 0.2, rng:NextInteger(-11, 11)), map.Accent, Enum.Material.Neon)
	end
	block(world, Vector3.new(6, 0.3, 6), Vector3.new(0, 0.2, 0), map.Accent2, Enum.Material.Neon)
end

function STYLE.Temple(world, map, rng)
	for i = 1, 5 do
		for _, z in ipairs({ -9, 9 }) do
			pair(world, Vector3.new(1.6, 9, 1.6), Vector3.new(2 + i * 4, 4.5, z), map.Cover)
			pair(world, Vector3.new(2.4, 0.6, 2.4), Vector3.new(2 + i * 4, 9.3, z), map.Accent, Enum.Material.Neon)
		end
	end
	for _ = 1, 3 do
		local w = rng:NextInteger(5, 7)
		pair(world, Vector3.new(w, 0.6, w), Vector3.new(rng:NextInteger(6, 18), 3, rng:NextInteger(-5, 5)), map.Floor)
	end
	block(world, Vector3.new(5, 0.4, 5), Vector3.new(0, 0.3, 0), map.Accent2, Enum.Material.Neon)
end

function STYLE.Scrapyard(world, map, rng)
	local colors = { map.Cover, Color3.fromRGB(96, 96, 104), Color3.fromRGB(150, 60, 50), Color3.fromRGB(70, 110, 120) }
	for _ = 1, 6 do
		local base = Vector3.new(rng:NextInteger(4, 20), 0, rng:NextInteger(-12, 12))
		local y = 0
		for _ = 1, rng:NextInteger(2, 4) do
			local size = Vector3.new(rng:NextInteger(2, 5), rng:NextInteger(1, 2), rng:NextInteger(2, 5))
			pair(world, size, base + Vector3.new(0, y + size.Y / 2, 0), colors[rng:NextInteger(1, #colors)])
			y += size.Y
		end
	end
	pair(world, Vector3.new(1.2, 14, 1.2), Vector3.new(16, 7, -14), map.Accent)
	pair(world, Vector3.new(12, 1, 1), Vector3.new(10.5, 13.5, -14), map.Accent)
end

-- Fills `viewport` (a ViewportFrame) with a miniature of `map` (an entry of Maps.Info).
function MapPreview.Show(viewport, map)
	viewport:ClearAllChildren()
	local world = Instance.new("WorldModel")
	world.Parent = viewport
	local rng = Random.new(#map.Id * 7919 + string.byte(map.Id, 1) * 31)

	block(world, Vector3.new(52, 1, 34), Vector3.new(0, -0.5, 0), map.Floor)
	block(world, Vector3.new(52, 0.3, 0.5), Vector3.new(0, 0.15, 16.7), map.Accent, Enum.Material.Neon)
	block(world, Vector3.new(52, 0.3, 0.5), Vector3.new(0, 0.15, -16.7), map.Accent, Enum.Material.Neon)
	block(world, Vector3.new(4, 0.2, 14), Vector3.new(-23, 0.1, 0), Color3.fromRGB(0, 162, 255), Enum.Material.Neon)
	block(world, Vector3.new(4, 0.2, 14), Vector3.new(23, 0.1, 0), Color3.fromRGB(255, 62, 80), Enum.Material.Neon)
	local style = STYLE[map.Style]
	if style then
		style(world, map, rng)
	end

	local camera = Instance.new("Camera")
	camera.FieldOfView = 40
	camera.CFrame = CFrame.lookAt(Vector3.new(26, 30, 44), Vector3.new(0, 2, 0))
	camera.Parent = viewport
	viewport.CurrentCamera = camera
	viewport.BackgroundColor3 = map.Fog
	viewport.Ambient = map.Ambient:Lerp(Color3.new(1, 1, 1), 0.35)
	viewport.LightColor = Color3.new(1, 1, 1)
	viewport.LightDirection = Vector3.new(-1, -2, -1)
end

return MapPreview
