import { validCombatMessage, attackResult } from './exchange.js'
import { check } from './combat.js'
import { columns, field, number, select, tick } from './forms.js'

const weapons = [['Unarmed',1],['Knife',2],['Sword',5],['Pistol',7],['Other',1]]
const notice = document.getElementById('combatNotice')
const panel = document.getElementById('playerCombat')
const queue = []
const seen = new Set()

export function clearCombat() {
  queue.length = 0
  seen.clear()
  notice.textContent = ''
  panel.hidden = true
  panel.replaceChildren()
}

export function receiveCombat(peer, msg, roll) {
  if (!validCombatMessage(msg)) return
  const { kind, encounter, request } = msg
  const key = encounter + request
  if (kind === 'cancel') {
    const index = queue.findIndex(q => q.key === key)
    if (index >= 0) queue.splice(index, 1)
    if (index === 0) display()
    return
  }
  if (seen.has(key)) return
  seen.add(key)
  if (kind === 'outcome' || kind === 'correction') {
    notice.textContent = kind === 'outcome' ? 'GM confirmed · ' + msg.amount + ' damage to your target.' :
      'Action reversed by the GM. Check your sheet for any correction.'
    return
  }
  queue.push({ key, run: () => {
    const answer = fields => {
      if (queue[0]?.key !== key || !peer.admitted) return
      peer.send({type:'combatReply',kind,encounter,request,...fields})
      queue.shift()
      display()
    }
    if (kind === 'hit') {
      panel.innerHTML = `<span class="eyebrow">GM confirmed</span><h2>${msg.amount} damage</h2>
        <p>${msg.before} → ${msg.after} HP · Record this on your sheet.</p>
        <button type="button">Acknowledge</button>`
      panel.querySelector('button').onclick = () => answer({status:'manual'})
    } else actionForm(msg, roll, answer)
  } })
  if (queue.length === 1) display()
}

function display() {
  panel.replaceChildren()
  panel.hidden = !queue.length
  queue[0]?.run()
  if (!panel.hidden) panel.scrollIntoView({block:'nearest'})
}

function actionForm(msg, roll, answer) {
  const attack = msg.kind === 'attack'
  panel.innerHTML = `<form>
    <span class="eyebrow">${attack ? 'Your turn · Round '+msg.round : 'Incoming attack'}</span>
    <h2>${attack?'Choose your attack':'Parry requested'}</h2>
    ${attack ? select('Target','target',msg.targets.map((name,i)=>[i,name]))+
      select('Weapon','preset',weapons.map(([name],i)=>[i,name]))+
      field('Weapon name','custom')+columns(number('D10s','count',1,1,100),number('Bonus','bonus',0,-10000,10000))+
      tick('Blood rage · double damage','rage') : field('Skill','skill','Action',true)}
    ${number(attack?'Attack value incl. modifiers':'Parry value incl. modifiers','value','',0,100)}
    ${tick('Physical dice','physical')}
    ${number('D100','die','',1,100,false)}
    ${attack?'<label>Damage dice · individual D10s<input name="dice" maxlength="400"></label>':''}
    <small>The GM sees your selection, values and dice.</small>
    <p role="alert"></p>
    <div class="actions"><button></button><button type="button" class="outline">Pass</button></div>
    </form>`
  const form = panel.firstElementChild
  const el = form.elements
  const error = form.querySelector('[role=alert]')
  const submit = form.querySelector('button')
  const toggle = (input, visible) => {
    input.disabled = !visible
    input.closest('label').hidden = !visible
  }
  const update = () => {
    error.textContent = ''
    const physical = el.physical.checked
    toggle(el.die,physical)
    el.die.required = physical
    if (attack) {
      toggle(el.custom,el.preset.value === '4')
      el.custom.required = !el.custom.disabled
      toggle(el.dice,physical && el.die.value !== '' && el.value.value !== '' &&
        el.die.validity.valid && !check(+el.die.value,+el.value.value).toLowerCase().includes('miss'))
    }
    submit.textContent = physical ? 'Send result' : attack ? 'Roll attack' : 'Roll parry'
  }
  if (attack) el.preset.onchange = () => {
    el.count.value = weapons[+el.preset.value][1]
    el.bonus.value = 0
    update()
  }
  form.oninput = update
  update()
  form.querySelector('[type=button]').onclick = () => answer({declined:true})
  form.onsubmit = e => {
    e.preventDefault()
    const physical = el.physical.checked
    const weapon = attack ? (el.custom.disabled ? weapons[+el.preset.value][0] : el.custom.value) : el.skill.value
    if (!weapon.trim() || weapon.length > 80) {
      error.textContent = 'Enter a name of up to 80 characters.'
      return
    }
    const result = { weapon, physical, value:+el.value.value, die:physical ? +el.die.value : roll(100) }
    const outcome = check(result.die,result.value)
    if (attack) {
      Object.assign(result,{ target:+el.target.value, count:+el.count.value, bonus:+el.bonus.value,
        rage:el.rage.checked, dice:[] })
      if (!outcome.toLowerCase().includes('miss')) {
        result.dice = physical ? el.dice.value.trim().split(/[\s,+]+/).map(Number) :
          Array.from({length:result.count},()=>roll(10))
        if (result.dice.length !== result.count || !result.dice.every(n=>Number.isInteger(n) && n>=1 && n<=10)) {
          error.textContent = 'Enter '+result.count+' D10 values between 1 and 10.'
          return
        }
      }
    }
    notice.textContent = weapon+' · D100 '+result.die+' / '+result.value+
      (attack ? ' · '+outcome+' · '+attackResult(result).damage+' damage proposed' : ' · Sent to GM')
    answer(result)
  }
}
