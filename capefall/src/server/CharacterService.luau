-- Spawns fighters (players and bots) and dresses the rig as the chosen character.
--
-- Default look: a blank R15 rig recoloured and fitted with costume parts.
-- To use your own Blender model instead, import the FBX into Studio and put the
-- rigged Model (needs a Humanoid + HumanoidRootPart) in
-- ServerStorage.CharacterModels, named after the character id (e.g. "VoltKid").
local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Characters = require(Shared.Characters)
local Rarities = require(Shared.Rarities)

local CharacterService = {}

-- Set by the round system: function(model, player?)
CharacterService.OnDeath = nil

-- Characters are classic blocky Roblox avatars; builds only nudge the scale.
local BUILD_SCALE = {
	Slim = { Width = 0.94, Depth = 0.95, Height = 1.0 },
	Normal = { Width = 1, Depth = 1, Height = 1 },
	Bulk = { Width = 1.12, Depth = 1.08, Height = 1.04 },
}

local function describe(def)
	local d = Instance.new("HumanoidDescription")
	d.HeadColor = def.Skin
	d.TorsoColor = def.Primary
	d.LeftArmColor = def.Primary
	d.RightArmColor = def.Primary
	d.LeftLegColor = def.Secondary
	d.RightLegColor = def.Secondary
	local s = BUILD_SCALE[def.Build] or BUILD_SCALE.Normal
	d.WidthScale = s.Width
	d.DepthScale = s.Depth
	d.HeightScale = s.Height
	return d
end

local function piece(model, limbName, size, offset, color, opts)
	local limb = model:FindFirstChild(limbName)
	if not limb then
		return nil
	end
	opts = opts or {}
	local p = Instance.new("Part")
	p.Name = "Costume"
	p.Size = size
	p.Color = color
	p.Material = opts.Material or Enum.Material.SmoothPlastic
	p.Transparency = opts.Transparency or 0
	p.Shape = opts.Shape or Enum.PartType.Block
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.Massless = true
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.CFrame = limb.CFrame * offset
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = limb
	weld.Part1 = p
	weld.Parent = p
	p.Parent = model
	return p
end

local rad = math.rad
local NEON = { Material = Enum.Material.Neon }

local ACCESSORY = {
	Cape = function(m, def)
		piece(m, "UpperTorso", Vector3.new(2.1, 3.4, 0.12), CFrame.new(0, -1.0, 0.72) * CFrame.Angles(rad(12), 0, 0), def.Secondary, { Material = Enum.Material.Fabric })
		piece(m, "UpperTorso", Vector3.new(2.2, 0.3, 0.5), CFrame.new(0, 0.72, 0.35), def.Secondary)
	end,
	Shoulders = function(m, def)
		piece(m, "RightUpperArm", Vector3.new(1.35, 0.7, 1.35), CFrame.new(0.1, 0.45, 0), def.Secondary, { Material = Enum.Material.Metal })
		piece(m, "LeftUpperArm", Vector3.new(1.35, 0.7, 1.35), CFrame.new(-0.1, 0.45, 0), def.Secondary, { Material = Enum.Material.Metal })
	end,
	Visor = function(m, def)
		piece(m, "Head", Vector3.new(1.16, 0.26, 0.3), CFrame.new(0, 0.12, -0.5), def.Glow, NEON)
	end,
	Mask = function(m, def)
		piece(m, "Head", Vector3.new(1.24, 0.38, 1.24), CFrame.new(0, 0.14, 0), def.Secondary)
		piece(m, "Head", Vector3.new(0.26, 0.12, 0.1), CFrame.new(-0.25, 0.14, -0.62), def.Glow, NEON)
		piece(m, "Head", Vector3.new(0.26, 0.12, 0.1), CFrame.new(0.25, 0.14, -0.62), def.Glow, NEON)
	end,
	Hood = function(m, def)
		piece(m, "Head", Vector3.new(1.36, 0.4, 1.36), CFrame.new(0, 0.55, 0.04), def.Secondary, { Material = Enum.Material.Fabric })
		piece(m, "Head", Vector3.new(1.36, 1.25, 0.3), CFrame.new(0, 0.05, 0.58), def.Secondary, { Material = Enum.Material.Fabric })
		piece(m, "Head", Vector3.new(0.2, 1.0, 1.1), CFrame.new(-0.6, 0.1, 0.1), def.Secondary, { Material = Enum.Material.Fabric })
		piece(m, "Head", Vector3.new(0.2, 1.0, 1.1), CFrame.new(0.6, 0.1, 0.1), def.Secondary, { Material = Enum.Material.Fabric })
	end,
	Horns = function(m, def)
		piece(m, "Head", Vector3.new(0.22, 0.85, 0.22), CFrame.new(-0.45, 0.85, 0) * CFrame.Angles(0, 0, rad(22)), def.Glow, NEON)
		piece(m, "Head", Vector3.new(0.22, 0.85, 0.22), CFrame.new(0.45, 0.85, 0) * CFrame.Angles(0, 0, rad(-22)), def.Glow, NEON)
	end,
	Halo = function(m, def)
		piece(m, "Head", Vector3.new(0.1, 1.5, 1.5), CFrame.new(0, 1.15, 0) * CFrame.Angles(0, 0, rad(90)), def.Glow,
			{ Material = Enum.Material.Neon, Shape = Enum.PartType.Cylinder, Transparency = 0.35 })
	end,
	Crown = function(m, def)
		piece(m, "Head", Vector3.new(1.2, 0.22, 1.2), CFrame.new(0, 0.72, 0), def.Glow, NEON)
		for i = 0, 3 do
			local a = rad(i * 90 + 45)
			piece(m, "Head", Vector3.new(0.2, 0.5, 0.2), CFrame.new(math.cos(a) * 0.62, 1.0, math.sin(a) * 0.62), def.Glow, NEON)
		end
	end,
	Spikes = function(m, def)
		for i = -1, 1 do
			piece(m, "UpperTorso", Vector3.new(0.25, 0.9, 0.25), CFrame.new(i * 0.55, 0.4, 0.75) * CFrame.Angles(rad(-45), 0, 0), def.Glow, NEON)
		end
	end,
	Wings = function(m, def)
		local o = { Material = Enum.Material.Neon, Transparency = 0.25 }
		piece(m, "UpperTorso", Vector3.new(3.0, 1.1, 0.1), CFrame.new(-1.9, 0.9, 0.7) * CFrame.Angles(0, rad(-20), rad(-28)), def.Glow, o)
		piece(m, "UpperTorso", Vector3.new(3.0, 1.1, 0.1), CFrame.new(1.9, 0.9, 0.7) * CFrame.Angles(0, rad(20), rad(28)), def.Glow, o)
		piece(m, "UpperTorso", Vector3.new(2.2, 0.8, 0.1), CFrame.new(-1.5, -0.2, 0.7) * CFrame.Angles(0, rad(-20), rad(-8)), def.Glow, o)
		piece(m, "UpperTorso", Vector3.new(2.2, 0.8, 0.1), CFrame.new(1.5, -0.2, 0.7) * CFrame.Angles(0, rad(20), rad(8)), def.Glow, o)
	end,
	Antenna = function(m, def)
		piece(m, "Head", Vector3.new(0.12, 0.8, 0.12), CFrame.new(0.35, 0.95, 0) * CFrame.Angles(0, 0, rad(-12)), def.Glow, NEON)
	end,
}

-- Blocky Roblox-style hair built from parts, sitting on the head.
local HAIR = {
	Short = function(m, c)
		piece(m, "Head", Vector3.new(1.3, 0.42, 1.3), CFrame.new(0, 0.5, 0.02), c)
		piece(m, "Head", Vector3.new(1.3, 0.55, 0.28), CFrame.new(0, 0.1, 0.56), c)
	end,
	Spiky = function(m, c)
		piece(m, "Head", Vector3.new(1.3, 0.36, 1.3), CFrame.new(0, 0.5, 0.02), c)
		for i = -2, 2 do
			piece(m, "Head", Vector3.new(0.3, 0.6, 0.3), CFrame.new(i * 0.26, 0.85, (i % 2) * 0.25 - 0.1) * CFrame.Angles(rad(-18), 0, rad(i * -12)), c)
		end
		piece(m, "Head", Vector3.new(0.9, 0.3, 0.3), CFrame.new(0, 0.5, -0.62) * CFrame.Angles(rad(-25), 0, 0), c)
	end,
	Mohawk = function(m, c)
		piece(m, "Head", Vector3.new(0.34, 0.7, 1.35), CFrame.new(0, 0.82, 0.05), c)
		piece(m, "Head", Vector3.new(0.34, 0.5, 0.3), CFrame.new(0, 0.2, 0.68), c)
	end,
	Long = function(m, c)
		piece(m, "Head", Vector3.new(1.32, 0.42, 1.32), CFrame.new(0, 0.5, 0.02), c)
		piece(m, "Head", Vector3.new(1.32, 1.7, 0.32), CFrame.new(0, -0.45, 0.58), c)
		piece(m, "Head", Vector3.new(0.22, 1.2, 0.8), CFrame.new(-0.62, -0.1, 0.2), c)
		piece(m, "Head", Vector3.new(0.22, 1.2, 0.8), CFrame.new(0.62, -0.1, 0.2), c)
	end,
	Swept = function(m, c)
		piece(m, "Head", Vector3.new(1.3, 0.4, 1.3), CFrame.new(0, 0.5, 0.02), c)
		piece(m, "Head", Vector3.new(1.1, 0.34, 0.7), CFrame.new(0.14, 0.72, -0.34) * CFrame.Angles(rad(-14), 0, rad(-10)), c)
		piece(m, "Head", Vector3.new(1.3, 0.5, 0.28), CFrame.new(0, 0.12, 0.56), c)
	end,
}

local CLASSIC_FACE = "rbxasset://textures/face.png"

local function dress(model, def)
	-- Classic Roblox face
	local head = model:FindFirstChild("Head")
	if head and not head:FindFirstChildWhichIsA("Decal") and not head:FindFirstChildWhichIsA("FaceControls") then
		local face = Instance.new("Decal")
		face.Name = "face"
		face.Face = Enum.NormalId.Front
		face.Texture = CLASSIC_FACE
		face.Parent = head
	end
	local hair = HAIR[def.Hair]
	if hair then
		hair(model, def.HairColor)
	end
	-- Classic Shirt / Pants when texture ids are provided
	if def.Shirt ~= "" then
		local shirt = Instance.new("Shirt")
		shirt.ShirtTemplate = def.Shirt
		shirt.Parent = model
	end
	if def.Pants ~= "" then
		local pants = Instance.new("Pants")
		pants.PantsTemplate = def.Pants
		pants.Parent = model
	end
	-- Suit details: stripe down the chest, collar, sleeve and leg trims
	piece(model, "UpperTorso", Vector3.new(2.04, 0.3, 1.04), CFrame.new(0, 0.62, 0), def.Secondary)
	piece(model, "UpperTorso", Vector3.new(0.34, 1.5, 0.08), CFrame.new(-0.72, 0, -0.5), def.Secondary)
	piece(model, "UpperTorso", Vector3.new(0.34, 1.5, 0.08), CFrame.new(0.72, 0, -0.5), def.Secondary)
	piece(model, "RightUpperArm", Vector3.new(1.06, 0.22, 1.06), CFrame.new(0, -0.3, 0), def.Glow, NEON)
	piece(model, "LeftUpperArm", Vector3.new(1.06, 0.22, 1.06), CFrame.new(0, -0.3, 0), def.Glow, NEON)
	piece(model, "RightLowerLeg", Vector3.new(1.06, 0.2, 1.06), CFrame.new(0, 0.35, 0), def.Primary)
	piece(model, "LeftLowerLeg", Vector3.new(1.06, 0.2, 1.06), CFrame.new(0, 0.35, 0), def.Primary)
	-- Always: chest emblem, belt, gloves, boots
	piece(model, "UpperTorso", Vector3.new(0.7, 0.7, 0.12), CFrame.new(0, 0.15, -0.52) * CFrame.Angles(0, 0, rad(45)), def.Glow, NEON)
	piece(model, "LowerTorso", Vector3.new(2.08, 0.32, 1.08), CFrame.new(0, 0.1, 0), def.Secondary)
	piece(model, "RightHand", Vector3.new(1.08, 0.5, 1.08), CFrame.new(), def.Secondary)
	piece(model, "LeftHand", Vector3.new(1.08, 0.5, 1.08), CFrame.new(), def.Secondary)
	piece(model, "RightFoot", Vector3.new(1.1, 0.5, 1.15), CFrame.new(), def.Primary)
	piece(model, "LeftFoot", Vector3.new(1.1, 0.5, 1.15), CFrame.new(), def.Primary)
	for _, acc in ipairs(def.Acc) do
		local build = ACCESSORY[acc]
		if build then
			build(model, def)
		end
	end
	-- Mythic and above glow
	local root = model:FindFirstChild("HumanoidRootPart")
	if root and Rarities.Rank[def.Rarity] >= Rarities.Rank.Mythic then
		local light = Instance.new("PointLight")
		light.Color = def.Glow
		light.Range = 12
		light.Brightness = 1.5
		light.Parent = root
		local aura = Instance.new("ParticleEmitter")
		aura.Texture = "rbxasset://textures/particles/sparkles_main.dds"
		aura.Color = ColorSequence.new(def.Glow)
		aura.LightEmission = 1
		aura.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.5), NumberSequenceKeypoint.new(1, 0) })
		aura.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.2), NumberSequenceKeypoint.new(1, 1) })
		aura.Lifetime = NumberRange.new(0.8, 1.4)
		aura.Rate = 6 + (Rarities.Rank[def.Rarity] - Rarities.Rank.Mythic) * 5
		aura.Speed = NumberRange.new(1, 3)
		aura.SpreadAngle = Vector2.new(180, 180)
		aura.Parent = root
	end
end

local function nameTag(model, def, displayName, team)
	local head = model:FindFirstChild("Head")
	if not head then
		return
	end
	local gui = Instance.new("BillboardGui")
	gui.Name = "Tag"
	gui.Size = UDim2.fromOffset(220, 44)
	gui.StudsOffset = Vector3.new(0, 2.6, 0)
	gui.MaxDistance = 120
	gui.Adornee = head
	local top = Instance.new("TextLabel")
	top.BackgroundTransparency = 1
	top.Size = UDim2.new(1, 0, 0.55, 0)
	top.Font = Enum.Font.GothamBold
	top.TextScaled = true
	top.Text = displayName
	top.TextColor3 = team == "Villains" and Color3.fromRGB(255, 90, 90) or team == "Heroes" and Color3.fromRGB(90, 170, 255) or Color3.new(1, 1, 1)
	top.TextStrokeTransparency = 0.4
	top.Parent = gui
	local bottom = Instance.new("TextLabel")
	bottom.BackgroundTransparency = 1
	bottom.Position = UDim2.new(0, 0, 0.55, 0)
	bottom.Size = UDim2.new(1, 0, 0.45, 0)
	bottom.Font = Enum.Font.GothamMedium
	bottom.TextScaled = true
	bottom.Text = def.Name
	bottom.TextColor3 = Rarities.Info[def.Rarity].Color
	bottom.TextStrokeTransparency = 0.4
	bottom.Parent = gui
	gui.Parent = head
end

local function finish(model, def, cframe, team, displayName, player)
	local hum = model:WaitForChild("Humanoid")
	hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
	hum.MaxHealth = def.Health
	hum.Health = def.Health
	hum.WalkSpeed = def.Speed
	hum.BreakJointsOnDeath = false
	model:SetAttribute("CharId", def.Id)
	model:SetAttribute("Team", team)
	model:SetAttribute("Ult", 0)
	if not model:GetAttribute("CustomModel") then
		dress(model, def)
	end
	nameTag(model, def, displayName, team)
	model:PivotTo(cframe)
	hum.Died:Once(function()
		if CharacterService.OnDeath then
			CharacterService.OnDeath(model, player)
		end
	end)
end

local function customModel(def)
	local folder = ServerStorage:FindFirstChild("CharacterModels")
	local template = folder and folder:FindFirstChild(def.ModelName)
	if template and template:IsA("Model") and template:FindFirstChildOfClass("Humanoid") and template:FindFirstChild("HumanoidRootPart") then
		local clone = template:Clone()
		clone:SetAttribute("CustomModel", true)
		return clone
	end
	return nil
end

local function loadWithDescription(player, description)
	-- Newer engine versions rename the yielding call with an Async suffix.
	local ok, err = pcall(function()
		player:LoadCharacterWithHumanoidDescriptionAsync(description)
	end)
	if not ok then
		ok, err = pcall(function()
			player:LoadCharacterWithHumanoidDescription(description)
		end)
	end
	if not ok then
		warn("[Capefall] Could not spawn with a costume, using the plain avatar:", err)
		ok, err = pcall(function()
			player:LoadCharacter()
		end)
	end
	return ok, err
end

-- Spawns `player` as character `charId`. Yields. Returns the character model.
function CharacterService.SpawnPlayer(player, charId, cframe, team)
	local def = Characters.Get(charId) or Characters.List[1]
	local custom = customModel(def)
	if custom then
		local old = player.Character
		custom.Name = player.Name
		player.Character = custom
		custom.Parent = workspace
		if old then
			old:Destroy()
		end
	else
		local ok, err = loadWithDescription(player, describe(def))
		if not ok then
			warn("[Capefall] Spawn failed:", err)
			return nil
		end
	end
	local model = player.Character
	if not model or not player.Parent then
		return nil
	end
	local ok, err = pcall(finish, model, def, cframe, team, player.DisplayName, player)
	if not ok then
		warn("[Capefall] Costume error:", err)
		pcall(function()
			model:PivotTo(cframe)
		end)
	end
	return model
end

-- Spawns an AI fighter. Yields. Returns the model.
function CharacterService.SpawnBot(charId, cframe, team, parent)
	local def = Characters.Get(charId)
	local model = customModel(def)
	if not model then
		local ok, result = pcall(function()
			return Players:CreateHumanoidModelFromDescriptionAsync(describe(def), Enum.HumanoidRigType.R15)
		end)
		if not ok or not result then
			ok, result = pcall(function()
				return Players:CreateHumanoidModelFromDescription(describe(def), Enum.HumanoidRigType.R15)
			end)
		end
		if not ok or not result then
			warn("[Capefall] Bot spawn failed:", result)
			return nil
		end
		model = result
	end
	model.Name = "[BOT] " .. def.Name
	model:SetAttribute("Bot", true)
	model.Parent = parent or workspace
	local ok, err = pcall(finish, model, def, cframe, team, model.Name, nil)
	if not ok then
		warn("[Capefall] Bot costume error:", err)
		model:Destroy()
		return nil
	end
	return model
end

return CharacterService
