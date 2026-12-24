import { flushSync } from 'react-dom'
import { lazy, memo, useMemo, Suspense, useEffect, useRef, useState } from 'react'
import { CalendarClock, Moon, PlaneTakeoff, Plus, Settings, Sun, Trash2, X } from 'lucide-react'
import earthDay from '../node_modules/three-globe/example/img/earth-blue-marble.jpg'
import earthNight from '../node_modules/three-globe/example/img/earth-night.jpg'
import earthBump from '../node_modules/three-globe/example/img/earth-topology.png'
import './App.css'

// Preload both textures so switching themes never waits on the network
for (const src of [earthDay, earthNight]) new Image().src = src

const GlobeGL = lazy(() => import('react-globe.gl'))

// code: [city, lat, lon, IANA zone]
const AP = {
  MNL: ['Manila', 14.5, 121, 'Asia/Manila'], CEB: ['Cebu', 10.3, 124, 'Asia/Manila'],
  DXB: ['Dubai', 25.25, 55.36, 'Asia/Dubai'], HAN: ['Hanoi', 21.2, 105.8, 'Asia/Ho_Chi_Minh'],
  SGN: ['Ho Chi Minh City', 10.8, 106.7, 'Asia/Ho_Chi_Minh'], BKK: ['Bangkok', 13.7, 100.75, 'Asia/Bangkok'],
  SIN: ['Singapore', 1.36, 104, 'Asia/Singapore'], HKG: ['Hong Kong', 22.3, 113.9, 'Asia/Hong_Kong'],
  TPE: ['Taipei', 25.1, 121.2, 'Asia/Taipei'], NRT: ['Tokyo', 35.8, 140.4, 'Asia/Tokyo'],
  ICN: ['Seoul', 37.5, 126.4, 'Asia/Seoul'], SYD: ['Sydney', -33.9, 151.2, 'Australia/Sydney'],
  AKL: ['Auckland', -37, 174.8, 'Pacific/Auckland'], DEL: ['Delhi', 28.6, 77.1, 'Asia/Kolkata'],
  DOH: ['Doha', 25.3, 51.6, 'Asia/Qatar'], IST: ['Istanbul', 41.3, 28.7, 'Europe/Istanbul'],
  LHR: ['London', 51.5, -0.45, 'Europe/London'], CDG: ['Paris', 49, 2.55, 'Europe/Paris'],
  FCO: ['Rome', 41.8, 12.25, 'Europe/Rome'], JFK: ['New York', 40.6, -73.8, 'America/New_York'],
  SFO: ['San Francisco', 37.6, -122.4, 'America/Los_Angeles'], LAX: ['Los Angeles', 33.9, -118.4, 'America/Los_Angeles'],
  YVR: ['Vancouver', 49.2, -123.2, 'America/Vancouver'], HNL: ['Honolulu', 21.3, -157.9, 'Pacific/Honolulu'],
}
const H = 36e5, DAY = 864e5
const SETUP = { bed: '23:00', wake: '07:00', pre: 1, melatonin: false, caffeine: true }
const KIND = {
  sleep: ['Sleep', 'Dark, quiet, cool. An eye mask helps.'],
  seek: ['Seek light', 'Go outdoors, or sit by the brightest light you have.'],
  avoid: ['Avoid light', 'Dim screens and lamps. Wear sunglasses if outside.'],
  nap: ['Nap, 30 min max', 'Optional. Set an alarm.'],
  caf: ['Caffeine OK', 'Small amounts early. None after this window.'],
  mel: ['Melatonin 0.5 mg', 'Optional. Check with a pharmacist or doctor first.'],
  flight: ['In flight', 'Follow the windows below using the window shade and eye mask.'],
}

const offset = (t, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(t).map((x) => [x.type, +x.value]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(t / 6e4) * 6e4
}
const toUTC = (s, tz) => { const g = Date.parse(s + 'Z'); return g - offset(g - offset(g, tz), tz) }
const fmt = (t, tz, o) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, ...o }).format(t)
const time = (t, tz) => fmt(t, tz, { hour: '2-digit', minute: '2-digit' })

function makePlan(f, s) {
  const a = AP[f.from][3], b = AP[f.to][3]
  const dep = toUTC(f.dep, a), arr = toUTC(f.arr, b)
  let shift = (offset(arr, b) - offset(arr, a)) / H
  if (shift > 12) shift -= 24
  if (shift < -12) shift += 24
  if (shift > 9) shift -= 24 // very large eastward jumps adapt faster by delaying
  const adv = shift > 0, rate = adv ? 1 : 1.5, need = Math.abs(shift)
  const mins = (x) => { const [h, m] = x.split(':'); return h * 60 + +m }
  const dur = ((mins(s.bed) - mins(s.wake) + 1440) % 1440) || 1440
  const sleepH = (1440 - dur) / 60
  const pre = need >= 2 ? +s.pre : 0
  const post = need ? Math.max(2, Math.ceil(need / rate) - pre + 1) : 2
  const base = Date.parse(f.dep.slice(0, 10) + 'T00:00Z')
  const days = []
  for (let d = -pre; d < post; d++) {
    const moved = Math.min(need, rate * Math.max(0, d + pre + 1))
    const date = new Date(base + d * DAY).toISOString().slice(0, 10)
    const wake = toUTC(`${date}T${s.wake}`, a) - (adv ? moved : -moved) * H
    const bed = wake + (24 - sleepH) * H
    const ev = []
    const add = (k, start, hours) => ev.push({ k, start, end: start + hours * H })
    if (need) {
      if (adv) { add('seek', wake, 3); add('avoid', bed - 4 * H, 4) }
      else { add('avoid', wake, 2.5); add('seek', bed - 3.5 * H, 3) }
      if (moved < need || d <= 1) add('nap', wake + 7 * H, 0.5)
      if (s.melatonin && adv) add('mel', bed - 5 * H, 0.25)
    }
    if (s.caffeine) add('caf', wake, Math.max(1, 24 - sleepH - 8))
    add('sleep', bed, sleepH)
    if (d === 0) ev.push({ k: 'flight', start: dep, end: arr })
    ev.sort((x, y) => x.start - y.start)
    days.push({ d, ev, tz: wake >= arr ? b : a })
  }
  return { shift, days, dep, arr, a, b }
}

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
Object.assign(AP, { ...load('jetlaggy.airports', {}), ...AP })
function useStored(k, d) {
  const [v, set] = useState(() => load(k, d))
  useEffect(() => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage unavailable */ } }, [k, v])
  return [v, set]
}

// Full airport dataset loads only when needed
const airports = () => import('airport-data-js/lite')
const toEntry = (a) => [(a.city || a.airport).replace(/ \(.*\)/, ''), a.latitude, a.longitude, a.time]

// Returns true once the code is in AP; other airports are remembered in localStorage
async function addAirport(code) {
  if (AP[code]) return true
  try {
    const { getAirportByIata } = await airports()
    const [a] = await getAirportByIata(code)
    if (!a?.time) return false
    AP[code] = toEntry(a)
    try { localStorage.setItem('jetlaggy.airports', JSON.stringify({ ...load('jetlaggy.airports', {}), [code]: AP[code] })) } catch { /* storage unavailable */ }
    return true
  } catch { return false }
}

function AirportInput({ label, value, onChange }) {
  const [hits, setHits] = useState([])
  useEffect(() => {
    let live = true
    if (value.trim().length < 2) return
    airports().then(({ search }) => search(value.trim())).then((r) => live && setHits(r.filter((a) => a.iata).slice(0, 8))).catch(() => {})
    return () => { live = false }
  }, [value])
  return (
    <label>{label}
      <input required list={`ap-${label}`} placeholder="City or code" autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      <datalist id={`ap-${label}`}>{hits.map((a) => <option key={a.iata} value={a.iata}>{`${a.city || a.airport}, ${a.airport}`}</option>)}</datalist>
    </label>
  )
}

const arcLat0 = (d) => d.a[1], arcLng0 = (d) => d.a[2], arcLat1 = (d) => d.b[1], arcLng1 = (d) => d.b[2], white = () => '#ffffff'

// 3D Earth that flies to the selected route
const Globe = memo(function Globe({ flights, sel, night, open }) {
  const box = useRef(null), globe = useRef(null)
  const [size, setSize] = useState([0, 0])
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    if (!ready) return
    let view = { lat: 15, lng: 90, altitude: 2.2 }
    if (sel) {
      const p = AP[sel.from], q = AP[sel.to]
      const dl = ((q[2] - p[2] + 540) % 360) - 180
      view = { lat: (p[1] + q[1]) / 2, lng: p[2] + dl / 2, altitude: 1.3 + Math.abs(dl) / 120 }
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    globe.current.pointOfView(view, still ? 0 : 1200)
  }, [ready, sel])
  // Stable data and accessors: new references make react-globe.gl rebuild the arcs and replay their animation
  const arcs = useMemo(() => flights.map((f) => {
    const on = f.id === sel?.id
    return { a: AP[f.from], b: AP[f.to], color: on ? '#ffd166' : '#8cc2ff', stroke: on ? 0.8 : 0.35, dash: on ? 0.4 : 1, gap: on ? 0.1 : 0, time: on ? 2500 : 0 }
  }), [flights, sel?.id])
  const cities = useMemo(() => [...new Set(flights.flatMap((f) => [f.from, f.to]))].map((c) => ({ name: AP[c][0], lat: AP[c][1], lng: AP[c][2] })), [flights])
  return (
    <div ref={box} className={open ? 'globe open' : 'globe'} role="img" aria-label="Globe showing your flight routes">
      <Suspense fallback={<p className="muted">Loading globe…</p>}>
        {size[0] > 0 && <GlobeGL ref={globe} width={size[0]} height={size[1]} onGlobeReady={() => setReady(true)}
          backgroundColor="rgba(0,0,0,0)" globeImageUrl={night ? earthNight : earthDay} bumpImageUrl={earthBump}
          atmosphereColor="#8cc2ff"
          arcsData={arcs} arcStartLat={arcLat0} arcStartLng={arcLng0} arcEndLat={arcLat1} arcEndLng={arcLng1}
          arcColor="color" arcStroke="stroke" arcDashLength="dash" arcDashGap="gap" arcDashAnimateTime="time"
          labelsData={cities} labelText="name" labelSize={1.1} labelDotRadius={0.4} labelColor={white} />}
      </Suspense>
    </div>
  )
})

function Plan({ flight, setup }) {
  const p = makePlan(flight, setup)
  const n = Math.abs(p.shift)
  return (
    <>
      <h2>{AP[flight.from][0]} to {AP[flight.to][0]}</h2>
      <p className="muted">{n ? `${n} h ${p.shift > 0 ? 'earlier (body clock advances)' : 'later (body clock delays)'}` : 'Same time zone. Just protect your sleep.'}. Assumes you start adjusted to {AP[flight.from][0]} time.</p>
      {p.days.map(({ d, ev, tz }) => (
        <section key={d} className="plan-day">
          <h3>{d === 0 ? 'Flight day' : d < 0 ? `${-d} day${d < -1 ? 's' : ''} before` : `Day ${d} after departure`}
            <small>{fmt(ev[0].start, tz, { weekday: 'short', day: 'numeric', month: 'short' })}, {tz === p.b ? AP[flight.to][0] : AP[flight.from][0]} time</small></h3>
          <div className="bar" aria-hidden="true">
            {ev.flatMap((e, i) => {
              const [h, m] = time(e.start, tz).split(':')
              const x = +h + m / 60, w = (e.end - e.start) / H
              return [x, x - 24].map((at, j) => at + w > 0 && at < 24 &&
                <i key={`${i}-${j}`} className={e.k} style={{ left: `${(Math.max(0, at) / 24) * 100}%`, width: `${((Math.min(24, at + w) - Math.max(0, at)) / 24) * 100}%` }} />)
            })}
          </div>
          <div className="hours" aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h).padStart(2, '0')}</span>)}</div>
          <ol>
            {ev.map((e) => {
              const aboard = e.k === 'sleep' && e.start < p.arr && e.end > p.dep
              return (
                <li key={e.k + e.start} className={e.k}>
                  <time>{time(e.start, tz)}{e.k !== 'mel' && <><br />{time(e.end, e.k === 'flight' ? p.b : tz)}</>}</time>
                  <div><b>{KIND[e.k][0]}{aboard ? ' (partly on board)' : ''}</b><span>{KIND[e.k][1]}</span></div>
                </li>
              )
            })}
          </ol>
        </section>
      ))}
      <p className="muted">General guidance, not medical advice.</p>
    </>
  )
}

export default function App() {
  const [flights, setFlights] = useStored('jetlaggy.flights', [])
  const [setup, setSetup] = useStored('jetlaggy.setup', SETUP)
  const [theme, setTheme] = useStored('jetlaggy.theme', 'night')
  const [selId, setSel] = useState(null)
  const [tab, setTab] = useState('flights')
  const [closing, setClosing] = useState(false)
  const [leaving, setLeaving] = useState(null)
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const choose = (id) => { setClosing(false); setSel(id) }
  const closePlan = () => (still() ? setSel(null) : setClosing(true))
  const removeFlight = (id) => (still() ? setFlights((all) => all.filter((x) => x.id !== id)) : setLeaving(id))
  const [form, setForm] = useState({ no: '', from: '', to: '', dep: '', arr: '' })
  const [error, setError] = useState('')
  const [now] = useState(() => Date.now())
  const sorted = [...flights].sort((x, y) => toUTC(x.dep, AP[x.from][3]) - toUTC(y.dep, AP[y.from][3]))
  const sel = flights.find((f) => f.id === selId)
  const field = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) })
  const pref = (k, v) => setSetup({ ...setup, [k]: v })

  // Crossfade the whole page, including the globe, where the browser supports it
  const toggleTheme = () => {
    const swap = () => setTheme(theme === 'night' ? 'day' : 'night')
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return swap()
    document.startViewTransition(() => flushSync(swap))
  }

  const addFlight = async (e) => {
    e.preventDefault()
    const from = form.from.trim().toUpperCase(), to = form.to.trim().toUpperCase()
    if (!(await addAirport(from)) || !(await addAirport(to))) return setError('Airport not found. Pick a suggestion or enter a 3-letter code.')
    if (from === to) return setError('Choose two different airports.')
    if (toUTC(form.arr, AP[to][3]) <= toUTC(form.dep, AP[from][3])) return setError('Arrival must be after departure. Both are local times.')
    const f = { ...form, from, to, id: crypto.randomUUID() }
    setFlights([...flights, f]); setSel(f.id); setTab('flights'); setError('')
  }

  return (
    <div className={`app ${theme}`}>
      <Globe flights={flights} sel={sel} night={theme === 'night'} open={!!sel && !closing} />
      <aside className="panel side">
        <header>
          <h1><PlaneTakeoff size={24} aria-hidden="true" /> Jetlaggy</h1>
          <button onClick={toggleTheme}>{theme === 'night' ? <Sun size={16} aria-label="Day mode" /> : <Moon size={16} aria-label="Night mode" />}</button>
        </header>
        <div className="body" key={tab}>
          {tab === 'flights' && <>
            {!sorted.length && <p className="muted">No flights yet. Add one to get your plan.</p>}
            {sorted.map((f) => {
              const left = Math.ceil((toUTC(f.dep, AP[f.from][3]) - now) / DAY)
              return (
                <div key={f.id} className={`${f.id === selId ? 'row on' : 'row'}${f.id === leaving ? ' out' : ''}`}
                  onAnimationEnd={(e) => { if (f.id === leaving && e.target === e.currentTarget) { setLeaving(null); setFlights((all) => all.filter((x) => x.id !== f.id)) } }}>
                  <button className="pick" aria-pressed={f.id === selId} onClick={() => choose(f.id)}>
                    <span className="count"><b>{Math.abs(left)}</b>{left < 0 ? 'days ago' : 'days'}</span>
                    <span>
                      <span className="muted">{f.no || 'Flight'}, {fmt(Date.parse(f.dep + 'Z'), 'UTC', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <strong>{AP[f.from][0]} to {AP[f.to][0]}</strong>
                      <span>{f.from} {f.dep.slice(11)}, {f.to} {f.arr.slice(11)}</span>
                    </span>
                  </button>
                  <button className="del" aria-label={`Delete ${f.no || 'flight'}`} onClick={() => removeFlight(f.id)}><Trash2 size={15} aria-hidden="true" /></button>
                </div>
              )
            })}
          </>}
          {tab === 'add' && <form onSubmit={addFlight}>
            <label>Flight number (optional)<input {...field('no')} /></label>
            {['from', 'to'].map((k) => <AirportInput key={k} label={k === 'from' ? 'From' : 'To'} value={form[k]}
              onChange={(v) => setForm((old) => ({ ...old, [k]: v }))} />)}
            <label>Departs (local)<input type="datetime-local" required {...field('dep')} /></label>
            <label>Arrives (local)<input type="datetime-local" required {...field('arr')} /></label>
            {error && <p role="alert">{error}</p>}
            <button className="primary">Add flight</button>
          </form>}
          {tab === 'setup' && <form onSubmit={(e) => e.preventDefault()}>
            <label>Usual bedtime<input type="time" value={setup.bed} onChange={(e) => e.target.value && pref('bed', e.target.value)} /></label>
            <label>Usual wake time<input type="time" value={setup.wake} onChange={(e) => e.target.value && pref('wake', e.target.value)} /></label>
            <label>Start adjusting before the flight
              <select value={setup.pre} onChange={(e) => pref('pre', +e.target.value)}>{[0, 1, 2, 3].map((x) => <option key={x} value={x}>{x} days</option>)}</select></label>
            {['melatonin', 'caffeine'].map((k) => <label key={k} className="check"><input type="checkbox" checked={setup[k]} onChange={(e) => pref(k, e.target.checked)} />Include {k}</label>)}
          </form>}
        </div>
        <nav>
          {[['flights', 'My flights', CalendarClock], ['add', 'Add flight', Plus], ['setup', 'Setup', Settings]].map(([k, label, Icon]) =>
            <button key={k} className={tab === k ? 'on' : ''} aria-current={tab === k} onClick={() => setTab(k)}><Icon size={16} aria-hidden="true" />{label}</button>)}
        </nav>
      </aside>
      {sel && <main className={`panel plan${closing ? ' out' : ''}`} key={sel.id}
        onAnimationEnd={(e) => { if (closing && e.target === e.currentTarget) { setSel(null); setClosing(false) } }}>
        <button className="close" onClick={closePlan}><X size={14} aria-hidden="true" /> Close plan</button>
        <Plan flight={sel} setup={setup} />
      </main>}
    </div>
  )
}