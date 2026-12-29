import {version} from '../package.json';
import { icon, logo, type Icon } from './icons';

const el = <T extends HTMLElement=HTMLElement>(id:string) => document.getElementById(id) as T;

function make(tag:string, cls:string, html=''){
    const node=document.createElement(tag);
    node.className=cls;
    node.innerHTML=html;
    return node;
}

function decorate(id:string, symbol:Icon, name:string, key='', compact=false) {
    const node=el(id);
    node.setAttribute('aria-label',name);
    node.title=name+(key?' ('+key+')':'');
    node.innerHTML=icon(symbol)+(compact?'':'<span>'+name+'</span>');
    return node;
}


export function installWorkspace(ops:{undo:()=>void; frame:()=>void; zoom:(factor:number)=>void}) {
    const header=document.querySelector('header')!;
    const brand=header.querySelector('strong')!;
    brand.innerHTML=logo+'<span>Jiggle Workshop</span>';
    const stage=el('stage'), empty=el('empty'), aside=document.querySelector('aside')!;
    const remote=el('remote'), ref=el<HTMLInputElement>('reference'), open=el('open');
    const fileActions=header.querySelector('.file-actions')!;
    const demo=el('demo');
    const actions=make('div','utilities','<button id="keys"></button>');
    header.append(actions,el('exportMenu'));
    fileActions.insertAdjacentHTML('beforeend','<button id="importLink"></button><button id="historyBack"></button>');
    decorate('keys','keys','Сочетания клавиш','F1',true);
    const back=decorate('historyBack','undo','Отменить','Ctrl+Z',true) as HTMLButtonElement;
    back.disabled=true;
    back.onclick=ops.undo;
    const capsule=make('div','asset-name',icon('cube'));
    capsule.append(el('label'));
    stage.append(capsule);
    ref.placeholder='Ссылка на предмет';
    const dialog=make('dialog','import-dialog','<div class="dialogTitle"><strong>Импорт из каталога</strong><button aria-label="Закрыть">'+icon('close')+'</button></div>') as HTMLDialogElement;
    document.body.append(dialog);
    dialog.querySelector('button')!.onclick=()=>dialog.close();
    decorate('importLink','link','Импорт по ссылке','',true).onclick=()=>{
        dialog.append(remote);
        dialog.showModal();
        ref.focus();
    };
    remote.addEventListener('submit',()=>dialog.close());
    stage.after(empty);
    const intro=make('div','intro','<h1>Проект</h1><div id="local"></div><p>Перетащите файл JSON или ZIP в окно редактора.</p><h2>Импорт из каталога</h2><div id="lookup"></div><h2>Практика</h2>');
    empty.replaceChildren(intro);
    intro.insertAdjacentHTML('beforeend','<button id="sampleCape" title="Открыть готовый плащ в примерке">'+icon('spark')+'Плащ</button>');
    intro.insertAdjacentHTML('beforeend','<button id="sampleCloth">'+icon('joint')+'Плащ с костями</button>');
    intro.append(demo);
    demo.innerHTML=icon('cube')+'Подвеска без костей';
    open.title='Открыть проект';
    open.setAttribute('aria-label','Открыть проект');
    el('status').setAttribute('role','status');
    new MutationObserver(()=>{ el('status').title=el('status').textContent!; })
        .observe(el('status'),{childList:true});
    el('status').textContent='Готово к работе';
    const footer=document.querySelector('footer')!;
    footer.append(make('span','mesh-stats'),make('span','version',version));
    const title=make('h2','inspector-title');
    aside.prepend(title);
    fileActions.after(document.querySelector('.tabs')!);
    decorate('tabBones','bones','Кости','Q');
    decorate('tabWeights','paint','Веса','V');
    decorate('tabCheck','play','Проверка');
    const rail=make('div','rail','<div class="bone-tools"></div>');
    stage.before(rail);
    const dock=make('div','dock','<button id="zoomIn"></button><button id="zoomOut"></button><button id="fitView"></button><button id="gridView" aria-pressed="true"></button>');
    rail.append(dock);
    decorate('zoomOut','minus','Отдалить','',true).onclick=()=>ops.zoom(1.2);
    decorate('fitView','focus','Вписать в окно','F',true).onclick=ops.frame;
    decorate('zoomIn','plus','Приблизить','',true).onclick=()=>ops.zoom(1/1.2);
    decorate('gridView','grid','Сетка фона','',true).onclick=()=>{
        const off=stage.classList.toggle('plain');
        el('gridView').setAttribute('aria-pressed',String(!off));
    };
    const help=make('dialog','shortcuts',`<div class="dialogTitle"><strong>Сочетания клавиш</strong><button aria-label="Закрыть" autofocus>${icon('close')}</button></div>`) as HTMLDialogElement;
    for(const [group,items] of Object.entries({
        'Камера':[['Вращать камеру','ПКМ'],['Повернуть предмет','Колесо'],['Масштаб у курсора','Ctrl + колесо'],['Вписать в окно','F']],
        'Кости':[['Выбрать точку','Q'],['Новая цепочка','Ctrl + Q'],['По поверхности','G'],['Отразить','Ctrl + D'],['Удалить точку','Delete']],
        'Веса':[['Кисть','V'],['Ластик','E'],['Сглаживать при покраске','Shift'],['Градиент','Ctrl + W'],['Сквозная кисть','X'],['Карта весов','H']],
        'Редактор':[['Сохранить','Ctrl + S'],['Отменить правку','Ctrl + Z'],['Симуляция','Пробел'],['Ходьба в примерке','WASD'],['Прыжок в примерке','Пробел'],['Захват камеры','Shift']]
    })){
        help.append(make('section','', '<h3>'+group+'</h3>'+items.map(([label,k])=>'<div>'+label+'<kbd>'+k+'</kbd></div>').join('')));
    }
    document.body.append(help);
    help.querySelector('button')!.onclick=()=>help.close();
    help.addEventListener('click',event=>{
        if(event.target!==help)return;
        const b=help.getBoundingClientRect();
        if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom) help.close();
    });
    el('keys').onclick=()=>help.showModal();
    window.addEventListener('keydown',e=>{
        if(help.open){
            if(e.key==='F1')help.close();
            e.stopImmediatePropagation();
            return;
        }
        if(e.key==='F1'&&!document.querySelector('dialog[open]')){
            e.preventDefault(); help.showModal(); return;
        }
        if(e.code==='KeyS'&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&!aside.hidden&&!document.querySelector('dialog[open]')){
            e.preventDefault();
            if(!e.repeat)el('exportMenu').click();
            return;
        }
        if(e.code==='KeyF'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&!aside.hidden&&!document.querySelector('dialog[open]')&&
           !(e.target as HTMLElement)?.closest('input,select,textarea,[contenteditable]')){
            e.preventDefault();ops.frame();
        }
    },true);

    const picker=el('chainPicker');
    picker.hidden=true;
    const chainHead=make('h2','tree-title','Цепочки <span></span><small>Точки</small>');
    const tree=make('div','chain-tree');
    tree.setAttribute('role','group');
    tree.setAttribute('aria-label','Цепочки костей');
    picker.after(chainHead,tree);
    const selector=el<HTMLSelectElement>('chainSelect');
    let lastRows='';

    function chains(lengths:number[]){
        el<HTMLInputElement>('chainName').disabled=!selector.value;
        const signature=JSON.stringify([selector.selectedIndex,lengths,Array.from(selector.options,o=>[o.text,o.value])]);
        if(signature===lastRows)return;
        lastRows=signature;
        chainHead.querySelector('span')!.textContent=String(lengths.length);
        const focused=tree.contains(document.activeElement);
        const nodes=Array.from(selector.options).map((option,index)=>{
            const row=(tree.children[index] as HTMLButtonElement|undefined)??document.createElement('button');
            row.replaceChildren();
            const label=document.createElement('span'), value=document.createElement('small');
            row.innerHTML=icon('joint');
            row.append(label,value);
            label.textContent=option.text;
            value.textContent=String(lengths[index]??0);
            row.title=option.text+' · точек '+value.textContent;
            row.setAttribute('aria-pressed',String(option.selected));
            row.disabled=!option.value;
            row.onclick=()=>{
                if(selector.value===option.value)return;
                selector.selectedIndex=index;
                selector.dispatchEvent(new Event('change'));
            };
            return row;
        });


        while(tree.children.length>nodes.length)tree.lastElementChild!.remove();
        tree.append(...nodes.slice(tree.children.length));
        const active=nodes[selector.selectedIndex];
        if(active){
            if(focused)active.focus({preventScroll:true});
            const offset=active.offsetTop;
            if(offset<tree.scrollTop)tree.scrollTop=offset;
            else if(offset+active.offsetHeight>tree.scrollTop+tree.clientHeight)
                tree.scrollTop=offset+active.offsetHeight-tree.clientHeight;
        }
    }
    const weights=el('panelWeights');
    const tools=weights.querySelector('.weight-tools')!;
    const list:[string,Icon,string,string][]=[
        ['paint','paint','Кисть','V'],['erase','erase','Ластик','E'],['smoothWeights','smooth','Сглаживание','Shift'],
        ['gradient','gradient','Градиент','Ctrl+W'],['surfaceSelect','select','Выделение','']
    ];
    const toolHeading=make('div','tool-heading');
    tools.before(toolHeading);
    const oldPair=el('surfaceSelect').parentElement!;
    for(const [id,ic,label,key] of list)tools.append(decorate(id,ic,label,key,true));
    oldPair.remove();
    rail.prepend(tools);
    tools.classList.remove('pair');
    const opts=weights.querySelector('.brush-options')!;
    const display=make('div','display');
    display.append(document.querySelector('.weight-view')!,el('allWeightOverview').parentElement!,el('weightLegend'));
    const current=el('surfaceActions');
    current.append(el('clearSelection'));
    const through=el('throughBrush').parentElement!;
    weights.querySelector('.weight-settings')!.after(through);
    display.prepend(make('h2','','Отображение'));
    opts.prepend(display);
    const batch=make('div','batch');
    opts.before(batch);
    batch.append(decorate('autoWeights','weights','Автовеса'));
    batch.append(el('capeStrength'));
    el('autoWeights').title='Рассчитать веса по всем костям';
    el('capeStrength').textContent='Весь плащ';
    el('weightActions').querySelector('summary')!.textContent='Другие действия';
    el('all').title=el('all').textContent!;
    el('all').textContent='Весь меш на одну цепочку';
    el('clearWeights').classList.add('danger');
    const ranges=Array.from(document.querySelectorAll<HTMLInputElement>('aside input[type=range]'));
    for(const slider of ranges){
        const label=slider.parentElement!;
        if(!label.querySelector('output')){
            const readout=document.createElement('output');
            readout.htmlFor=slider.id;
            slider.before(readout);
        }
        slider.addEventListener('input',()=>renderRange(slider));
    }
    function renderRange(slider:HTMLInputElement){
        const p=(+slider.value-Number(slider.min))/(Number(slider.max)-Number(slider.min))*100;
        slider.style.setProperty('--pct',p+'%');
        slider.parentElement!.querySelector('output')!.textContent=slider.value+
            (slider.id==='radius'?' px':slider.id==='bendLimit'?'°':'%');
    }
    const boneTools=rail.querySelector('.bone-tools')!;
    boneTools.append(
        decorate('selectBone','cursor','Выбрать точку','Q',true),
        decorate('chain','addJoint','Новая цепочка','Ctrl+Q',true),
        decorate('insertPoint','insert','Добавить точку изгиба','',true),
        decorate('surfacePlace','pin','Поставить на поверхность','G',true),
        decorate('deleteBone','trash','Удалить точку','Delete',true)
    );
    el('deleteBone').classList.add('danger');
    decorate('mirrorChain','mirror','Отразить','Ctrl+D');
    const bones=el('panelBones');
    const point=el('boneSelect').parentElement!;
    point.firstChild!.textContent='Точка';
    const coords=bones.querySelector('.coordinates')!;
    const apply=el('applyPosition').parentElement!;
    const position=make('details','precise','<summary>Координаты</summary>');
    position.id='pointCoordinates';
    position.append(coords,apply);
    const mirror=el('mirrorAxis').parentElement!;
    const name=el('chainName').parentElement!;
    el('chainName').addEventListener('keydown',e=>{
        if(e.key==='Enter')el('chainName').blur();
        if(e.key==='Escape'){
            el<HTMLInputElement>('chainName').value=selector.selectedOptions[0]?.text??'';
            el('chainName').blur();
        }
    });
    name.firstChild!.textContent='Имя';
    el<HTMLInputElement>('chainName').placeholder='Название цепочки';
    bones.prepend(make('h2','','Свойства цепочки'),name,point,position,mirror);
    el('motionMode').parentElement!.firstChild!.textContent='Режим';
    el<HTMLSelectElement>('motionMode').options[1].text='Изгиб ткани';
    const wave=el('ribbonWind').closest('.bone-wave-settings')!;
    wave.before(make('h2','','Движение'),el('motionMode').parentElement!.parentElement!);
    el('ribbonDirection').parentElement!.firstChild!.textContent='Направление';
    decorate('reset','reset','Сбросить позу','',true);
    decorate('exportCloth','export','Экспорт в ZIP');
    const playback=make('div','playback');
    el('simulate').before(playback);
    playback.append(el('simulate'),el('reset'));
    el('simulate').title='Запуск и остановка симуляции (Пробел)';
    el('fittingHome').textContent='Вернуть на старт';
    el('tryOn').parentElement!.classList.add('try-on');
    const hint=make('div','check-help');
    el('panelCheck').append(hint);
    const cameraGuide=make('div','camera-guide',icon('mouse')+'<span>ПКМ <b>камера</b></span><span>Ctrl + колесо <b>масштаб</b></span>');
    stage.append(cameraGuide);
    const hints=make('div','tool-hint');
    document.body.append(hints);
    for(const item of Array.from(document.querySelectorAll<HTMLButtonElement>('.rail button, .utilities button, #importLink, #historyBack, #reset'))){
        const tip=item.title;
        item.removeAttribute('title');
        const show=()=>{
            const rect=item.getBoundingClientRect();
            const atLeft=item.closest('.rail');
            const above=rect.top>58;
            hints.textContent=tip;
            hints.classList.add('shown');
            hints.style.left=atLeft?'48px':Math.max(6,Math.min(innerWidth-hints.offsetWidth-6,rect.left+(rect.width-hints.offsetWidth)/2))+'px';
            hints.style.top=(atLeft?rect.top+1:above?rect.top-hints.offsetHeight-7:rect.bottom+7)+'px';
        };
        const hide=()=>hints.classList.remove('shown');
        item.addEventListener('pointerenter',show);
        for(const name of ['pointerleave','pointerdown','blur'])item.addEventListener(name,hide);
        item.addEventListener('focus',()=>{if(item.matches(':focus-visible'))show()});
    }
    aside.addEventListener('scroll',()=>hints.classList.remove('shown'));
    let prevTab='';
    function screen(loaded:boolean){
        hints.classList.remove('shown');
        prevTab='';
        if(loaded){
            dialog.close();
            dialog.append(remote);
            fileActions.prepend(open);
            open.innerHTML=icon('folder')+'Открыть';
            el('label').title=el('label').textContent!;
        }else{
            el('sampleCloth').hidden=false;
            el('sampleCape').hidden=!window.workshop?.openCapeExample;
            demo.innerHTML=icon('cube')+'Подвеска без костей';
            el('lookup').append(remote);
            el('local').append(open);
            open.innerHTML=icon('folder')+'Открыть проект';
        }
    }
    screen(false);
    function sync(tab:string,mode:string,smooth:boolean,count:number){
        if(prevTab!==tab){
            title.textContent='Симуляция';
            title.hidden=tab!=='Check';
            rail.dataset.mode=tab;
            aside.scrollTop=0;
            prevTab=tab;
        }
        const tool=mode==='part'?'surfaceSelect':mode==='paint'&&smooth?'smoothWeights':mode;
        for(const [id,,name,key] of list){
            const selected=id===tool;
            el(id).classList.toggle('selected',selected);
            el(id).setAttribute('aria-pressed',String(selected));
            if(selected)toolHeading.innerHTML='<span>'+name+'</span>'+(key?'<kbd>'+key+'</kbd>':'');
        }
        el('chain').classList.toggle('selected',mode==='anchor'||mode==='tip');
        el('surfacePlace').classList.toggle('selected',mode==='surface');
        current.hidden=count===0&&mode!=='part'&&!el<HTMLInputElement>('isolateWeights').checked;
        ranges.forEach(renderRange);
    }
    function fitted(){
        hint.innerHTML=el<HTMLInputElement>('tryOn').checked?
            '<kbd>WASD</kbd> ходьба <kbd>Пробел</kbd> прыжок':
            'Запустите симуляцию и потяните аксессуар мышью.';
    }
    fitted();
    new MutationObserver(fitted).observe(el('fittingOptions'),{attributes:true,attributeFilter:['hidden']});
    function stats(vertices:number,triangles:number){
        const format=new Intl.NumberFormat('ru');
        footer.querySelector('.mesh-stats')!.textContent='Вершины  '+format.format(vertices)+'    /    Треугольники  '+format.format(triangles);
    }
    return {screen,sync,chains,stats,history:(n:number)=>{back.disabled=!n;}};
}
