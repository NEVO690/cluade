-- Capefall server entry point.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

Players.CharacterAutoLoads = false

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Remotes = require(Shared.Remotes)
local Characters = require(Shared.Characters)
local Crates = require(Shared.Crates)
local Rarities = require(Shared.Rarities)

local DataService = require(script.DataService)
local Combat = require(script.CombatService)
local WorldBuilder = require(script.WorldBuilder)
local RoundService = require(script.RoundService)

local rng = Random.new()

WorldBuilder.BuildLobby()
Combat.SetWorld(WorldBuilder.Folder)

-- ------------------------------------------------------------------ crates

local opening = {}

Remotes.OpenCrate.OnServerInvoke = function(player, crateId)
	local crate = type(crateId) == "string" and Crates.Info[crateId]
	local profile = DataService.Get(player)
	if not crate or not profile then
		return { Ok = false, Error = "Crate unavailable." }
	end
	if opening[player] then
		return { Ok = false, Error = "Already opening a crate." }
	end
	if profile.Coins < crate.Price then
		return { Ok = false, Error = "Not enough coins." }
	end
	opening[player] = true
	profile.Coins -= crate.Price
	local charId = Crates.Roll(crateId, rng)
	local def = Characters.Get(charId)
	local isNew = DataService.Grant(player, charId)
	local refund = 0
	if not isNew then
		refund = Rarities.DuplicateRefund[def.Rarity] or 0
		profile.Coins += refund
	end
	DataService.Push(player)
	task.spawn(DataService.Save, player)
	task.delay(1.5, function()
		opening[player] = nil
	end)
	return { Ok = true, CharId = charId, IsNew = isNew, Refund = refund }
end

Remotes.Equip.OnServerInvoke = function(player, charId)
	if type(charId) ~= "string" then
		return false
	end
	local ok = DataService.Equip(player, charId)
	-- Show the new hero right away while standing in the lobby
	local def = Characters.Get(charId)
	if ok and def.Category == "Hero" and player.Character and player.Character:GetAttribute("Team") == "Lobby" then
		local pivot = player.Character:GetPivot()
		task.spawn(function()
			local CharacterService = require(script.CharacterService)
			CharacterService.SpawnPlayer(player, charId, pivot, "Lobby")
		end)
	end
	return ok
end

Remotes.GetState.OnServerInvoke = function(player)
	return DataService.Get(player), RoundService.State()
end

-- ----------------------------------------------------------------- players

local function onPlayer(player)
	DataService.Load(player)
	RoundService.SpawnInLobby(player)
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayer, player)
end

Players.PlayerRemoving:Connect(function(player)
	opening[player] = nil
	RoundService.PlayerRemoving(player)
	DataService.Release(player)
end)

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		DataService.Save(player)
	end
end)

-- Keep lobby players from falling out of the world
task.spawn(function()
	while true do
		task.wait(2)
		for _, player in ipairs(Players:GetPlayers()) do
			local model = player.Character
			if model and model:GetAttribute("Team") == "Lobby" then
				local root = model:FindFirstChild("HumanoidRootPart")
				if root and root.Position.Y < WorldBuilder.LobbySpawn().Position.Y - 60 then
					model:PivotTo(WorldBuilder.LobbySpawn())
				end
			end
		end
	end
end)

RoundService.Run()
