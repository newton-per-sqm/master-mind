import { test } from 'node:test'
import assert from 'node:assert/strict'
import { example, id, newGroup, members, publicScene, copyBook, validate, backup, restore,
  removeScene, adventure, campaign, limit } from '../public/adventure.js'
import { encounter, recruit, advance, matches, check, strike, damage, hurt, applyStrike, reconcile,
  initiativeOrder } from '../public/combat.js'

function forest() {
  const b=example()
  b.type='run'
  b.current=b.scenes[3].id
  const player={ id:id(),label:'Seat 1' }
  b.players.push(player)
  const c=b.combat=encounter()
  const wolf=members(b).find(n=>n.name==='Wolf 2')
  recruit(c,player.id)
  recruit(c,wolf.id)
  const action={ id:id(),actor:wolf.id,target:player.id,move:0 }
  return { b,c,player,wolf,action }
}

test('scene order, linked appearances and independent group copies survive duplication',()=>{
  const b=example()
  const [inn,pier,deck,forest]=b.scenes
  inn.roster.push(pier.roster[0])
  b.scenes.reverse()
  assert.deepEqual(publicScene(pier),{ title:pier.title, read:pier.read })
  const copy=copyBook(b)
  assert.equal(copy.scenes[2].roster[0],copy.scenes[3].roster[0])
  assert.notEqual(copy.start,inn.id)
  assert.notEqual(copy.scenes[0].roster[0],forest.roster[0])
  copy.groups[2].members[0].hp=13
  assert.equal(b.groups[2].members[0].hp,30)
  const group=newGroup(copy.groups[2])
  group.members[0].attacks[0].value=95
  assert.equal(copy.groups[2].members[0].attacks[0].value,55)
  removeScene(b,deck.id)
  assert.ok(!pier.exits.includes(deck.id))
  validate(copy)
  validate(b)
  const one=adventure('One scene')
  assert.throws(()=>removeScene(one,one.start))
})

test('all game modes survive template copies and backups, including both legacy dice sources',()=>{
  for (const source of ['manual','physical','digital']) {
    const template=example()
    template.source=source
    const run=copyBook(template)
    run.type='run'
    assert.equal(run.source,source)
    assert.equal(restore(backup(run,[])).book.source,source)
  }
})

test('backup remaps the current encounter, pending results and references without sharing live seats',()=>{
  const { b,c,action }=forest()
  const group=campaign('Friday')
  b.campaign=group.id
  c.order[0].score=25
  const saved=backup(b,[group])
  const restored=restore(saved)
  validate(restored.book)
  assert.equal(restored.book.campaign,restored.campaign.id)
  assert.notEqual(group.id,restored.campaign.id)
  assert.deepEqual(restored.book.combat.order.map(p=>p.score),[25,null])
  c.order[1].score=27
  initiativeOrder(c)
  advance(c,()=>true)
  c.queue.push(action)
  const next=restore(backup(b,[group])).book
  validate(next)
  assert.equal(next.combat.turn,next.combat.queue[0].actor)
  assert.equal(next.players[0].id,next.combat.queue[0].target)
  assert.notEqual(next.combat.id,c.id)
})

test('restore rejects broken links, duplicate identifiers, unexpected fields and unsupported versions',()=>{
  const {b}=forest()
  for (const change of [
    p=>p.version++,p=>p.book.groups[0].members[0].hp=-1,p=>p.book.scenes[0].roster.push(id()),
    p=>p.book.current='broken',p=>p.book.scenes[1].id=p.book.start,p=>p.book.combat.order[0].id=id(),
    p=>p.book.players[0].sheet={},p=>p.book.source='unknown',p=>p.book.combat.turn=id()
  ]) {
    const p=JSON.parse(backup(b,[]))
    change(p)
    assert.throws(()=>restore(JSON.stringify(p)))
  }
  assert.throws(()=>restore('['))
  assert.throws(()=>restore(' '.repeat(limit+1)))
})

test('initiative is bound to the exact connection, request and encounter with one valid D10',()=>{
  const peer={}
  const request={request:id(),encounter:id()}
  const pending={...request,peer}
  const msg={...request,die:5,action:14,modifier:0,value:19,physical:true}
  assert.ok(matches(msg,pending,peer))
  assert.ok(!matches(msg,pending,{}))
  assert.ok(!matches(msg,null,peer))
  for (const bad of [{request:id()},{encounter:id()},{die:0,value:14},{die:11,value:25},{value:33},
      {modifier:101,value:120},{physical:'yes'},{action:-1,value:4}]) {
    assert.ok(!matches({...msg,...bad},pending,peer))
  }
})

test('checks and critical boundaries match Hero Dossier',()=>{
  for (const [die,target,expected] of [[1,0,'Critical hit'],[100,100,'Critical miss'],[5,55,'Critical hit'],
    [6,55,'Hit'],[55,55,'Hit'],[56,55,'Miss'],[96,55,'Miss'],[97,55,'Critical miss']]) {
    assert.equal(check(die,target),expected)
  }
  assert.throws(()=>check(0,55))
})

test('pack shares the defender’s parry budget and cannot replay a confirmed action',()=>{
  const { b,c,wolf,action }=forest()
  c.order[0].score=20
  c.order[1].score=24
  initiativeOrder(c)
  advance(c,()=>true)
  const bite=wolf.attacks[0]
  const result=strike(bite,38,0,false,{die:64,target:42})
  assert.equal(result.parry,true)
  const loss=damage(bite,result,{dice:[4,7]})
  assert.equal(loss,13)
  assert.equal(hurt(81,loss).hp,68)
  assert.throws(()=>damage(bite,result,{dice:[4,11]}))
  applyStrike(c,action,result,loss,'Physical')
  assert.throws(()=>applyStrike(c,action,result,loss,'Physical'))
  assert.equal(c.order[1].spent,true)
  assert.equal(strike(bite,38,0,true,{die:1,target:42}).eligible,false)
  const copy=restore(backup(b,[])).book
  validate(copy)
  assert.equal(copy.combat.events.length,1)
  assert.equal(copy.combat.order[1].spent,true)
  advance(c,()=>true)
  assert.equal(c.order[1].spent,true)
  advance(c,()=>true)
  assert.equal(c.round,2)
  assert.equal(c.order[1].spent,false)
})

test('critical hits, firearms, half parries, trait modifiers and final totals',()=>{
  const weapon={kind:'weapon',value:55,count:1,bonus:2}
  const defense={die:29,target:42,unarmed:true}
  const crit=strike(weapon,1,0,false,defense)
  assert.equal(crit.eligible,false)
  assert.equal(damage(weapon,crit,{dice:[5],attackerRage:true}),28)
  assert.throws(()=>damage(weapon,crit,{total:9}),/D10/)
  assert.equal(damage(weapon,crit,{dice:[5],total:9,skin:true,rage:true}),9)
  assert.equal(strike({...weapon,kind:'firearm'},38,0,false,defense).eligible,false)
  const parry=strike(weapon,38,0,false,defense)
  assert.ok(parry.half)
  assert.equal(damage(weapon,parry,{dice:[5]}),4)
  assert.equal(damage(weapon,parry,{dice:[5],skin:true,rage:true}),4)
  assert.equal(damage(weapon,strike(weapon,95,0,false),{}),0)
  assert.equal(hurt(100,60).condition,'Active')
  assert.equal(hurt(100,61).condition,'Unconscious')
  assert.equal(hurt(10,1).condition,'Unconscious')
  assert.equal(hurt(10,20).condition,'Deceased')
})

test('a late live sheet never applies the same damage again, and revocation clears HP',()=>{
  const hp={hp:51,reported:81,pending:[68,51]}
  assert.equal(reconcile(hp,{hp:74}).conflict,true)
  const first=reconcile(hp,{hp:68})
  assert.equal(first.hp,51)
  assert.deepEqual(first.pending,[51])
  const last=reconcile(first,{hp:51})
  assert.equal(last.hp,51)
  assert.deepEqual(last.pending,[])
  assert.equal(reconcile(last,null),undefined)
})
