

local V, dot, length, lerp = vector.create, vector.dot, vector.magnitude, vector.lerp
local zero = V(0,0,0)
local dt = 1/60
local accel, exposure = {}, {}
local count = 25


local history, display = {}, {}
local rest, pos, prev, mass, links = {}, {}, {}, {}, {}
local lastFrame, lastSample, accum, lastTravel, contact = nil, nil, 0, {}, {}
local function numbers(s)
    local a = {}
    for n in s:gmatch("[^,]+") do a[#a+1] = tonumber(n) end
    return a
end
local function v(a,i) return V(a[i],a[i+1],a[i+2]) end
local function limit(x,max)
    local d = dot(x,x)
    if d > max*max then return x * (max/math.sqrt(d)) end
    return x
end
local function frame(data)


    if type(data)=="table" then return data end
    local t = numbers(data)
    assert(#t == 12+count, "Incomplete cloth frame")
    local f = {v(t,1),v(t,4),v(t,7),v(t,10)}
    for i=1,count do f[i+4]=t[i+12] end
    return f
end
local function reset(f)
    for i=1,count do
        pos[i], prev[i], lastTravel[i] = rest[i], rest[i], zero
        contact[i] = f[i+4]
        accel[i]=zero
        history[i], display[i]=rest[i],rest[i]
    end
    lastFrame, lastSample, accum = f, f, 0
end
local drag, inertia = 1, 1
local function init(coords,data,cols,rows,pins,material)
    local tuning = numbers(material or "50,50,50,50")
    assert(#tuning==4,"Invalid cloth parameters")
    for _,value in ipairs(tuning) do assert(value>=0 and value<=100,"Invalid cloth parameter") end
    local bend = 1+(tuning[1]-50)*.016
    local stretch = 1+(50-tuning[2])*.007
    drag = 1+(tuning[3]-50)*.02
    inertia = 1+(tuning[4]-50)*.02
    cols,rows = cols or 5, rows or 5
    count=cols*rows
    assert(cols>=2 and rows>=2 and cols%1==0 and rows%1==0 and count<=25, "Invalid cloth grid")
    pins=pins or string.rep("1",cols)..string.rep("0",count-cols)
    assert(type(pins)=="string" and #pins==count and not pins:find("[^01]") and pins:find("1") and pins:find("0"), "Invalid cloth anchors")
    local native = type(coords)=="table"
    local a = native and coords or numbers(coords)
    assert(#a == (native and count or count*3), "Wrong number of cloth nodes")
    links = {}
    for i=1,count do
        rest[i]=native and a[i] or v(a,3*i-2)
        mass[i]=pins:sub(i,i)=="1" and 0 or 1
    end
    local span=1
    for i=1,count do
        local d=count
        for j=1,count do
            if mass[j]==0 then
                local dx=(i-1)%cols-(j-1)%cols
                local dy=math.floor((i-1)/cols)-math.floor((j-1)/cols)
                d=math.min(d,math.sqrt(dx*dx+dy*dy))
            end
        end
        exposure[i]=d
        span=math.max(span,d)
    end
    for i=1,count do
        exposure[i]/=span
    end

    local function link(i,j,k)
        local m = mass[i]+mass[j]
        if m>0 then
            local d=length(rest[i]-rest[j])
            assert(d>1e-5,"Overlapping cloth nodes")
            links[#links+1]={i,j,d,k*mass[i]/m,k*mass[j]/m}
        end
    end
    for i=1,count do
        local col=(i-1)%cols
        if col<cols-1 then link(i,i+1,math.min(1,.83*stretch)) end
        if i<=count-cols then
            link(i,i+cols,math.min(1,.96*stretch))
            if col<cols-1 then link(i,i+cols+1,.24*bend); link(i+1,i+cols,.24*bend) end
        end
        if i<=count-2*cols then link(i,i+2*cols,.095*bend) end
        if col<cols-2 then link(i,i+2,.075*bend) end
    end
    reset(frame(data))
end
local function offset(f,r)
    return f[1]+f[2]*r.x+f[3]*r.y+f[4]*r.z
end
local function localVector(f,w)
    return V(dot(f[2],w),dot(f[3],w),dot(f[4],w))
end
local function tick(f)


    local gravity = localVector(f,V(0,-31,0))
    for i=1,count do
        if mass[i]==0 then continue end
        local r=rest[i]
        local travel=offset(f,r)-offset(lastFrame,r)

        local dv=limit(localVector(f,lastTravel[i]-travel),.13)
        local a=lerp(accel[i], V(dv.x,dv.y*.54,dv.z),.42)
        accel[i]=a
        history[i]=display[i]
        lastTravel[i]=travel
        local h=exposure[i]
        local p=pos[i]
        local vel=limit((p-prev[i])*.885,.23)


        local air=limit(-localVector(f,travel)-vel,.40)
        local pressure=air.z*math.abs(air.z)
        local exposed=.55+.45*h
        local force=V(.085*air.x*math.abs(air.x),.012*math.abs(pressure),.116*pressure)*(exposed*drag)


        local drape=(r-p)*(.010+.014*(1-h))
        prev[i]=p
        pos[i]=p+vel+a*((.24+.20*h)*inertia)+gravity*(dt*dt)+force+drape
        local target=f[i+4]


        local surface=math.max(contact[i],p.z-.075)
        local rise=target-surface
        contact[i]=math.max(target-.10,surface+math.clamp(rise*.48,-.08,.10))
    end
    for pass=1,5 do
        local first,stop,inc=1,#links,1
        if pass%2==0 then first,stop,inc=stop,first,-1 end
        for k=first,stop,inc do
            local edge=links[k]
            local i,j=edge[1],edge[2]
            local d=pos[j]-pos[i]
            local l=length(d)
            if l>1e-7 then
                local correction=d*(1-edge[3]/l)
                pos[i]+=correction*edge[4]
                pos[j]-=correction*edge[5]
            end
        end
        for i=1,count do
            if mass[i]==0 then continue end
            local p=pos[i]
            if p.z<contact[i] then pos[i]=V(p.x,p.y,contact[i]) end
        end
    end
    for i=1,count do
        if mass[i]==0 then continue end

        local p=pos[i]
        local vel=limit(p-prev[i],.17)
        if p.z<=contact[i]+.001 then vel=V(vel.x*.9,vel.y*.9,math.clamp(vel.z,0,.055)) end
        prev[i]=p-vel
        display[i]=lerp(display[i], p,.56)
    end
    lastFrame=f
end
local function step(seconds, data)
    local f=frame(data)
    if seconds>.10 or seconds<=0 or length(f[1]-lastSample[1])>8 then
        reset(f)
    else
        local nextTick=dt-accum
        accum+=seconds
        while accum>=dt-1e-8 do
            local t=math.clamp(nextTick/seconds,0,1)
            local sub={}
            for k=1,4 do sub[k]=lerp(lastSample[k],f[k],t) end
            for k=5,count+4 do sub[k]=lastSample[k]+(f[k]-lastSample[k])*t end
            tick(sub)
            accum-=dt
            nextTick+=dt
        end
        lastSample=f
    end
    local out={}
    local alpha=math.clamp(accum/dt,0,1)
    local native=type(data)=="table"
    for i=1,count do
        local q=lerp(history[i],display[i],alpha)
        out[i]=native and q or string.format("%.7g,%.7g,%.7g",q.x,q.y,q.z)
    end
    return native and out or table.concat(out,",")
end
return {init=init,step=step}
