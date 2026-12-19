-- Global tuning values for Capefall.
return {
	GameName = "CAPEFALL",
	Subtitle = "Heroes vs Villains",

	-- Round flow
	MinPlayers = 1, -- set to 2+ for public servers
	Intermission = 25,
	RoundTime = 240,
	ResultsTime = 8,
	KillsToWin = 25,
	RespawnTime = 4,
	BotsFillTeamTo = 2, -- bots fill each team up to this many fighters (0 = no bots)

	-- Economy
	StartCoins = 600,
	KillCoins = 15,
	WinCoins = 150,
	LoseCoins = 60,

	-- Starters (always owned)
	StarterHero = "VoltKid",
	StarterVillain = "Grimjack",

	-- Ultimate charge (0..100)
	UltPerDamage = 0.4,
	UltPerSecond = 1,

	-- Ability slots, in HUD order
	Slots = { "Punch", "Ability1", "Ability2", "Ability3", "Ultimate" },
	SlotKeys = { Punch = "M1", Ability1 = "Q", Ability2 = "E", Ability3 = "R", Ultimate = "G" },

	-- World placement
	LobbyOrigin = Vector3.new(0, 400, 0),
	MapOrigin = Vector3.new(0, 0, 0),

	-- Animation asset ids. Upload the animations exported from Blender
	-- (blender/out/characters/*.fbx), then paste the ids here.
	-- 0 = use the built-in procedural fallback pose.
	Animations = {
		Punch = 0,
		Cast = 0,
		Slam = 0,
		Dash = 0,
		Channel = 0,
		Ultimate = 0,
	},
}
