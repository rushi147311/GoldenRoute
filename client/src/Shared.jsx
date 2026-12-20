import { useState } from 'react'
import { Ambulance, Users, Clock3, MapPin, X } from 'lucide-react'
import Network from './Network'
import { Elapsed, Confirm, JourneyBar, Estimate } from './Handoff'
import Tracking from './Tracking'
import { code, time, active, moving, alertedAt } from './api'
export function Case({ c, role, act, sites, run }) {
  const [map, showMap] = useState(false)
  const h = sites.find((s) => s.id === c.site)
  const crew = role === 'Ambulance',
    hospital = role === 'Hospital'
  const link =
    (import.meta.env.VITE_API_URL || location.origin) +
    '/family/#family/' +
    c.id +
    '/' +
    c.token
  const travelling = moving(c)
  const pending = c.status === 'Pending'
  const canTake =
    h?.open &&
    h.services.includes(c.need) &&
    (c.icu ? h.icu > 0 : h.beds > h.icu)
  const previous = c.history.at(-2)
  const waiting = c.status === 'Matching'
  return (
    <section className={'card stack handoff ' + (pending ? 'waiting' : '')}>
      <div className="row">
        <h2>
          <Ambulance />
          {c.unit}
          {!crew && ' · ' + code(c)}
        </h2>
        <CaseStatus c={c} />
      </div>
      {crew && <JourneyBar status={c.status} travelling={travelling} />}
      {travelling && waiting && (
        <strong
          className="previous"
          role="status"
          aria-label="Destination required"
        >
          En route without a destination. Select a replacement hospital.
        </strong>
      )}
      {c.status === 'En route' && (
        <strong className="confirmed" role="status">
          Hospital confirmed
        </strong>
      )}
      <div className="clinical">
        <strong>{c.need}</strong>
        <div className="tags">
          <span className={c.severity >= 4 ? 'high' : ''}>
            Severity {c.severity}/5
          </span>
          <span>{c.icu ? 'ICU required' : 'General bed'}</span>
          {c.age !== null && <span>Age {c.age}</span>}
        </div>
      </div>
      {waiting && !travelling && previous && (
        <p className="previous">
          {previous.site} ·{' '}
          {previous.status === 'Declined'
            ? 'Request declined'
            : 'Alert withdrawn'}
          . Choose a new destination.
        </p>
      )}
      {h && (
        <div className="destination">
          {!hospital && <strong>{h.name}</strong>}
          {pending && (
            <div className="waitline">
              <span role="status">
                {hospital
                  ? 'Waiting for response'
                  : 'Acceptance pending · No bed reserved'}
              </span>
              <Elapsed since={alertedAt(c)} />
            </div>
          )}
          {c.trip && active(c) && <Estimate {...c.trip} />}
        </div>
      )}
      {c.pickupLocation && (
        <small>Pickup · {c.pickupLocation}</small>
      )}
      {!crew && (
        <small>
          Position · {c.lat}, {c.lng}
        </small>
      )}
      {!crew && h && active(c) && (
        <>
          <button className="link" onClick={() => showMap(!map)}>
            <MapPin />
            {map ? 'Hide' : 'Show'} route
          </button>
          {map && <Network point={c} sites={[h]} trip={c.trip} />}
        </>
      )}
      {hospital && pending && (
        <div className="stack">
          {!canTake && (
            <p className="danger">
              Check current services and available beds before accepting.
            </p>
          )}
          <div className="decision">
            <button disabled={!canTake} onClick={() => act(c, 'Accept')}>
              Accept
            </button>
            <Confirm
              label="Decline"
              question="Decline this request?"
              description={
                'The crew of ' +
                c.unit +
                ' will be asked to select another hospital. This site will be excluded for this case.'
              }
              accept="Decline request"
              action={() => act(c, 'Decline')}
            />
          </div>
        </div>
      )}
      {crew && active(c) && (
        <div className="buttons">
          {(pending || c.status === 'Accepted') && !travelling && (
            <button onClick={() => act(c, 'Depart')}>Start journey</button>
          )}
          {c.status === 'En route' && (
            <button onClick={() => act(c, 'Arrive')}>Mark arrived</button>
          )}
          {(travelling || c.status === 'Accepted') && (
            <Tracking c={c} act={act} />
          )}
          {pending && (
            <Confirm
              label="Change hospital"
              question="Withdraw this alert?"
              description={
                'This will remove the pending request at ' +
                h?.name +
                ' and keep the case open to choose another hospital.'
              }
              accept="Withdraw alert"
              action={() => act(c, 'Withdraw')}
            />
          )}
        </div>
      )}
      {crew && (!waiting || travelling) && (
        <small>
          Position · {c.lat}, {c.lng}
        </small>
      )}
      {!hospital && !(crew && waiting) && (
        <div className="buttons">
          <a href={link} target="_blank" rel="noreferrer">
            <Users />
            Family view ↗
          </a>
          <button
            className="link"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(link)
                return 'Local family link copied'
              })
            }
          >
            Copy link
          </button>
        </div>
      )}
      {(!crew || !waiting) && (
        <details>
          <summary>Case timeline</summary>
          {c.history.map((item, i) => (
            <p className="event" key={i}>
              <Clock3 />
              {time(item.at)} · {item.status} {item.site}
            </p>
          ))}
        </details>
      )}
      {crew && active(c) && !waiting && c.status !== 'En route' && (
        <Confirm
          label="Cancel case"
          question="Cancel this case?"
          description={
            'This will close ' +
            code(c) +
            ' and release any reserved bed. This action cannot be undone.'
          }
          accept="Confirm cancellation"
          action={() => act(c, 'Cancel')}
        />
      )}
    </section>
  )
}
export function CaseStatus({ c }) {
  return (
    <span className="status-pair" aria-live="polite">
      {moving(c) && c.status !== 'En route' && (
        <span className="badge" data-status="En route">
          En route
        </span>
      )}
      <span className="badge" data-status={c.status}>
        {c.status}
      </span>
    </span>
  )
}
export function Brand() {
  return (
    <div className="brand">
      <img src="/route.svg" alt="" />
      GoldenRoute
    </div>
  )
}
export function Signal({ online, labels }) {
  return (
    <span className={'signal ' + (online ? 'on' : '')}>
      {online ? labels?.live || 'Live' : labels?.offline || 'Reconnecting'}
    </span>
  )
}
export function Message({ session: { notice, error, busy, dismiss } }) {
  return notice || error || busy ? (
    <div role="alert">
      {error || notice || 'Updating…'}
      {notice && !error && (
        <button className="link" aria-label="Dismiss" onClick={dismiss}>
          <X />
        </button>
      )}
    </div>
  ) : null
}
