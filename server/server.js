import 'dotenv/config'
import express from 'express'
import { createServer } from 'node:http'
import { randomUUID, randomBytes } from 'node:crypto'
import { Server } from 'socket.io'
import { z } from 'zod'
import { database, needs } from './db.js'
import { eligible, match, route } from './matching.js'

const { db, transaction, close } = await database()
const app = express(),
  server = createServer(app)
const io = new Server(server)
const point = z.object({
  lat: z.number().min(18.8).max(19.4),
  lng: z.number().min(72.7).max(73.1),
})
const intake = point.extend({
  unit: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9 -]{1,18}$/),
  pickupLocation: z.string().trim().min(1).max(120).optional(),
  source: z.enum(['dispatcher', 'ambulance']).optional(),
  age: z.number().int().min(0).max(120).nullable(),
  need: z.enum(needs),
  severity: z.number().int().min(1).max(5),
  icu: z.boolean(),
})
const readiness = z
  .object({
    open: z.boolean(),
    beds: z.number().int().min(0).max(999),
    icu: z.number().int().min(0).max(999),
    services: z.array(z.enum(needs)),
  })
  .refine((v) => v.icu <= v.beds)
function check(
  ok,
  message = 'Case changed. Refresh and try again.',
  status = 409,
) {
  if (!ok) throw Object.assign(new Error(message), { status })
}
async function get(client, table, id, lock = false) {
  const { rows } = await client.query(
    'SELECT data FROM gr_demo_' +
      table +
      ' WHERE id=$1' +
      (lock ? ' FOR UPDATE' : ''),
    [id],
  )
  check(rows.length, 'Record not found', 404)
  return rows[0].data
}
async function save(client, table, data) {
  await client.query('UPDATE gr_demo_' + table + ' SET data=$1 WHERE id=$2', [
    JSON.stringify(data),
    data.id,
  ])
}
function event(c, status, site, nextStatus = status) {
  c.status = nextStatus
  c.version++
  c.history.push({ status, site, at: Date.now() })
}
function changed(res, data) {
  io.emit('changed')
  res.json(data)
}
// Record the alert or GPS fix first. Only the latest lookup may supply its ETA.
// A hospital decision can change the case version without changing the route.
function requestTrip(c) {
  c.trip = {
    line: [],
    eta: null,
    km: null,
    asOf: Date.now(),
    lookup: randomUUID(),
  }
}
async function resolveTrip(snapshot) {
  const h = await get(db, 'sites', snapshot.site)
  const trip = await route(snapshot, h)
  const applied = await transaction(async (tx) => {
    const c = await get(tx, 'cases', snapshot.id, true)
    if (c.site !== snapshot.site || c.trip?.lookup !== snapshot.trip.lookup)
      return false
    c.trip = trip
    await save(tx, 'cases', c)
    return true
  })
  if (applied) io.emit('changed')
}
function scheduleTrip(c) {
  resolveTrip(c).catch((err) =>
    console.error('Route update failed', err.name, err.code),
  )
}
// Recover lookups interrupted by a server restart.
const unfinished = await db.query(
  "SELECT data FROM gr_demo_cases WHERE data->'trip'->>'lookup' IS NOT NULL",
)
for (const row of unfinished.rows) scheduleTrip(row.data)

app.use(express.json({ limit: '12kb' }))
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (
    !['localhost', '127.0.0.1', '[::1]'].includes(req.hostname) ||
    (req.method === 'POST' && !req.is('application/json'))
  )
    return res.sendStatus(403)
  next()
})
app.get('/api/state', async (req, res) => {
  const hospitals = (
    await db.query('SELECT data FROM gr_demo_sites ORDER BY id')
  ).rows.map((r) => r.data)
  const cases = (
    await db.query(
      "SELECT data FROM gr_demo_cases WHERE data->>'status' NOT IN ('Arrived','Cancelled') OR created>now()-interval '24 hours' ORDER BY created DESC",
    )
  ).rows.map((r) => r.data)
  res.json({ hospitals, cases, needs })
})
app.post('/api/sites/:id', async (req, res) => {
  const patch = readiness.parse(req.body)
  await transaction(async (tx) => {
    const h = await get(tx, 'sites', req.params.id, true)
    check(
      req.body.updated === h.updated,
      'Readiness changed. Check the latest values.',
    )
    await save(tx, 'sites', { ...h, ...patch, updated: Date.now() })
  })
  changed(res, { ok: true })
})
app.post('/api/cases', async (req, res) => {
  const c = {
    ...intake.parse(req.body),
    id: randomUUID(),
    version: 0,
    confirmed: req.body.source !== 'dispatcher',
    history: [],
    declined: [],
    token: randomBytes(24).toString('hex'),
    expires: Date.now() + 21600000,
  }
  event(c, 'Matching')
  await db.query('INSERT INTO gr_demo_cases(id,data) VALUES($1,$2)', [
    c.id,
    JSON.stringify(c),
  ])
  changed(res, c)
})
app.get('/api/cases/:id/matches', async (req, res) => {
  const c = await get(db, 'cases', req.params.id)
  check(c.status === 'Matching')
  check(c.confirmed !== false, 'Case requires ambulance confirmation')
  res.json(await match(db, c))
})
app.post('/api/cases/:id', async (req, res) => {
  const { action, version, site } = z
    .object({
      action: z.enum([
        'Alert',
        'Accept',
        'Decline',
        'Withdraw',
        'Depart',
        'Arrive',
        'Cancel',
        'Locate',
        'Confirm',
      ]),
      version: z.number().int(),
      site: z.string().optional(),
    })
    .parse(req.body)
  const prior = await get(db, 'cases', req.params.id)
  function validate(c) {
    // A live alert survives departure and GPS fixes. Never carry a response
    // across a withdrawal or a new alert, even at the same hospital.
    const sameAlert =
      site === c.site && version >= c.alertVersion && version <= c.version
    const independent =
      sameAlert &&
      ((c.status === 'Pending' &&
        ['Accept', 'Decline', 'Withdraw'].includes(action)) ||
        (action === 'Depart' && c.status === 'Accepted') ||
        // A GPS fix can arrive just after the hospital accepts.
        (action === 'Locate' &&
          c.status === 'En route' &&
          c.version === version + 1 &&
          c.history.at(-1).status === 'Accepted' &&
          c.acceptedVersion === c.version))
    // The device may still be obtaining a GPS fix when an alert is closed.
    // Accept only the first fix from immediately before that transition.
    const reroutingFix =
      action === 'Locate' &&
      c.status === 'Matching' &&
      !!c.departedAt &&
      c.lastAlert?.site === site &&
      c.lastAlert?.version === version &&
      c.version === version + 2
    check(c.version === version || independent || reroutingFix)
    const allowed = {
      Matching:
        c.confirmed === false
          ? ['Confirm', 'Cancel']
          : c.departedAt
            ? ['Alert', 'Locate', 'Cancel']
            : ['Alert', 'Cancel'],
      Pending: [
        'Accept',
        'Decline',
        'Withdraw',
        'Cancel',
        c.departedAt ? 'Locate' : 'Depart',
      ],
      Accepted: ['Depart', 'Cancel', 'Locate'],
      'En route': ['Arrive', 'Locate'],
    }
    check(allowed[c.status]?.includes(action))
  }
  validate(prior)
  const position = action === 'Locate' ? point.parse(req.body) : {}
  const result = await transaction(async (tx) => {
    const c = await get(tx, 'cases', prior.id, true)
    validate(c)
    if (action === 'Confirm') {
      check(c.confirmed === false, 'Case is already confirmed')
      c.confirmed = true
      event(c, 'Confirmed', undefined, 'Matching')
    }
    // Existing demo cases may have been alerted before alert versions were stored.
    else if (c.status === 'Pending') c.alertVersion ??= c.version
    if (action === 'Alert' || action === 'Accept') {
      const h = await get(tx, 'sites', site || '', true)
      check(eligible(c, h), 'Hospital no longer available. Refresh matches.')
      if (action === 'Alert') {
        delete c.lastAlert
        c.site = site
        requestTrip(c)
        event(c, 'Pending', h.name)
        c.alertVersion = c.version
      } else {
        check(c.site === site)
        h.beds--
        if (c.icu) h.icu--
        h.updated = Date.now()
        await save(tx, 'sites', h)
        event(c, 'Accepted', h.name, c.departedAt ? 'En route' : 'Accepted')
        c.acceptedVersion = c.version
      }
    } else if (action === 'Decline' || action === 'Withdraw') {
      check(site === c.site)
      c.lastAlert = { site, version: c.version }
      if (action === 'Decline') c.declined.push(site)
      event(
        c,
        action === 'Decline' ? 'Declined' : 'Withdrawn',
        (await get(tx, 'sites', site)).name,
      )
      delete c.alertVersion
      delete c.site
      delete c.trip
      event(c, 'Matching')
    } else if (action === 'Cancel') {
      if (c.status === 'Accepted') {
        const h = await get(tx, 'sites', c.site, true)
        h.beds++
        if (c.icu) h.icu++
        h.updated = Date.now()
        await save(tx, 'sites', h)
      }
      event(c, 'Cancelled')
    } else if (action === 'Locate') {
      Object.assign(c, position)
      if (c.site) requestTrip(c)
      c.version++
    } else if (action === 'Depart') {
      // Travel is independent of the receiving hospital's decision.
      event(
        c,
        'En route',
        undefined,
        c.status === 'Pending' ? 'Pending' : 'En route',
      )
      c.departedAt = c.history.at(-1).at
    } else if (action === 'Confirm') {
      // Confirmation was recorded before the action chain.
    } else event(c, 'Arrived')
    if (['Cancelled', 'Arrived'].includes(c.status) && c.trip)
      delete c.trip.lookup
    await save(tx, 'cases', c)
    return c
  })
  changed(res, result)
  if ((action === 'Alert' || action === 'Locate') && result.trip?.lookup)
    scheduleTrip(result)
})
app.post('/api/family', async (req, res) => {
  const { id, token } = z
    .object({ id: z.uuid(), token: z.string().length(48) })
    .parse(req.body)
  const c = await get(db, 'cases', id)
  check(
    c.token === token && Date.now() < c.expires,
    'Invalid or expired link',
    403,
  )
  const confirmed = ['Accepted', 'En route', 'Arrived'].includes(c.status)
  res.json({
    status: c.status,
    ...(c.departedAt && ['Matching', 'Pending'].includes(c.status)
      ? { moving: true }
      : {}),
    destination: confirmed ? (await get(db, 'sites', c.site)).name : null,
    ...(confirmed && c.trip.lookup ? { calculating: true } : {}),
    eta: confirmed && c.status !== 'Arrived' ? c.trip.eta : null,
    asOf: confirmed ? c.trip.asOf : null,
  })
})
app.use(express.static('../client/dist'))
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError || err.status === 400)
    return res
      .status(400)
      .json({ error: 'Check your inputs, Mumbai coordinates and bed counts.' })
  if (!err.status) console.error(err.name, err.code)
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : 'Service unavailable' })
})
server.listen(Number(process.env.PORT || 5050), '127.0.0.1', () =>
  console.log('GoldenRoute on http://127.0.0.1:' + server.address().port),
)
for (const sig of ['SIGTERM', 'SIGINT'])
  process.once(sig, async () => {
    io.close()
    await close()
    process.exit()
  })
