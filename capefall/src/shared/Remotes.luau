-- Creates (server) or waits for (client) all RemoteEvents / RemoteFunctions.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local EVENTS = {
	"RoundState", -- server -> all : round/vote/score snapshot
	"Profile", -- server -> one : coins, owned characters, equipped
	"AbilityFx", -- server -> all : (model, charId, slot, origin, dir, target)
	"BurstFx", -- server -> all : (position, radius, charId)
	"HitFx", -- server -> all : (position, damage, charId)
	"Knockback", -- server -> one : (velocity)
	"Notify", -- server -> one : (text)
	"UseAbility", -- client -> server : (slot, aimPosition)
	"VoteMap", -- client -> server : (mapId)
	"SetAfk", -- client -> server : (boolean)
}
local FUNCTIONS = {
	"OpenCrate", -- (crateId) -> { Ok, CharId, IsNew, Refund, Error }
	"Equip", -- (charId) -> boolean
	"GetState", -- () -> profile, roundState
}

local Remotes = {}

if RunService:IsServer() then
	local folder = Instance.new("Folder")
	folder.Name = "Remotes"
	for _, name in ipairs(EVENTS) do
		local r = Instance.new("RemoteEvent")
		r.Name = name
		r.Parent = folder
		Remotes[name] = r
	end
	for _, name in ipairs(FUNCTIONS) do
		local r = Instance.new("RemoteFunction")
		r.Name = name
		r.Parent = folder
		Remotes[name] = r
	end
	folder.Parent = ReplicatedStorage
else
	local folder = ReplicatedStorage:WaitForChild("Remotes", 20)
	if not folder then
		error("The Capefall server script did not start (no Remotes folder). Check the Output window for a red server error.")
	end
	for _, list in ipairs({ EVENTS, FUNCTIONS }) do
		for _, name in ipairs(list) do
			local remote = folder:WaitForChild(name, 10)
			if not remote then
				error("Missing remote: " .. name)
			end
			Remotes[name] = remote
		end
	end
end

return Remotes
