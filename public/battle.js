import { t } from './i18n.js'
import { weaponName } from './exchange.js'
import { rollName, rollKind } from './rolls.js'
import { id, byId, members, able } from './adventure.js'
import { conditionName, encounter, recruit, initiativeOrder, advance, matches, strike, damage, hurt, applyStrike, reconcile } from './combat.js'
import { esc, btn, field, number, tick, select, line, columns, edit } from './forms.js'
import { interaction } from './interaction.js'

const compact = (label,action,key) => btn(label,action,key,'mini outline')
const source = value => value === 'digital' ? 'GM roll' : 'Physical'
// Source and result strings remain in the original backup format.
const sourceName = value => value.split(' / ').map(key => t(key)).join(' / ')
const resultName = value => value.split(' · ').map(key => t(key)).join(' · ')
const condition = life => life ? life.hp+' '+t('HP')+' · '+conditionName(life.condition) : t('HP unknown')
const sum = (die,action,mod) => die+' + '+action+(mod ? ' '+(mod>0?'+ ':'− ')+Math.abs(mod) : '')

export function battle({ seats, roll, change, draw, log, previousHP, getBook, scene }) {
  // All connection identities, shared values, roll detail and consent stay in memory.
  const bindings = new Map(), life = new Map(), manual = new Map(), seen = new Map()
  const pending = new Map(), details = new Map(), rolls = [], undo = new Map()
  const book = getBook
  const connected = () => book()?.source === 'digital'
  const combat = () => book()?.combat
  const actors = () => members(book())
  const player = key => byId(book().players,key)
  const actor = key => byId(actors(),key)
  const row = key => byId(combat().order,key)
  const peers = () => connected() ? [...seats.values()].filter(p => p.admitted) : []
  const linked = key => connected() && bindings.get(key)?.admitted ? bindings.get(key) : undefined
  const sheet = key => linked(key)?.sheet
  const name = key => actor(key)?.name || linked(key)?.name || player(key)?.label
  const actionValue = key => actor(key)?.action ?? sheet(key)?.groups[0].aptitude ?? manual.get(key)
  const active = key => player(key) ? !['Unconscious','Deceased'].includes(life.get(key)?.condition) : able(actor(key))
  const free = () => peers().filter(p => ![...bindings.values()].includes(p))
  const eligible = () => combat().order.filter(p => !p.delay && active(p.id))
  const live = interaction({ combat, linked, actor, active, name, change, draw, log, previousHP })
  const status = key => {
    const peer = linked(key), hp = life.get(key)
    return [peer ? peer.recovering ? t('Reconnecting') : peer.client : t('Manual'), condition(hp),
      hp?.conflict ? t('HP conflict · review') : hp?.pending.length ? t('Update player sheet') : '',
      actionValue(key) != null ? t('Action')+' '+actionValue(key) : ''].filter(Boolean).join(' · ')
  }

  function cancel(key) {
    const p = pending.get(key)
    pending.delete(key)
    if (p?.peer.admitted) p.peer.send({ type:'cancelInitiative', encounter:p.encounter, request:p.request })
  }
  function stop() {
    live.reset()
    for (const key of pending.keys()) cancel(key)
    details.clear()
    undo.clear()
  }
  function reset() {
    stop()
    for (const map of [bindings,life,manual,seen]) map.clear()
  }
  function modeChanged() {
    stop()
    rolls.length = 0
    // Keep paper HP and Action in memory. Remote sheets belong to their connection.
    for (const key of bindings.keys()) bind(key, null)
  }
  function refresh() {
    if (!connected() || book().type !== 'run') return
    for (const [key,peer] of bindings) {
      if (!peer.admitted || peer.sheet !== seen.get(key)) {
        const s = sheet(key)
        if (!peer.admitted) { cancel(key); bindings.delete(key) }
        if (s) life.set(key,reconcile(life.get(key),s))
        else { life.delete(key); manual.delete(key); undo.clear() }
        seen.set(key,s)
        const box = document.getElementById('editor')
        if (box.open && box.querySelector('[data-watch="'+key+'"]')) {
          box.close()
          details.set(key,'Sheet changed. Check values and reopen the action.')
        }
      }
    }
    const panel = document.getElementById('battle')
    if (panel) panel.innerHTML = html()
  }
  function bind(key, peer) {
    cancel(key)
    bindings.delete(key)
    life.delete(key)
    manual.delete(key)
    seen.delete(key)
    if (peer) {
      bindings.set(key,peer)
      if (peer.sheet) life.set(key,reconcile(null,peer.sheet))
      seen.set(key,peer.sheet)
    }
  }
  function request(key) {
    const peer = linked(key)
    if (!peer?.initiative || row(key).score !== null) return
    cancel(key)
    const msg = { type:'initiative', request:id(), encounter:combat().id }
    pending.set(key,{ ...msg,peer })
    details.delete(key)
    peer.send(msg)
  }
  function score(key,value,method,info) {
    const p = row(key)
    cancel(key)
    p.score = value
    p.source = method
    details.set(key,info)
    initiativeOrder(combat())
  }
  function reply(peer,msg) {
    const pair = [...pending].find(([,p]) => matches(msg,p,peer))
    if (!pair || combat()?.id !== msg.encounter) return false
    const [key] = pair
    pending.delete(key)
    if (!row(key) || row(key).score !== null || linked(key) !== peer) return false
    if (msg.declined) {
      details.set(key,'Declined · record manually or remove')
      draw()
    } else {
      const expected = actionValue(key)
      const info = sum(msg.die,msg.action,msg.modifier)+' = '+msg.value
      if (expected != null && msg.action !== expected) {
        details.set(key,() => info+' · '+t('Action mismatch. Review and enter the agreed result.'))
        draw()
      } else {
        score(key,msg.value,msg.physical?'Physical · player':'Digital · player',info)
        change()
      }
    }
    return true
  }
  function receiveRoll(peer,msg) {
    if (book() && !connected()) return
    rolls.unshift({ peer, msg, ref:id(), used:false })
    if (rolls.length > 100) rolls.pop()
    document.querySelector('#editor form')?.dispatchEvent(new Event('rollfeed'))
  }
  function available(key,kinds,sides,count=1) {
    return rolls.filter(r => !r.used && r.peer === linked(key) && kinds.includes(r.msg.kind) &&
      r.msg.sides === sides && r.msg.dice.length === count)
  }
  function addPlayer() {
    edit(t('Paper player'),field(t('Local seat label'),'label','',true)+columns(
      number(t('HP'),'hp','',0,2100000,false),number(t('Action'),'actionValue','',0,2100000,false))+
      `<small>${t('Only the label is saved. Enter current values again when resuming.')}</small>`,d => {
      const key=id()
      book().players.push({ id:key,label:d.label })
      if (d.hp !== '') life.set(key,{ ...hurt(+d.hp,0),pending:[] })
      if (d.actionValue !== '') manual.set(key,+d.actionValue)
      change()
    },t('Add player'))
  }
  function review(key) {
    const peer=linked(key), hp=life.get(key), s=sheet(key)
    const options = [['',t('Paper / manual')],...[peer,...free()].filter(Boolean).map(p => [p.id,p.name+' · '+p.client])]
    edit(t('Seat')+' · '+name(key), `<div data-watch="${key}"></div>` + field(t('Local label · saved'),'label',player(key).label,true)+
      (connected() ? select(t('Connection'),'connection',options,peer?.id) : '') +
      (s ? `<p>${t('Shared sheet')} · ${s.hp}/${s.maxHp} ${t('HP')} · ${t('Action')} ${s.groups[0].aptitude}</p>` : '') +
      columns(number(t('Encounter HP'),'hp',hp?.hp,0,s?.maxHp??2100000,false),
        number(t('Manual Action'),'actionValue',manual.get(key),'0',2100000,false))+
      tick(t('Unconscious'),'unconscious','yes',hp?.condition === 'Unconscious')+
      (connected() ? `<small>${t('Changing connections clears previous values. Confirm the player before linking. Use Request to send a new prompt.')}</small>` : ''),d => {
      const next = seats.get(d.connection)
      if (d.connection && (!next?.admitted || next !== peer && !free().includes(next))) throw Error('Connection unavailable.')
      player(key).label=d.label
      if (peer !== next) bind(key,next)
      else {
        if (d.hp !== '') life.set(key,{ ...hurt(+d.hp,0,!!d.unconscious),reported:s?.hp,
          pending:s && +d.hp !== s.hp ? [+d.hp] : [] })
        if (d.actionValue !== '') manual.set(key,+d.actionValue)
      }
      undo.clear()
      change()
    })
  }
  function choose() {
    const c = combat() ?? encounter()
    const existing = key => !!byId(c.order,key)
    const unbound = free()
    const options = book().players.filter(p => !existing(p.id))
    const groups = scene().roster.map(k => byId(book().groups,k)).map(g => {
      const pool=g.members.filter(n => able(n) && !existing(n.id))
      if (!pool.length) return ''
      return '<fieldset>'+(pool.length > 1 ? tick(g.name+' · '+t('all'),'all') : '') +
        pool.map(n => tick(n.name+' · '+t('Action')+' '+n.action,'npc',n.id)).join('')+'</fieldset>'
    }).join('')
    edit(combat() ? t('Add participants') : t('Start combat'),
      `<p>${connected() ? t('Select the players entering this fight. Only checked connections receive a prompt.') : t('Choose the participants, then enter their physical initiative rolls.')}</p><h3>${t('Players')}</h3>` +
      options.map(p => tick(name(p.id)+' · '+(linked(p.id)?.client || t('Manual')),'local',p.id)).join('') +
      unbound.map(p => tick(p.name+' · '+p.client,'peer',p.id)).join('') +
      (!options.length && !unbound.length ? `<small>${connected() ? t('Add a paper player or invite your party first.') : t('Add a paper player first.')}</small>` : '')+
      `<h3>${t('Scene NPCs')}</h3>` + (groups || `<small>${t('No available combatants.')}</small>`) +
      (c.round ? tick(t('First turn next round'),'delay','yes',true) : '') +
      (groups && connected() ? `<small>${t('Players on their turn can choose between the selected active NPCs by name. Adjust visibility with Player targets.')}</small>`+
        tick(t('Keep these NPCs hidden from players'),'private') : '')+
      '<p id="chosen"></p>', (d,form) => {
        const selected = form.getAll('peer').map(k => seats.get(k))
        const ids = [...form.getAll('local'),...form.getAll('npc')]
        if (!combat() && !d.peer && !d.local) throw Error('Select at least one player.')
        if (!selected.length && !ids.length) throw Error('Select participants.')
        if (!selected.every(p => free().includes(p))) throw Error('Player disconnected. Reopen selection.')
        book().combat=c
        for (const peer of selected) {
          const key=id()
          book().players.push({ id:key,label:t('Seat')+' '+(book().players.length+1) })
          bind(key,peer)
          ids.push(key)
        }
        if (connected()) for (const key of form.getAll('npc')) live.expose(key,!d.private)
        for (const key of ids) { recruit(c,key,!!d.delay); request(key) }
        change()
      },connected() ? t('Request initiative') : t('Set participants'),form => {
        form.onchange = e => {
          if (e.target.name === 'all') e.target.closest('fieldset').querySelectorAll('[name=npc]').forEach(x => x.checked=e.target.checked)
          const labels=[...form.querySelectorAll(':checked')].filter(x => ['peer','npc','local'].includes(x.name))
          form.querySelector('#chosen').textContent=labels.length+' '+t('selected')+' · '+labels.map(x => x.parentNode.textContent.split(' · ')[0]).join(', ')
        }
      })
  }
  function enterPack() {
    const group = combat().order.filter(p => actor(p.id) && p.score === null)
    edit(t('Enter NPC rolls'), group.map(({id}) =>
      number(name(id)+' · '+t('Action')+' '+actionValue(id)+' + '+t('D10'), 'die'+id, '', 1, 10)
    ).join(''), d => {
      for (const {id} of group) {
        const die = Number(d['die'+id]), action = actionValue(id)
        score(id,die+action,'Physical',sum(die,action,0))
      }
      change()
    },t('Apply'))
  }
  function enter(key) {
    const pool=available(key,['INITIATIVE','FREE'],10)
    const methods = [...(connected() ? [['digital',t('GM roll')]] : []),['physical',t('Physical D10')],['total',t('Final total')],
      ...pool.map(r => [r.ref,rollKind(r.msg.kind)+' · '+t('D10')+' '+r.msg.dice[0]+' · '+t('total')+' '+r.msg.value])]
    edit('Initiative · '+name(key),`<div data-watch="${key}"></div>`+select(t('Source'),'method',methods,book().source)+
      number(t('D10'),'die','',1,10,false)+columns(number(t('Action'),'aptitude',actionValue(key),0,2100000,false),
        number(t('Modifier'),'modifier',0,-100,100,false))+number(t('Final total'),'total',row(key).score,-10000,2200000,false)+
      `<small>${t('Final totals and existing initiative rolls already include Action and the modifier.')}</small>`,
    d => {
      if (!methods.some(([id]) => id === d.method)) throw Error('Roll unavailable.')
      const entry = pool.find(r => r.ref === d.method)
      if (entry && (entry.used || entry.peer !== linked(key))) throw Error('Roll no longer available.')
      if (entry?.msg.kind === 'INITIATIVE') score(key,entry.msg.value,'Assigned roll',() => t('D10')+' '+entry.msg.dice[0]+' · '+t('bonus')+' '+entry.msg.bonus)
      else if (d.method === 'total') {
        if (!d.total) throw Error('Enter the final total.')
        score(key,+d.total,'Final total','')
      } else {
        if (!d.aptitude || d.method === 'physical' && !d.die) throw Error('Enter Action and a valid die.')
        const die = entry?.msg.dice[0] ?? (d.method === 'physical' ? +d.die : roll(10))
        score(key,die + +d.aptitude + +d.modifier,entry?'Assigned D10':source(d.method),sum(die,+d.aptitude,+d.modifier))
      }
      if (entry) entry.used=true
      change()
    },t('Apply'),form => {
      const update = () => {
        const method=form.elements.method.value
        const fixed=method === 'total' || pool.find(r=>r.ref===method)?.msg.kind === 'INITIATIVE'
        for (const [key,hide] of Object.entries({ die:method!=='physical',total:method!=='total',aptitude:fixed,modifier:fixed })) {
          form.elements[key].closest('label').hidden=hide
          form.elements[key].disabled=hide
        }
      }
      form.elements.method.onchange=update
      update()
    })
  }
  function health(n,previousHP) {
    const candidates = !connected() ? [] : rolls.filter(r => !r.used && r.peer.admitted &&
      ['DAMAGE','FREE'].includes(r.msg.kind) && r.msg.value >= 0 &&
      (!combat() || eligible().some(p => linked(p.id) === r.peer)))
    const sources = [['manual',t('Manual amount')],['digital',t('GM dice')],...candidates.map(r =>
      [r.ref,r.peer.name+' · '+rollName(r.msg)+' · '+r.msg.dice.join(', ')+' → '+r.msg.value])]
    edit(n.name+' · '+n.hp+'/'+n.maxHp+' '+t('HP'),
      select(t('Change'),'kind',[['damage',t('Damage')],['heal',t('Heal')]])+(connected() ? select(t('Source'),'source',sources) : '')+
      number(connected() ? t('Amount') : t('Final amount'),'amount',1,0,10000000)+
      (connected() ? `<div id="localDice">${columns(number(t('D10s'),'count',1,1,100),number('Bonus','bonus',0,-1000,1000),btn(t('Roll'),'localRoll'))}</div>` : '')+
      `<p id="hpPreview" role="status"></p>`, (d,data,form) => {
        const entry=candidates.find(r=>r.ref===d.source)
        if (entry && (entry.used || !entry.peer.admitted)) throw Error('Roll unavailable.')
        if (d.source==='digital' && !form.dataset.dice) throw Error('Roll the dice first.')
        const before=n.hp
        previousHP.set(n.id,{hp:n.hp,condition:n.condition})
        n.hp=Number(form.dataset.after)
        if (book().source !== 'manual') n.condition=!n.hp ? 'Deceased' : n.hp<10 || before-n.hp>60 ? 'Unconscious' : n.hp<n.maxHp ? 'Wounded' : ''
        if (entry) entry.used=true
        change()
      },t('Apply'),form => {
        const { amount,source,count,bonus,kind }=form.elements
        function preview(e) {
          if (e && [source,count,bonus].includes(e.target)) delete form.dataset.dice
          const entry=candidates.find(r=>r.ref===source?.value)
          const digital=source?.value==='digital'
          if (source) form.querySelector('#localDice').hidden=!digital
          amount.readOnly=!!source && source.value!=='manual'
          if (entry) amount.value=entry.msg.value
          if (digital && !form.dataset.dice) amount.value=''
          const after=Math.max(0,Math.min(n.maxHp,n.hp+(kind.value==='heal'?1:-1)*Number(amount.value)))
          form.dataset.after=after
          form.querySelector('#hpPreview').textContent=(form.dataset.dice || '')+n.hp+' → '+after+' '+t('HP')
        }
        form.oninput=preview
        if (source) form.querySelector('[data-do=localRoll]').onclick=()=>{
          if (!count.reportValidity() || !bonus.reportValidity()) return
          const dice=Array.from({ length:+count.value },()=>roll(10))
          amount.value=Math.max(0,dice.reduce((a,b)=>a+b,+bonus.value))
          form.dataset.dice='['+dice.join(', ')+'] · '
          preview()
        }
        preview()
      })
  }
  function plan() {
    const c = combat()
    const targets = eligible().filter(p => player(p.id)).map(p => [p.id,name(p.id)])
    const attackers = eligible().filter(p => actor(p.id) && !c.queue.some(q => q.actor === p.id))
    if (!targets.length || !attackers.length) throw Error('No eligible attackers or targets.')
    edit(t('Assign NPC attacks'),select(t('Shared target'),'shared',targets) +
      attackers.map(p => `<fieldset>${tick(name(p.id),'attack',p.id,p.id === c.turn)}
        ${columns(select(t('Move'),'move'+p.id,actor(p.id).attacks.map((a,i)=>[i,a.name+' · '+a.value])),
        select(t('Target'),'target'+p.id,[['',t('Shared target')],...targets]))}</fieldset>`).join(''),
    (d,form) => {
      if (!d.attack) throw Error('Select at least one attacker.')
      for (const key of form.getAll('attack')) {
        c.queue.push({ id:id(),actor:key,target:d['target'+key] || d.shared,move:+d['move'+key] })
      }
      change()
    },t('Queue attacks'))
  }
  function resolve(action) {
    const c=combat(), key=action.target, hp=life.get(key), s=sheet(key), move=actor(action.actor).attacks[action.move]
    if (c.turn !== action.actor || !active(key) || !active(action.actor) || hp?.conflict) throw Error('Review target HP and active turn first.')
    const physical = !connected()
    const values = [['',t('Manual')],...[[t('Action'),actionValue(key)],...(s?.skills??[]).map(k=>[k.name,k.value])]
      .filter(([,v])=>v!=null).map(([k,v])=>[String(v),k+' · '+v])]
    const die = (label,k) => columns(number(label,k,'',1,100,false),physical ? '' : btn(t('Roll D100'),'roll'+k))
    const formula = move.count+t('D10')+' '+(move.bonus >= 0 ? '+ ' : '− ')+Math.abs(move.bonus)
    const member = actor(action.actor)
    let preview,feed, selectedRoll
    const html = `<div data-watch="${key}"><p>${esc(member.name)} → ${esc(name(key))} · ${esc(move.name)} ${move.value} · ${formula}</p>
      ${s ? '<small>'+t('Shared traits')+' · '+esc(s.traits.join(', ') || t('None'))+'</small>':''}</div>
      ${columns(number(t('Current HP'),'hp',hp?.hp,1,s?.maxHp??2100000),number(t('Attack modifier'),'mod',0,-100,100))}
      ${die(t('Attack · D100'),'hit')}<strong id="hitInfo"></strong>
      <fieldset id="defense"><legend>${t('Parry')}</legend>
      ${linked(key)?.combat ? btn(t('Ask player to parry'),'askParry')+'<small id="parryStatus" role="status"></small>' : ''}
      ${tick(t('Attempt parry'),'parry')}
      <div id="parryFields">${columns(select(t('Use skill'),'skill',values,values[1]?.[0]),number(t('Target'),'value',actionValue(key),0,2100000,false))}
      <div id="feedChoice"></div>${die(t('Parry · D100'),'block')}${move.kind==='weapon'?tick(t('Unarmed parry'),'unarmed'):''}</div></fieldset>
      <fieldset id="damageFields"><legend>${t('Damage')} · ${formula}</legend>
      ${columns(field(t('D10 values'),'dice'),physical ? '' : btn(t('Roll damage'),'rollDamage'))}
      ${tick(t('Attacker in blood rage ×2'),'attackerRage')}${tick(t('Tough skin ÷2'),'skin')}
      ${tick(t('Defender in blood rage ×2'),'rage','yes',s?.rage)}
      ${tick(t('Use final damage instead'),'final')}${number(t('Final total · all effects included'),'total','',0,10000000,false)}</fieldset>
      <div id="damagePreview" class="sample" aria-live="polite"></div>`
    edit(t('Resolve attack'),html, (d,data,form) => {
      if (!preview || preview.state !== JSON.stringify(d) || s !== sheet(key) || hp !== life.get(key)) {
        form.dispatchEvent(new Event('input'))
        throw Error('Check the refreshed preview and confirm again.')
      }
      if (selectedRoll && (selectedRoll.used || selectedRoll.peer !== linked(key))) throw Error('Choose a fresh roll.')
      const { result,loss,after,source:method } = preview
      applyStrike(c,action,result,loss,method)
      if (selectedRoll && result.parry) selectedRoll.used = true
      const next = { ...after,reported:s?.hp,pending:s && loss ? [...(hp?.pending??[]),after.hp] : hp?.pending??[] }
      life.set(key,next)
      undo.set(action.id,{ before:hp??{ ...hurt(+d.hp,0),pending:[] },after:next })
      live.cancelDefense(form)
      live.notifyHit(action,+d.hp,loss)
      change()
    },t('Confirm action'),form => {
      const el = k => form.elements[k]
      const find = k => form.querySelector('#'+k)
      const methods = { hit:'Physical',block:'Physical',dice:'Physical' }
      const update = () => {
        preview=null
        const d=Object.fromEntries(new FormData(form))
        const state=JSON.stringify(d)
        const box=find('damagePreview')
        find('defense').hidden=find('damageFields').hidden=true
        find('hitInfo').textContent=''
        form.querySelector('button:not([type])').disabled=true
        selectedRoll=null
        try {
          const result0 = strike(move,+d.hit, +d.mod,row(key).spent)
          find('hitInfo').textContent=t(result0.result) + (result0.eligible ? '' : result0.damaging ?
            ' · '+t(row(key).spent?'Parry spent':'Cannot parry') : '')
          find('defense').hidden=!result0.eligible
          find('parryFields').hidden=!d.parry
          const parry = d.parry && result0.eligible
          if (parry && !d.value) throw Error('Set a parry target.')
          if (parry && !physical) selectedRoll=feed.find(r=>r.ref===d.feed)
          const result = strike(move,+d.hit,+d.mod,row(key).spent,parry ?
            {die:selectedRoll?.msg.dice[0]??+d.block,target:+d.value,unarmed:d.unarmed}:null)
          find('damageFields').hidden=!result.damaging
          el('total').closest('label').hidden=!d.final
          if (!d.hp) throw Error('Enter current HP.')
          if (result.damaging && d.final && !d.total) throw Error('Enter a final damage total.')
          const dice=d.dice.trim().split(/[,\s+]+/).map(Number)
          const loss=damage(move,result,{ dice,total:d.final?+d.total:null,skin:d.skin,rage:d.rage,attackerRage:d.attackerRage })
          const after=hurt(+d.hp,loss)
          const method=[methods.hit,parry && (selectedRoll?'Player roll':methods.block),
            result.damaging && (d.final?'Final total':methods.dice)].filter(Boolean).join(' / ')
          const math = result.damaging && !d.final ? [dice.join(' + ')+' ('+t('bonus')+' '+move.bonus+')',result.critical && t('critical ×2'),
            d.attackerRage && t('attack ×2'),result.half && t('parry ÷2'),d.skin && t('skin ÷2'),d.rage && t('rage ×2')].filter(Boolean).join(' · ') : ''
          box.textContent=[resultName(result.label),sourceName(method),math,t('{0} damage',loss),d.hp+' → '+after.hp+' '+t('HP')+' · '+conditionName(after.condition)].filter(Boolean).join(' · ')
          preview={ state,result,loss,after,source:method }
          form.querySelector('button:not([type])').disabled=false
        } catch (error) { box.textContent=t(error.message) }
      }
      const refreshFeed = () => {
        const ref=el('feed')?.value
        feed=available(key,['PARADE','FREE','SKILL','GROUP'],100)
        find('feedChoice').innerHTML=select(t('Parry source'),'feed',[['',t('Manual / GM roll')],...feed.map(r =>
          [r.ref,rollKind(r.msg.kind)+' · '+rollName(r.msg)+' · '+t('D100')+' '+r.msg.dice[0]])],ref)
        update()
      }
      if (!physical) form.addEventListener('rollfeed',refreshFeed)
      form.oninput = e => {
        const k=e.target.name
        if (['hit','mod','block','feed','parry','value','skill'].includes(k)) resetParry()
        if (k === 'skill') el('value').value=el(k).value
        if (k === 'value') el('skill').value=''
        if (Object.hasOwn(methods,k)) methods[k]='Physical'
        if (k === 'block' && !physical) el('feed').value=''
        update()
      }
      const ask = form.querySelector('[data-do=askParry]')
      function resetParry() {
        live.cancelDefense(form)
        if (ask) {
          ask.disabled=false
          find('parryStatus').textContent=''
        }
      }
      if (ask) ask.onclick = () => {
        ask.disabled=true
        find('parryStatus').textContent=t('Waiting for the player…')
        live.askDefense(key,form,msg => {
          ask.disabled=false
          el('parry').checked=!msg.declined
          if (!msg.declined) {
            el('value').value=msg.value
            el('skill').value=''
            el('feed').value=''
            el('block').value=msg.die
            methods.block=msg.physical?'Physical · player':'Digital · player'
          }
          find('parryStatus').textContent=msg.declined?t('Player declined.'):weaponName(msg)+' · '+msg.die+' / '+msg.value
          update()
        })
      }
      if (physical) { update(); return }
      for (const k of ['hit','block','dice']) {
        form.querySelector('[data-do="roll'+(k==='dice'?'Damage':k)+'"]').onclick = () => {
          if (k!=='dice') resetParry()
          el(k).value = k==='dice' ? Array.from({length:move.count},()=>roll(10)).join(' ') : roll(100)
          if (k==='block') el('feed').value=''
          methods[k]='GM roll'
          update()
        }
      }
      refreshFeed()
      form.querySelector('[data-do=rollhit]').click()
    })
  }

  function undoLast() {
    const c=combat(), event=c.events.at(-1), key=event.target
    if (live.hasUndo(event.id)) return live.undoPlayer(event)
    const saved=undo.get(event.id)
    if (!saved) throw Error('Confirm current HP with the player and correct the seat manually after resuming.')
    if (!confirm(t('Undo the last attack? Remind the player to correct their own sheet.'))) return
    const s=sheet(key)
    const previous=saved.before
    life.set(key,{ ...previous,reported:s?.hp,pending:s && previous.hp!==s.hp ? [previous.hp] : [] })
    if (event.parry && event.round===c.round && row(key)) row(key).spent=false
    c.events.pop()
    live.reverse(event)
    if (c.turn===event.actor && event.round===c.round && row(key)) {
      const { actor,target,move }=event
      c.queue.unshift({ id:id(),actor,target,move })
    }
    undo.delete(event.id)
    change()
  }
  function participant(p,i) {
    const c=combat(),key=p.id, n=actor(key), q=c.queue.find(a=>a.actor===key)
    const tie=i>0 && c.order[i-1].score===p.score && p.score!==null
    const detail=details.get(key)
    const waiting=p.score===null
    const action=q && c.turn===key && active(key) && active(q.target)
    return `<div class="turn ${key===c.turn?'now':''}" data-combatant="${key}">
      <div class="row"><strong>${key===c.turn?'▶ ':''}${esc(name(key))}</strong><b>${p.score??'—'}</b></div>
      <small>${esc(n ? n.hp+'/'+n.maxHp+' '+t('HP')+' · '+(conditionName(n.condition)||t('Active')) : status(key))}
      ${p.spent?' · '+t('Parry spent'):''}${p.delay?' · '+t('Next round'):''}</small>
      <small>${esc([waiting ? pending.has(key) ? t('Waiting for roll') : t('Needs initiative') : sourceName(p.source),typeof detail === 'function' ? detail() : t(detail)].filter(Boolean).join(' · '))}</small>
      ${line(waiting && linked(key)?.initiative ? compact(pending.has(key)?t('Resend'):t('Request'),'request',key) : '',
        compact(waiting ? connected() ? t('Enter / roll') : t('Enter initiative') : t('Correct'),'enter',key),tie?compact(t('Tie ↑'),'tie',key):'',
        n?'':compact(t('Seat'),'seat',key),compact(t('Remove'),'remove',key))}
      ${!connected() && c.round && c.turn!==key && !p.delay && active(key) && c.order.every(p=>p.score!==null)
        ? compact(t('Make active'),'takeTurn',key) : ''}
      ${!n && c.turn===key && active(key) && !linked(key)?.combat && eligible().some(p=>actor(p.id))
        ? line(btn(t('Player attack'),'paperAttack',key,'')) : live.controls(key)}
      ${q ? line(`<small>${esc(n.attacks[q.move].name)} → ${esc(name(q.target))}</small>`,
        action ? btn(t('Resolve'),'resolve',q.id,'') : '',compact(t('Cancel'),'unqueue',q.id)) : ''}</div>`
  }
  function html() {
    live.sync()
    const c=combat()
    const party=book().players.map(p=>`<div class="turn"><strong>${esc(name(p.id))}</strong>
      <small>${esc(status(p.id))}</small>${compact(t('Seat'),'seat',p.id)}</div>`).join('')+
      free().map(p=>`<div class="turn"><strong>${esc(p.name)}</strong><small>${esc(p.client)} · ${t('Connected')}</small></div>`).join('')
    const complete=c?.order.length && c.order.every(p=>p.score!=null)
    const canRoll=c?.order.some(p=>actor(p.id) && p.score===null)
    const last=c?.events.at(-1)
    return `<section class="card"><span class="eyebrow">${c?t('Encounter'):t('Party')}</span>
      <h2>${!c?t('At the table'):c.round?t('Round')+' '+c.round:'Initiative'}</h2>
      ${line(btn(c?t('Add participants'):t('Start combat'),'choose','',''),btn(t('+ Paper player'),'paper'))}
      ${!c ? party || `<p>${connected() ? t('Invite a player or add a paper seat for offline play.') : t('Add paper players with their HP and Action values. Enter the rolls at the table.')}</p>` : `
      ${canRoll ? line(connected() ? btn(t('Roll for selected NPCs'),'pack') : btn(t('Enter NPC rolls'),'enterPack')):''}
      ${c.order.map(participant).join('')}
      ${line(complete?btn(c.round?t('Next turn'):t('Start round 1'),'advance','',''):'',
        c.round?btn(t('Assign attacks'),'plan'):'',connected()?btn(t('Player targets'),'playerTargets'):'',btn(t('End combat'),'end'))}
      ${last ? `<h3>${t('Combat log')}</h3>`+c.events.slice(-10).reverse().map(e =>
        `<p>R${e.round} · ${esc(name(e.actor))} → ${esc(name(e.target))} · ${esc(resultName(e.result))} · ${t('{0} damage',e.damage)}<small>${esc(sourceName(e.source))}${live.receipt(e)}</small></p>`).join('')+
        (undo.has(last.id)||live.hasUndo(last.id)?btn(t('Undo last attack'),'undo'):`<small>${t('Review HP before continuing. Prior damage is never replayed.')}</small>`):''}
      <details><summary>${t('All seats')}</summary>${party}</details>`}</section>`
  }
  function click(action,key) {
    const c=combat()
    if (book().source === 'manual') return
    if (!connected() && ['request','playerTargets','offerPlayer','reviewAttack','pack'].includes(action)) return
    switch(action) {
      case 'paperAttack': return live.paperAttack(key)
      case 'takeTurn': {
        if (connected() || !c.round || !eligible().some(p=>p.id===key) || c.order.some(p=>p.score===null)) return
        c.turn=key
        break
      }
      case 'paper': return addPlayer()
      case 'choose': return choose()
      case 'seat': return review(key)
      case 'request': request(key); return draw()
      case 'enter': return enter(key)
      case 'plan': return plan()
      case 'reviewAttack': return live.review()
      case 'cancelPlayer': live.cancelTurn(); return draw()
      case 'playerTargets': return live.setTargets()
      case 'offerPlayer': live.startTurn(); return draw()
      case 'resolve': return resolve(byId(c.queue,key))
      case 'undo': return undoLast()
      case 'enterPack': return enterPack()
      case 'pack':
        for (const p of [...c.order]) {
          const n=actor(p.id)
          if (n && p.score===null) {
            const die=roll(10)
            score(p.id,die+n.action,'GM roll',sum(die,n.action,0))
          }
        }
        break
      case 'tie': {
        const i=c.order.indexOf(row(key))
        if (i>0 && c.order[i-1].score===row(key).score) c.order.splice(i-1,0,c.order.splice(i,1)[0])
        break
      }
      case 'remove': {
        cancel(key)
        const i=c.order.indexOf(row(key))
        const wasTurn=key===c.turn
        if (wasTurn) {
          if (c.order.some(p=>p.score===null)) throw Error('Finish initiative before removing the active character.')
          if (c.order.some(p=>p.id!==key && active(p.id))) advance(c,k=>k!==key && active(k))
          else c.turn=''
        }
        c.order.splice(i,1)
        live.expose(key,false)
        if (wasTurn) live.startTurn()
        details.delete(key)
        c.queue=c.queue.filter(a=>a.actor!==key && a.target!==key)
        break
      }
      case 'unqueue': c.queue=c.queue.filter(q=>q.id!==key); break
      case 'advance':
        if (live.awaitingReview()) throw Error('Review or cancel the submitted attack first.')
        if (c.queue.some(q=>q.actor===c.turn)) throw Error('Resolve or cancel the queued attack first.')
        advance(c,active)
        live.startTurn()
        break
      case 'end':
        if (!confirm(t('End combat and clear the turn order and combat log?'))) return
        stop()
        book().combat=null
        break
      default: return
    }
    change()
  }
  return { refresh, reply, reset, modeChanged, html, click, receiveRoll, health, combatReply:live.receive }
}
