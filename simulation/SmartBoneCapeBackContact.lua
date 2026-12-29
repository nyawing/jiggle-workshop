
return function(point, half)
    local edge = math.min(half.X - math.abs(point.X), half.Y - math.abs(point.Y))
    if edge <= 0 or point.Z < -half.Z then return .02 end

    local radius = .06
    local corner = math.max(0, radius - edge)
    local back = half.Z - radius + math.sqrt(radius * radius - corner * corner) + .006
    return point.Z - back
end
