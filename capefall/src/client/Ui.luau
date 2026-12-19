-- Small helpers for building the interface in code.
local Ui = {}

Ui.Colors = {
	Bg = Color3.fromRGB(24, 30, 66),
	Panel = Color3.fromRGB(38, 48, 104),
	Panel2 = Color3.fromRGB(58, 74, 148),
	Text = Color3.fromRGB(255, 255, 255),
	Dim = Color3.fromRGB(176, 190, 236),
	Gold = Color3.fromRGB(255, 204, 0),
	Hero = Color3.fromRGB(0, 162, 255),
	Villain = Color3.fromRGB(255, 62, 80),
	Good = Color3.fromRGB(70, 222, 80),
	Outline = Color3.fromRGB(12, 14, 32),
}

-- Dark outline around text, the chunky cartoon look
function Ui.TextOutline(obj, thickness)
	local s = Instance.new("UIStroke")
	s.Name = "TextOutline"
	s.Color = Ui.Colors.Outline
	s.Thickness = thickness or 1.5
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual
	s.Parent = obj
	return s
end

-- Window chrome: thick outline, soft top-to-bottom shading
function Ui.Window(frame)
	Ui.Corner(frame, 18)
	Ui.Stroke(frame, Ui.Colors.Outline, 5)
	local g = Instance.new("UIGradient")
	g.Rotation = 90
	g.Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(190, 200, 235))
	g.Parent = frame
end

function Ui.Corner(obj, radius)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, radius or 10)
	c.Parent = obj
	return c
end

function Ui.Stroke(obj, color, thickness)
	local s = Instance.new("UIStroke")
	s.Color = color
	s.Thickness = thickness or 2
	s.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	s.Parent = obj
	return s
end

function Ui.Pad(obj, px)
	local p = Instance.new("UIPadding")
	p.PaddingTop = UDim.new(0, px)
	p.PaddingBottom = UDim.new(0, px)
	p.PaddingLeft = UDim.new(0, px)
	p.PaddingRight = UDim.new(0, px)
	p.Parent = obj
	return p
end

function Ui.Frame(parent, props)
	local f = Instance.new("Frame")
	f.BackgroundColor3 = Ui.Colors.Panel
	f.BorderSizePixel = 0
	for k, v in pairs(props or {}) do
		f[k] = v
	end
	f.Parent = parent
	return f
end

function Ui.Label(parent, text, props)
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Font = Enum.Font.FredokaOne
	l.TextColor3 = Ui.Colors.Text
	l.TextSize = 16
	l.Text = text
	l.TextWrapped = true
	for k, v in pairs(props or {}) do
		l[k] = v
	end
	l.Parent = parent
	if l.TextSize >= 13 or l.TextScaled then
		Ui.TextOutline(l, l.TextSize >= 22 and 2.5 or 1.5)
	end
	return l
end

function Ui.Button(parent, text, props)
	local b = Instance.new("TextButton")
	b.BackgroundColor3 = Ui.Colors.Panel2
	b.BorderSizePixel = 0
	b.AutoButtonColor = true
	b.Font = Enum.Font.FredokaOne
	b.TextColor3 = Ui.Colors.Text
	b.TextSize = 16
	b.Text = text
	for k, v in pairs(props or {}) do
		b[k] = v
	end
	b.Parent = parent
	Ui.Corner(b, 12)
	if b.Text ~= "" then
		-- Chunky game button: outlined text, dark border, glossy shading
		Ui.TextOutline(b, 2)
		Ui.Stroke(b, Ui.Colors.Outline, 3)
		local g = Instance.new("UIGradient")
		g.Rotation = 90
		g.Color = ColorSequence.new(Color3.new(1, 1, 1), Color3.fromRGB(170, 170, 185))
		g.Parent = b
	end
	return b
end

function Ui.Image(parent, image, props)
	local i = Instance.new("ImageLabel")
	i.BackgroundTransparency = 1
	i.Image = image or ""
	i.ScaleType = Enum.ScaleType.Crop
	for k, v in pairs(props or {}) do
		i[k] = v
	end
	i.Parent = parent
	return i
end

-- Square icon slot. Shows the image when one is set, otherwise a placeholder
-- with the given initials so the layout is ready for real icons later.
function Ui.IconSlot(parent, image, placeholder, color, props)
	local slot = Ui.Frame(parent, props)
	slot.BackgroundColor3 = Ui.Colors.Bg
	Ui.Corner(slot, 8)
	local ratio = Instance.new("UIAspectRatioConstraint")
	ratio.AspectRatio = 1
	ratio.Parent = slot
	local tint = Ui.Frame(slot, { Name = "Tint", Size = UDim2.fromScale(1, 1), BackgroundColor3 = color, BackgroundTransparency = 0.78 })
	Ui.Corner(tint, 8)
	local text = Ui.Label(slot, placeholder, {
		Name = "Placeholder", Size = UDim2.fromScale(1, 1), TextScaled = true, Font = Enum.Font.FredokaOne,
		TextColor3 = color, TextTransparency = 0.25,
	})
	Ui.Pad(text, 14)
	local img = Ui.Image(slot, image, { Name = "Icon", Size = UDim2.fromScale(1, 1), ZIndex = 2 })
	Ui.Corner(img, 8)
	local function set(newImage, newPlaceholder, newColor)
		img.Image = newImage or ""
		text.Visible = (newImage or "") == ""
		if newPlaceholder then
			text.Text = newPlaceholder
		end
		if newColor then
			text.TextColor3 = newColor
			tint.BackgroundColor3 = newColor
		end
	end
	set(image)
	return slot, set
end

function Ui.Initials(name)
	local out = ""
	for word in string.gmatch(name, "%S+") do
		out ..= string.sub(word, 1, 1)
	end
	return string.upper(string.sub(out, 1, 2))
end

function Ui.Time(seconds)
	seconds = math.max(0, math.floor(seconds))
	return string.format("%d:%02d", seconds // 60, seconds % 60)
end

return Ui
