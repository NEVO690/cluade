-- Always-on HUD: round banner, coins, lobby buttons, map vote squares,
-- the 5-slot ability bar with the ultimate charge, and toasts.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)
local Maps = require(Shared.Maps)
local Remotes = require(Shared.Remotes)
local Ui = require(script.Parent.Ui)

local Hud = {}
local C = Ui.Colors
local player = Players.LocalPlayer

local banner, coins, lobbyButtons, votePanel, voteCards, bar, slots, ultFill, ultText, toast, result
local myVote
local cooldownEnd = {} -- [slot] = os.clock() time

Hud.OnAbility = nil -- function(slot), set by the client entry point
Hud.OnOpen = nil -- function(name)

function Hud.Build(screen)
	-- Top banner
	banner = Ui.Frame(screen, {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 10), Size = UDim2.fromOffset(430, 56), BackgroundColor3 = C.Bg,
		BackgroundTransparency = 0.15,
	})
	Ui.Corner(banner, 12)
	local heroes = Ui.Label(banner, "0", { Name = "Heroes", Position = UDim2.fromOffset(12, 6), Size = UDim2.fromOffset(110, 44), TextSize = 30, Font = Enum.Font.GothamBlack, TextColor3 = C.Hero })
	local villains = Ui.Label(banner, "0", { Name = "Villains", Position = UDim2.new(1, -122, 0, 6), Size = UDim2.fromOffset(110, 44), TextSize = 30, Font = Enum.Font.GothamBlack, TextColor3 = C.Villain })
	Ui.Label(banner, "", { Name = "Phase", Position = UDim2.fromOffset(120, 4), Size = UDim2.new(1, -240, 0, 20), TextSize = 12, TextColor3 = C.Dim })
	Ui.Label(banner, "", { Name = "Timer", Position = UDim2.fromOffset(120, 22), Size = UDim2.new(1, -240, 0, 28), TextSize = 24, Font = Enum.Font.GothamBlack })
	heroes.Visible = false
	villains.Visible = false

	-- Coins
	coins = Ui.Label(screen, "0", {
		AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0, 14), Size = UDim2.fromOffset(170, 40), BackgroundTransparency = 0.15,
		BackgroundColor3 = C.Bg, TextColor3 = C.Gold, TextSize = 20, Font = Enum.Font.GothamBlack,
	})
	Ui.Corner(coins, 10)

	-- Lobby buttons
	lobbyButtons = Ui.Frame(screen, { AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(0, 14, 0.5, 0), Size = UDim2.fromOffset(150, 112), BackgroundTransparency = 1 })
	local collection = Ui.Button(lobbyButtons, "COLLECTION", { Size = UDim2.new(1, 0, 0, 50), BackgroundColor3 = C.Hero })
	local crates = Ui.Button(lobbyButtons, "CRATES", { Position = UDim2.fromOffset(0, 60), Size = UDim2.new(1, 0, 0, 50), BackgroundColor3 = C.Gold, TextColor3 = Color3.new(0, 0, 0) })
	collection.Activated:Connect(function()
		if Hud.OnOpen then Hud.OnOpen("Collection") end
	end)
	crates.Activated:Connect(function()
		if Hud.OnOpen then Hud.OnOpen("Crates") end
	end)

	-- Map vote: three square cards
	votePanel = Ui.Frame(screen, {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 76), Size = UDim2.fromOffset(520, 196), BackgroundColor3 = C.Bg,
		BackgroundTransparency = 0.15, Visible = false,
	})
	Ui.Corner(votePanel, 12)
	Ui.Label(votePanel, "VOTE FOR THE NEXT MAP", { Position = UDim2.fromOffset(0, 6), Size = UDim2.new(1, 0, 0, 22), TextSize = 14 })
	voteCards = {}
	for i = 1, 3 do
		local card = Ui.Button(votePanel, "", { Position = UDim2.fromOffset(22 + (i - 1) * 164, 34), Size = UDim2.fromOffset(148, 148), AutoButtonColor = false })
		local stroke = Ui.Stroke(card, C.Panel2, 3)
		local image = Ui.Image(card, "", { Size = UDim2.fromScale(1, 1) })
		Ui.Corner(image, 8)
		local gradient = Instance.new("UIGradient")
		gradient.Rotation = 90
		gradient.Parent = card
		local name = Ui.Label(card, "", {
			Position = UDim2.new(0, 0, 1, -44), Size = UDim2.new(1, 0, 0, 44), TextSize = 14, BackgroundColor3 = Color3.new(0, 0, 0),
			BackgroundTransparency = 0.4, ZIndex = 3,
		})
		Ui.Corner(name, 8)
		local votes = Ui.Label(card, "0", {
			Position = UDim2.new(1, -40, 0, 6), Size = UDim2.fromOffset(34, 26), TextSize = 16, BackgroundColor3 = Color3.new(0, 0, 0),
			BackgroundTransparency = 0.3, ZIndex = 3, Font = Enum.Font.GothamBlack,
		})
		Ui.Corner(votes, 8)
		voteCards[i] = { Card = card, Stroke = stroke, Image = image, Gradient = gradient, Name = name, Votes = votes, MapId = nil }
		card.Activated:Connect(function()
			local id = voteCards[i].MapId
			if id then
				myVote = id
				Remotes.VoteMap:FireServer(id)
				for _, c in ipairs(voteCards) do
					c.Stroke.Color = c.MapId == myVote and C.Gold or C.Panel2
				end
			end
		end)
	end

	-- Ability bar
	bar = Ui.Frame(screen, {
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -18), Size = UDim2.fromOffset(420, 104), BackgroundTransparency = 1,
		Visible = false,
	})
	local ultBack = Ui.Frame(bar, { Position = UDim2.fromOffset(0, 0), Size = UDim2.new(1, 0, 0, 18), BackgroundColor3 = C.Bg })
	Ui.Corner(ultBack, 9)
	ultFill = Ui.Frame(ultBack, { Size = UDim2.fromScale(0, 1), BackgroundColor3 = C.Gold })
	Ui.Corner(ultFill, 9)
	ultText = Ui.Label(ultBack, "ULTIMATE 0%", { Size = UDim2.fromScale(1, 1), TextSize = 11, ZIndex = 3 })
	slots = {}
	for i, slot in ipairs(Config.Slots) do
		local button = Ui.Button(bar, "", { Position = UDim2.fromOffset((i - 1) * 86, 26), Size = UDim2.fromOffset(76, 76), BackgroundColor3 = C.Bg, AutoButtonColor = false })
		local stroke = Ui.Stroke(button, slot == "Ultimate" and C.Gold or C.Panel2, 3)
		local name = Ui.Label(button, "", { Position = UDim2.fromOffset(4, 22), Size = UDim2.new(1, -8, 1, -28), TextSize = 11 })
		local key = Ui.Label(button, Config.SlotKeys[slot], {
			Position = UDim2.fromOffset(4, 4), Size = UDim2.fromOffset(28, 18), TextSize = 11, BackgroundTransparency = 0,
			BackgroundColor3 = slot == "Ultimate" and C.Gold or C.Panel2, TextColor3 = slot == "Ultimate" and Color3.new(0, 0, 0) or C.Text, ZIndex = 4,
		})
		Ui.Corner(key, 5)
		local shade = Ui.Frame(button, {
			AnchorPoint = Vector2.new(0, 1), Position = UDim2.fromScale(0, 1), Size = UDim2.fromScale(1, 0), BackgroundColor3 = Color3.new(0, 0, 0),
			BackgroundTransparency = 0.4, ZIndex = 3,
		})
		Ui.Corner(shade, 8)
		local count = Ui.Label(button, "", { Size = UDim2.fromScale(1, 1), TextSize = 22, Font = Enum.Font.GothamBlack, ZIndex = 5 })
		slots[slot] = { Button = button, Stroke = stroke, Name = name, Shade = shade, Count = count }
		button.Activated:Connect(function()
			if Hud.OnAbility then Hud.OnAbility(slot) end
		end)
	end

	-- Toast + result
	toast = Ui.Label(screen, "", {
		AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -140), Size = UDim2.fromOffset(420, 34), BackgroundColor3 = C.Bg,
		BackgroundTransparency = 1, TextTransparency = 1, TextSize = 16,
	})
	Ui.Corner(toast, 10)
	result = Ui.Label(screen, "", {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.32), Size = UDim2.fromOffset(700, 90), TextSize = 60,
		Font = Enum.Font.GothamBlack, Visible = false, TextStrokeTransparency = 0.3,
	})
end

function Hud.SetProfile(profile)
	coins.Text = string.format("%d COINS", profile.Coins)
end

function Hud.Toast(text)
	toast.Text = text
	toast.BackgroundTransparency = 0.15
	toast.TextTransparency = 0
	task.delay(2.2, function()
		if toast.Text == text then
			TweenService:Create(toast, TweenInfo.new(0.5), { BackgroundTransparency = 1, TextTransparency = 1 }):Play()
		end
	end)
end

function Hud.SetState(state)
	local inRound = state.Phase == "Round"
	local phase, timer = banner.Phase, banner.Timer
	banner.Heroes.Visible = state.Phase ~= "Intermission"
	banner.Villains.Visible = state.Phase ~= "Intermission"
	banner.Heroes.Text = tostring(state.Score.Heroes)
	banner.Villains.Text = tostring(state.Score.Villains)
	timer.Text = Ui.Time(state.TimeLeft)
	if state.Phase == "Intermission" then
		phase.Text = state.Waiting and "WAITING FOR PLAYERS" or "NEXT ROUND IN"
	elseif inRound then
		local map = Maps.Info[state.MapId]
		phase.Text = string.upper(map and map.Name or "BATTLE") .. "  -  FIRST TO " .. Config.KillsToWin
	else
		phase.Text = "ROUND OVER"
	end

	-- Vote cards
	votePanel.Visible = state.Phase == "Intermission"
	if votePanel.Visible then
		if myVote and not table.find(state.MapOptions, myVote) then
			myVote = nil
		end
		for i, card in ipairs(voteCards) do
			local id = state.MapOptions[i]
			local map = id and Maps.Info[id]
			card.Card.Visible = map ~= nil
			if map then
				card.MapId = id
				card.Name.Text = string.upper(map.Name)
				card.Votes.Text = tostring(state.Votes[id] or 0)
				card.Image.Image = map.Image
				card.Card.BackgroundColor3 = Color3.new(1, 1, 1)
				card.Gradient.Color = ColorSequence.new(map.Accent, map.Floor)
				card.Stroke.Color = id == myVote and C.Gold or C.Panel2
			end
		end
	end

	-- Result banner
	result.Visible = state.Phase == "Results"
	if result.Visible then
		if state.Winner == "Heroes" then
			result.Text, result.TextColor3 = "HEROES WIN!", C.Hero
		elseif state.Winner == "Villains" then
			result.Text, result.TextColor3 = "VILLAINS WIN!", C.Villain
		else
			result.Text, result.TextColor3 = "DRAW!", C.Text
		end
	end
end

-- Called every frame by the client entry point.
function Hud.Update()
	local model = player.Character
	local team = model and model:GetAttribute("Team")
	local fighting = team == "Heroes" or team == "Villains"
	bar.Visible = fighting
	lobbyButtons.Visible = not fighting
	if not fighting then
		return
	end
	local def = Characters.Get(model:GetAttribute("CharId"))
	if not def then
		return
	end
	local ult = model:GetAttribute("Ult") or 0
	ultFill.Size = UDim2.fromScale(math.clamp(ult / 100, 0, 1), 1)
	ultText.Text = ult >= 100 and "ULTIMATE READY  -  PRESS G" or string.format("ULTIMATE %d%%", ult)
	local now = os.clock()
	for _, slot in ipairs(Config.Slots) do
		local ui = slots[slot]
		local ab = def.Abilities[slot]
		if not ab then
			ui.Name.Text = "COMING SOON"
			ui.Name.TextColor3 = C.Dim
			ui.Shade.Size = UDim2.fromScale(1, 1)
			ui.Count.Text = ""
		else
			ui.Name.Text = ab.Name
			ui.Name.TextColor3 = C.Text
			local left = (cooldownEnd[slot] or 0) - now
			if slot == "Ultimate" then
				ui.Shade.Size = UDim2.fromScale(1, 1 - math.clamp(ult / 100, 0, 1))
				ui.Count.Text = ""
				ui.Stroke.Color = ult >= 100 and Color3.new(1, 1, 1) or C.Gold
			elseif left > 0 then
				ui.Shade.Size = UDim2.fromScale(1, math.clamp(left / ab.Cooldown, 0, 1))
				ui.Count.Text = ab.Cooldown >= 1 and string.format("%.1f", left) or ""
			else
				ui.Shade.Size = UDim2.fromScale(1, 0)
				ui.Count.Text = ""
			end
		end
	end
end

function Hud.StartCooldown(slot, duration)
	cooldownEnd[slot] = os.clock() + duration
end

function Hud.ResetCooldowns()
	table.clear(cooldownEnd)
end

return Hud
