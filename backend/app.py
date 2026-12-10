import os
from datetime import datetime, timezone
from flask import Flask, jsonify, request
from flask_cors import CORS
from config import Config
from models import db, Vehicle, SensorReading, Alert, Maintenance
from services import detect_anomaly

app = Flask(__name__)
app.config.from_object(Config)
origins = app.config.get("CORS_ORIGINS", "http://localhost:5173")
CORS(app, origins=origins.split(","))
db.init_app(app)

# Create tables on startup so it also works under gunicorn (deployment).
with app.app_context():
    db.create_all()

def reading_json(r):
    return {
        "id": r.id, "vehicle_id": r.vehicle_id,
        "vehicle_number": r.vehicle.vehicle_number if r.vehicle else "",
        "latitude": r.latitude, "longitude": r.longitude,
        "speed_kmph": r.speed_kmph, "temperature_c": r.temperature_c,
        "humidity_pct": r.humidity_pct, "fuel_kmpl": r.fuel_kmpl,
        "engine_temp_c": r.engine_temp_c,
        "recorded_at": r.recorded_at.isoformat() if r.recorded_at else None
    }

def parse_number(data, key, default=None, minimum=None, maximum=None):
    """Convert a JSON field to float and check its range; raises ValueError with a clear message."""
    value = data.get(key, default)
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"{key} must be a number")
    if number != number or number in (float("inf"), float("-inf")):
        raise ValueError(f"{key} must be a finite number")
    if minimum is not None and number < minimum:
        raise ValueError(f"{key} must be at least {minimum}")
    if maximum is not None and number > maximum:
        raise ValueError(f"{key} must be at most {maximum}")
    return number

@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "service": "smart-fleet-api"})

@app.get("/api/vehicles")
def get_vehicles():
    vehicles = Vehicle.query.order_by(Vehicle.id).all()
    result = []
    for v in vehicles:
        latest = (SensorReading.query.filter_by(vehicle_id=v.id)
                  .order_by(SensorReading.recorded_at.desc()).first())
        item = {"id": v.id, "vehicle_number": v.vehicle_number,
                "vehicle_type": v.vehicle_type, "driver_name": v.driver_name,
                "status": v.status, "latest_reading": reading_json(latest) if latest else None}
        result.append(item)
    return jsonify(result)

@app.post("/api/vehicles")
def add_vehicle():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "JSON object body is required"}), 400
    number = (data.get("vehicle_number") or "").strip().upper()
    if not number:
        return jsonify({"error": "vehicle_number is required"}), 400
    if Vehicle.query.filter_by(vehicle_number=number).first():
        return jsonify({"error": "Vehicle already exists"}), 409
    v = Vehicle(vehicle_number=number,
                vehicle_type=data.get("vehicle_type", "Truck"),
                driver_name=data.get("driver_name", "Unassigned"))
    db.session.add(v)
    db.session.commit()
    return jsonify({"id": v.id, "vehicle_number": v.vehicle_number}), 201

@app.post("/api/readings")
def add_reading():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "JSON object body is required"}), 400
    required = ["vehicle_id", "latitude", "longitude"]
    if any(k not in data for k in required):
        return jsonify({"error": "vehicle_id, latitude and longitude are required"}), 400
    try:
        vehicle_id = int(data["vehicle_id"])
        values = dict(
            latitude=parse_number(data, "latitude", minimum=-90, maximum=90),
            longitude=parse_number(data, "longitude", minimum=-180, maximum=180),
            speed_kmph=parse_number(data, "speed_kmph", 0, minimum=0, maximum=300),
            temperature_c=parse_number(data, "temperature_c", 5, minimum=-60, maximum=100),
            humidity_pct=parse_number(data, "humidity_pct", 50, minimum=0, maximum=100),
            fuel_kmpl=parse_number(data, "fuel_kmpl", 8, minimum=0, maximum=100),
            engine_temp_c=parse_number(data, "engine_temp_c", 85, minimum=-40, maximum=300),
        )
    except (TypeError, ValueError) as exc:
        message = str(exc) if "must be" in str(exc) else "vehicle_id must be an integer"
        return jsonify({"error": message}), 400
    vehicle = db.session.get(Vehicle, vehicle_id)
    if not vehicle:
        return jsonify({"error": "Vehicle not found"}), 404
    r = SensorReading(vehicle_id=vehicle.id, **values)
    db.session.add(r)
    db.session.flush()
    created = []
    if r.temperature_c > 10:
        created.append(Alert(vehicle_id=vehicle.id, alert_type="Cargo temperature",
                             severity="High", message=f"Cargo temperature is {r.temperature_c}°C"))
    if detect_anomaly(r):
        created.append(Alert(vehicle_id=vehicle.id, alert_type="Anomaly detected",
                             severity="Medium", message="Unusual vehicle reading detected; inspect vehicle."))
    for alert in created:
        db.session.add(alert)
    db.session.commit()
    return jsonify({"message": "Reading saved", "reading": reading_json(r),
                    "alerts_created": len(created)}), 201

@app.get("/api/readings")
def get_readings():
    rows = SensorReading.query.order_by(SensorReading.recorded_at.desc()).limit(100).all()
    return jsonify([reading_json(r) for r in rows])

@app.get("/api/alerts")
def get_alerts():
    rows = Alert.query.order_by(Alert.created_at.desc()).limit(100).all()
    return jsonify([{"id": a.id, "vehicle_number": a.vehicle.vehicle_number,
                     "alert_type": a.alert_type, "severity": a.severity,
                     "message": a.message, "resolved": a.resolved,
                     "created_at": a.created_at.isoformat()} for a in rows])

@app.get("/api/maintenance")
def get_maintenance():
    rows = Maintenance.query.order_by(Maintenance.maintenance_date.desc()).all()
    return jsonify([{"id": m.id, "vehicle_number": m.vehicle.vehicle_number,
                     "description": m.description, "maintenance_date": m.maintenance_date.isoformat(),
                     "status": m.status} for m in rows])

@app.get("/api/dashboard")
def dashboard():
    vehicles = Vehicle.query.all()
    alerts = Alert.query.filter_by(resolved=False).count()
    latest = SensorReading.query.order_by(SensorReading.recorded_at.desc()).first()
    return jsonify({
        "total_vehicles": len(vehicles),
        "active_vehicles": sum(1 for v in vehicles if v.status == "Active"),
        "inactive_vehicles": sum(1 for v in vehicles if v.status != "Active"),
        "open_alerts": alerts,
        "latest_reading": reading_json(latest) if latest else None
    })

if __name__ == "__main__":
    with app.app_context():
        db.create_all()
    app.run(host="0.0.0.0", port=5000, debug=os.getenv("FLASK_DEBUG", "1") == "1")
