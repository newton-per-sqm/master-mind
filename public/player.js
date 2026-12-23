import { label, t } from './i18n.js'
import { validCombatMessage, attackResult, weapons, weaponName } from './exchange.js'
import { check } from './combat.js'
import { columns, field, number, select, tick } from './forms.js'

const notice = document.getElementById('combatNotice')
const panel = document.getElementById('playerCombat')
const queue = []
const seen = new Set()

export function clearCombat() {
  queue.length = 0
  seen.clear()
  label(notice, '')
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
    label(notice, kind === 'outcome' ? 'GM confirmed · {0} damage to your target.' :
      'Action reversed by the GM. Check your sheet for any correction.', msg.amount)
    return
  }
  // Keep the accepted D100 and weapon with this one request, including across language changes.
  const turn = {}
  queue.push({ key, run: () => {
    const answer = fields => {
      if (queue[0]?.key !== key || !peer.admitted) return
      peer.send({type:'combatReply',kind,encounter,request,...fields})
      queue.shift()
      display()
    }
    if (kind === 'hit') {
      panel.innerHTML = `<span class="eyebrow">${t('GM confirmed')}</span><h2>${t('{0} damage', msg.amount)}</h2>
        <p>${msg.before} → ${msg.after} ${t('HP')} · ${t('Record this on your sheet.')}</p>
        <button type="button">${t('Acknowledge')}</button>`
      panel.querySelector('button').onclick = () => answer({status:'manual'})
    } else if (turn.hit) damageForm(msg, turn.hit, roll, answer)
    else actionForm(msg, roll, answer, turn)
  } })
  if (queue.length === 1) display()
}

function display() {
  panel.replaceChildren()
  panel.hidden = !queue.length
  queue[0]?.run()
  if (!panel.hidden) panel.scrollIntoView({block:'nearest'})
}

// Rebuild the current prompt in place without submitting, rerolling or losing inputs.
export function refreshCombat() {
  if (!queue.length) return
  const form = panel.querySelector('form')
  queue[0].run()
  if (!form) return
  const next = panel.querySelector('form')
  if (!next) return
  for (const input of form.elements) {
    if (!input.name || (input.name === 'skill' && input.value === input.defaultValue)) continue
    const field = next.elements[input.name]
    if (input.type === 'checkbox') field.checked = input.checked
    else field.value = input.value
  }
  next.dispatchEvent(new Event('input'))
}

function finishAction(msg, result, answer) {
  const attack = msg.kind === 'attack'
  label(notice, () => weaponName({ ...result, kind:msg.kind })+' · '+t('D100')+' '+result.die+' / '+result.value+
    (attack ? ' · '+t(check(result.die,result.value))+
      (result.dice.length ? ' · '+result.count+t('D10')+' ['+result.dice.join(', ')+']' : '')+
      ' · '+t('{0} damage proposed', attackResult(result).damage) : ' · '+t('Sent to GM')))
  answer(result)
}

function damageForm(msg, hit, roll, answer) {
  const target = msg.targets[hit.target]
  panel.innerHTML = `<span class="eyebrow">${t('Your turn · Round {0}', msg.round)}</span>
    <h2>${t(check(hit.die,hit.value))} · ${t('D100')} ${hit.die} / ${hit.value}</h2>
    <p></p><button type="button">${t('Roll damage')} · ${hit.count}${t('D10')}</button>`
  panel.querySelector('p').textContent = weaponName({...hit,kind:msg.kind})+' → '+target
  panel.querySelector('button').onclick = () => {
    if (queue[0]?.key !== msg.encounter + msg.request || hit.dice.length) return
    hit.dice = Array.from({length:hit.count},()=>roll(10))
    finishAction(msg,hit,answer)
  }
}

function actionForm(msg, roll, answer, turn) {
  const attack = msg.kind === 'attack'
  panel.innerHTML = `<form>
    <span class="eyebrow">${attack ? t('Your turn · Round {0}', msg.round) : t('Incoming attack')}</span>
    <h2>${attack?t('Choose your attack'):t('Parry requested')}</h2>
    ${attack ? select(t('Target'),'target',msg.targets.map((name,i)=>[i,name]))+
      select(t('Weapon'),'preset',weapons.map(([name],i)=>[i,t(name)]))+
      field(t('Weapon name'),'custom')+columns(number(t('D10s'),'count',1,1,100),number('Bonus','bonus',0,-10000,10000))+
      tick(t('Blood rage · double damage'),'rage') : field(t('Skill'),'skill',t('Action'),true)}
    ${number(attack?t('Attack value incl. modifiers'):t('Parry value incl. modifiers'),'value','',0,100)}
    ${tick(t('Physical dice'),'physical')}
    ${number(t('D100'),'die','',1,100,false)}
    ${attack?`<label>${t('Damage dice · individual D10s')}<input name="dice" maxlength="400"></label>`:''}
    <small>${t('The GM sees your selection, values and dice.')}</small>
    <p role="alert"></p>
    <div class="actions"><button></button><button type="button" class="outline">${t('Pass')}</button></div>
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
        el.die.validity.valid && el.value.validity.valid && !check(+el.die.value,+el.value.value).toLowerCase().includes('miss'))
    }
    submit.textContent = physical ? t('Send result') : attack ? t('Roll attack') : t('Roll parry')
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
    if (turn.hit || !form.isConnected) return
    const physical = el.physical.checked
    const preset = attack ? el.custom.disabled : el.skill.value === el.skill.defaultValue
    const weapon = attack ? (preset ? weapons[+el.preset.value][0] : el.custom.value) : (preset ? 'Action' : el.skill.value)
    if (!weapon.trim() || weapon.length > 80) {
      error.textContent = t('Enter a name of up to 80 characters.')
      return
    }
    const result = { weapon, preset, physical, value:+el.value.value, die:physical ? +el.die.value : roll(100) }
    const outcome = check(result.die,result.value)
    if (attack) {
      Object.assign(result,{ target:+el.target.value, count:+el.count.value, bonus:+el.bonus.value,
        rage:el.rage.checked, dice:[] })
      if (!outcome.toLowerCase().includes('miss')) {
        if (!physical) {
          turn.hit = result
          display()
          return
        }
        result.dice = el.dice.value.trim().split(/[\s,+]+/).map(Number)
        if (result.dice.length !== result.count || !result.dice.every(n=>Number.isInteger(n) && n>=1 && n<=10)) {
          error.textContent = t('Enter {0} D10 values between 1 and 10.', result.count)
          return
        }
      }
    }
    finishAction(msg,result,answer)
  }
}
