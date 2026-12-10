import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Truck, Activity, AlertTriangle, MapPin, RefreshCw, Fuel, Thermometer, Wrench, ExternalLink, Plus, Trash2, Check, Power } from 'lucide-react'
import { Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from 'chart.js'
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const API = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '')
const num = (n) => (n == null ? '—' : Number(n).toFixed(1))
const today = () => new Date().toISOString().slice(0, 10)
const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity, title: 'Fleet overview', sub: 'Monitor vehicles, cargo conditions and operational alerts.' },
  { id: 'vehicles', label: 'Vehicles', icon: Truck, title: 'Vehicles', sub: 'Add, edit and remove vehicles in your fleet.' },
  { id: 'tracking', label: 'Live tracking', icon: MapPin, title: 'Live tracking', sub: 'Latest simulated GPS position of each vehicle.' },
  { id: 'alerts', label: 'Alerts', icon: AlertTriangle, title: 'Alerts', sub: 'Threshold and anomaly notifications.' },
  { id: 'maintenance', label: 'Maintenance', icon: Wrench, title: 'Maintenance', sub: 'Schedule and track service records.' },
]

function TrackingMap({ vehicles, selected, trail }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null), fitted = useRef(false)
  useEffect(() => {
    map.current = L.map(el.current).setView([23.25, 77.41], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current.remove(); map.current = null }
  }, [])
  useEffect(() => { fitted.current = false }, [selected])
  useEffect(() => {
    if (!map.current) return
    layer.current.clearLayers()
    const pts = []
    if (selected && trail.length > 1) L.polyline(trail.map(p => [p.latitude, p.longitude]), { color: '#3157d5', weight: 4, opacity: .75 }).addTo(layer.current)
    vehicles.forEach(v => {
      const r = v.latest_reading; if (!r) return
      if (selected && v.vehicle_number !== selected) return
      const hot = r.temperature_c != null && r.temperature_c > 10
      L.circleMarker([r.latitude, r.longitude], { radius: selected ? 12 : 10, color: '#fff', weight: 2, fillColor: hot ? '#d64545' : '#2f9e6b', fillOpacity: 1 })
        .bindPopup(`<b>${v.vehicle_number}</b><br>${v.driver_name}<br>Speed: ${r.speed_kmph == null ? '—' : num(r.speed_kmph) + ' km/h'}<br>Cargo temp: ${r.temperature_c == null ? '—' : num(r.temperature_c) + '°C'}<br>Updated: ${r.recorded_at ? new Date(r.recorded_at.endsWith('Z') || r.recorded_at.includes('+') ? r.recorded_at : r.recorded_at + 'Z').toLocaleTimeString() : '—'}`)
        .bindTooltip(v.vehicle_number, { permanent: true, direction: 'top', offset: [0, -8] }).addTo(layer.current)
      pts.push([r.latitude, r.longitude])
    })
    if (pts.length && !fitted.current) { map.current.fitBounds(pts, { padding: [40, 40], maxZoom: selected ? 16 : 14 }); fitted.current = true }
  }, [vehicles, selected, trail])
  return <div ref={el} className="map" />
}

function Tracker() {
  const saved = (() => { try { return localStorage.getItem('trackerVehicle') || '' } catch { return '' } })()
  const [number, setNumber] = useState(saved)
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState('')
  const [info, setInfo] = useState(null)
  const [count, setCount] = useState(0)
  const watch = useRef(null), lastSent = useRef(0), wake = useRef(null)

  async function send(pos) {
    const now = Date.now()
    if (now - lastSent.current < 5000) return
    lastSent.current = now
    const c = pos.coords
    setInfo({ lat: c.latitude, lon: c.longitude, acc: c.accuracy, speed: c.speed == null ? 0 : c.speed * 3.6 })
    try {
      await axios.post(`${API}/api/track`, { vehicle_number: number.trim(), latitude: c.latitude, longitude: c.longitude, speed_kmph: c.speed == null || c.speed < 0 ? 0 : c.speed * 3.6 })
      setCount(n => n + 1); setStatus('Location bhej di gayi ✔ ' + new Date().toLocaleTimeString())
    } catch (e) {
      setStatus('Error: ' + (e.response?.data?.error || 'Server se connection nahi ho paya'))
      if (e.response?.status === 404) stop()
    }
  }
  async function start() {
    if (!number.trim()) { setStatus('Pehle vehicle number daalein'); return }
    if (!navigator.geolocation) { setStatus('Is browser me GPS support nahi hai'); return }
    try { localStorage.setItem('trackerVehicle', number.trim()) } catch {}
    setStatus('GPS dhoondh rahe hain... Location permission Allow karein.')
    lastSent.current = 0; setCount(0); setRunning(true)
    watch.current = navigator.geolocation.watchPosition(send,
      (err) => { setStatus(err.code === 1 ? 'Location permission deny ho gayi. Browser settings me Allow karein.' : 'GPS error: ' + err.message); if (err.code === 1) stop() },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 })
    try { wake.current = await navigator.wakeLock?.request('screen') } catch {}
  }
  function stop() {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current)
    watch.current = null; setRunning(false)
    try { wake.current?.release() } catch {}
  }
  useEffect(() => () => stop(), [])

  return <div className="tracker-page"><div className="tracker-card">
    <div className="brand dark"><div className="brand-icon"><Truck size={22}/></div><div><b>FleetPulse</b><small>PHONE GPS TRACKER</small></div></div>
    <h1>Vehicle track karein</h1>
    <p className="muted-text">Gaadi me ye page kholkar rakhein. Phone ki asli GPS location dashboard ke Live tracking map par dikhegi.</p>
    <label>Vehicle number<input value={number} disabled={running} placeholder="MP04AB1234" onChange={e => setNumber(e.target.value.toUpperCase())}/></label>
    {!running ? <button className="primary big" onClick={start}><MapPin size={16}/> Start tracking</button> : <button className="mini danger big" onClick={() => { stop(); setStatus('Tracking band ho gayi') }}>Stop tracking</button>}
    {running && <div className="live"><span className="live-dot"/> Tracking chalu hai · {count} updates bheje</div>}
    {info && <div className="tracker-info"><div><small>Latitude</small><b>{info.lat.toFixed(5)}</b></div><div><small>Longitude</small><b>{info.lon.toFixed(5)}</b></div><div><small>Speed</small><b>{info.speed.toFixed(0)} km/h</b></div><div><small>Accuracy</small><b>±{Math.round(info.acc)} m</b></div></div>}
    {status && <p className="tracker-status">{status}</p>}
    <p className="muted-text small">Zaroori: screen on rakhein aur page band na karein, nahi to phone GPS rok deta hai. Vehicle pehle dashboard ke Vehicles tab me add hona chahiye.</p>
  </div></div>
}

function Dashboard() {
  const [tab, setTab] = useState('overview')
  const [dashboard, setDashboard] = useState({})
  const [vehicles, setVehicles] = useState([])
  const [readings, setReadings] = useState([])
  const [alerts, setAlerts] = useState([])
  const [maintenance, setMaintenance] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [alertFilter, setAlertFilter] = useState('open')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')
  const [trail, setTrail] = useState([])
  const [vForm, setVForm] = useState({ vehicle_number: '', vehicle_type: 'Refrigerated Truck', driver_name: '' })
  const [mForm, setMForm] = useState({ vehicle_id: '', description: '', maintenance_date: today() })

  async function load() {
    setLoading(true)
    try {
      const [d, v, r, a, m] = await Promise.all([
        axios.get(`${API}/api/dashboard`), axios.get(`${API}/api/vehicles`),
        axios.get(`${API}/api/readings`), axios.get(`${API}/api/alerts`),
        axios.get(`${API}/api/maintenance`)
      ])
      setDashboard(d.data); setVehicles(v.data); setReadings(r.data); setAlerts(a.data); setMaintenance(m.data); setError('')
    } catch (e) { setError('Backend se connection nahi ho paya. Backend server aur database chalu hain ya nahi check karein (Render free service ko jagne me ~1 minute lag sakta hai).') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(); const id = setInterval(load, 7000); return () => clearInterval(id) }, [])
  useEffect(() => { if (!mForm.vehicle_id && vehicles.length) setMForm(f => ({ ...f, vehicle_id: String(vehicles[0].id) })) }, [vehicles])

  useEffect(() => {
    if (!selected) { setTrail([]); return }
    let stop = false
    const pull = () => axios.get(`${API}/api/track/${encodeURIComponent(selected)}`).then(r => { if (!stop) setTrail(r.data.points) }).catch(() => {})
    pull(); const id = setInterval(pull, 7000)
    return () => { stop = true; clearInterval(id) }
  }, [selected])
  function doSearch(e) {
    e.preventDefault()
    const n = search.trim().toUpperCase()
    const v = vehicles.find(x => x.vehicle_number === n)
    if (!v) { flash(`Vehicle ${n || ''} nahi mila. Vehicles tab me pehle add karein.`); return }
    if (!v.latest_reading) flash(`${n} ki abhi koi location nahi aayi. Phone tracker start karein.`)
    setSelected(n)
  }
  function clearSearch() { setSearch(''); setSelected('') }
  const trackerUrl = `${window.location.origin}/#/tracker`

  function flash(msg) { setNotice(msg); setTimeout(() => setNotice(''), 3500) }
  async function act(fn, okMsg) {
    try { await fn(); flash(okMsg); await load() }
    catch (e) { flash('Error: ' + (e.response?.data?.error || e.message)) }
  }
  const addVehicle = (e) => { e.preventDefault(); act(async () => { await axios.post(`${API}/api/vehicles`, vForm); setVForm({ ...vForm, vehicle_number: '', driver_name: '' }) }, 'Vehicle added') }
  const toggleVehicle = (v) => act(() => axios.patch(`${API}/api/vehicles/${v.id}`, { status: v.status === 'Active' ? 'Inactive' : 'Active' }), 'Status updated')
  const deleteVehicle = (v) => { if (window.confirm(`${v.vehicle_number} aur uska saara data delete karein?`)) act(() => axios.delete(`${API}/api/vehicles/${v.id}`), 'Vehicle deleted') }
  const resolveAlert = (a) => act(() => axios.patch(`${API}/api/alerts/${a.id}/resolve`), 'Alert resolved')
  const resolveAll = () => act(() => axios.post(`${API}/api/alerts/resolve-all`), 'All alerts resolved')
  const addMaintenance = (e) => { e.preventDefault(); act(async () => { await axios.post(`${API}/api/maintenance`, mForm); setMForm({ ...mForm, description: '' }) }, 'Maintenance scheduled') }
  const completeMaintenance = (m) => act(() => axios.patch(`${API}/api/maintenance/${m.id}`, { status: 'Completed' }), 'Marked completed')
  const deleteMaintenance = (m) => act(() => axios.delete(`${API}/api/maintenance/${m.id}`), 'Record deleted')

  const cur = TABS.find(t => t.id === tab)
  const latest = readings.slice(0, 12).reverse()
  const chartData = { labels: latest.map((r, i) => `${i + 1}`), datasets: [{ label: 'Fuel efficiency (km/l)', data: latest.map(r => r.fuel_kmpl), borderColor: '#3157d5', backgroundColor: '#3157d5', tension: .3 }] }
  const cards = [
    { label: 'Total vehicles', value: dashboard.total_vehicles ?? 0, icon: Truck },
    { label: 'Active vehicles', value: dashboard.active_vehicles ?? 0, icon: Activity },
    { label: 'Open alerts', value: dashboard.open_alerts ?? 0, icon: AlertTriangle },
    { label: 'Sensor readings', value: readings.length, icon: Thermometer }
  ]
  const shownAlerts = alerts.filter(a => alertFilter === 'all' || !a.resolved)

  const AlertRow = ({ a, action }) => <div className="alert-row" key={a.id}><span className={`alert-dot ${a.resolved ? 'done' : ''}`}/><div><b>{a.alert_type} · {a.vehicle_number}</b><p>{a.message}</p><small className="muted">{new Date(a.created_at).toLocaleString()}</small></div><span className="severity">{a.severity}</span>{action && !a.resolved && <button className="mini" onClick={() => resolveAlert(a)}><Check size={13}/> Resolve</button>}{a.resolved && <span className="pill ok">RESOLVED</span>}</div>

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Truck size={22}/></div><div><b>FleetPulse</b><small>SMART LOGISTICS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="navlist">{TABS.map(t => <button key={t.id} className={`nav ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}><t.icon size={18}/> {t.label}{t.id === 'alerts' && dashboard.open_alerts > 0 && <span className="badge">{dashboard.open_alerts}</span>}</button>)}</nav>
      <div className="sidebar-note"><b>Demo environment</b><p>Vehicle and sensor data are simulated for this academic prototype.</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">LOGISTICS CONTROL CENTER</span><h1>{cur.title}</h1><p>{cur.sub}</p></div>
        <button className="refresh" onClick={load}><RefreshCw size={16}/> {loading ? 'Refreshing' : 'Refresh data'}</button></header>
      {error && <div className="error">{error}</div>}
      {notice && <div className="toast">{notice}</div>}

      {tab === 'overview' && <>
        <section className="cards">{cards.map(c => <div className="metric" key={c.label}><div className="metric-top"><span>{c.label}</span><c.icon size={19}/></div><strong>{c.value}</strong><small>Latest database snapshot</small></div>)}</section>
        <section className="content-grid">
          <div className="panel wide"><div className="panel-head"><div><h2>Vehicle fleet</h2><p>Registered vehicles and latest telemetry</p></div><span className="pill">SIMULATED DATA</span></div>
            <div className="table-wrap"><table><thead><tr><th>Vehicle</th><th>Driver</th><th>Status</th><th>Speed</th><th>Temperature</th><th>Location</th></tr></thead>
              <tbody>{vehicles.map(v => { const r = v.latest_reading; return <tr key={v.id}><td><b>{v.vehicle_number}</b><small>{v.vehicle_type}</small></td><td>{v.driver_name}</td><td><span className={`status ${v.status.toLowerCase()}`}>{v.status}</span></td><td>{r ? (r.speed_kmph == null ? '—' : `${num(r.speed_kmph)} km/h`) : '—'}</td><td>{r ? (r.temperature_c == null ? '—' : `${num(r.temperature_c)}°C`) : '—'}</td><td>{r ? <a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=14/${r.latitude}/${r.longitude}`}><MapPin size={13}/> Map <ExternalLink size={12}/></a> : 'Waiting'}</td></tr> })}</tbody>
            </table>{vehicles.length === 0 && <p className="empty">No vehicles yet. Go to Vehicles tab and add one.</p>}</div>
          </div>
          <div className="panel"><div className="panel-head"><div><h2>Fuel efficiency</h2><p>Recent simulated readings</p></div><Fuel size={18}/></div>
            {latest.length ? <Line data={chartData} options={{ responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: false } } }}/> : <p className="empty">Run simulator to generate readings.</p>}
          </div>
        </section>
        <section className="content-grid lower">
          <div className="panel"><div className="panel-head"><div><h2>Recent alerts</h2><p>Open alerts only</p></div><button className="link" onClick={() => setTab('alerts')}>View all</button></div>
            {alerts.filter(a => !a.resolved).slice(0, 6).map(a => <AlertRow key={a.id} a={a}/>)}
            {!alerts.some(a => !a.resolved) && <p className="empty">No open alerts.</p>}
          </div>
          <div className="panel"><div className="panel-head"><div><h2>Maintenance planner</h2><p>Scheduled service records</p></div><button className="link" onClick={() => setTab('maintenance')}>Manage</button></div>
            {maintenance.slice(0, 5).map(m => <div className="maintenance-row" key={m.id}><div className="wrench-icon"><Wrench size={16}/></div><div><b>{m.vehicle_number}</b><p>{m.description}</p><small>{m.maintenance_date} · {m.status}</small></div></div>)}
            {!maintenance.length && <p className="empty">No maintenance records.</p>}
          </div>
        </section>
      </>}

      {tab === 'vehicles' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Add vehicle</h2><p>Naya vehicle fleet me register karein</p></div><Plus size={18}/></div>
          <form className="form" onSubmit={addVehicle}>
            <label>Vehicle number<input required placeholder="MP04XY1234" value={vForm.vehicle_number} onChange={e => setVForm({ ...vForm, vehicle_number: e.target.value })}/></label>
            <label>Type<select value={vForm.vehicle_type} onChange={e => setVForm({ ...vForm, vehicle_type: e.target.value })}><option>Refrigerated Truck</option><option>Cargo Truck</option><option>Delivery Van</option><option>Container Truck</option></select></label>
            <label>Driver name<input placeholder="Driver name" value={vForm.driver_name} onChange={e => setVForm({ ...vForm, driver_name: e.target.value })}/></label>
            <button className="primary" type="submit"><Plus size={15}/> Add vehicle</button>
          </form>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>All vehicles ({vehicles.length})</h2><p>Simulator sirf vehicle id 1-4 ke liye data bhejta hai</p></div></div>
          <div className="table-wrap"><table><thead><tr><th>ID</th><th>Vehicle</th><th>Driver</th><th>Status</th><th>Last speed</th><th>Last temp</th><th>Actions</th></tr></thead>
            <tbody>{vehicles.map(v => { const r = v.latest_reading; return <tr key={v.id}><td>{v.id}</td><td><b>{v.vehicle_number}</b><small>{v.vehicle_type}</small></td><td>{v.driver_name}</td><td><span className={`status ${v.status.toLowerCase()}`}>{v.status}</span></td><td>{r ? (r.speed_kmph == null ? '—' : `${num(r.speed_kmph)} km/h`) : '—'}</td><td>{r ? (r.temperature_c == null ? '—' : `${num(r.temperature_c)}°C`) : '—'}</td><td className="actions"><button className="mini" onClick={() => toggleVehicle(v)}><Power size={13}/> {v.status === 'Active' ? 'Deactivate' : 'Activate'}</button><button className="mini danger" onClick={() => deleteVehicle(v)}><Trash2 size={13}/> Delete</button></td></tr> })}</tbody>
          </table>{vehicles.length === 0 && <p className="empty">No vehicles yet.</p>}</div>
        </div>
      </>}

      {tab === 'tracking' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Vehicle number se track karein</h2><p>Number daalein aur map par us vehicle ki location aur route dekhein</p></div><MapPin size={18}/></div>
          <form className="searchbar" onSubmit={doSearch}>
            <input list="vlist" placeholder="MP04AB1234" value={search} onChange={e => setSearch(e.target.value.toUpperCase())}/>
            <datalist id="vlist">{vehicles.map(v => <option key={v.id} value={v.vehicle_number}/>)}</datalist>
            <button className="primary" type="submit"><MapPin size={15}/> Track</button>
            {selected && <button type="button" className="mini" onClick={clearSearch}>Show all vehicles</button>}
          </form>
          <div className="phonebox"><b>Real GPS (phone se):</b> driver ke phone par ye link kholein, vehicle number daalein aur Start dabayein:<br/><a href={trackerUrl} target="_blank" rel="noreferrer">{trackerUrl}</a> <button className="mini" onClick={() => { navigator.clipboard?.writeText(trackerUrl); flash('Link copy ho gaya') }}>Copy link</button></div>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>{selected ? `Tracking: ${selected}` : 'Fleet map'}</h2><p>{selected ? `Neeli line = pichla route (${trail.length} points). Marker par click karein.` : 'Green = cargo temperature normal, red = 10°C se upar. Marker par click karein.'}</p></div><span className="pill">{selected ? 'LIVE' : 'SIMULATED + PHONE GPS'}</span></div>
          <TrackingMap vehicles={vehicles} selected={selected} trail={trail}/>
          {!vehicles.some(v => v.latest_reading) && <p className="empty">Koi location nahi mili. Simulator ya phone tracker chalayein.</p>}
        </div>
      </>}

      {tab === 'alerts' && <div className="panel"><div className="panel-head"><div><h2>Alerts ({shownAlerts.length})</h2><p>Resolve karne par alert open count se hat jata hai</p></div>
        <div className="toolbar"><select value={alertFilter} onChange={e => setAlertFilter(e.target.value)}><option value="open">Open only</option><option value="all">All</option></select><button className="mini" onClick={resolveAll} disabled={!dashboard.open_alerts}><Check size={13}/> Resolve all</button></div></div>
        {shownAlerts.map(a => <AlertRow key={a.id} a={a} action/>)}
        {!shownAlerts.length && <p className="empty">Koi alert nahi hai.</p>}
      </div>}

      {tab === 'maintenance' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Schedule maintenance</h2><p>Vehicle ki service record karein</p></div><Plus size={18}/></div>
          <form className="form" onSubmit={addMaintenance}>
            <label>Vehicle<select required value={mForm.vehicle_id} onChange={e => setMForm({ ...mForm, vehicle_id: e.target.value })}>{vehicles.map(v => <option key={v.id} value={v.id}>{v.vehicle_number}</option>)}</select></label>
            <label>Description<input required placeholder="Oil change, tyre check..." value={mForm.description} onChange={e => setMForm({ ...mForm, description: e.target.value })}/></label>
            <label>Date<input type="date" required value={mForm.maintenance_date} onChange={e => setMForm({ ...mForm, maintenance_date: e.target.value })}/></label>
            <button className="primary" type="submit" disabled={!vehicles.length}><Plus size={15}/> Schedule</button>
          </form>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>Service records ({maintenance.length})</h2><p>Complete ya delete karein</p></div></div>
          {maintenance.map(m => <div className="maintenance-row" key={m.id}><div className="wrench-icon"><Wrench size={16}/></div><div><b>{m.vehicle_number}</b><p>{m.description}</p><small>{m.maintenance_date}</small></div><span className={`status ${m.status === 'Completed' ? 'active' : 'inactive'}`}>{m.status}</span>{m.status !== 'Completed' && <button className="mini" onClick={() => completeMaintenance(m)}><Check size={13}/> Complete</button>}<button className="mini danger" onClick={() => deleteMaintenance(m)}><Trash2 size={13}/></button></div>)}
          {!maintenance.length && <p className="empty">No maintenance records.</p>}
        </div>
      </>}
      <footer>Smart Fleet Management for Logistics · Academic software prototype · Sensor data is simulated</footer>
    </main>
  </div>
}

export default function Root() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => { const f = () => setHash(window.location.hash); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return hash.startsWith('#/tracker') ? <Tracker/> : <Dashboard/>
}
