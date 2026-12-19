-- Game loop: lobby intermission + map vote -> team battle -> results.
local Players = game:GetService("Players")
local Teams = game:GetService("Teams")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)
local Maps = require(Shared.Maps)
local Remotes = require(Shared.Remotes)

local DataService = require(script.Parent.DataService)
local CharacterService = require(script.Parent.CharacterService)
local Combat = require(script.Parent.CombatService)
local WorldBuilder = require(script.Parent.WorldBuilder)

local RoundService = {}
local rng = Random.new()

local state = {
	Phase = "Intermission", -- Intermission | Round | Results
	TimeLeft = 0,
	MapOptions = {},
	Votes = {}, -- [mapId] = count
	MapId = nil,
	Score = { Heroes = 0, Villains = 0 },
	Winner = nil,
	Waiting = false,
}
local playerVotes = {} -- [player] = mapId
local afk = {} -- [player] = true while the player has AFK switched on
local playerTeam = {} -- [player] = "Heroes" | "Villains" (only during a round)
local spawns, hazards
local botFolder

local function makeTeam(name, color, autoAssign)
	local team = Instance.new("Team")
	team.Name = name
	team.TeamColor = color
	team.AutoAssignable = autoAssign
	team.Parent = Teams
	return team
end
local lobbyTeam = makeTeam("Lobby", BrickColor.new("Medium stone grey"), true)
local teamObjects = {
	Heroes = makeTeam("Heroes", BrickColor.new("Bright blue"), false),
	Villains = makeTeam("Villains", BrickColor.new("Bright red"), false),
}

local function broadcast()
	Remotes.RoundState:FireAllClients(state)
end

function RoundService.State()
	return state
end

local function countVotes()
	local votes = {}
	for _, id in ipairs(state.MapOptions) do
		votes[id] = 0
	end
	for player, id in pairs(playerVotes) do
		if player.Parent and votes[id] then
			votes[id] += 1
		end
	end
	state.Votes = votes
end

Remotes.VoteMap.OnServerEvent:Connect(function(player, mapId)
	if state.Phase ~= "Intermission" or type(mapId) ~= "string" then
		return
	end
	if table.find(state.MapOptions, mapId) then
		playerVotes[player] = mapId
		countVotes()
		broadcast()
	end
end)

-- ---------------------------------------------------------------- spawning

RoundService.KeepPosition = {} -- [player] = CFrame to respawn at once (used when equipping in the lobby)

-- Decides who a freshly spawned character should be and where it goes.
CharacterService.Resolve = function(player)
	local profile = DataService.Get(player)
	local team = state.Phase == "Round" and playerTeam[player] or nil
	if team then
		local list = spawns[team]
		local charId = profile and (team == "Heroes" and profile.EquippedHero or profile.EquippedVillain)
		return charId or (team == "Heroes" and Config.StarterHero or Config.StarterVillain), team, list[rng:NextInteger(1, #list)]
	end
	local cframe = RoundService.KeepPosition[player] or WorldBuilder.LobbySpawn()
	RoundService.KeepPosition[player] = nil
	return profile and profile.EquippedHero or Config.StarterHero, "Lobby", cframe
end

CharacterService.OnSpawned = function(model, player, team)
	if state.Phase == "Round" and (team == "Heroes" or team == "Villains") then
		Combat.Register(model, team, player)
	end
end

function RoundService.SpawnInLobby(player)
	if not player.Parent then
		return
	end
	player.Team = lobbyTeam
	CharacterService.Respawn(player)
end

local function spawnInRound(player)
	if playerTeam[player] and player.Parent then
		CharacterService.Respawn(player)
	end
end

local function randomCharacter(category)
	-- Bots stick to the lower rarities so they are fair sparring partners.
	local pool = {}
	for _, def in ipairs(Characters.ByCategory(category)) do
		if def.Rarity == "Common" or def.Rarity == "Rare" or def.Rarity == "SuperRare" or def.Rarity == "Epic" then
			table.insert(pool, def.Id)
		end
	end
	return pool[rng:NextInteger(1, #pool)]
end

local runBot

local function spawnBot(team)
	local list = spawns[team]
	local charId = randomCharacter(team == "Heroes" and "Hero" or "Villain")
	local model = CharacterService.SpawnBot(charId, list[rng:NextInteger(1, #list)], team, botFolder)
	if model and state.Phase == "Round" then
		Combat.Register(model, team, nil)
		task.spawn(runBot, model, team)
	elseif model then
		model:Destroy()
	end
end

-- Simple AI: chase the nearest enemy, punch in range, fire abilities when ready.
function runBot(model, team)
	local hum = model:FindFirstChildOfClass("Humanoid")
	local root = model:FindFirstChild("HumanoidRootPart")
	local def = Characters.Get(model:GetAttribute("CharId"))
	while model.Parent and hum.Health > 0 and state.Phase == "Round" do
		local target, best = nil, math.huge
		for _, enemy in ipairs(Combat.EnemiesOf(team)) do
			local d = (enemy.HumanoidRootPart.Position - root.Position).Magnitude
			if d < best then
				target, best = enemy, d
			end
		end
		if target then
			local pos = target.HumanoidRootPart.Position
			hum:MoveTo(pos)
			if best < 6.5 then
				Combat.Use(model, "Punch", pos)
			end
			if rng:NextNumber() < 0.35 then
				for _, slot in ipairs({ "Ultimate", "Ability3", "Ability2", "Ability1" }) do
					local ab = def.Abilities[slot]
					local reach = ab and (ab.Range or ab.Radius or 12) or 0
					if ab and (ab.Kind == "Buff" or ab.Kind == "Heal" or best <= reach * 0.85) then
						if Combat.Use(model, slot, pos) then
							break
						end
					end
				end
			end
		end
		task.wait(0.3)
	end
end

CharacterService.OnDeath = function(model, player)
	local info, killerInfo = Combat.HandleDeath(model)
	if state.Phase == "Round" and info then
		local other = info.Team == "Heroes" and "Villains" or "Heroes"
		state.Score[other] += 1
		if killerInfo and killerInfo.Player then
			local profile = DataService.Get(killerInfo.Player)
			if profile then
				profile.Kills += 1
				DataService.AddCoins(killerInfo.Player, Config.KillCoins)
				Remotes.Notify:FireClient(killerInfo.Player, "+" .. Config.KillCoins .. " coins  -  Knockout!")
			end
		end
		broadcast()
	end
	-- Players respawn automatically (Players.RespawnTime); bots are respawned here
	if not player then
		task.delay(Config.RespawnTime, function()
			local team = info and info.Team
			model:Destroy()
			if team and state.Phase == "Round" then
				spawnBot(team)
			end
		end)
	end
end

-- -------------------------------------------------------------- game loop

local function readyPlayers()
	local list = {}
	for _, player in ipairs(Players:GetPlayers()) do
		if DataService.Get(player) and not afk[player] then
			table.insert(list, player)
		end
	end
	return list
end

local function intermission()
	state.Phase = "Intermission"
	state.MapOptions = Maps.PickOptions(3, rng)
	state.MapId = nil
	state.Winner = nil
	state.Score = { Heroes = 0, Villains = 0 }
	table.clear(playerVotes)
	countVotes()
	state.TimeLeft = Config.Intermission
	while state.TimeLeft > 0 do
		state.Waiting = #readyPlayers() < Config.MinPlayers
		if state.Waiting then
			state.TimeLeft = Config.Intermission
		end
		broadcast()
		task.wait(1)
		if not state.Waiting then
			state.TimeLeft -= 1
		end
	end
	-- Winning map: most votes, ties broken at random
	countVotes()
	local top, winners = -1, {}
	for _, id in ipairs(state.MapOptions) do
		local v = state.Votes[id]
		if v > top then
			top, winners = v, { id }
		elseif v == top then
			table.insert(winners, id)
		end
	end
	return winners[rng:NextInteger(1, #winners)]
end

local function hazardLoop()
	while state.Phase == "Round" do
		for model in pairs(Combat.Fighters()) do
			local root = model:FindFirstChild("HumanoidRootPart")
			if root then
				for _, h in ipairs(hazards) do
					local d = root.Position - h.Position
					if math.abs(d.X) < h.Size.X / 2 and math.abs(d.Z) < h.Size.Z / 2 and d.Y < 6 then
						Combat.Damage(nil, model, h.Damage, nil)
						break
					end
				end
			end
		end
		task.wait(0.5)
	end
end

local function round(mapId)
	state.MapId = mapId
	local _
	_, spawns, hazards = WorldBuilder.BuildMap(mapId)
	botFolder = Instance.new("Folder")
	botFolder.Name = "Bots"
	botFolder.Parent = workspace

	-- Shuffle players into two balanced teams
	local players = readyPlayers()
	for i = #players, 2, -1 do
		local j = rng:NextInteger(1, i)
		players[i], players[j] = players[j], players[i]
	end
	table.clear(playerTeam)
	local counts = { Heroes = 0, Villains = 0 }
	local first = rng:NextNumber() < 0.5 and "Heroes" or "Villains"
	for i, player in ipairs(players) do
		local team = (i % 2 == 1) and first or (first == "Heroes" and "Villains" or "Heroes")
		playerTeam[player] = team
		player.Team = teamObjects[team]
		counts[team] += 1
	end

	state.Phase = "Round"
	state.TimeLeft = Config.RoundTime
	Combat.Clear()
	Combat.Enabled = true
	for _, player in ipairs(players) do
		task.spawn(spawnInRound, player)
	end
	for _, team in ipairs({ "Heroes", "Villains" }) do
		for _ = counts[team] + 1, Config.BotsFillTeamTo do
			task.spawn(spawnBot, team)
		end
	end
	task.spawn(hazardLoop)

	while state.TimeLeft > 0 and state.Score.Heroes < Config.KillsToWin and state.Score.Villains < Config.KillsToWin do
		broadcast()
		task.wait(1)
		state.TimeLeft -= 1
		if #readyPlayers() == 0 then
			break
		end
	end

	-- Results
	Combat.Enabled = false
	state.Phase = "Results"
	state.TimeLeft = Config.ResultsTime
	if state.Score.Heroes > state.Score.Villains then
		state.Winner = "Heroes"
	elseif state.Score.Villains > state.Score.Heroes then
		state.Winner = "Villains"
	else
		state.Winner = "Draw"
	end
	for player, team in pairs(playerTeam) do
		local profile = DataService.Get(player)
		if profile and player.Parent then
			local won = state.Winner == team
			if won then
				profile.Wins += 1
			end
			local reward = won and Config.WinCoins or Config.LoseCoins
			DataService.AddCoins(player, reward)
			Remotes.Notify:FireClient(player, (won and "Victory!  +" or "Round over.  +") .. reward .. " coins")
		end
	end
	broadcast()
	task.wait(Config.ResultsTime)

	-- Back to the lobby
	Combat.Clear()
	table.clear(playerTeam)
	botFolder:Destroy()
	state.Phase = "Intermission"
	for _, player in ipairs(Players:GetPlayers()) do
		task.spawn(RoundService.SpawnInLobby, player)
		task.spawn(DataService.Save, player)
	end
	WorldBuilder.DestroyMap()
end

function RoundService.Run()
	while true do
		local ok, err = pcall(function()
			local mapId = intermission()
			round(mapId)
		end)
		if not ok then
			-- Never let one bad round stop the game: clean up and start over
			warn("[Capefall] Round error:", err)
			Remotes.Notify:FireAllClients("SERVER ERROR: " .. tostring(err))
			Combat.Enabled = false
			Combat.Clear()
			table.clear(playerTeam)
			if botFolder then
				botFolder:Destroy()
			end
			state.Phase = "Intermission"
			pcall(WorldBuilder.DestroyMap)
			for _, player in ipairs(Players:GetPlayers()) do
				task.spawn(RoundService.SpawnInLobby, player)
			end
			task.wait(3)
		end
	end
end

-- AFK players stay in the lobby: they are never put on a team or sent to a map.
Remotes.SetAfk.OnServerEvent:Connect(function(player, on)
	on = on == true
	if (afk[player] == true) == on then
		return
	end
	afk[player] = on or nil
	player:SetAttribute("AFK", on)
	if on and playerTeam[player] then
		-- Switched on in the middle of a round: go back to the lobby
		playerTeam[player] = nil
		task.spawn(RoundService.SpawnInLobby, player)
	end
end)

function RoundService.PlayerRemoving(player)
	afk[player] = nil
	playerVotes[player] = nil
	playerTeam[player] = nil
	RoundService.KeepPosition[player] = nil
end

return RoundService
