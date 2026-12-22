import { id } from './adventure.js'
import { t } from './i18n.js'
import { weaponName, attackResult, maxTargets, validReply } from './exchange.js'
import { damage, strike } from './combat.js'
import { esc, btn, edit, line, number, tick, select, columns } from './forms.js'

// Offers are short-lived. The adventure stores only the GM's final decisions.
export function interaction({ combat, linked, actor, active, name, change, draw, log, previousHP }) {
  const exposed = new Set()
  const receipts = new Map()
  const history = new Map()
  let offer, defense, feedback = ''
  const combatPeer = key => linked(key)?.combat ? linked(key) : null
  const targets = () => combat().order.filter(p => !p.delay && actor(p.id) && active(p.id)).map(p => p.id)
  const labels = keys => {
    const names = keys.map(k => Array.from(name(k).trim()).slice(0,36).join(''))
    return names.map((value,i) => names.indexOf(value) === names.lastIndexOf(value) ? value : value+' #'+(i+1))
  }
  const send = (peer, kind, data = {}) => {
    const msg = { type:'combat', kind, encounter:combat().id, request:id(), ...data }
    peer.send(msg)
    return { ...msg, peer }
  }
  function cancel(p) {
    if (p?.peer.admitted) p.peer.send({ type:'combat', kind:'cancel', request:p.request, encounter:p.encounter })
  }
  function cancelTurn() {
    cancel(offer)
    offer = null
    feedback = ''
  }
  function reset() {
    cancelTurn()
    cancelDefense()
    exposed.clear()
    // Confirmed damage remains actionable even if the GM closes the encounter.
    history.clear()
    receipts.clear()
  }
  function validTurn(p) {
    const c = combat()
    const current = new Set(targets())
    const names = labels(p.keys)
    return c?.id === p.encounter && c.round === p.round && c.turn === p.key &&
      active(p.key) && combatPeer(p.key) === p.peer &&
      p.keys.every((k,i) => exposed.has(k) && current.has(k) && names[i] === p.targets[i])
  }
  function sync() {
    if (offer && !validTurn(offer)) {
      cancelTurn()
      feedback = 'The turn or available targets changed. Offer the attack again if needed.'
    }
  }
  function startTurn() {
    cancelTurn()
    const c = combat(), key = c.turn, peer = combatPeer(key)
    if (!key || !peer || !active(key)) return
    const keys = targets().filter(k => exposed.has(k))
    if (!keys.length || keys.length > maxTargets) {
      feedback = 'Select up to {0} visible targets to invite an attack.'
      return
    }
    offer = { ...send(peer,'attack',{ round:c.round, targets:labels(keys) }), key, keys }
  }
  function setTargets() {
    if (offer?.result) throw Error('Review or cancel the submitted attack first.')
    const available = targets()
    edit(t('Player targets'),`<p>${t('Only checked NPC names appear on player turns. Changing this list cancels the current offer.')}</p>`+
      available.map(key => tick(name(key),'target',key,exposed.has(key))).join(''), (_,data) => {
        const keys = data.getAll('target')
        if (keys.length > maxTargets) throw Error(t('Select up to {0} targets.', maxTargets))
        exposed.clear()
        for (const k of keys) exposed.add(k)
        startTurn()
        draw()
      },t('Share targets'))
  }
  function receive(peer, msg) {
    if (!combat()) return
    if (msg.kind === 'hit') {
      const item = receipts.get(msg.request)
      if (!item || item.status || !validReply(msg,item,peer) || linked(item.key) !== peer) return
      item.status = msg.status
      draw()
      return
    }
    if (msg.kind === 'parry') {
      if (!defense || !validReply(msg,defense,peer) || linked(defense.key) !== peer ||
          !defense.form.isConnected || !defense.form.closest('dialog[open]')) return
      const done = defense
      defense = null
      if (!msg.declined) log(peer,msg)
      done.receive(msg)
      return
    }
    if (msg.kind !== 'attack' || !offer || offer.result || !validReply(msg,offer,peer) || !validTurn(offer)) return
    if (msg.declined) {
      feedback = 'Player passed.'
      offer = null
    } else {
      offer.result = msg
      log(peer,msg)
    }
    draw()
  }
  // The same confirmation and undo path serves paper and connected players.
  function applyPlayer(attacker, key, result, amount, physical, peer) {
    const n = actor(key), c = combat()
    if (c.turn !== attacker || !active(attacker) || !targets().includes(key)) {
      throw Error('The active player or target changed.')
    }
    const before = { hp:n.hp, condition:n.condition }
    const event = { id:id(), round:c.round, actor:attacker, target:key, move:0,
      damage:amount, parry:false, source:physical?'Physical · player':'Digital · player', result }
    if (amount) {
      previousHP.delete(key)
      n.hp = Math.max(0, n.hp - amount)
      n.condition = !n.hp ? 'Deceased' : n.hp < 10 || before.hp - n.hp > 60 ? 'Unconscious' : 'Wounded'
    }
    c.events.push(event)
    history.set(event.id,{ before, hp:n.hp, condition:n.condition, peer })
    if (peer) {
      offer = null
      feedback = 'Attack confirmed.'
      send(peer,'outcome',{amount})
    }
    change()
  }

  function paperAttack(key) {
    const choices = targets()
    if (key !== combat().turn || actor(key) || combatPeer(key) || !active(key) || !choices.length) {
      throw Error('This turn is no longer available.')
    }
    function calculate(d, showResult) {
      if (!choices.includes(d.target)) throw Error('The active player or target changed.')
      if (!d.die || !d.value) throw Error('Enter a D100 and a target.')
      const move = { value:+d.value, count:+d.count, bonus:+d.bonus }
      const result = strike(move, +d.die, +d.modifier, false)
      showResult?.(result)
      const dice = (d.dice ?? '').trim().split(/[,\s+]+/).map(Number)
      const amount = damage(move,result,{dice,attackerRage:d.rage})
      return { result, amount }
    }
    edit(t('Player attack')+' · '+name(key),
      select(t('Target'),'target',choices.map(k=>[k,name(k)]))+
      columns(number(t('Attack value'),'value','',0,100),number(t('Modifier'),'modifier',0,-100,100),
        number(t('Attack · D100'),'die','',1,100))+
      `<strong id="attackCheck"></strong><fieldset><legend>${t('Damage')}</legend>${columns(number(t('D10s'),'count',1,1,100),
        number('Bonus','bonus',0,-10000,10000))}
        <label>${t('D10 values')}<input name="dice" maxlength="400"></label>
        ${tick(t('Blood rage · double damage'),'rage')}</fieldset>
      <div id="damagePreview" class="sample" role="status"></div>`,
    d => {
      const { result, amount } = calculate(d)
      applyPlayer(key,d.target,result.result,amount,true)
    },t('Confirm attack'),form => {
      const preview = form.querySelector('#damagePreview')
      const submit = form.querySelector('button:not([type])')
      const check = form.querySelector('#attackCheck')
      const damageFields = form.querySelector('fieldset')
      form.oninput = () => {
        submit.disabled = true
        check.textContent = ''
        damageFields.hidden = true
        damageFields.disabled = false
        const d = Object.fromEntries(new FormData(form))
        try {
          const { result, amount } = calculate(d, roll => {
            const target = Math.min(100, Math.max(0,+d.value + +d.modifier))
            check.textContent = t(roll.result)+' · '+d.die+' / '+target
            damageFields.disabled = damageFields.hidden = !roll.damaging
          })
          const target = actor(d.target)
          preview.textContent = [t(result.result), t('{0} damage',amount),
            target.name+' · '+target.hp+' → '+Math.max(0,target.hp-amount)+' '+t('HP')].join(' · ')
          submit.disabled = false
        } catch (error) { preview.textContent = t(error.message) }
      }
      form.oninput()
    })
  }
  function review() {
    const p = offer
    if (!p?.result || !validTurn(p)) throw Error('This turn is no longer available.')
    const m = p.result, key = p.keys[m.target], n = actor(key)
    const { result, hit, multiplier, damage } = attackResult(m)
    const dice = hit ? ' · ['+m.dice.join(', ')+'] '+t('bonus')+' '+m.bonus+' × '+multiplier : ''
    edit(t('Review player attack'),`<p>${esc(name(p.key))} → ${esc(n.name)} · ${esc(weaponName(m))}</p>
      <p>${m.physical?t('Physical'):t('Digital')} · ${t('D100')} ${m.die} / ${m.value} · ${t(result)}${dice}</p>
      ${number(t('Final damage · includes all effects'),'amount',damage,0,hit ? 10000000 : 0)}
      <p id="afterHit" role="status"></p>`, d => {
      if (p !== offer || !validTurn(p)) throw Error('The active player or target changed.')
      applyPlayer(p.key,key,result,+d.amount,m.physical,p.peer)
    },t('Confirm attack'),form => {
      form.oninput = () => {
        form.querySelector('#afterHit').textContent = n.name+' · '+n.hp+' → '+Math.max(0,n.hp - Number(form.elements.amount.value))+' '+t('HP')
      }
      form.oninput()
    })
  }
  function undoPlayer(event) {
    const item = history.get(event.id), n = actor(event.target)
    if (!item || n.hp !== item.hp || n.condition !== item.condition || item.before.hp > n.maxHp) {
      throw Error('The NPC changed. Review HP manually.')
    }
    Object.assign(n,item.before)
    combat().events.pop()
    history.delete(event.id)
    if (item.peer && item.peer === linked(event.actor)) send(item.peer,'correction')
    feedback = 'Attack reversed.'
    change()
  }
  function notifyHit(action, before, amount) {
    const peer = combatPeer(action.target)
    if (!peer || amount <= 0) return
    const item = send(peer,'hit',{request:action.id, before, amount, after:Math.max(0,before-amount)})
    receipts.set(item.request,{ ...item, key:action.target })
  }
  function reverse(event) {
    const item = receipts.get(event.id)
    if (item && item.peer === linked(event.target)) {
      cancel(item)
      send(item.peer,'correction')
    }
    receipts.delete(event.id)
  }
  function receipt(event) {
    const item = receipts.get(event.id)
    if (!item) return ''
    if (item.status === 'applied') return ' · '+t('Applied in Hero Dossier')
    if (item.status === 'manual') return ' · '+t('Acknowledged')
    return item.peer.admitted ? ' · '+t('Awaiting acknowledgement') : ' · '+t('Disconnected')
  }
  function cancelDefense(form) {
    if (!defense || (form && form !== defense.form)) return
    cancel(defense)
    defense = null
  }
  function askDefense(key, form, receive) {
    const peer = combatPeer(key)
    if (!peer) throw Error('Player unavailable.')
    cancelDefense()
    defense = { ...send(peer,'parry'),key,form,receive }
    form.closest('dialog').addEventListener('close',()=>cancelDefense(form),{once:true})
  }
  function controls(key) {
    if (combat().turn !== key || !combatPeer(key) || !active(key)) return ''
    const m = offer?.result
    const summary = m ? weaponName(m)+' → '+offer.targets[m.target]+' · '+t(attackResult(m).result)+' · '+t('{0} damage', attackResult(m).damage) :
      offer ? t('Waiting for weapon and target…') : t(feedback, maxTargets)
    return `<div class="playerAction"><strong>${esc(summary)}</strong>${line(
      m ? btn(t('Review attack'),'reviewAttack',key,'') : '',
      offer ? btn(t('Cancel attack'),'cancelPlayer') : btn(t('Offer attack'),'offerPlayer'))}</div>`
  }
  return { receive, paperAttack, startTurn, setTargets, reset, controls, review, sync, notifyHit, receipt, reverse,
    askDefense, cancelDefense, undoPlayer, hasUndo:key => history.has(key), cancelTurn,
    awaitingReview:() => !!offer?.result,
    expose:(key,visible) => visible ? exposed.add(key) : exposed.delete(key) }
}
