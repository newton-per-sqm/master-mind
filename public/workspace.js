import { id, byId, scene, attack, npc, able, adventure, campaign, example, copyBook, newGroup,
  removeScene, publicScene, backup, restore, validate, limit } from './adventure.js'
import { openLibrary } from './storage.js'
import { esc, btn, field, number, area, tick, select, line, columns, lines, time, edit } from './forms.js'
import { battle } from './battle.js'

const el = key => document.getElementById(key)
const intro = (title, text) => {
  el('heading').textContent = title
  el('subtitle').textContent = text
}
const heading = (title,tools = '') => `<div class="row"><h2>${esc(title)}</h2>${tools}</div>`
const notes = text => `<p class="prose">${esc(text)}</p>`
const movement = (key,type) => btn('↑',type+'Up',key,'mini outline') + btn('↓',type+'Down',key,'mini outline')
const signed = n => !n ? '' : n > 0 ? ' + '+n : ' − '+(-n)
const sourceOptions = [['digital','Digital'],['physical','Physical']]
const reorder = (list,index,to) => {
  if (index >= 0 && to >= 0 && to < list.length) list.splice(to,0,list.splice(index,1)[0])
}

export async function workspace(seats,roll,show,log) {
  let store, book, current, generation = 0, drag
  const root = el('workspace')
  const status = el('save')
  const expanded = new Set()
  const previousHP = new Map()
  const empty = { books: [], campaigns: [] }
  try { store = await openLibrary() } catch { failure('Storage unavailable. Export before closing.') }
  const data = store?.data ?? empty
  const { books, campaigns } = data
  const combat = battle({ seats, roll, change, draw, log, previousHP, getBook: () => book, scene: () => current })
  const run = () => book?.type === 'run'
  const active = () => byId(book.scenes,book.current)
  const order = () => books.slice().sort((a,b) => b.updated-a.updated)

  function failure(message) {
    status.innerHTML = `Save failed · ${esc(message)} ${btn('Retry','retry')} ${book ? btn('Export','export',book.id) : ''}`
    status.className = 'error'
  }
  async function save() {
    const n = ++generation
    status.textContent = 'Saving…'
    try {
      if (!store) {
        const retry = await openLibrary()
        if (retry.data.revision) throw Error('A library exists. Export and reload.')
        Object.assign(retry.data,data)
        store = retry
      }
      await store.save()
      if (n === generation) {
        status.className = ''
        status.textContent = 'Saved · ' + new Date().toLocaleTimeString()
      }
    } catch (error) { if (n === generation) failure(error?.message ?? 'Storage unavailable') }
  }
  function change() {
    if (book) {
      validate(book)
      book.updated = Date.now()
    }
    save()
    draw()
  }
  function open(next, saveNew = false) {
    if (next !== book) {
      combat.reset()
      expanded.clear()
      previousHP.clear()
    }
    book = next
    current = book && active()
    if (saveNew) { books.push(book); change() }
    else draw()
    window.scrollTo(0,0)
  }
  function download(item) {
    const a = document.createElement('a')
    a.download = item.title.replace(/[^\w-]/g,'_') + '-' + item.type + '.json'
    a.href = URL.createObjectURL(new Blob([backup(item,campaigns)], { type:'application/json' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href),10000)
  }
  el('restore').onchange = async e => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > limit) throw Error('Backup exceeds 5 MiB.')
      const pack = restore(await file.text())
      if (pack.campaign) campaigns.push(pack.campaign)
      open(pack.book,true)
    } catch (error) { alert('Cannot restore file. ' + error.message) }
  }
  function listing(item) {
    const isRun = item.type === 'run'
    const tag = isRun ? byId(campaigns,item.campaign)?.title || 'One-shot' : 'Template'
    return `<div class="entry"><div><span class="eyebrow">${esc(tag)}</span><h3>${esc(item.title)}</h3>
      <small>${esc(byId(item.scenes,item.current).title)} · ${time(item.updated)}</small></div>
      ${line(btn(isRun ? 'Continue' : 'Edit','open',item.id,''),
      isRun ? '' : btn('Start run','run',item.id),btn('Duplicate','duplicate',item.id),
      btn(isRun ? 'GM backup' : 'Export template','export',item.id))}</div>`
  }
  function library() {
    intro('Adventure library','Prepare a story or pick up where you left off.')
    const list = order()
    return `<div class="tools libraryActions">${btn('+ New adventure','new','','')}
      ${btn('Quick table','quick')}${btn('Restore backup','restore')}</div>
      <div class="shelves"><div>
      <section class="card">${heading('In play')}
        ${list.filter(b => b.type === 'run').map(listing).join('') || '<p>Start a run from a template or create a one-shot.</p>'}
      </section>
      <section class="card">${heading('Templates')}
        ${list.filter(b => b.type === 'template').map(listing).join('')}
        <div class="sample"><span class="eyebrow">Featured adventure · 4 scenes</span>
        <h2>Nebel über Holm</h2><p>A missing passenger, a fogbound ferry and a pack of wolves.</p>
        ${line(btn('Play example','playExample','',''),btn('Edit a copy','sample'))}</div>
      </section></div><div>
      <section class="card">${heading('Campaigns',btn('+ New','campaign'))}
      ${campaigns.map(c => `<div class="entry"><div><h3>${esc(c.title)}</h3><small>${esc(c.setting)} · ${books.filter(b => b.campaign === c.id).length} runs</small></div>${btn('Edit','campaign',c.id)}</div>`).join('') ||
      '<p>Group runs under one setting and keep campaign notes.</p>'}</section>
      <section class="card"><h3>Local library</h3><p>Saved in this browser at <strong>${esc(location.origin)}</strong>. Export a GM backup after each session. Backups and templates include private notes.</p></section>
      </div></div>`
  }
  function editBook(item,mode) {
    const isNew = !item
    const title = mode === 'run' ? 'Start a run' : isNew ? 'New adventure' : 'Adventure details'
    edit(title, field('Title','title',item?.title || '',true) +
      (isNew ? select('Create','kind',[['template','Reusable template'],['run','One-shot or campaign run']]) : '') +
      (isNew || mode === 'run' || item.type === 'run' ?
        select('Campaign for this run','campaign',[['','Standalone'],...campaigns.map(c => [c.id,c.title]),['new','New campaign…']],item?.campaign) +
        field('New campaign title','newCampaign') : '') +
      select('Default dice','source',sourceOptions,item?.source) + area('GM session notes','notes',item?.notes),
    d => {
      const next = isNew ? adventure(d.title,d.kind) : mode === 'run' ? copyBook(item,d.title) : item
      if (mode === 'run') { next.type = 'run'; next.current = next.start }
      if (next.type === 'run' && d.campaign === 'new') {
        if (!d.newCampaign.trim()) throw Error('Enter a campaign title.')
        const c = campaign(d.newCampaign)
        campaigns.push(c)
        d.campaign = c.id
      }
      Object.assign(next,{ title:d.title, source:d.source, notes:d.notes, campaign: next.type === 'run' ? d.campaign : '' })
      if (next === book) change()
      else open(next,true)
    },mode === 'run' ? 'Start run' : 'Save')
  }
  function editCampaign(c) {
    edit('Campaign', field('Title','title',c?.title,true) + field('Setting','setting',c?.setting) +
      area('Private campaign notes','notes',c?.notes),d => {
      if (c) Object.assign(c,d)
      else campaigns.push({ ...campaign(d.title), ...d })
      change()
    })
  }
  function editScene(s) {
    const next = s || scene('')
    edit(s ? 'Edit scene' : 'New scene', field('Public title','title',next.title,true) +
      area('Read aloud','read',next.read) + area('Private notes','notes',next.notes) + area('Suggested checks','checks',next.checks) +
      area('Private clues · one per line','clues',next.clues.map(c => c.text).join('\n')) +
      tick('Starting scene','start','yes',next.id === book.start) +
      '<h3>Linked exits</h3>' + book.scenes.filter(o => o !== s).map(o => tick(o.title,'exits',o.id,next.exits.includes(o.id))).join(''),
    (d,form) => {
      const old = next.clues.slice()
      const clues = lines(d.clues).map(text => {
        const i = old.findIndex(c => c.text === text)
        return i < 0 ? { id:id(), text, found:false } : old.splice(i,1)[0]
      })
      if (clues.length > 1000) throw Error('Maximum 1,000 clues.')
      Object.assign(next,{ title:d.title, read:d.read, notes:d.notes, checks:d.checks, clues, exits:form.getAll('exits') })
      if (d.start) book.start = next.id
      if (!s) { book.scenes.push(next); current = next; book.current = next.id }
      change()
    })
  }
  function editNPC(group, actor = npc('')) {
    const moveFields = (m,i) => `<fieldset><legend>Attack ${i+1}</legend>${columns(
      field('Name','name'+i,m.name,true),select('Type','kind'+i,[['natural','Natural'],['melee','Unarmed'],['weapon','Weapon'],['firearm','Firearm']],m.kind))}
      ${columns(number('Value','value'+i,m.value,0,100),number('D10s','count'+i,m.count,1,100),
        number('Bonus','bonus'+i,m.bonus,-1000,1000))}</fieldset>`
    let count = actor.attacks.length
    edit(group ? 'Short NPC sheet' : 'Add NPC or group',
      columns(field('Name','name',actor.name,true),field('Role','role',actor.role)) +
      (!group ? columns(number('Members','size',1,1,100),field('Group name','group')) :
        group.members.length > 1 ? field('Group name','group',group.name,true) : '') +
      field('Aptitudes & skills','skills',actor.skills) + field('Roleplaying cue','cue',actor.cue) +
      area('Motivation & secrets','notes',actor.notes) + tick('Combatant','combatant','yes',actor.combatant) +
      `<div id="combatFields">${columns(number('HP','hp',actor.hp),number('Maximum','maxHp',actor.maxHp,1),number('Action','action',actor.action))}
      ${field('Condition','condition',actor.condition)}<div id="moves">${actor.attacks.map(moveFields).join('')}</div>
      ${line(btn('+ Attack','extraMove'),btn('Remove last','removeMove'))}</div>`,
    d => {
      if (+d.hp > +d.maxHp) throw Error('HP exceeds the maximum.')
      const attacks = Array.from({length:count},(_,i) => ({ name:d['name'+i], kind:d['kind'+i], value:+d['value'+i],
        count:+d['count'+i], bonus:+d['bonus'+i] }))
      const c = book.combat
      if (c && [...c.events,...c.queue].some(e => e.actor === actor.id && e.move >= count)) throw Error('This attack is in use.')
      previousHP.delete(actor.id)
      Object.assign(actor,{ name:d.name, role:d.role, cue:d.cue, skills:d.skills, notes:d.notes, action:+d.action,
        combatant:!!d.combatant, hp:+d.hp, maxHp:+d.maxHp, condition:d.condition, attacks })
      if (!group) {
        const fresh = { id:id(), name:d.group.trim() || actor.name, members:Array.from({length:+d.size},(_,i) =>
          ({ ...structuredClone(actor), id:id(), name: +d.size === 1 ? d.name : d.name.slice(0,114)+' '+(i+1) })) }
        book.groups.push(fresh)
        current.roster.push(fresh.id)
        expanded.add(fresh.id)
      } else group.name = d.group || d.name
      change()
    },'Save',form => {
      const toggle = () => { el('combatFields').hidden = !form.elements.combatant.checked }
      form.elements.combatant.onchange = toggle
      toggle()
      form.querySelector('[data-do=extraMove]').onclick = () => {
        if (count < 20) el('moves').insertAdjacentHTML('beforeend',moveFields(attack(),count++))
      }
      form.querySelector('[data-do=removeMove]').onclick = () => {
        if (count > 1) { el('moves').lastElementChild.remove(); count-- }
      }
    })
  }
  function card(n) {
    return `<div class="npc"><div class="row"><h3>${esc(n.name)}</h3>${n.combatant ? `<strong>${n.hp}/${n.maxHp} HP</strong>` : ''}</div>
      <small>${esc([n.role,n.skills,n.condition].filter(Boolean).join(' · '))}</small>
      ${n.combatant ? `<progress value="${n.hp}" max="${n.maxHp}"></progress><small>Action ${n.action} · ${n.attacks.map(a =>
        esc(a.name)+' '+a.value+' · '+a.count+'D10'+signed(a.bonus)).join(' / ')}</small>` : ''}
      ${line(btn('Sheet','actor',n.id), n.combatant ? btn('Damage / heal','hp',n.id)+
        (previousHP.has(n.id)?btn('Undo HP','undoHP',n.id):'')+
        btn(n.condition === 'Withdrawn' ? 'Return':'Withdraw','withdraw',n.id) : '',
        btn('Duplicate','clone',n.id))}</div>`
  }
  function groupCard(g,here) {
    const multiple = g.members.length > 1
    const first = g.members[0]
    const tools = here ? line(movement(g.id,'group'),btn('Unlink','unlink',g.id,'mini outline')) : ''
    return `<div class="group" data-group="${g.id}" draggable="${here}">
      ${multiple ? `<div class="row"><strong>${esc(g.name)} ×${g.members.length}</strong><span class="state">${g.members.filter(able).length} active</span></div>
        <small>${first.combatant ? esc(first.attacks[0].name)+' '+first.attacks[0].value+' · '+first.attacks[0].count+'D10'+signed(first.attacks[0].bonus) : esc(first.role)}</small>
        ${line(btn(expanded.has(g.id)?'Collapse':'Members','expand',g.id),btn('+ Member','clone',first.id),btn('Copy group','copyGroup',g.id))}
        ${expanded.has(g.id) ? g.members.map(card).join('') : ''}` : card(first)}
      ${tools}</div>`
  }
  function roster() {
    const cards = (ids,here=false) => ids.map(key => groupCard(byId(book.groups,key),here)).join('')
    const others = book.scenes.filter(s => s !== current && s.roster.length)
    const unused = book.groups.filter(g => !book.scenes.some(s => s.roster.includes(g.id)))
    return `<section class="card"><span class="eyebrow">NPCs by scene</span>${heading(current.title)}
      ${line(btn('+ NPC or group','npc'),btn('From library','link'))}${cards(current.roster,true)}
      ${others.map(s => `<details><summary>${esc(s.title)} · ${s.roster.length}</summary>${cards(s.roster)}</details>`).join('')}
      ${unused.length ? `<details><summary>Unassigned</summary>${cards(unused.map(g => g.id))}</details>` : ''}</section>`
  }
  function draw() {
    const playing = !!book
    document.body.classList.toggle('editing',playing)
    if (!playing) { root.innerHTML = library(); return }
    const s = current
    const c = byId(campaigns,book.campaign)
    root.innerHTML = `<div class="bookTitle"><div>${btn('‹ Library','home','','plain')}
        <span class="eyebrow">${esc(c?.title || (run()?'One-shot':'Template'))}</span><h2>${esc(book.title)}</h2></div>
      ${line(btn('Details','details'),btn(run()?'GM backup':'Export template','export',book.id),
        run() ? btn('Invite party','quick') : btn('Start run','run',book.id,''))}</div>
      <div class="desk ${run() ? '' : 'preparing'}">
      <aside><section class="card"><span class="eyebrow">Scenes</span>
        ${book.scenes.map((o,i) => btn((i+1)+'   '+o.title+(book.start===o.id?'  ✦':''),'jump',o.id,'scene '+(s===o?'chosen':'outline'))).join('')}
        ${line(btn('+ Scene','addScene'),movement(s.id,'scene'))}
        ${line(btn('Duplicate','dupScene'),btn('Delete','deleteScene'))}</section>
        ${book.notes || c ? `<section class="card"><h3>GM journal</h3>${notes(book.notes)}${c ? btn('Campaign notes','campaign',c.id):''}</section>` : ''}
        <small>Private files · ${esc(location.origin)}</small>
      </aside>
      <div><section class="card"><span class="eyebrow">Scene ${book.scenes.indexOf(s)+1} / ${book.scenes.length}</span>
      ${heading(s.title)}${line(btn('Edit scene','editScene'),btn('Player preview','preview'))}
      <blockquote>${esc(s.read || 'Add read-aloud text in the scene editor.')}</blockquote>
      ${s.notes || s.checks ? '<span class="eyebrow">GM only</span>'+notes(s.notes)+notes(s.checks):''}
      ${s.clues.map(clue => run() ? tick(clue.text,'clue',clue.id,clue.found) : notes('◇ '+clue.text)).join('')}
      ${line(...s.exits.map(key => btn('→ '+byId(book.scenes,key).title,'jump',key)))}</section>
      ${roster()}</div>${run() ? '<aside id="battle">'+combat.html()+'</aside>' : ''}</div>`
  }
  const commands = {
    quick: () => show('table'), new: () => editBook(), details: () => editBook(book),
    sample: () => open(example(),true), playExample: () => { const b=example(); b.type='run'; open(b,true) },
    campaign: key => editCampaign(byId(campaigns,key)),
    retry: save, restore: () => el('restore').click(), export: key => download(byId(books,key)),
    home: () => open(), open: key => open(byId(books,key)), run: key => editBook(byId(books,key),'run'),
    duplicate: key => { const b=byId(books,key); open(copyBook(b,b.title.slice(0,110)+' · Copy'),true) },
    jump: key => { book.current=key; current=active(); change() },
    editScene: () => editScene(current), addScene: () => editScene(),
    dupScene: () => {
      const s = structuredClone(current)
      s.id = id()
      s.title = s.title.slice(0,110)+' · Copy'
      s.clues.forEach(clue => { clue.id=id() })
      book.scenes.splice(book.scenes.indexOf(current)+1,0,s)
      commands.jump(s.id)
    },
    deleteScene: () => {
      if (confirm('Delete this scene and all exits leading to it? NPCs stay in the library.')) {
        removeScene(book,current.id); current = active(); change()
      }
    },
    preview: () => { const p=publicScene(current); edit(p.title,notes(p.read)) },
    npc: () => editNPC(), expand: key => { if (!expanded.delete(key)) expanded.add(key); draw() },
    unlink: key => { current.roster = current.roster.filter(k => k !== key); change() },
    copyGroup: key => {
      const g = newGroup(byId(book.groups,key))
      book.groups.push(g); current.roster.push(g.id); change()
    },
    link: () => {
      const library = [book,...books.filter(b => b !== book &&
        (b.type === 'template' || (book.campaign && b.campaign === book.campaign)))]
      const items = library.flatMap(b => b.groups.map(g => [g.id,b.title+' · '+g.name]))
      if (!items.length) throw Error('Create an NPC first.')
      edit('NPC library',select('Group or NPC','group',items)+tick('Create an independent copy','copy')+
        '<small>Link within this adventure to share HP between scenes. Other adventures always supply a copy.</small>',d => {
        const g = byId(library.flatMap(b => b.groups),d.group)
        if (d.copy || !book.groups.includes(g)) {
          const clone = newGroup(g)
          book.groups.push(clone); current.roster.push(clone.id)
        } else if (!current.roster.includes(g.id)) current.roster.push(g.id)
        change()
      },'Place in scene')
    }
  }
  function actorAction(action,key) {
    const g = book.groups.find(g => byId(g.members,key))
    const n = byId(g.members,key)
    if (action === 'actor') return editNPC(g,n)
    if (action === 'clone') {
      if (g.members.length >= 100) throw Error('Maximum 100 members.')
      g.members.push({ ...structuredClone(n),id:id(),name:n.name.slice(0,112).replace(/ [0-9]+$/,'')+' '+(g.members.length+1) })
      expanded.add(g.id)
    }
    if (action === 'withdraw') {
      n.condition = n.condition === 'Withdrawn' ? '' : 'Withdrawn'
      previousHP.delete(key)
    }
    if (action === 'undoHP') {
      Object.assign(n,previousHP.get(key))
      previousHP.delete(key)
    }
    if (action === 'hp') return combat.health(n,previousHP)
    change()
  }
  el('adventurePanel').addEventListener('click',e => {
    const b = e.target.closest('[data-do]')
    if (!b || b.closest('dialog')) return
    const { do: action,key } = b.dataset
    try {
      if (Object.hasOwn(commands,action)) commands[action](key)
      else if (/^(scene|group)(Up|Down)$/.test(action)) {
        const list = action.startsWith('scene') ? book.scenes : current.roster
        const i = list.indexOf(action.startsWith('scene') ? current : key)
        reorder(list,i,i+(action.endsWith('Up')?-1:1)); change()
      } else if (['hp','undoHP','actor','withdraw','clone'].includes(action)) actorAction(action,key)
      else combat.click(action,key)
    } catch (error) { alert(error.message) }
  })
  root.onchange = e => {
    if (e.target.name === 'clue') { byId(current.clues,e.target.value).found = e.target.checked; change() }
  }
  root.ondragstart = e => { drag = e.target.closest('[draggable=true]')?.dataset.group }
  root.ondragover = e => { if (drag) e.preventDefault() }
  root.ondrop = e => {
    e.preventDefault()
    if (!drag) return
    reorder(current.roster,current.roster.indexOf(drag),current.roster.indexOf(e.target.closest('[data-group]')?.dataset.group))
    change()
  }
  root.ondragend = () => { drag = null }
  draw()
  return combat
}
