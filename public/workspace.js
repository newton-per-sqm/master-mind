import { t, label, language, knownError } from './i18n.js'
import { conditionName, conditionCode } from './combat.js'
import { id, byId, scene, attack, npc, able, adventure, campaign, example, copyBook, newGroup,
  removeScene, publicScene, backup, restore, validate, limit } from './adventure.js'
import { openLibrary } from './storage.js'
import { modeIds, modeName, modeOptions } from './modes.js'
import { esc, btn, field, number, area, tick, select, line, columns, lines, time, edit } from './forms.js'
import { battle } from './battle.js'

const el = key => document.getElementById(key)
const heading = (title,tools = '') => `<div class="row"><h2>${esc(title)}</h2>${tools}</div>`
const notes = text => `<p class="prose">${esc(text)}</p>`
const movement = (key,type) => btn('↑',type+'Up',key,'mini outline') + btn('↓',type+'Down',key,'mini outline')
const signed = n => !n ? '' : n > 0 ? ' + '+n : ' − '+(-n)
const preference = 'master-mind.gameMode'
const reorder = (list,index,to) => {
  if (index >= 0 && to >= 0 && to < list.length) list.splice(to,0,list.splice(index,1)[0])
}

export async function workspace(seats,roll,show,setTableMode,log) {
  let failureReason, store, book, current, generation = 0, drag
  const root = el('workspace')
  const status = el('save')
  let defaultMode = 'digital'
  try {
    const saved = localStorage.getItem(preference)
    if (modeIds.includes(saved)) defaultMode = saved
  } catch { /* The library can also be used without persistent preferences. */ }
  setTableMode(defaultMode)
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
    failureReason = message
    status.innerHTML = `${t('Save failed')} · ${esc(t(message))} ${btn(t('Retry'),'retry')} ${book ? btn(t('Export'),'export',book.id) : ''}`
    status.className = 'error'
  }
  async function save() {
    const n = ++generation
    failureReason = null
    label(status, 'Saving…')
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
        const saved = new Date()
        label(status, () => t('Saved') + ' · ' + saved.toLocaleTimeString(language))
      }
      return true
    } catch (error) {
      if (n === generation) failure(knownError(error, 'Storage unavailable'))
      return false
    }
  }
  function change() {
    if (book) {
      validate(book)
      book.updated = Date.now()
    }
    save()
    draw()
  }
  function open(next, saveNew = false, newCampaign) {
    if (!setTableMode(next?.source ?? defaultMode)) return false
    if (newCampaign) campaigns.push(newCampaign)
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
      open(pack.book,true,pack.campaign)
    } catch (error) { alert(t('Cannot restore file.') + ' ' + t(knownError(error, 'Unsupported or invalid backup.'))) }
  }
  function listing(item) {
    const isRun = item.type === 'run'
    const tag = isRun ? byId(campaigns,item.campaign)?.title || t('One-shot') : t('Template')
    return `<div class="entry"><div><span class="eyebrow">${esc(tag)}</span><h3>${esc(item.title)}</h3>
      <small>${esc(byId(item.scenes,item.current).title)} · ${time(item.updated)} · ${modeName(item.source)}</small></div>
      ${line(btn(isRun ? t('Continue') : t('Edit'),'open',item.id,''),
      isRun ? '' : btn(t('Start run'),'run',item.id),btn(t('Duplicate'),'duplicate',item.id),
      btn(isRun ? t('GM backup') : t('Export template'),'export',item.id),
      btn(t('Delete'),'deleteBook',item.id,'outline danger'))}</div>`
  }
  const campaignRuns = c => books.filter(b => b.campaign === c.id)
  function library() {
    const list = order()
    const runCount = c => {
      const count = campaignRuns(c).length
      return count === 1 ? t('1 run') : t('{0} runs', count)
    }
    return `<div class="modeDefaults">${modeOptions(defaultMode)}
      <small>${t('Applies to new adventures and the example. Saved games keep their own mode.')}</small></div>
      <div class="tools libraryActions">${btn(t('+ New adventure'),'new','','')}
      ${defaultMode === 'digital' ? btn(t('Quick table'),'quick') : ''}${btn(t('Restore backup'),'restore')}</div>
      <div class="shelves"><div>
      <section class="card">${heading(t('In play'))}
        ${list.filter(b => b.type === 'run').map(listing).join('') || `<p>${t('Start a run from a template or create a one-shot.')}</p>`}
      </section>
      <section class="card">${heading(t('Templates'))}
        ${list.filter(b => b.type === 'template').map(listing).join('')}
        <div class="sample"><span class="eyebrow">${t('Featured adventure · 4 scenes')}</span>
        <h2>${t('Mist over Holm')}</h2><p>${t('A missing passenger, a fogbound ferry and a pack of wolves.')}</p>
        ${line(btn(t('Play example'),'playExample','',''),btn(t('Edit a copy'),'sample'))}</div>
      </section></div><div>
      <section class="card">${heading(t('Campaigns'),btn(t('+ New'),'campaign'))}
      ${campaigns.map(c => `<div class="entry"><div><h3>${esc(c.title)}</h3><small>${c.setting ? esc(c.setting)+' · ' : ''}${runCount(c)}</small></div>
        ${line(btn(t('Edit'),'campaign',c.id),btn(t('Delete'),'deleteCampaign',c.id,'outline danger'))}</div>`).join('') ||
      `<p>${t('Group runs under one setting and keep campaign notes.')}</p>`}</section>
      <section class="card"><h3>${t('Local library')}</h3><p>${t('Saved in this browser at')} <strong>${esc(location.origin)}</strong>. ${t('Export a GM backup after each session. Backups and templates include private notes.')}</p></section>
      </div></div>`
  }
  function deleteEntry(list, key) {
    const item = byId(list,key)
    if (book || !item) return
    const isCampaign = list === campaigns
    const linked = isCampaign ? campaignRuns(item) : []
    const template = item.type === 'template'
    const title = isCampaign ? t('Delete campaign?') : template ? t('Delete template?') : t('Delete adventure?')
    const effect = isCampaign ? t('This deletes the campaign and its private notes.') :
      template ? t('This deletes the template. Runs already started from it are kept.') :
      t('This deletes the adventure, including its scenes, notes and progress.')
    const keep = linked.length === 1 ? t('1 run will remain as a one-shot.') :
      linked.length ? t('{0} runs will remain as one-shots.',linked.length) : ''
    const form = edit(title,`<h3>${esc(item.title)}</h3><p>${effect}</p>${keep ? `<p>${keep}</p>` : ''}`,
      () => { remove(); return false },t('Delete permanently'),form => {
        form.className = 'deleteEntry'
        form.querySelector('.tools [data-cancel]').autofocus = true
      })
    async function remove() {
      const index = list.indexOf(item)
      if (form.inert || index < 0) return
      const box = form.closest('dialog')
      form.inert = true
      box.oncancel = e => e.preventDefault()
      // Keep the dialog open until the library and all campaign links commit together.
      list.splice(index,1)
      for (const run of linked) run.campaign = ''
      const saved = await save()
      box.oncancel = null
      form.inert = false
      if (!saved) {
        list.splice(index,0,item)
        for (const run of linked) run.campaign = item.id
        form.querySelector('[role=alert]').textContent = t('Nothing was deleted.')+' '+t(failureReason)
        return
      }
      box.close()
      draw()
    }
  }
  function setMode(source) {
    if (!modeIds.includes(source)) throw Error('Choose a game mode.')
    if (source === book.source) return true
    if (!setTableMode(source)) return false
    combat.modeChanged()
    book.source = source
    return true
  }
  function settings(item) {
    return modeOptions(item?.source ?? defaultMode) + (item?.combat ?
      `<small>${t('Free play pauses the turn order. Switching modes cancels pending requests and clears undo history.')}</small>` : '')
  }
  function configure() {
    edit(t('Game mode'), settings(book), d => {
      if (book.source === d.source) return
      if (!setMode(d.source)) return false
      change()
    },t('Apply'))
  }
  function editBook(item,mode) {
    const isNew = !item
    const title = mode === 'run' ? t('Start a run') : isNew ? t('New adventure') : t('Adventure details')
    edit(title, field(t('Title'),'title',item?.title || '',true) +
      (isNew ? select(t('Create'),'kind',[['template',t('Reusable template')],['run',t('One-shot or campaign run')]]) : '') +
      (isNew || mode === 'run' || item.type === 'run' ?
        select(t('Campaign for this run'),'campaign',[['',t('Standalone')],...campaigns.map(c => [c.id,c.title]),['new',t('New campaign…')]],item?.campaign) +
        field(t('New campaign title'),'newCampaign') : '') +
      settings(item) + area(t('GM session notes'),'notes',item?.notes),
    d => {
      const next = isNew ? adventure(d.title,d.kind) : mode === 'run' ? copyBook(item,d.title) : item
      if (mode === 'run') { next.type = 'run'; next.current = next.start }
      let newCampaign
      if (next.type === 'run' && d.campaign === 'new') {
        if (!d.newCampaign.trim()) throw Error('Enter a campaign title.')
        newCampaign = campaign(d.newCampaign)
        d.campaign = newCampaign.id
      }
      if (next === book && !setMode(d.source)) return false
      Object.assign(next,{ title:d.title, source:d.source, notes:d.notes, campaign: next.type === 'run' ? d.campaign : '' })
      if (next !== book) return open(next,true,newCampaign)
      if (newCampaign) campaigns.push(newCampaign)
      change()
    },mode === 'run' ? t('Start run') : t('Save'))
  }
  function editCampaign(c) {
    edit(t('Campaign'), field(t('Title'),'title',c?.title,true) + field(t('Setting'),'setting',c?.setting) +
      area(t('Private campaign notes'),'notes',c?.notes),d => {
      if (c) Object.assign(c,d)
      else campaigns.push({ ...campaign(d.title), ...d })
      change()
    })
  }
  function editScene(s) {
    const next = s || scene('')
    edit(s ? t('Edit scene') : t('New scene'), field(t('Public title'),'title',next.title,true) +
      area(t('Read aloud'),'read',next.read) + area(t('Private notes'),'notes',next.notes) + area(t('Suggested checks'),'checks',next.checks) +
      area(t('Private clues · one per line'),'clues',next.clues.map(c => c.text).join('\n')) +
      tick(t('Starting scene'),'start','yes',next.id === book.start) +
      `<h3>${t('Linked exits')}</h3>` + book.scenes.filter(o => o !== s).map(o => tick(o.title,'exits',o.id,next.exits.includes(o.id))).join(''),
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
    const moveFields = (m,i) => `<fieldset><legend>${t('Attack')} ${i+1}</legend>${columns(
      field('Name','name'+i,m.name,true),select(t('Type'),'kind'+i,[['natural',t('Natural')],['melee',t('Unarmed')],['weapon',t('Weapon')],['firearm',t('Firearm')]],m.kind))}
      ${columns(number(t('Value'),'value'+i,m.value,0,100),number(t('D10s'),'count'+i,m.count,1,100),
        number('Bonus','bonus'+i,m.bonus,-1000,1000))}</fieldset>`
    let count = actor.attacks.length
    edit(group ? t('Short NPC sheet') : t('Add NPC or group'),
      columns(field('Name','name',actor.name,true),field(t('Role'),'role',actor.role)) +
      (!group ? columns(number(t('Members'),'size',1,1,100),field(t('Group name'),'group')) :
        group.members.length > 1 ? field(t('Group name'),'group',group.name,true) : '') +
      field(t('Aptitudes & skills'),'skills',actor.skills) + field(t('Roleplaying cue'),'cue',actor.cue) +
      area(t('Motivation & secrets'),'notes',actor.notes) + tick(t('Combatant'),'combatant','yes',actor.combatant) +
      `<div id="combatFields">${columns(number(t('HP'),'hp',actor.hp),number('Maximum','maxHp',actor.maxHp,1),number(t('Action'),'action',actor.action))}
      ${field(t('Condition'),'condition',conditionName(actor.condition))}<div id="moves">${actor.attacks.map(moveFields).join('')}</div>
      ${line(btn(t('+ Attack'),'extraMove'),btn(t('Remove last'),'removeMove'))}</div>`,
    d => {
      if (+d.hp > +d.maxHp) throw Error('HP exceeds the maximum.')
      const attacks = Array.from({length:count},(_,i) => ({ name:d['name'+i], kind:d['kind'+i], value:+d['value'+i],
        count:+d['count'+i], bonus:+d['bonus'+i] }))
      const c = book.combat
      if (c && [...c.events,...c.queue].some(e => e.actor === actor.id && e.move >= count)) throw Error('This attack is in use.')
      previousHP.delete(actor.id)
      Object.assign(actor,{ name:d.name, role:d.role, cue:d.cue, skills:d.skills, notes:d.notes, action:+d.action,
        combatant:!!d.combatant, hp:+d.hp, maxHp:+d.maxHp,
        condition:d.condition === conditionName(actor.condition) ? actor.condition : conditionCode(d.condition), attacks })
      if (!group) {
        const fresh = { id:id(), name:d.group.trim() || actor.name, members:Array.from({length:+d.size},(_,i) =>
          ({ ...structuredClone(actor), id:id(), name: +d.size === 1 ? d.name : d.name.slice(0,114)+' '+(i+1) })) }
        book.groups.push(fresh)
        current.roster.push(fresh.id)
        expanded.add(fresh.id)
      } else group.name = d.group || d.name
      change()
    },t('Save'),form => {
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
    return `<div class="npc"><div class="row"><h3>${esc(n.name)}</h3>${n.combatant ? `<strong>${n.hp}/${n.maxHp} ${t('HP')}</strong>` : ''}</div>
      <small>${esc([n.role,n.skills,conditionName(n.condition)].filter(Boolean).join(' · '))}</small>
      ${n.combatant ? `<progress value="${n.hp}" max="${n.maxHp}"></progress><small>${t('Action')} ${n.action} · ${n.attacks.map(a =>
        esc(a.name)+' '+a.value+' · '+a.count + t('D10') + signed(a.bonus)).join(' / ')}</small>` : ''}
      ${line(btn(t('Sheet'),'actor',n.id), n.combatant ? btn(t('Damage / heal'),'hp',n.id)+
        (previousHP.has(n.id)?btn(t('Undo HP'),'undoHP',n.id):'')+
        btn(n.condition === 'Withdrawn' ? t('Return'):t('Withdraw'),'withdraw',n.id) : '',
        btn(t('Duplicate'),'clone',n.id))}</div>`
  }
  function groupCard(g,here) {
    const multiple = g.members.length > 1
    const first = g.members[0]
    const tools = here ? line(movement(g.id,'group'),btn(t('Unlink'),'unlink',g.id,'mini outline')) : ''
    return `<div class="group" data-group="${g.id}" draggable="${here}">
      ${multiple ? `<div class="row"><strong>${esc(g.name)} ×${g.members.length}</strong>${book.source === 'manual' ? '' : `<span class="state">${g.members.filter(able).length} ${t('active')}</span>`}</div>
        <small>${first.combatant ? esc(first.attacks[0].name)+' '+first.attacks[0].value+' · '+first.attacks[0].count + t('D10') + signed(first.attacks[0].bonus) : esc(first.role)}</small>
        ${line(btn(expanded.has(g.id)?t('Collapse'):t('Members'),'expand',g.id),btn(t('+ Member'),'clone',first.id),btn(t('Copy group'),'copyGroup',g.id))}
        ${expanded.has(g.id) ? g.members.map(card).join('') : ''}` : card(first)}
      ${tools}</div>`
  }
  function roster() {
    const cards = (ids,here=false) => ids.map(key => groupCard(byId(book.groups,key),here)).join('')
    const others = book.scenes.filter(s => s !== current && s.roster.length)
    const unused = book.groups.filter(g => !book.scenes.some(s => s.roster.includes(g.id)))
    return `<section class="card"><span class="eyebrow">${t('NPCs by scene')}</span>${heading(current.title)}
      ${line(btn(t('+ NPC or group'),'npc'),btn(t('From library'),'link'))}${cards(current.roster,true)}
      ${others.map(s => `<details><summary>${esc(s.title)} · ${s.roster.length}</summary>${cards(s.roster)}</details>`).join('')}
      ${unused.length ? `<details><summary>${t('Unassigned')}</summary>${cards(unused.map(g => g.id))}</details>` : ''}</section>`
  }
  function draw() {
    const playing = !!book
    document.body.classList.toggle('editing',playing)
    if (!playing) { root.innerHTML = library(); return }
    const s = current
    const c = byId(campaigns,book.campaign)
    const managed = run() && book.source !== 'manual'
    root.innerHTML = `<div class="bookTitle"><div>${btn(t('‹ Library'),'home','','plain')}
        <span class="eyebrow">${esc(c?.title || (run()?t('One-shot'):t('Template')))}</span><h2>${esc(book.title)}</h2></div>
      ${line(btn(t('Game mode')+' '+modeName(book.source),'configure','','modeButton'),btn('Details','details'),btn(run()?t('GM backup'):t('Export template'),'export',book.id),
        !run() ? btn(t('Start run'),'run',book.id,'') : book.source === 'digital' ? btn(t('Invite party'),'quick') : '')}</div>
      ${book.source === 'manual' && book.combat ? `<p class="sample">${t('Turn order paused. Choose guided or connected play to resume.')}</p>` : ''}
      <div class="desk ${managed ? '' : 'preparing'}">
      <aside><section class="card"><span class="eyebrow">${t('Scenes')}</span>
        ${book.scenes.map((o,i) => btn((i+1)+'   '+o.title+(book.start===o.id?'  ✦':''),'jump',o.id,'scene '+(s===o?'chosen':'outline'))).join('')}
        ${line(btn(t('+ Scene'),'addScene'),movement(s.id,'scene'))}
        ${line(btn(t('Duplicate'),'dupScene'),btn(t('Delete'),'deleteScene'))}</section>
        ${book.notes || c || (run() && !managed) ? `<section class="card"><h3>${t('GM journal')}</h3>${notes(book.notes)}${btn(t('Edit notes'),'journal')}${c ? btn(t('Campaign notes'),'campaign',c.id):''}</section>` : ''}
        <small>${t('Private files')} · ${esc(location.origin)}</small>
      </aside>
      <div><section class="card"><span class="eyebrow">${t('Scene')} ${book.scenes.indexOf(s)+1} / ${book.scenes.length}</span>
      ${heading(s.title)}${line(btn(t('Edit scene'),'editScene'),btn(t('Player preview'),'preview'))}
      <blockquote>${esc(s.read || t('Add read-aloud text in the scene editor.'))}</blockquote>
      ${s.notes || s.checks ? `<span class="eyebrow">${t('GM only')}</span>`+notes(s.notes)+notes(s.checks):''}
      ${s.clues.map(clue => run() ? tick(clue.text,'clue',clue.id,clue.found) : notes('◇ '+clue.text)).join('')}
      ${line(...s.exits.map(key => btn('→ '+byId(book.scenes,key).title,'jump',key)))}</section>
      ${roster()}</div>${managed ? '<aside id="battle">'+combat.html()+'</aside>' : ''}</div>`
  }
  const commands = {
    journal: () => edit(t('GM journal'),area(t('GM session notes'),'notes',book.notes),d => {
      book.notes = d.notes
      change()
    }),
    configure, quick: () => show('table'), new: () => editBook(), details: () => editBook(book),
    sample: () => open({ ...example(), source:defaultMode },true),
    playExample: () => open({ ...example(), type:'run', source:defaultMode },true),
    campaign: key => editCampaign(byId(campaigns,key)),
    deleteBook: key => deleteEntry(books,key), deleteCampaign: key => deleteEntry(campaigns,key),
    retry: save, restore: () => el('restore').click(), export: key => download(byId(books,key)),
    home: () => open(), open: key => open(byId(books,key)), run: key => editBook(byId(books,key),'run'),
    duplicate: key => { const b=byId(books,key); open(copyBook(b,b.title.slice(0,110)+t(' · Copy')),true) },
    jump: key => { book.current=key; current=active(); change() },
    editScene: () => editScene(current), addScene: () => editScene(),
    dupScene: () => {
      const s = structuredClone(current)
      s.id = id()
      s.title = s.title.slice(0,110)+t(' · Copy')
      s.clues.forEach(clue => { clue.id=id() })
      book.scenes.splice(book.scenes.indexOf(current)+1,0,s)
      commands.jump(s.id)
    },
    deleteScene: () => {
      if (confirm(t('Delete this scene and all exits leading to it? NPCs stay in the library.'))) {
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
      edit(t('NPC library'),select(t('Group or NPC'),'group',items)+tick(t('Create an independent copy'),'copy')+
        `<small>${t('Link within this adventure to share HP between scenes. Other adventures always supply a copy.')}</small>`,d => {
        const g = byId(library.flatMap(b => b.groups),d.group)
        if (d.copy || !book.groups.includes(g)) {
          const clone = newGroup(g)
          book.groups.push(clone); current.roster.push(clone.id)
        } else if (!current.roster.includes(g.id)) current.roster.push(g.id)
        change()
      },t('Place in scene'))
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
    } catch (error) { alert(t(error.message)) }
  })
  root.onchange = e => {
    if (e.target.name === 'source' && !book) {
      const mode = e.target.value
      if (setTableMode(mode)) {
        defaultMode = mode
        try { localStorage.setItem(preference,mode) } catch { /* Keep the tab preference. */ }
      }
      draw()
      root.querySelector('[name=source]:checked').focus({preventScroll:true})
    }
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
  function redraw() {
    const open = [...root.querySelectorAll('details')].map(d => d.open)
    draw()
    root.querySelectorAll('details').forEach((d,i) => { d.open = !!open[i] })
    if (failureReason) failure(failureReason)
  }
  return { ...combat, redraw }
}
