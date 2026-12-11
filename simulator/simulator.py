import os
import random
import time
import requests

# Set API_BASE_URL to your deployed backend (e.g. https://smart-fleet-api.onrender.com) to feed the live site.
API = os.getenv("API_BASE_URL", "http://127.0.0.1:5000").rstrip("/") + "/api/readings"
# Approximate demo coordinates around Bhopal. These are simulated, not live GPS.
vehicles = [
    {"vehicle_id": 1, "lat": 23.2599, "lon": 77.4126},
    {"vehicle_id": 2, "lat": 23.2156, "lon": 77.4020},
    {"vehicle_id": 3, "lat": 23.2700, "lon": 77.3900},
    {"vehicle_id": 4, "lat": 23.2400, "lon": 77.4300},
]
print("Sending simulated sensor readings every 5 seconds. Press Ctrl+C to stop.")
while True:
    for v in vehicles:
        payload = {
            "vehicle_id": v["vehicle_id"],
            "latitude": v["lat"] + random.uniform(-0.003, 0.003),
            "longitude": v["lon"] + random.uniform(-0.003, 0.003),
            "speed_kmph": round(random.uniform(0, 85), 1),
            "temperature_c": round(random.choice([random.uniform(2, 8), random.uniform(11, 14)]), 1),
            "humidity_pct": round(random.uniform(35, 75), 1),
            "fuel_kmpl": round(random.uniform(3, 12), 1),
            "engine_temp_c": round(random.uniform(75, 115), 1),
            "fuel_level_pct": round(random.uniform(10, 95), 1),
            "distance_cm": round(random.uniform(20, 400), 1)
        }
        try:
            response = requests.post(API, json=payload, timeout=60)
            print(v["vehicle_id"], response.status_code, payload)
        except requests.RequestException as exc:
            print("API not reachable:", exc)
    time.sleep(5)
