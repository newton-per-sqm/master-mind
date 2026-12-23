import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createLobby } from '../server.js'
import { discovery } from '../discovery.js'
import { adb, prepare, find, tap, toggleShare, screen, throwDice } from './device.js'
import { browserCombat, androidAttack } from './player-combat.js'

const legacy = process.argv.includes('--legacy')
const android = legacy || process.argv.includes('--android')
const host = android ? process.env.TEST_HOST : '127.0.0.1'
if (!host) throw Error('Set TEST_HOST to the test LAN interface.')
const stun = android ? await discovery(host) : null
const { server, sockets } = createLobby({ stun:stun?.url })
const browser = await chromium.launch()
const errors=[]
const page = async () => {
  const p=await browser.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror',err=>errors.push(err))
  return p
}
const gm=await page(), guest=await page(), other=await page()
const button = (root,name) => root.getByRole('button',{name,exact:true})
const open = gm.locator('#editor')
const turns = gm.locator('[data-combatant]')
const turn = name => turns.filter({has:gm.locator('strong',{hasText:name})})
const sent=[]
try {
  server.listen(0,host)
  await once(server,'listening')
  await gm.addInitScript(() => {
    window.outbound=[]
    const original=RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send=function(data){
      window.outbound.push(JSON.parse(data))
      return original.call(this,data)
    }
  })
  gm.on('websocket',socket=>socket.on('framesent',({payload})=>sent.push(JSON.parse(payload).type)))
  await gm.goto('http://'+host+':'+server.address().port)
  await button(gm,'Play example').click()
  assert.deepEqual(sent,[])
  await gm.locator('.scene[data-do=jump]').last().click()
  await button(gm,'Invite party').click()
  await gm.locator('#invite').waitFor()
  const link=await gm.locator('#link').inputValue()
  for (const [p,name] of [[guest,'Finn'],[other,'Liv']]) {
    await p.goto(link)
    await p.locator('#name').fill(name)
    await p.locator('#join').click()
    await gm.locator('article').filter({hasText:name}).locator('.accept').click()
    await p.locator('#throw').waitFor()
  }
  if (android) {
    await prepare(link,true)
    await tap(/^(Join table|Tisch beitreten)$/)
    await gm.locator('article[data-client="Hero Dossier"] .accept').click({timeout:30000})
    await find(/^(Connected|Verbunden)$/)
    if (process.argv.includes('--modes')) await find(/^(Game mode 3 · Connected play|Spielmodus 3 · Digital)$/)
    await toggleShare()
    await gm.waitForFunction(()=>document.querySelector('.hero'))
    console.log('Android direct path:',await gm.locator('article[data-client="Hero Dossier"] small').innerText())
  }
  await gm.locator('#toggle').click()
  await gm.locator('#invite').waitFor({state:'hidden'})
  await new Promise(resolve=>{ server.close(resolve); server.closeAllConnections() })
  await stun?.stop()
  await gm.locator('#adventureTab').click()
  await button(gm,'+ Paper player').click()
  await open.locator('[name=label]').fill('Kestrel')
  await button(open,'Add player').click()
  await button(gm,'Start combat').click()
  assert.equal(await open.locator(':checked').count(),0)
  await button(open,'Request initiative').click()
  assert.match(await open.getByRole('alert').innerText(),/Select/)
  for(const name of ['Finn','Kestrel','Wolves · all',...(android?['Mara Falk']:[])]) {
    await open.getByLabel(name).check()
  }
  await button(open,'Request initiative').click()
  await guest.locator('#initiative').waitFor()
  assert.equal(await other.locator('#initiative').isVisible(),false)
  assert.equal(await turn('Liv').count(),0)
  await guest.locator('[name=actionValue]').fill('14')
  await guest.locator('[name=die]').fill('5')
  await button(guest,'Send result').click()
  await turn('Finn').getByText('19',{exact:true}).waitFor()
  await button(gm,'Roll for selected NPCs').click()
  if (android) {
    if (legacy) {
      await tap(/^(Characters|Charaktere)$/)
      await tap(/^(Play|Spielen)$/)
      await find(/^Mara Falk$/)
      await adb('shell','input','swipe','510','1750','510','360','300')
      await tap(/^Initiative$/)
      await tap(/^(Roll initiative|Initiative würfeln)$/)
      await gm.waitForFunction(()=>document.querySelectorAll('#feed li').length===2)
      await button(turn('Mara Falk'),'Enter / roll').click()
      await open.locator('[name=method]').selectOption({index:3})
      await button(open,'Apply').click()
    } else {
      if (process.argv.includes('--modes')) {
        await find(/^(Roll initiative|Initiative würfeln)$/)
        await tap(/^(Physical dice|Echte Würfel)$/)
        await find(/^(Send result|Ergebnis senden)$/)
        await tap(/^Digital$/)
      }
      await tap(/^(Roll initiative|Initiative würfeln)$/)
      if (process.argv.includes('--tray')) {
        await throwDice()
        await tap(/^(Send result|Ergebnis senden)$/)
      }
    }
    await button(turn('Mara Falk'),'Correct').waitFor()
    const value=await turn('Mara Falk').locator('b').innerText()
    assert.equal(value,await gm.locator('#feed b').first().innerText())
    assert.match(await turn('Mara Falk').innerText(),/HP · Active/)
    console.log('Android initiative matches GM feed:',value,legacy?'legacy assignment':'targeted prompt')
  }
  await button(turn('Kestrel'),'Enter / roll').click()
  await open.locator('[name=method]').selectOption('physical')
  await open.locator('[name=die]').fill('5')
  await open.locator('[name=aptitude]').fill('14')
  await button(open,'Apply').click()
  await button(turn('Kestrel'),'Tie ↑').click()
  await button(turn('Wolf 2'),'Correct').click()
  await open.locator('[name=method]').selectOption('total')
  await open.locator('[name=total]').fill('35')
  await button(open,'Apply').click()
  await button(gm,'Start round 1').click()
  await button(gm,'Add participants').click()
  await open.getByLabel('Liv').check()
  await button(open,'Request initiative').click()
  await other.locator('#initiative').waitFor()
  assert.ok(await guest.locator('#initiative').isHidden())
  await button(turn('Liv'),'Enter / roll').click()
  await open.locator('[name=method]').selectOption('total')
  await open.locator('[name=total]').fill('27')
  await button(open,'Apply').click()
  await other.locator('#initiative').waitFor({state:'hidden'})
  assert.match(await turn('Liv').innerText(),/Next round/)
  assert.equal(await turn('Finn').locator('b').innerText(),'19')
  await gm.locator('.scene').first().click()
  await gm.locator('.scene').last().click()
  await guest.locator('#die').selectOption('10')
  await guest.locator('#throw').click()
  await gm.waitForFunction(()=>document.querySelector('#feed small')?.textContent.includes('Free roll'))
  await gm.locator('[data-do=expand]').first().click()
  const wolf=gm.locator('.npc').filter({hasText:'Wolf 2'})
  await button(wolf,'Damage / heal').click()
  await open.locator('[name=source]').selectOption({index:2})
  const loss=Number(await guest.locator('#feed b').first().innerText())
  assert.equal(await open.locator('[name=amount]').inputValue(),String(loss))
  await button(open,'Apply').click()
  assert.ok((await wolf.innerText()).includes((30-loss)+'/30 HP'))
  await button(wolf,'Undo HP').click()
  await button(wolf,'Damage / heal').click()
  assert.equal(await open.locator('[name=source] option').count(),2)
  await button(open,'Close').click()
  if (android && !legacy) {
    const hp=Number(await gm.locator('.hero progress').getAttribute('value'))
    await button(gm,'Assign attacks').click()
    await open.locator('[name=shared]').selectOption({label:'Mara Falk'})
    await open.getByLabel('Wolf 1').check()
    await open.locator('fieldset').filter({hasText:'Wolf 1'}).locator('select').last().selectOption({label:'Finn'})
    await button(open,'Queue attacks').click()
    assert.match(await turn('Wolf 1').innerText(),/→ Finn/)
    await button(gm,'Resolve').click()
    assert.equal(await open.locator('[name=hp]').inputValue(),String(hp))
    await toggleShare()
    await open.waitFor({state:'hidden'})
    assert.match(await turn('Mara Falk').innerText(),/HP unknown/)
    await button(gm,'Resolve').click()
    assert.equal(await open.locator('[name=hp]').inputValue(),'')
    await button(open,'Close').click()
    await toggleShare()
    await gm.waitForFunction(()=>document.querySelector('.hero'))
    await button(gm,'Resolve').click()
    await open.locator('[name=hit]').fill('38')
    const interactive = await button(open,'Ask player to parry').isVisible()
    if (process.argv.includes('--interactive')) assert.ok(interactive,'Interactive combat was not negotiated')
    if (interactive) {
      await button(open,'Ask player to parry').click()
      await find(/^(Parry requested|Parade angefordert)$/)
      await tap(/^(Pass|Passen)$/)
      await open.getByText('Player declined.').waitFor()
    }
    await open.locator('[name=dice]').fill('1 2')
    await button(open,'Confirm action').click()
    assert.match(await turn('Mara Falk').innerText(),/Update player sheet/)
    if (interactive) {
      await find(/^(5 damage|5 Schaden)$/)
      await tap(/^(Apply damage|Schaden übernehmen)$/)
      await gm.getByText(/Applied in Hero Dossier/).waitFor()
    }
    await tap(/^(Characters|Charaktere)$/)
    await tap(/^(Play|Spielen)$/)
    if (!interactive) await tap(/^−5$/)
    await gm.waitForFunction(old=>document.querySelector('.hero progress').value===old-5,hp)
    assert.match(await turn('Mara Falk').innerText(),new RegExp((hp-5)+' HP'))
    assert.doesNotMatch(await turn('Mara Falk').innerText(),/Update player sheet|conflict/)
    const downloading=gm.waitForEvent('download')
    await button(gm,'GM backup').click()
    const data=await readFile(await (await downloading).path(),'utf8')
    assert.doesNotMatch(data,/Mara Falk|Finn|Liv|Cartographer|Climbing|heroId|join#|"request"|"sheet"/)
    assert.equal(JSON.parse(data).book.combat.events.at(-1).damage,5)
    await tap(/^\+5$/)
    console.log('PASS split pack, revocation mid-attack, matching HP update and private backup')
    if (interactive) await androidAttack(gm)
  }
  const outbound=await gm.evaluate(()=>window.outbound)
  const requests=outbound.filter(m=>m.type==='initiative')
  assert.equal(requests.length,android&&!legacy?3:2)
  for(const m of requests) assert.deepEqual(Object.keys(m).sort(),['encounter','request','type'])
  if (!android) {
    await browserCombat(gm,guest,other)
    // Let a real direct response arrive after a manual replacement.
    await other.evaluate(()=>{
      const send=RTCDataChannel.prototype.send
      RTCDataChannel.prototype.send=function(data) {
        if (JSON.parse(data).type==='initiativeResult') {
          window.release=()=>send.call(this,data)
          return
        }
        send.call(this,data)
      }
    })
    await button(turn('Liv'),'Remove').click()
    await button(gm,'Add participants').click()
    await open.getByLabel('Liv').check()
    await button(open,'Request initiative').click()
    await other.locator('[name=actionValue]').fill('8')
    await button(other,'Roll initiative').click()
    await other.waitForFunction(()=>window.release!==undefined)
    await button(turn('Liv'),'Enter / roll').click()
    await open.locator('[name=method]').selectOption('total')
    await open.locator('[name=total]').fill('34')
    await button(open,'Apply').click()
    await other.evaluate(()=>{window.release();window.release()})
    await other.locator('#throw').click()
    await gm.waitForFunction(()=>document.querySelector('#feed strong').textContent==='Liv')
    assert.equal(await turn('Liv').locator('b').innerText(),'34')
    await button(turn('Liv'),'Remove').click()
    await button(gm,'Add participants').click()
    await open.getByLabel('Liv').check()
    await button(open,'Request initiative').click()
    await other.locator('#initiative').waitFor()
    await other.locator('#leave').click()
    await gm.waitForFunction(()=>document.querySelector('article[data-state=failed]'))
    const manual=turns.filter({hasText:'Needs initiative'})
    assert.equal(await manual.count(),1)
    await button(manual,'Enter / roll').click()
    await open.locator('[name=method]').selectOption('total')
    await open.locator('[name=total]').fill('28')
    await button(open,'Apply').click()
    assert.equal(await manual.count(),0)
    assert.equal(await turns.filter({hasText:'28'}).count(),1)
    console.log('PASS late duplicate digital responses and manual completion after a real disconnect')
  }
  assert.ok(sent.every(t=>['create','offer'].includes(t)))
  assert.deepEqual(errors,[])
  console.log('PASS selected requests, mixed dice, tie, late participant, cancellation and closed signaling')
} catch(error) {
  console.error(error.message.replace(/join#[\w-]+/g,'join#[redacted]'))
  console.error(await gm.locator('#battle, #editor[open]').allInnerTexts(),errors)
  if (android) console.error((await screen()).map(n=>n.text).filter(s=>s && !s.includes('#')).slice(0,25))
  process.exitCode=1
} finally {
  if (server.listening) { server.close(); await stun?.stop() }
  for(const s of sockets.clients) s.terminate()
  sockets.close()
  await browser.close()
}
