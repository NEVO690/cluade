-- Crate shop: three crates with their odds, plus the reveal animation.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Characters = require(Shared.Characters)
local Rarities = require(Shared.Rarities)
local Crates = require(Shared.Crates)
local Remotes = require(Shared.Remotes)
local Ui = require(script.Parent.Ui)

local CrateShop = {}
local C = Ui.Colors

local root, reveal, revealCard, status
local profile
local busy = false
local rng = Random.new()

local function chanceText(chance)
	if chance >= 1 then
		return string.format("%.1f%%", chance)
	elseif chance >= 0.01 then
		return string.format("%.2f%%", chance)
	end
	return string.format("%.3f%%", chance)
end

local function showReveal(crateId, result)
	local def = Characters.Get(result.CharId)
	local rarity = Rarities.Info[def.Rarity]
	reveal.Visible = true
	local card = revealCard
	local pool = Characters.List

	-- Spin through random characters, slowing down, then land on the result
	local delay = 0.05
	for _ = 1, 18 do
		local fake = pool[rng:NextInteger(1, #pool)]
		local fr = Rarities.Info[fake.Rarity]
		card.SetIcon(fake.Icon, Ui.Initials(fake.Name), fr.Color)
		card.Stroke.Color = fr.Color
		card.Name.Text = string.upper(fake.Name)
		card.Rarity.Text = string.upper(fr.Name)
		card.Rarity.TextColor3 = fr.Color
		card.Note.Text = string.upper(Crates.Info[crateId].Name)
		task.wait(delay)
		delay *= 1.14
	end
	card.SetIcon(def.Icon, Ui.Initials(def.Name), rarity.Color)
	card.Stroke.Color = rarity.Color
	card.Name.Text = string.upper(def.Name)
	card.Rarity.Text = string.upper(rarity.Name) .. "  " .. string.upper(def.Category)
	card.Rarity.TextColor3 = rarity.Color
	card.Note.Text = result.IsNew and "NEW CHARACTER UNLOCKED!" or ("DUPLICATE  -  +" .. result.Refund .. " COINS")
	card.Note.TextColor3 = result.IsNew and C.Good or C.Gold
	card.Frame.Size = UDim2.fromOffset(250, 330)
	TweenService:Create(card.Frame, TweenInfo.new(0.35, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Size = UDim2.fromOffset(300, 396) }):Play()
end

local function open(crateId)
	if busy then
		return
	end
	local crate = Crates.Info[crateId]
	if profile and profile.Coins < crate.Price then
		status.Text = "Not enough coins for the " .. crate.Name .. "."
		status.TextColor3 = C.Villain
		return
	end
	busy = true
	status.Text = "Opening..."
	status.TextColor3 = C.Dim
	local ok, result = pcall(function()
		return Remotes.OpenCrate:InvokeServer(crateId)
	end)
	if ok and result and result.Ok then
		status.Text = ""
		showReveal(crateId, result)
	else
		status.Text = (ok and result and result.Error) or "Something went wrong."
		status.TextColor3 = C.Villain
	end
	busy = false
end

function CrateShop.Build(screen)
	root = Ui.Frame(screen, {
		Name = "CrateShop", Visible = false, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5),
		Size = UDim2.fromOffset(860, 540), BackgroundColor3 = C.Bg,
	})
	Ui.Corner(root, 14)
	Ui.Stroke(root, C.Panel2, 2)
	local scale = Instance.new("UIScale")
	scale.Parent = root
	local function fit()
		local size = screen.AbsoluteSize
		scale.Scale = math.min(1, size.X / 900, size.Y / 580)
	end
	screen:GetPropertyChangedSignal("AbsoluteSize"):Connect(fit)
	fit()

	Ui.Label(root, "CRATES", {
		Position = UDim2.fromOffset(24, 14), Size = UDim2.fromOffset(200, 34), TextSize = 26, Font = Enum.Font.GothamBlack,
		TextXAlignment = Enum.TextXAlignment.Left,
	})
	status = Ui.Label(root, "", { Position = UDim2.fromOffset(230, 18), Size = UDim2.fromOffset(540, 28), TextSize = 14, TextColor3 = C.Dim })
	local close = Ui.Button(root, "X", { Position = UDim2.new(1, -52, 0, 14), Size = UDim2.fromOffset(36, 36), BackgroundColor3 = C.Villain })
	close.Activated:Connect(function()
		root.Visible = false
	end)

	for i, crateId in ipairs(Crates.Order) do
		local crate = Crates.Info[crateId]
		local card = Ui.Frame(root, { Position = UDim2.fromOffset(24 + (i - 1) * 276, 64), Size = UDim2.fromOffset(260, 452) })
		Ui.Corner(card, 12)
		Ui.Stroke(card, crate.Color, 2)
		Ui.IconSlot(card, "", "?", crate.Color, { Position = UDim2.fromOffset(75, 14), Size = UDim2.fromOffset(110, 110) })
		Ui.Label(card, string.upper(crate.Name), { Position = UDim2.fromOffset(0, 130), Size = UDim2.new(1, 0, 0, 24), TextSize = 18, Font = Enum.Font.GothamBlack, TextColor3 = crate.Color })

		-- Odds list (every rarity in the ladder, including the ones not available yet)
		local odds = {}
		for _, entry in ipairs(Crates.Odds(crateId)) do
			odds[entry.Rarity] = entry.Chance
		end
		for row, rarityId in ipairs(Rarities.Order) do
			local rarity = Rarities.Info[rarityId]
			local y = 160 + (row - 1) * 24
			Ui.Label(card, rarity.Name, {
				Position = UDim2.fromOffset(20, y), Size = UDim2.fromOffset(120, 22), TextSize = 13, TextColor3 = rarity.Color,
				TextXAlignment = Enum.TextXAlignment.Left,
			})
			local text = "-"
			if not rarity.Available then
				text = "COMING SOON"
			elseif odds[rarityId] then
				text = chanceText(odds[rarityId])
			end
			Ui.Label(card, text, {
				Position = UDim2.fromOffset(130, y), Size = UDim2.fromOffset(110, 22), TextSize = 12, TextColor3 = C.Dim,
				TextXAlignment = Enum.TextXAlignment.Right, Font = Enum.Font.GothamMedium,
			})
		end

		local button = Ui.Button(card, "OPEN  -  " .. crate.Price .. " COINS", {
			Position = UDim2.new(0, 14, 1, -58), Size = UDim2.new(1, -28, 0, 44), BackgroundColor3 = crate.Color,
			TextColor3 = Color3.new(0, 0, 0), TextSize = 15,
		})
		button.Activated:Connect(function()
			task.spawn(open, crateId)
		end)
	end

	-- Reveal overlay
	reveal = Ui.Frame(screen, {
		Name = "CrateReveal", Visible = false, Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0),
		BackgroundTransparency = 0.35, ZIndex = 20,
	})
	local frame = Ui.Frame(reveal, {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(300, 396),
		BackgroundColor3 = C.Bg, ZIndex = 21,
	})
	Ui.Corner(frame, 14)
	local stroke = Ui.Stroke(frame, C.Dim, 4)
	local _, setIcon = Ui.IconSlot(frame, "", "?", C.Dim, {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 20), Size = UDim2.fromOffset(190, 190), ZIndex = 22,
	})
	local name = Ui.Label(frame, "", { Position = UDim2.new(0, 0, 0, 222), Size = UDim2.new(1, 0, 0, 30), TextSize = 22, Font = Enum.Font.GothamBlack, ZIndex = 22 })
	local rarityLabel = Ui.Label(frame, "", { Position = UDim2.new(0, 0, 0, 254), Size = UDim2.new(1, 0, 0, 20), TextSize = 14, ZIndex = 22 })
	local note = Ui.Label(frame, "", { Position = UDim2.new(0, 0, 0, 280), Size = UDim2.new(1, 0, 0, 22), TextSize = 13, ZIndex = 22 })
	local okButton = Ui.Button(frame, "CONTINUE", {
		Position = UDim2.new(0, 20, 1, -62), Size = UDim2.new(1, -40, 0, 44), BackgroundColor3 = C.Good,
		TextColor3 = Color3.new(0, 0, 0), ZIndex = 22,
	})
	okButton.Activated:Connect(function()
		if not busy then
			reveal.Visible = false
		end
	end)
	revealCard = { Frame = frame, Stroke = stroke, SetIcon = setIcon, Name = name, Rarity = rarityLabel, Note = note }
	return root
end

function CrateShop.SetProfile(newProfile)
	profile = newProfile
end

function CrateShop.Toggle(force)
	if force == nil then
		root.Visible = not root.Visible
	else
		root.Visible = force
	end
	if root.Visible then
		status.Text = ""
	end
end

function CrateShop.IsOpen()
	return root.Visible
end

return CrateShop
