import * as T from 'three';
import type { BoneData, GeometryData, SkinData } from './model';

type Point = {
    p: T.Vector3;
    normal: T.Vector3;
    copies: number[];
    nearest?: Point;
    distance: number;
};




function liningPairs(geometry: GeometryData, pitch: number) {
    const byPosition = new Map<string, Point>();
    const points: Point[] = [];
    for (let i=0; i<geometry.positions.length; i+=3) {
        const p = new T.Vector3().fromArray(geometry.positions,i);
        const key = p.toArray().join(',');
        let pt = byPosition.get(key);
        if (!pt) {
            pt = { p, normal: new T.Vector3(), copies: [], distance: pitch*pitch };
            byPosition.set(key,pt);
        }
        pt.copies.push(i/3);
        points.push(pt);
    }
    const edge = new T.Vector3(), face = new T.Vector3();
    const ids = geometry.indices;
    for (let k=0; k<ids.length; k+=3) {
        const a=points[ids[k]], b=points[ids[k+1]], c=points[ids[k+2]];
        face.subVectors(b.p,a.p).cross(edge.subVectors(c.p,a.p));
        a.normal.add(face);
        b.normal.add(face);
        c.normal.add(face);
    }
    const bins = new Map<string, Point[]>();
    for (const a of byPosition.values()) {
        a.normal.normalize();
        const x=Math.floor(a.p.x/pitch), y=Math.floor(a.p.y/pitch), z=Math.floor(a.p.z/pitch);
        for (let i=x-1; i<=x+1; i++) for (let j=y-1; j<=y+1; j++) for (let k=z-1; k<=z+1; k++) {
            const bin = bins.get(i+','+j+','+k);
            if (!bin) continue;
            for (const b of bin) {
                const dist = a.p.distanceToSquared(b.p);
                if (dist < a.distance) { a.nearest=b; a.distance=dist; }
                if (dist < b.distance) { b.nearest=a; b.distance=dist; }
            }
        }
        const key=x+','+y+','+z;
        const bin = bins.get(key);
        if (bin) bin.push(a);
        else bins.set(key,[a]);
    }
    const pairs: [Point,Point][] = [];
    for (const a of byPosition.values()) {
        const b = a.nearest;
        if (!b || b.nearest!==a || a.copies[0]>=b.copies[0] || a.normal.dot(b.normal)>-.75) continue;
        edge.subVectors(a.p,b.p).normalize();
        if (edge.dot(a.normal)<.48 || edge.dot(b.normal)>-.48) continue;
        pairs.push(a.normal.z>b.normal.z ? [a,b] : [b,a]);
    }
    return pairs;
}




function recoverBlend(skin: SkinData, geometry: GeometryData, bones: BoneData[], grid: number[]) {
    if (!grid.slice(0,5).every((id,k)=>bones[id].name==='ClothRoot'+(k+1))) return;
    const {skinIndices: ids, skinWeights: w} = skin;
    const at = (r:number,c:number) => bones[grid[5*r+c]].position;
    for (let i=0; i<ids.length; i+=4) {
        if (ids[i] || !ids[i+1] || !ids[i+2] || ids[i+3] || bones[ids[i+2]].parent!==ids[i+1]) continue;
        const x=geometry.positions[i/4*3], y=geometry.positions[i/4*3+1];
        let r=0, c=0;
        while (r<3 && y<at(r+1,2)[1]) r++;
        const a=T.MathUtils.clamp((at(r,2)[1]-y)/(at(r,2)[1]-at(r+1,2)[1]),0,1);
        const columnX=(j:number)=>T.MathUtils.lerp(at(r,j)[0],at(r+1,j)[0],a);
        while (c<3 && x>columnX(c+1)) c++;
        const t=T.MathUtils.clamp((x-columnX(c))/(columnX(c+1)-columnX(c)),0,1);
        const left=c<2, b=left ? 1-t : t, first=c+(left?1:0), last=c+(left?0:1);
        const m=w[i+1]+w[i+2];
        ids[i+1]=grid[5*r+first];
        ids[i+2]=a>=b ? grid[5*(r+1)+first] : grid[5*r+last];
        ids[i+3]=grid[5*(r+1)+last];
        w[i+1]=m*(1-Math.max(a,b));
        w[i+2]=m*Math.abs(a-b);
        w[i+3]=m*Math.min(a,b);
    }
}



export function clothSkin(geometry: GeometryData, bones: BoneData[], grid: number[], source: SkinData): SkinData {
    const result = {skinIndices:source.skinIndices.slice(), skinWeights:source.skinWeights.slice()};
    const cols=bones.filter(b=>b.parent===0).length;
    if (cols===5 && grid.length===25) recoverBlend(result,geometry,bones,grid);
    const {skinIndices:ids,skinWeights:w}=result;
    const middle=Math.floor(cols/2);
    const pitch=Math.min(.04,(bones[grid[middle]].position[1]-bones[grid[grid.length-cols+middle]].position[1])*.013);
    for (const [outside,inside] of liningPairs(geometry,pitch)) {
        const pinned = (pt:Point)=> {
            const base=4*pt.copies[0];
            for(let k=base;k<base+4;k++) if (ids[k] && w[k]>0) return false;
            return true;
        };
        const from = pinned(inside) ? inside : outside;
        const base = 4*from.copies[0];
        for (const pt of [inside,outside]) for (const id of pt.copies) {
            for (let k=0;k<4;k++) {
                ids[id*4+k]=ids[base+k];
                w[id*4+k]=w[base+k];
            }
        }
    }
    return result;
}
