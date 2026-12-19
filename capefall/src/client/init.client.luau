-- Capefall client entry point.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local ProximityPromptService = game:GetService("ProximityPromptService")
local StarterGui = game:GetService("StarterGui")

local player = Players.LocalPlayer
local mouse = player:GetMouse()

local screen = Instance.new("ScreenGui")
screen.Name = "Capefall"
screen.ResetOnSpawn = false
screen.IgnoreGuiInset = true
screen.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
screen.Parent = player:WaitForChild("PlayerGui")

-- Red box that shows the first script error, so problems are easy to report
local errorBox = Instance.new("TextLabel")
errorBox.Name = "ErrorBox"
errorBox.Visible = false
errorBox.AnchorPoint = Vector2.new(0.5, 1)
errorBox.Position = UDim2.new(0.5, 0, 1, -190)
errorBox.Size = UDim2.new(0.7, 0, 0, 60)
errorBox.BackgroundColor3 = Color3.fromRGB(120, 20, 30)
errorBox.TextColor3 = Color3.new(1, 1, 1)
errorBox.Font = Enum.Font.GothamMedium
errorBox.TextSize = 13
errorBox.TextWrapped = true
errorBox.ZIndex = 50
errorBox.Parent = screen

local function showError(text)
	warn("[Capefall] " .. text)
	if not errorBox.Visible then
		errorBox.Text = text
		errorBox.Visible = true
	end
end

game:GetService("ScriptContext").Error:Connect(function(message, _, source)
	showError("CLIENT ERROR: " .. tostring(message) .. "  (" .. (source and source.Name or "?") .. ")")
end)

-- Shown until the game has finished starting, so the screen is never just empty
local loading = Instance.new("TextLabel")
loading.Name = "Loading"
loading.AnchorPoint = Vector2.new(0.5, 0.5)
loading.Position = UDim2.fromScale(0.5, 0.5)
loading.Size = UDim2.fromOffset(360, 50)
loading.BackgroundColor3 = Color3.fromRGB(16, 18, 28)
loading.TextColor3 = Color3.new(1, 1, 1)
loading.Font = Enum.Font.GothamBold
loading.TextSize = 20
loading.Text = "Loading CAPEFALL..."
loading.Parent = screen

local function main()
	local Shared = ReplicatedStorage:WaitForChild("Shared")
	local Characters = require(Shared.Characters)
	local Remotes = require(Shared.Remotes)

	local Ui = require(script.Ui)
	local Fx = require(script.Fx)
	local Hud = require(script.Hud)
	local Collection = require(script.Collection)
	local CrateShop = require(script.CrateShop)

	for name, build in pairs({ Hud = Hud.Build, Collection = Collection.Build, CrateShop = CrateShop.Build }) do
		local ok, err = pcall(build, screen)
		if not ok then
			showError(name .. " failed to build: " .. tostring(err))
		end
	end

	pcall(function()
		StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
	end)

	-- ---------------------------------------------------------------- windows

	local function open(name)
		if name == "Collection" then
			CrateShop.Toggle(false)
			Collection.Toggle()
		elseif name == "Crates" then
			Collection.Toggle(false)
			CrateShop.Toggle()
		end
	end
	Hud.OnOpen = open

	ProximityPromptService.PromptTriggered:Connect(function(prompt)
		if prompt:GetAttribute("CrateId") then
			Collection.Toggle(false)
			CrateShop.Toggle(true)
		elseif prompt:GetAttribute("OpenUI") == "Collection" then
			CrateShop.Toggle(false)
			Collection.Toggle(true)
		end
	end)

	-- ------------------------------------------------------------------ state

	local function setProfile(profile)
		if profile then
			Hud.SetProfile(profile)
			Collection.SetProfile(profile)
			CrateShop.SetProfile(profile)
		end
	end

	Remotes.Profile.OnClientEvent:Connect(setProfile)
	Remotes.RoundState.OnClientEvent:Connect(Hud.SetState)
	Remotes.Notify.OnClientEvent:Connect(function(text)
		if string.sub(text, 1, 12) == "SERVER ERROR" then
			showError(text)
		else
			Hud.Toast(text)
		end
	end)

	task.spawn(function()
		local profile, state
		repeat
			local ok, p, s = pcall(function()
				return Remotes.GetState:InvokeServer()
			end)
			if ok then
				profile, state = p, s
			end
			if not profile then
				task.wait(0.5)
			end
		until profile
		setProfile(profile)
		if state then
			Hud.SetState(state)
		end
	end)

	-- ---------------------------------------------------------------- combat

	local KEYS = {
		[Enum.KeyCode.Q] = "Ability1",
		[Enum.KeyCode.E] = "Ability2",
		[Enum.KeyCode.R] = "Ability3",
		[Enum.KeyCode.G] = "Ultimate",
		[Enum.KeyCode.ButtonX] = "Ability1",
		[Enum.KeyCode.ButtonY] = "Ability2",
		[Enum.KeyCode.ButtonB] = "Ability3",
		[Enum.KeyCode.ButtonL2] = "Ultimate",
		[Enum.KeyCode.ButtonR2] = "Punch",
	}

	local function useAbility(slot)
		local model = player.Character
		local root = model and model:FindFirstChild("HumanoidRootPart")
		local team = model and model:GetAttribute("Team")
		if not root or (team ~= "Heroes" and team ~= "Villains") then
			return
		end
		if Collection.IsOpen() or CrateShop.IsOpen() then
			return
		end
		local aim
		if UserInputService.MouseEnabled then
			-- Aim ray from the camera through the cursor, ignoring ourselves and effects
			local camera = workspace.CurrentCamera
			local ray = camera:ViewportPointToRay(mouse.X, mouse.Y + game:GetService("GuiService"):GetGuiInset().Y)
			local params = RaycastParams.new()
			params.FilterType = Enum.RaycastFilterType.Exclude
			params.FilterDescendantsInstances = { model, workspace:FindFirstChild("Fx") }
			local hit = workspace:Raycast(ray.Origin, ray.Direction * 600, params)
			aim = hit and hit.Position or (ray.Origin + ray.Direction * 600)
		else
			aim = root.Position + root.CFrame.LookVector * 40
		end
		-- Face where we are aiming
		local flat = (aim - root.Position) * Vector3.new(1, 0, 1)
		if flat.Magnitude > 0.5 then
			root.CFrame = CFrame.lookAt(root.Position, root.Position + flat)
		end
		Remotes.UseAbility:FireServer(slot, aim)
	end
	Hud.OnAbility = useAbility

	UserInputService.InputBegan:Connect(function(input, processed)
		if processed then
			return
		end
		if input.UserInputType == Enum.UserInputType.MouseButton1 then
			useAbility("Punch")
		else
			local slot = KEYS[input.KeyCode]
			if slot then
				useAbility(slot)
			end
		end
	end)

	Remotes.AbilityFx.OnClientEvent:Connect(function(model, charId, slot, origin, dir, target)
		Fx.Ability(model, charId, slot, origin, dir, target)
		if model and model == player.Character then
			local def = Characters.Get(charId)
			local ab = def and def.Abilities[slot]
			if ab then
				Hud.StartCooldown(slot, ab.Cooldown)
			end
		end
	end)

	Remotes.BurstFx.OnClientEvent:Connect(function(position, radius, charId)
		local def = Characters.Get(charId)
		if def then
			Fx.Burst(position, radius, def)
		end
	end)

	Remotes.HitFx.OnClientEvent:Connect(function(position, amount, charId)
		local def = Characters.Get(charId)
		if def then
			Fx.DamageNumber(position, amount, def)
		end
	end)

	Remotes.Knockback.OnClientEvent:Connect(function(velocity)
		local model = player.Character
		local root = model and model:FindFirstChild("HumanoidRootPart")
		if root then
			root.AssemblyLinearVelocity = velocity
		end
	end)

	player.CharacterAdded:Connect(function()
		Hud.ResetCooldowns()
		Collection.Toggle(false)
		CrateShop.Toggle(false)
	end)

	RunService.RenderStepped:Connect(Hud.Update)

	-- Keep Ui required so the module is available to future screens.
	local _ = Ui
	loading:Destroy()
end

local ok, err = xpcall(main, function(message)
	return tostring(message) .. "\n" .. debug.traceback()
end)
if not ok then
	loading.Text = "CAPEFALL failed to start"
	showError("STARTUP ERROR: " .. tostring(err))
end
