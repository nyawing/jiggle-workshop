


return function(solver)
    local update = solver.UpdateParticles
    function solver:UpdateParticles(tree, delta, index)
        update(self, tree, delta, index)
        local movement = index == 0 and tree.ObjectMove or Vector3.new()
        local carried = movement * self.Settings.Inertia


        local follow = (movement - carried) * (0.70 * self.Settings.Damping)
        local cloth = tree.RootPart:GetAttribute("SmartBoneMotionMode") == "cape"
        local drag = cloth and 0.26 or 0.15
        for _, point in ipairs(tree.Particles) do
            local parent = tree.Particles[point.ParentIndex]
            if parent and not point.Anchored then
                point.Position += follow


                local travel = point.Position - point.LastPosition + carried
                local link = point.Position - parent.Position
                local length2 = link:Dot(link)
                if length2 > 1e-10 then
                    local across = travel - link * (travel:Dot(link) / length2)
                    local speed = across.Magnitude
                    if speed > 1e-7 then
                        local exposure = math.min(1, 0.25 + 0.2 * point.HeirarchyLength)
                        local k = drag * exposure * speed
                        local limit = math.min(point.BoneLength, 1) * 0.045
                        point.Position -= across * math.min(k / (1 + k), limit / speed)
                    end
                end
            end
        end
    end
    return solver
end
