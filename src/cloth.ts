import * as T from 'three';
import type { LuauState } from 'luau-web';
import { chainPaths, type BoneData } from './model';
import type { TryOn } from './try-on';


export function inspectClothGrid(bones: BoneData[]) {
    const columns = chainPaths(bones);
    const cols = columns.length, rows = columns[0]?.length ?? 0;
    const fail = (issue: string) => ({ids: null, cols, rows, issue});
    if (!cols) return fail('Для ткани нужны хотя бы две цепочки. Создайте первую во вкладке «Кости».');
    if (bones.length>26) return fail('В сетке может быть до 25 точек. Уменьшите число цепочек или точек в каждой.');
    if (rows<2) return fail('В каждой цепочке нужны хотя бы две точки.');
    if (cols<2) return fail(rows>12
        ? 'Сейчас одна цепочка. Укоротите её до 12 точек или меньше и добавьте вторую такой же длины.'
        : 'Сейчас одна цепочка. Точек в ней: '+rows+'. Добавьте вторую с таким же числом точек.');
    const wrong = columns.findIndex(col => col.length !== rows);
    if (wrong !== -1) return fail('В первой цепочке точек: '+rows+', в цепочке №'+(wrong+1)+' — '+columns[wrong].length+'. Выровняйте число точек.');
    if (bones.length !== 1+cols*rows || bones[0]?.parent !== -1)
        return fail('Нужны цепочки без ответвлений и один общий корень.');
    columns.sort((a,b) => bones[a[0]].position[0] - bones[b[0]].position[0]);
    const ids: number[] = [];
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const id = columns[col][row], p = bones[id].position;
            if (p.length!==3 || !p.every(Number.isFinite)) return fail('Проверьте координаты точек сетки.');
            if (col && p[0] - bones[ids.at(-1)!].position[0] < .02-1e-9)
                return fail('Ряд ' + (row + 1) + ': точки ' + col + ' и ' + (col + 1) + ' должны идти слева направо с шагом по X от 0,02.');
            if (row && bones[columns[col][row-1]].position[1] - p[1] < .02-1e-9)
                return fail('В столбце ' + (col + 1) + ' точка ' + (row + 1) + ' должна быть ниже предыдущей по Y хотя бы на 0,02.');
            if (row && col) {
                const previous = bones[columns[col-1][row-1]].position;
                const above = bones[columns[col][row-1]].position;
                const left = bones[ids.at(-1)!].position;
                if (distance(previous, p) <= 1e-5 || distance(above, left) <= 1e-5)
                    return fail('В рядах ' + row + ' и ' + (row + 1) + ' совпали точки по диагонали. Разведите их.');
            }
            ids.push(id);
        }
    }
    return {ids, cols, rows, issue: ''};
}

function distance(a: number[], b: number[]) {
    return Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
}

export function clothGrid(bones: BoneData[]) {
    return inspectClothGrid(bones).ids;
}

export function anchorMask(bones: BoneData[], ids: number[], cols: number, names?: readonly string[]) {
    if (names===undefined) return '1'.repeat(cols)+'0'.repeat(ids.length-cols);
    if (!Array.isArray(names) || names.some(name=>typeof name!=='string')) return null;
    const selected=new Set(names);
    const mask=ids.map(id=>selected.has(bones[id].name)?'1':'0').join('');
    return selected.size===names.length && selected.size>0 && selected.size<ids.length
        && mask.split('1').length-1===selected.size ? mask : null;
}

const inv = new T.Matrix4(), local = new T.Matrix4();




function supports(rest: T.Vector3[], mount: T.Matrix4, fitting?: TryOn, solved=rest) {
    const back = new Array<number>(rest.length).fill(-20);
    if (!fitting?.enabled) return back;
    inv.copy(mount).invert();
    for (const part of fitting.clothParts) {
        const a = local.multiplyMatrices(inv,part.matrixWorld).elements;
        const torso = part.name === 'Torso';
        const hx = torso ? 1 : .5;
        const width = Math.abs(a[0])*hx + Math.abs(a[4]) + Math.abs(a[8])*.5;


        for (let i = 0; i < rest.length; i++) {
            const r = rest[i];


            const sy = part.name.endsWith('Arm')
                ? r.y + T.MathUtils.clamp((solved[i].y-r.y)*.85, -.22, .45) : r.y;
            const dx = Math.max(0,Math.abs(r.x-a[12])-width);
            if (dx > 1.2 || Math.abs(r.y-a[13]) > 1.85) continue;
            let depth = -20;
            for (const x of [-hx,hx]) for (const z of [-.5,.5]) {
                const y0 = a[13]+a[1]*x+a[9]*z;
                const z0 = a[14]+a[2]*x+a[10]*z;
                const y = Math.abs(a[5]) < .015 ? Math.sign(a[6]) :
                    T.MathUtils.clamp((sy-y0)/a[5],-1,1);
                const dy = Math.abs(y0+a[5]*y-sy);
                depth = Math.max(depth,z0+a[6]*y-1.75*dy*dy);
            }
            const leg = part.name.endsWith('Leg');


            const pad = torso ? .12 : leg ? .29 : .34;
            const lateral = leg ? .32*dx+.43*dx*dx : .8*dx+1.15*dx*dx;
            const bottom = i >= rest.length*.6;
            if (leg && bottom) {
                const reach = a[14]+Math.abs(a[6])+(.5*Math.abs(a[10])+.5*Math.abs(a[2]));
                const lift = Math.max(0,reach+.43);
                const spread = Math.max(0,1-1.12*dx);
                depth = Math.max(depth, -.5+(lift+.16)*spread);
            }
            back[i]=Math.max(back[i],depth+pad-lateral);
        }
    }
    return back;
}
function input(rest: T.Vector3[], mount: T.Matrix4, fitting?: TryOn, solved=rest) {
    const a=mount.elements;
    return [a[12],a[13],a[14],a[0],a[1],a[2],a[4],a[5],a[6],a[8],a[9],a[10],
        ...supports(rest,mount,fitting,solved)].join(',');
}
const direction = new T.Vector3(), tangent = new T.Vector3(), normal = new T.Vector3();
function basis(points: T.Vector3[], i: number, cols:number) {
    const c=i%cols;
    direction.subVectors(points[i+(c===cols-1?0:1)], points[i-(c===0?0:1)]).normalize();
    tangent.subVectors(points[i<cols?i:i-cols], points[i>=points.length-cols?i:i+cols]);
    normal.crossVectors(direction,tangent);
    if (normal.lengthSq()<1e-12) return new T.Quaternion();
    normal.normalize();
    tangent.crossVectors(normal,direction);
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(direction,tangent,normal)).normalize();
}

export class ClothPanel {
    private ids: number[];
    private rest: T.Vector3[];
    private solved: T.Vector3[];
    private bind: T.Quaternion[];
    private basisInv: T.Quaternion[];
    private targets: T.Matrix4[];
    private binding = new T.Matrix4();
    private rot = new T.Quaternion();
    private trans = new T.Vector3();
    private readonly one = new T.Vector3(1,1,1);
    private readonly advance: (dt:number,frame:string)=>Promise<string[]>;
    private cols:number;
    private pins:string;
    constructor(private bones: BoneData[], api: any, anchors?:readonly string[]) {
        const {ids,cols,issue}=inspectClothGrid(bones);
        if (!ids) throw Error(issue);
        const mask=anchorMask(bones,ids,cols,anchors);
        if (!mask) throw Error('Проверьте закреплённые точки сетки.');
        this.cols=cols;
        this.pins=mask;
        this.ids=ids;
        this.rest=ids.map(i=>new T.Vector3().fromArray(bones[i].position));
        this.solved=this.rest.map(v=>v.clone());
        this.basisInv=this.rest.map((_,i)=>basis(this.rest,i,cols).invert());
        this.targets=bones.map(()=>new T.Matrix4());
        this.bind=bones.map(b=>{
            const r=b.rotation;
            return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().set(
                r[0],r[1],r[2],0,r[3],r[4],r[5],0,r[6],r[7],r[8],0,0,0,0,1));
        });
        this.advance=api.get('step');
    }
    static async create(state: LuauState, source: string, bones:BoneData[], mount:T.Matrix4, fitting?:TryOn, anchors?:readonly string[], material?:number[]) {
        const [api]=await state.loadstring(source,'cape-cloth',true)();
        const panel=new ClothPanel(bones,api,anchors);
        await api.get('init')(panel.rest.flatMap(v=>v.toArray()).join(','),input(panel.rest,mount,fitting),panel.cols,panel.ids.length/panel.cols,panel.pins,material?.join(',')??'50,50,50,50');
        return panel;
    }
    async step(dt:number, mount:T.Matrix4, fitting?:TryOn, anchors?:readonly string[], material?:number[]) {
        const [result]=await this.advance(dt,input(this.rest,mount,fitting,this.solved));
        const a=result.split(',').map(Number);
        if (a.length!==this.ids.length*3 || !a.every(Number.isFinite)) throw Error('Неверная поза ткани.');
        this.solved.forEach((p,i)=>p.fromArray(a,i*3));
        return this.solved;
    }
    apply(mesh: T.SkinnedMesh) {
        for (let i=0;i<this.ids.length;i++) {
            const id=this.ids[i];


            this.rot.identity();
            if (this.pins[i]==='0') this.rot.slerp(basis(this.solved,i,this.cols).multiply(this.basisInv[i]),.44);
            this.rot.multiply(this.bind[id]);
            this.targets[id].compose(this.solved[i],this.rot,this.one);
        }
        this.bones.forEach((b,id)=>{
            const bone=mesh.skeleton.bones[id];
            if (id===0) { bone.position.set(0,0,0); bone.quaternion.identity(); bone.scale.copy(this.one); return; }
            this.binding.copy(this.targets[b.parent]).invert().multiply(this.targets[id]);
            this.binding.decompose(this.trans,bone.quaternion,bone.scale);
            bone.position.copy(this.trans);
        });
    }
}
