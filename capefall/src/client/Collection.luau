-- Collection screen: HEROES / VILLAINS tabs, a grid of square character cards,
-- and a right-hand column with the icon slot, stats, abilities and EQUIP button.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Characters = require(Shared.Characters)
local Rarities = require(Shared.Rarities)
local Remotes = require(Shared.Remotes)
local Ui = require(script.Parent.Ui)

local Collection = {}
local C = Ui.Colors

local root, grid, tabButtons
local detail = {}
local profile
local category = "Hero"
local selected = Config.StarterHero
local cards = {} -- [charId] = { Card, Stroke, Lock, Badge }

local function equippedId(cat)
	if not profile then
		return nil
	end
	return cat == "Hero" and profile.EquippedHero or profile.EquippedVillain
end

local function owned(id)
	return profile ~= nil and profile.Owned[id] == true
end

local function refreshDetail()
	local def = Characters.Get(selected)
	if not def then
		return
	end
	local rarity = Rarities.Info[def.Rarity]
	detail.SetIcon(def.Icon, Ui.Initials(def.Name), rarity.Color)
	detail.Name.Text = string.upper(def.Name)
	detail.Rarity.Text = string.upper(rarity.Name)
	detail.Rarity.BackgroundColor3 = rarity.Color
	detail.Stats.Text = string.format("%s  |  HP %d  |  SPEED %d  |  %s", string.upper(def.Category), def.Health, def.Speed, string.upper(def.Element))
	for _, slot in ipairs(Config.Slots) do
		local row = detail.Abilities[slot]
		local ab = def.Abilities[slot]
		if ab then
			row.Title.Text = ab.Name
			row.Title.TextColor3 = C.Text
			local bits = {}
			if ab.Damage then table.insert(bits, ab.Damage .. " dmg") end
			if ab.Heal then table.insert(bits, "+" .. ab.Heal .. " hp") end
			if ab.Shield then table.insert(bits, math.floor((1 - ab.Shield) * 100) .. "% shield") end
			if ab.Haste then table.insert(bits, "speed boost") end
			if ab.Stun then table.insert(bits, "stun") end
			if ab.Slow then table.insert(bits, "slow") end
			if ab.Burn then table.insert(bits, "burn") end
			table.insert(bits, slot == "Ultimate" and "charge" or (ab.Cooldown .. "s"))
			row.Info.Text = ab.Kind .. "  -  " .. table.concat(bits, ", ")
		else
			row.Title.Text = "Coming Soon"
			row.Title.TextColor3 = C.Dim
			row.Info.Text = "Unlocks in a future update"
		end
	end
	local button = detail.Equip
	if not owned(def.Id) then
		button.Text = "LOCKED  -  FIND IN CRATES"
		button.BackgroundColor3 = C.Panel2
		button.Active = false
	elseif equippedId(def.Category) == def.Id then
		button.Text = "EQUIPPED"
		button.BackgroundColor3 = C.Panel2
		button.Active = false
	else
		button.Text = "EQUIP"
		button.BackgroundColor3 = C.Good
		button.Active = true
	end
end

local function refreshCards()
	for id, card in pairs(cards) do
		local def = Characters.Get(id)
		local has = owned(id)
		card.Lock.Visible = not has
		card.Badge.Visible = equippedId(def.Category) == id
		card.Stroke.Thickness = (id == selected) and 4 or 2
		card.Stroke.Color = (id == selected) and Color3.new(1, 1, 1) or Rarities.Info[def.Rarity].Color
	end
end

local function buildGrid()
	for _, child in ipairs(grid:GetChildren()) do
		if child:IsA("GuiObject") then
			child:Destroy()
		end
	end
	table.clear(cards)
	local list = Characters.ByCategory(category)
	table.sort(list, function(a, b)
		local ra, rb = Rarities.Rank[a.Rarity], Rarities.Rank[b.Rarity]
		if ra ~= rb then
			return ra < rb
		end
		return a.Name < b.Name
	end)
	for order, def in ipairs(list) do
		local rarity = Rarities.Info[def.Rarity]
		local card = Ui.Button(grid, "", { Name = def.Id, LayoutOrder = order, BackgroundColor3 = C.Panel2, AutoButtonColor = false })
		local stroke = Ui.Stroke(card, rarity.Color, 2)
		Ui.IconSlot(card, def.Icon, Ui.Initials(def.Name), rarity.Color, {
			Size = UDim2.new(1, -16, 1, -16), Position = UDim2.fromOffset(8, 8), BackgroundTransparency = 1,
		})
		local name = Ui.Label(card, def.Name, {
			Size = UDim2.new(1, 0, 0, 24), Position = UDim2.new(0, 0, 1, -24), TextSize = 12,
			BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.35, ZIndex = 4,
		})
		Ui.Corner(name, 8)
		local lock = Ui.Label(card, "LOCKED", {
			Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.45,
			TextColor3 = C.Dim, TextSize = 13, ZIndex = 3,
		})
		Ui.Corner(lock, 8)
		local badge = Ui.Label(card, "EQUIPPED", {
			Size = UDim2.fromOffset(72, 18), Position = UDim2.fromOffset(6, 6), BackgroundColor3 = C.Good,
			BackgroundTransparency = 0, TextSize = 10, TextColor3 = Color3.new(0, 0, 0), ZIndex = 5,
		})
		Ui.Corner(badge, 6)
		cards[def.Id] = { Card = card, Stroke = stroke, Lock = lock, Badge = badge }
		card.Activated:Connect(function()
			selected = def.Id
			refreshCards()
			refreshDetail()
		end)
	end
	grid.CanvasSize = UDim2.fromOffset(0, math.ceil(#list / 4) * 132 + 12)
	if not cards[selected] then
		selected = equippedId(category) or list[1].Id
	end
	refreshCards()
	refreshDetail()
end

local function setCategory(cat)
	category = cat
	for name, button in pairs(tabButtons) do
		local active = name == cat
		button.BackgroundColor3 = active and (name == "Hero" and C.Hero or C.Villain) or C.Panel2
		button.TextColor3 = active and Color3.new(1, 1, 1) or C.Dim
	end
	selected = equippedId(cat) or selected
	buildGrid()
end

function Collection.Build(screen)
	root = Ui.Frame(screen, {
		Name = "Collection", Visible = false, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromOffset(940, 600), BackgroundColor3 = C.Bg,
	})
	Ui.Corner(root, 14)
	Ui.Stroke(root, C.Panel2, 2)
	local scale = Instance.new("UIScale")
	scale.Parent = root
	local function fit()
		local size = screen.AbsoluteSize
		scale.Scale = math.min(1, size.X / 980, size.Y / 640)
	end
	screen:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
	fit()

	Ui.Label(root, "COLLECTION", {
		Position = UDim2.fromOffset(24, 14), Size = UDim2.fromOffset(240, 34), TextSize = 26, Font = Enum.Font.GothamBlack,
		TextXAlignment = Enum.TextXAlignment.Left,
	})
	local close = Ui.Button(root, "X", { Position = UDim2.new(1, -52, 0, 14), Size = UDim2.fromOffset(36, 36), BackgroundColor3 = C.Villain })
	close.Activated:Connect(function()
		root.Visible = false
	end)

	-- Category tabs
	tabButtons = {
		Hero = Ui.Button(root, "HEROES", { Position = UDim2.fromOffset(280, 14), Size = UDim2.fromOffset(140, 36) }),
		Villain = Ui.Button(root, "VILLAINS", { Position = UDim2.fromOffset(428, 14), Size = UDim2.fromOffset(140, 36) }),
	}
	tabButtons.Hero.Activated:Connect(function()
		setCategory("Hero")
	end)
	tabButtons.Villain.Activated:Connect(function()
		setCategory("Villain")
	end)

	-- Left: grid of square cards
	grid = Instance.new("ScrollingFrame")
	grid.Name = "Grid"
	grid.Position = UDim2.fromOffset(24, 64)
	grid.Size = UDim2.fromOffset(560, 512)
	grid.BackgroundColor3 = C.Panel
	grid.BorderSizePixel = 0
	grid.ScrollBarThickness = 6
	grid.Parent = root
	Ui.Corner(grid, 10)
	Ui.Pad(grid, 12)
	local layout = Instance.new("UIGridLayout")
	layout.CellSize = UDim2.fromOffset(120, 120)
	layout.CellPadding = UDim2.fromOffset(12, 12)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = grid

	-- Right column: icon slot + info + equip
	local side = Ui.Frame(root, { Name = "Detail", Position = UDim2.fromOffset(600, 64), Size = UDim2.fromOffset(316, 512) })
	Ui.Corner(side, 10)
	local _, setIcon = Ui.IconSlot(side, "", "?", C.Dim, { Name = "HeroIcon", Position = UDim2.fromOffset(88, 12), Size = UDim2.fromOffset(140, 140) })
	detail.SetIcon = setIcon
	detail.Name = Ui.Label(side, "", { Position = UDim2.fromOffset(8, 158), Size = UDim2.new(1, -16, 0, 26), TextSize = 21, Font = Enum.Font.GothamBlack })
	detail.Rarity = Ui.Label(side, "", {
		Position = UDim2.fromOffset(98, 188), Size = UDim2.fromOffset(120, 20), TextSize = 12, BackgroundTransparency = 0,
		TextColor3 = Color3.new(0, 0, 0),
	})
	Ui.Corner(detail.Rarity, 10)
	detail.Stats = Ui.Label(side, "", { Position = UDim2.fromOffset(8, 212), Size = UDim2.new(1, -16, 0, 18), TextSize = 11, TextColor3 = C.Dim })

	detail.Abilities = {}
	for i, slot in ipairs(Config.Slots) do
		local row = Ui.Frame(side, { Position = UDim2.fromOffset(12, 236 + (i - 1) * 42), Size = UDim2.new(1, -24, 0, 38), BackgroundColor3 = C.Panel2 })
		Ui.Corner(row, 8)
		local key = Ui.Label(row, Config.SlotKeys[slot], {
			Position = UDim2.fromOffset(6, 6), Size = UDim2.fromOffset(30, 26), TextSize = 12, BackgroundTransparency = 0,
			BackgroundColor3 = slot == "Ultimate" and C.Gold or C.Bg, TextColor3 = slot == "Ultimate" and Color3.new(0, 0, 0) or C.Text,
		})
		Ui.Corner(key, 6)
		local title = Ui.Label(row, "", { Position = UDim2.fromOffset(44, 3), Size = UDim2.new(1, -50, 0, 18), TextSize = 13, TextXAlignment = Enum.TextXAlignment.Left })
		local info = Ui.Label(row, "", {
			Position = UDim2.fromOffset(44, 20), Size = UDim2.new(1, -50, 0, 14), TextSize = 10, TextColor3 = C.Dim,
			TextXAlignment = Enum.TextXAlignment.Left, Font = Enum.Font.GothamMedium, TextWrapped = false, TextTruncate = Enum.TextTruncate.AtEnd,
		})
		detail.Abilities[slot] = { Title = title, Info = info }
	end

	detail.Equip = Ui.Button(side, "EQUIP", { Position = UDim2.new(0, 12, 1, -58), Size = UDim2.new(1, -24, 0, 46), TextSize = 18 })
	detail.Equip.Activated:Connect(function()
		if detail.Equip.Active and owned(selected) and equippedId(category) ~= selected then
			detail.Equip.Text = "..."
			Remotes.Equip:InvokeServer(selected)
		end
	end)

	setCategory("Hero")
	return root
end

function Collection.SetProfile(newProfile)
	profile = newProfile
	if root then
		refreshCards()
		refreshDetail()
	end
end

function Collection.Toggle(force)
	if force == nil then
		root.Visible = not root.Visible
	else
		root.Visible = force
	end
	if root.Visible then
		setCategory(category)
	end
end

function Collection.IsOpen()
	return root.Visible
end

return Collection
