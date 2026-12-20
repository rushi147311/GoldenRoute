import { useState, useEffect } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  HeartPulse,
  CarFront,
  Stethoscope,
  Wind,
  Baby,
  Bandage,
  Clock3,
  BedDouble,
  Hospital,
  Send,
  ArrowDownWideNarrow,
  MapPin,
  LocateFixed,
  ClipboardPlus,
  RefreshCw,
  Route,
  FolderClock,
  Plus,
  ChevronRight,
  Ambulance as Vehicle,
  Activity,
} from 'lucide-react'
import { useSession, gps, api, active, code, time } from './api'
import { Confirm } from './Handoff'
import { Case, Brand, Signal, Message, CaseStatus } from './Shared'
import Network from './Network'
import './mobile.css'

const sample = { lat: 19.018, lng: 72.842 }
const icons = {
  'General Emergency': Stethoscope,
  'Road Accident': CarFront,
  'Cardiac Emergency': HeartPulse,
  'Respiratory Emergency': Wind,
  'Maternity Emergency': Baby,
  Trauma: Bandage,
}
function Intake({ state, run, create, unit }) {
  const [pickup, next] = useState(false)
  function step(v) {
    next(v)
    window.scrollTo(0, 0)
  }

  const [point, set] = useState(sample)
  function submit(e) {
    e.preventDefault()
    if (!pickup) return step(true)
    const d = Object.fromEntries(new FormData(e.currentTarget))
    create({
      ...d,
      age: d.age ? +d.age : null,
      severity: +d.severity,
      icu: !!d.icu,
      lat: +point.lat,
      lng: +point.lng,
    })
  }
  return (
    <form className="stack intake" onSubmit={submit}>
      <section className="card stack intake-main" hidden={pickup}>
        <div className="row">
          <h2>
            <ClipboardPlus />
            Case details
          </h2>
          <small>1 of 2</small>
        </div>
        <div className="stepline" />

        <div className="pair">
          <label>
            Ambulance ID
            <input
              name="unit"
              pattern="[A-Za-z0-9 \-]{1,18}"
              title="Letters, numbers, spaces and hyphens"
              required
              defaultValue={unit}
              maxLength={18}
            />
          </label>
          <label>
            Age (optional)
            <input
              name="age"
              type="number"
              min="0"
              max="120"
              placeholder="Years"
              inputMode="numeric"
            />
          </label>
        </div>
        <fieldset>
          <legend>Emergency type</legend>
          <div className="needs">
            {state.needs.map((n, i) => {
              const Icon = icons[n] || Stethoscope
              return (
                <label key={n}>
                  <input
                    type="radio"
                    name="need"
                    value={n}
                    defaultChecked={i === 0}
                  />
                  <span>
                    <Icon />
                    {n.replace(' Emergency', '')}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend>Severity</legend>
          <div className="levels">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name="severity"
                  defaultChecked={n === 3}
                  value={n}
                />
                <span>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="check toggle">
          ICU bed required
          <input type="checkbox" name="icu" />
        </label>
      </section>
      {!pickup && (
        <button className="find">
          Set pickup <ArrowRight />
        </button>
      )}
      {pickup && (
        <>
          <section className="card stack">
            <div className="row">
              <h2>
                <MapPin />
                Pickup location
              </h2>
              <small>2 of 2</small>
            </div>
            <div className="stepline second" />
            <div className="row">
              <strong>
                {+point.lat === sample.lat && +point.lng === sample.lng
                  ? 'Dadar · Sample'
                  : 'Selected location'}
              </strong>
              <button
                type="button"
                className="link"
                onClick={() => run(async () => set(await gps()))}
              >
                <LocateFixed />
                Use GPS
              </button>
            </div>
            <Network point={point} sites={[]} onPick={set} compact />
            <details className="coords">
              <summary>
                Edit coordinates · {point.lat}, {point.lng}
              </summary>
              <div className="pair">
                {['lat', 'lng'].map((k) => (
                  <label key={k}>
                    {k === 'lat' ? 'Latitude' : 'Longitude'}
                    <input
                      type="number"
                      onInvalid={(e) => {
                        e.target.closest('details').open = true
                      }}
                      required
                      step="any"
                      min={k === 'lat' ? 18.8 : 72.7}
                      max={k === 'lat' ? 19.4 : 73.1}
                      key={k}
                      value={point[k]}
                      onChange={(e) => set({ ...point, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
            </details>
            <small>
              {+point.lat === sample.lat && +point.lng === sample.lng
                ? 'Sample pickup in Dadar. '
                : ''}
              Tap the map to adjust. Matching sends coordinates to OSRM and
              Open-Meteo. Map tiles come from OpenStreetMap.
            </small>
          </section>
          <button className="find">
            Find hospitals <ArrowRight />
          </button>
          <button type="button" className="link" onClick={() => step(false)}>
            <ArrowLeft />
            Edit case details
          </button>
        </>
      )}
    </form>
  )
}
function Matches({ c, act, sites }) {
  const [sort, order] = useState('Ranked')
  const revision = [c.lat, c.lng, ...sites.map((h) => h.updated)].join('/')

  const [result, set] = useState(null),
    [attempt, retry] = useState(0)
  useEffect(() => {
    let live = true
    const timer = setTimeout(
      () =>
        api('cases/' + c.id + '/matches')
          .then((r) => {
            if (live) set({ ...r, revision, checked: Date.now() })
          })
          .catch((e) => {
            if (live) set({ revision, error: e.message })
          }),
      100,
    )
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [c.id, attempt, revision])
  const choices = [...(result?.choices || [])]
  if (sort === 'Drive time')
    choices.sort((a, b) => (a.eta ?? Infinity) - (b.eta ?? Infinity))
  if (sort === 'Beds')
    choices.sort((a, b) =>
      c.icu ? b.icu - a.icu : b.beds - b.icu - (a.beds - a.icu),
    )

  return (
    <section className="stack comparisons">
      <div className="row">
        <h2>
          <Route />
          Hospital matches
        </h2>
        <button
          className="link"
          onClick={() => {
            set(null)
            retry(attempt + 1)
          }}
        >
          <RefreshCw />
          Refresh
        </button>
      </div>
      {!result || result.revision !== revision
        ? 'Checking capacity and routes…'
        : result.error ||
          (!result.choices.length ? (
            'No eligible hospitals. Review readiness or contact the dispatcher.'
          ) : (
            <>
              <div className="sorting">
                <ArrowDownWideNarrow />
                {['Ranked', 'Drive time', 'Beds'].map((option) => (
                  <button
                    key={option}
                    aria-pressed={option === sort}
                    onClick={() => order(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
              {choices.map((h, i) => (
                <article className="card match" key={h.id}>
                  <div className="row">
                    <strong>
                      <Hospital />
                      {h.name}
                    </strong>
                    <small>#{i + 1}</small>
                  </div>
                  <div className="matchfacts">
                    <div>
                      <Clock3 />
                      <b>{h.road ? h.eta + ' min' : '—'}</b>
                      <small>{h.road ? 'Drive time' : 'No route'}</small>
                    </div>
                    <div>
                      <Route />
                      <b>{h.km.toFixed(1)} km</b>
                      <small>{h.road ? 'By road' : 'Direct'}</small>
                    </div>
                    <div>
                      <BedDouble />
                      <b>{c.icu ? h.icu : h.beds - h.icu}</b>
                      <small>{c.icu ? 'ICU beds' : 'General beds'}</small>
                    </div>
                  </div>
                  <div className="row">
                    <small>
                      Updated {time(h.updated)}
                      {result.checked - h.updated > 1800000 && (
                        <span className="stale-note">Verify availability</span>
                      )}
                    </small>
                    <button onClick={() => act(c, 'Alert', { site: h.id })}>
                      <Send />
                      Pre-alert
                    </button>
                  </div>
                </article>
              ))}
              <small>
                {result.model
                  ? 'Experimental ranking · synthetic model'
                  : 'Rules only'}{' '}
                ·{' '}
                {result.rain === null
                  ? 'Rain data unavailable'
                  : result.rain + ' mm rain'}{' '}
                · OSRM estimates exclude live traffic
              </small>
              {choices.length > 0 && (
                <Network point={c} sites={choices} title="Eligible sites" />
              )}
            </>
          ))}
    </section>
  )
}
export default function Ambulance() {
  const session = useSession()
  const { state, online, busy, run, act } = session
  const [unit, setUnit] = useState(
    () => localStorage.getItem('goldenroute-unit') || 'MH-01',
  )
  const [view, setView] = useState(() => location.hash.slice(1) || 'new')
  useEffect(() => {
    function change() {
      setView(location.hash.slice(1) || 'new')
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const cases = (state?.cases || []).filter((item) => item.unit === unit),
    c = cases.find((item) => item.id === view)
  const status = c?.status
  useEffect(() => {
    if (status) window.scrollTo(0, 0)
  }, [status])
  const current = cases.filter(active)
  const last = current[0]
  const list = view === 'active' ? current : cases
  const title =
    view === 'new'
      ? 'New emergency'
      : view === 'cases'
        ? 'Case history'
        : view === 'active'
          ? 'Active cases'
          : c
            ? code(c)
            : 'Case details'
  return (
    <div className="phone-page">
      <div className="phone">
        <header>
          <div className="row">
            <Brand />
            <Signal online={online} />
          </div>
          <label style={{ marginTop: 12, color: 'white' }}>
            Ambulance unit
            <input
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value)
                localStorage.setItem('goldenroute-unit', e.target.value)
              }}
              pattern="[A-Za-z0-9 -]{1,18}"
            />
          </label>
          <div className="eyebrow">Mumbai • Crew simulation</div>
          <h1>{title}</h1>
          <Vehicle className="vehicle" />
        </header>
        <Message session={session} />
        <main>
          <fieldset disabled={busy}>
            {!state ? (
              <p className="card">Connecting to dispatch…</p>
            ) : view === 'new' ? (
              <Intake
                state={state}
                run={run}
                unit={unit}
                create={(d) =>
                  run(async () => {
                    const next = await api('cases', d)
                    location.hash = next.id
                  })
                }
              />
            ) : view === 'cases' || view === 'active' ? (
              <div className="stack">
                {!list.length && <p className="card">No cases to show.</p>}
                {list.map((item) => (
                  <a className="card record" key={item.id} href={'#' + item.id}>
                    <div>
                      <strong>{item.need}</strong>
                      <p>
                        {item.unit} · {code(item)}
                      </p>
                    </div>
                    <CaseStatus c={item} />
                    <ChevronRight />
                  </a>
                ))}
              </div>
            ) : c ? (
              <div className="stack">
                <Case
                  key={c.id}
                  c={c}
                  role="Ambulance"
                  sites={state.hospitals}
                  act={act}
                  run={run}
                />
                {c.confirmed === false && c.status === 'Matching' ? (
                  <button onClick={() => act(c, 'Confirm')}>Confirm Case</button>
                ) : c.status === 'Matching' ? (
                  <>
                    <Matches
                      key={c.id}
                      c={c}
                      act={act}
                      sites={state.hospitals}
                    />
                    <Confirm
                      label="Cancel case"
                      question="Cancel this case?"
                      description="This will close the case and stop matching."
                      accept="Confirm cancellation"
                      action={() => act(c, 'Cancel')}
                    />
                  </>
                ) : (
                  <Network
                    point={c}
                    sites={state.hospitals.filter(
                      (s) => !c.site || s.id === c.site,
                    )}
                    trip={c.trip}
                  />
                )}
              </div>
            ) : (
              <p className="card">
                Looking up case… <a href="#cases">See history</a>
              </p>
            )}
          </fieldset>
          <small className="disclaimer">
            Simulation only · No emergency dispatch
          </small>
        </main>
        <nav>
          {[
            ['new', 'New case', Plus],
            [current.length === 1 ? last.id : 'active', 'Active', Activity],
            ['cases', 'History', FolderClock],
          ].map(([id, name, Icon]) =>
            name === 'Active' && !last ? (
              <span className="off" key={name}>
                <Icon />
                No active case
              </span>
            ) : (
              <a
                key={name}
                href={'#' + id}
                className={
                  view === id ||
                  (name === 'Active' && (view === 'active' || (c && active(c))))
                    ? 'chosen'
                    : ''
                }
              >
                <Icon />
                {name}
                {name === 'Active' ? ' (' + current.length + ')' : ''}
              </a>
            ),
          )}
        </nav>
      </div>
    </div>
  )
}
