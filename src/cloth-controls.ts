import { anchorMask, inspectClothGrid } from './cloth';
import type { BoneData } from './model';

export function pinEditor(host: HTMLElement, change: (names?:string[])=>void, warn:(text:string)=>void) {
    host.innerHTML = '<div class="pin-header"><strong id="pinSize"></strong><span id="pinCount"></span></div>'+
        '<div id="pinGrid" role="group" aria-label="Крепление ткани"></div>'+
        '<div class="pin-note">Нажмите на точку, чтобы закрепить или освободить её.</div>'+
        '<div class="pin-actions"><button type="button" data-edge="top">Верх</button><button type="button" data-edge="left">Слева</button>'+
        '<button type="button" data-edge="right">Справа</button><button type="button" data-edge="corners">Углы</button></div>';
    const pad = host.querySelector<HTMLElement>('#pinGrid')!;
    const title = host.querySelector<HTMLElement>('#pinSize')!;
    const counter = host.querySelector<HTMLElement>('#pinCount')!;
    let names:string[]=[], mask='', width=0;
    let highlighted = -1;
    let indices:number[]=[];
    function point(e:Event) {
        const cell=(e.target as HTMLElement).closest<HTMLElement>('[data-node]');
        return cell ? Number(cell.dataset.node) : -1;
    }
    for (const event of ['pointerover','focusin']) pad.addEventListener(event,e=>{ highlighted=point(e); });
    for (const event of ['pointerleave','focusout']) pad.addEventListener(event,()=>{ highlighted=-1; });
    host.addEventListener('click',e=>{
        const i=point(e);
        const edge=(e.target as HTMLElement).closest<HTMLElement>('[data-edge]')?.dataset.edge;
        if (i<0 && !edge) return;
        const next=names.filter((_,j)=>{
            if (edge==='top') return j<width;
            if (edge==='left') return j%width===0;
            if (edge==='right') return j%width===width-1;
            if (edge==='corners') return j===0 || j===width-1;
            return (mask[j]==='1') !== (j===i);
        });
        if (!next.length) return warn('Нужна хотя бы одна точка крепления. Сначала закрепите другую.');
        if (next.length===names.length) return warn('Оставьте хотя бы одну свободную точку, иначе ткань не сможет двигаться.');
        warn('');
        change(edge==='top' ? undefined : next);
    });
    return {
        highlighted:()=>highlighted<0 || host.hidden || !host.getClientRects().length ? -1 : indices[highlighted]??-1,
        render(bones:BoneData[], enabled:boolean, pins?:string[]) {
            host.hidden=!enabled;
            if (!enabled) { highlighted=-1; return; }
            const {ids,cols,rows}=inspectClothGrid(bones);
            if (!ids) { host.hidden=true; return; }
            const value=anchorMask(bones,ids,cols,pins);
            if (!value) { host.hidden=true; return; }
            indices=ids;
            names=ids.map(id=>bones[id].name);
            mask=value;
            width=cols;
            title.textContent=cols+' × '+rows;
            counter.textContent='Закреплено '+mask.split('0').join('').length+' из '+ids.length;
            pad.style.setProperty('--columns',String(cols));
            pad.style.setProperty('--cell',Math.min(38,Math.max(22,Math.floor(216/rows)))+'px');
            if (pad.children.length!==ids.length) {
                highlighted=-1;
                pad.replaceChildren(...ids.map((_,i)=>{
                    const cell=document.createElement('button');
                    cell.type='button';
                    cell.dataset.node=String(i);
                    return cell;
                }));
            }
            names.forEach((name,i)=>{
                const cell=pad.children[i] as HTMLButtonElement;
                const label='Ряд '+(1+Math.floor(i/cols))+', столбец '+(1+i%cols);
                cell.title=label+' · '+name;
                cell.setAttribute('aria-label',label);
                cell.setAttribute('aria-pressed',String(mask[i]==='1'));
                cell.classList.toggle('end-x',i%cols===cols-1);
                cell.classList.toggle('end-y',i>=ids.length-cols);
            });
        }
    };
}


const parameters=[
    ['Жёсткость','Как сильно ткань сопротивляется изгибу'],
    ['Растяжимость','Насколько могут расходиться соседние точки'],
    ['Сопротивление','Как сильно воздух отклоняет ткань при движении'],
    ['Инерция','Как сильно ткань отстаёт при разгоне и торможении']
];

export function materialEditor(host:HTMLElement, change:(values:number[])=>void) {
    const details=document.createElement('details');
    details.className='precise cloth-material';
    details.innerHTML='<summary>Свойства ткани</summary>';
    const fields=parameters.map(([label,help],i)=>{
        const row=document.createElement('label');
        row.title=help;
        const slider=document.createElement('input');
        slider.type='range';
        slider.id='fabric'+i;
        slider.min='0';
        slider.max='100';
        const output=document.createElement('output');
        row.append(label,slider,output);
        details.append(row);
        slider.oninput=()=>{output.value=slider.value+'%';};
        slider.onchange=()=>change(fields.map(({slider})=>slider.valueAsNumber));
        return {slider,output};
    });
    const reset=document.createElement('button');
    reset.type='button';
    reset.textContent='По умолчанию';
    reset.onclick=()=>change([50,50,50,50]);
    details.append(reset);
    host.append(details);
    return (values?:number[])=>fields.forEach(({slider,output},i)=>{
        slider.value=String(values?.[i]??50);
        output.value=slider.value+'%';
    });
}

export function materialValues(data:unknown):number[]|undefined {
    return Array.isArray(data) && data.length===4 && data.every(v=>Number.isInteger(v)&&v>=0&&v<=100)
        && data.some(v=>v!==50) ? [...data] : undefined;
}
