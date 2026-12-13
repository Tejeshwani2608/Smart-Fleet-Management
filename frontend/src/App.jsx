import { useEffect, useMemo, useRef, useState } from 'react'
import axios from 'axios'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Truck, Activity, AlertTriangle, MapPin, RefreshCw, Wrench, Plus, Trash2, Check, Power, Bell, Search, LayoutDashboard } from 'lucide-react'
import { Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler } from 'chart.js'
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend, Filler)

const API = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000').replace(/\/$/, '')
const fmt = (n, d = 1) => (n == null ? '—' : Number(n).toFixed(d))
const today = () => new Date().toISOString().slice(0, 10)
const toDate = (iso) => (iso ? new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : iso + 'Z') : null)
const minsAgo = (iso) => { const d = toDate(iso); return d ? Math.max(0, Math.round((Date.now() - d.getTime()) / 60000)) : null }
const agoText = (m) => (m == null ? '—' : m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
function haversine(a, b) {
  const R = 6371, rad = Math.PI / 180
  const dLat = (b.latitude - a.latitude) * rad, dLon = (b.longitude - a.longitude) * rad
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

const COLORS = { active: '#22d3ee', idle: '#facc15', maint: '#fb923c', offline: '#64748b' }
const LABELS = { active: 'ACTIVE', idle: 'IDLE', maint: 'MAINTENANCE', offline: 'OFFLINE' }
const TRUCK_SVG = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>'

const TABS = [
  { id: 'overview', label: 'Overview', tag: 'GLOBAL OVERVIEW', icon: LayoutDashboard },
  { id: 'vehicles', label: 'Vehicles', tag: 'VEHICLES', icon: Truck },
  { id: 'tracking', label: 'Live tracking', tag: 'LIVE TRACKING', icon: MapPin },
  { id: 'alerts', label: 'Alerts', tag: 'ALERTS', icon: AlertTriangle },
  { id: 'maintenance', label: 'Maintenance', tag: 'MAINTENANCE', icon: Wrench },
]

function vehicleStatus(v, maintSet) {
  const r = v.latest_reading
  if (maintSet.has(v.id)) return 'maint'
  if (v.status !== 'Active') return 'offline'
  const m = r ? minsAgo(r.recorded_at) : null
  if (m == null || m > 10) return 'offline'
  return (r.speed_kmph ?? 0) < 3 ? 'idle' : 'active'
}

function FleetMap({ vehicles, trails, selected, onlySelected, onSelect, statusMap }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null), fitted = useRef(false), cb = useRef(onSelect)
  cb.current = onSelect
  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: false }).setView([23.25, 77.41], 12)
    L.control.zoom({ position: 'topleft' }).addTo(map.current)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'dark-tiles', attribution: '© OpenStreetMap contributors' }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => { map.current.remove(); map.current = null }
  }, [])
  useEffect(() => { if (onlySelected) fitted.current = false }, [selected, onlySelected])
  useEffect(() => {
    if (!map.current) return
    layer.current.clearLayers()
    const pts = []
    vehicles.forEach(v => {
      const r = v.latest_reading; if (!r) return
      if (onlySelected && selected && v.vehicle_number !== selected) return
      const st = statusMap[v.id] || 'active', color = COLORS[st]
      const trail = trails[v.vehicle_number]
      if (trail && trail.length > 1) {
        const ll = trail.map(p => [p.latitude, p.longitude])
        L.polyline(ll, { color, weight: 10, opacity: .13, interactive: false }).addTo(layer.current)
        L.polyline(ll, { color, weight: 3, opacity: .9, interactive: false }).addTo(layer.current)
      }
      const icon = L.divIcon({
        className: 'vm-wrap', iconSize: [30, 30], iconAnchor: [15, 15],
        html: `<div class="vm ${st} ${v.vehicle_number === selected ? 'sel' : ''}"><span class="vm-ico">${TRUCK_SVG}</span><span class="vm-label">${esc(v.vehicle_number)}</span></div>`
      })
      const when = toDate(r.recorded_at)
      L.marker([r.latitude, r.longitude], { icon })
        .on('click', () => cb.current(v.vehicle_number))
        .bindPopup(`<b>${esc(v.vehicle_number)}</b> · ${LABELS[st]}<br>${esc(v.driver_name)}<br>Speed: ${fmt(r.speed_kmph)} km/h<br>Cargo temp: ${r.temperature_c == null ? '—' : fmt(r.temperature_c) + '°C'}<br>Updated: ${when ? when.toLocaleTimeString() : '—'}`)
        .addTo(layer.current)
      pts.push([r.latitude, r.longitude])
    })
    if (pts.length && !fitted.current) { map.current.fitBounds(pts, { padding: [60, 60], maxZoom: onlySelected ? 16 : 14 }); fitted.current = true }
  }, [vehicles, trails, selected, onlySelected, statusMap])
  useEffect(() => {
    if (!map.current || !selected || onlySelected) return
    const v = vehicles.find(x => x.vehicle_number === selected)
    if (v?.latest_reading) map.current.flyTo([v.latest_reading.latitude, v.latest_reading.longitude], Math.max(map.current.getZoom(), 14), { duration: .8 })
  }, [selected])
  return <div ref={el} className="map" />
}

const gradient = (c1, c2) => (ctx) => {
  const { chart } = ctx
  if (!chart.chartArea) return c1
  const g = chart.ctx.createLinearGradient(0, chart.chartArea.top, 0, chart.chartArea.bottom)
  g.addColorStop(0, c1); g.addColorStop(1, c2); return g
}

function Sparkline({ values }) {
  const data = { labels: values.map((_, i) => i), datasets: [{ data: values, borderColor: '#22d3ee', borderWidth: 2, tension: .4, pointRadius: 0, fill: true, backgroundColor: gradient('rgba(34,211,238,.4)', 'rgba(34,211,238,0)') }] }
  return <div className="spark"><Line data={data} options={{ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } }} /></div>
}

function TripChart({ points }) {
  const speeds = points.map(p => p.speed_kmph ?? 0)
  const max = Math.max(0, ...speeds)
  const data = {
    labels: points.map(p => { const d = toDate(p.recorded_at); return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '' }),
    datasets: [{ label: 'Speed (km/h)', data: speeds, borderColor: '#38bdf8', borderWidth: 2.5, tension: .4, fill: true,
      backgroundColor: gradient('rgba(56,189,248,.35)', 'rgba(56,189,248,0)'),
      pointRadius: speeds.map((s, i) => (i === speeds.length - 1 || (s === max && max > 0) ? 5 : 0)),
      pointBackgroundColor: '#22d3ee', pointBorderColor: '#0b1a2e', pointBorderWidth: 2 }]
  }
  const opts = { responsive: true, maintainAspectRatio: false, animation: false,
    plugins: { legend: { display: false }, tooltip: { backgroundColor: '#0b1a2e', borderColor: '#22d3ee', borderWidth: 1, titleColor: '#9fe9f7', bodyColor: '#e6f6ff', displayColors: false, callbacks: { label: (c) => `${fmt(c.parsed.y, 0)} km/h` } } },
    scales: { x: { ticks: { color: '#6f8aa0', maxTicksLimit: 6, font: { size: 10 } }, grid: { display: false }, border: { display: false } },
      y: { beginAtZero: true, ticks: { color: '#6f8aa0', maxTicksLimit: 4, font: { size: 10 } }, grid: { color: 'rgba(120,180,220,.08)' }, border: { display: false } } } }
  return <div className="tripchart"><Line data={data} options={opts} /></div>
}

function AlertRow({ a, onResolve }) {
  return <div className="alert-row"><span className={`alert-dot ${a.resolved ? 'done' : ''}`} />
    <div><b>{a.alert_type} · {a.vehicle_number}</b><p>{a.message}</p><small className="muted">{toDate(a.created_at)?.toLocaleString()}</small></div>
    <span className={`severity ${a.severity}`}>{a.severity}</span>
    {onResolve && !a.resolved && <button className="mini" onClick={() => onResolve(a)}><Check size={13} /> Resolve</button>}
    {a.resolved && <span className="pill ok">RESOLVED</span>}</div>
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
    <div className="brand"><div className="brand-icon"><Truck size={22} /></div><div><b>IoT FLEET MANAGER</b><small>PHONE GPS TRACKER</small></div></div>
    <h1>Vehicle track karein</h1>
    <p className="muted-text">Gaadi me ye page kholkar rakhein. Phone ki asli GPS location dashboard ke Live tracking map par dikhegi.</p>
    <label>Vehicle number<input value={number} disabled={running} placeholder="MP04AB1234" onChange={e => setNumber(e.target.value.toUpperCase())} /></label>
    {!running ? <button className="primary big" onClick={start}><MapPin size={16} /> Start tracking</button> : <button className="mini danger big" onClick={() => { stop(); setStatus('Tracking band ho gayi') }}>Stop tracking</button>}
    {running && <div className="live"><span className="live-dot" /> Tracking chalu hai · {count} updates bheje</div>}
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
  const [mapSearch, setMapSearch] = useState('')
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

  const maintSet = useMemo(() => new Set(maintenance.filter(m => m.status !== 'Completed' && m.maintenance_date <= today()).map(m => m.vehicle_id)), [maintenance])
  const statusMap = useMemo(() => Object.fromEntries(vehicles.map(v => [v.id, vehicleStatus(v, maintSet)])), [vehicles, maintSet])
  const counts = useMemo(() => { const c = { active: 0, idle: 0, maint: 0, offline: 0 }; Object.values(statusMap).forEach(s => c[s]++); return c }, [statusMap])
  const trailsByVehicle = useMemo(() => {
    const g = {}
    ;[...readings].reverse().forEach(r => { (g[r.vehicle_number] ||= []).push(r) })
    return g
  }, [readings])
  const speeds = useMemo(() => [...readings].reverse().slice(-40).map(r => r.speed_kmph ?? 0), [readings])
  const avgSpeed = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0
  const maxSpeed = speeds.length ? Math.max(...speeds) : 0
  const distanceKm = useMemo(() => Object.values(trailsByVehicle).reduce((sum, pts) => sum + pts.slice(1).reduce((s, p, i) => s + haversine(pts[i], p), 0), 0), [trailsByVehicle])
  const focus = selected || vehicles.find(v => v.latest_reading)?.vehicle_number || ''
  const focusVehicle = vehicles.find(v => v.vehicle_number === focus)

  useEffect(() => {
    if (!focus) { setTrail([]); return }
    let stop = false
    const pull = () => axios.get(`${API}/api/track/${encodeURIComponent(focus)}`).then(r => { if (!stop) setTrail(r.data.points) }).catch(() => {})
    pull(); const id = setInterval(pull, 7000)
    return () => { stop = true; clearInterval(id) }
  }, [focus])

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

  function pickVehicle(text, setter) {
    const n = text.trim().toUpperCase(); if (!n) return false
    const v = vehicles.find(x => x.vehicle_number === n) || vehicles.find(x => x.vehicle_number.includes(n))
    if (!v) { flash(`Vehicle ${n} nahi mila. Vehicles tab me pehle add karein.`); return false }
    if (!v.latest_reading) flash(`${v.vehicle_number} ki abhi koi location nahi aayi. Phone tracker start karein.`)
    setSelected(v.vehicle_number); if (setter) setter(v.vehicle_number); return true
  }
  const trackerUrl = `${window.location.origin}/#/tracker`
  const cur = TABS.find(t => t.id === tab)
  const shownAlerts = alerts.filter(a => alertFilter === 'all' || !a.resolved)
  const openAlerts = dashboard.open_alerts || 0
  const listSorted = [...vehicles].sort((a, b) => ['active', 'idle', 'maint', 'offline'].indexOf(statusMap[a.id]) - ['active', 'idle', 'maint', 'offline'].indexOf(statusMap[b.id]))
  const focusMins = focusVehicle?.latest_reading ? minsAgo(focusVehicle.latest_reading.recorded_at) : null
  const focusV = focusVehicle, focusR = focusVehicle?.latest_reading
  const lastAt = focusR ? toDate(focusR.recorded_at) : null
  const connected = !!lastAt && Date.now() - lastAt.getTime() < 45000 && focusV?.status === 'Active'
  const focusPts = focusVehicle ? (trailsByVehicle[focusVehicle.vehicle_number] || []) : []
  const focusKm = focusPts.slice(1).reduce((t, p, i) => { const d = haversine(focusPts[i], p); return d < 5 ? t + d : t }, 0)
  const focusAlerts = focusVehicle ? alerts.filter(a => !a.resolved && a.vehicle_id === focusVehicle.id).length : 0

  return <div className="app">
    <header className="cc-top">
      <div className="cc-title"><h1>IoT FLEET MANAGER</h1><span className="tag">{cur.tag}</span></div>
      <nav className="topnav">{TABS.map(t => <button key={t.id} className={`tnav ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}><t.icon size={15} /> {t.label}{t.id === 'alerts' && openAlerts > 0 && <span className="badge">{openAlerts}</span>}</button>)}</nav>
      <div className="top-actions">
        <button className="icon-btn" title="Alerts" onClick={() => setTab('alerts')}><Bell size={18} />{openAlerts > 0 && <i className="dot" />}</button>
        <button className="icon-btn" title="Refresh" onClick={load}><RefreshCw size={17} className={loading ? 'spin' : ''} /></button>
      </div>
    </header>
    {error && <div className="error">{error}</div>}
    {notice && <div className="toast">{notice}</div>}

    {tab === 'overview' && <div className="cc">
      <section className="cc-map panel glow">
        <form className="map-search" onSubmit={e => { e.preventDefault(); pickVehicle(mapSearch) }}><Search size={15} /><input placeholder="Search Vehicles..." value={mapSearch} onChange={e => setMapSearch(e.target.value.toUpperCase())} list="vlist" /></form>
        <datalist id="vlist">{vehicles.map(v => <option key={v.id} value={v.vehicle_number} />)}</datalist>
        <FleetMap vehicles={vehicles} trails={trailsByVehicle} selected={selected} statusMap={statusMap} onSelect={setSelected} />
        {!vehicles.some(v => v.latest_reading) && <div className="map-empty">Koi location nahi mili. Simulator ya phone tracker chalayein.</div>}
      </section>
      <aside className="cc-side">
        <div className="panel glow"><h3>FLEET OVERVIEW</h3>
          <div className="kv"><span>Active</span><b className="c-active">{counts.active}</b></div>
          <div className="kv"><span>Idle</span><b className="c-idle">{counts.idle}</b></div>
          <div className="kv"><span>Maintenance</span><b className="c-maint">{counts.maint}</b></div>
          <div className="kv"><span>Offline</span><b className="c-offline">{counts.offline}</b></div>
        </div>
        <div className="panel glow"><h3>REAL-TIME METRICS</h3>
          <small className="lbl">Average Speed</small><div className="big-num">{fmt(avgSpeed, 0)} <u>km/h</u></div>
          {speeds.length > 1 ? <Sparkline values={speeds} /> : <p className="empty">Readings aane par graph dikhega.</p>}
          <div className="two"><div><small className="lbl">Max Speed</small><b>{fmt(maxSpeed, 0)} km/h</b></div><div><small className="lbl">Distance (recent)</small><b>{fmt(distanceKm, 1)} km</b></div></div>
        </div>
        <div className="panel glow intel"><h3>VEHICLE INTELLIGENCE {focusV ? `· ${focusV.vehicle_number}` : ''}</h3>
          {!focusV ? <p className="empty">Vehicle search karein ya list se chunein.</p> : <>
            <div className="kv"><span>Registration</span><b>{focusV.vehicle_number}</b></div>
            <div className="kv"><span>Driver</span><b>{focusV.driver_name || '—'}</b></div>
            <div className="kv"><span>Vehicle type</span><b>{focusV.vehicle_type}</b></div>
            <div className="kv"><span>Status</span><b className={`c-${statusMap[focusV.id]}`}>{LABELS[statusMap[focusV.id]]}</b></div>
            {!focusR ? <p className="empty">Is vehicle ka koi reading nahi.</p> : <>
              <div className="kv"><span>Sensor node</span><b className={connected ? 'c-active' : 'c-offline'}>{connected ? 'LIVE' : 'NO SIGNAL'}</b></div>
              <div className="kv"><span>Speed</span><b>{fmt(focusR.speed_kmph, 0)} km/h</b></div>
              <div className="kv"><span>Cargo temp</span><b>{focusR.temperature_c == null ? '—' : `${fmt(focusR.temperature_c)}°C`}</b></div>
              <div className="kv"><span>Humidity</span><b>{focusR.humidity_pct == null ? '—' : `${fmt(focusR.humidity_pct, 0)}%`}</b></div>
              <div className="kv"><span>Fuel level</span><b>{focusR.fuel_level_pct == null ? '—' : `${fmt(focusR.fuel_level_pct, 0)}%`}</b></div>
              <div className="kv"><span>Engine temp</span><b>{focusR.engine_temp_c == null ? '—' : `${fmt(focusR.engine_temp_c, 0)}°C`}</b></div>
              <div className="kv"><span>Obstacle distance</span><b>{focusR.distance_cm == null ? '—' : `${fmt(focusR.distance_cm, 0)} cm`}</b></div>
              <div className="kv"><span>GPS</span><b>{fmt(focusR.latitude, 5)}, {fmt(focusR.longitude, 5)}</b></div>
              <div className="kv"><span>Last updated</span><b>{lastAt ? lastAt.toLocaleTimeString() : '—'}</b></div></>}
            <div className="kv"><span>Distance travelled</span><b>{fmt(focusKm, 1)} km</b></div>
            <div className="kv"><span>Maintenance</span><b className={maintSet.has(focusV.id) ? 'c-maint' : 'c-active'}>{maintSet.has(focusV.id) ? 'DUE' : 'OK'}</b></div>
            <div className="kv"><span>Active alerts</span><b className={focusAlerts ? 'c-offline' : 'c-active'}>{focusAlerts}</b></div></>}
        </div>
        <div className="panel glow list"><h3>ACTIVE VEHICLES LIST</h3>
          <div className="vhead"><span>Vehicle</span><span>Speed (km/h)</span></div>
          <div className="vscroll">{listSorted.map(v => { const st = statusMap[v.id], r = v.latest_reading; return <button key={v.id} className={`vrow ${focus === v.vehicle_number ? 'sel' : ''}`} onClick={() => setSelected(v.vehicle_number)}>
            <div><b>{v.vehicle_number}</b><small>{v.vehicle_type}</small></div>
            <div className="vright"><b>{r?.speed_kmph == null ? '—' : fmt(r.speed_kmph, 0)}</b><span className={`spill ${st}`}>{LABELS[st]}</span></div></button> })}
            {!vehicles.length && <p className="empty">No vehicles. Vehicles tab me add karein.</p>}</div>
        </div>
      </aside>
      <section className="cc-trip panel glow">
        <div className="trip-head"><h3>TRIP HISTORY &amp; GPS STATUS</h3>{focusVehicle && <span className={`spill ${statusMap[focusVehicle.id]}`}>{statusMap[focusVehicle.id] === 'offline' || (focusMins != null && focusMins > 10) ? 'OFFLINE' : 'ONLINE'}</span>}</div>
        {focusVehicle ? <>
          <div className="trip-title"><div className="trip-ico"><Truck size={18} /></div><div><b>{focusVehicle.vehicle_number}</b><small>{focusVehicle.driver_name} · {focusMins == null ? 'No GPS data yet' : `Last update ${agoText(focusMins)}`}</small></div></div>
          {trail.length > 1 ? <TripChart points={trail} /> : <p className="empty">Is vehicle ki 2 se kam readings hain. Simulator ya phone tracker chalayein.</p>}
        </> : <p className="empty">Koi vehicle nahi mila.</p>}
      </section>
    </div>}

    <main className="page">
      {tab === 'vehicles' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Add vehicle</h2><p>Naya vehicle fleet me register karein</p></div><Plus size={18} /></div>
          <form className="form" onSubmit={addVehicle}>
            <label>Vehicle number<input required placeholder="MP04XY1234" value={vForm.vehicle_number} onChange={e => setVForm({ ...vForm, vehicle_number: e.target.value })} /></label>
            <label>Type<select value={vForm.vehicle_type} onChange={e => setVForm({ ...vForm, vehicle_type: e.target.value })}><option>Refrigerated Truck</option><option>Cargo Truck</option><option>Delivery Van</option><option>Container Truck</option></select></label>
            <label>Driver name<input placeholder="Driver name" value={vForm.driver_name} onChange={e => setVForm({ ...vForm, driver_name: e.target.value })} /></label>
            <button className="primary" type="submit"><Plus size={15} /> Add vehicle</button>
          </form>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>All vehicles ({vehicles.length})</h2><p>Simulator sirf vehicle id 1-4 ke liye data bhejta hai</p></div></div>
          <div className="table-wrap"><table><thead><tr><th>ID</th><th>Vehicle</th><th>Driver</th><th>Status</th><th>Last speed</th><th>Last temp</th><th>Actions</th></tr></thead>
            <tbody>{vehicles.map(v => { const r = v.latest_reading, st = statusMap[v.id]; return <tr key={v.id}><td>{v.id}</td><td><b>{v.vehicle_number}</b><small>{v.vehicle_type}</small></td><td>{v.driver_name}</td><td><span className={`spill ${st}`}>{LABELS[st]}</span></td><td>{r ? `${fmt(r.speed_kmph)} km/h` : '—'}</td><td>{r?.temperature_c == null ? '—' : `${fmt(r.temperature_c)}°C`}</td><td className="actions"><button className="mini" onClick={() => toggleVehicle(v)}><Power size={13} /> {v.status === 'Active' ? 'Deactivate' : 'Activate'}</button><button className="mini danger" onClick={() => deleteVehicle(v)}><Trash2 size={13} /> Delete</button></td></tr> })}</tbody>
          </table>{vehicles.length === 0 && <p className="empty">No vehicles yet.</p>}</div>
        </div>
      </>}

      {tab === 'tracking' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Vehicle number se track karein</h2><p>Number daalein aur map par us vehicle ki location aur route dekhein</p></div><MapPin size={18} /></div>
          <form className="searchbar" onSubmit={e => { e.preventDefault(); pickVehicle(search) }}>
            <input list="vlist2" placeholder="MP04AB1234" value={search} onChange={e => setSearch(e.target.value.toUpperCase())} />
            <datalist id="vlist2">{vehicles.map(v => <option key={v.id} value={v.vehicle_number} />)}</datalist>
            <button className="primary" type="submit"><MapPin size={15} /> Track</button>
            {selected && <button type="button" className="mini" onClick={() => { setSearch(''); setSelected('') }}>Show all vehicles</button>}
          </form>
          <div className="phonebox"><b>Real GPS (phone se):</b> driver ke phone par ye link kholein, vehicle number daalein aur Start dabayein:<br /><a href={trackerUrl} target="_blank" rel="noreferrer">{trackerUrl}</a> <button className="mini" onClick={() => { navigator.clipboard?.writeText(trackerUrl); flash('Link copy ho gaya') }}>Copy link</button></div>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>{selected ? `Tracking: ${selected}` : 'Fleet map'}</h2><p>{selected ? `Glow line = pichla route (${trail.length} points). Marker par click karein.` : 'Sab vehicles ka live map. Marker par click karein.'}</p></div><span className="pill">{selected ? 'LIVE' : 'SIMULATED + PHONE GPS'}</span></div>
          <FleetMap vehicles={vehicles} trails={selected ? { [selected]: trail } : trailsByVehicle} selected={selected} onlySelected statusMap={statusMap} onSelect={setSelected} />
          {!vehicles.some(v => v.latest_reading) && <p className="empty">Koi location nahi mili. Simulator ya phone tracker chalayein.</p>}
        </div>
      </>}

      {tab === 'alerts' && <div className="panel"><div className="panel-head"><div><h2>Alerts ({shownAlerts.length})</h2><p>Resolve karne par alert open count se hat jata hai</p></div>
        <div className="toolbar"><select value={alertFilter} onChange={e => setAlertFilter(e.target.value)}><option value="open">Open only</option><option value="all">All</option></select><button className="mini" onClick={resolveAll} disabled={!openAlerts}><Check size={13} /> Resolve all</button></div></div>
        {shownAlerts.map(a => <AlertRow key={a.id} a={a} onResolve={resolveAlert} />)}
        {!shownAlerts.length && <p className="empty">Koi alert nahi hai.</p>}
      </div>}

      {tab === 'maintenance' && <>
        <div className="panel formpanel"><div className="panel-head"><div><h2>Schedule maintenance</h2><p>Vehicle ki service record karein</p></div><Plus size={18} /></div>
          <form className="form" onSubmit={addMaintenance}>
            <label>Vehicle<select required value={mForm.vehicle_id} onChange={e => setMForm({ ...mForm, vehicle_id: e.target.value })}>{vehicles.map(v => <option key={v.id} value={v.id}>{v.vehicle_number}</option>)}</select></label>
            <label>Description<input required placeholder="Oil change, tyre check..." value={mForm.description} onChange={e => setMForm({ ...mForm, description: e.target.value })} /></label>
            <label>Date<input type="date" required value={mForm.maintenance_date} onChange={e => setMForm({ ...mForm, maintenance_date: e.target.value })} /></label>
            <button className="primary" type="submit" disabled={!vehicles.length}><Plus size={15} /> Schedule</button>
          </form>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>Service records ({maintenance.length})</h2><p>Complete ya delete karein. Aaj ya pehle ki pending service wala vehicle "Maintenance" status me dikhta hai.</p></div></div>
          {maintenance.map(m => <div className="maintenance-row" key={m.id}><div className="wrench-icon"><Wrench size={16} /></div><div><b>{m.vehicle_number}</b><p>{m.description}</p><small>{m.maintenance_date}</small></div><span className={`spill ${m.status === 'Completed' ? 'active' : 'maint'}`}>{m.status.toUpperCase()}</span>{m.status !== 'Completed' && <button className="mini" onClick={() => completeMaintenance(m)}><Check size={13} /> Complete</button>}<button className="mini danger" onClick={() => deleteMaintenance(m)}><Trash2 size={13} /></button></div>)}
          {!maintenance.length && <p className="empty">No maintenance records.</p>}
        </div>
      </>}
    </main>
    <footer>IoT Fleet Manager · Smart Fleet Management for Logistics · Academic prototype · Sensor data is simulated</footer>
  </div>
}

export default function Root() {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => { const f = () => setHash(window.location.hash); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return hash.startsWith('#/tracker') ? <Tracker /> : <Dashboard />
}
