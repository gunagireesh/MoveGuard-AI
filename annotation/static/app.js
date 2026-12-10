// MoveGuard AI rep annotation tool (no build step, no external libraries).
'use strict'

const $ = (id) => document.getElementById(id)
const S = {
  cfg: null, queue: [], mine: {}, disagreements: [], visible: [], cur: null,
  clip: null, looping: false, adj: { start: null, end: null }, speed: 1,
}
const FRAME_S = () => 1 / ((S.cur && S.cur.fps) || 15)

async function api(path, opts) {
  const r = await fetch(path, opts)
  const body = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`)
  return body
}
const annotator = () => $('annotator').value.trim()
const mode = () => $('mode').value
const fmt = (ms) => (ms / 1000).toFixed(2) + ' s'

// ---------- loading ----------
async function init() {
  S.cfg = await api('/api/config')
  buildForm()
  $('annotator').value = localStorage.getItem('mg-annotator') || ''
  $('mode').value = localStorage.getItem('mg-mode') || 'label'
  if (S.cfg.blind_calibration) {   // one annotator per session, first pass only, saved labels locked
    $('annotator').value = S.cfg.fixed_annotator; $('annotator').readOnly = true
    $('mode').value = 'label'; $('mode').disabled = true
    $('calBanner').hidden = false
  }
  for (const id of ['fView', 'fState', 'fDetection']) $(id).addEventListener('change', () => { renderList(); blurControls() })
  $('annotator').addEventListener('change', reload)
  $('mode').addEventListener('change', () => { localStorage.setItem('mg-mode', mode()); reload() })
  $('helpLink').addEventListener('click', (e) => { e.preventDefault(); $('keys').showModal() })
  wirePlayer()
  $('form').addEventListener('submit', (e) => { e.preventDefault(); save() })
  $('skip').addEventListener('click', () => step(1))
  document.addEventListener('keydown', onKey)
  await reload()
}

async function reload() {
  const a = annotator()
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(a)) {
    $('empty').textContent = 'Enter your annotator ID (letters, digits, _ or -) to start.'
    $('empty').hidden = false; $('item').hidden = true; $('panel').hidden = true; $('list').innerHTML = ''
    return
  }
  if (!S.cfg.blind_calibration) localStorage.setItem('mg-annotator', a)
  ;[S.queue, S.mine] = await Promise.all([api(`/api/queue?annotator=${encodeURIComponent(a)}`), api(`/api/annotations?annotator=${encodeURIComponent(a)}`)])
  S.disagreements = mode() === 'adjudicate' ? await api('/api/disagreements') : []
  $('resolution').hidden = mode() !== 'adjudicate'
  renderList()
  blurControls()
  const first = S.visible.find((q) => !isDone(q)) || S.visible[0]
  if (first) open(first.rep_uid); else showEmpty()
}

// After choosing in a drop-down, give the keyboard back to the shortcuts (Space would reopen the list).
function blurControls() {
  if (['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) document.activeElement.blur()
}

function showEmpty() {
  $('item').hidden = true; $('panel').hidden = true; $('empty').hidden = false
  $('empty').textContent = mode() === 'adjudicate' ? 'No disagreements to resolve.'
    : mode() === 'second' ? 'Nothing waiting for a second review: items appear here once another annotator has labelled them.'
    : 'No items match the filters.'
}

function isDone(q) {
  if (mode() === 'adjudicate') return S.disagreements.find((d) => d.rep_uid === q.rep_uid)?.status === 'resolved'
  return Boolean(S.mine[q.rep_uid])
}

function pool() {
  if (mode() === 'adjudicate') {
    const ids = new Set(S.disagreements.map((d) => d.rep_uid))
    return S.queue.filter((q) => ids.has(q.rep_uid))
  }
  if (mode() === 'second') return S.queue.filter((q) => q.second_review && (q.annotated_by_others > 0 || S.mine[q.rep_uid]))
  return S.queue
}

function renderList() {
  const v = $('fView').value, st = $('fState').value, det = $('fDetection').value
  S.visible = pool().filter((q) => (!v || q.view === v) && (!det || q.detection === det) &&
    (st === 'all' || (st === 'done') === isDone(q)))
  const list = $('list'); list.innerHTML = ''
  let lastVid = null
  for (const q of S.visible) {
    if (q.video_id !== lastVid) {
      const h = document.createElement('li'); h.className = 'vid'; h.textContent = `${q.video_id.replace('_squat_', ' · ')}`
      list.appendChild(h); lastVid = q.video_id
    }
    const li = document.createElement('li')
    li.dataset.uid = q.rep_uid
    const done = isDone(q)
    li.innerHTML = `<span>#${q.rep_number} ${q.detection === 'counted' ? '' : '<i>(' + q.detection + ')</i>'}</span><span class="st ${done ? 'done' : ''}">${done ? '✓ ' + (S.mine[q.rep_uid]?.form_label || S.mine[q.rep_uid]?.boundary || 'resolved') : ''}</span>`
    li.addEventListener('click', () => open(q.rep_uid))
    if (S.cur && S.cur.rep_uid === q.rep_uid) li.classList.add('cur')
    list.appendChild(li)
  }
  const all = pool(), done = all.filter(isDone).length
  $('progress').textContent = `${done} of ${all.length} ${mode() === 'adjudicate' ? 'resolved' : 'done by ' + annotator()} · showing ${S.visible.length}`
}

// ---------- one item ----------
function open(uid) {
  const q = S.queue.find((x) => x.rep_uid === uid)
  if (!q) return
  S.cur = q
  $('empty').hidden = true; $('item').hidden = false; $('panel').hidden = false
  for (const li of $('list').children) li.classList.toggle('cur', li.dataset.uid === uid)
  document.querySelector(`#list li[data-uid="${uid}"]`)?.scrollIntoView({ block: 'nearest' })
  const det = S.cfg.detection_types[q.detection]
  $('meta').innerHTML = `<span><b>${q.participant_id}</b></span><span>${q.video_id}</span><span class="tag">${q.view} view</span>` +
    `<span>movement #${q.rep_number}</span><span class="tag ${q.detection === 'counted' ? '' : 'warn'}" title="${det}">${q.detection}${q.detection_note ? ': ' + q.detection_note : ''}</span>` +
    `<span>detected ${fmt(q.start_ms)} – ${fmt(q.end_ms)}</span>`
  const video = $('video')
  const src = `/video/${encodeURIComponent(q.video_id)}`
  S.clip = { start: q.clip_start_ms / 1000, end: q.clip_end_ms / 1000 }
  if (!video.src.endsWith(src)) video.src = src
  video.playbackRate = S.speed
  const seek = () => { video.currentTime = S.clip.start; drawTimeline() }
  if (video.readyState >= 1) seek(); else video.addEventListener('loadedmetadata', seek, { once: true })
  S.looping = false; video.pause()
  $('msg').textContent = ''; $('msg').className = 'msg'
  loadForm(mode() === 'adjudicate' ? S.disagreements.find((d) => d.rep_uid === uid)?.adjudication : S.mine[uid])
  renderAdjudication(uid)
}

function renderAdjudication(uid) {
  const box = $('adjudication')
  if (mode() !== 'adjudicate') { box.hidden = true; return }
  const d = S.disagreements.find((x) => x.rep_uid === uid)
  box.hidden = false
  box.innerHTML = `<h3>Independent labels (differ in: ${d.differs_in.join(', ') || '—'})</h3>` + d.annotations.map((a) =>
    `<div class="adj-card"><b>${a.annotator_id} (${a.review_pass})</b>${a.boundary}${a.form_label ? ' · ' + S.cfg.form_labels[a.form_label] : ''}` +
    `${a.faults.length ? ' · ' + a.faults.map((f) => S.cfg.fault_labels[f]).join(', ') : ''}${a.notes ? '<br><i>' + escapeHtml(a.notes) + '</i>' : ''}</div>`).join('') +
    '<p><small>Watch the clip again, discuss with both annotators if possible, then record the final label below.</small></p>'
}
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// ---------- form ----------
function buildForm() {
  const radio = (name, value, text, extra = '') => `<label class="opt"><input type="radio" name="${name}" value="${value}" ${extra}/> <span>${text}</span></label>`
  $('boundary').innerHTML = Object.entries(S.cfg.boundary_labels).map(([k, t]) => radio('boundary', k, t)).join('')
  $('formLabels').innerHTML = Object.entries(S.cfg.form_labels).map(([k, t], i) => radio('form', k, `${t} <small style="color:#5b6579">(${i + 1})</small>`)).join('')
  $('faults').innerHTML = Object.entries(S.cfg.fault_labels).map(([k, t]) =>
    `<label class="opt"><input type="checkbox" name="fault" value="${k}" /> <span>${t}<small data-hint="${k}"></small></span></label>`).join('')
  $('form').addEventListener('change', syncForm)
  $('setStart').addEventListener('click', () => { S.adj.start = Math.round($('video').currentTime * 1000); syncForm() })
  $('setEnd').addEventListener('click', () => { S.adj.end = Math.round($('video').currentTime * 1000); syncForm() })
}

function loadForm(rec) {
  const f = $('form'); f.reset()
  S.adj = { start: rec?.start_ms_adjusted ?? null, end: rec?.end_ms_adjusted ?? null }
  if (rec) {
    f.querySelector(`input[name=boundary][value=${rec.boundary}]`).checked = true
    if (rec.form_label) f.querySelector(`input[name=form][value=${rec.form_label}]`).checked = true
    for (const x of rec.faults || []) f.querySelector(`input[name=fault][value=${x}]`).checked = true
    $('notes').value = rec.notes || ''
    $('resolution').value = rec.resolution_note || ''
  } else {
    // no default: the annotator must choose the movement status first
  }
  const hints = S.cfg.hard_to_see[S.cur.view] || {}
  for (const el of document.querySelectorAll('[data-hint]')) el.textContent = hints[el.dataset.hint] ? ' ' + hints[el.dataset.hint] : ''
  syncForm()
}

function syncForm(e) {
  const f = $('form')
  const boundary = f.querySelector('input[name=boundary]:checked')?.value
  // form quality and faults only for a COMPLETE repetition (and only after the movement status is chosen)
  const notRep = !boundary || S.cfg.no_label_boundaries.includes(boundary)
  $('formSet').disabled = notRep; $('faultSet').disabled = notRep
  $('adjustRow').hidden = boundary !== 'adjusted'
  if (boundary === 'adjusted') {
    if (S.adj.start === null) S.adj.start = S.cur.start_ms
    if (S.adj.end === null) S.adj.end = S.cur.end_ms
    $('adjText').textContent = `${fmt(S.adj.start)} – ${fmt(S.adj.end)}`
  }
  // "No observed fault" excludes the other faults, and the other way round
  if (e && e.target.name === 'fault' && e.target.checked) {
    const none = e.target.value === S.cfg.no_fault
    for (const c of f.querySelectorAll('input[name=fault]')) if ((c.value === S.cfg.no_fault) !== none) c.checked = false
  }
  // Reminder only (never ticks anything): the rep counter flagged this as shallow
  const fs = [...f.querySelectorAll('input[name=fault]:checked')].map((c) => c.value)
  $('shallowHint').hidden = !(S.cur.detection === 'shallow' && !notRep && boundary && !fs.includes('insufficient_depth'))
  const locked = S.cfg.blind_calibration && !!S.mine[S.cur.rep_uid]
  for (const el of f.elements) if (el.id !== 'skip') el.disabled = locked || (notRep && (el.closest('#formSet, #faultSet')))
  if (!locked) { $('formSet').disabled = notRep; $('faultSet').disabled = notRep }
  if (locked) { $('msg').textContent = 'Saved and locked (calibration keeps your original label).'; $('msg').className = 'msg ok' }
  drawTimeline()
}

function collect() {
  const f = $('form')
  const boundary = f.querySelector('input[name=boundary]:checked')?.value
  const notRep = S.cfg.no_label_boundaries.includes(boundary)
  const rec = {
    rep_uid: S.cur.rep_uid, boundary,
    form_label: notRep ? null : (f.querySelector('input[name=form]:checked')?.value ?? null),
    faults: notRep ? [] : [...f.querySelectorAll('input[name=fault]:checked')].map((c) => c.value),
    notes: $('notes').value, review_pass: mode() === 'second' ? 'second' : 'primary',
  }
  if (boundary === 'adjusted') { rec.start_ms_adjusted = S.adj.start; rec.end_ms_adjusted = S.adj.end }
  if (mode() === 'adjudicate') rec.resolution_note = $('resolution').value
  return rec
}

async function save() {
  if (!S.cur) return
  if (!$('form').querySelector('input[name=boundary]:checked')) {
    $('msg').textContent = 'Choose the movement status first (step 1).'; $('msg').className = 'msg err'; return
  }
  const rec = collect()
  try {
    if (mode() === 'adjudicate') {
      const saved = await api('/api/adjudicate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adjudicator_id: annotator(), record: rec }) })
      const d = S.disagreements.find((x) => x.rep_uid === rec.rep_uid); d.adjudication = saved; d.status = 'resolved'
    } else {
      S.mine[rec.rep_uid] = await api('/api/annotations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ annotator_id: annotator(), record: rec }) })
    }
    $('msg').textContent = 'Saved.'; $('msg').className = 'msg ok'
    renderList(); step(1)
  } catch (err) {
    $('msg').textContent = err.message; $('msg').className = 'msg err'
  }
}

function step(d) {
  const i = S.visible.findIndex((q) => q.rep_uid === S.cur?.rep_uid)
  const next = S.visible[i + d] ?? (i < 0 ? S.visible[0] : null)
  if (next) open(next.rep_uid)
}

// ---------- player ----------
function wirePlayer() {
  const v = $('video')
  $('play').addEventListener('click', togglePlay)
  $('back').addEventListener('click', () => frame(-1))
  $('fwd').addEventListener('click', () => frame(1))
  for (const b of document.querySelectorAll('[data-speed]')) b.addEventListener('click', () => {
    S.speed = Number(b.dataset.speed); v.playbackRate = S.speed
    for (const o of document.querySelectorAll('[data-speed]')) o.classList.toggle('on', o === b)
  })
  $('timeline').addEventListener('click', (e) => {
    const r = $('timeline').getBoundingClientRect()
    v.currentTime = S.clip.start + ((e.clientX - r.left) / r.width) * (S.clip.end - S.clip.start)
  })
  const tick = () => {
    if (S.clip && S.looping && v.currentTime >= S.clip.end) v.currentTime = S.clip.start
    drawTimeline()
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function togglePlay() {
  const v = $('video')
  if (v.paused) {
    if (v.currentTime < S.clip.start || v.currentTime >= S.clip.end) v.currentTime = S.clip.start
    S.looping = true; v.play()
  } else { S.looping = false; v.pause() }
}
function frame(d) {
  const v = $('video'); S.looping = false; v.pause()
  v.currentTime = Math.min(S.clip.end, Math.max(S.clip.start, v.currentTime + d * FRAME_S()))
}
function drawTimeline() {
  if (!S.cur || !S.clip) return
  const len = S.clip.end - S.clip.start
  const pos = (ms) => `${Math.max(0, Math.min(100, ((ms / 1000 - S.clip.start) / len) * 100))}%`
  const rep = $('tlRep'); rep.style.left = pos(S.cur.start_ms); rep.style.width = `calc(${pos(S.cur.end_ms)} - ${pos(S.cur.start_ms)})`
  const adjOn = $('form').querySelector('input[name=boundary]:checked')?.value === 'adjusted'
  const adj = $('tlAdj'); adj.hidden = !adjOn
  if (adjOn) { adj.style.left = pos(S.adj.start); adj.style.width = `calc(${pos(S.adj.end)} - ${pos(S.adj.start)})` }
  const t = $('video').currentTime
  $('tlNow').style.left = pos(t * 1000)
  $('time').textContent = `${t.toFixed(2)} s · frame ${Math.round(t * (S.cur.fps || 15))} · ${$('video').paused ? 'paused' : 'playing'}`
  $('play').textContent = $('video').paused ? 'Play clip (Space)' : 'Pause (Space)'
}

function onKey(e) {
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName) && !(document.activeElement.type === 'radio' || document.activeElement.type === 'checkbox')) {
    if (e.key === 'Enter' && document.activeElement.tagName === 'TEXTAREA' && (e.ctrlKey || e.metaKey)) save()
    return
  }
  if (!S.cur) return
  const form = { 1: 'good', 2: 'needs_attention', 3: 'uncertain' }
  if (e.key === ' ') { e.preventDefault(); togglePlay() }
  else if (e.key === ',') frame(-1)
  else if (e.key === '.') frame(1)
  else if (form[e.key] && !$('formSet').disabled) { $('form').querySelector(`input[name=form][value=${form[e.key]}]`).checked = true; syncForm() }
  else if (e.key === 'Enter') { e.preventDefault(); save() }
  else if (e.key === 'n') step(1)
  else if (e.key === 'p') step(-1)
}

init().catch((e) => { $('empty').textContent = 'Could not start: ' + e.message })
