--!strict
-- TAG BLITZ shared configuration. Tweak numbers and asset ids here.

local Config = {}

Config.GameName = "TAG BLITZ"

-- Round flow
Config.IntermissionTime = 12
Config.MinParticipants = 2 -- bots fill empty slots so you can test alone
Config.BotFillTo = 5 -- total participants (players + bots) when few players are online
Config.RoundStartFreeze = 3
Config.CurseTime = 18 -- seconds until the curse explodes on whoever is IT
Config.CurseTimeMin = 9 -- the fuse gets shorter as players are eliminated
Config.TagRange = 5.5
Config.TagBackImmunity = 1.25 -- seconds the previous IT cannot be tagged back
Config.BaseSpeed = 18
Config.ItSpeed = 22
Config.ItSpeedPerPass = 0.6 -- like a speeding ball: every pass makes the curse faster
Config.ItSpeedMax = 30

-- Deflect (the timing "parry", everyone has it)
Config.DeflectWindow = 0.45
Config.DeflectCooldown = 4
Config.DeflectStun = 1.4

-- Rewards
Config.CoinsPerSurvive = 10 -- for each elimination you outlive
Config.CoinsPerWin = 60
Config.CoinsPerDeflect = 5
Config.StartCoins = 100

export type Ability = {
	Id: string,
	Name: string,
	Desc: string,
	Cooldown: number,
	Price: number,
	Color: Color3,
	Glyph: string,
	Image: string?,
}

-- ForgeGUI generated images (published to Roblox). Empty string = fall back to glyph.
Config.Images = {
	Logo = "rbxassetid://126044898650582",
	Dash = "rbxassetid://104937804858972",
	Blink = "rbxassetid://131459204922017",
}

Config.Abilities = {
	{
		Id = "Dash",
		Name = "Dash",
		Desc = "Burst forward at high speed.",
		Cooldown = 5,
		Price = 0,
		Color = Color3.fromRGB(60, 220, 255),
		Glyph = "💨",
	},
	{
		Id = "Blink",
		Name = "Blink",
		Desc = "Teleport a short distance ahead.",
		Cooldown = 9,
		Price = 150,
		Color = Color3.fromRGB(180, 90, 255),
		Glyph = "🌀",
	},
	{
		Id = "Shield",
		Name = "Aegis",
		Desc = "2.5s bubble. You cannot be tagged.",
		Cooldown = 14,
		Price = 300,
		Color = Color3.fromRGB(255, 205, 70),
		Glyph = "🛡️",
	},
	{
		Id = "Freeze",
		Name = "Frost Nova",
		Desc = "Slow everyone near you for 3s.",
		Cooldown = 13,
		Price = 400,
		Color = Color3.fromRGB(140, 210, 255),
		Glyph = "❄️",
	},
	{
		Id = "Phantom",
		Name = "Phantom",
		Desc = "Turn invisible and faster for 3s.",
		Cooldown = 15,
		Price = 550,
		Color = Color3.fromRGB(160, 255, 190),
		Glyph = "👻",
	},
	{
		Id = "Leap",
		Name = "Sky Leap",
		Desc = "Launch high into the air.",
		Cooldown = 8,
		Price = 250,
		Color = Color3.fromRGB(255, 130, 90),
		Glyph = "🚀",
	},
} :: { Ability }

function Config.GetAbility(id: string): Ability?
	for _, a in Config.Abilities do
		if a.Id == id then
			return a
		end
	end
	return nil
end

-- Sounds. These ship with every Roblox install, so they always play.
-- Replace with your own uploaded asset ids (rbxassetid://123) any time.
Config.Sounds = {
	Tag = "rbxasset://sounds/electronicpingshort.wav",
	Dash = "rbxasset://sounds/swoosh.wav",
	Deflect = "rbxasset://sounds/swordlunge.wav",
	DeflectReady = "rbxasset://sounds/unsheath.wav",
	Explode = "rbxasset://sounds/collide.wav",
	Click = "rbxasset://sounds/clickfast.wav",
	Beep = "rbxasset://sounds/button.wav",
	Win = "rbxasset://sounds/victory.wav",
	Ability = "rbxasset://sounds/flashbulb.wav",
	Freeze = "rbxasset://sounds/snap.wav",
	Buy = "rbxasset://sounds/switch.wav",
	Error = "rbxasset://sounds/uuhhh.mp3",
}

-- Background music (rbxassetid://...). Leave empty for no music.
Config.Music = {
	Lobby = "",
	Battle = "",
}

return Config
