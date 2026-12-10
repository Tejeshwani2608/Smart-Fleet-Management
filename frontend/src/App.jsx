import { useEffect, useState } from 'react'
import axios from 'axios'
import { Truck, Activity, AlertTriangle, MapPin, RefreshCw, Fuel, Thermometer, Wrench, ExternalLink } from 'lucide-react'
import { Line } from 'react-chartjs-2'
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from 'chart.js'
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend)

const API = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:5000'
const money = (n) => Number(n || 0).toFixed(1)

export default function App() {
  const [dashboard, setDashboard] = useState({})
  const [vehicles, setVehicles] = useState([])
  const [readings, setReadings] = useState([])
  const [alerts, setAlerts] = useState([])
  const [maintenance, setMaintenance] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function load() {
    setLoading(true); setError('')
    try {
      const [d, v, r, a, m] = await Promise.all([
        axios.get(`${API}/api/dashboard`), axios.get(`${API}/api/vehicles`),
        axios.get(`${API}/api/readings`), axios.get(`${API}/api/alerts`),
        axios.get(`${API}/api/maintenance`)
      ])
      setDashboard(d.data); setVehicles(v.data); setReadings(r.data); setAlerts(a.data); setMaintenance(m.data)
    } catch (e) { setError('Backend से connection नहीं हो पाया। पहले Flask server और PostgreSQL चालू करें।') }
    finally { setLoading(false) }
  }
  useEffect(() => { load(); const id = setInterval(load, 7000); return () => clearInterval(id) }, [])

  const latest = readings.slice(0, 12).reverse()
  const chartData = {
    labels: latest.map((r, i) => `${i + 1}`),
    datasets: [{ label: 'Fuel efficiency (km/l)', data: latest.map(r => r.fuel_kmpl),
      borderColor: '#3157d5', backgroundColor: '#3157d5', tension: .3 }]
  }
  const cards = [
    { label: 'Total vehicles', value: dashboard.total_vehicles ?? 0, icon: Truck },
    { label: 'Active vehicles', value: dashboard.active_vehicles ?? 0, icon: Activity },
    { label: 'Open alerts', value: dashboard.open_alerts ?? 0, icon: AlertTriangle },
    { label: 'Sensor readings', value: readings.length, icon: Thermometer }
  ]
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Truck size={22}/></div><div><b>FleetPulse</b><small>SMART LOGISTICS</small></div></div>
      <div className="nav-label">WORKSPACE</div>
      <a className="nav active"><Activity size={18}/> Overview</a>
      <a className="nav"><Truck size={18}/> Vehicles</a>
      <a className="nav"><MapPin size={18}/> Live tracking</a>
      <a className="nav"><AlertTriangle size={18}/> Alerts</a>
      <a className="nav"><Wrench size={18}/> Maintenance</a>
      <div className="sidebar-note"><b>Demo environment</b><p>Vehicle and sensor data are simulated for this academic prototype.</p></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">LOGISTICS CONTROL CENTER</span><h1>Fleet overview</h1><p>Monitor vehicles, cargo conditions and operational alerts.</p></div>
        <button className="refresh" onClick={load}><RefreshCw size={16}/> {loading ? 'Refreshing' : 'Refresh data'}</button></header>
      {error && <div className="error">{error}</div>}
      <section className="cards">{cards.map(c => <div className="metric" key={c.label}><div className="metric-top"><span>{c.label}</span><c.icon size={19}/></div><strong>{c.value}</strong><small>Latest database snapshot</small></div>)}</section>
      <section className="content-grid">
        <div className="panel wide"><div className="panel-head"><div><h2>Vehicle fleet</h2><p>Registered vehicles and latest telemetry</p></div><span className="pill">SIMULATED DATA</span></div>
          <div className="table-wrap"><table><thead><tr><th>Vehicle</th><th>Driver</th><th>Status</th><th>Speed</th><th>Temperature</th><th>Location</th></tr></thead>
            <tbody>{vehicles.map(v => { const r = v.latest_reading; return <tr key={v.id}><td><b>{v.vehicle_number}</b><small>{v.vehicle_type}</small></td><td>{v.driver_name}</td><td><span className={`status ${v.status.toLowerCase()}`}>{v.status}</span></td><td>{r ? `${money(r.speed_kmph)} km/h` : '—'}</td><td>{r ? `${money(r.temperature_c)}°C` : '—'}</td><td>{r ? <a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=14/${r.latitude}/${r.longitude}`}><MapPin size={13}/> Map <ExternalLink size={12}/></a> : 'Waiting'}</td></tr> })}</tbody>
          </table>{vehicles.length === 0 && <p className="empty">No vehicles yet. Run backend seed.py first.</p>}</div>
        </div>
        <div className="panel"><div className="panel-head"><div><h2>Fuel efficiency</h2><p>Recent simulated readings</p></div><Fuel size={18}/></div>
          {latest.length ? <Line data={chartData} options={{responsive:true, plugins:{legend:{display:false}}, scales:{y:{beginAtZero:false}}}}/> : <p className="empty">Run simulator to generate readings.</p>}
        </div>
      </section>
      <section className="content-grid lower">
        <div className="panel"><div className="panel-head"><div><h2>Recent alerts</h2><p>Threshold and anomaly notifications</p></div><AlertTriangle size={18}/></div>
          {alerts.slice(0,7).map(a => <div className="alert-row" key={a.id}><span className="alert-dot"/><div><b>{a.alert_type} · {a.vehicle_number}</b><p>{a.message}</p></div><span className="severity">{a.severity}</span></div>)}
          {!alerts.length && <p className="empty">No alerts yet. Start the simulator.</p>}
        </div>
        <div className="panel"><div className="panel-head"><div><h2>Maintenance planner</h2><p>Scheduled service records</p></div><Wrench size={18}/></div>
          {maintenance.map(m => <div className="maintenance-row" key={m.id}><div className="wrench-icon"><Wrench size={16}/></div><div><b>{m.vehicle_number}</b><p>{m.description}</p><small>{m.maintenance_date} · {m.status}</small></div></div>)}
          {!maintenance.length && <p className="empty">No maintenance records.</p>}
        </div>
      </section>
      <footer>Smart Fleet Management for Logistics · Academic software prototype · Sensor data is simulated</footer>
    </main>
  </div>
}
