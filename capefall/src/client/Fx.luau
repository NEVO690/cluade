-- Client-side visual effects for abilities.
--
-- Everything is built from parts and particles so the game works out of the box.
-- To use meshes exported from Blender (blender/out/vfx/*.fbx), import them as
-- MeshParts into ReplicatedStorage.Assets.VFX using the same names
-- (Slash, Ring, Orb, Beam, Spikes, Bolt, Shield, Tornado) and they replace the
-- primitive shapes automatically.
local Debris = game:GetService("Debris")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)

local Fx = {}

local folder = Instance.new("Folder")
folder.Name = "Fx"
folder.Parent = workspace

local meshFolder = ReplicatedStorage:FindFirstChild("Assets") and ReplicatedStorage.Assets:FindFirstChild("VFX")

local worldParams = RaycastParams.new()
worldParams.FilterType = Enum.RaycastFilterType.Include
task.spawn(function()
	worldParams.FilterDescendantsInstances = { workspace:WaitForChild("World") }
end)

local PARTICLE = {
	Fire = "rbxasset://textures/particles/fire_main.dds",
	Solar = "rbxasset://textures/particles/fire_main.dds",
	Toxic = "rbxasset://textures/particles/smoke_main.dds",
	Shadow = "rbxasset://textures/particles/smoke_main.dds",
	Void = "rbxasset://textures/particles/smoke_main.dds",
	Earth = "rbxasset://textures/particles/smoke_main.dds",
}
local DEFAULT_PARTICLE = "rbxasset://textures/particles/sparkles_main.dds"

local function tween(obj, time, props, style)
	local t = TweenService:Create(obj, TweenInfo.new(time, style or Enum.EasingStyle.Quad, Enum.EasingDirection.Out), props)
	t:Play()
	return t
end

local function shape(name, size, cframe, color, partType, transparency)
	local p
	local mesh = meshFolder and meshFolder:FindFirstChild(name)
	if mesh and mesh:IsA("BasePart") then
		p = mesh:Clone()
	else
		p = Instance.new("Part")
		p.Shape = partType or Enum.PartType.Block
	end
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Transparency = transparency or 0
	p.Size = size
	p.CFrame = cframe
	p.Parent = folder
	return p
end

local function emit(position, def, count, speed)
	local holder = Instance.new("Attachment")
	holder.WorldPosition = position
	holder.Parent = workspace.Terrain
	local e = Instance.new("ParticleEmitter")
	e.Texture = PARTICLE[def.Element] or DEFAULT_PARTICLE
	e.Color = ColorSequence.new(def.Glow, def.Primary)
	e.LightEmission = 0.9
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 1.6), NumberSequenceKeypoint.new(1, 0) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime = NumberRange.new(0.35, 0.8)
	e.Speed = NumberRange.new(speed * 0.5, speed)
	e.SpreadAngle = Vector2.new(180, 180)
	e.Rate = 0
	e.Parent = holder
	e:Emit(count)
	Debris:AddItem(holder, 1.2)
end

function Fx.Ring(position, radius, def, time)
	time = time or 0.45
	local ring = shape("Ring", Vector3.new(0.3, 2, 2), CFrame.new(position) * CFrame.Angles(0, 0, math.rad(90)), def.Glow, Enum.PartType.Cylinder, 0.25)
	tween(ring, time, { Size = Vector3.new(0.3, radius * 2, radius * 2), Transparency = 1 })
	Debris:AddItem(ring, time + 0.1)
end

function Fx.Burst(position, radius, def)
	local ball = shape("Orb", Vector3.new(2, 2, 2), CFrame.new(position), def.Glow, Enum.PartType.Ball, 0.2)
	tween(ball, 0.4, { Size = Vector3.one * radius * 2, Transparency = 1 })
	Debris:AddItem(ball, 0.5)
	local core = shape("Orb", Vector3.new(1, 1, 1), CFrame.new(position), def.Primary, Enum.PartType.Ball, 0)
	tween(core, 0.25, { Size = Vector3.one * radius, Transparency = 1 })
	Debris:AddItem(core, 0.35)
	Fx.Ring(position - Vector3.new(0, 2.5, 0), radius, def, 0.5)
	emit(position, def, math.clamp(math.floor(radius * 2), 10, 60), radius * 2)
	local light = Instance.new("PointLight")
	light.Color = def.Glow
	light.Range = radius * 2
	light.Brightness = 4
	light.Parent = ball
end

-- Jagged spikes thrown outward: used for the "slam" style abilities.
function Fx.Spikes(position, radius, def)
	local count = 10
	for i = 1, count do
		local a = i / count * math.pi * 2
		local dir = Vector3.new(math.cos(a), 0, math.sin(a))
		local base = position + dir * radius * 0.55 - Vector3.new(0, 4, 0)
		local spike = shape("Spikes", Vector3.new(1.4, radius * 0.5, 1.4), CFrame.lookAt(base, base + dir) * CFrame.Angles(math.rad(-25), 0, 0), def.Primary, nil, 0)
		tween(spike, 0.18, { CFrame = spike.CFrame + Vector3.new(0, 4, 0) })
		task.delay(0.45, function()
			tween(spike, 0.3, { Transparency = 1, CFrame = spike.CFrame - Vector3.new(0, 3, 0) })
		end)
		Debris:AddItem(spike, 0.9)
	end
end

function Fx.Slash(origin, dir, def, reach)
	local right = dir:Cross(Vector3.yAxis)
	local centre = origin + dir * (reach * 0.6)
	local arc = shape("Slash", Vector3.new(reach * 0.9, 0.25, 1.2), CFrame.lookAt(centre - right * 2, centre + dir * 4 - right * 2), def.Glow, nil, 0.1)
	tween(arc, 0.16, { CFrame = CFrame.lookAt(centre + right * 2, centre + dir * 4 + right * 2), Transparency = 1, Size = Vector3.new(reach * 1.2, 0.25, 2.2) })
	Debris:AddItem(arc, 0.25)
end

function Fx.Beam(origin, dir, range, radius, def)
	local hit = workspace:Raycast(origin, dir * range, worldParams)
	local length = hit and hit.Distance or range
	local mid = origin + dir * (length / 2)
	local cf = CFrame.lookAt(mid, mid + dir) * CFrame.Angles(0, math.rad(90), 0)
	local outer = shape("Beam", Vector3.new(length, radius * 2, radius * 2), cf, def.Glow, Enum.PartType.Cylinder, 0.35)
	local inner = shape("Beam", Vector3.new(length, radius, radius), cf, Color3.new(1, 1, 1), Enum.PartType.Cylinder, 0)
	tween(outer, 0.45, { Size = Vector3.new(length, 0.2, 0.2), Transparency = 1 })
	tween(inner, 0.35, { Size = Vector3.new(length, 0.1, 0.1), Transparency = 1 })
	Debris:AddItem(outer, 0.5)
	Debris:AddItem(inner, 0.5)
	Fx.Burst(origin + dir * length, radius * 1.5, def)
	emit(origin + dir * 2, def, 16, 14)
end

function Fx.Projectile(origin, dir, ab, def)
	local radius = ab.Radius or 1.5
	local ball = shape("Orb", Vector3.one * radius * 2, CFrame.new(origin + dir * 3), def.Glow, Enum.PartType.Ball, 0)
	local a0 = Instance.new("Attachment")
	a0.Position = Vector3.new(0, radius * 0.8, 0)
	a0.Parent = ball
	local a1 = Instance.new("Attachment")
	a1.Position = Vector3.new(0, -radius * 0.8, 0)
	a1.Parent = ball
	local trail = Instance.new("Trail")
	trail.Attachment0 = a0
	trail.Attachment1 = a1
	trail.Color = ColorSequence.new(def.Glow, def.Primary)
	trail.Transparency = NumberSequence.new(0.1, 1)
	trail.Lifetime = 0.3
	trail.LightEmission = 1
	trail.Parent = ball
	local light = Instance.new("PointLight")
	light.Color = def.Glow
	light.Range = 10
	light.Parent = ball

	local travelled = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		local step = ab.Speed * dt
		local pos = ball.Position
		local wall = workspace:Raycast(pos, dir * step, worldParams)
		travelled += step
		if wall or travelled >= ab.Range then
			conn:Disconnect()
			emit(wall and wall.Position or pos, def, 10, 12)
			ball:Destroy()
			return
		end
		ball.CFrame = CFrame.new(pos + dir * step)
	end)
	-- Server tells us about real hits through HitFx / BurstFx; this is visual only.
	Debris:AddItem(ball, ab.Range / ab.Speed + 0.2)
end

function Fx.DashTrail(from, to, def)
	local length = (to - from).Magnitude
	if length < 1 then
		return
	end
	local mid = (from + to) / 2
	local streak = shape("Beam", Vector3.new(2.4, 4.5, length), CFrame.lookAt(mid, to), def.Glow, nil, 0.35)
	tween(streak, 0.4, { Size = Vector3.new(0.1, 0.1, length), Transparency = 1 })
	Debris:AddItem(streak, 0.45)
	emit(from, def, 12, 10)
	emit(to, def, 12, 10)
end

function Fx.Bubble(model, duration, def)
	local root = model:FindFirstChild("HumanoidRootPart")
	if not root then
		return
	end
	local bubble = shape("Shield", Vector3.one * 9, root.CFrame, def.Glow, Enum.PartType.Ball, 0.6)
	bubble.Material = Enum.Material.ForceField
	bubble.Anchored = false
	bubble.Massless = true
	local weld = Instance.new("WeldConstraint")
	weld.Part0 = root
	weld.Part1 = bubble
	weld.Parent = bubble
	bubble.Parent = model
	task.delay(duration, function()
		if bubble.Parent then
			tween(bubble, 0.3, { Transparency = 1 })
			Debris:AddItem(bubble, 0.35)
		end
	end)
end

function Fx.HealAura(position, radius, def)
	local green = { Glow = Color3.fromRGB(120, 255, 160), Primary = def.Glow, Element = "Light" }
	Fx.Ring(position - Vector3.new(0, 2.5, 0), math.max(radius, 6), green, 0.7)
	for i = 1, 6 do
		local a = i / 6 * math.pi * 2
		local p = shape("Orb", Vector3.new(0.5, 2, 0.5), CFrame.new(position + Vector3.new(math.cos(a) * 3, -2, math.sin(a) * 3)), green.Glow, nil, 0.1)
		tween(p, 0.8, { CFrame = p.CFrame + Vector3.new(0, 6, 0), Transparency = 1 })
		Debris:AddItem(p, 0.9)
	end
end

function Fx.DamageNumber(position, amount, def)
	local anchor = Instance.new("Attachment")
	anchor.WorldPosition = position + Vector3.new(math.random(-15, 15) / 10, 3, math.random(-15, 15) / 10)
	anchor.Parent = workspace.Terrain
	local gui = Instance.new("BillboardGui")
	gui.Size = UDim2.fromOffset(90, 40)
	gui.AlwaysOnTop = true
	gui.Adornee = anchor
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	label.Size = UDim2.fromScale(1, 1)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.Text = tostring(amount)
	label.TextColor3 = def.Glow
	label.TextStrokeTransparency = 0.2
	label.Parent = gui
	gui.Parent = anchor
	tween(anchor, 0.7, { WorldPosition = anchor.WorldPosition + Vector3.new(0, 3.5, 0) })
	tween(label, 0.7, { TextTransparency = 1, TextStrokeTransparency = 1 }, Enum.EasingStyle.Quint)
	Debris:AddItem(anchor, 0.8)
	emit(position, def, 6, 8)
end

-- ------------------------------------------------------------- animation

local POSE = {
	Melee = "Punch", Projectile = "Cast", Beam = "Cast", Dash = "Dash",
	AoE = "Slam", Leap = "Slam", Heal = "Channel", Buff = "Channel",
}
local swing = {} -- [model] = alternating arm

-- Arm swings are layered on top of the running animation by writing
-- Motor6D.Transform right after the Animator has updated it.
local swings = {} -- [motor] = { Start, Hold, Angle }
local IN, OUT = 0.08, 0.16

RunService.Stepped:Connect(function()
	local now = os.clock()
	for motor, swing in pairs(swings) do
		local t = now - swing.Start
		local alpha = 0
		if t < IN then
			alpha = t / IN
		elseif t < IN + swing.Hold then
			alpha = 1
		elseif t < IN + swing.Hold + OUT then
			alpha = 1 - (t - IN - swing.Hold) / OUT
		end
		if alpha <= 0 or not motor.Parent then
			swings[motor] = nil
		else
			local ok = pcall(function()
				motor.Transform = motor.Transform:Lerp(swing.Angle, alpha)
			end)
			if not ok then
				swings[motor] = nil
			end
		end
	end
end)

local function proceduralPose(model, pose)
	local right = model:FindFirstChild("RightUpperArm")
	local left = model:FindFirstChild("LeftUpperArm")
	local rs = right and right:FindFirstChild("RightShoulder")
	local ls = left and left:FindFirstChild("LeftShoulder")
	if not rs or not ls then
		return
	end
	local function swingArm(motor, angle, hold)
		if not swings[motor] then
			swings[motor] = { Start = os.clock(), Hold = hold, Angle = angle }
		end
	end
	local forward = CFrame.Angles(math.rad(95), 0, 0)
	local up = CFrame.Angles(math.rad(170), 0, 0)
	if pose == "Punch" then
		swing[model] = not swing[model]
		swingArm(swing[model] and rs or ls, forward, 0.1)
	elseif pose == "Cast" then
		swingArm(rs, forward, 0.3)
	elseif pose == "Dash" then
		swingArm(rs, CFrame.Angles(math.rad(-60), 0, 0), 0.3)
		swingArm(ls, CFrame.Angles(math.rad(-60), 0, 0), 0.3)
	elseif pose == "Slam" then
		swingArm(rs, up, 0.25)
		swingArm(ls, up, 0.25)
	else
		swingArm(rs, up * CFrame.Angles(0, 0, math.rad(25)), 0.6)
		swingArm(ls, up * CFrame.Angles(0, 0, math.rad(-25)), 0.6)
	end
end

local trackCache = {} -- [model] = { [pose] = AnimationTrack }

local function playPose(model, pose)
	local id = Config.Animations[pose]
	if id and id ~= 0 then
		local hum = model:FindFirstChildOfClass("Humanoid")
		local animator = hum and hum:FindFirstChildOfClass("Animator")
		if animator then
			trackCache[model] = trackCache[model] or {}
			local track = trackCache[model][pose]
			if not track then
				local anim = Instance.new("Animation")
				anim.AnimationId = "rbxassetid://" .. id
				track = animator:LoadAnimation(anim)
				track.Priority = Enum.AnimationPriority.Action
				trackCache[model][pose] = track
				model.Destroying:Once(function()
					trackCache[model] = nil
					swing[model] = nil
				end)
			end
			track:Play(0.05)
			return
		end
	end
	proceduralPose(model, pose)
end

-- ------------------------------------------------------------ dispatcher

function Fx.Ability(model, charId, slot, origin, dir, target)
	local def = Characters.Get(charId)
	local ab = def and def.Abilities[slot]
	if not ab then
		return
	end
	local ult = slot == "Ultimate"
	if model and model.Parent then
		playPose(model, ult and Config.Animations.Ultimate ~= 0 and "Ultimate" or POSE[ab.Kind])
	end
	if ult then
		Fx.Ring(origin - Vector3.new(0, 2.5, 0), 16, def, 0.6)
		emit(origin, def, 40, 26)
	end

	local kind = ab.Kind
	if kind == "Melee" then
		Fx.Slash(origin, dir * Vector3.new(1, 0, 1), def, ab.Range)
	elseif kind == "Projectile" then
		local count, spread = ab.Count or 1, ab.Spread or 0
		for i = 1, count do
			local angle = (i - (count + 1) / 2) * spread
			Fx.Projectile(origin, CFrame.Angles(0, math.rad(angle), 0) * dir, ab, def)
		end
	elseif kind == "Beam" then
		Fx.Beam(origin, dir, ab.Range, ab.Radius or 2, def)
	elseif kind == "Dash" then
		Fx.DashTrail(origin, target, def)
	elseif kind == "AoE" then
		Fx.Burst(origin, ab.Radius, def)
		Fx.Ring(origin - Vector3.new(0, 2.5, 0), ab.Radius * 1.15, def, 0.6)
	elseif kind == "Leap" then
		Fx.DashTrail(origin, target, def)
		task.delay(0.12, function()
			Fx.Burst(target, ab.Radius, def)
			Fx.Spikes(target, ab.Radius, def)
		end)
	elseif kind == "Heal" then
		Fx.HealAura(origin, ab.Radius or 0, def)
	elseif kind == "Buff" then
		if model and ab.Shield then
			Fx.Bubble(model, ab.Duration, def)
		end
		Fx.Ring(origin - Vector3.new(0, 2.5, 0), 8, def, 0.5)
	end
end

return Fx
