import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LuauState} from 'luau-web';

const bundle = await readFile(new URL('../src/generated/simulation.lua', import.meta.url), 'utf8');
const identity = '1,0,0,0,1,0,0,0,1';
const initial = ['0,0,0,0,1,0,0,.35,0,0,-.35,0,0,-1,0', '-1,0,1,2,3',
    Array(5).fill(identity).join(','), .8, .24, 2, 3, 1, 0, 0, 0, 0, 65, identity];
const configure = [.15,.5,0,1,8,0,.8,.24,65,false,'mixed',true,true];
const poseDelta = (a,b) => Math.max(...a.map((v,i) => Math.abs(v-b[i])));

test('four-point accessory: drag, stop, teleport and compatibility',async()=>{
    const state=await LuauState.createAsync();
    try {
        const [api]=await state.loadstring(bundle,'realism',true)();
        async function run(fps,extra,mode='v1-sync') {
            await api.get('initialize')(...initial,mode,...extra);
            await api.get('configure')(...configure);
            const out=[];
            for(let i=1;i<=3*fps;i++){
                const t=i/fps;
                const z = t<=1 ? 0 : t<=2 ? (t-1)*-14 : -14;
                const x = t>2.75 ? 30 : 0;
                const pose=JSON.parse((await api.get('step')(1/fps,x,0,z,0))[0]);
                assert.ok(pose.every(Number.isFinite));
                if(i%(fps/30)===0)out.push(pose);
            }
            return out;
        }
        const base=await run(60,[]);
        assert.deepEqual(base,await run(60,[false]));
        const active=await run(60,[true]);
        assert.deepEqual(active.slice(0,30),base.slice(0,30),'no idle drift');
        assert.ok(poseDelta(active[50],base[50])>.01,'steady travel changes the bend');
        assert.ok(poseDelta(active[78],base[78])<.02,'motion decays after stopping');
        assert.ok(poseDelta(active.at(-1),base.at(-1))<.001,'teleport reset');
        for(const fps of [30,120]) {
            const other=await run(fps,[true]);
            for(let i=0;i<80;i++)assert.ok(poseDelta(active[i],other[i])<.002,'cadence '+fps+' at '+i);
        }
        const back=await run(60,[true,'0,0,-.45,'+identity+',1,1,.5']);
        assert.ok(poseDelta(back[20],active[20])>.0001,'torso contact');
        for(const mode of ['legacy','v2-sync']){
            assert.deepEqual(await run(60,[],mode),await run(60,[true],mode));
        }
    } finally {state.destroy()}
});
