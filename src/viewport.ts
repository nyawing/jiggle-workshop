import * as T from 'three';

export function weightChainGuide(stage: HTMLElement) {
    const ns = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(ns, 'svg');
    layer.classList.add('weight-chain');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'display:none;position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    const outline = document.createElementNS(ns, 'polyline');
    outline.setAttribute('fill', 'none');
    outline.setAttribute('stroke', '#231c19');
    outline.setAttribute('stroke-width', '4');
    outline.setAttribute('stroke-linejoin', 'round');
    const line = outline.cloneNode() as SVGPolylineElement;
    line.setAttribute('stroke', '#ffb066');
    line.setAttribute('stroke-width', '2');
    layer.append(outline, line);
    stage.append(layer);

    const point = new T.Vector3();
    let chain: number[] = [];
    const dots: SVGCircleElement[] = [];
    function select(path: number[]) {
        chain = path;
        while (dots.length > chain.length) dots.pop()!.remove();
        while (dots.length < chain.length) {
            const dot = document.createElementNS(ns, 'circle');
            dot.setAttribute('r', dots.length ? '3.5' : '5');
            dot.setAttribute('fill', dots.length ? '#ffb066' : '#fff1d8');
            dot.setAttribute('stroke', '#231c19');
            dot.setAttribute('stroke-width', '1.5');
            dots.push(dot);
            layer.append(dot);
        }
    }
    function hide() {
        if (layer.style.display !== 'none') layer.style.display = 'none';
    }
    function draw(mesh: T.SkinnedMesh | null, camera: T.Camera) {
        if (!mesh || !chain.length) return hide();
        const width = stage.clientWidth, height = stage.clientHeight;
        let points = '';
        for (let i = 0; i < chain.length; ++i) {
            const bone = mesh.skeleton.bones[chain[i]];
            if (!bone) return hide();
            point.setFromMatrixPosition(bone.matrixWorld).project(camera);
            if (Math.abs(point.z) > 1 || !Number.isFinite(point.x + point.y)) return hide();
            const x = ((1 + point.x) * width / 2).toFixed(2);
            const y = ((1 - point.y) * height / 2).toFixed(2);
            if (dots[i].getAttribute('cx') !== x) dots[i].setAttribute('cx', x);
            if (dots[i].getAttribute('cy') !== y) dots[i].setAttribute('cy', y);
            points += x + ',' + y + ' ';
        }
        if (line.getAttribute('points') !== points) {
            outline.setAttribute('points', points);
            line.setAttribute('points', points);
        }
        if (layer.style.display !== 'block') layer.style.display = 'block';
    }
    return { select, draw };
}


export function floorGrid(){
    const positions:number[]=[], colors:number[]=[];
    for(let i=-32;i<=32;i++){
        for(let h=0;h<2;h++){
            const tint=new T.Color(i===0 ? (h?0x7198e7:0xd0756a) : (i%5?0x787d84:0x989da4));
            for(let j=-32;j<32;j++) for(const end of [j,j+1]){
                const radius=Math.hypot(i,end);
                positions.push(...(h?[i,0,end]:[end,0,i]));
                colors.push(tint.r,tint.g,tint.b, Math.max(0,1-radius/32)*(i===0?.74:i%5?.26:.34));
            }
        }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    const grid=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,fog:false}));
    grid.renderOrder=-2;
    return grid;
}



export function orientation(stage:HTMLElement,camera:T.PerspectiveCamera,orient:(axis:T.Vector3)=>void){
    const widget=document.createElement('div');
    widget.className='orientation';
    widget.setAttribute('role','group');
    widget.setAttribute('aria-label','Ориентация камеры');
    stage.append(widget);
    const axes=['X','Y','Z'].map((name,i)=>{
        const axis=new T.Vector3().setComponent(i,1);
        const arm=document.createElement('i'), button=document.createElement('button');
        button.title='Вид по оси '+name+' · повторный щелчок для обратной стороны';
        button.setAttribute('aria-label','Вид по оси '+name);
        button.textContent=name;
        button.onclick=()=>orient(axis);
        widget.append(arm,button);
        return {axis,arm,button};
    });
    const inv=new T.Quaternion(),v=new T.Vector3();
    return ()=>{
        inv.copy(camera.quaternion).invert();
        for(const {axis,arm,button} of axes){
            v.copy(axis).applyQuaternion(inv);
            const dx=v.x*29,dy=-v.y*29;
            arm.style.width=Math.hypot(dx,dy)+'px';
            arm.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
            button.style.transform='translate('+dx+'px,'+dy+'px)';
            button.style.zIndex=String(12+Math.round(10*v.z));
        }
    };
}
