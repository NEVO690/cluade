--!nonstrict
-- TAG BLITZ server: data, shop, rounds, tagging, abilities and bots.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")
local DataStoreService = game:GetService("DataStoreService")
local PathfindingService = game:GetService("PathfindingService")
local CollectionService = game:GetService("CollectionService")
local Debris = game:GetService("Debris")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local MapBuilder = require(script.Parent:WaitForChild("MapBuilder"))

local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local StateRemote = Remotes:WaitForChild("State") :: RemoteEvent
local EffectRemote = Remotes:WaitForChild("Effect") :: RemoteEvent
local AbilityRemote = Remotes:WaitForChild("UseAbility") :: RemoteEvent
local DeflectRemote = Remotes:WaitForChild("Deflect") :: RemoteEvent
local ShopRemote = Remotes:WaitForChild("Shop") :: RemoteFunction

local LOBBY_ORIGIN = CFrame.new(0, 20, 0)
local ARENA_ORIGIN = CFrame.new(0, 20, 2000)

local function now(): number
	return workspace:GetServerTimeNow()
end

----------------------------------------------------------------------
-- World setup
----------------------------------------------------------------------
for _, child in workspace:GetChildren() do
	if child:IsA("SpawnLocation") or child.Name == "Baseplate" then
		child:Destroy()
	end
end

local lobby = MapBuilder.BuildLobby(LOBBY_ORIGIN)
lobby.Parent = workspace
local lobbySpawn = lobby:WaitForChild("LobbySpawn") :: SpawnLocation

local atmosphere = Lighting:FindFirstChildOfClass("Atmosphere") or Instance.new("Atmosphere")
atmosphere.Parent = Lighting
local bloom = Instance.new("BloomEffect")
bloom.Intensity = 0.6
bloom.Size = 30
bloom.Threshold = 1.1
bloom.Parent = Lighting
local cc = Instance.new("ColorCorrectionEffect")
cc.Saturation = 0.15
cc.Contrast = 0.08
cc.Parent = Lighting
Lighting.GlobalShadows = true

local function applyLighting(preset)
	for k, v in preset.Lighting do
		(Lighting :: any)[k] = v
	end
	for k, v in preset.Atmosphere do
		(atmosphere :: any)[k] = v
	end
end
applyLighting(MapBuilder.LobbyLighting)

----------------------------------------------------------------------
-- Player data
----------------------------------------------------------------------
local store
pcall(function()
	store = DataStoreService:GetDataStore("TagBlitz_v1")
end)

local profiles = {}

local function newProfile()
	return { Coins = Config.StartCoins, Wins = 0, Owned = { Dash = true }, Equipped = "Dash" }
end

local function syncProfile(player: Player)
	local profile = profiles[player]
	if not profile then
		return
	end
	player:SetAttribute("Coins", profile.Coins)
	player:SetAttribute("Wins", profile.Wins)
	player:SetAttribute("Equipped", profile.Equipped)
	local stats = player:FindFirstChild("leaderstats")
	if stats then
		(stats :: any).Wins.Value = profile.Wins;
		(stats :: any).Coins.Value = profile.Coins
	end
end

local function addCoins(player: Player?, amount: number)
	if player and profiles[player] then
		profiles[player].Coins += amount
		syncProfile(player)
	end
end

local function saveProfile(player: Player)
	local profile = profiles[player]
	if profile and store then
		pcall(function()
			store:SetAsync("u_" .. player.UserId, profile)
		end)
	end
end

local function onCharacter(character: Model)
	local hum = character:WaitForChild("Humanoid", 10) :: Humanoid?
	if hum then
		hum.WalkSpeed = Config.BaseSpeed
	end
end

local currentState: any = { Phase = "Intermission", T = Config.IntermissionTime }

local function onPlayerAdded(player: Player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local wins = Instance.new("IntValue")
	wins.Name = "Wins"
	wins.Parent = stats
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Parent = stats
	stats.Parent = player

	local profile = newProfile()
	if store then
		local ok, saved = pcall(function()
			return store:GetAsync("u_" .. player.UserId)
		end)
		if ok and type(saved) == "table" then
			profile.Coins = tonumber(saved.Coins) or profile.Coins
			profile.Wins = tonumber(saved.Wins) or 0
			if type(saved.Owned) == "table" then
				for id, owned in saved.Owned do
					if owned and Config.GetAbility(id) then
						profile.Owned[id] = true
					end
				end
			end
			if type(saved.Equipped) == "string" and profile.Owned[saved.Equipped] then
				profile.Equipped = saved.Equipped
			end
		end
	end
	if not player.Parent then
		return
	end
	profiles[player] = profile
	player:SetAttribute("InRound", false)
	syncProfile(player)

	player.CharacterAdded:Connect(onCharacter)
	if player.Character then
		task.spawn(onCharacter, player.Character)
	end
	StateRemote:FireClient(player, currentState)
end

Players.PlayerAdded:Connect(onPlayerAdded)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayerAdded, player)
end
Players.PlayerRemoving:Connect(function(player)
	saveProfile(player)
	profiles[player] = nil
end)
game:BindToClose(function()
	for _, player in Players:GetPlayers() do
		saveProfile(player)
	end
end)

local function shopState(player: Player)
	local profile = profiles[player]
	local owned = {}
	if profile then
		for id in profile.Owned do
			table.insert(owned, id)
		end
	end
	return { Owned = owned, Equipped = profile and profile.Equipped or "Dash", Coins = profile and profile.Coins or 0 }
end

ShopRemote.OnServerInvoke = function(player: Player, action: any, id: any)
	local profile = profiles[player]
	if not profile then
		return { Ok = false, Message = "Loading..." }
	end
	local result = { Ok = true, Message = "" }
	if action == "Buy" or action == "Equip" then
		local ability = type(id) == "string" and Config.GetAbility(id) or nil
		if not ability then
			result.Ok = false
			result.Message = "Unknown ability"
		elseif action == "Buy" then
			if profile.Owned[ability.Id] then
				result.Message = "Already owned"
			elseif profile.Coins < ability.Price then
				result.Ok = false
				result.Message = "Not enough coins"
			else
				profile.Coins -= ability.Price
				profile.Owned[ability.Id] = true
				profile.Equipped = ability.Id
				result.Message = ability.Name .. " unlocked!"
			end
		else
			if profile.Owned[ability.Id] then
				profile.Equipped = ability.Id
				result.Message = ability.Name .. " equipped"
			else
				result.Ok = false
				result.Message = "Not owned"
			end
		end
		syncProfile(player)
	end
	result.State = shopState(player)
	return result
end

----------------------------------------------------------------------
-- Round state
----------------------------------------------------------------------
local participants = {}
local it = nil
local passes = 0
local frozenStart = false
local roundActive = false
local curseEnd = 0
local curseDur = Config.CurseTime
local eliminatedCount = 0
local mapModel: Model? = nil
local mapDef = nil
local waypoints: { Vector3 } = {}

local function broadcast(state)
	currentState = state
	StateRemote:FireAllClients(state)
end

local function effect(data)
	EffectRemote:FireAllClients(data)
end

local function announce(text: string, color: Color3?)
	effect({ Kind = "Announce", Text = text, Color = color or Color3.new(1, 1, 1) })
end

local function aliveList()
	local list = {}
	for _, p in participants do
		if p.Alive then
			table.insert(list, p)
		end
	end
	return list
end

local function roundState()
	local alive = aliveList()
	return {
		Phase = "Round",
		Map = mapDef and mapDef.Name or "",
		It = it and it.Name or "",
		ItUserId = it and it.Player and it.Player.UserId or 0,
		CurseEnd = curseEnd,
		CurseDur = curseDur,
		Alive = #alive,
		Total = #participants,
	}
end

local function participantOf(player: Player)
	for _, p in participants do
		if p.Player == player then
			return p
		end
	end
	return nil
end

local function valid(p): boolean
	return p.Character.Parent ~= nil and p.Root.Parent ~= nil and p.Hum.Health > 0
end

local function updateSpeed(p)
	if not valid(p) then
		return
	end
	local t = now()
	local speed = Config.BaseSpeed
	if p == it then
		speed = math.min(Config.ItSpeedMax, Config.ItSpeed + passes * Config.ItSpeedPerPass)
	end
	if p.PhantomUntil > t then
		speed += 6
	end
	if p.SlowUntil > t then
		speed *= 0.45
	end
	if frozenStart or p.StunUntil > t then
		speed = 0
	end
	p.Hum.WalkSpeed = speed
end

local function clearItFx(p)
	for _, name in { "ItHighlight", "ItLight", "ItFlames" } do
		local fx = p.Character:FindFirstChild(name, true)
		if fx then
			fx:Destroy()
		end
	end
	if p.Player then
		p.Player:SetAttribute("IT", false)
	end
end

local function setIt(p)
	if it then
		clearItFx(it)
	end
	it = p
	if not p then
		return
	end
	local highlight = Instance.new("Highlight")
	highlight.Name = "ItHighlight"
	highlight.FillColor = Color3.fromRGB(255, 40, 60)
	highlight.FillTransparency = 0.55
	highlight.OutlineColor = Color3.fromRGB(255, 220, 220)
	highlight.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
	highlight.Parent = p.Character
	local light = Instance.new("PointLight")
	light.Name = "ItLight"
	light.Color = Color3.fromRGB(255, 50, 60)
	light.Range = 18
	light.Brightness = 3
	light.Parent = p.Root
	local flames = Instance.new("ParticleEmitter")
	flames.Name = "ItFlames"
	flames.Color = ColorSequence.new(Color3.fromRGB(255, 90, 60), Color3.fromRGB(160, 30, 200))
	flames.LightEmission = 1
	flames.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.6), NumberSequenceKeypoint.new(1, 0) })
	flames.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.2), NumberSequenceKeypoint.new(1, 1) })
	flames.Lifetime = NumberRange.new(0.4, 0.8)
	flames.Rate = 40
	flames.Speed = NumberRange.new(3, 6)
	flames.SpreadAngle = Vector2.new(30, 30)
	flames.Acceleration = Vector3.new(0, 8, 0)
	flames.Parent = p.Root
	if p.Player then
		p.Player:SetAttribute("IT", true)
	end
end

local function sendMove(p, kind: string, dir: Vector3)
	if p.IsBot then
		if valid(p) then
			if kind == "Dash" then
				p.Root.AssemblyLinearVelocity = dir * 95 + Vector3.new(0, 12, 0)
			elseif kind == "Leap" then
				p.Root.AssemblyLinearVelocity = dir * 35 + Vector3.new(0, 100, 0)
			elseif kind == "Knock" then
				p.Root.AssemblyLinearVelocity = dir * 70 + Vector3.new(0, 35, 0)
			end
		end
	elseif p.Player then
		EffectRemote:FireClient(p.Player, { Kind = "Move", Move = kind, Dir = dir })
	end
end

local function toLobby(character: Model)
	local angle = math.random() * math.pi * 2
	character:PivotTo(lobbySpawn.CFrame * CFrame.new(math.sin(angle) * 6, 4, math.cos(angle) * 6))
end

local function setGhost(p, on: boolean)
	for _, d in p.Character:GetDescendants() do
		if (d:IsA("BasePart") and d.Name ~= "HumanoidRootPart") or d:IsA("Decal") then
			if on then
				if d:GetAttribute("BaseT") == nil then
					d:SetAttribute("BaseT", d.Transparency)
				end
				d.Transparency = math.max(d.Transparency, 0.93)
			else
				local base = d:GetAttribute("BaseT")
				if base ~= nil then
					d.Transparency = base
					d:SetAttribute("BaseT", nil)
				end
			end
		end
	end
	p.Hum.DisplayDistanceType = if on then Enum.HumanoidDisplayDistanceType.None else Enum.HumanoidDisplayDistanceType.Viewer
end

----------------------------------------------------------------------
-- Abilities
----------------------------------------------------------------------
local function flatLook(p): Vector3
	local look = p.Root.CFrame.LookVector
	local flat = Vector3.new(look.X, 0, look.Z)
	if flat.Magnitude < 0.01 then
		return Vector3.new(0, 0, -1)
	end
	return flat.Unit
end

local function useAbility(p, dir: Vector3?)
	local t = now()
	if not roundActive or frozenStart or not p.Alive or not valid(p) then
		return
	end
	if p.AbilityReady > t or p.StunUntil > t then
		return
	end
	local ability = Config.GetAbility(p.Ability)
	if not ability then
		return
	end
	p.AbilityReady = t + ability.Cooldown
	if p.Player then
		EffectRemote:FireClient(p.Player, { Kind = "Cooldown", Slot = "Ability", Dur = ability.Cooldown })
	end

	local look = flatLook(p)
	if dir and dir.Magnitude > 0.1 then
		look = Vector3.new(dir.X, 0, dir.Z).Unit
	end
	local pos = p.Root.Position
	effect({ Kind = "Ability", Id = ability.Id, Pos = pos, Color = ability.Color })

	if ability.Id == "Dash" then
		sendMove(p, "Dash", look)
	elseif ability.Id == "Leap" then
		sendMove(p, "Leap", look)
	elseif ability.Id == "Blink" then
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		local ignore = {}
		for _, other in participants do
			table.insert(ignore, other.Character)
		end
		params.FilterDescendantsInstances = ignore
		local distance = 34
		local hit = workspace:Raycast(pos, look * distance, params)
		if hit then
			distance = math.max(0, (hit.Position - pos).Magnitude - 3)
		end
		-- Never blink into the void: shorten until there is ground below.
		while distance > 4 do
			local ground = workspace:Raycast(pos + look * distance + Vector3.new(0, 2, 0), Vector3.new(0, -40, 0), params)
			if ground then
				break
			end
			distance -= 6
		end
		local target = pos + look * math.max(distance, 0)
		p.Character:PivotTo(CFrame.new(target, target + look))
		effect({ Kind = "Ability", Id = "BlinkEnd", Pos = target, Color = ability.Color })
	elseif ability.Id == "Shield" then
		p.ShieldUntil = t + 2.5
		local bubble = Instance.new("Part")
		bubble.Name = "ShieldBubble"
		bubble.Shape = Enum.PartType.Ball
		bubble.Size = Vector3.new(9, 9, 9)
		bubble.Material = Enum.Material.ForceField
		bubble.Color = ability.Color
		bubble.CanCollide = false
		bubble.CanQuery = false
		bubble.CanTouch = false
		bubble.Massless = true
		bubble.CFrame = p.Root.CFrame
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = p.Root
		weld.Part1 = bubble
		weld.Parent = bubble
		bubble.Parent = p.Character
		Debris:AddItem(bubble, 2.5)
	elseif ability.Id == "Freeze" then
		for _, other in participants do
			if other ~= p and other.Alive and valid(other) and other.ShieldUntil <= t then
				if (other.Root.Position - pos).Magnitude <= 24 then
					other.SlowUntil = t + 3
					effect({ Kind = "Frozen", Char = other.Character })
				end
			end
		end
	elseif ability.Id == "Phantom" then
		p.PhantomUntil = t + 3
		setGhost(p, true)
		task.delay(3, function()
			if p.Character.Parent then
				setGhost(p, false)
			end
		end)
	end
end

local function useDeflect(p)
	local t = now()
	if not roundActive or frozenStart or not p.Alive or not valid(p) then
		return
	end
	if p.DeflectReady > t or p.StunUntil > t or p == it then
		return
	end
	p.DeflectUntil = t + Config.DeflectWindow
	p.DeflectReady = t + Config.DeflectCooldown
	if p.Player then
		EffectRemote:FireClient(p.Player, { Kind = "Cooldown", Slot = "Deflect", Dur = Config.DeflectCooldown })
	end
	effect({ Kind = "Stance", Char = p.Character })
end

AbilityRemote.OnServerEvent:Connect(function(player, dir)
	local p = participantOf(player)
	if p then
		useAbility(p, typeof(dir) == "Vector3" and dir or nil)
	end
end)

DeflectRemote.OnServerEvent:Connect(function(player)
	local p = participantOf(player)
	if p then
		useDeflect(p)
	end
end)

----------------------------------------------------------------------
-- Bots
----------------------------------------------------------------------
local BOT_NAMES = { "Blitz", "Nova", "Dash", "Pixel", "Zed", "Echo", "Vex", "Juno", "Orbit", "Flux" }

local function fallbackRig(): Model
	local model = Instance.new("Model")
	local color = Color3.fromHSV(math.random(), 0.6, 0.95)
	local function limb(name: string, size: Vector3, c: Color3): Part
		local part = Instance.new("Part")
		part.Name = name
		part.Size = size
		part.Color = c
		part.TopSurface = Enum.SurfaceType.Smooth
		part.BottomSurface = Enum.SurfaceType.Smooth
		part.CanCollide = false
		part.Parent = model
		return part
	end
	local function joint(name: string, a: BasePart, b: BasePart, c0: CFrame)
		local motor = Instance.new("Motor6D")
		motor.Name = name
		motor.Part0 = a
		motor.Part1 = b
		motor.C0 = c0
		motor.Parent = a
	end
	local root = limb("HumanoidRootPart", Vector3.new(2, 2, 1), color)
	root.Transparency = 1
	root.CanCollide = true
	local torso = limb("Torso", Vector3.new(2, 2, 1), color)
	torso.CanCollide = true
	local head = limb("Head", Vector3.new(1.2, 1.2, 1.2), Color3.fromRGB(255, 220, 180))
	local skin = Color3.fromRGB(255, 220, 180)
	local dark = Color3.fromRGB(40, 40, 60)
	joint("RootJoint", root, torso, CFrame.new())
	joint("Neck", torso, head, CFrame.new(0, 1.6, 0))
	joint("Left Shoulder", torso, limb("Left Arm", Vector3.new(1, 2, 1), skin), CFrame.new(-1.5, 0, 0))
	joint("Right Shoulder", torso, limb("Right Arm", Vector3.new(1, 2, 1), skin), CFrame.new(1.5, 0, 0))
	joint("Left Hip", torso, limb("Left Leg", Vector3.new(1, 2, 1), dark), CFrame.new(-0.5, -2, 0))
	joint("Right Hip", torso, limb("Right Leg", Vector3.new(1, 2, 1), dark), CFrame.new(0.5, -2, 0))
	local hum = Instance.new("Humanoid")
	hum.RigType = Enum.HumanoidRigType.R6
	hum.Parent = model
	model.PrimaryPart = root
	return model
end

local function createBotRig(): Model
	local result: Model? = nil
	local done = false
	task.spawn(function()
		local ok, model = pcall(function()
			local desc = Instance.new("HumanoidDescription")
			local color = Color3.fromHSV(math.random(), 0.55, 0.95)
			desc.HeadColor = Color3.fromRGB(255, 220, 180)
			desc.TorsoColor = color
			desc.LeftArmColor = color
			desc.RightArmColor = color
			desc.LeftLegColor = Color3.fromRGB(40, 40, 60)
			desc.RightLegColor = Color3.fromRGB(40, 40, 60)
			return Players:CreateHumanoidModelFromDescription(desc, Enum.HumanoidRigType.R15)
		end)
		if ok and model and not done then
			result = model
		elseif ok and model then
			model:Destroy()
		end
		done = true
	end)
	local waited = 0
	while not done and waited < 5 do
		waited += task.wait(0.1)
	end
	done = true
	return result or fallbackRig()
end

local function nearestTarget(p)
	local best, bestDist = nil, math.huge
	local t = now()
	for _, other in participants do
		if other ~= p and other.Alive and valid(other) and other.ImmuneUntil <= t then
			local dist = (other.Root.Position - p.Root.Position).Magnitude
			if other.PhantomUntil > t then
				dist += 40 -- bots mostly lose track of phantoms
			end
			if dist < bestDist then
				best, bestDist = other, dist
			end
		end
	end
	return best, bestDist
end

local function botThink(p)
	local t = now()
	if p.NextThink > t or not valid(p) then
		return
	end
	p.NextThink = t + 0.2
	local pos = p.Root.Position
	local goal: Vector3? = nil

	if p == it then
		local target, dist = nearestTarget(p)
		if target then
			goal = target.Root.Position
			if dist > 10 and dist < 30 and p.AbilityReady <= t and math.random() < 0.3 then
				useAbility(p, target.Root.Position - pos)
			end
		end
	elseif it and valid(it) then
		local threat = it.Root.Position
		local dist = (threat - pos).Magnitude
		if dist < 9 and p.DeflectReady <= t and math.random() < 0.22 then
			useDeflect(p)
		end
		if dist < 16 and p.AbilityReady <= t and math.random() < 0.35 then
			useAbility(p, pos - threat)
		end
		if dist < 60 or not p.Goal or (p.Goal - pos).Magnitude < 6 then
			local best, bestScore = nil, -math.huge
			for _, w in waypoints do
				local score = (w - threat).Magnitude - 0.6 * (w - pos).Magnitude + math.random() * 8
				if score > bestScore then
					best, bestScore = w, score
				end
			end
			goal = best
		else
			goal = p.Goal
		end
	end
	if not goal then
		return
	end
	p.Goal = goal

	-- Unstick: hop if we are trying to move but barely moving
	if p.Root.AssemblyLinearVelocity.Magnitude < 2 and p.Hum.WalkSpeed > 0 then
		p.StuckTime += 0.2
		if p.StuckTime > 0.6 then
			p.Hum.Jump = true
			p.StuckTime = 0
		end
	else
		p.StuckTime = 0
	end

	local delta = goal - pos
	if delta.Magnitude < 16 and math.abs(delta.Y) < 5 then
		p.Path = nil
		p.Hum:MoveTo(goal)
		return
	end

	if t >= p.NextPath and not p.Pathing then
		p.NextPath = t + 0.7
		p.Pathing = true
		task.spawn(function()
			local path = PathfindingService:CreatePath({ AgentRadius = 2, AgentHeight = 5, AgentCanJump = true })
			local ok = pcall(function()
				path:ComputeAsync(pos, goal)
			end)
			if ok and path.Status == Enum.PathStatus.Success then
				p.Path = path:GetWaypoints()
				p.PathIndex = 2
			else
				p.Path = nil
			end
			p.Pathing = false
		end)
	end

	if p.Path and p.Path[p.PathIndex] then
		local wp = p.Path[p.PathIndex]
		local flat = Vector3.new(wp.Position.X - pos.X, 0, wp.Position.Z - pos.Z)
		if flat.Magnitude < 4 and p.Path[p.PathIndex + 1] then
			p.PathIndex += 1
			wp = p.Path[p.PathIndex]
		end
		if wp.Action == Enum.PathWaypointAction.Jump then
			p.Hum.Jump = true
		end
		p.Hum:MoveTo(wp.Position)
	else
		p.Hum:MoveTo(goal)
	end
end

local function bindJumpPad(pad: BasePart)
	pad.Touched:Connect(function(hit)
		local model = hit.Parent
		if model and model:GetAttribute("Bot") then
			local root = model:FindFirstChild("HumanoidRootPart") :: BasePart?
			if root then
				local v = root.AssemblyLinearVelocity
				root.AssemblyLinearVelocity = Vector3.new(v.X, (pad:GetAttribute("Power") :: number?) or 80, v.Z)
			end
		end
	end)
end
CollectionService:GetInstanceAddedSignal("JumpPad"):Connect(bindJumpPad)
for _, pad in CollectionService:GetTagged("JumpPad") do
	bindJumpPad(pad)
end

----------------------------------------------------------------------
-- Round flow
----------------------------------------------------------------------
local function newParticipant(character: Model, player: Player?, name: string)
	local hum = character:FindFirstChildOfClass("Humanoid")
	local root = character:FindFirstChild("HumanoidRootPart")
	if not hum or not root or hum.Health <= 0 then
		return nil
	end
	return {
		Name = name,
		Player = player,
		Character = character,
		Root = root,
		Hum = hum,
		IsBot = player == nil,
		Alive = true,
		Ability = "Dash",
		AbilityReady = 0,
		DeflectReady = 0,
		DeflectUntil = 0,
		ShieldUntil = 0,
		SlowUntil = 0,
		StunUntil = 0,
		PhantomUntil = 0,
		ImmuneUntil = 0,
		NextThink = 0,
		NextPath = 0,
		PathIndex = 1,
		StuckTime = 0,
		Pathing = false,
	}
end

local function eliminate(p, reason: string)
	if not p.Alive then
		return
	end
	p.Alive = false
	eliminatedCount += 1
	local wasIt = p == it
	if wasIt then
		setIt(nil)
	end
	clearItFx(p)
	if p.Root.Parent then
		effect({ Kind = "Explode", Pos = p.Root.Position })
	end
	if p.IsBot then
		p.Character:Destroy()
	elseif p.Player then
		p.Player:SetAttribute("InRound", false)
		p.Player:SetAttribute("IT", false)
		if valid(p) then
			if p.PhantomUntil > 0 then
				setGhost(p, false)
			end
			p.Hum.WalkSpeed = Config.BaseSpeed
			toLobby(p.Character)
		end
	end
	announce(p.Name .. " " .. reason, Color3.fromRGB(255, 110, 110))
	for _, other in participants do
		if other.Alive then
			addCoins(other.Player, Config.CoinsPerSurvive)
		end
	end
end

local function pickNewIt()
	local alive = aliveList()
	if #alive < 2 then
		return
	end
	local chosen = alive[math.random(#alive)]
	passes = 0
	curseDur = math.max(Config.CurseTimeMin, Config.CurseTime - eliminatedCount * 1.5)
	curseEnd = now() + curseDur + 1.5
	chosen.StunUntil = now() + 1.5 -- everyone gets a head start
	setIt(chosen)
	announce(chosen.Name .. " is IT!", Color3.fromRGB(255, 70, 90))
	broadcast(roundState())
end

local function tryTag()
	local t = now()
	if not it or frozenStart or it.StunUntil > t or not valid(it) then
		return
	end
	local pos = it.Root.Position
	local target, best = nil, Config.TagRange
	for _, other in participants do
		if other ~= it and other.Alive and valid(other) and other.ImmuneUntil <= t and other.ShieldUntil <= t then
			local dist = (other.Root.Position - pos).Magnitude
			if dist <= best then
				target, best = other, dist
			end
		end
	end
	if not target then
		return
	end
	local mid = (pos + target.Root.Position) / 2
	if target.DeflectUntil > t then
		-- Perfect timing: the tagger gets stunned and thrown back.
		local away = pos - target.Root.Position
		away = Vector3.new(away.X, 0, away.Z)
		away = if away.Magnitude > 0.01 then away.Unit else Vector3.new(0, 0, 1)
		it.StunUntil = t + Config.DeflectStun
		target.ImmuneUntil = t + 1
		target.DeflectUntil = 0
		target.DeflectReady = t + 1
		if target.Player then
			EffectRemote:FireClient(target.Player, { Kind = "Cooldown", Slot = "Deflect", Dur = 1 })
		end
		sendMove(it, "Knock", away)
		addCoins(target.Player, Config.CoinsPerDeflect)
		effect({ Kind = "Deflect", Pos = mid })
		announce(target.Name .. " DEFLECTED!", Color3.fromRGB(255, 240, 150))
		return
	end
	local old = it
	old.ImmuneUntil = t + Config.TagBackImmunity
	passes += 1
	target.StunUntil = t + 0.5
	setIt(target)
	effect({ Kind = "Tag", Pos = mid })
	broadcast(roundState())
end

local function runRound(def)
	mapDef = def
	local model = def.Build(ARENA_ORIGIN)
	model.Parent = workspace
	mapModel = model
	applyLighting(def)

	local spawns = model:WaitForChild("Spawns"):GetChildren()
	waypoints = {}
	for _, s in spawns do
		table.insert(waypoints, (s :: BasePart).Position)
	end
	for i = #spawns, 2, -1 do
		local j = math.random(i)
		spawns[i], spawns[j] = spawns[j], spawns[i]
	end

	participants = {}
	for _, player in Players:GetPlayers() do
		local character = player.Character
		if character and profiles[player] then
			local p = newParticipant(character, player, player.DisplayName)
			if p then
				p.Ability = profiles[player].Equipped
				table.insert(participants, p)
				player:SetAttribute("InRound", true)
			end
		end
	end
	if #participants == 0 then
		model:Destroy()
		mapModel = nil
		applyLighting(MapBuilder.LobbyLighting)
		return
	end
	local botCount = math.max(Config.MinParticipants, Config.BotFillTo) - #participants
	for i = 1, botCount do
		local rig = createBotRig()
		local name = BOT_NAMES[(i - 1) % #BOT_NAMES + 1]
		rig.Name = name
		rig:SetAttribute("Bot", true)
		local hum = rig:FindFirstChildOfClass("Humanoid") :: Humanoid
		hum.DisplayName = "[BOT] " .. name
		rig.Parent = workspace
		local root = rig:FindFirstChild("HumanoidRootPart") :: BasePart
		pcall(function()
			root:SetNetworkOwner(nil)
		end)
		local p = newParticipant(rig, nil, name)
		if p then
			p.Ability = Config.Abilities[math.random(#Config.Abilities)].Id
			table.insert(participants, p)
		else
			rig:Destroy()
		end
	end

	frozenStart = true
	for i, p in participants do
		local s = spawns[(i - 1) % #spawns + 1] :: BasePart
		p.Character:PivotTo(s.CFrame + Vector3.new(0, 2, 0))
		p.Root.AssemblyLinearVelocity = Vector3.zero
		updateSpeed(p)
	end

	for t = Config.RoundStartFreeze, 1, -1 do
		broadcast({ Phase = "Starting", T = t, Map = def.Name })
		task.wait(1)
	end
	frozenStart = false
	roundActive = true
	eliminatedCount = 0
	it = nil
	pickNewIt()

	local killY = ARENA_ORIGIN.Y + def.KillY
	local winner = nil
	while true do
		task.wait(0.05)
		local t = now()
		local humansAlive = 0
		for _, p in participants do
			if p.Alive then
				if not valid(p) then
					eliminate(p, "left the fight")
				elseif p.Root.Position.Y < killY then
					eliminate(p, "fell into the void")
				else
					updateSpeed(p)
					if p.IsBot then
						botThink(p)
					else
						humansAlive += 1
					end
				end
			end
		end
		local alive = aliveList()
		if #alive <= 1 or humansAlive == 0 then
			winner = alive[1]
			if humansAlive == 0 and #alive > 1 then
				winner = nil
			end
			break
		end
		if not it or not it.Alive then
			pickNewIt()
		elseif t >= curseEnd then
			eliminate(it, "exploded!")
			if #aliveList() > 1 then
				pickNewIt()
			end
		else
			tryTag()
		end
	end

	roundActive = false
	if it then
		setIt(nil)
	end
	local winnerName = winner and winner.Name or "The bots"
	if winner and winner.Player and profiles[winner.Player] then
		profiles[winner.Player].Wins += 1
		addCoins(winner.Player, Config.CoinsPerWin)
	end
	broadcast({
		Phase = "End",
		Winner = winnerName,
		WinnerUserId = winner and winner.Player and winner.Player.UserId or 0,
		T = 5,
	})
	task.wait(5)

	for _, p in participants do
		if p.IsBot then
			if p.Character.Parent then
				p.Character:Destroy()
			end
		elseif p.Player and p.Player.Parent then
			p.Player:SetAttribute("InRound", false)
			p.Player:SetAttribute("IT", false)
			if p.Alive and valid(p) then
				p.Hum.WalkSpeed = Config.BaseSpeed
				toLobby(p.Character)
			end
		end
	end
	participants = {}
	model:Destroy()
	mapModel = nil
	applyLighting(MapBuilder.LobbyLighting)
end

task.spawn(function()
	local mapIndex = math.random(#MapBuilder.Maps)
	while true do
		local def = MapBuilder.Maps[mapIndex]
		local t = Config.IntermissionTime
		while t > 0 do
			local ready = false
			for _, player in Players:GetPlayers() do
				if player.Character and profiles[player] then
					ready = true
					break
				end
			end
			broadcast({ Phase = "Intermission", T = t, Map = def.Name, Waiting = not ready })
			task.wait(1)
			if ready then
				t -= 1
			end
		end
		local ok, err = pcall(runRound, def)
		if not ok then
			warn("[TagBlitz] round error: " .. tostring(err))
			roundActive = false
			frozenStart = false
			for _, p in participants do
				if p.IsBot and p.Character.Parent then
					p.Character:Destroy()
				elseif p.Player and p.Player.Parent then
					p.Player:SetAttribute("InRound", false)
					p.Player:SetAttribute("IT", false)
					if p.Player.Character then
						toLobby(p.Player.Character)
					end
				end
			end
			participants = {}
			it = nil
			if mapModel then
				mapModel:Destroy()
				mapModel = nil
			end
			applyLighting(MapBuilder.LobbyLighting)
			task.wait(2)
		end
		mapIndex = mapIndex % #MapBuilder.Maps + 1
	end
end)
