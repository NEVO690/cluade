-- Capefall server entry point.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")


local Shared = ReplicatedStorage:WaitForChild("Shared")
local Remotes = require(Shared.Remotes)

-- Show server script errors on every player's screen (also to players who join
-- later) so problems are easy to report. Connected first, before anything else.
local firstError
game:GetService("ScriptContext").Error:Connect(function(message, _, source)
	local text = "SERVER ERROR: " .. tostring(message) .. "  (" .. (source and source.Name or "?") .. ")"
	firstError = firstError or text
	Remotes.Notify:FireAllClients(text)
end)
Players.PlayerAdded:Connect(function(player)
	task.wait(5)
	if firstError and player.Parent then
		Remotes.Notify:FireClient(player, firstError)
	end
end)
local Characters = require(Shared.Characters)
local Crates = require(Shared.Crates)
local Rarities = require(Shared.Rarities)

local DataService = require(script.DataService)
local Combat = require(script.CombatService)
local WorldBuilder = require(script.WorldBuilder)
local RoundService = require(script.RoundService)

local CharacterService = require(script.CharacterService)
local Config = require(Shared.Config)

local rng = Random.new()

Players.RespawnTime = Config.RespawnTime

local okLobby, lobbyError = pcall(WorldBuilder.BuildLobby)
if not okLobby then
	warn("[Capefall] Lobby failed to build:", lobbyError)
end
Combat.SetWorld(WorldBuilder.Folder)

-- ------------------------------------------------------------------ crates

local opening = {}
local missing = {} -- [player] = checks spent without a character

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
		RoundService.KeepPosition[player] = player.Character:GetPivot()
		task.spawn(CharacterService.Respawn, player)
	end
	return ok
end

Remotes.GetState.OnServerInvoke = function(player)
	return DataService.Get(player), RoundService.State()
end

-- ----------------------------------------------------------------- players

local function onPlayer(player)
	local ok, err = pcall(DataService.Load, player)
	if not ok then
		warn("[Capefall] Profile failed to load:", err)
	end
	-- The character has already spawned on the lobby pad; dress it as the hero
	CharacterService.Track(player)
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayer, player)
end

Players.PlayerRemoving:Connect(function(player)
	opening[player] = nil
	missing[player] = nil
	RoundService.PlayerRemoving(player)
	DataService.Release(player)
end)

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		DataService.Save(player)
	end
end)

-- Keep lobby players from falling out of the world, and make sure nobody is
-- ever left without a character
task.spawn(function()
	while true do
		task.wait(2)
		for _, player in ipairs(Players:GetPlayers()) do
			local model = player.Character
			if not model and DataService.Get(player) then
				missing[player] = (missing[player] or 0) + 1
				if missing[player] >= 4 then
					missing[player] = 0
					task.spawn(RoundService.SpawnInLobby, player)
				end
			else
				missing[player] = nil
			end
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
