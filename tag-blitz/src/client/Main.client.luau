--!nonstrict
-- TAG BLITZ client: HUD, shop, input, sounds and visual effects.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local CollectionService = game:GetService("CollectionService")
local SoundService = game:GetService("SoundService")
local Debris = game:GetService("Debris")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local StateRemote = Remotes:WaitForChild("State") :: RemoteEvent
local EffectRemote = Remotes:WaitForChild("Effect") :: RemoteEvent
local AbilityRemote = Remotes:WaitForChild("UseAbility") :: RemoteEvent
local DeflectRemote = Remotes:WaitForChild("Deflect") :: RemoteEvent
local ShopRemote = Remotes:WaitForChild("Shop") :: RemoteFunction

local player = Players.LocalPlayer
local camera = workspace.CurrentCamera

local CYAN = Color3.fromRGB(60, 220, 255)
local PURPLE = Color3.fromRGB(170, 90, 255)
local RED = Color3.fromRGB(255, 60, 80)
local GOLD = Color3.fromRGB(255, 205, 70)
local PANEL = Color3.fromRGB(18, 16, 30)
local WHITE = Color3.new(1, 1, 1)
local FONT_BOLD = Enum.Font.GothamBlack
local FONT = Enum.Font.GothamBold

----------------------------------------------------------------------
-- Sounds
----------------------------------------------------------------------
local sounds = {}
for name, id in Config.Sounds do
	local s = Instance.new("Sound")
	s.Name = name
	s.SoundId = id
	s.Volume = 0.6
	s.Parent = SoundService
	sounds[name] = s
end

local function play(name: string, pitch: number?)
	local s = sounds[name]
	if s then
		s.PlaybackSpeed = pitch or 1
		s:Play()
	end
end

local music = Instance.new("Sound")
music.Name = "Music"
music.Looped = true
music.Volume = 0.3
music.Parent = SoundService

local function setMusic(id: string)
	if music.SoundId == id then
		return
	end
	music:Stop()
	music.SoundId = id
	if id ~= "" then
		music:Play()
	end
end

----------------------------------------------------------------------
-- UI helpers
----------------------------------------------------------------------
local function make(class: string, props: { [string]: any }, children: { Instance }?): any
	local inst = Instance.new(class)
	for k, v in props do
		if k ~= "Parent" then
			(inst :: any)[k] = v
		end
	end
	if children then
		for _, c in children do
			c.Parent = inst
		end
	end
	if props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end

local function corner(radius: number)
	return make("UICorner", { CornerRadius = UDim.new(0, radius) })
end

local function stroke(color: Color3, thickness: number, transparency: number?)
	return make("UIStroke", {
		Color = color,
		Thickness = thickness,
		Transparency = transparency or 0,
		ApplyStrokeMode = Enum.ApplyStrokeMode.Border,
	})
end

local function textStroke(thickness: number)
	return make("UIStroke", { Color = Color3.fromRGB(10, 8, 20), Thickness = thickness })
end

local function gradient(a: Color3, b: Color3, rotation: number?)
	return make("UIGradient", { Color = ColorSequence.new(a, b), Rotation = rotation or 0 })
end

local function label(props: { [string]: any }, children: { Instance }?)
	props.BackgroundTransparency = props.BackgroundTransparency or 1
	props.Font = props.Font or FONT
	props.TextColor3 = props.TextColor3 or WHITE
	props.TextScaled = if props.TextScaled == nil then true else props.TextScaled
	return make("TextLabel", props, children)
end

local function tween(inst: Instance, time: number, goal: { [string]: any }, style: Enum.EasingStyle?, dir: Enum.EasingDirection?)
	local tw = TweenService:Create(inst, TweenInfo.new(time, style or Enum.EasingStyle.Quad, dir or Enum.EasingDirection.Out), goal)
	tw:Play()
	return tw
end

local function hoverButton(button: GuiButton)
	local scale = make("UIScale", { Parent = button })
	button.MouseEnter:Connect(function()
		tween(scale, 0.12, { Scale = 1.06 })
	end)
	button.MouseLeave:Connect(function()
		tween(scale, 0.12, { Scale = 1 })
	end)
	button.MouseButton1Down:Connect(function()
		tween(scale, 0.08, { Scale = 0.94 })
	end)
	button.MouseButton1Up:Connect(function()
		tween(scale, 0.12, { Scale = 1.06 })
	end)
end

----------------------------------------------------------------------
-- Build the HUD
----------------------------------------------------------------------
local gui = make("ScreenGui", {
	Name = "TagBlitzUI",
	ResetOnSpawn = false,
	IgnoreGuiInset = true,
	ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	DisplayOrder = 5,
	Parent = player:WaitForChild("PlayerGui"),
})

-- Scale the whole HUD with the screen so it fits phones and 4K alike.
local uiScale = make("UIScale", { Parent = gui })
local function refreshScale()
	local size = camera.ViewportSize
	uiScale.Scale = math.clamp(math.min(size.X / 1280, size.Y / 720), 0.55, 1.5)
end
refreshScale()
camera:GetPropertyChangedSignal("ViewportSize"):Connect(refreshScale)

-- Red danger border while you are IT
local danger = make("Frame", {
	Name = "Danger",
	Size = UDim2.fromScale(1, 1),
	BackgroundTransparency = 1,
	Visible = false,
	Parent = gui,
}, { make("UIStroke", { Color = RED, Thickness = 16, Transparency = 0.4, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) })
local dangerStroke = danger:FindFirstChildOfClass("UIStroke")

-- Top status bar
local topBar = make("Frame", {
	Name = "TopBar",
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 48),
	Size = UDim2.fromOffset(440, 74),
	BackgroundColor3 = PANEL,
	BackgroundTransparency = 0.15,
	Parent = gui,
}, { corner(18), stroke(CYAN, 2.5), gradient(Color3.fromRGB(255, 255, 255), Color3.fromRGB(190, 170, 255), 90) })
local topStroke = topBar:FindFirstChildOfClass("UIStroke")

local phaseLabel = label({
	Name = "Phase",
	Position = UDim2.fromOffset(20, 6),
	Size = UDim2.new(1, -40, 0, 18),
	Text = "INTERMISSION",
	TextColor3 = CYAN,
	Font = FONT,
	Parent = topBar,
})
local mainLabel = label({
	Name = "Main",
	Position = UDim2.fromOffset(20, 24),
	Size = UDim2.new(1, -40, 0, 32),
	Text = "",
	Font = FONT_BOLD,
	Parent = topBar,
}, { textStroke(2) })
local barBack = make("Frame", {
	Name = "Fuse",
	Position = UDim2.new(0, 20, 1, -14),
	Size = UDim2.new(1, -40, 0, 7),
	BackgroundColor3 = Color3.fromRGB(50, 46, 76),
	Parent = topBar,
}, { corner(4) })
local barFill = make("Frame", {
	Size = UDim2.fromScale(1, 1),
	BackgroundColor3 = WHITE,
	Parent = barBack,
}, { corner(4), gradient(CYAN, PURPLE) })

local aliveLabel = label({
	Name = "Alive",
	AnchorPoint = Vector2.new(0, 0),
	Position = UDim2.new(0.5, 232, 0, 60),
	Size = UDim2.fromOffset(100, 46),
	BackgroundColor3 = PANEL,
	BackgroundTransparency = 0.15,
	Text = "",
	Visible = false,
	Parent = gui,
}, { corner(14), stroke(PURPLE, 2), make("UIPadding", { PaddingLeft = UDim.new(0, 10), PaddingRight = UDim.new(0, 10), PaddingTop = UDim.new(0, 8), PaddingBottom = UDim.new(0, 8) }) })

-- "You're IT" banner
local itBanner = label({
	Name = "ItBanner",
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 132),
	Size = UDim2.fromOffset(520, 44),
	Text = "YOU'RE IT!  TAG SOMEONE!",
	TextColor3 = WHITE,
	Font = FONT_BOLD,
	Visible = false,
	Parent = gui,
}, { textStroke(3), gradient(Color3.fromRGB(255, 220, 120), RED, 90) })

-- Logo (ForgeGUI) shown in the lobby
local logo
if Config.Images.Logo ~= "" then
	logo = make("ImageLabel", {
		Name = "Logo",
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 130),
		Size = UDim2.fromOffset(360, 200),
		BackgroundTransparency = 1,
		Image = Config.Images.Logo,
		ScaleType = Enum.ScaleType.Fit,
		Parent = gui,
	})
else
	logo = label({
		Name = "Logo",
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 0, 136),
		Size = UDim2.fromOffset(420, 80),
		Text = Config.GameName,
		Font = FONT_BOLD,
		Parent = gui,
	}, { textStroke(4), gradient(CYAN, PURPLE, 20) })
end

-- Big centre text (countdown / winner)
local bigText = label({
	Name = "Big",
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.4),
	Size = UDim2.fromOffset(800, 130),
	Text = "",
	Font = FONT_BOLD,
	Visible = false,
	Parent = gui,
}, { textStroke(5), gradient(WHITE, CYAN, 90) })
local bigScale = make("UIScale", { Parent = bigText })
local subText = label({
	Name = "Sub",
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.54),
	Size = UDim2.fromOffset(700, 40),
	Text = "",
	Visible = false,
	Parent = gui,
}, { textStroke(3) })

local function showBig(text: string, sub: string?, color: Color3?)
	bigText.Text = text
	bigText.TextColor3 = color or WHITE
	bigText.Visible = true
	bigScale.Scale = 1.6
	tween(bigScale, 0.35, { Scale = 1 }, Enum.EasingStyle.Back)
	subText.Text = sub or ""
	subText.Visible = sub ~= nil
end

local function hideBig()
	bigText.Visible = false
	subText.Visible = false
end

-- Announcement feed
local feed = make("Frame", {
	Name = "Feed",
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 186),
	Size = UDim2.fromOffset(600, 120),
	BackgroundTransparency = 1,
	Parent = gui,
}, { make("UIListLayout", { HorizontalAlignment = Enum.HorizontalAlignment.Center, Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }) })
local feedOrder = 0

local function announce(text: string, color: Color3)
	feedOrder += 1
	local line = label({
		Size = UDim2.new(1, 0, 0, 28),
		Text = text,
		TextColor3 = color,
		Font = FONT_BOLD,
		LayoutOrder = feedOrder,
		TextTransparency = 1,
		Parent = feed,
	}, { textStroke(2.5) })
	tween(line, 0.2, { TextTransparency = 0 })
	task.delay(2.6, function()
		tween(line, 0.5, { TextTransparency = 1 })
		local s = line:FindFirstChildOfClass("UIStroke")
		if s then
			tween(s, 0.5, { Transparency = 1 })
		end
		Debris:AddItem(line, 0.6)
	end)
end

-- Currency pills (top left)
local function pill(name: string, y: number, color: Color3, glyph: string)
	local frame = make("Frame", {
		Name = name,
		Position = UDim2.fromOffset(18, y),
		Size = UDim2.fromOffset(170, 44),
		BackgroundColor3 = PANEL,
		BackgroundTransparency = 0.15,
		Parent = gui,
	}, { corner(22), stroke(color, 2) })
	label({ Position = UDim2.fromOffset(8, 6), Size = UDim2.fromOffset(32, 32), Text = glyph, Parent = frame })
	local value = label({
		Name = "Value",
		Position = UDim2.fromOffset(46, 8),
		Size = UDim2.new(1, -60, 0, 28),
		Text = "0",
		TextXAlignment = Enum.TextXAlignment.Left,
		Font = FONT_BOLD,
		TextColor3 = color,
		Parent = frame,
	})
	return value
end
local coinsValue = pill("Coins", 120, GOLD, "⚡")
local winsValue = pill("Wins", 172, CYAN, "🏆")

-- Shop button
local shopButton = make("TextButton", {
	Name = "ShopButton",
	Position = UDim2.fromOffset(18, 228),
	Size = UDim2.fromOffset(170, 52),
	BackgroundColor3 = WHITE,
	Text = "ABILITIES",
	TextColor3 = WHITE,
	Font = FONT_BOLD,
	TextSize = 22,
	AutoButtonColor = false,
	Parent = gui,
}, { corner(16), stroke(WHITE, 2, 0.4), gradient(PURPLE, Color3.fromRGB(90, 60, 230), 90), })
hoverButton(shopButton)

-- Help text
local help = label({
	Name = "Help",
	AnchorPoint = Vector2.new(0.5, 1),
	Position = UDim2.new(0.5, 0, 1, -18),
	Size = UDim2.fromOffset(700, 24),
	Text = "[Q] Ability    [F] Deflect — time it right to stun the tagger!    Don't hold the curse when it explodes.",
	TextTransparency = 0.15,
	Parent = gui,
}, { textStroke(2) })

----------------------------------------------------------------------
-- Action buttons (ability + deflect)
----------------------------------------------------------------------
local touch = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled

local function actionButton(name: string, size: number, pos: UDim2, color: Color3, key: string)
	local button = make("ImageButton", {
		Name = name,
		AnchorPoint = Vector2.new(1, 1),
		Position = pos,
		Size = UDim2.fromOffset(size, size),
		BackgroundColor3 = PANEL,
		BackgroundTransparency = 0.1,
		AutoButtonColor = false,
		ClipsDescendants = false,
		Parent = gui,
	}, { corner(size), stroke(color, 4) })
	local icon = make("ImageLabel", {
		Name = "Icon",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromScale(0.72, 0.72),
		BackgroundTransparency = 1,
		ScaleType = Enum.ScaleType.Fit,
		Parent = button,
	})
	local glyph = label({
		Name = "Glyph",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromScale(0.6, 0.6),
		Text = "",
		Parent = button,
	})
	local shade = make("Frame", {
		Name = "Shade",
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = Color3.fromRGB(8, 6, 16),
		BackgroundTransparency = 0.25,
		Visible = false,
		Parent = button,
	}, { corner(size) })
	local cd = label({
		Name = "Cooldown",
		AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromScale(0.6, 0.45),
		Text = "",
		Font = FONT_BOLD,
		Parent = shade,
	}, { textStroke(2) })
	label({
		Name = "Key",
		AnchorPoint = Vector2.new(0.5, 0),
		Position = UDim2.new(0.5, 0, 1, -8),
		Size = UDim2.fromOffset(34, 22),
		BackgroundTransparency = 0,
		BackgroundColor3 = color,
		Text = key,
		TextColor3 = Color3.fromRGB(14, 12, 24),
		Font = FONT_BOLD,
		Visible = not touch,
		Parent = button,
	}, { corner(8) })
	hoverButton(button)
	return { Button = button, Icon = icon, Glyph = glyph, Shade = shade, Cd = cd, Stroke = button:FindFirstChildOfClass("UIStroke"), ReadyAt = 0, Dur = 1 }
end

local abilityUi = actionButton("Ability", 112, if touch then UDim2.new(1, -150, 1, -110) else UDim2.new(1, -30, 1, -44), CYAN, "Q")
local deflectUi = actionButton("Deflect", 92, if touch then UDim2.new(1, -150, 1, -240) else UDim2.new(1, -160, 1, -44), RED, "F")
deflectUi.Glyph.Text = "⚔️"

local function refreshAbilityIcon()
	local ability = Config.GetAbility(player:GetAttribute("Equipped") or "Dash") or Config.Abilities[1]
	local image = Config.Images[ability.Id] or ""
	abilityUi.Icon.Image = image
	abilityUi.Icon.Visible = image ~= ""
	abilityUi.Glyph.Text = if image ~= "" then "" else ability.Glyph
	abilityUi.Stroke.Color = ability.Color
end

----------------------------------------------------------------------
-- Shop panel
----------------------------------------------------------------------
local shop = make("Frame", {
	Name = "Shop",
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.52),
	Size = UDim2.fromOffset(640, 440),
	BackgroundColor3 = PANEL,
	BackgroundTransparency = 0.04,
	Visible = false,
	ZIndex = 20,
	Parent = gui,
}, { corner(24), stroke(PURPLE, 3), gradient(WHITE, Color3.fromRGB(190, 170, 255), 90) })
local shopScale = make("UIScale", { Parent = shop })
label({
	Position = UDim2.fromOffset(28, 16),
	Size = UDim2.fromOffset(360, 40),
	Text = "ABILITIES",
	TextXAlignment = Enum.TextXAlignment.Left,
	Font = FONT_BOLD,
	ZIndex = 21,
	Parent = shop,
}, { gradient(CYAN, PURPLE) })
local shopMessage = label({
	Position = UDim2.fromOffset(240, 24),
	Size = UDim2.fromOffset(310, 24),
	Text = "",
	TextXAlignment = Enum.TextXAlignment.Right,
	TextColor3 = GOLD,
	ZIndex = 21,
	Parent = shop,
})
local closeButton = make("TextButton", {
	AnchorPoint = Vector2.new(1, 0),
	Position = UDim2.new(1, -18, 0, 16),
	Size = UDim2.fromOffset(42, 42),
	BackgroundColor3 = RED,
	Text = "X",
	TextColor3 = WHITE,
	Font = FONT_BOLD,
	TextSize = 22,
	AutoButtonColor = false,
	ZIndex = 21,
	Parent = shop,
}, { corner(12) })
hoverButton(closeButton)
local list = make("ScrollingFrame", {
	Position = UDim2.fromOffset(20, 72),
	Size = UDim2.new(1, -40, 1, -92),
	BackgroundTransparency = 1,
	BorderSizePixel = 0,
	ScrollBarThickness = 6,
	ScrollBarImageColor3 = PURPLE,
	AutomaticCanvasSize = Enum.AutomaticSize.Y,
	CanvasSize = UDim2.new(),
	ZIndex = 21,
	Parent = shop,
}, {
	make("UIGridLayout", { CellSize = UDim2.fromOffset(290, 110), CellPadding = UDim2.fromOffset(12, 12), SortOrder = Enum.SortOrder.LayoutOrder }),
	make("UIPadding", { PaddingTop = UDim.new(0, 4), PaddingLeft = UDim.new(0, 4) }),
})

local shopState = { Owned = { "Dash" }, Equipped = "Dash", Coins = 0 }
local cards = {}

local function refreshShop()
	local owned = {}
	for _, id in shopState.Owned do
		owned[id] = true
	end
	for id, card in cards do
		local ability = Config.GetAbility(id)
		if shopState.Equipped == id then
			card.Action.Text = "EQUIPPED"
			card.Action.BackgroundColor3 = Color3.fromRGB(60, 190, 120)
		elseif owned[id] then
			card.Action.Text = "EQUIP"
			card.Action.BackgroundColor3 = CYAN
		else
			card.Action.Text = "⚡ " .. ability.Price
			card.Action.BackgroundColor3 = if shopState.Coins >= ability.Price then GOLD else Color3.fromRGB(110, 104, 130)
		end
	end
end

local function shopRequest(action: string, id: string?)
	local ok, result = pcall(function()
		return ShopRemote:InvokeServer(action, id)
	end)
	if ok and type(result) == "table" then
		if result.State then
			shopState = result.State
		end
		if action ~= "Get" then
			shopMessage.Text = result.Message or ""
			shopMessage.TextColor3 = if result.Ok then GOLD else RED
			play(if result.Ok then "Buy" else "Error")
		end
		refreshShop()
	end
end

for i, ability in Config.Abilities do
	local card = make("Frame", {
		Name = ability.Id,
		BackgroundColor3 = Color3.fromRGB(34, 30, 54),
		LayoutOrder = i,
		ZIndex = 22,
		Parent = list,
	}, { corner(16), stroke(ability.Color, 2, 0.2) })
	local image = Config.Images[ability.Id] or ""
	if image ~= "" then
		make("ImageLabel", {
			Position = UDim2.fromOffset(10, 12),
			Size = UDim2.fromOffset(64, 64),
			BackgroundTransparency = 1,
			Image = image,
			ScaleType = Enum.ScaleType.Fit,
			ZIndex = 23,
			Parent = card,
		})
	else
		label({ Position = UDim2.fromOffset(14, 16), Size = UDim2.fromOffset(56, 56), Text = ability.Glyph, ZIndex = 23, Parent = card })
	end
	label({
		Position = UDim2.fromOffset(84, 10),
		Size = UDim2.fromOffset(120, 24),
		Text = ability.Name,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextColor3 = ability.Color,
		Font = FONT_BOLD,
		ZIndex = 23,
		Parent = card,
	})
	label({
		Position = UDim2.new(1, -78, 0, 12),
		Size = UDim2.fromOffset(68, 18),
		Text = ability.Cooldown .. "s cooldown",
		TextXAlignment = Enum.TextXAlignment.Right,
		TextTransparency = 0.3,
		ZIndex = 23,
		Parent = card,
	})
	label({
		Position = UDim2.fromOffset(84, 36),
		Size = UDim2.fromOffset(196, 30),
		Text = ability.Desc,
		TextScaled = false,
		TextSize = 13,
		TextWrapped = true,
		TextXAlignment = Enum.TextXAlignment.Left,
		TextYAlignment = Enum.TextYAlignment.Top,
		TextTransparency = 0.15,
		Font = Enum.Font.GothamMedium,
		ZIndex = 23,
		Parent = card,
	})
	local action = make("TextButton", {
		AnchorPoint = Vector2.new(1, 1),
		Position = UDim2.new(1, -10, 1, -8),
		Size = UDim2.fromOffset(120, 30),
		BackgroundColor3 = CYAN,
		Text = "",
		TextColor3 = Color3.fromRGB(14, 12, 24),
		Font = FONT_BOLD,
		TextSize = 15,
		AutoButtonColor = false,
		ZIndex = 23,
		Parent = card,
	}, { corner(10) })
	hoverButton(action)
	cards[ability.Id] = { Action = action }
	action.MouseButton1Click:Connect(function()
		local owned = table.find(shopState.Owned, ability.Id) ~= nil
		shopRequest(if owned then "Equip" else "Buy", ability.Id)
	end)
end

local function toggleShop(open: boolean)
	play("Click")
	if open then
		shop.Visible = true
		shopMessage.Text = ""
		shopScale.Scale = 0.8
		tween(shopScale, 0.25, { Scale = 1 }, Enum.EasingStyle.Back)
		task.spawn(shopRequest, "Get")
	else
		shop.Visible = false
	end
end
shopButton.MouseButton1Click:Connect(function()
	toggleShop(not shop.Visible)
end)
closeButton.MouseButton1Click:Connect(function()
	toggleShop(false)
end)

----------------------------------------------------------------------
-- Attributes -> HUD
----------------------------------------------------------------------
local function refreshStats()
	coinsValue.Text = tostring(player:GetAttribute("Coins") or 0)
	winsValue.Text = tostring(player:GetAttribute("Wins") or 0)
	shopState.Coins = player:GetAttribute("Coins") or 0
	refreshAbilityIcon()
	refreshShop()
end
for _, attr in { "Coins", "Wins", "Equipped" } do
	player:GetAttributeChangedSignal(attr):Connect(refreshStats)
end
refreshStats()

local function inRound(): boolean
	return player:GetAttribute("InRound") == true
end

local function refreshRoundUi()
	local active = inRound()
	abilityUi.Button.Visible = active
	deflectUi.Button.Visible = active
	local isIt = active and player:GetAttribute("IT") == true
	danger.Visible = isIt
	itBanner.Visible = isIt
	shopButton.Visible = not active
	if active then
		shop.Visible = false
	end
end
player:GetAttributeChangedSignal("InRound"):Connect(refreshRoundUi)
player:GetAttributeChangedSignal("IT"):Connect(function()
	refreshRoundUi()
	if player:GetAttribute("IT") then
		play("Tag", 0.7)
	end
end)
refreshRoundUi()

----------------------------------------------------------------------
-- Input
----------------------------------------------------------------------
local function character(): (Model?, BasePart?, Humanoid?)
	local char = player.Character
	if not char then
		return nil, nil, nil
	end
	return char, char:FindFirstChild("HumanoidRootPart") :: BasePart?, char:FindFirstChildOfClass("Humanoid")
end

local function startCooldown(ui, dur: number)
	ui.ReadyAt = os.clock() + dur
	ui.Dur = dur
end

local function fireAbility()
	if not inRound() or os.clock() < abilityUi.ReadyAt then
		return
	end
	local _, root, hum = character()
	if not root or not hum then
		return
	end
	local dir = hum.MoveDirection
	if dir.Magnitude < 0.1 then
		dir = root.CFrame.LookVector
	end
	startCooldown(abilityUi, 0.4) -- the server sends the real cooldown
	AbilityRemote:FireServer(dir)
end

local function fireDeflect()
	if not inRound() or os.clock() < deflectUi.ReadyAt then
		return
	end
	if player:GetAttribute("IT") then
		return
	end
	startCooldown(deflectUi, 0.4)
	DeflectRemote:FireServer()
end

abilityUi.Button.MouseButton1Click:Connect(fireAbility)
deflectUi.Button.MouseButton1Click:Connect(fireDeflect)
UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.Q or input.KeyCode == Enum.KeyCode.ButtonX then
		fireAbility()
	elseif input.KeyCode == Enum.KeyCode.F or input.KeyCode == Enum.KeyCode.ButtonY then
		fireDeflect()
	end
end)

----------------------------------------------------------------------
-- World effects
----------------------------------------------------------------------
local shake = 0

local function burst(pos: Vector3, color: Color3, size: number, time: number)
	local ball = Instance.new("Part")
	ball.Shape = Enum.PartType.Ball
	ball.Anchored = true
	ball.CanCollide = false
	ball.CanQuery = false
	ball.CanTouch = false
	ball.CastShadow = false
	ball.Material = Enum.Material.Neon
	ball.Color = color
	ball.Size = Vector3.new(1, 1, 1)
	ball.Position = pos
	ball.Transparency = 0.2
	ball.Parent = workspace
	tween(ball, time, { Size = Vector3.new(size, size, size), Transparency = 1 })
	Debris:AddItem(ball, time + 0.1)
end

local function shockwave(pos: Vector3, color: Color3, size: number, time: number)
	local disc = Instance.new("Part")
	disc.Shape = Enum.PartType.Cylinder
	disc.Anchored = true
	disc.CanCollide = false
	disc.CanQuery = false
	disc.CanTouch = false
	disc.CastShadow = false
	disc.Material = Enum.Material.Neon
	disc.Color = color
	disc.Size = Vector3.new(0.3, 2, 2)
	disc.CFrame = CFrame.new(pos) * CFrame.Angles(0, 0, math.rad(90))
	disc.Transparency = 0.3
	disc.Parent = workspace
	tween(disc, time, { Size = Vector3.new(0.3, size, size), Transparency = 1 })
	Debris:AddItem(disc, time + 0.1)
end

local function flashCharacter(char: Instance?, color: Color3, time: number)
	if not char or not char.Parent then
		return
	end
	local h = Instance.new("Highlight")
	h.FillColor = color
	h.OutlineColor = WHITE
	h.FillTransparency = 0.3
	h.DepthMode = Enum.HighlightDepthMode.Occluded
	h.Parent = char
	tween(h, time, { FillTransparency = 1, OutlineTransparency = 1 })
	Debris:AddItem(h, time + 0.1)
end

local function distanceTo(pos: Vector3): number
	local _, root = character()
	return if root then (root.Position - pos).Magnitude else 999
end

local function pushSelf(dir: Vector3, speed: number, up: number, hold: number)
	local _, root = character()
	if not root then
		return
	end
	root.AssemblyLinearVelocity = dir * speed + Vector3.new(0, up, 0)
	if hold > 0 then
		-- Keep the horizontal speed for a moment so ground friction doesn't eat the dash.
		local stopAt = os.clock() + hold
		local conn
		conn = RunService.Heartbeat:Connect(function()
			if os.clock() > stopAt or not root.Parent then
				conn:Disconnect()
				return
			end
			local v = root.AssemblyLinearVelocity
			root.AssemblyLinearVelocity = Vector3.new(dir.X * speed, v.Y, dir.Z * speed)
		end)
	end
	camera.FieldOfView = 84
	tween(camera, 0.5, { FieldOfView = 70 })
end

EffectRemote.OnClientEvent:Connect(function(data)
	local kind = data.Kind
	if kind == "Announce" then
		announce(data.Text, data.Color)
	elseif kind == "Tag" then
		burst(data.Pos, RED, 12, 0.35)
		shockwave(data.Pos - Vector3.new(0, 2, 0), RED, 22, 0.4)
		if distanceTo(data.Pos) < 80 then
			play("Tag")
		end
	elseif kind == "Deflect" then
		burst(data.Pos, GOLD, 16, 0.4)
		shockwave(data.Pos - Vector3.new(0, 2, 0), WHITE, 34, 0.45)
		play("Deflect")
		if distanceTo(data.Pos) < 30 then
			shake = 0.6
		end
	elseif kind == "Explode" then
		burst(data.Pos, Color3.fromRGB(255, 140, 60), 30, 0.6)
		burst(data.Pos, PURPLE, 44, 0.8)
		shockwave(data.Pos - Vector3.new(0, 2, 0), RED, 60, 0.7)
		play("Explode", 0.8)
		shake = math.clamp(1.4 - distanceTo(data.Pos) / 60, 0.2, 1.4)
	elseif kind == "Ability" then
		burst(data.Pos, data.Color or CYAN, 9, 0.35)
		if data.Id == "Freeze" then
			shockwave(data.Pos - Vector3.new(0, 2, 0), data.Color, 48, 0.5)
		end
		if distanceTo(data.Pos) < 70 then
			play(if data.Id == "Dash" or data.Id == "Leap" then "Dash" elseif data.Id == "Freeze" then "Freeze" else "Ability")
		end
	elseif kind == "Frozen" then
		flashCharacter(data.Char, Color3.fromRGB(140, 210, 255), 3)
	elseif kind == "Stance" then
		flashCharacter(data.Char, WHITE, Config.DeflectWindow)
		if data.Char == player.Character then
			play("DeflectReady")
		end
	elseif kind == "Cooldown" then
		startCooldown(if data.Slot == "Ability" then abilityUi else deflectUi, data.Dur)
	elseif kind == "Move" then
		if data.Move == "Dash" then
			pushSelf(data.Dir, 90, 4, 0.2)
		elseif data.Move == "Leap" then
			pushSelf(data.Dir, 34, 100, 0)
		elseif data.Move == "Knock" then
			pushSelf(data.Dir, 60, 34, 0.12)
			shake = 0.8
		end
	end
end)

-- Jump pads (the local character is simulated on this client)
local function bindPad(pad: BasePart)
	pad.Touched:Connect(function(hit)
		local char, root = character()
		if char and root and hit:IsDescendantOf(char) then
			local last = pad:GetAttribute("LastUse") or 0
			if os.clock() - last < 0.4 then
				return
			end
			pad:SetAttribute("LastUse", os.clock())
			local v = root.AssemblyLinearVelocity
			root.AssemblyLinearVelocity = Vector3.new(v.X, (pad:GetAttribute("Power") :: number?) or 80, v.Z)
			play("Dash", 1.3)
		end
	end)
end
CollectionService:GetInstanceAddedSignal("JumpPad"):Connect(bindPad)
for _, pad in CollectionService:GetTagged("JumpPad") do
	bindPad(pad)
end

----------------------------------------------------------------------
-- Round state
----------------------------------------------------------------------
local state: any = { Phase = "Intermission", T = 0 }
local lastBeep = 0

StateRemote.OnClientEvent:Connect(function(newState)
	local previous = state
	state = newState
	local phase = state.Phase
	logo.Visible = phase == "Intermission"
	help.Visible = phase == "Intermission" or phase == "Starting"
	aliveLabel.Visible = phase == "Round"

	if phase == "Intermission" then
		hideBig()
		setMusic(Config.Music.Lobby)
		phaseLabel.Text = "INTERMISSION  •  NEXT: " .. string.upper(state.Map or "")
		phaseLabel.TextColor3 = CYAN
		topStroke.Color = CYAN
		mainLabel.Text = if state.Waiting then "Waiting for players..." else "Round starts in " .. state.T
		barFill.Size = UDim2.fromScale(math.clamp(state.T / Config.IntermissionTime, 0, 1), 1)
	elseif phase == "Starting" then
		setMusic(Config.Music.Battle)
		phaseLabel.Text = string.upper(state.Map or "")
		mainLabel.Text = "Get ready!"
		barFill.Size = UDim2.fromScale(1, 1)
		showBig(tostring(state.T), if inRound() then "Run from the curse!" else "Spectating this round")
		play("Beep", 1)
	elseif phase == "Round" then
		if previous.Phase ~= "Round" then
			showBig("GO!", nil, GOLD)
			play("Beep", 1.5)
			task.delay(0.9, function()
				if state.Phase == "Round" then
					hideBig()
				end
			end)
		end
		phaseLabel.Text = string.upper(state.Map or "") .. "  •  THE CURSE"
		phaseLabel.TextColor3 = RED
		topStroke.Color = RED
		aliveLabel.Text = "👥 " .. state.Alive .. "/" .. state.Total
	elseif phase == "End" then
		setMusic(Config.Music.Lobby)
		phaseLabel.Text = "ROUND OVER"
		phaseLabel.TextColor3 = GOLD
		topStroke.Color = GOLD
		mainLabel.Text = state.Winner .. " wins!"
		barFill.Size = UDim2.fromScale(0, 1)
		local mine = state.WinnerUserId == player.UserId
		showBig(if mine then "VICTORY!" else string.upper(state.Winner) .. " WINS", if mine then "+" .. Config.CoinsPerWin .. " coins" else "Better luck next round", GOLD)
		play("Win")
	end
end)

RunService.RenderStepped:Connect(function(dt)
	local clock = os.clock()

	-- Curse fuse
	if state.Phase == "Round" and state.CurseEnd then
		local left = math.max(0, state.CurseEnd - workspace:GetServerTimeNow())
		local shown = math.min(left, state.CurseDur)
		mainLabel.Text = string.format("%s is IT  •  %.1f", state.It or "?", shown)
		barFill.Size = UDim2.fromScale(math.clamp(shown / state.CurseDur, 0, 1), 1)
		if left <= 5 and left > 0 and clock - lastBeep >= (if left < 2 then 0.25 else 0.5) then
			lastBeep = clock
			play("Beep", if player:GetAttribute("IT") then 1.6 else 1.2)
		end
	end

	-- Danger pulse
	if danger.Visible then
		dangerStroke.Transparency = 0.35 + 0.3 * math.sin(clock * 8)
		itBanner.Rotation = math.sin(clock * 10) * 1.5
	end

	-- Cooldowns
	for _, ui in { abilityUi, deflectUi } do
		local left = ui.ReadyAt - clock
		ui.Shade.Visible = left > 0
		if left > 0 then
			ui.Cd.Text = string.format("%.1f", left)
		end
	end
	if deflectUi.Button.Visible then
		deflectUi.Button.ImageTransparency = 1
		deflectUi.Glyph.TextTransparency = if player:GetAttribute("IT") then 0.7 else 0
	end

	-- Spinning decorations
	for _, spinner in CollectionService:GetTagged("Spinner") do
		spinner.CFrame *= CFrame.Angles(0, dt * 0.8, 0)
	end

	-- Camera shake
	if shake > 0.01 then
		camera.CFrame *= CFrame.new((math.random() - 0.5) * shake, (math.random() - 0.5) * shake, 0)
		shake *= math.exp(-dt * 7)
	end
end)
