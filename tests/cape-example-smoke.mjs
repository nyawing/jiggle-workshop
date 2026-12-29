import { _electron as electron } from 'playwright'
import { mkdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const root = process.env.WORKSHOP_EXE_DIR
const out = resolve('../ui', process.argv[2] || 'cape-example')
const project = join(out, 'my-cape.jiggle.json')
const zip = join(out, 'my-cape.zip')
const template = resolve('public/examples/cape.jiggle.json')
const reference = JSON.parse(await readFile(template, 'utf8'))
await mkdir(out, {recursive:true})
const app = await electron.launch({
    ...(root ? {executablePath:join(root, 'Jiggle Workshop.exe'),args:[]} : {args:[process.cwd()]}),
    env:{...process.env,WORKSHOP_TEST:'1'}
})
const errors = []
try {
    const page = await app.firstWindow()
    page.setDefaultTimeout(14000)
    page.on('pageerror', e => errors.push(e.message))
    await page.context().setOffline(true)
    await app.evaluate(({BrowserWindow, dialog}, path) => {
        const win = BrowserWindow.getAllWindows()[0]
        if(win.isVisible()) throw Error('test must run hidden')
        win.setContentSize(980, 650)
        dialog.showMessageBoxSync = () => 1
        dialog.showOpenDialog = async () => ({canceled:false,filePaths:[path]})
    }, project)
    const status = async prefix => page.waitForFunction(text =>
        document.querySelector('#status').textContent.startsWith(text), prefix)
    const target = file => app.evaluate(({dialog}, file) => {
        dialog.showSaveDialog = async () => ({canceled:false,filePath:file})
    },file)
    const snap = async name => {
        await page.waitForTimeout(250)
        await page.screenshot({path:join(out,name+'.png')})
    }
    const inspect = () => page.evaluate(() => window.workshopInspect())
    const click = id => page.locator('#'+id).click()
    await page.waitForSelector('#sampleCape')
    await snap('start')
    assert(await page.locator('#empty').evaluate(el => el.scrollHeight <= el.clientHeight))
    assert.equal((await page.locator('#sampleCape').innerText()).trim(),'Плащ')
    await click('sampleCape')
    await status('Плащ · WASD')
    assert.equal((await page.locator('#label').innerText()).trim(),'Плащ')
    await snap('worn')
    const initial = await inspect()
    assert(initial.running && initial.fitting.enabled)
    assert.equal(initial.project.settings.clothPreview,true)
    assert.equal(initial.worldBones.length,26)
    assert(await page.locator('#exportCloth').isVisible())
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.workshopInspect().fitting.keys.includes('KeyW'))
    await page.waitForTimeout(380)
    const moving = await inspect()
    await page.keyboard.up('w')
    assert.notDeepEqual(moving.fitting.position,initial.fitting.position)
    const offset = s => s.worldBones[15].map((n,i) => n-s.worldBones[11][i])
    assert(Math.hypot(...offset(moving).map((n,i)=>n-offset(initial)[i])) > .003)
    await page.keyboard.press('Space')
    await page.waitForFunction(y => window.workshopInspect().fitting.position[1] > y+.05,initial.fitting.position[1])
    await click('tabWeights')
    await page.keyboard.press('h')
    assert(await page.locator('#weightHeatmap').isChecked())
    await page.locator('#allWeightOverview').check()
    await snap('weights')
    assert(!(await inspect()).fitting.enabled)
    await click('tabBones')
    assert.equal(await page.locator('.chain-tree button').count(),5)
    await click('tabCheck')
    await target(project)
    await page.keyboard.press('Control+s')
    await status('Проект сохранён')
    const copy = JSON.parse(await readFile(project,'utf8'))
    for (const key of ['name','geometry','bones','skinIndices','skinWeights','mask','attachments','texture','sourceBase64','sourceHash','partNames'])
        assert.deepEqual(copy[key],reference[key], key)
    assert.deepEqual(copy.settings,initial.project.settings)
    await target(zip)
    await click('exportCloth')
    await status('Готовый jiggle-предмет')
    assert.equal((await readFile(zip)).toString('ascii',0,2),'PK')
    page.once('dialog',d=>d.accept())
    await click('open')
    await status('Проект восстановлен')
    assert.deepEqual((await inspect()).project.mask,reference.mask)
    assert.deepEqual(errors,[])
    console.log('PASS offline cape, fit, walk, moving hem, jump, weights, five chains, save, export ZIP, reopen')
} catch(e) {
    const page = await app.firstWindow()
    console.error(errors,await page.locator('#status').textContent(),String(e).slice(0,320),e.stack?.split('\n').slice(-3))
    process.exitCode=1
} finally {
    await app.close().catch(()=>{})
}