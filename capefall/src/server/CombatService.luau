-- Server-authoritative abilities, damage, status effects and ultimate charge.
-- Works on any registered fighter model (player characters and bots).
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)
local Remotes = require(Shared.Remotes)

local Combat = {}
Combat.Enabled = false
Combat.OnKill = nil -- function(victimModel, killerModel?)

local fighters = {} -- [model] = { Def, Team, Player, Cooldowns, LastAttacker }
local worldParams = RaycastParams.new()
worldParams.FilterType = Enum.RaycastFilterType.Include

function Combat.SetWorld(folder)
	worldParams.FilterDescendantsInstances = { folder }
end

local function rootOf(model)
	return model:FindFirstChild("HumanoidRootPart")
end

local function alive(model)
	local hum = model.Parent and model:FindFirstChildOfClass("Humanoid")
	return hum ~= nil and hum.Health > 0 and rootOf(model) ~= nil
end

function Combat.Register(model, team, player)
	local def = Characters.Get(model:GetAttribute("CharId"))
	fighters[model] = { Def = def, Team = team, Player = player, Cooldowns = {} }
end

function Combat.Unregister(model)
	fighters[model] = nil
end

function Combat.Clear()
	table.clear(fighters)
end

function Combat.Info(model)
	return fighters[model]
end

function Combat.Fighters()
	return fighters
end

local function enemiesOf(team)
	local out = {}
	for model, info in pairs(fighters) do
		if info.Team ~= team and alive(model) then
			table.insert(out, model)
		end
	end
	return out
end
Combat.EnemiesOf = enemiesOf

local function alliesOf(team)
	local out = {}
	for model, info in pairs(fighters) do
		if info.Team == team and alive(model) then
			table.insert(out, model)
		end
	end
	return out
end

-- ---------------------------------------------------------------- statuses

local function refreshSpeed(model)
	local info = fighters[model]
	local hum = model:FindFirstChildOfClass("Humanoid")
	if not info or not hum then
		return
	end
	local now = os.clock()
	local speed = info.Def.Speed
	if (model:GetAttribute("StunUntil") or 0) > now then
		speed = 0
	else
		if (model:GetAttribute("SlowUntil") or 0) > now then
			speed *= 0.5
		end
		if (model:GetAttribute("HasteUntil") or 0) > now then
			speed *= 1.45
		end
	end
	hum.WalkSpeed = speed
end

local function timed(model, attr, duration)
	local untilTime = os.clock() + duration
	if (model:GetAttribute(attr) or 0) < untilTime then
		model:SetAttribute(attr, untilTime)
	end
	refreshSpeed(model)
	task.delay(duration + 0.05, function()
		if model.Parent then
			refreshSpeed(model)
		end
	end)
end

local function addUlt(model, amount)
	if model.Parent then
		model:SetAttribute("Ult", math.clamp((model:GetAttribute("Ult") or 0) + amount, 0, 100))
	end
end

-- ------------------------------------------------------------------ damage

function Combat.Damage(attacker, victim, amount, ab, fromPos)
	local vInfo = fighters[victim]
	if not vInfo or not alive(victim) then
		return
	end
	local hum = victim:FindFirstChildOfClass("Humanoid")
	local root = rootOf(victim)
	if (victim:GetAttribute("ShieldUntil") or 0) > os.clock() then
		amount *= victim:GetAttribute("ShieldMult") or 1
	end
	amount = math.max(1, math.floor(amount + 0.5))
	vInfo.LastAttacker = attacker
	local aInfo = attacker and fighters[attacker]
	if aInfo then
		addUlt(attacker, amount * Config.UltPerDamage)
	end
	Remotes.HitFx:FireAllClients(root.Position, amount, aInfo and aInfo.Def.Id or vInfo.Def.Id)
	hum:TakeDamage(amount)
	if hum.Health <= 0 or not ab then
		return
	end

	if ab.Knockback and ab.Knockback ~= 0 then
		local from = fromPos or (attacker and rootOf(attacker) and rootOf(attacker).Position) or root.Position
		local flat = (root.Position - from) * Vector3.new(1, 0, 1)
		local dir = flat.Magnitude > 0.1 and flat.Unit or Vector3.new(0, 0, -1)
		local velocity = dir * ab.Knockback + Vector3.new(0, math.abs(ab.Knockback) * 0.45, 0)
		if vInfo.Player then
			Remotes.Knockback:FireClient(vInfo.Player, velocity)
		else
			root.AssemblyLinearVelocity = velocity
		end
	end
	if ab.Stun then
		timed(victim, "StunUntil", ab.Stun)
	end
	if ab.Slow then
		timed(victim, "SlowUntil", ab.Slow)
	end
	if ab.Burn then
		local ticks = math.floor(ab.Burn)
		local perTick = math.max(1, math.floor(amount * 0.12))
		task.spawn(function()
			for _ = 1, ticks do
				task.wait(1)
				if not alive(victim) or not fighters[victim] then
					return
				end
				fighters[victim].LastAttacker = attacker
				Remotes.HitFx:FireAllClients(rootOf(victim).Position, perTick, aInfo and aInfo.Def.Id or vInfo.Def.Id)
				victim:FindFirstChildOfClass("Humanoid"):TakeDamage(perTick)
			end
		end)
	end
end

local function damageInRadius(attacker, info, ab, center, radius)
	local hits = 0
	for _, enemy in ipairs(enemiesOf(info.Team)) do
		if (rootOf(enemy).Position - center).Magnitude <= radius + 2 then
			Combat.Damage(attacker, enemy, ab.Damage or 0, ab, center)
			hits += 1
		end
	end
	return hits
end

local function distanceToSegment(p, a, b)
	local ab = b - a
	local len2 = ab:Dot(ab)
	if len2 < 1e-6 then
		return (p - a).Magnitude
	end
	local t = math.clamp((p - a):Dot(ab) / len2, 0, 1)
	return (p - (a + ab * t)).Magnitude
end

local function damageAlongSegment(attacker, info, ab, a, b, radius)
	for _, enemy in ipairs(enemiesOf(info.Team)) do
		if distanceToSegment(rootOf(enemy).Position, a, b) <= radius + 2 then
			Combat.Damage(attacker, enemy, ab.Damage or 0, ab, a)
		end
	end
end

-- --------------------------------------------------------------- abilities

local function rotate(dir, degrees)
	return (CFrame.Angles(0, math.rad(degrees), 0) * dir)
end

local function launchProjectile(model, info, ab, origin, dir)
	task.spawn(function()
		local pos = origin + dir * 3
		local travelled = 0
		local hit = {}
		local radius = ab.Radius or 1.5
		local function explode(at)
			Remotes.BurstFx:FireAllClients(at, ab.Explode, info.Def.Id)
			damageInRadius(model, info, ab, at, ab.Explode)
		end
		while travelled < ab.Range do
			local dt = RunService.Heartbeat:Wait()
			local step = ab.Speed * dt
			local wall = workspace:Raycast(pos, dir * step, worldParams)
			local nextPos = wall and wall.Position or (pos + dir * step)
			for _, enemy in ipairs(enemiesOf(info.Team)) do
				if not hit[enemy] and distanceToSegment(rootOf(enemy).Position, pos, nextPos) <= radius + 2.2 then
					if ab.Explode then
						explode(rootOf(enemy).Position)
						return
					end
					hit[enemy] = true
					Combat.Damage(model, enemy, ab.Damage, ab, pos)
					if not ab.Pierce then
						return
					end
				end
			end
			if wall then
				if ab.Explode then
					explode(wall.Position)
				end
				return
			end
			pos = nextPos
			travelled += step
		end
		if ab.Explode then
			explode(pos)
		end
	end)
end

local KIND = {}

function KIND.Melee(model, info, ab, origin, flat)
	damageAlongSegment(model, info, ab, origin, origin + flat * ab.Range, 2.5)
end

function KIND.Projectile(model, info, ab, origin, _, dir)
	local count = ab.Count or 1
	local spread = ab.Spread or 0
	for i = 1, count do
		local angle = (i - (count + 1) / 2) * spread
		launchProjectile(model, info, ab, origin, rotate(dir, angle))
	end
end

function KIND.Beam(model, info, ab, origin, _, dir)
	local wall = workspace:Raycast(origin, dir * ab.Range, worldParams)
	local finish = wall and wall.Position or (origin + dir * ab.Range)
	damageAlongSegment(model, info, ab, origin, finish, ab.Radius or 2)
end

function KIND.Dash(model, info, ab, origin, flat)
	local wall = workspace:Raycast(origin, flat * ab.Range, worldParams)
	local distance = wall and math.max(0, wall.Distance - 3) or ab.Range
	local finish = origin + flat * distance
	model:PivotTo(CFrame.lookAt(finish, finish + flat))
	damageAlongSegment(model, info, ab, origin, finish, ab.Radius or 4)
	return finish
end

function KIND.AoE(model, info, ab, origin)
	damageInRadius(model, info, ab, origin, ab.Radius)
end

function KIND.Leap(model, info, ab, origin, flat, _, aim)
	local offset = (aim - origin) * Vector3.new(1, 0, 1)
	local distance = math.min(offset.Magnitude, ab.Range)
	local target = origin + flat * distance
	local ground = workspace:Raycast(target + Vector3.new(0, 40, 0), Vector3.new(0, -120, 0), worldParams)
	local landing = origin
	if ground then
		landing = ground.Position + Vector3.new(0, 3.2, 0)
		model:PivotTo(CFrame.lookAt(landing, landing + flat))
	end
	task.delay(0.12, function()
		if fighters[model] and alive(model) then
			damageInRadius(model, info, ab, landing, ab.Radius)
		end
	end)
	return landing
end

function KIND.Heal(model, info, ab, origin)
	for _, ally in ipairs(alliesOf(info.Team)) do
		if ally == model or (rootOf(ally).Position - origin).Magnitude <= (ab.Radius or 0) then
			local hum = ally:FindFirstChildOfClass("Humanoid")
			hum.Health = math.min(hum.MaxHealth, hum.Health + ab.Heal)
		end
	end
end

function KIND.Buff(model, _, ab)
	if ab.Shield then
		model:SetAttribute("ShieldMult", ab.Shield)
		model:SetAttribute("ShieldUntil", os.clock() + ab.Duration)
	end
	if ab.Haste then
		timed(model, "HasteUntil", ab.Duration)
	end
end

-- Tries to use `slot` aiming at world position `aim`. Returns true on success.
function Combat.Use(model, slot, aim)
	local info = fighters[model]
	if not Combat.Enabled or not info or not alive(model) then
		return false
	end
	local ab = info.Def.Abilities[slot]
	if not ab then
		return false
	end
	local now = os.clock()
	if (model:GetAttribute("StunUntil") or 0) > now then
		return false
	end
	if (info.Cooldowns[slot] or 0) > now then
		return false
	end
	if slot == "Ultimate" then
		if (model:GetAttribute("Ult") or 0) < 100 then
			return false
		end
		model:SetAttribute("Ult", 0)
	end
	info.Cooldowns[slot] = now + ab.Cooldown - 0.05

	local origin = rootOf(model).Position
	local offset = aim - origin
	if offset.Magnitude < 0.5 then
		offset = rootOf(model).CFrame.LookVector
	end
	local flatOffset = offset * Vector3.new(1, 0, 1)
	local flat = flatOffset.Magnitude > 0.1 and flatOffset.Unit or rootOf(model).CFrame.LookVector
	-- 3D aim with limited pitch
	local dir = Vector3.new(flat.X, math.clamp(offset.Unit.Y, -0.45, 0.45), flat.Z).Unit

	if not info.Player then
		model:PivotTo(CFrame.lookAt(origin, origin + flat))
	end

	local target = KIND[ab.Kind](model, info, ab, origin, flat, dir, aim)
	Remotes.AbilityFx:FireAllClients(model, info.Def.Id, slot, origin, dir, target or (origin + flat * (ab.Range or 0)))
	return true
end

-- ---------------------------------------------------------------- plumbing

Remotes.UseAbility.OnServerEvent:Connect(function(player, slot, aim)
	if type(slot) ~= "string" or typeof(aim) ~= "Vector3" then
		return
	end
	if aim ~= aim or aim.Magnitude > 1e5 then
		return
	end
	local model = player.Character
	if model and fighters[model] then
		Combat.Use(model, slot, aim)
	end
end)

-- Passive ultimate charge + out-of-bounds kill
task.spawn(function()
	while true do
		task.wait(1)
		if Combat.Enabled then
			for model in pairs(fighters) do
				if alive(model) then
					addUlt(model, Config.UltPerSecond)
					if rootOf(model).Position.Y < Config.MapOrigin.Y - 60 then
						model:FindFirstChildOfClass("Humanoid").Health = 0
					end
				end
			end
		end
	end
end)

-- Called by the round system when a fighter dies.
function Combat.HandleDeath(model)
	local info = fighters[model]
	if not info then
		return nil
	end
	fighters[model] = nil
	local killer = info.LastAttacker
	local killerInfo = killer and fighters[killer]
	if killerInfo then
		addUlt(killer, 15)
	end
	return info, killerInfo
end

function Combat.PlayerOf(model)
	return Players:GetPlayerFromCharacter(model)
end

return Combat
