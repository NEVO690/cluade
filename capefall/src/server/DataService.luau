-- Player profiles: coins, owned characters, equipped hero / villain.
local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)
local Remotes = require(Shared.Remotes)

local DataService = {}
local profiles = {}
local loaded = {} -- [player] = true once the stored profile was read (never save over it before that)

local store
pcall(function()
	store = DataStoreService:GetDataStore("Capefall_v1")
end)

local function defaults()
	return {
		Coins = Config.StartCoins,
		Owned = { [Config.StarterHero] = true, [Config.StarterVillain] = true },
		EquippedHero = Config.StarterHero,
		EquippedVillain = Config.StarterVillain,
		Kills = 0,
		Wins = 0,
	}
end

local function sanitize(data)
	local d = defaults()
	if type(data) ~= "table" then
		return d
	end
	if type(data.Coins) == "number" then d.Coins = math.max(0, math.floor(data.Coins)) end
	if type(data.Kills) == "number" then d.Kills = data.Kills end
	if type(data.Wins) == "number" then d.Wins = data.Wins end
	if type(data.Owned) == "table" then
		for id in pairs(data.Owned) do
			if Characters.Get(id) then
				d.Owned[id] = true
			end
		end
	end
	local hero = Characters.Get(data.EquippedHero)
	if hero and hero.Category == "Hero" and d.Owned[hero.Id] then d.EquippedHero = hero.Id end
	local villain = Characters.Get(data.EquippedVillain)
	if villain and villain.Category == "Villain" and d.Owned[villain.Id] then d.EquippedVillain = villain.Id end
	return d
end

function DataService.Load(player)
	-- Start with defaults right away so the game never waits on the data store
	profiles[player] = defaults()
	DataService.Push(player)
	local data
	if store and player.UserId > 0 then
		local done = false
		task.spawn(function()
			local ok, result = pcall(function()
				return store:GetAsync("u_" .. player.UserId)
			end)
			if ok then
				data = result
			else
				warn("[Capefall] Could not load data (using defaults):", result)
			end
			done = true
		end)
		local waited = 0
		while not done and waited < 6 do
			waited += task.wait(0.1)
		end
	end
	if not player.Parent then
		profiles[player] = nil
		return nil
	end
	profiles[player] = sanitize(data)
	loaded[player] = true
	DataService.Push(player)
	return profiles[player]
end

function DataService.Save(player)
	local data = profiles[player]
	if not data or not store or not loaded[player] then
		return
	end
	local ok, err = pcall(function()
		store:SetAsync("u_" .. player.UserId, data)
	end)
	if not ok then
		warn("[Capefall] Could not save data:", err)
	end
end

function DataService.Release(player)
	DataService.Save(player)
	profiles[player] = nil
	loaded[player] = nil
end

function DataService.Get(player)
	return profiles[player]
end

function DataService.Push(player)
	if profiles[player] then
		Remotes.Profile:FireClient(player, profiles[player])
	end
end

function DataService.AddCoins(player, amount)
	local data = profiles[player]
	if data then
		data.Coins = math.max(0, data.Coins + amount)
		DataService.Push(player)
	end
end

-- Returns true if the character was newly unlocked.
function DataService.Grant(player, charId)
	local data = profiles[player]
	if not data or data.Owned[charId] then
		return false
	end
	data.Owned[charId] = true
	return true
end

function DataService.Equip(player, charId)
	local data = profiles[player]
	local def = Characters.Get(charId)
	if not data or not def or not data.Owned[charId] then
		return false
	end
	if def.Category == "Hero" then
		data.EquippedHero = charId
	else
		data.EquippedVillain = charId
	end
	DataService.Push(player)
	return true
end

return DataService
