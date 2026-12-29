import {_electron as electron} from 'playwright'
import {mkdir, readFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve('../ui',process.argv[2] || 'controls')
await mkdir(dir,{recursive:true})
const path=join(dir,'practice.jiggle.json')
const root=process.env.WORKSHOP_EXE_DIR
const app=await electron.launch({...(root ? {executablePath:join(root,'Jiggle Workshop.exe'),args:[]} : {args:[process.cwd()]}),env:{...process.env,WORKSHOP_TEST:'1'}})
const errors=[]
try{
 const page=await app.firstWindow()
 page.setDefaultTimeout(5000)
 page.on('pageerror',e=>errors.push(e.message))
 await app.evaluate(({dialog,BrowserWindow},path)=>{
    const w=BrowserWindow.getAllWindows()[0]
    if(w.isVisible()) throw Error('visible test')
    w.setContentSize(1100,700)
    dialog.showSaveDialog=async()=>({canceled:false,filePath:path})
    dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]})
    dialog.showMessageBoxSync=()=>1
 },path)
 const click=id=>page.locator(id).click()
 const inspect=()=>page.evaluate(()=>window.workshopInspect())
 const shot=async tag=>{await page.waitForTimeout(150);await page.screenshot({path:join(dir,tag+'.png')})}
 await click('#sampleCloth')
 await page.waitForSelector('.chain-tree button')
 assert.equal(await page.locator('.chain-tree button').count(),5)
 await shot('sample')
 await click('.chain-tree button:first-child')
 assert.equal(await page.locator('#chainName').inputValue(),'Левый край')
 await page.locator('#chainName').fill('Тест')
 await page.locator('#chainName').press('Enter')
 assert.equal(await page.locator('.chain-tree button[aria-pressed=true] span').textContent(),'Тест')
 await click('#historyBack')
 assert.equal(await page.locator('#chainName').inputValue(),'Левый край')
 await page.selectOption('#boneSelect',{index:2})
 await click('.precise summary:text-is("Координаты")')
 await shot('coords')
 await click('.precise summary:text-is("Координаты")')
 const current=(await inspect()).project
 for(const axis of ['X','Y','Z']){
    const button='.orientation button[aria-label$="'+axis+'"]'
    for(const sign of [1,-1]){
       await click(button)
       await page.waitForTimeout(110)
       const {cameraWorld,cameraTarget}=await inspect(), i='XYZ'.indexOf(axis)
       assert((cameraWorld[12+i]-cameraTarget[i])*sign>1)
    }
 }
 assert.deepEqual((await inspect()).project,current)
 await click('#importLink')
 await page.waitForSelector('.import-dialog[open] #reference')
 await page.keyboard.press('Escape')
 assert(!await page.locator('#reference').isVisible())
 await click('#tabCheck')
 await click('#simulate')
 await page.waitForSelector('#simulate.active')
 await page.waitForTimeout(550)
 assert((await inspect()).running)
 await click('#simulate')
 await click('#tryOn')
 await page.waitForSelector('#fittingOptions')
 await page.waitForTimeout(250)
 await shot('fit')
 await click('#tryOn')
 await click('#exportMenu')
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Проект сохранён'),null,{timeout:8000})
 const saved=JSON.parse(await readFile(path,'utf8'))
 assert.equal(saved.bones.length,26)
 page.once('dialog',dialog=>dialog.accept())
 await click('#open')
 await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Проект восстановлен'),null,{timeout:8000})
 assert.deepEqual((await inspect()).project.bones,saved.bones)
 assert.deepEqual(errors,[])
 console.log('PASS practice, chains, rename, undo, point, camera XYZ +/- , import dialog, playback, fit, save, reopen')
}catch(e){
 const page=await app.firstWindow()
 console.log(await page.locator('#status').textContent(),errors)
 throw e
}finally{
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close().catch(()=>{})
}
