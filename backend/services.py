import numpy as np
from sklearn.ensemble import IsolationForest
from models import SensorReading

def detect_anomaly(reading):
    # Educational prototype: train on recent readings when enough history exists.
    history = (SensorReading.query
               .filter_by(vehicle_id=reading.vehicle_id)
               .order_by(SensorReading.recorded_at.desc())
               .limit(80).all())
    features = [[r.speed_kmph, r.temperature_c, r.fuel_kmpl, r.engine_temp_c]
                for r in history if r.id != reading.id
                and None not in (r.speed_kmph, r.temperature_c, r.fuel_kmpl, r.engine_temp_c)]
    current = [[reading.speed_kmph, reading.temperature_c,
                reading.fuel_kmpl, reading.engine_temp_c]]
    if len(features) >= 20:
        model = IsolationForest(contamination=0.08, random_state=42)
        model.fit(np.asarray(features))
        return model.predict(np.asarray(current))[0] == -1
    # Fallback while history is small; thresholds are illustrative demo rules.
    return (reading.fuel_kmpl < 4 or reading.engine_temp_c > 110
            or reading.speed_kmph > 110 or reading.temperature_c > 10)
