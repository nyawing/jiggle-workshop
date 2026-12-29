import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { LuauState } from 'luau-web';

const source = await readFile(new URL('../simulation/cloth.lua', import.meta.url),'utf8');
const js = await build({
    stdin: { resolveDir: process.cwd(), contents: "export * from './src/cloth.ts'; export {clothSkin} from './src/cloth-skin.ts'; export * as T from 'three';" },
    bundle: true, platform: 'node', format: 'esm', write: false
});
const { ClothPanel, clothGrid, clothSkin, T } = await import('data:text/javascript;base64,' + Buffer.from(js.outputFiles[0].contents).toString('base64'));


const state = await LuauState.createAsync();
after(()=>state.destroy());

function grid() {
    const rotation = [1,0,0,0,1,0,0,0,1];
    const bones = [{position:[0,0,0], parent:-1, rotation}];
    for (const col of [2,4,0,1,3]) {
        for (let row=0; row<5; row++)
            bones.push({position:[col-2,1.4-row*.7,0], parent:row ? bones.length-1 : 0, rotation});
    }
    return bones;
}
test('cloth accepts only ordered spatial columns regardless of authoring order', () => {
    const b = grid();
    assert.deepEqual(clothGrid(b).slice(0,5),[11,16,1,21,6]);
    assert.equal(clothGrid(b.slice(0,-1)),null);
    b[3].position[1] = b[2].position[1];
    assert.equal(clothGrid(b),null);
    assert.equal(clothGrid([]),null);
});

test('cloth stays pinned, trails on acceleration, moves asymmetrically through a turn and settles', async () => {
    const m = new T.Matrix4();
    const panel = await ClothPanel.create(state,source,grid(),m);
    for(let i=1;i<=60;i++){
        m.makeTranslation(0,0,-i*.20);
        const points = await panel.step(1/60,m);
        for(let j=0;j<5;j++)assert.ok(points[j].distanceTo(new T.Vector3(j-2,1.4,0))<1e-5);
        if(i===60)assert.ok(points[22].z > .1);
    }
    let asymmetry = 0;
    for(let i=1;i<=24;i++){
        m.makeRotationY(Math.PI*i/24).setPosition(0,0,-12);
        const p = await panel.step(1/60,m);
        asymmetry=Math.max(asymmetry,Math.abs(p[20].z-p[24].z));
    }
    assert.ok(asymmetry>.25);
    let tail;
    for(let i=0;i<240;i++) tail = (await panel.step(1/60,m))[22];
    assert.ok(Math.abs(tail.z)<.01);
    const reset=await panel.step(1/60,m.makeTranslation(300,0,50));
    assert.ok(reset[22].distanceTo(new T.Vector3(0,-1.4,0))<1e-5);
});

test('cloth motion is stable at different display frame rates',async () => {
    async function at(fps){
        const m=new T.Matrix4();
        const panel=await ClothPanel.create(state,source,grid(),m);
        const track=[];
        for(let i=1;i<=2*fps;i++){
            m.makeTranslation(0,0,-Math.min(i/fps,1)*12);
            const p=await panel.step(1/fps,m);
            if(i%(fps/10)===0)track.push(p[22].clone());
        }
        return track;
    }
    const base=await at(60);
    for(const fps of [30,90,120]){
        const track=await at(fps);
        assert.ok(track.every((p,i)=>p.distanceTo(base[i])<.001));
    }
});

test('arm contact moves the fabric without lifting any neckline pin',async () => {
    const m=new T.Matrix4();
    const fitting={enabled:true,clothParts:[{name:'Left Arm',matrixWorld:new T.Matrix4().makeTranslation(-1.5,.45,-.5)}]};
    const panel=await ClothPanel.create(state,source,grid(),m,fitting);
    let p;
    for(let i=0;i<20;i++)p=await panel.step(1/60,m,fitting);
    for (let i=0;i<5;i++) assert.ok(p[i].distanceTo(new T.Vector3(i-2,1.4,0))<1e-5);
    assert.ok(p[6].z>.2);
});

test('preview keeps lining, UV copies and fixed points together without changing painted values',()=>{
    const bones=grid(), ids=clothGrid(bones);

    const geometry={
        positions:[0,0,.01, 1,0,.01, 0,1,.01, 0,0,-.01, 1,0,-.01, 0,1,-.01, 0,0,.01],
        indices:[0,1,2, 3,5,4]
    };
    const mask=[.64,.5,.9,.83,0,.6,.64];
    const src={skinIndices:mask.flatMap(()=>[0,1,0,0]),skinWeights:mask.flatMap(w=>[1-w,w,0,0])};
    const before=structuredClone(src);
    const out=clothSkin(geometry,bones,ids,src);
    assert.deepEqual(src,before);
    const row=(i)=>out.skinWeights.slice(4*i,4*i+4);
    assert.deepEqual(row(0),row(3));
    assert.deepEqual(row(0),row(6));
    assert.equal(row(0)[1],.64);
    assert.deepEqual(row(1),row(4));
    assert.equal(row(1)[0],1);
    assert.equal(row(2)[1],.9);
});

test('erase and smooth fallbacks recover three-way weights on authored panels only',()=>{
    const bones=grid(), ids=clothGrid(bones);
    const geometry={positions:[1.25,.98,0],indices:[]};
    const src={skinIndices:[0,ids[4],ids[9],0],skinWeights:[.35,.4,.25,0]};
    assert.deepEqual(clothSkin(geometry,bones,ids,src),src);
    ids.slice(0,5).forEach((i,k)=>bones[i].name='ClothRoot'+(k+1));
    const out=clothSkin(geometry,bones,ids,src);
    assert.deepEqual(out.skinIndices,[0,ids[3],ids[8],ids[9]]);
    assert.equal(out.skinWeights[0],.35);
    assert.ok(out.skinWeights.every(w=>w>0));
    assert.ok(Math.abs(out.skinWeights.reduce((s,w)=>s+w,0)-1)<1e-6);
});

test('jump, arm reversal and landing leave the collar fixed and do not kick the skirt',async()=>{
    const m=new T.Matrix4();
    const arm={name:'Right Arm',matrixWorld:new T.Matrix4()};
    const fitting={enabled:true,clothParts:[arm]};
    const panel=await ClothPanel.create(state,source,grid(),m,fitting);
    let last, speed, peak=0, rise=0;
    for(let i=-60;i<=95;i++){
        const t=Math.max(0,i)/60;
        const h=Math.max(0,50*t-98.1*t*t);
        m.makeTranslation(0,h,0);
        arm.matrixWorld.makeRotationX(h ? Math.sin(t*6.25)*2.72 : 0).setPosition(1.5,.2+h,-.9);
        const p=await panel.step(1/60,m,fitting);
        for(let j=0;j<5;j++)assert.ok(p[j].distanceTo(new T.Vector3(j-2,1.4,0))<1e-5);
        if(last){
            const delta=p[22].clone().sub(last);
            if(speed && i>=0) peak=Math.max(peak,delta.distanceTo(speed));
            speed=delta;
        }
        last=p[22].clone();
        rise=Math.max(rise,last.y+1.4);
    }
    assert.ok(peak<.05,'abrupt change in centre hem motion '+peak);
    assert.ok(rise>.02,'lost the natural lift '+rise);
});

function rectangle(cols,rows) {
    const rotation=[1,0,0,0,1,0,0,0,1];
    const bones=[{name:'RigidRoot',parent:-1,position:[0,0,0],rotation}];
    for(let x=cols-1;x>=0;x--)for(let y=0;y<rows;y++)
        bones.push({name:'B'+x+'_'+y,parent:y?bones.length-1:0,position:[x*.21,-y*.23,.03*y],rotation});
    return bones;
}

test('all rectangular sizes fit the budget and preserve authored weights',()=>{
    for(let w=2;w<=12;w++)for(let h=2;h<=12;h++){
        const bones=rectangle(w,h), ids=clothGrid(bones);
        if(w*h>25){assert.equal(ids,null);continue;}
        assert.equal(ids.length,w*h);
        ids.forEach((id,i)=>assert.equal(bones[id].name,'B'+(i%w)+'_'+Math.floor(i/w)));
        const skin={skinIndices:[1,0,0,0],skinWeights:[1,0,0,0]};
        assert.deepEqual(clothSkin({positions:[0,0,0],indices:[]},bones,ids,skin),skin);
    }
    assert.equal(clothGrid(rectangle(1,5)),null);
    assert.equal(clothGrid(rectangle(4,1)),null);
    const b=rectangle(3,5);
    b[3].position[0]=.211;
    assert.equal(clothGrid(b),null);
});

test('one anchor, arbitrary interior anchors and moving roots under fixed tips',async()=>{
    for(const [cols,rows,pins] of [[2,2,[3]],[2,12,[0,9,20]],[4,6,[0,4,8,12,16,20]],[12,2,[3,21]],[5,5,[0,4]]]){
        const bones=rectangle(cols,rows), ids=clothGrid(bones);
        const mount=new T.Matrix4(), names=pins.map(i=>bones[ids[i]].name);
        const panel=await ClothPanel.create(state,source,bones,mount,undefined,names);
        const rig=bones.map(()=>new T.Bone());
        bones.slice(1).forEach((b,i)=>rig[b.parent].add(rig[i+1]));
        let peak=0;
        for(let i=0;i<100;i++){
            mount.makeRotationY(Math.sin(i*.1)).setPosition(.04*i,0,Math.sin(i*.15));
            const pose=await panel.step(1/60,mount);
            panel.apply({skeleton:{bones:rig}});
            rig[0].updateMatrixWorld(true);
            ids.forEach((id,j)=>{
                const position=new T.Vector3().setFromMatrixPosition(rig[id].matrixWorld);
                assert(position.distanceTo(pose[j])<1e-5);
                const d=position.distanceTo(new T.Vector3(...bones[id].position));
                if(pins.includes(j))assert(d<1e-5);
                else peak=Math.max(peak,d);
            });
        }
        assert(peak>.005);
    }
});

test('invalid anchors are rejected and each cloth parameter affects motion',async()=>{
    const b=rectangle(3,4), m=new T.Matrix4();
    for(const pins of [[],['missing'],['B0_0','B0_0'],b.slice(1).map(n=>n.name)])
        await assert.rejects(ClothPanel.create(state,source,b,m,undefined,pins));
    const poses=new Set();
    for(let n=-1;n<4;n++){
        const options=[50,50,50,50];
        if(n>=0)options[n]=86;
        const p=await ClothPanel.create(state,source,b,m.identity(),undefined,undefined,options);
        for(let i=0;i<44;i++){
            const a=await p.step(1/60,m.makeRotationY(Math.sin(i*.13)).setPosition(.04*i,0,Math.sin(i*.15)));
            if(i===43) poses.add(JSON.stringify(a.map(v=>v.toArray())));
        }
    }
    assert.equal(poses.size,5);
});
