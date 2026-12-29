
return function(solver, torsoFromHandle, half, backDistance)
    local correct = solver.CorrectParticles
    local ZERO = Vector3.new()
    function solver:CorrectParticles(tree, dt)
        correct(self, tree, dt)
        local collider = tree.RootPart.CFrame * torsoFromHandle
        local inverse = collider:Inverse()
        local normal = collider:VectorToWorldSpace(Vector3.new(0, 0, 1))
        local previous = tree.CapeBackPrevious
        tree.CapeBackPrevious = collider
        if previous and (previous.Position - collider.Position).Magnitude > 8 then previous = nil end
        local touched = {}
        for _ = 1, 2 do
            for _, point in ipairs(tree.Particles) do
                if point.ParentIndex >= 1 and not point.Anchored then
                    local parent = tree.Particles[point.ParentIndex]
                    for sample = 1, 3 do
                        local t = sample / 3
                        local world = parent.Position:Lerp(point.Position, t)
                        local distance = backDistance(inverse * world, half)
                        if distance < -.001 then
                            local back = parent.Anchored and 0 or 1 - t
                            local offset = normal * (math.min(.08, -distance) / (back * back + t * t))
                            if back > 0 then
                                touched[parent] = touched[parent] or parent.Position
                                parent.Position += offset * back
                            end
                            touched[point] = touched[point] or point.Position
                            point.Position += offset * t
                        end
                    end
                end
            end
        end
        for point, before in pairs(touched) do
            local velocity = before - point.LastPosition
            local bodyMotion = previous and before - previous * (inverse * before) or ZERO
            velocity -= normal * math.min(0, (velocity - bodyMotion):Dot(normal))
            point.LastPosition = point.Position - velocity
        end
    end
    return solver
end
