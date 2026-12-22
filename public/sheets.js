const text = (value, max = 80) => typeof value === 'string' && value.length <= max
const stat = value => Number.isInteger(value) && value >= 0 && value <= 2_100_000
const list = (items, max, check) => Array.isArray(items) && items.length <= max && items.every(check)

export function validSheet(s) {
  return !!s && text(s.name) && text(s.profession) && stat(s.hp) && stat(s.maxHp) && s.maxHp > 0 &&
    s.hp <= s.maxHp && ['unconscious', 'rage', 'truncated'].every(k => typeof s[k] === 'boolean') &&
    list(s.groups, 3, g => g && stat(g.aptitude) && stat(g.inspiration) && stat(g.maximum) &&
      g.inspiration <= g.maximum) && s.groups.length === 3 &&
    list(s.skills, 80, k => k && text(k.name, 64) && [0, 1, 2].includes(k.group) && stat(k.value)) &&
    ['advantages', 'disadvantages', 'traits', 'weapons'].every(key => list(s[key], 16, item => text(item, 96)))
}

function add(parent, tag, content, className) {
  const child = parent.ownerDocument.createElement(tag)
  if (content != null) child.textContent = content
  if (className) child.className = className
  parent.append(child)
  return child
}

function sheetCard(parent, seat, expanded) {
  const s = seat.sheet
  const card = add(parent, 'section', null, 'card hero')
  card.dataset.seat = seat.id
  const head = add(card, 'div', null, 'row')
  add(head, 'h2', s.name)
  const status = seat.recovering ? 'Reconnecting' : !s.hp ? 'Deceased' : s.unconscious ? 'Unconscious' : 'Active'
  add(head, 'span', status, 'state' + (status === 'Active' ? ' healthy' : ' caution'))
  const player = seat.field('h3').textContent
  add(card, 'small', [s.profession, player === s.name ? '' : player, s.rage ? 'Blood rage' : ''].filter(Boolean).join(' · '))
  const health = add(card, 'div', null, 'row health')
  add(health, 'span', 'Hit points', 'eyebrow')
  add(health, 'strong', s.hp + ' / ' + s.maxHp + ' HP')
  const bar = add(card, 'progress')
  bar.max = s.maxHp
  bar.value = s.hp
  bar.setAttribute('aria-label', 'Hit points')
  if (s.hp < s.maxHp / 4) bar.className = 'low'
  const stats = add(card, 'div', null, 'stats')
  const names = ['Action', 'Knowledge', 'Social']
  s.groups.forEach((g, index) => {
    const group = add(stats, 'div')
    add(group, 'span', names[index])
    add(group, 'strong', g.aptitude)
    add(group, 'small', g.inspiration + ' / ' + g.maximum + ' IP')
  })
  const details = add(card, 'details')
  details.open = expanded
  add(details, 'summary', 'Skills & equipment')
  names.forEach((group, index) => {
    const skills = s.skills.filter(skill => skill.group === index)
    if (!skills.length) return
    add(details, 'h3', group, 'eyebrow')
    for (const skill of skills) {
      const row = add(details, 'div', null, 'row skill')
      add(row, 'span', skill.name)
      add(row, 'strong', skill.value)
    }
  })
  for (const [label, items] of [['Weapons', s.weapons], ['Advantages', s.advantages],
      ['Disadvantages', s.disadvantages], ['Traits', s.traits]]) {
    if (!items.length) continue
    add(details, 'h3', label, 'eyebrow')
    add(details, 'div', items.join(' · '))
  }
  if (s.truncated) add(details, 'small', 'This large character sheet shows a selection of entries.')
}

function draw(parent, members) {
  const open = new Set([...parent.querySelectorAll('details[open]')].map(d => d.parentElement.dataset.seat))
  parent.replaceChildren()
  const sharing = members.filter(s => s.sheet)
  if (!sharing.length) {
    const empty = add(parent, 'section', null, 'card emptySheets')
    add(empty, 'h2', 'Waiting for character sheets')
    add(empty, 'p', 'In Hero Dossier, join with a character and turn on “Share live sheet” after admission.')
  }
  for (const seat of sharing) sheetCard(parent, seat, open.has(seat.id))
}

export function sheetView(seats) {
  const el = id => document.getElementById(id)
  let extra
  const render = () => {
    const members = [...seats.values()].filter(s => s.admitted)
    const count = members.filter(s => s.sheet).length
    el('sheetCount').textContent = count
    el('sharing').textContent = count + ' of ' + members.length + ' players sharing · IP = inspiration points'
    draw(el('sheetGrid'), members)
    if (extra && !extra.closed) draw(extra.document.getElementById('sheetGrid'), members)
  }
  function show(sheets) {
    el('tablePanel').hidden = sheets
    el('sheetPanel').hidden = !sheets
    el('tableTab').setAttribute('aria-pressed', String(!sheets))
    el('sheetTab').setAttribute('aria-pressed', String(sheets))
    if (sheets) render()
  }
  el('tabs').hidden = false
  el('tableTab').onclick = () => show(false)
  el('sheetTab').onclick = () => show(true)
  el('popout').onclick = () => {
    if (extra && !extra.closed) return extra.focus()
    extra = window.open('', '_blank')
    if (!extra) {
      el('popoutHelp').hidden = false
      return
    }
    const doc = extra.document
    doc.title = 'Character sheets · master-mind'
    const styles = new extra.CSSStyleSheet()
    styles.replaceSync([...document.styleSheets[0].cssRules].map(rule => rule.cssText).join('\n'))
    doc.adoptedStyleSheets = [styles]
    const main = add(doc.body, 'main')
    add(main, 'header', 'master-mind · Character sheets', 'brand')
    add(main, 'div', null, 'sheetGrid').id = 'sheetGrid'
    extra.addEventListener('pagehide', () => {
      doc.body.replaceChildren()
      extra = null
    }, { once: true })
    render()
  }
  window.addEventListener('pagehide', () => extra?.close())
  render()
  return render
}
