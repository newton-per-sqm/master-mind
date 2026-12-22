import { modeIds } from './modes.js'
import { t } from './i18n.js'

// Random IDs work on a private HTTP LAN as well as HTTPS.
export const id = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
  n => n.toString(16).padStart(2, '0')).join('')
export const byId = (list, key) => list.find(item => item.id === key)
export const members = book => book.groups.flatMap(group => group.members)
export const scene = title => ({ id: id(), title, read: '', notes: '', checks: '', clues: [], exits: [], roster: [] })
export const attack = () => ({ name: t('Strike'), kind: 'melee', value: 45, count: 1, bonus: 0 })
export const npc = name => ({ id: id(), name, role: '', cue: '', notes: '', skills: '', action: 10,
  combatant: false, hp: 100, maxHp: 100, condition: '', attacks: [attack()] })
export const able = n => n.combatant && n.hp >= 10 && !['Unconscious', 'Withdrawn', 'Deceased'].includes(n.condition)
export function adventure(title, type = 'template') {
  const first = scene(t('Opening scene'))
  return { id: id(), type, title, campaign: '', notes: '', start: first.id, current: first.id,
    scenes: [first], groups: [], players: [], combat: null, updated: Date.now(), source: 'digital' }
}

export function example() {
  const book = adventure(t('Mist over Holm'))
  const [inn, pier, deck, forest] = book.scenes = [t('The inn'), t('The ferry landing'), t('Below deck'), t('The forest path')].map(scene)
  book.start = book.current = inn.id
  inn.read = t('A brass bell sounds twice through the fog. The last ferry is about to leave.')
  inn.exits = [pier.id]
  pier.read = t('The ferryman calls Mara’s name. Somebody below deck answers.')
  pier.notes = t('A double boarded yesterday.')
  pier.checks = t('Perception −10')
  pier.clues = [{ id: id(), text: t('Yesterday’s ticket'), found: false }]
  pier.exits = [inn.id, deck.id, forest.id]
  deck.read = t('Two deckhands stand guard beside a locked cabin.')
  deck.exits = [pier.id]
  forest.read = t('A branch snaps. Three grey shapes slip between the pines.')
  forest.notes = t('The pack guards a wounded cub. Food might distract them.')
  forest.exits = [pier.id]
  for (const [location, name, actors] of [
    [pier, 'Ivo', [{ ...npc('Ivo'), role: t('Ferryman'), skills: t('Social 14 · Persuasion 48'),
      cue: t('Looks down when the bell rings.'), notes: t('Protect the stowaway.') }]],
    [deck, t('Deckhands'), [1, 2].map(n => ({ ...npc(t('Deckhand {0}', n)), combatant: true, role: t('Guard') }))],
    [forest, t('Wolves'), [1, 2, 3].map(n => ({ ...npc('Wolf ' + n), role: t('Pack member'), combatant: true,
      action: 15, hp: 30, maxHp: 30, attacks: [{ name: t('Bite'), value: 55, count: 2, bonus: 2, kind: 'natural' }] }))]
  ]) {
    const group = { id: id(), name, members: actors }
    book.groups.push(group)
    location.roster.push(group.id)
  }
  return book
}

// Remap identifiers, never user text that happens to look like an identifier.
export function copyBook(original, title = original.title) {
  const book = structuredClone(original)
  book.title = title
  const combat = book.combat
  const objects = [book, ...book.players, ...book.scenes, ...book.scenes.flatMap(s => s.clues),
    ...book.groups, ...members(book), ...(combat ? [combat, ...combat.queue, ...combat.events] : [])]
  const ids = new Map(objects.map(o => [o.id, id()]))
  const remap = key => ids.get(key) ?? key
  for (const o of objects) o.id = remap(o.id)
  for (const s of book.scenes) {
    s.roster = s.roster.map(remap)
    s.exits = s.exits.map(remap)
  }
  book.current = remap(book.current)
  book.start = remap(book.start)
  if (combat) {
    combat.turn = remap(combat.turn)
    for (const row of combat.order) row.id = remap(row.id)
    for (const a of [...combat.queue, ...combat.events]) {
      a.actor = remap(a.actor)
      a.target = remap(a.target)
    }
  }
  return book
}

export function newGroup(group) {
  return { id: id(), name: group.name, members: group.members.map(m => ({ ...structuredClone(m), id: id() })) }
}

export function removeScene(book, key) {
  if (book.scenes.length <= 1) throw Error('Keep at least one scene.')
  book.scenes = book.scenes.filter(s => s.id !== key)
  for (const s of book.scenes) s.exits = s.exits.filter(x => x !== key)
  if (book.start === key) book.start = book.scenes[0].id
  if (book.current === key) book.current = book.start
}

export const publicScene = ({ title, read }) => ({ title, read })
export const campaign = title => ({ id: id(), title, setting: '', notes: '' })

// Strict schemas keep backups self-contained and prevent unnoticed private fields.
const integer = (min = 0, max = 2100000) => n => Number.isInteger(n) && n >= min && n <= max
const text = s => typeof s === 'string' && s.length <= 16000
const name = s => text(s) && s.length <= 120 && !!s.trim()
const bool = v => typeof v === 'boolean'
export const token = v => typeof v === 'string' && /^[a-f0-9]{24}$/.test(v)
const optional = test => v => v === null || test(v)
const choice = (...choices) => value => choices.includes(value)
const array = (test, min = 0, max = 1000) => a =>
  Array.isArray(a) && a.length >= min && a.length <= max && a.every(test)
const record = shape => v => !!v && typeof v === 'object' && !Array.isArray(v) &&
  Object.keys(v).length === Object.keys(shape).length &&
  Object.entries(shape).every(([key, test]) => Object.hasOwn(v, key) && test(v[key]))
const unique = list => new Set(list).size === list.length
const refs = a => array(token)(a) && unique(a)
const move = record({ name, kind: choice('weapon','firearm','natural','melee'), value: integer(0,100),
  count: integer(1,100), bonus: integer(-1000,1000) })
const character = record({ id: token, name, role: text, cue: text, notes: text, skills: text, action: integer(),
  combatant: bool, hp: integer(), maxHp: integer(1), condition: text, attacks: array(move,1,20) })
const location = record({ id: token, title: name, read: text, notes: text, checks: text,
  clues: array(record({ id: token, text, found: bool })), exits: refs, roster: refs })
const participant = record({ id: token, score: optional(integer(-10000,2200000)), source: text, spent: bool,
  delay: bool })
const action = { id: token, actor: token, target: token, move: integer(0,19) }
const fight = record({ id: token, round: integer(), turn: choiceOrToken, order: array(participant),
  queue: array(record(action)), events: array(record({ ...action, round: integer(1), damage: integer(0,10000000),
    parry: bool, source: text, result: text }),0,10000) })
function choiceOrToken(key) { return key === '' || token(key) }
const validCampaign = record({ id: token, title: name, notes: text, setting: text })
const validBook = record({ id: token, type: choice('template','run'), title: name, campaign: choiceOrToken,
  notes: text, start: token, current: token, scenes: array(location,1), groups: array(record({
    id: token, name, members: array(character,1,100) })), players: array(record({ id: token, label: name })),
  combat: optional(fight), updated: integer(0,8640000000000000), source: choice(...modeIds) })

export function validate(book) {
  const fail = () => { throw Error('Invalid adventure data or broken reference.') }
  if (!validBook(book)) fail()
  const actors = members(book)
  const c = book.combat
  const ids = [book, ...book.scenes, ...book.scenes.flatMap(s => s.clues), ...book.groups, ...actors,
    ...book.players, ...(c ? [c, ...c.queue, ...c.events] : [])].map(x => x.id)
  if (!unique(ids) || !byId(book.scenes,book.start) || !byId(book.scenes,book.current) ||
    actors.some(a => a.hp > a.maxHp) || (book.type === 'template' && (c || book.players.length || book.campaign))) fail()
  for (const s of book.scenes) {
    if (s.exits.some(x => !byId(book.scenes,x)) || s.roster.some(x => !byId(book.groups,x))) fail()
  }
  if (!c) return
  if (!unique(c.order.map(p => p.id)) || c.order.some(p => !byId(actors,p.id) && !byId(book.players,p.id)) ||
      (c.turn && !byId(c.order,c.turn)) || (!c.round && c.turn)) fail()
  const npcAttack = a => byId(actors,a.actor)?.attacks[a.move] && byId(book.players,a.target)
  const playerAttack = a => byId(book.players,a.actor) && byId(actors,a.target) && a.move === 0 && !a.parry
  if (!c.queue.every(npcAttack) || c.events.some(e => !npcAttack(e) && !playerAttack(e))) fail()
  if (c.queue.some(a => !byId(c.order,a.actor) || !byId(c.order,a.target)) ||
      !unique(c.queue.map(a => a.actor)) || c.events.some(e => e.round > c.round)) fail()
}

export const limit = 5 * 1024 * 1024
export function backup(book, campaigns) {
  validate(book)
  const data = JSON.stringify({ version: 1, kind: book.type, book,
    campaign: byId(campaigns, book.campaign) ?? null }, null, 2)
  if (new Blob([data]).size > limit) throw Error('Backup exceeds 5 MiB.')
  return data
}

export function restore(data) {
  if (new Blob([data]).size > limit) throw Error('Backup exceeds 5 MiB.')
  const pack = JSON.parse(data)
  if (!record({ version: choice(1), kind: choice('template','run'), book: validBook,
    campaign: optional(validCampaign) })(pack) || pack.kind !== pack.book.type ||
    (pack.campaign?.id ?? '') !== pack.book.campaign) throw Error('Unsupported or invalid backup.')
  validate(pack.book)
  const book = copyBook(pack.book)
  if (pack.campaign) book.campaign = pack.campaign.id = id()
  return { book, campaign: pack.campaign }
}
