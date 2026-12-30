import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { LuauState } from 'luau-web';
import source from './generated/simulation.lua?raw';
import { TryOn } from './try-on';
import clothSource from '../simulation/cloth.lua?raw';
import { materialEditor, materialValues, pinEditor } from './cloth-controls';
import { ClothPanel, clothGrid, inspectClothGrid, anchorMask } from './cloth';
import { clothSkin } from './cloth-skin';
import { projectOwners, resolveSkinParts, createChain, appendChain, chainPaths, copyBones, moveRestBone, deleteRestBone, makeSkinned, rebindRest, skinForBones, type SkinData, type GeometryData, type BoneData } from './model';
import { surfaceGraph, type SurfaceGraph } from './brush';
import './style.css';
import { installWorkspace } from './workspace';
import { floorGrid, orientation, weightChainGuide } from './viewport';
import { launchCloth, practiceCape } from './launch-cloth';
import { linearGradient } from './weight-gradient';
import { WeightStroke } from './weight-stroke';
import { WeightProjection } from './weight-projection';
import { weightDisplayMaterial } from './weight-display';
import { automaticWeights, insertRestPoint, mirrorChain } from './model';
const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `<header><strong>Jiggle Workshop</strong><form id="remote"><input id="reference" aria-label="Ссылка или ID предмета" placeholder="Ссылка на предмет или ID" maxlength="2048" required><button id="download" type="submit">Загрузить</button></form><button id="open">Открыть файл</button><button id="save">Сохранить проект</button><button id="exportMenu">Экспорт</button></header>
<main><section id="stage"><div id="empty"><h1>Откройте аксессуар</h1><p>Укажите аксессуар из каталога либо откройте свой проект в JSON или ZIP.</p><button id="demo">Учебный пример</button></div><div id="brushCursor"></div><div id="label">Ничего не загружено</div><div id="hint">Удерживайте правую кнопку для камеры; колёсико поворачивает предмет.</div></section>
<aside><nav class="tabs"><button id="tabBones">Кости</button><button id="tabWeights">Веса</button><button id="tabCheck">Проверка</button></nav>
<label id="chainPicker">Часть предмета<select id="chainSelect"><option value="">Новая часть</option></select></label>
<section id="panelBones"><button id="chain" class="wide">Добавить кость: начало → конец</button><p class="help">Два клика — одна кость для отдельной части.</p><div class="pair"><button id="selectBone">Выбрать / двигать</button><button id="deleteBone" disabled>Удалить (Delete)</button></div>
<details id="boneAdvanced"><summary>Точки и дополнительные звенья</summary><label>Название части<input id="chainName" maxlength="60" placeholder="Например, левый колокольчик"></label><div class="pair"><button id="anchor">Начало</button><button id="tip">Конец</button></div><label>Точка / кость<select id="boneSelect"><option value="anchor">Крепление</option><option value="tip">Конец</option></select></label><div class="coordinates"><label>X<input id="boneX" type="number" step="0.01"></label><label>Y<input id="boneY" type="number" step="0.01"></label><label>Z<input id="boneZ" type="number" step="0.01"></label></div><div class="pair"><button id="applyPosition">Применить XYZ</button><button id="centerBone">В центр меша</button></div><button id="place" class="wide">Поставить в плоскости вида</button><p class="help">Стрелки / XYZ — оси предмета. Клик в плоскости вида сохраняет глубину точки.</p><label>Число звеньев<input id="segments" type="number" min="1" max="24" step="1" value="1"></label><button id="applySegments" class="wide">Применить число звеньев</button></details></section>
<section id="panelWeights" hidden><div class="pair"><button id="paint" class="selected">Кисть</button><button id="erase">Стереть</button></div><label>Вес <output id="weightValue">100%</output><input id="weight" type="range" min="0" max="100" value="100"></label><label>Размер кисти<input id="radius" type="range" min="8" max="90" value="28"></label><p class="help">Кисть задаёт вес выбранной части. 100% — сильное движение, 20% — слабое, 0% — неподвижно. Контрастный вид: красный — сильный вес, синий — неподвижно; фиолетовый — другие цепочки.</p><details id="brushAdvanced"><summary>Ограничение кисти</summary><div class="pair"><button id="part">Выбрать поверхность</button><button id="unlockPart">Все поверхности</button></div><p id="partHint" class="help">Мазок остаётся на поверхности, где начат.</p><button id="all" class="wide">Привязать весь меш к этой части</button></details></section>
<section id="panelCheck" hidden><button id="simulate" class="wide" disabled>Включить симуляцию</button><button id="reset" class="wide">Сбросить положение</button><p class="help">Тяни предмет левой кнопкой. Сброс сохраняет кости и веса.</p><details id="physicsAdvanced" hidden><summary>Параметры движения</summary><label>Характер<select id="preset"><option value="hair">Волосы</option><option value="ears">Уши</option><option value="tail">Хвост</option><option value="pendant">Подвеска</option></select></label><label>Мягкость <output id="softValue">60%</output><input id="soft" type="range" min="0" max="100" value="60"></label><label>Затухание <output id="dampValue">18%</output><input id="damp" type="range" min="0" max="100" value="18"></label><label>Предел изгиба <output id="bendLimitValue">180°</output><input id="bendLimit" type="range" min="0" max="180" value="180"></label></details></section><button id="undo" class="wide">Отменить · Ctrl+Z</button></aside>
<dialog id="exportDialog"><div class="dialogTitle"><strong>Экспорт</strong><button id="closeExport">Закрыть</button></div><button id="saveMesh" class="wide">Сохранить .mesh</button><details id="advanced"><summary>Экспорт аксессуара RBXM</summary><p class="help">Загрузите сохранённый .mesh как ассет и укажите новый ID.</p><label>ID нового меша<input id="assetId" placeholder="После загрузки .mesh" inputmode="numeric"></label><button id="export" class="wide">Экспорт RBXM + mesh</button></details></dialog></main><footer><span id="status">Откройте аксессуар или учебный пример.</span><span>0.5.7 · V1 синхронный</span></footer>`;
const getElement = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
window.workshop?.onImportStatus?.(message => showStatus(message));
const workspace = document.querySelector('main')!;
const sidebar = document.querySelector('aside')!;
let view: ReturnType<typeof installWorkspace> | undefined;
function showWorkspace(loaded: boolean) {
    sidebar.hidden = !loaded;
    getElement('exportMenu').hidden = !loaded;
    workspace.classList.toggle('empty-workspace', !loaded);
    view?.screen(loaded);
}
showWorkspace(false);
const fileActions = document.createElement('div');
fileActions.className = 'file-actions';
getElement('save').hidden = true;
getElement<HTMLInputElement>('reference').placeholder = 'Полная ссылка на предмет Roblox или Nyawing';
getElement('reference').setAttribute('aria-label', 'Полная ссылка на предмет Roblox или Nyawing');
getElement('exportMenu').textContent = 'Сохранить';
getElement('open').hidden = !window.workshop;
getElement('open').textContent = 'Открыть проект';
for (const id of ['open', 'exportMenu'])
    fileActions.append(getElement(id));
document.querySelector('header')!.append(fileActions);
fileActions.style.borderLeft = '0';
fileActions.style.paddingLeft = '0';
getElement('saveMesh').hidden = true;
getElement('advanced').hidden = true;
document.querySelector('#empty h1')!.textContent = 'Загрузите аксессуар';

getElement('undo').remove();
getElement('brushAdvanced').querySelector('summary')!.textContent = 'Дополнительно';
getElement('part').parentElement!.hidden = true;
getElement('partHint').hidden = true;
getElement('boneAdvanced').querySelector('summary')!.textContent = 'Настройка кости';
const preciseTools = document.createElement('details');
preciseTools.id = 'preciseTools';
preciseTools.innerHTML = '<summary>Точное положение и звенья</summary>';
const boneDetails = getElement('boneAdvanced');
const coordinateTools = boneDetails.querySelector('.coordinates')!;
while (coordinateTools.nextSibling)
    preciseTools.append(coordinateTools.nextSibling);
preciseTools.prepend(coordinateTools);

preciseTools.prepend(preciseTools.querySelector('summary')!);
boneDetails.append(preciseTools);
boneDetails.hidden = true;
const pointTools = document.createElement('div');
pointTools.innerHTML = '<button id="surfacePlace" class="wide">Точка по поверхности (G)</button><div class="pair"><select id="mirrorAxis" aria-label="Ось отражения"><option value="0">Зеркало X</option><option value="1">Зеркало Y</option><option value="2">Зеркало Z</option></select><button id="mirrorChain">Копировать цепочку</button></div><p class="help">G: точка следует за курсором по поверхности. Клик — применить, Esc — отменить. Зеркало проходит через центр меша; веса копии назначаются отдельно.</p>';
boneDetails.before(pointTools);
const weightView = document.createElement('label');
weightView.className = 'weight-view';
weightView.innerHTML = '<span><input id="weightHeatmap" type="checkbox" checked> Контрастные веса</span><span class="help">Синий — неподвижно · Голубой → жёлтый → красный — сила веса. Другие цепочки — фиолетовые.</span>';
getElement('chainPicker').before(weightView);
const brushOptions = document.createElement('div');
brushOptions.className = 'brush-options';
brushOptions.innerHTML = '<label>Сила<input id="brushStrength" type="range" min="0" max="100" value="100"></label><label>Жёсткость<input id="brushHardness" type="range" min="0" max="100" value="65"></label><label class="toggle"><input id="throughBrush" type="checkbox"> Насквозь</label><div class="pair"><button id="surfaceSelect">Выделить</button><button id="smoothWeights">Сгладить</button></div><div id="surfaceActions"><span id="selectionCount">Выделено: 0</span><label class="toggle"><input id="isolateWeights" type="checkbox"> Изолировать</label><div class="pair"><button id="fillSelection">Задать вес</button><button id="zeroSelection">Обнулить</button></div></div><details><summary>Действия</summary><button id="reassignSelection" class="wide">Переназначить выделение</button><button id="clearSelection" class="wide">Снять выделение</button><button id="clearWeights" class="wide">Очистить все веса</button></details><label class="toggle"><input id="allWeightOverview" type="checkbox"> Все назначения</label><div id="weightLegend"><span>0%</span><i></i><span>100%</span></div>';
getElement('panelWeights').append(brushOptions);
const fittingUi = document.createElement('div');
fittingUi.id = 'fittingControls';
fittingUi.innerHTML = `<label class="toggle"><input id="tryOn" type="checkbox">Примерить на персонажа</label>
<div id="fittingOptions" hidden>
<button id="fittingHome" class="wide">Вернуть персонажа на старт</button>

<button id="fittingShiftLock" class="wide" aria-pressed="false">Shift Lock</button></div>`;
getElement('simulate').after(fittingUi);
const solverLabel = document.createElement('label');
solverLabel.hidden = true;
solverLabel.innerHTML = 'Физика<select id="physicsSolver"><option value="v1-sync">V1 · синхронизация (как в игре)</option><option value="legacy">V1 · без синхронизации</option><option value="v2-sync" hidden>Архивный проект V2</option></select>';
fittingUi.before(solverLabel);
const solverNote = document.createElement('p');
solverNote.id = 'solverNote';
solverNote.style.display = 'none';
solverNote.textContent = 'Для V2 доступны примерка и сохранение. Экспорт потребует поддержки этой физики в игре.';
solverLabel.after(solverNote);
const windUi = document.createElement('label');
windUi.innerHTML = '<input id="softWind" type="checkbox"> Лёгкий ветер';
getElement('physicsAdvanced').before(windUi);
windUi.hidden = true;
const ribbonUi = document.createElement('div');
ribbonUi.innerHTML = '<label><input id="ribbonWind" type="checkbox">Волна ветра</label><label>Направление волны<select id="ribbonDirection"><option value="mixed">Плавная волна</option><option value="horizontal">Влево — вправо</option><option value="vertical">Вверх — вниз</option><option value="depth">Вперёд — назад</option></select></label>';
getElement('boneAdvanced').before(ribbonUi);
const capeUi = document.createElement('div');
capeUi.innerHTML = '<label>Изгиб цепочек<select id="motionMode"><option value="standard">Исходная форма</option><option value="cape">Плавный изгиб — ткань</option></select></label><label><input id="useGravity" type="checkbox" checked>Гравитация</label>';
getElement('boneAdvanced').before(capeUi);
capeUi.querySelector('input')!.parentElement!.hidden = true;
const motionHelp = document.createElement('p');
motionHelp.className = 'help';
motionHelp.textContent = 'В режиме исходной формы звенья стремятся к заданному направлению. Режим ткани передаёт изгиб вниз по цепочке, чтобы она складывалась плавно. Настройка общая для всех цепочек аксессуара.';
capeUi.append(motionHelp);
const realismRow = document.createElement('label');
realismRow.className = 'toggle';
realismRow.hidden = true;
realismRow.innerHTML = '<input id="accessoryRealism" type="checkbox">Реализм движения';
realismRow.title = 'Сопротивление воздуха сильнее на скорости и у свободного края. Для гибких цепочек доступен режим «Изгиб ткани».';
fittingUi.before(realismRow);
const realism = getElement<HTMLInputElement>('accessoryRealism');
const clothRow = document.createElement('div');
clothRow.hidden = true;
clothRow.innerHTML = '<label class="toggle"><input id="clothPreview" type="checkbox" aria-describedby="clothIssue">Симуляция ткани</label><div id="clothPins" hidden></div><p id="clothIssue" role="status" hidden></p><p class="help" id="clothNote">В ZIP войдут модель с привязкой к сетке и проект с исходными весами.</p><button class="wide" id="exportCloth">Экспорт в игру · ZIP</button>';
realismRow.before(clothRow);
const cloth = getElement<HTMLInputElement>('clothPreview');
let clothPanel: ClothPanel | null = null;
let clothPins:string[]|undefined;
let clothMaterial:number[]|undefined;
const pinMarker = document.createElement('div');
pinMarker.id='pinMarker';
pinMarker.hidden=true;
document.body.append(pinMarker);
const pinPosition=new THREE.Vector3();
const pins=pinEditor(getElement('clothPins'), names=>{
    if (!cloth.checked || JSON.stringify(names)===JSON.stringify(clothPins)) return;
    snapshot(true);
    clothPins=names;
    refreshCloth();
}, showClothIssue);
const showMaterial=materialEditor(getElement('clothPins'), values=>{
    const next=materialValues(values);
    if (!cloth.checked || JSON.stringify(next)===JSON.stringify(clothMaterial)) return;
    snapshot(true);
    clothMaterial=next;
    refreshCloth();
});
function refreshCloth() {
    revision++;
    needInit=true;
    physicsPending=0;
    clothPanel=null;
    syncCloth();
}
function showPin() {
    const id=pins.highlighted();
    const bone=mesh?.skeleton.bones[id];
    if (!bone) { if (!pinMarker.hidden) pinMarker.hidden=true; return; }
    bone.getWorldPosition(pinPosition).project(camera);
    pinMarker.hidden=Math.max(Math.abs(pinPosition.x), Math.abs(pinPosition.y), Math.abs(pinPosition.z))>1;
    if (pinMarker.hidden) return;
    const rect=renderer.domElement.getBoundingClientRect();
    pinMarker.style.left=rect.x+(1+pinPosition.x)*rect.width*.5+'px';
    pinMarker.style.top=rect.y+(1-pinPosition.y)*rect.height*.5+'px';
}
let previewMesh: THREE.SkinnedMesh | null = null;



function previewBinding(enabled: boolean) {
    if (!enabled && !previewMesh) return;
    if (!mesh || !geometry || !skin || (!enabled && previewMesh !== mesh)) {
        previewMesh = null;
        return;
    }
    const grid = enabled && clothGrid(bones);
    const binding = grid ? clothSkin(geometry, bones, grid, skin) : skin;
    for (const [name, values] of [['skinIndex', binding.skinIndices], ['skinWeight', binding.skinWeights]] as const) {
        const attr = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
        attr.set(values);
        attr.needsUpdate = true;
    }
    previewMesh = grid ? mesh : null;
}
function clothProblem() {
    if (!geometry) return 'Сначала откройте аксессуар.';
    if (geometry.rigged) return 'У исходного меша уже есть свой скелет. Для сетки нужен меш без готового рига.';
    if (getElement<HTMLSelectElement>('physicsSolver').value !== 'v1-sync')
        return 'Для симуляции ткани выберите физику V1 с синхронизацией.';
    return inspectClothGrid(bones).issue;
}

function showClothIssue(message: string) {
    const hint = getElement('clothIssue');
    hint.hidden = !message;
    hint.textContent = message;
}

function clothContact() {
    return imported?.attachments?.some((a: {name?:string}) => a.name === 'BodyBackAttachment') ? fitting : undefined;
}

function syncCloth() {
    clothRow.hidden = !geometry;
    const issue = cloth.checked ? clothProblem() : '';
    if (issue || getElement<HTMLSelectElement>('motionMode').value !== 'cape') cloth.checked = false;
    let warning=issue;
    if (cloth.checked && clothPins!==undefined) {
        const grid=inspectClothGrid(bones);
        if (!grid.ids || !anchorMask(bones,grid.ids,grid.cols,clothPins)) {
            clothPins=undefined;
            warning='Состав костей изменился. Закреплён верхний ряд. Проверьте точки крепления.';
        }
    }
    showClothIssue(warning);
    pins.render(bones,cloth.checked,clothPins);
    showMaterial(clothMaterial);
    getElement('clothNote').hidden = !cloth.checked || !imported?.sourceHash;
    getElement('exportCloth').hidden = !cloth.checked || !imported?.sourceHash;
    realismRow.hidden = realism.disabled || cloth.checked;
    const asProject = cloth.checked || !imported?.sourceHash;
    getElement('exportMenu').textContent = asProject ? 'Сохранить проект' : 'Сохранить';
    getElement('exportMenu').title = asProject ? 'Сохранить проект JSON (Ctrl+S)' : 'Сохранить аксессуар ZIP (Ctrl+S)';
    if (!cloth.checked) {
        previewBinding(false);
        clothPanel = null;
    }
}
function syncRealismControl(item: any, enabled: unknown) {
    const allowed = (item?.itemType === 'accessory' || item?.itemType === 'hair')
        && getElement<HTMLSelectElement>('physicsSolver').value === 'v1-sync';
    realismRow.hidden = !allowed;
    realism.disabled = !allowed;
    realism.checked = allowed && enabled === true;
}
let ribbonBones: Record<string, string> | null = {};
let legacyWave: string | null = null;
function isHairItem() { return (imported?.catalogType ?? imported?.savedProject?.catalogType ?? imported?.itemType) === 'hair'; }
function captureMotionSettings() { return { ribbonBones: ribbonBones === null ? undefined : Object.fromEntries(Object.entries(ribbonBones).filter(([name]) => bones.some(b => b.name === name))), motionMode: getElement<HTMLSelectElement>('motionMode').value, useGravity: getElement<HTMLInputElement>('useGravity').checked, ribbonWind: ribbonBones === null && legacyWave !== null, ribbonDirection: legacyWave ?? 'mixed' }; }
function restoreMotionSettings(s: any) { legacyWave = s?.ribbonWind === true ? (s.ribbonDirection ?? 'mixed') : null; ribbonBones = s?.ribbonBones && typeof s.ribbonBones === 'object' ? { ...s.ribbonBones } : s?.ribbonWind === true ? null : {}; getElement<HTMLSelectElement>('motionMode').value = s?.motionMode === 'cape' ? 'cape' : 'standard'; getElement<HTMLInputElement>('useGravity').checked = s?.useGravity !== false; getElement<HTMLInputElement>('ribbonWind').checked = s?.ribbonWind === true; getElement<HTMLSelectElement>('ribbonDirection').value = ['horizontal', 'vertical', 'depth'].includes(s?.ribbonDirection) ? s.ribbonDirection : 'mixed'; }
const motionFields = [['inertia', 'Инерция · ослабление реакции на движение', 0, 1, .01, 0], ['elasticity', 'Упругость · возврат к исходной форме', 0, 1, .01, .5], ['windInfluence', 'Влияние ветра', 0, 1, .01, 0], ['windStrength', 'Плотность ветра', 0, 10, .1, 1], ['windSpeed', 'Скорость ветра', 0, 30, .1, 8], ['windAngle', 'Направление ветра, °', -180, 180, 5, 0]] as const;
for (const [id, title, min, max, step, value] of motionFields) {
    const label = document.createElement('label');
    label.innerHTML = `${title}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${value}">`;
    getElement('physicsAdvanced').append(label);
}
brushOptions.querySelector('details')!.id = 'weightActions';
const weightSettings = document.createElement('div');
weightSettings.className = 'weight-settings';
for (const id of ['weight', 'radius', 'brushStrength', 'brushHardness'])
    weightSettings.append(getElement(id).parentElement!);
brushOptions.before(weightSettings);
const capeStrength = document.createElement('button');
capeStrength.id = 'capeStrength';
capeStrength.className = 'wide';
capeStrength.textContent = 'Применить вес ко всему плащу';
capeStrength.title = 'Меняет максимальный вес пропорционально. Сохраняет все цепочки, переходы и неподвижный воротник.';
capeStrength.hidden = true;
weightSettings.after(capeStrength);
getElement('paint').parentElement!.append(getElement('smoothWeights'));
getElement('paint').parentElement!.classList.add('weight-tools');
getElement('weightActions').append(getElement('all'));
getElement('brushAdvanced').hidden = true;

for (const [id, label] of [['chain', 'Новая цепочка · Ctrl+Q'], ['mirrorChain', 'Отразить · Ctrl+D'], ['paint', 'Кисть · V'], ['erase', 'Ластик · E'], ['selectBone', 'Выбрать · Q']])
    getElement(id).textContent = label;
document.querySelectorAll<HTMLElement>('aside .help').forEach(node => node.hidden = true);
getElement('part').parentElement!.hidden = true;
getElement('hint').hidden = true;
const vertexPreview = document.createElement('label');
vertexPreview.className = 'toggle';
vertexPreview.innerHTML = '<input id="previewVertices" type="checkbox"> Показать вершины';
getElement('weightActions').append(vertexPreview);
const gradientButton = document.createElement('button');
gradientButton.id = 'gradient';
gradientButton.textContent = 'Градиент · Ctrl+W';
getElement('surfaceSelect').parentElement!.append(gradientButton);
getElement('surfaceSelect').parentElement!.after(getElement('clearSelection'));
getElement('clearSelection').textContent = 'Снять выделение';
const gradientStartLabel = document.createElement('label');
gradientStartLabel.hidden = true;
gradientStartLabel.innerHTML = 'Начальный вес<output id="gradientFromValue">0%</output><input id="gradientFrom" type="range" min="0" max="100" value="0">';
weightSettings.append(gradientStartLabel);
const weightMaterial = weightDisplayMaterial();
let heatmapPreference = false;
getElement<HTMLInputElement>('weightHeatmap').checked = false;
getElement<HTMLInputElement>('weightHeatmap').onchange = () => { heatmapPreference = getElement<HTMLInputElement>('weightHeatmap').checked; colors(); };
const stage = getElement('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog('#37393d', 18, 45);
const floor=floorGrid();
scene.add(floor);
let splash: ReturnType<typeof launchCloth> | undefined;
const camera = new THREE.PerspectiveCamera(38, 1, .01, 1000);
camera.position.set(6, 4, 9);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enableZoom = false;
controls.enablePan = false;
controls.mouseButtons = { LEFT: undefined as any, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
controls.zoomToCursor = true;
const updateAxes=orientation(stage,camera,axis=>{
    if (!geometry || dragging || transform.dragging || fitting.shiftLock) return;
    const offset=camera.position.clone().sub(controls.target);
    const distance=offset.length();
    const side=offset.normalize().dot(axis)>.999 ? -1 : 1;
    camera.position.copy(controls.target).addScaledVector(axis,side*distance);
    if(axis.y)camera.position.z+=.0001*distance;
    controls.update();
});
controls.addEventListener('change',updateAxes);
updateAxes();
getElement('hint').textContent = 'Камера: правая кнопка мыши. Предмет: колёсико. Приближение к курсору: Ctrl + колёсико.';

renderer.domElement.addEventListener('wheel', event => {
    controls.enableZoom = event.ctrlKey && !!geometry && !dragging && !transform.dragging;
    if (event.ctrlKey)
        event.preventDefault();
}, { capture: true, passive: false });
scene.add(new THREE.HemisphereLight(0xe2edff, 0x314355, 2));
const light = new THREE.DirectionalLight(0xffffff, 3);
light.position.set(5, 8, 6);
scene.add(light);
const body = new THREE.Group();
scene.add(body);
const fitting = new TryOn(scene);
let fittingBackup: {
    motion: THREE.Vector3;
    yaw: number;
    camera: THREE.Vector3;
    target: THREE.Vector3;
    near: number;
    far: number;
    min: number;
    max: number;
} | null = null;
renderer.domElement.tabIndex = 0;
const transform = new TransformControls(camera, renderer.domElement);
transform.setMode('translate');
transform.setSpace('local');
transform.setSize(.8);
scene.add(transform.getHelper());

transform.getHelper().traverse(node => { if (node instanceof THREE.Mesh || node instanceof THREE.Line)
    node.renderOrder = 4; });
const boneProxy = new THREE.Object3D(), boneMarkers = new THREE.Group();
scene.add(boneMarkers);
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const surfaceGhost = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: 0xff6bac, depthTest: false }));
surfaceGhost.renderOrder = 9;
surfaceGhost.visible = false;
scene.add(surfaceGhost);
let dragPlane: THREE.Plane | null = null, dragPoint: THREE.Vector3 | null = null;
let geometry: GeometryData | null = null, mask: Float32Array = new Float32Array(), mesh: THREE.SkinnedMesh | null = null, helper: THREE.LineSegments | null = null;
let bones: BoneData[] = [], anchor = new THREE.Vector3(), tip = new THREE.Vector3(), center = new THREE.Vector3(), size = new THREE.Vector3(1, 1, 1), motion = new THREE.Vector3();
let projection: WeightProjection | null = null, weightStroke: WeightStroke | null = null, lastDab: {
    x: number;
    y: number;
} | null = null;
let pendingHover: PointerEvent | null = null;
const pendingBrush: PointerEvent[] = [];
const frameTouched = new Set<number>();
let strokeOperation = '';
let surfaceSelection = new Set<number>(), smoothSelected = false;
let selectionDots: THREE.Points | null = null;
const weightGuide = weightChainGuide(stage);
const hoverCanvas = document.createElement('canvas');
hoverCanvas.className = 'weight-hover';
getElement('stage').append(hoverCanvas);
const hoverContext = hoverCanvas.getContext('2d')!;
let gradientDrag: {
    start: {
        x: number;
        y: number;
    };
    end: {
        x: number;
        y: number;
    };
    components: Set<number>;
} | null = null;
let mode: 'gradient' | 'paint' | 'erase' | 'bone' | 'place' | 'anchor' | 'tip' | 'part' | 'check' | 'surface' = 'paint', yaw = 0, running = false, dragging = false, busy = false;
type Selection = number | 'anchor' | 'tip';
let skin: SkinData | null = null, selected: Selection = 'anchor', syncing = false, revision = 0;
let owners: string[] = [], partNames: Record<string, string> = {}, activeChain = '', creating = false, helperEdges: number[] = [];
function activePath() { return chainPaths(bones).find(p => bones[p[0]].name === activeChain) ?? []; }
function chainEndpoints() { const path = activePath(); if (path.length && !creating) {
    anchor.fromArray(bones[path[0]].position);
    tip.fromArray(bones[path[path.length - 1]].position);
} }
let anchorSet = false, tipSet = false, graph: SurfaceGraph | null = null, strokePart: number | null = null, lockedPart: number | null = null;
type EditState = {
    owners: string[];
    partNames: Record<string, string>;
    activeChain: string;
    creating: boolean;
    anchorSet: boolean;
    tipSet: boolean;
    mask: Float32Array;
    bones: BoneData[];
    skin: SkinData | null;
    anchor: number[];
    tip: number[];
    selected: Selection;
    surfaceSelection: number[];
    isolated: boolean;
    pinChange: boolean;
    physics: {
        stiffness: number;
        damping: number;
        rotationLimit?: number;
        solver?: string;
        motionMode?: string;
        accessoryRealism?: boolean;
        clothPreview?: boolean;
        clothPins?: string[];
        clothMaterial?: number[];
        useGravity?: boolean;
        ribbonWind?: boolean;
        ribbonDirection?: string;
        ribbonBones?: Record<string, string>;
        inertia?: number;
        elasticity?: number;
        windInfluence?: number;
        windStrength?: number;
        windSpeed?: number;
        windAngle?: number;
    };
};
let imported: any = null, texture: THREE.Texture | null = null, material: THREE.MeshStandardMaterial | null = null, history: EditState[] = [], projectModified = false;
let luau: LuauState | null = null, api: any = null, physicsBusy = false, needInit = false, physicsPending = 0;

const russianHelp: Record<string, string> = {
    soft: 'Чем выше мягкость, тем свободнее изгибается цепочка.',
    damp: 'Затухание гасит колебания. Большое значение быстрее останавливает раскачивание.',
    inertia: 'Ослабляет реакцию на движение предмета. Это не настройка частоты кадров.',
    elasticity: 'Возвращает цепочку к исходной форме. Большое значение усиливает возврат.',
    motionMode: 'Исходная форма сохраняет заданные направления звеньев. Плавный изгиб передаёт изгиб вдоль цепочки, как у ткани.',
    ribbonWind: 'Добавляет волну выбранной части. Сначала выберите её цепочку костей.',
    ribbonDirection: 'Выбирает направление волны для выбранной части предмета.',
    throughBrush: 'Кисть затрагивает также скрытые поверхности за видимой стороной.',
    brushStrength: 'Сила изменения веса за один мазок.',
    brushHardness: 'Жёсткость края кисти: мягкий край даёт более плавный переход.',
    weight: 'Определяет, насколько сильно вершины следуют за выбранной цепочкой.',
    bendLimit: 'Ограничивает допустимый угол изгиба.',
    fittingShiftLock: 'Переключение клавишей Shift.'
};
for (const [id, text] of Object.entries(russianHelp)) {
    const node = document.getElementById(id);
    if (node)
        node.title = text;
}
function showStatus(text: string, error = false) { getElement('status').textContent = text; getElement('status').classList.toggle('error', error); }
async function action(fn: () => Promise<void>) { if (busy)
    return; busy = true; try {
    await fn();
}
catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    showStatus(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''), true);
}
finally {
    busy = false;
} }
function settings() { return { ...captureMotionSettings(), ...(cloth.checked ? { clothPreview: true } : {}), ...(clothPins ? {clothPins:[...clothPins]} : {}), ...(clothMaterial ? {clothMaterial:[...clothMaterial]} : {}), ...(!realism.disabled && realism.checked ? { accessoryRealism: true } : {}), solver: getElement<HTMLSelectElement>('physicsSolver').value, stiffness: 1 - Number(getElement<HTMLInputElement>('soft').value) / 100, damping: Number(getElement<HTMLInputElement>('damp').value) / 100, rotationLimit: Number(getElement<HTMLInputElement>('bendLimit').value), ...Object.fromEntries(motionFields.map(([id, , min, max, , fallback]) => { const n = Number(getElement<HTMLInputElement>(id).value); return [id, Number.isFinite(n) ? THREE.MathUtils.clamp(n, min, id === 'elasticity' && getElement<HTMLSelectElement>('physicsSolver').value === 'v2-sync' ? 12 : max) : fallback]; })) } as {
    accessoryRealism?: boolean;
    clothPreview?: boolean;
    clothPins?: string[];
    clothMaterial?: number[];
    motionMode: string;
    useGravity: boolean;
    ribbonWind: boolean;
    ribbonDirection: string;
    ribbonBones?: Record<string, string>;
    solver: string;
    stiffness: number;
    damping: number;
    rotationLimit: number;
    inertia: number;
    elasticity: number;
    windInfluence: number;
    windStrength: number;
    windSpeed: number;
    windAngle: number;
}; }
function worldOrientation() { const m = new THREE.Matrix4().makeRotationFromQuaternion(mesh!.getWorldQuaternion(new THREE.Quaternion())).elements; return [m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10]].join(','); }
let lockYaw = 0, lockPitch = .25, lockDistance = 12;
function setFittingLock(value: boolean) {
    fitting.shiftLock = value;
    controls.enabled = !value;
    renderer.domElement.style.cursor = value ? 'crosshair' : '';
    getElement('fittingShiftLock').classList.toggle('active', value);
    getElement('fittingShiftLock').setAttribute('aria-pressed', String(value));
    if (!value && document.pointerLockElement === renderer.domElement)
        document.exitPointerLock();
}
async function toggleFittingLock() {
    if (!fitting.enabled)
        return;
    if (fitting.shiftLock) {
        setFittingLock(false);
        return;
    }
    const offset = camera.position.clone().sub(controls.target);
    lockDistance = THREE.MathUtils.clamp(offset.length(), 3, 30);
    lockYaw = Math.atan2(offset.x, offset.z);
    lockPitch = Math.asin(THREE.MathUtils.clamp(offset.y / Math.max(offset.length(), .01), -.8, .8));
    renderer.domElement.focus();

    setFittingLock(true);
    try {
        const request = renderer.domElement.requestPointerLock();
        request?.catch(() => { });
    }
    catch { }
}
function endFitting() {
    if (!fitting.enabled)
        return;
    setFittingLock(false);
    fitting.show(false);
    getElement<HTMLInputElement>('tryOn').checked = false;
    getElement('fittingOptions').hidden = true;
    if (fittingBackup) {
        motion.copy(fittingBackup.motion);
        yaw = fittingBackup.yaw;
        camera.position.copy(fittingBackup.camera);
        controls.target.copy(fittingBackup.target);
        camera.near = fittingBackup.near;
        camera.far = fittingBackup.far;
        controls.minDistance = fittingBackup.min;
        controls.maxDistance = fittingBackup.max;
        camera.updateProjectionMatrix();
    }
    body.position.copy(center).add(motion);
    body.rotation.set(0, yaw, 0);
    body.scale.set(1, 1, 1);
    fittingBackup = null;
}
function startFitting() {
    if (fitting.enabled)
        return;
    finishPointerStroke();
    fittingBackup = { motion: motion.clone(), yaw, camera: camera.position.clone(), target: controls.target.clone(), near: camera.near, far: camera.far, min: controls.minDistance, max: controls.maxDistance };
    fitting.reset();
    fitting.show(true);
    getElement('fittingOptions').hidden = false;
    controls.target.set(0, 3, 0);
    if (cloth.checked) camera.position.set(5.2, 4, 8.8);
    else camera.position.set(8, 6, 12);
    camera.near = .01;
    camera.far = 1000;
    controls.minDistance = 2;
    controls.maxDistance = 40;
    camera.updateProjectionMatrix();
    updateFitting(0);
    needInit = true;
}
function updateFitting(dt: number) {
    const last = fitting.position.clone().setY(fitting.height);
    const look = camera.position.clone().sub(controls.target);
    fitting.update(running ? dt : 0, fitting.shiftLock ? lockYaw : Math.atan2(look.x, look.z));
    const delta = fitting.position.clone().setY(fitting.height).sub(last);
    camera.position.add(delta);
    controls.target.add(delta);
    if (fitting.shiftLock) {
        controls.target.copy(fitting.position).setY(fitting.height + 3).add(new THREE.Vector3(Math.cos(lockYaw), 0, -Math.sin(lockYaw)).multiplyScalar(1.3));
        camera.position.copy(controls.target).add(new THREE.Vector3(Math.sin(lockYaw) * Math.cos(lockPitch), Math.sin(lockPitch), Math.cos(lockYaw) * Math.cos(lockPitch)).multiplyScalar(lockDistance));
        camera.lookAt(controls.target);
    }
    const category = imported?.catalogType ?? imported?.savedProject?.catalogType;
    const slot = ['hat', 'hair', 'face', 'back', 'front', 'waist', 'neck', 'shoulder'].includes(category) ? category : category === 'face_accessory' ? 'face' : 'hat';
    const attachments = Array.isArray(imported?.attachments) ? imported.attachments : [];

    const world = fitting.mount(slot, attachments).multiply(new THREE.Matrix4().makeTranslation(center.x, center.y, center.z));
    world.decompose(body.position, body.quaternion, body.scale);
    yaw = fitting.yaw;
}
function snapshot(pinChange=false) { projectModified = true; history.push({ pinChange, physics: settings(), surfaceSelection: [...surfaceSelection], isolated: getElement<HTMLInputElement>('isolateWeights').checked, owners: [...owners], partNames: { ...partNames }, activeChain, creating, anchorSet, tipSet, mask: mask.slice(), bones: copyBones(bones), skin: skin ? { skinIndices: [...skin.skinIndices], skinWeights: [...skin.skinWeights] } : null, anchor: anchor.toArray(), tip: tip.toArray(), selected }); if (history.length > 20)
    history.shift();
    view?.history(history.length); }
function confirmProjectReplacement() {

    const hasWork = geometry && (projectModified || bones.length > 0 || anchorSet || tipSet || mask.some(value => value > 0));
    return !hasWork || window.confirm('В текущем предмете есть изменения: кости, веса или настройки.\nЗагрузить другой предмет и потерять текущую работу?\n\nНажмите «Отмена», чтобы остаться и сначала сохранить предмет.');
}
function stop() { previewBinding(false); endFitting(); revision++; running = false; physicsPending = 0; getElement('simulate').textContent = 'Включить симуляцию'; getElement('simulate').classList.remove('active'); if (mesh && bones.length) {
    rebindRest(mesh, bones);
    needInit = true;
} syncSelection(); updateMarkers(); }
function clearMesh() { previewMesh = null; revision++; transform.detach(); boneProxy.removeFromParent(); if (selectionDots) {
    selectionDots.geometry.dispose();
    (selectionDots.material as THREE.Material).dispose();
    selectionDots.removeFromParent();
    selectionDots = null;
} if (mesh) {
    body.remove(mesh);
    mesh.geometry.dispose();
    mesh.skeleton.dispose();
    mesh = null;
} if (helper) {
    scene.remove(helper);
    (helper.geometry).dispose();
    (helper.material as THREE.Material).dispose();
    helper = null;
} }
function project() { if (!geometry)
    throw new Error('Для этого действия нужно открыть аксессуар.'); return { version: 1, itemType: imported?.itemType, name: imported?.name, sourceHash: imported?.sourceHash, editor: { through: getElement<HTMLInputElement>('throughBrush').checked, radius: Number(getElement<HTMLInputElement>('radius').value), strength: Number(getElement<HTMLInputElement>('brushStrength').value), hardness: Number(getElement<HTMLInputElement>('brushHardness').value), target: Number(getElement<HTMLInputElement>('weight').value), gradientFrom: Number(getElement<HTMLInputElement>('gradientFrom').value), surfaceSelection: [...surfaceSelection], isolated: getElement<HTMLInputElement>('isolateWeights').checked }, texture: imported?.texture, appearance: imported?.appearance, attachments: imported?.attachments, catalogType: imported?.catalogType, geometry, bones: copyBones(bones), owners: projectOwners(bones, skin, owners), partNames: { ...partNames }, activeChain, anchorSet, tipSet, skinIndices: skin?.skinIndices ?? [], skinWeights: skin?.skinWeights ?? [], mask: Array.from(mask), anchor: anchor.toArray(), tip: tip.toArray(), settings: settings(), meshAssetId: getElement<HTMLInputElement>('assetId').value.trim() }; }

function colors() {
    if (!mesh || !geometry || !graph)
        return;
    const inWeights = ['paint', 'erase', 'part', 'gradient'].includes(mode) && !running;
    const heatmap = getElement<HTMLInputElement>('weightHeatmap').checked && inWeights;
    weightView.hidden = !inWeights;
    getElement('weightLegend').hidden = !heatmap;
    const side = getElement<HTMLInputElement>('throughBrush').checked && inWeights ? THREE.DoubleSide : material!.side;
    if (weightMaterial.side !== side) {
        weightMaterial.side = side;
        weightMaterial.needsUpdate = true;
    }
    mesh.material = heatmap ? weightMaterial : material!;
    if (selectionDots)
        selectionDots.visible = inWeights && surfaceSelection.size > 0;
    const overview = getElement<HTMLInputElement>('allWeightOverview').checked;
    const values = (mesh.geometry.getAttribute('paintWeight')?.array as Float32Array) ?? new Float32Array(mask.length), foreign = (mesh.geometry.getAttribute('paintForeign')?.array as Float32Array) ?? new Float32Array(mask.length), selection = (mesh.geometry.getAttribute('paintSelection')?.array as Float32Array) ?? new Float32Array(mask.length);
    for (let i = 0; i < mask.length; i++) {
        const other = !!owners[i] && !!activeChain && owners[i] !== activeChain;
        values[i] = other && !overview ? 0 : mask[i];
        foreign[i] = other && !overview ? 1 : 0;
        selection[i] = surfaceSelection.has(graph.components[graph.nodes[i]]) ? 1 : 0;
    }
    for (const [name, valuesArray] of [['paintWeight', values], ['paintForeign', foreign], ['paintSelection', selection]] as const) {
        const attribute = mesh.geometry.getAttribute(name);
        if (attribute)
            attribute.needsUpdate = true;
        else
            mesh.geometry.setAttribute(name, new THREE.BufferAttribute(valuesArray, 1));
    }
    if (!mesh.geometry.getAttribute('color'))
        mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(mask.length * 3).fill(1), 3));
}
function applyIsolation() {
    if (!mesh || !geometry || !graph)
        return;
    const isolated = getElement<HTMLInputElement>('isolateWeights').checked && surfaceSelection.size > 0;
    mesh.geometry.setIndex(isolated ? geometry.indices.filter((_, i) => surfaceSelection.has(graph!.components[graph!.nodes[geometry!.indices[Math.floor(i / 3) * 3]]])) : geometry.indices);
    if (selectionDots) {
        selectionDots.geometry.dispose();
        (selectionDots.material as THREE.Material).dispose();
        selectionDots.removeFromParent();
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', mesh.geometry.getAttribute('position'));
    sg.setIndex(Array.from({ length: mask.length }, (_, i) => i).filter(i => surfaceSelection.has(graph!.components[graph!.nodes[i]])));
    selectionDots = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb9e4ff, size: 3, sizeAttenuation: false, depthTest: true }));
    mesh.add(selectionDots);
    getElement('selectionCount').textContent = 'Выделено: ' + surfaceSelection.size;
    updateWorkspace();
    colors();
}
function rebuild() {
    syncCloth();
    showCapeStrength();
    if (!geometry)
        return;
    clearMesh();
    const chain = bones.length ? bones : createChain(new THREE.Vector3(0, .3, 0), new THREE.Vector3(0, -.3, 0));
    const binding = bones.length ? skin! : { skinIndices: Array(mask.length * 4).fill(0), skinWeights: Array.from({ length: mask.length * 4 }, (_, i) => i % 4 === 0 ? 1 : 0) };
    mesh = makeSkinned(geometry, chain, binding, material!);
    mesh.position.copy(center).negate();
    body.add(mesh);
    body.position.copy(center).add(motion);
    body.rotation.y = yaw;
    applyIsolation();
    colors();
    helperEdges = bones.flatMap((b, i) => b.parent > 0 ? [i] : []);
    if (bones.length) {
        helper = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(helperEdges.length * 6), 3)).setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(helperEdges.length*6),3)), new THREE.LineBasicMaterial({vertexColors:true,depthTest:false}));
        helper.renderOrder = 4;
        helper.frustumCulled = false;
        scene.add(helper);
    }
    for (const id of ['simulate', 'saveMesh', 'export'])
        getElement<HTMLButtonElement>(id).disabled = !bones.length || !!geometry.rigged;
    needInit = true;
    syncSelection();
}
function getSelectedRestPosition() { return typeof selected === 'number' ? new THREE.Vector3().fromArray(bones[selected].position) : (selected === 'anchor' ? anchor : tip).clone(); }
function syncSelection() {
    updateWorkspace();
    syncing = true;
    const select = getElement<HTMLSelectElement>('boneSelect');
    if (typeof selected === 'number' && bones[selected]) {
        const path = chainPaths(bones).find(p => p.includes(selected as number));
        if (path)
            activeChain = bones[path[0]].name;
    }
    if (!activePath().length && bones.length)
        activeChain = bones[chainPaths(bones)[0][0]].name;
    chainEndpoints();
    const path = activePath(), partSelect = getElement<HTMLSelectElement>('chainSelect');
    weightGuide.select(creating ? [] : path);
    partSelect.replaceChildren(...chainPaths(bones).map((p, i) => new Option(partNames[bones[p[0]].name] ?? `Часть ${i + 1}`, bones[p[0]].name)));
    if (!bones.length || creating)
        partSelect.add(new Option('Новая часть', ''));
    partSelect.value = creating ? '' : activeChain;
    view?.chains(chainPaths(bones).map(chain=>chain.length));
    getElement<HTMLInputElement>('chainName').value = creating ? '' : partNames[activeChain] ?? '';
    select.replaceChildren(...(!creating && path.length ? path.map((i, k) => new Option(k === 0 ? 'Крепление' : k === path.length - 1 ? 'Конец' : `Точка ${k + 1}`, String(i))) : [new Option('Крепление', 'anchor'), new Option('Конец', 'tip')]));
    if (bones.length && !creating && typeof selected !== 'number')
        selected = selected === 'anchor' ? path[0] : path[path.length - 1];
    if ((!bones.length || creating) && typeof selected === 'number')
        selected = 'anchor';
    if (typeof selected === 'number' && !path.includes(selected))
        selected = path[0];
    getElement<HTMLInputElement>('segments').value = String(path.length ? path.length - 1 : 1);
    getElement<HTMLButtonElement>('deleteBone').disabled = mode !== 'bone' || typeof selected !== 'number' || !bones.length || !!geometry?.rigged;
    select.value = String(selected);
    refreshRibbonControls();
    const p = getSelectedRestPosition();
    for (const [i, axis] of ['X', 'Y', 'Z'].entries())
        getElement<HTMLInputElement>('bone' + axis).value = String(Number(p.getComponent(i).toFixed(5)));
    const hasSelectedPoint = typeof selected === 'number' ? !!bones[selected] : selected === 'anchor' ? anchorSet : tipSet;
    if (mesh && hasSelectedPoint && !running && (mode === 'bone' || mode === 'place') && !geometry?.rigged) {
        mesh.add(boneProxy);
        boneProxy.position.copy(p);
        boneProxy.quaternion.identity();
        transform.attach(boneProxy);
        transform.enabled = true;
    }
    else {
        transform.detach();
        transform.enabled = false;
        transform.axis = null;
    }
    for (const marker of [...boneMarkers.children]) {
        boneMarkers.remove(marker);
        (marker as THREE.Mesh).geometry.dispose();
        ((marker as THREE.Mesh).material as THREE.Material).dispose();
    }
    const points: (number | string)[] = bones.slice(1).map((_, i) => i + 1);
    if (!bones.length || creating)
        points.push('anchor', 'tip');
    if(helper){
        const edgeColors=helper.geometry.getAttribute('color') as THREE.BufferAttribute;
        const tint=new THREE.Color();
        helperEdges.forEach((index,k)=>{
            tint.set(path.includes(index)?0xffb066:0xb1bdc9);
            for(const v of [k*2,k*2+1])edgeColors.setXYZ(v,tint.r,tint.g,tint.b);
        });
        edgeColors.needsUpdate=true;
    }
    for (const value of points) {
        if (typeof value === 'string' && !((value === 'anchor' && anchorSet) || (value === 'tip' && tipSet)))
            continue;
        const marker = new THREE.Mesh(new THREE.SphereGeometry(Math.max(size.length() * .012, .015), 16, 10), new THREE.MeshBasicMaterial({ color: String(value) === String(selected) ? 0xffefd2 : typeof value === 'number' && !path.includes(value) ? 0xa4b0bc : 0xffac59, depthTest: false }));
        marker.userData.selection = value;
        marker.renderOrder = 5;
        boneMarkers.add(marker);
    }
    const showBones = !!geometry && !running && ['bone', 'place', 'anchor', 'tip', 'surface'].includes(mode);
    boneMarkers.visible = showBones;
    if (helper)
        helper.visible = showBones;
    syncing = false;
    colors();
}
function setPosition(position: THREE.Vector3, remember = true) {
    if (!geometry || geometry.rigged)
        return;
    try {
        const next = typeof selected === 'number' ? moveRestBone(bones, selected, position) : null;
        if (!position.toArray().every(n => Number.isFinite(n) && Math.abs(n) < 10000))
            throw new Error('Координаты должны быть конечными числами в допустимом диапазоне.');
        if (remember) {
            stop();
            snapshot();
        }
        else
            revision++;
        if (next) {
            bones = next;
            syncCloth();
            chainEndpoints();
            rebindRest(mesh!, bones);
            needInit = true;
        }
        else {
            (selected === 'anchor' ? anchor : tip).copy(position);
            if (selected === 'anchor')
                anchorSet = true;
            else
                tipSet = true;
        }

        boneProxy.position.copy(getSelectedRestPosition());
        for (const [i, axis] of ['X', 'Y', 'Z'].entries())
            getElement<HTMLInputElement>('bone' + axis).value = String(Number(position.getComponent(i).toFixed(5)));
        showStatus('Исходная поза обновлена; назначенные веса сохранены.');
    }
    catch (error) {
        boneProxy.position.copy(getSelectedRestPosition());
        showStatus((error as Error).message, true);
    }
}
transform.addEventListener('dragging-changed', event => { controls.enabled = !event.value; if (event.value) {
    stop();
    snapshot();
}
else
    syncSelection(); });
transform.addEventListener('objectChange', () => { if (!syncing && !running)
    setPosition(boneProxy.position.clone(), false); });
function updateMarkers() {
    mesh?.updateWorldMatrix(true, true);
    if (helper && mesh) {
        const positions = helper.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (const [k, i] of helperEdges.entries()) {
            const a = mesh.skeleton.bones[bones[i].parent].getWorldPosition(new THREE.Vector3()), b = mesh.skeleton.bones[i].getWorldPosition(new THREE.Vector3());
            positions.setXYZ(k * 2, a.x, a.y, a.z);
            positions.setXYZ(k * 2 + 1, b.x, b.y, b.z);
        }
        positions.needsUpdate = true;
    }
    for (const marker of boneMarkers.children) {
        const value = marker.userData.selection;
        if (typeof value === 'number' && mesh)
            mesh.skeleton.bones[value].getWorldPosition(marker.position);
        else if (mesh)
            marker.position.copy(mesh.localToWorld((value === 'anchor' ? anchor : tip).clone()));
    }
}
function makeFittingTitle(name: string) {
    const title = name.trim();
    const wrapped = /^Accessory\s*\((.+)\)$/i.exec(title);
    if (!wrapped)
        return title;
    const inner = wrapped[1].trim();
    return inner.replace(/Accessory$/i, '').trim() || inner;
}
async function load(result: any) {
    projectModified = false;
    clothMaterial=undefined;
    clothPins=undefined;
    cloth.checked = false;
    clothPanel = null;
    getElement<HTMLInputElement>('bendLimit').value = '180';
    getElement('bendLimitValue').textContent = '180°';
    endFitting();
    restoreMotionSettings(result.savedProject?.settings);
    getElement<HTMLSelectElement>('physicsSolver').value = result.savedProject ? (result.savedProject.settings?.solver === 'v2-sync' ? 'v2-sync' : 'v1-sync') : 'v1-sync';
    syncRealismControl(result, result.savedProject?.settings?.accessoryRealism);
    getElement<HTMLInputElement>('elasticity').max = getElement<HTMLSelectElement>('physicsSolver').value === 'v2-sync' ? '12' : '1';
    getElement('solverNote').hidden = getElement<HTMLSelectElement>('physicsSolver').value !== 'v2-sync';
    for (const [id, , , , , value] of motionFields)
        getElement<HTMLInputElement>(id).value = String(result.savedProject?.settings?.[id] ?? value);
    getElement<HTMLInputElement>('softWind').checked = Number(getElement<HTMLInputElement>('windInfluence').value) > 0;
    showWorkspace(false);
    stop();
    clearMesh();
    geometry = null;
    bones = [];
    owners = [];
    partNames = {};
    activeChain = '';
    creating = false;
    skin = null;
    selected = 'anchor';
    history = [];
    view?.history(0);
    anchorSet = false;
    tipSet = false;
    graph = null;
    lockedPart = null;
    strokePart = null;
    mode = 'paint';
    heatmapPreference = false;
    getElement<HTMLInputElement>('weightHeatmap').checked = false;
    getElement<HTMLInputElement>('throughBrush').checked = false;
    surfaceSelection.clear();
    projection = null;
    getElement<HTMLInputElement>('isolateWeights').checked = false;
    for (const [id, n] of [['radius', 28], ['brushStrength', 100], ['brushHardness', 65], ['weight', 100], ['gradientFrom', 0]] as const)
        getElement<HTMLInputElement>(id).value = String(n);
    getElement<HTMLInputElement>('allWeightOverview').checked = false;
    imported = result;
    texture?.dispose();
    texture = null;
    material?.dispose();
    getElement('label').textContent = makeFittingTitle(result.name);
    getElement('partHint').textContent = 'Кисть работает в пределах части, на которой начат мазок.';
    getElement<HTMLInputElement>('segments').value = '1';
    getElement<HTMLSelectElement>('preset').value = result.itemType === 'hair' ? 'hair' : 'pendant';
    getElement<HTMLSelectElement>('preset').dispatchEvent(new Event('change'));
    getElement('empty').style.display = 'none';
    boneMarkers.visible = false;
    getElement<HTMLInputElement>('assetId').value = '';
    if (!result.geometry) {
        showStatus(result.warnings.join(' '), true);
        getElement('empty').style.display = 'grid';
        getElement('empty').querySelector('h1')!.textContent = 'Нужен файл геометрии';
        getElement('empty').querySelector('p')!.textContent = 'Меш не удалось загрузить. Выберите его .mesh вручную.';
        getElement('demo').textContent = 'Выбрать .mesh';
        getElement('sampleCloth').hidden=true;
        getElement('sampleCape').hidden=true;
        return;
    }
    geometry = result.geometry;
    showWorkspace(true);
    graph = surfaceGraph(geometry!);
    projection = new WeightProjection(geometry!);
    mask = new Float32Array(geometry!.positions.length / 3);
    owners = Array(mask.length).fill('');
    yaw = 0;
    motion.set(0, 0, 0);
    if (result.texture) {
        texture = await new THREE.TextureLoader().loadAsync(result.texture);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false;
    }

    material = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texture, roughness: .65, metalness: .04, side: result.appearance?.doubleSided ? THREE.DoubleSide : THREE.FrontSide, vertexColors: true });
    if(result.appearance?.practiceFabric===true && !texture)material.color.set(0x9098a1);
    const bounds = new THREE.Box3().setFromArray(geometry!.positions);
    bounds.getCenter(center);
    bounds.getSize(size);
    anchor.set(center.x, bounds.max.y, center.z);
    tip.set(center.x, bounds.min.y, center.z);
    const extent = Math.max(size.x, size.y, size.z, .3);
    floor.position.copy(center);
    floor.position.y=bounds.min.y-extent*.055;
    floor.scale.setScalar(extent/8);
    view?.stats(geometry!.positions.length/3,geometry!.indices.length/3);
    camera.position.copy(center).add(new THREE.Vector3(1.4, .5, 2.4).normalize().multiplyScalar(frameDistance()));
    controls.target.copy(center);
    camera.near = extent / 1000;
    camera.far = extent * 100;
    camera.updateProjectionMatrix();
    controls.minDistance = Math.max(camera.near * 3, extent * .01);
    controls.maxDistance = extent * 20;
    rebuild();
    setMode('paint');
    showStatus(result.geometry.rigged ? 'Этот меш уже имеет риг: пока доступен только осмотр.' : result.warnings?.join(' ') || 'Выдели кистью гибкую часть. Затем укажи крепление и конец.');
    if (result.savedProject) {
        const saved = result.savedProject;
        anchorSet = saved.anchorSet ?? saved.bones.length > 0;
        tipSet = saved.tipSet ?? saved.bones.length > 0;
        mask = new Float32Array(saved.mask);
        anchor.fromArray(saved.anchor);
        tip.fromArray(saved.tip);
        bones = copyBones(saved.bones);
        getElement<HTMLInputElement>('segments').value = String(bones.length ? bones.length - 2 : 1);
        skin = bones.length ? { skinIndices: [...saved.skinIndices], skinWeights: [...saved.skinWeights] } : null;
        partNames = { ...saved.partNames };
        activeChain = saved.activeChain ?? (bones[1]?.name ?? '');
        owners = saved.owners ? [...saved.owners] : (skin ? resolveSkinParts(bones, skin).primary : Array(mask.length).fill(''));
        getElement<HTMLInputElement>('soft').value = String(Math.round((1 - saved.settings.stiffness) * 100));
        getElement<HTMLInputElement>('damp').value = String(Math.round(saved.settings.damping * 100));
        getElement<HTMLInputElement>('bendLimit').value = String(saved.settings.rotationLimit ?? 180);
        getElement('bendLimitValue').textContent = getElement<HTMLInputElement>('bendLimit').value + '°';
        getElement('softValue').textContent = getElement<HTMLInputElement>('soft').value + '%';
        getElement('dampValue').textContent = getElement<HTMLInputElement>('damp').value + '%';
        getElement<HTMLInputElement>('assetId').value = saved.meshAssetId || '';
        clothMaterial=materialValues(saved.settings?.clothMaterial);
        clothPins=Array.isArray(saved.settings?.clothPins) ? [...saved.settings.clothPins] : undefined;
        cloth.checked = saved.settings?.clothPreview === true;
        rebuild();
        updateMarkers();
        showStatus('Проект восстановлен. Можно продолжить редактирование.');
    }
    smoothSelected = false;
    refreshBrushControls();
    const editor = result.savedProject?.editor;
    if (editor) {
        for (const [id, key, min, max] of [['radius', 'radius', 8, 90], ['brushStrength', 'strength', 0, 100], ['brushHardness', 'hardness', 0, 100], ['weight', 'target', 0, 100], ['gradientFrom', 'gradientFrom', 0, 100]] as const) {
            const n = editor[key];
            if (typeof n === 'number' && Number.isFinite(n))
                getElement<HTMLInputElement>(id).value = String(THREE.MathUtils.clamp(n, min, max));
        }
        getElement<HTMLInputElement>('throughBrush').checked = editor.through === true;
        surfaceSelection = new Set((Array.isArray(editor.surfaceSelection) ? editor.surfaceSelection : []).filter((n: unknown) => Number.isInteger(n) && graph!.components.includes(n as number)));
        getElement<HTMLInputElement>('isolateWeights').checked = editor.isolated === true;
        applyIsolation();
    }
    getElement('weightValue').textContent = getElement<HTMLInputElement>('weight').value + '%';
    getElement('gradientFromValue').textContent = getElement<HTMLInputElement>('gradientFrom').value + '%';
    if (result.geometry.rigged)
        getElement<HTMLButtonElement>('simulate').disabled = true;
    updateWorkspace();
}

function capeContactFrame() {
    if (!mesh || !fitting.enabled || isHairItem() ||
        !imported?.attachments?.some((a: {name?:string}) => a?.name === 'BodyBackAttachment')) return;
    const {bounds, fromMesh} = fitting.hairTorso(mesh);
    const m = fromMesh.invert().elements;
    return [m[12],m[13],m[14],m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10],
        ...bounds.getSize(new THREE.Vector3()).multiplyScalar(.5).toArray()].join(',');
}
async function ensureSimulation() {
    if (!luau) {
        luau = await LuauState.createAsync();
        const entry = luau.loadstring(source, 'trusted-smartbone', true);
        api = (await entry())[0];
    }
    if (cloth.checked && mesh) {
        if (needInit || !clothPanel) {
            const initRevision = revision;
            mesh.updateWorldMatrix(true, false);
            const panel = await ClothPanel.create(luau, clothSource, bones, mesh.matrixWorld, clothContact(), clothPins, clothMaterial);
            if (revision === initRevision && cloth.checked) {
                previewBinding(true);
                clothPanel = panel;
                needInit = false;
            }
        }
        return;
    }
    if (needInit) {
        const initRevision = revision, s = settings(), position = mesh!.getWorldPosition(new THREE.Vector3());
        const contact = s.accessoryRealism && s.motionMode === 'cape' ? capeContactFrame() : undefined;
        await api.get('initialize')(bones.flatMap(b => b.position).join(','), bones.map(b => b.parent).join(','), bones.flatMap(b => b.rotation).join(','), s.stiffness, s.damping, Math.max(size.x, .001), Math.max(size.y, .001), Math.max(size.z, .001), position.x, position.y, position.z, yaw, s.rotationLimit, worldOrientation(), s.solver, s.accessoryRealism === true, contact);
        needInit = initRevision !== revision;
    }
    const s = settings();
    await api.get('configure')(s.inertia, s.elasticity, s.windInfluence, s.windStrength, s.windSpeed, s.windAngle, s.stiffness, s.damping, s.rotationLimit, getElement<HTMLInputElement>('ribbonWind').checked, getElement<HTMLSelectElement>('ribbonDirection').value, s.motionMode === 'cape', s.useGravity, ribbonBones === null ? '' : bones.map((b, i) => ribbonBones![b.name] ? `${i + 1}:${ribbonBones![b.name]}` : '').filter(Boolean).join(','), ribbonBones !== null);
}
function updatePointerRay(event: PointerEvent) { const bounds = renderer.domElement.getBoundingClientRect(); pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1); ray.setFromCamera(pointer, camera); }
function pickMeshSurface(event: PointerEvent) { mesh?.updateWorldMatrix(true, true); camera.updateMatrixWorld(); updatePointerRay(event); return mesh ? ray.intersectObject(mesh, false)[0] : undefined; }
function projectVerticesToScreen() {
    if (!mesh || !geometry || !projection || !graph)
        return null;
    mesh.updateWorldMatrix(true, true);
    camera.updateMatrixWorld();
    const b = renderer.domElement.getBoundingClientRect();
    projection.update(mesh, camera, b.width, b.height, getElement<HTMLInputElement>('throughBrush').checked, getElement<HTMLInputElement>('isolateWeights').checked && surfaceSelection.size ? surfaceSelection : undefined, graph, true);
    return { cache: projection, bounds: b };
}
function findBrushCandidates(event: PointerEvent, from = lastDab) {
    const p = projectVerticesToScreen();
    if (!p)
        return new Map<number, number>();
    const x = event.clientX - p.bounds.left, y = event.clientY - p.bounds.top, r = Number(getElement<HTMLInputElement>('radius').value), hardness = Number(getElement<HTMLInputElement>('brushHardness').value) / 100;
    const result = p.cache.querySegment(from?.x ?? x, from?.y ?? y, x, y, r, hardness);
    for (const [i] of result)
        if ((surfaceSelection.size && !surfaceSelection.has(graph!.components[graph!.nodes[i]])) || (owners[i] && owners[i] !== activeChain))
            result.delete(i);
    return result;
}
function updateSkin(touched: Set<number>, paintStrengthOnly = true) {
    if (!mesh)
        return;
    if (bones.length) {
        skin = skinForBones(geometry!, mask, bones, skin ?? undefined, touched, owners, paintStrengthOnly);
        for (const [name, values] of [['skinIndex', skin.skinIndices], ['skinWeight', skin.skinWeights]] as const) {
            const attribute = mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
            for (const i of touched)
                attribute.setXYZW(i, values[i * 4], values[i * 4 + 1], values[i * 4 + 2], values[i * 4 + 3]);
            attribute.needsUpdate = true;
        }
    }
    colors();
}
function brush(event: PointerEvent, defer = false) {
    if (!geometry || !mesh || !graph || geometry.rigged)
        return;
    const op = event.shiftKey || smoothSelected ? 'smooth' : mode === 'erase' ? 'erase' : 'set';
    if (!weightStroke || strokeOperation !== op) {
        weightStroke = new WeightStroke(mask, owners, activeChain, graph, op, Number(getElement<HTMLInputElement>('weight').value) / 100, Number(getElement<HTMLInputElement>('brushStrength').value) / 100);
        strokeOperation = op;
        lastDab = null;
    }
    const changes = weightStroke.apply(findBrushCandidates(event));
    const touched = new Set<number>();
    for (const [i, w] of changes)
        if (Math.abs(mask[i] - w) > 1e-8) {
            mask[i] = w;
            owners[i] = w > 0 ? (owners[i] || activeChain) : '';
            touched.add(i);
        }
    const b = renderer.domElement.getBoundingClientRect();
    lastDab = { x: event.clientX - b.left, y: event.clientY - b.top };
    if (touched.size) {
        if (defer)
            for (const i of touched)
                frameTouched.add(i);
        else
            updateSkin(touched);
    }
}
function applyPendingBrushEvents() { const queued = pendingBrush.splice(0); for (const event of queued)
    brush(event, true); if (frameTouched.size) {
    updateSkin(frameTouched);
    frameTouched.clear();
} }
function beginGradient(event: PointerEvent) {
    if (!geometry || !mesh || !graph)
        return;
    const b = renderer.domElement.getBoundingClientRect(), x = event.clientX - b.left, y = event.clientY - b.top;
    const components = new Set(surfaceSelection);
    if (!components.size) {


        let hit = pickMeshSurface(event);
        const probe = new THREE.Vector2();
        const sample = new THREE.Raycaster();
        for (const dx of [.1,.9]) for (const dy of [.1,.9]) {
            probe.set((Math.floor(x)+dx)/b.width*2-1, 1-(Math.floor(y)+dy)/b.height*2);
            sample.setFromCamera(probe,camera);
            const layer = sample.intersectObject(mesh,false)[0];
            if (layer && (!hit || layer.distance < hit.distance)) hit = layer;
        }
        if (hit?.faceIndex != null)
            components.add(graph.components[graph.nodes[mesh.geometry.index!.getX(hit.faceIndex * 3)]]);
    }
    if (!components.size) {
        showStatus('Выделите поверхность для градиента.', true);
        return;
    }
    gradientDrag = { start: { x, y }, end: { x, y }, components };
    dragging = true;
    controls.enabled = false;
    renderer.domElement.setPointerCapture(event.pointerId);
}
function previewGradient(event: PointerEvent) {
    if (!gradientDrag)
        return;
    const b = renderer.domElement.getBoundingClientRect();
    gradientDrag.end = { x: event.clientX - b.left, y: event.clientY - b.top };
    hoverCanvas.width = Math.round(b.width);
    hoverCanvas.height = Math.round(b.height);
    const { start, end } = gradientDrag;
    hoverContext.strokeStyle = '#e7edf4';
    hoverContext.lineWidth = 2;
    hoverContext.beginPath();
    hoverContext.moveTo(start.x, start.y);
    hoverContext.lineTo(end.x, end.y);
    hoverContext.stroke();
    for (const [p, c] of [[start, '#80beff'], [end, '#ffd465']] as const) {
        hoverContext.fillStyle = c;
        hoverContext.beginPath();
        hoverContext.arc(p.x, p.y, 5, 0, Math.PI * 2);
        hoverContext.fill();
    }
    hoverContext.fillStyle = '#ffffff';
    hoverContext.font = '12px Segoe UI';
    hoverContext.fillText(getElement<HTMLInputElement>('gradientFrom').value + '% → ' + getElement<HTMLInputElement>('weight').value + '%', end.x + 10, end.y - 10);
}
function endGradient(event: PointerEvent) {
    if (!gradientDrag || !geometry || !graph)
        return;
    previewGradient(event);
    const p = projectVerticesToScreen();
    if (!p)
        return;
    const points: Array<[
        number,
        {
            x: number;
            y: number;
        }
    ]> = [];
    for (let i = 0; i < mask.length; i++)
        if (gradientDrag.components.has(graph.components[graph.nodes[i]])) {
            const point = p.cache.point(i);
            if (point)
                points.push([i, point]);
        }
    const changes = linearGradient(gradientDrag.start, gradientDrag.end, points, mask, owners, activeChain, Number(getElement<HTMLInputElement>('gradientFrom').value) / 100, Number(getElement<HTMLInputElement>('weight').value) / 100, Number(getElement<HTMLInputElement>('brushStrength').value) / 100);
    if (!changes.size) {
        showStatus('Градиент: нет доступных вершин или слишком короткая линия.', true);
        return;
    }
    snapshot();
    const touched = new Set<number>();
    for (const [i, w] of changes) {
        mask[i] = w;
        owners[i] = w > 0 ? (owners[i] || activeChain) : '';
        touched.add(i);
    }
    updateSkin(touched);
    showStatus('Градиент применён. Ctrl+Z — отмена.');
}
function hoverWeights(event: PointerEvent) {
    if (event.buttons) {
        hoverContext.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height);
        return;
    }
    if (!geometry || !['paint', 'erase'].includes(mode) || running)
        return;
    const candidates = findBrushCandidates(event, null), b = renderer.domElement.getBoundingClientRect();
    if (hoverCanvas.width !== Math.round(b.width) || hoverCanvas.height !== Math.round(b.height)) {
        hoverCanvas.width = Math.round(b.width);
        hoverCanvas.height = Math.round(b.height);
    }
    hoverContext.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height);

    hoverContext.fillStyle = '#e9f4ff';
    if (getElement<HTMLInputElement>('previewVertices').checked)
        for (const [i] of candidates) {
            const p = projection!.point(i);
            if (!p)
                continue;
            hoverContext.beginPath();
            hoverContext.arc(p.x, p.y, 2, 0, Math.PI * 2);
            hoverContext.fill();
        }
    getElement('brushCursor').classList.toggle('inactive', candidates.size === 0);
}
function endpoint(next: 'anchor' | 'tip') { const path = activePath(); selected = path.length && !creating ? (next === 'anchor' ? path[0] : path[path.length - 1]) : next; setMode(next); }
function placeEndpoint(event: PointerEvent) {
    const target = mode === 'anchor' ? 'anchor' : 'tip';
    const hit = pickMeshSurface(event);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), mesh!.localToWorld(getSelectedRestPosition()));
    const world = hit?.point.clone() ?? ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!world)
        return;
    const position = mesh!.worldToLocal(world);
    try {
        if (bones.length && !creating) {
            const path = activePath(), fresh = createChain(target === 'anchor' ? position : anchor, target === 'tip' ? position : tip, path.length - 1);
            stop();
            snapshot();
            for (const [k, i] of path.entries()) {
                bones[i].position = fresh[k + 1].position;
                bones[i].rotation = fresh[k + 1].rotation;
            }
            chainEndpoints();
            rebindRest(mesh!, bones);
            needInit = true;
            setMode('bone');
            showStatus('Точка изменена. Веса сохранены.');
        }
        else {
            const start = target === 'anchor' ? position : anchor, end = target === 'tip' ? position : tip;
            const complete = (target === 'anchor' || anchorSet) && (target === 'tip' || tipSet);
            const next = complete ? appendChain(bones, start, end) : null;
            stop();
            snapshot();
            (target === 'anchor' ? anchor : tip).copy(position);
            if (target === 'anchor')
                anchorSet = true;
            else
                tipSet = true;
            if (next) {
                bones = next;
                const path = chainPaths(bones).at(-1)!;
                activeChain = bones[path[0]].name;
                partNames[activeChain] = `Часть ${chainPaths(bones).length}`;
                creating = false;
                selected = path[0];
                const pending = new Set<number>();
                owners.forEach((owner, i) => { if (!owner && mask[i] > 0) {
                    owners[i] = activeChain;
                    pending.add(i);
                } });
                skin = skinForBones(geometry!, mask, bones, skin ?? undefined, skin ? pending : undefined, owners);
                rebuild();
                setMode('bone');
                showStatus('Кость готова. Можно двигать точки или добавить следующую кость.');
            }
            else
                endpoint(target === 'anchor' ? 'tip' : 'anchor');
        }
    }
    catch (error) {
        showStatus((error as Error).message, true);
    }
}
function finishPointerStroke() { gradientDrag = null; applyPendingBrushEvents(); pendingHover = null; weightStroke = null; lastDab = null; hoverContext.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height); dragging = false; strokePart = null; dragPlane = null; dragPoint = null; controls.enabled = !transform.dragging && !fitting.shiftLock; }

renderer.domElement.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !geometry || geometry.rigged || running || mode !== 'bone' || transform.dragging)
        return;
    mesh?.updateWorldMatrix(true, true);
    updateMarkers();
    updatePointerRay(event);
    const hit = ray.intersectObjects(boneMarkers.children, false)[0];
    if (!hit || hit.object.userData.selection === selected)
        return;
    event.preventDefault();
    event.stopImmediatePropagation();
    selected = hit.object.userData.selection;
    transform.axis = null;
    syncSelection();
    showStatus('Точка выбрана. Тяни стрелки для перемещения.');
}, { capture: true });
renderer.domElement.addEventListener('pointerdown', event => {
    if (fitting.enabled) {
        renderer.domElement.focus();
        return;
    }
    if (event.button !== 0 || !geometry || geometry.rigged || (transform.enabled && (transform.dragging || transform.axis)))
        return;
    if (!running && mode === 'gradient') {
        beginGradient(event);
        return;
    }
    if (!running && mode === 'surface') {
        const hit = pickMeshSurface(event);
        if (!hit) {
            showStatus('Наведите курсор на поверхность предмета.');
            return;
        }
        setPosition(mesh!.worldToLocal(hit.point.clone()));
        setMode('bone');
        return;
    }
    if (!running && (mode === 'anchor' || mode === 'tip')) {
        placeEndpoint(event);
        return;
    }
    if (!running && mode === 'part') {
        const old = mesh!.material;
        mesh!.material = getElement<HTMLInputElement>('throughBrush').checked ? weightMaterial : material!;
        const hit = pickMeshSurface(event);
        mesh!.material = old;
        if (hit?.faceIndex != null && graph) {
            const indices = mesh!.geometry.index!;
            const vertex = indices.getX(hit.faceIndex * 3), component = graph.components[graph.nodes[vertex]];
            snapshot();
            if (event.ctrlKey || event.metaKey)
                surfaceSelection.delete(component);
            else {
                if (!event.shiftKey)
                    surfaceSelection.clear();
                surfaceSelection.add(component);
            }
            applyIsolation();
        }
        return;
    }
    if (!running && (mode === 'bone' || mode === 'place')) {
        mesh?.updateWorldMatrix(true, true);
        updatePointerRay(event);
        if (mode === 'bone') {
            updateMarkers();
            const hit = ray.intersectObjects(boneMarkers.children, false)[0];
            if (hit)
                selected = hit.object.userData.selection;
            else if (helper) {
                helper.geometry.computeBoundingSphere();
                ray.params.Line.threshold = 2 * camera.position.distanceTo(body.position) * Math.tan(camera.fov * Math.PI / 360) * 6 / stage.clientHeight;
                const line = ray.intersectObject(helper, false)[0];
                if (line?.index != null)
                    selected = helperEdges[Math.floor(line.index / 2)];
                else
                    return;
            }
            else
                return;
            syncSelection();
            showStatus('Кость выбрана. Delete — удалить; Ctrl+Z — вернуть.');
            return;
        }
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), mesh!.localToWorld(getSelectedRestPosition()));
        const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
        if (point)
            setPosition(mesh!.worldToLocal(point));
        return;
    }
    if (!running && mode === 'check')
        return;
    dragging = true;
    strokePart = null;
    renderer.domElement.setPointerCapture(event.pointerId);
    if (running) {
        camera.updateMatrixWorld();
        updatePointerRay(event);
        dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), body.getWorldPosition(new THREE.Vector3()));
        dragPoint = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
        controls.enabled = false;
    }
    else {
        snapshot();
        brush(event);
    }
});
renderer.domElement.addEventListener('pointermove', event => {
    if (mode === 'gradient' && gradientDrag) {
        previewGradient(event);
        return;
    }
    if (mode === 'surface' && !running) {
        const hit = pickMeshSurface(event);
        surfaceGhost.visible = !!hit;
        if (hit) {
            surfaceGhost.position.copy(hit.point);
            surfaceGhost.scale.setScalar(Math.max(size.length() * .012, .015));
        }
        return;
    }
    const cursor = getElement('brushCursor'), bounds = stage.getBoundingClientRect(), radius = Number(getElement<HTMLInputElement>('radius').value);
    cursor.style.display = !running && (mode === 'paint' || mode === 'erase') && geometry ? 'block' : 'none';
    cursor.style.width = cursor.style.height = radius * 2 + 'px';
    cursor.style.left = event.clientX - bounds.left + 'px';
    cursor.style.top = event.clientY - bounds.top + 'px';
    if (!dragging) {
        pendingHover = event;
        return;
    }
    if (running && !fitting.enabled && dragPlane && dragPoint) {
        updatePointerRay(event);
        const point = ray.ray.intersectPlane(dragPlane, new THREE.Vector3());
        if (point) {
            motion.add(point.clone().sub(dragPoint));
            dragPoint.copy(point);
            body.position.copy(center).add(motion);
            updateMarkers();
        }
    }
    else if (!running)
        pendingBrush.push(event);
});
renderer.domElement.addEventListener('pointerleave', () => { pendingHover = null; surfaceGhost.visible = false; hoverContext.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height); getElement('brushCursor').style.display = 'none'; });
window.addEventListener('blur', finishPointerStroke);
window.addEventListener('pointerup', endPointerStroke);
renderer.domElement.addEventListener('lostpointercapture', finishPointerStroke);
function endPointerStroke(event: PointerEvent) { if (mode === 'gradient' && gradientDrag)
    endGradient(event); if (dragging && !running && (mode === 'paint' || mode === 'erase')) {
    applyPendingBrushEvents();
    brush(event);
} finishPointerStroke(); }
renderer.domElement.addEventListener('pointerup', endPointerStroke);
renderer.domElement.addEventListener('pointercancel', finishPointerStroke);
renderer.domElement.addEventListener('wheel', event => { event.preventDefault(); if (!geometry || event.ctrlKey || dragging || fitting.enabled)
    return; yaw += THREE.MathUtils.clamp(event.deltaY, -100, 100) * .004; body.rotation.y = yaw; updateMarkers(); }, { passive: false });
renderer.domElement.addEventListener('contextmenu', event => event.preventDefault());
function selectSidebarPanel(panel: 'Bones' | 'Weights' | 'Check') { if (panel !== 'Bones' && creating) {
    creating = false;
    anchorSet = tipSet = !!bones.length;
    selected = activePath()[0] ?? 'anchor';
    chainEndpoints();
} getElement('chainPicker').hidden = panel === 'Check'; for (const name of ['Bones', 'Weights', 'Check']) {
    getElement('panel' + name).hidden = name !== panel;
    getElement('tab' + name).classList.toggle('selected', name === panel);
    getElement('tab' + name).setAttribute('aria-pressed', String(name === panel));
} }
function refreshBrushControls() { showCapeStrength(); gradientStartLabel.hidden = mode !== 'gradient'; getElement('radius').parentElement!.hidden = mode === 'gradient'; getElement('brushHardness').parentElement!.hidden = mode === 'gradient'; gradientButton.classList.toggle('selected', mode === 'gradient'); getElement('weight').parentElement!.hidden = mode === 'erase' || smoothSelected; getElement('smoothWeights').classList.toggle('selected', smoothSelected); }
function setMode(next: typeof mode) { selectSidebarPanel(['paint', 'erase', 'part', 'gradient'].includes(next) ? 'Weights' : 'Bones'); finishPointerStroke(); stop(); mode = next; refreshBrushControls(); surfaceGhost.visible = false; renderer.domElement.style.cursor = next === 'surface' ? 'crosshair' : ''; getElement('brushCursor').style.display = 'none'; for (const [id, tool] of [['paint', 'paint'], ['erase', 'erase'], ['selectBone', 'bone'], ['place', 'place'], ['anchor', 'anchor'], ['tip', 'tip'], ['part', 'part']])
    getElement(id).classList.toggle('selected', next === tool); syncSelection(); showStatus(next === 'gradient' ? 'Проведите мышью от первого края градиента ко второму.' : next === 'anchor' ? 'Щёлкните по началу кости, затем по её концу.' : next === 'tip' ? 'Укажите конец кости щелчком мыши.' : next === 'part' ? 'Щёлкните по части аксессуара, для которой хотите настроить веса.' : next === 'bone' ? 'Выберите точку на меше или в списке. Стрелки X, Y и Z перемещают её по осям.' : next === 'place' ? 'Щёлкните в плоскости вида: глубина останется такой же, как у выбранной точки.' : next === 'erase' ? 'Ластик' : 'Кисть'); }
getElement('anchor').onclick = () => endpoint('anchor');
getElement('tip').onclick = () => endpoint('tip');
function startSurfacePlacement() {
    if (!geometry || geometry.rigged || running || transform.dragging)
        return;
    setMode('surface');
    showStatus('Наведите курсор на поверхность и щёлкните, чтобы поставить точку. Esc отменяет размещение.');
}
getElement('surfacePlace').onclick = startSurfacePlacement;
getElement('mirrorChain').onclick = () => {
    if (!geometry || geometry.rigged || typeof selected !== 'number' || creating || !skin || running)
        return;
    try {
        const axis = Number(getElement<HTMLSelectElement>('mirrorAxis').value) as 0 | 1 | 2;
        const result = mirrorChain(bones, selected, axis, center.getComponent(axis));
        stop();
        snapshot();
        const oldName = partNames[activeChain] ?? 'Часть';
        bones = result.bones;
        activeChain = bones[result.root].name;
        partNames[activeChain] = oldName + ' (зеркало)';
        selected = result.root;
        chainEndpoints();
        rebuild();
        setMode('bone');
        updateMarkers();
        showStatus('Зеркальная цепочка создана. Распределите для неё веса кистью или автоматически; Ctrl+Z отменяет создание.');
    }
    catch (error) {
        showStatus((error as Error).message, true);
    }
};
window.addEventListener('keydown', event => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || (event.code !== 'KeyA' && event.key.toLowerCase() !== 'a'))
        return;
    const target = event.target;
    const textInput = target instanceof HTMLInputElement && ['text', 'search', 'url', 'tel', 'password', 'email', 'number'].includes(target.type);
    if (target instanceof HTMLTextAreaElement || textInput || (target instanceof HTMLElement && target.isContentEditable))
        return;
    event.preventDefault();
}, true);
window.addEventListener('keydown', event => {
    const target = event.target as HTMLElement;
    if (['TEXTAREA', 'SELECT'].includes(target?.tagName) || (target instanceof HTMLInputElement && !['range', 'checkbox', 'button'].includes(target.type)) || target?.isContentEditable || event.altKey)
        return;
    if (fitting.enabled && !event.ctrlKey && !event.metaKey && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code))
        return;
    if ((event.ctrlKey || event.metaKey) && !event.repeat) {
        if (event.code === 'KeyW') {
            event.preventDefault();
            smoothSelected = false;
            setMode('gradient');
        }
        else if (event.code === 'KeyQ' || event.code === 'KeyD') {
            event.preventDefault();
            getElement(event.code === 'KeyQ' ? 'chain' : 'mirrorChain').click();
        }
        return;
    }
    if (event.repeat || busy || document.querySelector('dialog[open]'))
        return;
    const shortcuts: Record<string, () => void> = { KeyQ: () => setMode('bone'), KeyV: () => { smoothSelected = false; setMode('paint'); }, KeyE: () => { smoothSelected = false; setMode('erase'); }, KeyX: () => { const n = getElement<HTMLInputElement>('throughBrush'); n.checked = !n.checked; finishPointerStroke(); colors(); showStatus(n.checked ? 'Сквозной режим: кисть затрагивает обе стороны поверхности.' : 'Кисть затрагивает только поверхность.'); }, KeyH: () => { getElement<HTMLInputElement>('weightHeatmap').click(); }, Space: () => { if (!geometry || !bones.length)
            return; if (!running)
            getElement('tabCheck').click(); getElement('simulate').click(); } };
    if (shortcuts[event.code]) {
        event.preventDefault();
        shortcuts[event.code]();
        return;
    }
    if (event.key === 'Escape' && mode === 'gradient') {
        event.preventDefault();
        finishPointerStroke();
        return;
    }
    if (event.key === 'Escape' && mode === 'surface') {
        event.preventDefault();
        setMode('bone');
        showStatus('Установка точки отменена.');
    }
    if (event.code === 'KeyG' && !event.repeat) {
        event.preventDefault();
        if (mode === 'surface')
            setMode('bone');
        else
            startSurfacePlacement();
    }
});
getElement('part').onclick = () => setMode('part');
getElement('unlockPart').onclick = () => { lockedPart = null; getElement('partHint').textContent = 'Кисть работает в пределах части, на которой начат мазок.'; setMode('paint'); };
getElement('paint').onclick = () => { smoothSelected = false; setMode('paint'); };
getElement('erase').onclick = () => { smoothSelected = false; setMode('erase'); };
getElement('selectBone').onclick = () => setMode('bone');
getElement('place').onclick = () => setMode('place');
getElement<HTMLSelectElement>('boneSelect').onchange = () => { selected = bones.length && !creating ? Number(getElement<HTMLSelectElement>('boneSelect').value) : getElement<HTMLSelectElement>('boneSelect').value as 'anchor' | 'tip'; setMode('bone'); };
getElement('applyPosition').onclick = () => { setPosition(new THREE.Vector3(...['X', 'Y', 'Z'].map(axis => Number(getElement<HTMLInputElement>('bone' + axis).value)) as [
    number,
    number,
    number
])); syncSelection(); };
getElement('centerBone').onclick = () => { setPosition(center.clone()); syncSelection(); };
const autoWeightsButton = document.createElement('button');
autoWeightsButton.id = 'autoWeights';
autoWeightsButton.className = 'wide';
autoWeightsButton.textContent = 'Автовеса по всем костям';
document.querySelector('footer > span:last-child')!.remove();
getElement('gradientFrom').oninput = () => getElement('gradientFromValue').textContent = getElement<HTMLInputElement>('gradientFrom').value + '%';
gradientButton.onclick = () => { smoothSelected = false; setMode('gradient'); };
getElement('surfaceSelect').onclick = () => setMode('part');
getElement('smoothWeights').onclick = () => { smoothSelected = true; setMode('paint'); };
getElement('throughBrush').onchange = () => { finishPointerStroke(); colors(); };
getElement('allWeightOverview').onchange = () => colors();
getElement('isolateWeights').onchange = () => { finishPointerStroke(); const requested = getElement<HTMLInputElement>('isolateWeights').checked; getElement<HTMLInputElement>('isolateWeights').checked = !requested; snapshot(); getElement<HTMLInputElement>('isolateWeights').checked = requested; applyIsolation(); };
getElement('clearSelection').onclick = () => { finishPointerStroke(); snapshot(); surfaceSelection.clear(); getElement<HTMLInputElement>('isolateWeights').checked = false; applyIsolation(); };
function selectionWeights(operation: 'set' | 'zero' | 'reassign') {
    if (!geometry || !surfaceSelection.size || !graph || running || geometry.rigged)
        return;
    if (operation !== 'zero' && !activeChain) {
        showStatus('Выберите цепочку.', true);
        return;
    }
    finishPointerStroke();
    snapshot();
    const touched = new Set<number>();
    for (let i = 0; i < mask.length; i++)
        if (surfaceSelection.has(graph.components[graph.nodes[i]]) && (operation === 'zero' || operation === 'reassign' || !owners[i] || owners[i] === activeChain)) {
            mask[i] = operation === 'zero' ? 0 : operation === 'reassign' ? mask[i] : Number(getElement<HTMLInputElement>('weight').value) / 100;
            owners[i] = mask[i] > 0 ? activeChain : '';
            touched.add(i);
        }
    updateSkin(touched, operation !== 'reassign');
}
getElement('fillSelection').onclick = () => selectionWeights('set');
getElement('zeroSelection').onclick = () => selectionWeights('zero');
getElement('reassignSelection').onclick = () => selectionWeights('reassign');
getElement('all').textContent = 'Назначить весь предмет этой цепочке';
for (const id of ['radius', 'brushStrength', 'brushHardness', 'weight', 'gradientFrom'])
    getElement(id).addEventListener('input', () => { finishPointerStroke(); projectModified = true; });
getElement('clearWeights').onclick = () => { if (!geometry)
    return; finishPointerStroke(); stop(); snapshot(); mask.fill(0); owners.fill(''); if (bones.length)
    skin = skinForBones(geometry, mask, bones, skin ?? undefined, undefined, owners); rebuild(); showStatus('Веса очищены. Ctrl+Z — отмена.'); };
const insertPointButton = document.createElement('button');
insertPointButton.id = 'insertPoint';
insertPointButton.className = 'wide';
insertPointButton.textContent = 'Добавить точку изгиба';
getElement('boneAdvanced').before(insertPointButton);
insertPointButton.onclick = () => {
    if (!geometry || busy || creating || !skin)
        return;
    try {
        finishPointerStroke();
        const path = activePath();
        const point = typeof selected === 'number' ? selected : path[0];

        const at = path.indexOf(point), child = path[Math.min(Math.max(at, 0) + 1, path.length - 1)];
        const result = insertRestPoint(geometry, bones, child, mask, owners, skin);
        stop();
        snapshot();
        bones = result.bones;
        skin = result.skin;
        selected = result.selected;
        chainEndpoints();
        rebuild();
        setMode('bone');
        updateMarkers();
        getElement<HTMLDetailsElement>('boneAdvanced').open = true;
        showStatus('Точка добавлена в середину сегмента. Передвиньте её стрелками на изгиб. Покраска сохранена; Ctrl+Z — отменить.');
    }
    catch (error) {
        showStatus((error as Error).message, true);
    }
};
getElement('panelWeights').prepend(autoWeightsButton);
function applyAutomaticWeights(confirmReplacement = true) {
    if (!geometry || geometry.rigged)
        throw new Error('Сначала откройте аксессуар, доступный для редактирования.');
    finishPointerStroke();
    const result = automaticWeights(geometry, bones, Number(getElement<HTMLInputElement>('weight').value) / 100);
    if (confirmReplacement && mask.some(n => n > 0) && !window.confirm('Заменить текущую покраску автовесами? Изменение можно отменить.'))
        return;
    stop();
    snapshot();
    mask = result.mask;
    owners = result.owners;
    skin = result.skin;
    rebuild();
    showStatus('Автовеса готовы.');
}
autoWeightsButton.onclick = () => { if (busy)
    return; try {
    applyAutomaticWeights();
}
catch (error) {
    showStatus((error as Error).message, true);
} };
function showCapeStrength() {
    capeStrength.hidden = !geometry || geometry.rigged || imported?.itemType !== 'accessory'
        || getElement<HTMLSelectElement>('motionMode').value !== 'cape'
        || bones.filter(b => b.parent === 0).length < 2 || mode !== 'paint' || smoothSelected;
}
capeStrength.onclick = () => {
    if (capeStrength.hidden || !skin || running) return;
    finishPointerStroke();
    const target = Number(getElement<HTMLInputElement>('weight').value) / 100;
    const peak = mask.reduce((v,w) => Math.max(v,w),0);
    if (!peak || !target) return showStatus('Для изменения подвижности нужен вес больше нуля.', true);

    const active = new Set(skin.skinIndices.filter((id,i) => id && skin!.skinWeights[i] > 0));
    if (chainPaths(bones).filter(path => path.some(id => active.has(id))).length < 2)
        return showStatus('Вес остался у одной цепочки. Откройте проект с распределёнными весами.', true);
    snapshot();
    const touched = new Set<number>();
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        mask[i] = target * (mask[i] / peak);
        touched.add(i);
    }
    updateSkin(touched);
    showStatus('Максимальный вес плаща ' + Math.round(100 * target) + '%. Привязки сохранены.');
};
getElement('all').onclick = () => { if (!geometry || geometry.rigged)
    return; stop(); snapshot(); mask.fill(Number(getElement<HTMLInputElement>('weight').value) / 100); owners.fill(activeChain); if (bones.length)
    skin = skinForBones(geometry, mask, bones, undefined, undefined, owners); rebuild(); };
function undo() { finishPointerStroke(); const previous = history.pop(); if (previous) {
    view?.history(history.length);
    stop();
    transform.axis = null;
    if (previous.physics) {
        restoreMotionSettings(previous.physics);
        getElement<HTMLSelectElement>('physicsSolver').value = previous.physics.solver ?? 'v1-sync';
        syncRealismControl(imported, previous.physics.accessoryRealism);
        clothMaterial=previous.physics.clothMaterial;
        clothPins=previous.physics.clothPins;
        cloth.checked = previous.physics.clothPreview === true;
        getElement<HTMLInputElement>('elasticity').max = getElement<HTMLSelectElement>('physicsSolver').value === 'v2-sync' ? '12' : '1';
        getElement('solverNote').hidden = getElement<HTMLSelectElement>('physicsSolver').value !== 'v2-sync';
        for (const [id, , , , , fallback] of motionFields)
            getElement<HTMLInputElement>(id).value = String(previous.physics[id] ?? fallback);
        getElement<HTMLInputElement>('softWind').checked = Number(getElement<HTMLInputElement>('windInfluence').value) > 0;
        getElement<HTMLInputElement>('bendLimit').value = String(previous.physics.rotationLimit ?? 180);
        getElement('bendLimitValue').textContent = getElement<HTMLInputElement>('bendLimit').value + '°';
        getElement<HTMLInputElement>('soft').value = String((1 - previous.physics.stiffness) * 100);
        getElement<HTMLInputElement>('damp').value = String(previous.physics.damping * 100);
        getElement('softValue').textContent = getElement<HTMLInputElement>('soft').value + '%';
        getElement('dampValue').textContent = getElement<HTMLInputElement>('damp').value + '%';
    }
    surfaceSelection = new Set(previous.surfaceSelection);
    getElement<HTMLInputElement>('isolateWeights').checked = previous.isolated;
    owners = previous.owners;
    partNames = previous.partNames;
    activeChain = previous.activeChain;
    creating = false;
    mask = previous.mask;
    bones = previous.bones;
    skin = previous.skin;
    anchor.fromArray(previous.anchor);
    tip.fromArray(previous.tip);
    anchorSet = previous.anchorSet;
    tipSet = previous.tipSet;
    selected = previous.selected;
    if (mode === 'anchor' || mode === 'tip' || mode === 'place')
        mode = 'bone';
    getElement<HTMLInputElement>('segments').value = String(bones.length ? bones.length - 2 : 1);
    rebuild();
    selectSidebarPanel(previous.pinChange ? 'Check' : ['paint', 'erase', 'part', 'gradient'].includes(mode) ? 'Weights' : 'Bones');
    showStatus('Возвращено состояние перед последней правкой.');
} }
window.addEventListener('keydown', event => { const target = event.target as HTMLElement; const editingText = target?.tagName === 'TEXTAREA' || (target instanceof HTMLInputElement && ['text', 'search', 'url'].includes(target.type)); if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyZ' || event.key.toLowerCase() === 'z') && !editingText) {
    if (document.querySelector('dialog[open]') || busy || dragging || transform.dragging) return;
    event.preventDefault();
    undo();
} }, true);
function deleteSelected() {
    if (mode !== 'bone' || typeof selected !== 'number' || !skin || !bones.length || geometry?.rigged || transform.dragging)
        return;
    try {
        const root = activeChain, oldPaths = chainPaths(bones), path = oldPaths.find(p => p.includes(selected as number))!;
        const next = deleteRestBone(bones, selected, skin);
        finishPointerStroke();
        stop();
        snapshot();
        bones = next.bones;
        skin = next.skin;
        if (path.length === 2) {
            owners = owners.map(owner => owner === root ? '' : owner);
            delete partNames[root];
            activeChain = chainPaths(bones).length ? bones[chainPaths(bones)[0][0]].name : '';
        }
        creating = false;
        if (bones.length) {
            selected = activePath()[0];
            chainEndpoints();
        }
        else {
            selected = 'anchor';
            anchorSet = tipSet = false;
        }
        getElement<HTMLInputElement>('segments').value = String(bones.length ? bones.length - 2 : 1);
        rebuild();
        updateMarkers();
        showStatus(bones.length ? 'Кость удалена. Положение остальных точек и покраска сохранены. Ctrl+Z — вернуть.' : 'Кость удалена. Покраска сохранена; можно создать новую кость. Ctrl+Z — вернуть.');
    }
    catch (error) {
        showStatus((error as Error).message, true);
    }
}
getElement('deleteBone').onclick = deleteSelected;
window.addEventListener('keydown', event => { const target = event.target as HTMLElement; if (event.key === 'Delete' && mode === 'bone' && !['INPUT', 'TEXTAREA'].includes(target?.tagName) && !target?.isContentEditable) {
    event.preventDefault();
    deleteSelected();
} }, true);
getElement('chain').onclick = () => { if (!geometry || geometry.rigged)
    return; stop(); snapshot(); creating = true; anchorSet = tipSet = false; selected = 'anchor'; anchor.copy(center).add(new THREE.Vector3(0, size.y / 3, 0)); tip.copy(center).add(new THREE.Vector3(0, -size.y / 3, 0)); endpoint('anchor'); };
getElement('applySegments').onclick = () => {
    try {
        if (!geometry || geometry.rigged || !activePath().length)
            throw new Error('Сначала укажите начало и конец.');
        const count = Number(getElement<HTMLInputElement>('segments').value), path = activePath();
        if (count === path.length - 1)
            return;
        const fresh = createChain(anchor, tip, count);
        if (bones.length - path.length + fresh.length - 1 > 26)
            throw new Error('В одном меше доступно до 25 точек костей.');
        const old = copyBones(bones), other = old.map((_, i) => i).filter(i => !path.includes(i)), remap = new Map(other.map((id, i) => [id, i]));
        const next = other.map(i => ({ ...old[i], parent: old[i].parent < 0 ? -1 : remap.get(old[i].parent)! })), offset = next.length - 1;
        const existing = new Set(next.map(b => b.name));
        const nodes = fresh.slice(1).map((b, k) => { let name = k === 0 ? activeChain : `${activeChain}_${k}`; while (existing.has(name))
            name += '_'; existing.add(name); return { ...b, name, parent: k === 0 ? 0 : b.parent + offset }; });
        next.push(...nodes);
        stop();
        snapshot();
        bones = next;
        const touched = new Set<number>();
        owners.forEach((owner, i) => { if (owner === activeChain)
            touched.add(i); });
        const mapped = { skinIndices: skin!.skinIndices.map(id => remap.get(id) ?? 0), skinWeights: [...skin!.skinWeights] };
        skin = skinForBones(geometry, mask, bones, mapped, touched, owners);
        selected = offset + 1;
        rebuild();
        showStatus('Звенья этой части изменены. Остальные части сохранены.');
    }
    catch (error) {
        showStatus((error as Error).message, true);
    }
};
getElement<HTMLSelectElement>('chainSelect').onchange = () => {
    creating=false;
    activeChain=getElement<HTMLSelectElement>('chainSelect').value;
    selected=activePath()[0]??'anchor';
    if(!getElement('panelBones').hidden){
        anchorSet=tipSet=!!bones.length;
        setMode('bone');
    }else{
        stop();
        syncSelection();
    }
};
getElement<HTMLInputElement>('chainName').onchange = () => { if (!activeChain || creating)
    return; snapshot(); partNames[activeChain] = getElement<HTMLInputElement>('chainName').value.trim() || 'Часть'; syncSelection(); };
getElement<HTMLInputElement>('weight').oninput = () => getElement('weightValue').textContent = getElement<HTMLInputElement>('weight').value + '%';
getElement('tabBones').onclick = () => setMode('bone');
getElement('tabWeights').onclick = () => { smoothSelected = false; getElement<HTMLInputElement>('weightHeatmap').checked = heatmapPreference; setMode('paint'); };
getElement('tabCheck').onclick = () => { finishPointerStroke(); if (mode !== 'check')
    stop(); mode = 'check'; selectSidebarPanel('Check'); syncSelection(); showStatus('Включи симуляцию и подвигай предмет.'); };
getElement('exportMenu').onclick = () => getElement(cloth.checked || !imported?.sourceHash ? 'save' : 'export').click();
getElement('closeExport').onclick = () => getElement<HTMLDialogElement>('exportDialog').close();
getElement('simulate').onclick = () => action(async () => { if (running) {
    stop();
    showStatus('Редактирование.');
    return;
} while (physicsBusy)
    await new Promise(requestAnimationFrame); const startRevision = revision; await ensureSimulation(); if (startRevision !== revision)
    return; running = true; syncSelection(); getElement('simulate').textContent = 'Остановить симуляцию'; getElement('simulate').classList.add('active'); showStatus(fitting.enabled ? 'WASD — ходьба, пробел — прыжок. Параметры можно менять на ходу.' : 'Тяни левой кнопкой. Колёсико вращает аксессуар, правая кнопка — камеру.'); });
getElement('reset').onclick = () => { finishPointerStroke(); stop(); motion.set(0, 0, 0); yaw = 0; body.position.copy(center); body.rotation.set(0, 0, 0); if (mesh && bones.length)
    rebindRest(mesh, bones); needInit = true; syncSelection(); updateMarkers(); showStatus('Положение сброшено. Кости и веса сохранены; симуляция остановлена.'); };
for (const name of ['soft', 'damp'])
    getElement<HTMLInputElement>(name).oninput = () => { if (geometry)
        projectModified = true; getElement(name === 'soft' ? 'softValue' : 'dampValue').textContent = getElement<HTMLInputElement>(name).value + '%'; };
getElement<HTMLSelectElement>('preset').onchange = () => { if (geometry)
    projectModified = true; const presets: Record<string, number[]> = { hair: [60, 18], ears: [35, 30], tail: [75, 14], pendant: [20, 24] }; const [soft, damp] = presets[getElement<HTMLSelectElement>('preset').value]; getElement<HTMLInputElement>('soft').value = String(soft); getElement<HTMLInputElement>('damp').value = String(damp); getElement('softValue').textContent = soft + '%'; getElement('dampValue').textContent = damp + '%'; needInit = true; };
getElement('open').onclick = () => action(async () => { if (!window.workshop)
    throw new Error('Открой приложение через Electron.'); if (!confirmProjectReplacement())
    return; showStatus('Загружаю аксессуар…'); const result = await window.workshop.open(); if (result)
    await load(result); });
getElement<HTMLFormElement>('remote').onsubmit = event => {
    event.preventDefault();
    void action(async () => {
        if (!window.workshop)
            throw new Error('Загрузка доступна в приложении.');
        if (!confirmProjectReplacement())
            return;
        const button = getElement<HTMLButtonElement>('download');
        button.disabled = true;
        button.textContent = 'Загружаю…';
        stop();
        try {
            showStatus('Скачиваю предмет, меш и текстуру…');
            await load(await window.workshop.importReference(getElement<HTMLInputElement>('reference').value));
        }
        finally {
            button.disabled = false;
            button.textContent = 'Загрузить';
        }
    });
};
getElement('save').onclick = () => action(async () => { finishPointerStroke(); const saved = project(), signature = JSON.stringify(saved); const file = await window.workshop?.saveProject(saved); if (file) {
    if (JSON.stringify(project()) === signature)
        projectModified = false;
    showStatus('Проект сохранён: ' + file);
} });
getElement('saveMesh').onclick = () => action(async () => { const result = await window.workshop?.saveMesh(project()); if (result)
    showStatus('Меш сохранён. Загрузи его как ассет и укажи полученный ID.'); });
getElement('exportCloth').onclick = () => getElement('export').click();
getElement('export').onclick = () => action(async () => {
    if (cloth.checked) {
        const issue = clothProblem();
        if (issue) throw new Error(issue);
    }
    if (!window.workshop)
        throw new Error('Сохранение доступно в приложении.');
    finishPointerStroke();
    const saved = project(), signature = JSON.stringify(saved);


    const delivery = cloth.checked ? { clothMesh: clothSkin(geometry!, bones, clothGrid(bones)!, skin!) } : {};
    const result = await window.workshop.export({ ...saved, ...delivery, meshAssetId: '' }); if (result) {
    if (JSON.stringify(project()) === signature)
        projectModified = false;
    showStatus('Готовый jiggle-предмет сохранён: ' + result.path);
} });
workspace.addEventListener('dragover', event => { event.preventDefault(); stage.classList.add('drop'); });
workspace.addEventListener('dragleave', () => stage.classList.remove('drop'));
workspace.addEventListener('drop', event => { event.preventDefault(); stage.classList.remove('drop'); const file = event.dataTransfer?.files[0]; if (file && window.workshop)
    void action(async () => { if (!confirmProjectReplacement())
        return; showStatus('Загружаю аксессуар…'); await load(await window.workshop!.importDrop(file)); }); });
function demo() { const geo = new THREE.CylinderGeometry(.18, .42, 3, 24, 20, true).toNonIndexed(); const p = Array.from(geo.getAttribute('position').array), n = Array.from(geo.getAttribute('normal').array), uv = Array.from(geo.getAttribute('uv').array); geo.dispose(); return { name: 'Учебная подвеска', itemType: 'accessory', warnings: [], geometry: { positions: p, normals: n, uv, indices: Array.from({ length: p.length / 3 }, (_, i) => i), rigged: false }, texture: null }; }
getElement('demo').onclick = () => action(async () => { if (imported && !geometry && window.workshop) {
    const geo = await window.workshop.mesh();
    if (geo)
        await load({ ...imported, geometry: geo, warnings: [] });
}
else {
    if (!confirmProjectReplacement())
        return;
    await load(demo());
} });
new ResizeObserver(() => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    splash?.invalidate();
}).observe(stage);
renderer.domElement.addEventListener('webglcontextrestored', () => splash?.invalidate());
let previousTime = performance.now();
async function physics(dt: number) {
    if (!running || !bones.length || !mesh)
        return;
    physicsPending += dt;
    if (physicsBusy)
        return;
    physicsBusy = true;
    const frameRevision = revision;
    try {
        await ensureSimulation();
        if (!running || !mesh || frameRevision !== revision) return;
        dt = physicsPending;
        physicsPending = 0;
        if (cloth.checked) {
            const panel = clothPanel;
            if (!panel) return;
            mesh.updateWorldMatrix(true, false);
            await panel.step(dt, mesh.matrixWorld, clothContact());
            if (running && mesh && frameRevision === revision && panel === clothPanel) panel.apply(mesh);
            return;
        }
        const position = mesh!.getWorldPosition(new THREE.Vector3());
        let result: any;
        if (settings().solver !== 'legacy') {
            const contact = fitting.enabled && isHairItem() && settings().solver === 'v1-sync'
                ? fitting.hairContactFrames().flatMap(({ bounds, world }) => {
                    const center = bounds.getCenter(new THREE.Vector3()).applyMatrix4(world);
                    const m = world.elements;
                    return [...center.toArray(), m[0], m[4], m[8], m[1], m[5], m[9], m[2], m[6], m[10],
                        ...bounds.getSize(new THREE.Vector3()).multiplyScalar(.5).toArray()];
                }).join(',') : undefined;
            result = await api.get('step')(Math.min(dt, 10), position.x, position.y, position.z, yaw, worldOrientation(), contact, fitting.height > 0 || fitting.keys.has('Space'), contact && fitting.hairNeckHeight());
        }
        else {
            const steps = Math.max(1, Math.ceil(Math.min(dt, .05) / (1 / 60)));
            for (let i = 0; i < steps; i++)
                result = await api.get('step')(Math.min(dt, .05) / steps, position.x, position.y, position.z, yaw, worldOrientation());
        }
        if (!running || !mesh || frameRevision !== revision)
            return;
        const transforms: number[] = JSON.parse(result[0]);
        const matrix = new THREE.Matrix4();
        mesh.skeleton.bones.forEach((bone, i) => { const a = transforms.slice(i * 12, i * 12 + 12); matrix.set(a[3], a[4], a[5], a[0], a[6], a[7], a[8], a[1], a[9], a[10], a[11], a[2], 0, 0, 0, 1); matrix.decompose(bone.position, bone.quaternion, bone.scale); });
    }
    catch (error) {
        stop();
        showStatus('Симуляция остановлена: ' + (error as Error).message, true);
    }
    finally {
        physicsBusy = false;
    }
}
renderer.setAnimationLoop(() => { const time = performance.now(), dt = Math.max(.001, (time - previousTime) / 1000); previousTime = time;
    if (sidebar.hidden) {
        splash ??= launchCloth(renderer);
        splash.render();
        return;
    }
    if (splash) { splash.dispose(); splash = undefined; }
    applyPendingBrushEvents(); if (pendingHover) {
    const event = pendingHover;
    pendingHover = null;
    hoverWeights(event);
} floor.visible = !fitting.enabled && !stage.classList.contains('plain');
  if (fitting.enabled) fitting.environment.children.forEach(child=>{
      if(child instanceof THREE.GridHelper)child.visible=!stage.classList.contains('plain');
  });
  if (fitting.enabled)
    updateFitting(dt); if (!fitting.shiftLock)
    controls.update(); updateMarkers(); void physics(dt); renderer.render(scene, camera); showPin();
    weightGuide.draw(!running && !fitting.enabled && !weightView.hidden ? mesh : null, camera);
});
if (window.workshop?.testMode)
    window.workshopInspect = () => {
        mesh?.updateWorldMatrix(true, true);
        mesh?.updateMatrixWorld(true);
        mesh?.skeleton.update();
        const torso = mesh && fitting.enabled ? fitting.hairTorso(mesh) : null;
        return { torso: torso ? { min: torso.bounds.min.toArray(), max: torso.bounds.max.toArray(), fromWorld: torso.fromMesh.multiply(mesh!.matrixWorld.clone().invert()).toArray() } : null, project: project(), running, fitting: { enabled: fitting.enabled, shiftLock: fitting.shiftLock, position: fitting.rig.position.toArray(), yaw: fitting.yaw, keys: [...fitting.keys] }, boneMarkersVisible: boneMarkers.visible, motion: motion.toArray(), yaw, cameraWorld: camera.matrixWorld.toArray(), cameraProjection: camera.projectionMatrix.toArray(), cameraTarget: controls.target.toArray(), cameraLimits: [controls.minDistance, controls.maxDistance], meshWorld: mesh?.matrixWorld.toArray(), worldBones: mesh?.skeleton.bones.map(b => b.getWorldPosition(new THREE.Vector3()).toArray()), worldVertices: geometry?.positions.filter((_, i) => i % 3 === 0).map((_, i) => mesh!.localToWorld(mesh!.getVertexPosition(i, new THREE.Vector3())).toArray()), markerPositions: boneMarkers.children.map(m => m.position.toArray()) };
    };
getElement<HTMLInputElement>('bendLimit').oninput = () => { if (geometry)
    projectModified = true; getElement('bendLimitValue').textContent = getElement<HTMLInputElement>('bendLimit').value + '°'; };

getElement<HTMLInputElement>('softWind').onchange = () => {
    if (geometry)
        snapshot();
    const enabled = getElement<HTMLInputElement>('softWind').checked;
    getElement<HTMLInputElement>('windInfluence').value = enabled ? '0.15' : '0';
    if (enabled) {
        getElement<HTMLInputElement>('windStrength').value = '0.4';
        getElement<HTMLInputElement>('windSpeed').value = '1.5';
    }
};
cloth.addEventListener('change', () => {
    if (cloth.checked) {
        const issue = clothProblem();
        if (issue) {
            cloth.checked = false;
            showClothIssue(issue);
            return;
        }
        getElement<HTMLSelectElement>('motionMode').value = 'cape';
        showCapeStrength();
    }
    projectModified = true;
    revision++;
    needInit = true;
    physicsPending = 0;
    syncCloth();
    if (fitting.enabled) renderer.domElement.focus();
    const {cols,rows}=inspectClothGrid(bones);
    showStatus(cloth.checked ? 'Сетка '+cols+' × '+rows+' включена.' : 'Включён SmartBone.');
});
realism.addEventListener('change', () => {
    if (!geometry || realism.disabled) return;
    projectModified = true;
    needInit = true;
});
getElement('motionMode').addEventListener('change', () => {
    showCapeStrength();
    const wasCloth = cloth.checked;
    syncCloth();
    if (wasCloth) revision++;
    if (realism.checked || wasCloth) needInit = true;
});
for (const id of ['motionMode', 'useGravity'])
    getElement(id).addEventListener('change', () => { if (geometry)
        projectModified = true; });
for (const [id] of motionFields)
    getElement<HTMLInputElement>(id).oninput = () => { if (geometry)
        projectModified = true; };
async function applyFitting() {
    if (!getElement<HTMLInputElement>('tryOn').checked) {
        stop();
        return;
    }
    if (!mesh || !bones.length || geometry?.rigged) {
        getElement<HTMLInputElement>('tryOn').checked = false;
        showStatus('Сначала добавь кости и веса.');
        return;
    }
    while (physicsBusy)
        await new Promise(requestAnimationFrame);
    try {
        startFitting();
        await ensureSimulation();
        running = true;
        syncSelection();
        getElement('simulate').textContent = 'Остановить симуляцию';
        getElement('simulate').classList.add('active');
        showStatus('Примерка включена.');
    }
    catch (e) {
        stop();
        throw e;
    }
}
getElement<HTMLInputElement>('tryOn').onchange = () => void action(applyFitting);
getElement('fittingHome').onclick = () => { const old = fitting.position.clone().setY(fitting.height); fitting.reset(); camera.position.sub(old); controls.target.sub(old); updateFitting(0); needInit = true; renderer.domElement.focus(); };
getElement('fittingShiftLock').onclick = () => void toggleFittingLock();
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== renderer.domElement) {
    setFittingLock(false);
    fitting.keys.clear();
} });
document.addEventListener('mousemove', event => { if (fitting.shiftLock && (document.pointerLockElement === renderer.domElement || document.activeElement === renderer.domElement && event.target === renderer.domElement)) {
    lockYaw -= event.movementX * .0025;
    lockPitch = THREE.MathUtils.clamp(lockPitch + event.movementY * .0025, -.8, 1.2);
} });
window.addEventListener('keydown', event => {
    if (!fitting.enabled || event.target !== renderer.domElement || event.ctrlKey || event.metaKey || event.altKey)
        return;
    if (['ShiftLeft', 'ShiftRight'].includes(event.code)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat)
            void toggleFittingLock();
        return;
    }
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        fitting.keys.add(event.code);
        if (event.code === 'Space' && !event.repeat)
            fitting.jump();
    }
}, true);
window.addEventListener('keyup', event => { fitting.keys.delete(event.code); });
window.addEventListener('blur', () => fitting.keys.clear());
renderer.domElement.addEventListener('blur', () => fitting.keys.clear());
getElement<HTMLSelectElement>('physicsSolver').onchange = () => {
    syncRealismControl(imported, realism.checked);
    syncCloth();
    const resume = running, tryOn = fitting.enabled;
    stop();
    if (geometry)
        projectModified = true;
    getElement<HTMLInputElement>('elasticity').max = getElement<HTMLSelectElement>('physicsSolver').value === 'v2-sync' ? '12' : '1';
    getElement('solverNote').hidden = getElement<HTMLSelectElement>('physicsSolver').value !== 'v2-sync';
    needInit = true;
    if (tryOn) {
        getElement<HTMLInputElement>('tryOn').checked = true;
        getElement('tryOn').dispatchEvent(new Event('change'));
    }
    else if (resume)
        getElement('simulate').click();
};

ribbonUi.className = 'bone-wave-settings';
for (const parent of [windUi, capeUi, ribbonUi])
    for (const box of Array.from(parent.querySelectorAll('input[type=checkbox]')))
        box.parentElement!.classList.add('toggle');
function refreshRibbonControls() {
    const path = activePath();
    const valid = !creating && path.length > 0;
    const direction = ribbonBones === null ? legacyWave : path.map(i => ribbonBones![bones[i].name]).find(Boolean);
    getElement<HTMLInputElement>('ribbonWind').disabled = !valid;
    if (ribbonBones !== null)
        getElement<HTMLInputElement>('ribbonWind').checked = !!direction;
    getElement<HTMLSelectElement>('ribbonDirection').disabled = !valid || !direction;
    if (direction)
        getElement<HTMLSelectElement>('ribbonDirection').value = direction;
}
function updateRibbonSettings() {
    const targets = activePath();
    if (creating || !targets.length)
        return;
    snapshot();

    if (ribbonBones === null) {
        ribbonBones = {};
        if (legacyWave)
            for (const b of bones.slice(1))
                ribbonBones[b.name] = legacyWave;
    }
    for (const i of targets) {
        if (getElement<HTMLInputElement>('ribbonWind').checked)
            ribbonBones[bones[i].name] = getElement<HTMLSelectElement>('ribbonDirection').value;
        else
            delete ribbonBones[bones[i].name];
    }
    revision++;
    projectModified = true;
    refreshRibbonControls();
}
getElement('ribbonWind').addEventListener('change', () => updateRibbonSettings());
getElement('ribbonDirection').addEventListener('change', () => updateRibbonSettings());

window.addEventListener('beforeunload', event => {
    finishPointerStroke();
    if (geometry && projectModified) {
        event.preventDefault();
        event.returnValue = '';
    }
});
getElement('assetId').addEventListener('input', () => { if (geometry)
    projectModified = true; });

function updateWorkspace() {
    if (!view || sidebar.hidden) return;
    const panel = getElement('tabCheck').classList.contains('selected') ? 'Check' :
        getElement('tabBones').classList.contains('selected') ? 'Bones' : 'Weights';
    view.sync(panel,mode,smoothSelected,surfaceSelection.size);
}


function frameDistance() {
    const aspect = Math.max(.5, (stage.clientWidth - 42) / Math.max(1, stage.clientHeight));
    const radius = Math.max(size.y, size.x / aspect, size.z / aspect, .25) * .5;
    return radius / (.72 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) + .25 * Math.min(size.z,size.x);
}
function changeView(scale?: number) {
    if (!geometry || dragging || transform.dragging || fitting.shiftLock) return;
    const offset = camera.position.clone().sub(controls.target);
    const dist = scale ? offset.length() * scale : fitting.enabled ? 11 : frameDistance();
    if (!scale && !fitting.enabled) controls.target.copy(body.position);
    camera.position.copy(controls.target).add(offset.setLength(THREE.MathUtils.clamp(dist, controls.minDistance, controls.maxDistance)));
    controls.update();
}
view = installWorkspace({
    undo: () => { if (!busy && !dragging && !transform.dragging) undo(); },
    frame: () => changeView(),
    zoom: changeView,
});
getElement('sampleCape').onclick = () => action(async () => {
    if (!window.workshop || !confirmProjectReplacement()) return;
    showStatus('Открываю плащ…');
    await load(await window.workshop.openCapeExample());
    getElement('tabCheck').click();
    getElement<HTMLInputElement>('tryOn').checked = true;
    await applyFitting();
    if (fitting.enabled) {
        renderer.domElement.focus();
        showStatus('Плащ · WASD – ходьба, пробел – прыжок. Во вкладке «Веса» нажмите H, чтобы увидеть карту весов.');
    }
});
getElement('sampleCloth').onclick = () => action(async () => {
    if(!confirmProjectReplacement())return;
    await load(practiceCape());
    setMode('bone');
    showStatus('Учебный плащ. Выберите цепочку или откройте вкладку «Проверка».');
});
