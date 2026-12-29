import * as T from 'three';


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
