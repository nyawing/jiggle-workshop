import * as T from 'three';
import {floorGrid} from './viewport';

import {createChain,type BoneData} from './model';

function drape(a:number,v:number) {
    const u=a*2-1, t=v*v*(3-2*v);
    const wave=9.6*u+v*1.45+.36*Math.sin(8*u+v*3);
    const fold=(.08+.17*v)*Math.cos(wave);
    const x=u*(.96+.78*t+.22*v)+.61*v*v-.3;
    const y=1.55-3.22*v+.17*u*u+.15*v*Math.cos(6*u+1)+fold*.25;
    const z=.38-.65*u*u+fold+.12*Math.sin(v*5+u*2)+.9*v*v;
    return new T.Vector3(x,y,z);
}

function fabric(cols:number,rows:number){
    const cloth=new T.PlaneGeometry(1,1,cols,rows);
    const pos=cloth.attributes.position;
    for(let i=0;i<pos.count;i++){
        const p=drape((i%(cols+1))/cols,Math.floor(i/(cols+1))/rows);
        pos.setXYZ(i,p.x,p.y,p.z);
    }
    cloth.computeVertexNormals();
    return cloth;
}

const strand=(n:number)=>Array.from({length:5},(_,k)=>drape(.0625+n*.21875,k/4));



export function practiceCape(){
    const cols=64,rows=40;
    const plate=fabric(cols,rows);
    const geometry={
        positions:Array.from(plate.attributes.position.array),
        normals:Array.from(plate.attributes.normal.array),
        uv:Array.from(plate.attributes.uv.array),
        indices:Array.from(plate.index!.array),
        rigged:false
    };
    plate.dispose();
    const bones:BoneData[]=[],partNames:Record<string,string>={};
    const names=['Левый край','Левая складка','Центр','Правая складка','Правый край'];
    for(let col=0;col<5;col++){
        const points=strand(col),chain=createChain(points[0],points[4],4);
        if(!col)bones.push(chain[0]);
        for(let row=0;row<5;row++){
            const index=bones.length;
            const name='Fold'+col+'_'+row;
            if(!row)partNames[name]=names[col];
            bones.push({...chain[row+1],name,parent:row?index-1:0,position:points[row].toArray()});
        }
    }
    const mask:number[]=[],skinIndices:number[]=[],skinWeights:number[]=[];
    for(let y=0;y<=rows;y++)for(let x=0;x<=cols;x++){
        const u=T.MathUtils.clamp((x/cols-.0625)/.21875,0,4),v=4*y/rows;
        const i=Math.min(3,Math.floor(u)),j=Math.min(3,Math.floor(v)),a=u-i,b=v-j;
        const index=1+i*5+j;
        mask.push(1);
        skinIndices.push(index,index+5,index+1,index+6);
        skinWeights.push((1-a)*(1-b),a*(1-b),(1-a)*b,a*b);
    }
    return {
        name:'Учебный плащ',itemType:'accessory',catalogType:'back',geometry,appearance:{doubleSided:true,practiceFabric:true},
        attachments:[{name:'BodyBackAttachment',frame:[-.25,.66,-.39,1,0,0,0,1,0,0,0,1]}],
        savedProject:{
            bones,partNames,mask,skinIndices,skinWeights,activeChain:bones[11].name,
            anchor:bones[11].position,tip:bones[15].position,
            settings:{stiffness:.4,damping:.2,motionMode:'cape',clothPreview:true,accessoryRealism:true}
        }
    };
}



export function launchCloth(renderer:T.WebGLRenderer){
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.01,60);
    camera.position.set(3.5,2.45,10);
    camera.lookAt(0,0,0);
    const grid=floorGrid();
    grid.scale.setScalar(.44);
    grid.position.y=-1.89;
    scene.add(grid);
    const cloth=fabric(128,80);
    scene.add(new T.Mesh(cloth,new T.MeshStandardMaterial({color:0x969da5,roughness:.84,side:T.DoubleSide})));
    const key=new T.DirectionalLight(0xfff4dc,2.9);
    key.position.set(-4,4,2);
    const rim=new T.DirectionalLight(0xbfdfff,2);
    rim.position.set(6,2,-2);
    scene.add(key,rim,new T.HemisphereLight(0xfcfcff,0x777d97,1.26));
    const wire=new T.LineBasicMaterial({color:0x25292e,transparent:true,opacity:.42,depthWrite:false});

    for(let i=0;i<=32;i++)for(let d=0;d<2;d++){
        if(d&&i>20)continue;
        const points=Array.from({length:129},(_,j)=>{
            const p=d?drape(j/128,i/20):drape(i/32,j/128);
            return p.lerp(camera.position,.001);
        });
        scene.add(new T.Line(new T.BufferGeometry().setFromPoints(points),wire));
    }
    const gold=new T.MeshBasicMaterial({color:0xffb15b,depthTest:false,transparent:true}),edge=new T.MeshBasicMaterial({color:0x302923,depthTest:false,transparent:true});
    const dot=new T.SphereGeometry(1,24,16);
    for(let n=0;n<5;n++){
        const points=strand(n);
        for(let k=0;k<5;k++){
            const p=points[k];
            const loop=new T.Mesh(dot,edge),joint=new T.Mesh(dot,gold);
            loop.position.copy(p); loop.scale.setScalar(.052); loop.renderOrder=4;
            joint.position.copy(p); joint.scale.setScalar(.039); joint.renderOrder=5;
            scene.add(loop,joint);
            if(k){
                const line=new T.Mesh(new T.CylinderGeometry(.009,.009,p.distanceTo(points[k-1]),8),gold);
                line.position.copy(p).lerp(points[k-1],.5);
                line.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),p.clone().sub(points[k-1]).normalize());
                line.renderOrder=3;
                scene.add(line);
            }
        }
    }
    const still=document.createElement('canvas');
    still.className='start-mesh';
    still.setAttribute('aria-hidden','true');
    const context=still.getContext('2d');
    renderer.domElement.after(still);
    let width=0,height=0;
    return {
        invalidate(){width=0;},
        render(){
            const canvas=renderer.domElement;
            if(!canvas.width||!canvas.height||width===canvas.width&&height===canvas.height)return;
            width=canvas.width;height=canvas.height;
            const scale=Math.min(width/6.6,height/5.75);
            camera.left=-width*.5/scale; camera.right=-camera.left;
            camera.top=height*.5/scale; camera.bottom=-camera.top;
            camera.updateProjectionMatrix();
            renderer.render(scene,camera);
            if(context){
                still.width=width;still.height=height;
                context.drawImage(canvas,0,0);
                renderer.clear();
            }
        },
        dispose(){
            still.remove();
            const resources=new Set<T.BufferGeometry|T.Material>();
            scene.traverse(node=>{
                if(node instanceof T.Mesh||node instanceof T.Line){
                    resources.add(node.geometry);
                    resources.add(node.material);
                }
            });
            resources.forEach(item=>item.dispose());
        }
    };
}
