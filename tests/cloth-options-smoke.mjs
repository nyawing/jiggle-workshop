import { _electron as electron } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const out = resolve('../ui', process.argv[2] || 'cloth-options')
await mkdir(out,{recursive:true})
const root = process.env.WORKSHOP_EXE_DIR
const app = await electron.launch({
    ...(root ? {executablePath:join(root,'Jiggle Workshop.exe'),args:[]} : {args:[process.cwd()]}),
    env:{...process.env,WORKSHOP_TEST:'1'}
})
const reference = JSON.parse(await readFile('public/examples/cape.jiggle.json','utf8'))
const errors=[]
try {
    const page=await app.firstWindow()
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(11000)
    await app.evaluate(({BrowserWindow,dialog})=>{
        const win=BrowserWindow.getAllWindows()[0]
        if(win.isVisible()) throw Error('Expected test window')
        win.setContentSize(1248,756)
        dialog.showMessageBoxSync=()=>1
    })
    const el=id=>page.locator('#'+id)
    const click=id=>el(id).click()
    const snap=async name=>{
        await page.waitForTimeout(250)
        await page.screenshot({path:join(out,name+'.png')})
    }
    const open=async (name,sample)=>{
        const path=join(out,name+'.jiggle.json')
        await writeFile(path,JSON.stringify({...sample,name}))
        await app.evaluate(({dialog},path)=>{
            dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]})
        },path)
        await click('open')
        await page.waitForFunction(n=>document.querySelector('#label').textContent===n && document.querySelector('#status').textContent.startsWith('Проект восстановлен'),name)
        await click('tabCheck')
    }
    page.on('dialog',d=>d.accept().catch(()=>{}))
    await page.waitForSelector('#sampleCape')
    await page.waitForFunction(()=>document.querySelector('.start-mesh')?.width>=850)
    await page.mouse.move(2,2)
    await snap('workshop')
    await click('demo')
    await click('tabCheck')
    await click('clothPreview')
    assert(!(await el('clothPreview').isChecked()))
    assert.match(await el('clothIssue').innerText(),/первую/)
    const sample=structuredClone(reference)
    delete sample.sourceBase64
    delete sample.sourceHash
    sample.settings.clothPreview=false
    sample.settings.motionMode='standard'
    sample.catalogType='hair'
    sample.itemType='hair'
    sample.attachments[0].name='HairAttachment'
    const one=structuredClone(sample)
    one.bones=one.bones.slice(0,6)
    one.activeChain=one.bones[1].name
    one.partNames={[one.activeChain]:'Край'}
    one.anchor=one.bones[1].position
    one.tip=one.bones[5].position
    one.mask.fill(0)
    one.skinIndices.fill(0)
    one.skinWeights=one.skinWeights.map((_,i)=>i%4 ? 0 : 1)
    await open('Одна цепочка',one)
    const before=await page.evaluate(()=>window.workshopInspect().project)
    await click('clothPreview')
    assert(!(await el('clothPreview').isChecked()))
    assert.match(await el('clothIssue').innerText(),/одна цепочка.*5.*вторую/)
    assert.deepEqual(await page.evaluate(()=>window.workshopInspect().project),before)
    await snap('one')
    const rect=structuredClone(one)
    rect.bones=structuredClone(sample.bones.slice(0,11))
    await open('Лента',rect)
    await click('clothPreview')
    assert.equal(await el('pinSize').innerText(),'2 × 5')
    const pin=i=>page.locator('#pinGrid button').nth(i)
    const pressed=()=>page.locator('#pinGrid [aria-pressed=true]').count()
    assert.equal(await pressed(),2)
    await pin(0).click()
    await pin(1).click()
    assert.equal(await pressed(),1)
    assert.match(await el('clothIssue').innerText(),/хотя бы одна/)
    await page.locator('[data-edge=left]').click()
    assert.equal(await pressed(),5)
    await pin(9).click()
    await page.keyboard.press('Control+z')
    assert.equal(await pressed(),5)
    await pin(8).hover()
    await page.waitForSelector('#pinMarker',{state:'visible'})
    await page.locator('.cloth-material summary').click()
    await el('fabric0').focus()
    await page.keyboard.press('ArrowRight')
    const saved=await page.evaluate(()=>window.workshopInspect().project)
    assert.deepEqual(saved.settings.clothMaterial,[51,50,50,50])
    await open('Лента 2',saved)
    assert.equal(await el('fabric0').inputValue(),'51')
    assert.deepEqual(await page.evaluate(()=>window.workshopInspect().project.settings.clothPins),saved.settings.clothPins)
    await click('simulate')
    await page.waitForSelector('#simulate.active')
    await pin(1).click()
    await page.waitForTimeout(300)
    assert.equal(await pressed(),6)
    assert(await page.locator('#simulate.active').count())
    await click('simulate')
    const odd=structuredClone(rect)
    odd.bones.pop()
    await open('Разная длина',odd)
    await click('clothPreview')
    assert.match(await el('clothIssue').innerText(),/число точек/)
    await open('Волосы',sample)
    await click('clothPreview')
    assert(await el('clothPreview').isChecked())
    assert.equal(await el('motionMode').inputValue(),'cape')
    assert(!(await el('clothIssue').isVisible()))
    assert(!(await el('exportCloth').isVisible()))
    assert.equal(await el('pinSize').innerText(),'5 × 5')
    await page.locator('[data-edge=corners]').click()
    assert.equal(await pressed(),2)
    if (await el('fabric0').isVisible()) await page.locator('.cloth-material summary').click()
    await pin(4).hover()
    await snap('pins')
    await page.locator('[data-edge=top]').click()
    assert.equal(await pressed(),5)
    await click('simulate')
    await page.waitForSelector('#simulate.active')
    await click('simulate')
    await click('clothPreview')
    assert(!(await el('clothPreview').isChecked()))
    assert(await el('simulate').isEnabled())
    sample.itemType='accessory'
    sample.catalogType='front'
    sample.attachments[0].name='BodyFrontAttachment'
    await open('Спереди', sample)
    await click('clothPreview')
    assert(await el('clothPreview').isChecked())
    await click('tryOn')
    await page.waitForSelector('#simulate.active')
    await page.waitForTimeout(400)
    assert(await page.evaluate(()=>window.workshopInspect().fitting.enabled))
    await click('tryOn')
    sample.bones[3].position[1]=sample.bones[2].position[1]
    await open('Высота',sample)
    await click('clothPreview')
    assert.match(await el('clothIssue').innerText(),/ниже/)
    assert(!(await el('clothPreview').isChecked()))
    await open('Плащ',reference)
    await page.locator('[data-edge=corners]').click()
    await pin(4).hover()
    await snap('cape-pins')
    await page.locator('.cloth-material summary').click()
    await el('fabric2').focus()
    await page.keyboard.press('End')
    const target=join(out,'panel.zip')
    await app.evaluate(({dialog},path)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:path})},target)
    await click('exportCloth')
    await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Готовый jiggle-предмет'))
    await app.evaluate(({dialog},path)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[path]})},target)
    await click('open')
    await page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('Проект восстановлен'))
    await click('tabCheck')
    assert.equal(await pressed(),2)
    assert.equal(await el('fabric2').inputValue(),'100')
    assert.deepEqual(errors,[])
    console.log('PASS 2x5, custom pins, undo, reload, unequal and single chains, 5x5, no side effects, hair, front, invalid height and automatic bend')
} catch(e) {
    const page=await app.firstWindow()
    console.error(errors,await page.locator('#status').textContent(),String(e).slice(0,300),e.stack?.split('\n').slice(-3))
    process.exitCode=1
} finally { await app.close().catch(()=>{}) }
