
local input, output, inputFormat, outputFormat = ...
local objects = fs.read(input, inputFormat)

if outputFormat == "rbxm" then
    local descendants = objects:GetDescendants()
    table.insert(descendants, objects)
    for _, item in ipairs(descendants) do
        local color = item.BrickColor
        if color ~= nil and typeof(color) ~= "BrickColor" then
            item.BrickColor = BrickColor.new(color)
        end
    end
end
if outputFormat == "rbxmx" then
    do
        local descendants = objects:GetDescendants()
        table.insert(descendants, objects)
        for _, item in ipairs(descendants) do
            if item.ClassName == "Script" or item.ClassName == "LocalScript" or item.ClassName == "ModuleScript" then
                item:Destroy()
            else

                for _, name in ipairs({"Tags", "AttributesSerialize", "PhysicsData", "ChildData", "MeshData", "CSGData", "SmoothGrid"}) do
                    local value = item[name]

                    if type(value) == "string" then
                        item[name] = types.BinaryString(value)
                    end
                end
            end
        end
    end
end
fs.write(output, objects, outputFormat)
