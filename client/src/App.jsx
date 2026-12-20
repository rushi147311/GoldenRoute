import { useState, useEffect } from 'react'
import {
  LayoutDashboard,
  Bell,
  ClipboardList,
  Building2,
  Ambulance,
  Hospital,
  HeartHandshake,
  ArrowUpRight,
  RadioTower,
  Activity,
  Clock3,
  BedDouble,
  MapPin,
  ChevronRight,
  Search,
  X,
  Inbox,
  CalendarDays,
  History,
  SlidersHorizontal,
  ArrowRight,
  PanelLeft,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Plus,
} from 'lucide-react'
import { Elapsed } from './Handoff'
import { Brand, Signal, Message, Case, CaseStatus } from './Shared'
import {
  active,
  code,
  useSession,
  time,
  api,
  moving,
  incoming,
  alertedAt,
} from './api'
import Network from './Network'
import Readiness from './pages/hospital/HospitalDashboard'
import './dashboard.css'

const desks = [
  ['/dispatch/', 'Dispatch', RadioTower],
  ['/hospital/', 'Hospital', Hospital],
  ['/ambulance/', 'Ambulance app', Ambulance],
  ['/family/', 'Family updates', HeartHandshake],
]
function Clock() {
  const [now, set] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => set(new Date()), 10000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="date">
      <CalendarDays />
      {now.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      })}
      <i />
      {now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })}{' '}
      IST
    </div>
  )
}
function Stats({ items, open }) {
  return (
    <div className="metrics">
      {items.map(([label, value, Icon, tone], index) => (
        <button
          key={label}
          onClick={() => open(index)}
          className={'card metric ' + tone}
        >
          <div className="tile">
            <Icon />
          </div>
          <div>
            <small>{label}</small>
            <b>{value}</b>
          </div>
          <ChevronRight className="stat-arrow" />
        </button>
      ))}
    </div>
  )
}
function Directory({ sites, full, focus, go, selected }) {
  return (
    <section className="card directory">
      <div className="paneltitle">
        <h2>Hospital capacity</h2>
        {!full && (
          <button className="link" onClick={() => go('Hospitals')}>
            View all <ArrowRight />
          </button>
        )}
      </div>
      <div className="dirrow dirlabel">
        <span>Hospital</span>
        <span>General</span>
        <span>ICU</span>
      </div>
      {sites.map((h) => (
        <button
          key={h.id}
          className="dirrow"
          aria-pressed={selected === h.id}
          onClick={() => focus(h.id)}
        >
          <div>
            <span className={'dot ' + (!h.open || !h.beds ? 'grey' : '')} />
            <div>
              <strong>{h.name}</strong>
              {full && (
                <p>
                  {!h.open ? 'Paused' : h.beds ? 'Receiving' : 'Full'} · Updated{' '}
                  {time(h.updated)} · {h.services.join(', ') || 'No services'}
                </p>
              )}
            </div>
          </div>
          <span>{h.open ? h.beds - h.icu : '–'}</span>
          <span className={h.open && h.icu ? 'count' : 'zero'}>
            {h.open ? h.icu : '–'}
          </span>
        </button>
      ))}
    </section>
  )
}
function Queue({ cases, sites, show, title, all, go, initial = 'All' }) {
  const [query, set] = useState(''),
    [filter, choose] = useState(initial)
  const rows = cases.filter(
    (c) =>
      (filter === 'All' ||
        (filter === 'Active'
          ? active(c)
          : filter === 'Incoming'
            ? incoming(c)
            : filter === 'En route'
              ? moving(c)
              : c.status === filter)) &&
      [c.need, code(c), c.unit, sites.find((h) => h.id === c.site)?.name]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  return (
    <section className="card queue">
      <div className="paneltitle">
        <h2>{title}</h2>
        {all ? (
          <div className="buttons">
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Search cases"
                aria-label="Search cases"
                value={query}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              {[
                'All',
                'Active',
                'Incoming',
                'Matching',
                'Pending',
                'Accepted',
                'En route',
                'Arrived',
                'Cancelled',
              ].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
        ) : (
          <button className="link" onClick={() => go('Cases')}>
            View all <ArrowRight />
          </button>
        )}
      </div>
      {rows.length ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  'Case ID',
                  'Ambulance',
                  'Emergency',
                  'Hospital',
                  'Status',
                  'Drive time',
                  '',
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, all ? undefined : 5).map((c) => (
                <tr key={c.id} onClick={() => show(c.id)}>
                  <td>
                    <button className="link">{code(c)}</button>
                  </td>
                  <td>{c.unit}</td>
                  <td>{c.need}</td>
                  <td>
                    {sites.find((h) => h.id === c.site)?.name || 'Unassigned'}
                  </td>
                  <td>
                    <CaseStatus c={c} />
                    {c.status === 'Pending' && <Elapsed since={alertedAt(c)} />}
                  </td>
                  <td>
                    {active(c) && c.trip?.eta != null
                      ? c.trip.eta + ' min'
                      : '—'}
                  </td>
                  <td>
                    <ChevronRight />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <Inbox />
          <strong>{cases.length ? 'No matching cases' : 'No cases yet'}</strong>
          <p>
            {cases.length
              ? 'Try another search or status.'
              : 'Cases will appear here when crews register them.'}
          </p>
        </div>
      )}
    </section>
  )
}
function HospitalView({
  state,
  h,
  page,
  session,
  renderCase,
  show,
  go,
  editing,
}) {
  const [drafts, store] = useState({})
  const draft = drafts[h.id]
  function setDraft(value) {
    store((old) => ({ ...old, [h.id]: value }))
    editing(value ? h.id : null)
  }

  const [initial, filter] = useState('All')
  function drill(index) {
    if (index > 1) {
      go('Readiness')
      return
    }
    filter(index === 0 ? 'Pending' : 'Incoming')
    go('History')
  }
  if (page === 'Overview' && initial !== 'All') filter('All')
  const cases = state.cases.filter((c) => c.site === h.id),
    inbound = cases
      .filter(active)
      .sort(
        (a, b) =>
          Number(b.status === 'Pending') - Number(a.status === 'Pending') ||
          b.severity - a.severity ||
          alertedAt(a) - alertedAt(b),
      )
  const pending = inbound.filter((c) => c.status === 'Pending')
  const readiness = (
    <Readiness
      key={h.id}
      draft={draft}
      set={setDraft}
      h={h}
      needs={state.needs}
      save={(values) =>
        session.run(async () => {
          await api('sites/' + h.id, values)
          return 'Readiness updated'
        })
      }
    />
  )
  if (page === 'History')
    return (
      <Queue
        title="Case history"
        initial={initial}
        cases={cases}
        sites={state.hospitals}
        show={show}
        all
      />
    )
  if (page === 'Readiness')
    return (
      <div className="split">
        {readiness}
        <Network sites={[h]} title={h.name} />
      </div>
    )
  return (
    <>
      <Stats
        open={drill}
        items={[
          ['Pending alerts', pending.length, Inbox, 'gold'],
          [
            'Incoming units',
            inbound.filter(incoming).length,
            Ambulance,
            'blue',
          ],
          ['General beds', h.beds - h.icu, BedDouble, 'green'],
          ['ICU beds', h.icu, Activity, 'purple'],
        ]}
      />
      <div className="split inbox">
        <div className="stack">
          <div className="row">
            <h2>Incoming cases</h2>
            <button className="link" onClick={() => go('History')}>
              View history <ArrowRight />
            </button>
          </div>
          {inbound.length ? (
            inbound.map(renderCase)
          ) : (
            <div className="card empty">
              <CheckCircle2 />
              <h2>Inbox clear</h2>
              <p>
                {h.open
                  ? 'Pre-alerts for ' + h.name + ' will appear here.'
                  : 'Receiving is paused at this hospital.'}
              </p>
            </div>
          )}
          <Network
            sites={[h]}
            show={show}
            units={inbound}
            title="Inbound map"
          />
        </div>
        {readiness}
      </div>
    </>
  )
}
function Dispatch({ state, page, show, go, session }) {
  const { cases, hospitals: sites } = state
  const [focus, set] = useState(''),
    [creating, create] = useState(false),
    [expanded, toggle] = useState(false)
  const [initial, filter] = useState('All')
  function drill(index) {
    set('')
    toggle(false)
    if (index === 3) {
      go('Hospitals')
      return
    }
    filter(['Active', 'Pending', 'En route'][index])
    go('Cases')
  }
  if (page !== 'Cases' && initial !== 'All') filter('All')
  const units = cases.filter(active)
  const available = sites.filter((h) => h.open && h.beds)
  const full = page === 'Hospitals'
  const selected = sites.find((h) => h.id === focus)
  const queue = (
    <Queue
      {...{ cases, sites, show, go }}
      initial={page === 'Cases' ? initial : 'All'}
      key={page}
      all={page === 'Cases'}
      title={page === 'Cases' ? 'All cases' : 'Recent cases'}
    />
  )
  if (page === 'Cases') return queue
  return (
    <>
      {!full && (
        <div className="row" style={{ marginBottom: 18 }}>
          <h2>Create an emergency</h2>
          <button type="button" onClick={() => create(!creating)}>
            <Plus />
            {creating ? 'Close form' : 'Create Emergency'}
          </button>
        </div>
      )}
      {creating && (
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault()
            const d = Object.fromEntries(new FormData(e.currentTarget))
            session.run(async () => {
              await api('cases', {
                unit: d.unit,
                age: d.age ? +d.age : null,
                need: d.need,
                severity: +d.severity,
                icu: !!d.icu,
                pickupLocation: d.pickupLocation,
                source: 'dispatcher',
                lat: +d.lat,
                lng: +d.lng,
              })
              create(false)
              return 'Emergency created'
            })
          }}
        >
          <strong>New emergency case</strong>
          <div className="pair">
            <label>
              Unit / ambulance ID
              <input name="unit" required pattern="[A-Za-z0-9 -]{1,18}" defaultValue="MH-01" />
            </label>
            <label>
              Age (optional)
              <input name="age" type="number" min="0" max="120" />
            </label>
          </div>
          <div className="pair">
            <label>
              Emergency type
              <select name="need" defaultValue={state.needs[0]}>
                {state.needs.map((need) => (
                  <option key={need}>{need}</option>
                ))}
              </select>
            </label>
            <label>
              Severity
              <select name="severity" defaultValue="3">
                {[1, 2, 3, 4, 5].map((severity) => (
                  <option key={severity} value={severity}>
                    {severity}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Pickup location
            <input name="pickupLocation" required defaultValue="Dadar · Sample" maxLength={120} />
          </label>
          <div className="pair">
            <label>
              Latitude
              <input name="lat" type="number" required step="any" min="18.8" max="19.4" defaultValue="19.018" />
            </label>
            <label>
              Longitude
              <input name="lng" type="number" required step="any" min="72.7" max="73.1" defaultValue="72.842" />
            </label>
          </div>
          <label className="check">
            ICU bed required
            <input type="checkbox" name="icu" />
          </label>
          <button type="submit">Create case</button>
        </form>
      )}
      {!full && (
        <Stats
          open={drill}
          items={[
            ['Active cases', units.length, Activity, 'blue'],
            [
              'Pending alerts',
              units.filter((c) => c.status === 'Pending').length,
              Clock3,
              'gold',
            ],
            ['En route', units.filter(moving).length, Ambulance, 'purple'],
            [
              'Open hospitals',
              available.length + '/' + sites.length,
              Hospital,
              'green',
            ],
          ]}
        />
      )}
      <div className={'split ' + (expanded ? 'expanded' : '')}>
        <Network
          sites={selected ? [selected] : sites}
          show={show}
          units={selected ? units.filter((c) => c.site === focus) : units}
          title={selected?.name || 'Live network'}
          controls={
            <>
              {selected && (
                <button className="link" onClick={() => set('')}>
                  Reset
                </button>
              )}
              <button
                className="square"
                aria-label={expanded ? 'Collapse map' : 'Expand map'}
                onClick={() => toggle(!expanded)}
              >
                {expanded ? <Minimize2 /> : <Maximize2 />}
              </button>
            </>
          }
        />
        {!expanded && (
          <Directory
            selected={focus}
            {...{ sites, full, go }}
            focus={(id) => set(focus === id ? '' : id)}
          />
        )}
      </div>
      {!full && queue}
    </>
  )
}
export default function App({ hospital }) {
  const session = useSession()
  const { state, online, busy, act, run } = session
  const [page, navigate] = useState('Overview'),
    [selection, select] = useState(null),
    [site, setSite] = useState(
      new URLSearchParams(location.search).get('site'),
    ),
    [open, menu] = useState(false),
    [edit, editing] = useState(null),
    [events, journal] = useState(false)
  function go(name) {
    navigate(name)
    window.scrollTo(0, 0)
  }
  const role = hospital ? 'Hospital' : 'Dispatch'
  const pending = state?.cases.filter((c) => c.status === 'Pending') || []
  const nav = hospital
    ? [
        [Inbox, 'Overview'],
        [SlidersHorizontal, 'Readiness'],
        [History, 'History'],
      ]
    : [
        [LayoutDashboard, 'Overview'],
        [ClipboardList, 'Cases'],
        [Building2, 'Hospitals'],
      ]
  const h =
    state?.hospitals.find(
      (h) =>
        h.id ===
        (site ||
          edit ||
          pending[0]?.site ||
          state.cases.find((c) => c.site && active(c))?.site),
    ) || state?.hospitals[0]
  // A dispatcher follows the case. A hospital follows only its own alert.
  function show(id) {
    const c = state?.cases.find((item) => item.id === id)
    select(
      c
        ? { id, site: c.site, alert: alertedAt(c), version: c.alertVersion }
        : null,
    )
  }
  const current =
    selection &&
    state?.cases.find(
      (c) =>
        c.id === selection.id &&
        (!hospital ||
          (c.site === h.id &&
            c.site === selection.site &&
            alertedAt(c) === selection.alert &&
            (selection.version == null ||
              selection.version === c.alertVersion))),
    )
  if (selection && !current) select(null)
  function renderCase(c) {
    return (
      <Case
        key={hospital ? c.id + ':' + alertedAt(c) : c.id}
        {...{ c, role, run }}
        act={(item, action) => {
          if (hospital && action === 'Accept') setSite(item.site)
          return act(item, action)
        }}
        sites={state.hospitals}
      />
    )
  }
  useEffect(() => {
    function close(e) {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        select(null)
        journal(false)
        menu(false)
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  return (
    <div className="desk">
      {open && (
        <button
          className="shade"
          aria-label="Close navigation"
          onClick={() => menu(false)}
        />
      )}
      <aside className={open ? 'opened' : ''}>
        <Brand />
        <div className="workspace">
          {hospital ? <Hospital /> : <RadioTower />}
          <div>
            <small>Workspace</small>
            <strong>{role} center</strong>
          </div>
        </div>
        <nav>
          <small>Menu</small>
          {nav.map(([Icon, name]) => (
            <button
              key={name}
              className={name === page ? 'selected' : ''}
              onClick={() => {
                go(name)
                menu(false)
              }}
            >
              <Icon />
              {name}
              {name === (hospital ? 'Overview' : 'Cases') &&
                pending.length > 0 && <b className="num">{pending.length}</b>}
            </button>
          ))}
        </nav>
        <nav>
          <small>Other portals</small>
          {desks
            .filter(([, name]) => name !== role)
            .map(([path, name, Icon]) => (
              <a href={path} target="_blank" rel="noreferrer" key={path}>
                <Icon />
                {name}
                <ArrowUpRight />
              </a>
            ))}
        </nav>
        <div className="foot">
          <div>
            <MapPin />
            Mumbai, India
          </div>
          <small>
            Simulation only
            <br />
            No emergency dispatch
          </small>
        </div>
      </aside>
      <div className="surface">
        <header>
          <div className="buttons">
            <button
              className="square menu"
              onClick={() => menu(true)}
              aria-label="Navigation"
            >
              <PanelLeft />
            </button>
            <span>{role}</span>
            <ChevronRight />
            <strong>{page}</strong>
          </div>
          <div className="buttons">
            <Clock />
            <button
              className="square bell"
              aria-label="Recent activity"
              onClick={() => journal(true)}
            >
              <Bell />
              {pending.length > 0 && <i />}
            </button>
            <Signal online={online} />
            <div className="avatar">{hospital ? 'HC' : 'DC'}</div>
          </div>
        </header>
        <Message session={session} />
        <main>
          {!online && state && (
            <div className="previous" role="status">
              Live connection interrupted. Displaying the last received data.{' '}
              <button className="link" onClick={session.refresh}>
                Refresh
              </button>
            </div>
          )}
          <div className="row heading">
            <div>
              <h1>
                {page === 'Overview'
                  ? hospital
                    ? 'Hospital dashboard'
                    : 'Dispatch overview'
                  : page}
              </h1>
              <p>
                {hospital
                  ? 'Manage incoming ambulances and available beds.'
                  : 'Mumbai emergency network · Simulation'}
              </p>
            </div>
            {hospital && h ? (
              <select
                aria-label="Hospital"
                value={h.id}
                onChange={(e) => setSite(e.target.value)}
              >
                {state.hospitals.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.name} ({pending.filter((c) => c.site === s.id).length}{' '}
                    pending)
                  </option>
                ))}
              </select>
            ) : (
              <a
                href="/ambulance/"
                className="primary"
                target="_blank"
                rel="noreferrer"
              >
                <Ambulance />
                Open ambulance app
                <ArrowUpRight />
              </a>
            )}
          </div>
          <fieldset disabled={busy} className="stack">
            {hospital &&
              (site || edit) &&
              pending.some((c) => c.site !== h.id) && (
                <button
                  className="secondary"
                  onClick={() => {
                    setSite(pending.find((c) => c.site !== h.id).site)
                    go('Overview')
                  }}
                >
                  View pending alert at another hospital <ArrowRight />
                </button>
              )}
            {!state ? (
              <p>Connecting…</p>
            ) : hospital ? (
              <HospitalView
                {...{ state, h, page, session, renderCase, show, go, editing }}
              />
            ) : (
              <Dispatch {...{ state, page, show, go, session }} />
            )}
          </fieldset>
        </main>
        {events && state && (
          <div className="overlay" onClick={() => journal(false)}>
            <section
              className="drawer"
              role="dialog"
              aria-label="Recent activity"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="row">
                <h2>Recent activity</h2>
                <button
                  className="square"
                  aria-label="Close activity"
                  onClick={() => journal(false)}
                >
                  <X />
                </button>
              </div>
              <div className="card journal">
                <h3>{hospital ? h.name : 'Mumbai network'}</h3>
                {state.cases
                  .filter((c) => !hospital || c.site === h.id)
                  .flatMap((c) =>
                    c.history.map((event, i) => ({ ...event, c, i })),
                  )
                  .sort((a, b) => b.at - a.at || b.i - a.i)
                  .slice(0, 30)
                  .map(({ c, status, site, at, i }) => (
                    <button
                      key={c.id + i}
                      onClick={() => {
                        journal(false)
                        show(c.id)
                      }}
                    >
                      <div>
                        <strong>
                          {c.unit} · {code(c)}
                        </strong>
                        <p>
                          {status}
                          {site ? ' · ' + site : ''}
                        </p>
                      </div>
                      <small>{time(at)}</small>
                      <ChevronRight />
                    </button>
                  ))}
                {!state.cases.some((c) => !hospital || c.site === h.id) && (
                  <p>No activity yet.</p>
                )}
              </div>
            </section>
          </div>
        )}
        {current && (
          <div className="overlay" onClick={() => show('')}>
            <div
              className="drawer"
              role="dialog"
              aria-label="Case details"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="row">
                <h2>Case details</h2>
                <button
                  aria-label="Close case"
                  className="square"
                  onClick={() => show('')}
                >
                  <X />
                </button>
              </div>
              <fieldset disabled={busy}>{renderCase(current)}</fieldset>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
