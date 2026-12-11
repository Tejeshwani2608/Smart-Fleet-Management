from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()

def utcnow():
    return datetime.now(timezone.utc)

class Vehicle(db.Model):
    __tablename__ = "vehicles"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_number = db.Column(db.String(30), unique=True, nullable=False)
    vehicle_type = db.Column(db.String(40), default="Truck")
    driver_name = db.Column(db.String(100), default="Unassigned")
    status = db.Column(db.String(20), default="Active")
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)

class SensorReading(db.Model):
    __tablename__ = "sensor_readings"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_id = db.Column(db.Integer, db.ForeignKey("vehicles.id"), nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    speed_kmph = db.Column(db.Float, default=0)
    temperature_c = db.Column(db.Float, default=5)
    humidity_pct = db.Column(db.Float, default=50)
    fuel_kmpl = db.Column(db.Float, default=8)
    engine_temp_c = db.Column(db.Float, default=85)
    fuel_level_pct = db.Column(db.Float, nullable=True)   # tank level from a fuel-level sensor
    distance_cm = db.Column(db.Float, nullable=True)      # ultrasonic / proximity sensor
    recorded_at = db.Column(db.DateTime(timezone=True), default=utcnow)
    vehicle = db.relationship("Vehicle", backref=db.backref("readings", lazy=True))

class Alert(db.Model):
    __tablename__ = "alerts"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_id = db.Column(db.Integer, db.ForeignKey("vehicles.id"), nullable=False)
    alert_type = db.Column(db.String(60), nullable=False)
    severity = db.Column(db.String(20), default="Medium")
    message = db.Column(db.String(255), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), default=utcnow)
    resolved = db.Column(db.Boolean, default=False)
    vehicle = db.relationship("Vehicle")

class Maintenance(db.Model):
    __tablename__ = "maintenance"
    id = db.Column(db.Integer, primary_key=True)
    vehicle_id = db.Column(db.Integer, db.ForeignKey("vehicles.id"), nullable=False)
    description = db.Column(db.String(255), nullable=False)
    maintenance_date = db.Column(db.Date, nullable=False)
    status = db.Column(db.String(30), default="Scheduled")
    vehicle = db.relationship("Vehicle")
