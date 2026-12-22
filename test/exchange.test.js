import { test } from 'node:test'
import assert from 'node:assert/strict'
import { id, example, members, restore, backup } from '../public/adventure.js'
import { encounter, recruit } from '../public/combat.js'
import { attackResult, validCombatMessage, validReply } from '../public/exchange.js'
import { interaction } from '../public/interaction.js'

function offer() {
  const request = id(), encounter = id(), peer = {}
  const prompt = { type:'combat', kind:'attack', request, encounter, round:3, targets:['Wolf 2'] }
  const msg = { type:'combatReply', kind:'attack', request, encounter, weapon:'Knife', value:55,
    die:38, count:2, bonus:2, dice:[4,7], target:0, rage:false, physical:true }
  return { peer, prompt, msg, pending:{ ...prompt,peer } }
}

test('weapon rolls bind the sender, request, encounter and offered target', () => {
  const { peer, prompt, msg, pending } = offer()
  assert.ok(validCombatMessage(prompt))
  assert.ok(validReply(msg,pending,peer))
  assert.ok(!validReply(msg,pending,{}))
  assert.ok(!validReply(msg,null,peer))
  for (const change of [{request:id()}, {encounter:id()}, {target:1}, {target:-1}, {target:'0'},
    {count:0}, {dice:[11,10]}, {dice:[4]}, {value:101}, {die:0}, {die:90}, {weapon:' '}, {rage:'true'}]) {
    assert.equal(validReply({...msg,...change},pending,peer),false)
  }
  assert.equal(attackResult(msg).damage,13)
  assert.equal(attackResult({...msg,die:1,rage:true}).damage,52)
  const miss={...msg,die:100,dice:[]}
  assert.ok(validReply(miss,pending,peer))
  assert.equal(attackResult(miss).damage,0)
})

test('only consistent damage messages and acknowledgements are accepted', () => {
  const { peer,prompt }=offer()
  const notice={...prompt,kind:'hit',amount:13,before:81,after:68}
  assert.ok(validCombatMessage(notice))
  assert.ok(!validCombatMessage({...notice,after:67}))
  assert.ok(!validCombatMessage({...notice,amount:-13}))
  const pending={...notice,peer}
  const ack={...notice,type:'combatReply',status:'applied'}
  assert.ok(validReply(ack,pending,peer))
  assert.ok(!validReply(ack,pending,{}))
  assert.ok(!validReply({...ack,status:'invalid'},pending,peer))
})

test('a stale, repeated or out-of-turn reply cannot change the active decision', () => {
  const book=example(), c=encounter(), key=id(), wolf=members(book).at(-1)
  const sent=[], logs=[], peer={combat:true,admitted:true,send:m=>sent.push(m)}
  const service=interaction({combat:()=>c,linked:k=>k===key?peer:null,actor:k=>k===wolf.id?wolf:null,
    name:()=>wolf.name,active:()=>true,log:(_,m)=>logs.push(m),draw:()=>{}})
  recruit(c,key)
  recruit(c,wolf.id)
  c.turn=key
  c.round=1
  service.startTurn()
  assert.equal(sent.length,0)
  service.expose(wolf.id,true)
  service.startTurn()
  const request=sent[0]
  assert.deepEqual(request.targets,[wolf.name])
  assert.ok(!JSON.stringify(request).includes(wolf.id))
  const reply={...offer().msg,encounter:c.id,request:request.request}
  service.receive({},reply)
  service.receive(peer,{...reply,target:1})
  assert.equal(logs.length,0)
  service.receive(peer,reply)
  service.receive(peer,reply)
  assert.equal(logs.length,1)
  service.startTurn()
  const newer={...reply,request:sent.at(-1).request}
  c.turn=wolf.id
  service.sync()
  assert.equal(sent.at(-1).kind,'cancel')
  service.receive(peer,newer)
  assert.equal(logs.length,1)
})

test('restoring an approved player attack preserves damage without replay or private rolls',()=>{
  const b=example(), c=b.combat=encounter(), wolf=members(b).at(-1)
  b.type='run'
  b.players.push({id:id(),label:'Seat 1'})
  wolf.hp=22
  c.round=2
  c.events.push({id:id(),actor:b.players[0].id,target:wolf.id,round:2,move:0,parry:false,
    result:'Hit',damage:8,source:'Physical · player'})
  const saved=restore(backup(b,[])).book
  assert.equal(members(saved).at(-1).hp,22)
  assert.equal(saved.combat.events[0].target,members(saved).at(-1).id)
  assert.equal(saved.combat.events[0].actor,saved.players[0].id)
  assert.equal(saved.combat.events[0].dice,undefined)
})
