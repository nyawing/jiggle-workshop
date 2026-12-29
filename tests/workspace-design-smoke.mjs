import {_electron as electron} from 'playwright'
import {resolve,join} from 'node:path'
import {mkdir, writeFile, readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [tag='after',width='1250',height='800',mode='shots']=process.argv.slice(2)
const live=process.env.WORKSHOP_EXE_DIR
if (!process.env.WORKSHOP_PROJECT) throw Error('Set WORKSHOP_PROJECT to a cape .jiggle.json file')
const project=resolve(process.env.WORKSHOP_PROJECT)
const folder=resolve('../ui',tag)
await mkdir(folder,{recursive:true})
const errors=[]
const app=await electron.launch({...(live ? {executablePath:join(live,'Jiggle Workshop.exe'),args:[]} : {args:[process.cwd()]}),env:{...process.env,WORKSHOP_TEST:'1'}})
try {
 const page=await app.firstWindow()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
 await page.reload()
 await page.waitForSelector('#demo',{timeout:8000})
 await app.evaluate(({BrowserWindow,dialog},[file,w,h])=>{
    const win=BrowserWindow.getAllWindows()[0]
    if(win.isVisible())throw Error('test visible')
    win.setContentSize(+w,+h)
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})
    dialog.showMessageBoxSync=()=>1
 },[project,width,height])
 const snap=async name=>{
    await page.waitForTimeout(350)
    if(mode!=='check') await page.screenshot({path:join(folder,name+'.png'),timeout:8000})
    const info=await page.evaluate(()=>{
     const aside=document.querySelector('aside')
     return {window:[innerWidth,innerHeight],sidebar:[aside.clientHeight,aside.scrollHeight,aside.clientWidth,aside.scrollWidth],wide:[...document.querySelectorAll('button,input,select,header,footer,label,span')].filter(el=>el.offsetWidth&&el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className||el.tagName),status:document.querySelector('#status').textContent}
    })
    console.log(name,JSON.stringify(info))
 }
 await snap('start')
 if (tag!=='before') {
   assert(await page.evaluate(()=>{
     const c=document.querySelector('.start-mesh')
     if(!c)return false
     const ctx=c.getContext('2d')
     const data=ctx.getImageData(0,0,c.width,c.height).data
     let lit=0
     for(let i=3;i<data.length;i+=4*37)if(data[i]>100)lit++
     return lit>c.width*c.height/37*.035
   }),'fabric did not render')
 }
 await page.locator('#open').click()
 await page.waitForFunction(()=>document.querySelector('#empty').style.display==='none',null,{timeout:9000}).catch(async e=>{throw Error(await page.locator('#status').innerText()+' '+e.message)})
 await snap('initial')
 await page.locator('#tabBones').click()
 await snap('bones')
 if(tag==='before')await writeFile(join(folder,'sidebar.html'),await page.locator('aside').innerHTML())
 for(const id of ['Weights','Check']){
   await page.locator('#tab'+id).click({timeout:3000})
   await snap(id.toLowerCase())
 }
 if(mode==='full'||mode==='check'){
   await page.locator('#simulate').click({timeout:3000})
   await page.waitForSelector('#simulate.active',{timeout:5000})
   await page.locator('#simulate').click({timeout:3000})
   await page.locator('#tabWeights').click()
   await page.locator('#gradient').click()
   await snap('gradient')
   await page.locator('#tabBones').click()
   await page.locator('#keys').click()
   await snap('help')
   await page.keyboard.press('Escape')
   await page.locator('#fitView').click()
   const inspect=()=>page.evaluate(()=>window.workshopInspect())
   const before=await inspect()
   await page.locator('#zoomIn').click()
   await page.waitForTimeout(120)
   assert.notDeepEqual((await inspect()).cameraWorld,before.cameraWorld)
   await page.keyboard.press('f')
   await page.locator('#gridView').click()
   assert(await page.locator('#stage.plain').count())
   await page.locator('#gridView').click()
   await page.keyboard.press('F1')
   assert(await page.locator('.shortcuts').isVisible())
   await page.keyboard.press('Escape')
   await page.locator('#tabCheck').click()
   await page.locator('#tryOn').check()
   await page.waitForSelector('#fittingOptions')
   await snap('fitting')
   await page.locator('#tryOn').uncheck()
   const saved=join(folder,'roundtrip.jiggle.json')
   await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file})},saved)
   await page.keyboard.press('Control+s')
   await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Проект сохранён'),null,{timeout:9000})
   const data=JSON.parse(await readFile(saved,'utf8'))
   for(const key of ['bones','mask','skinIndices','skinWeights','settings','geometry'])assert.deepEqual(data[key],before.project[key],key)
   const initial=JSON.parse(await readFile(project,'utf8'))
   for(const key of ['bones','mask','skinIndices','skinWeights','geometry'])assert.deepEqual(data[key],initial[key],key+' differs from original')
   await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})},saved)
   page.once('dialog',dialog=>dialog.accept())
   await page.locator('#open').click()
   await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Проект восстановлен'),null,{timeout:9000})
   assert.deepEqual((await inspect()).project.bones,data.bones)
   console.log('PASS fit, preview, save to new file, integrity of cape, reopen')
 }
 assert.deepEqual(errors,[])
}finally{await app.close()}
