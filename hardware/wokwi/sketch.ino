// Smart Fleet Management - virtual IoT node (ESP32 + DHT22 + 2 potentiometers) on Wokwi
// DHT22   -> cargo temperature + humidity
// POT 1   -> vehicle speed (0-120 km/h)
// POT 2   -> engine temperature (60-120 C)
// POT 3   -> fuel level (0-100 %)
// HC-SR04 -> distance to nearest obstacle (cm)
// Data is POSTed as JSON to the Flask API every 5 seconds.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <DHT.h>

// ---- CHANGE THESE ----
const char* API_URL    = "https://smart-fleet-api-s9s2.onrender.com/api/readings";
const int   VEHICLE_ID = 1;            // id of a vehicle already added in the dashboard
// ----------------------
const char* WIFI_SSID = "Wokwi-GUEST"; // Wokwi's built-in virtual Wi-Fi
const char* WIFI_PASS = "";

#define DHT_PIN   15
#define SPEED_PIN 34
#define ENG_PIN   35
#define FUEL_PIN  32
#define TRIG_PIN  5
#define ECHO_PIN  18
#define LED_PIN   2

DHT dht(DHT_PIN, DHT22);
float lat = 23.2599, lon = 77.4126;    // start point (Bhopal)

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  dht.begin();
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) { delay(300); Serial.print("."); }
  Serial.println(" connected");
}

float readDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long us = pulseIn(ECHO_PIN, HIGH, 30000);   // timeout 30 ms (about 5 m)
  if (us == 0) return 400.0;                   // nothing in range
  return us * 0.0343 / 2.0;
}

void loop() {
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();
  if (isnan(temp) || isnan(hum)) { Serial.println("DHT read failed"); delay(2000); return; }

  float speed   = analogRead(SPEED_PIN) * 120.0 / 4095.0;
  float engine  = 60.0 + analogRead(ENG_PIN) * 60.0 / 4095.0;
  float fuelLevel = analogRead(FUEL_PIN) * 100.0 / 4095.0;
  float distance  = readDistanceCm();
  float fuel    = speed < 3 ? 0.0 : constrain(14.0 - speed / 10.0, 3.0, 14.0); // simple model, km/l

  // move the vehicle a little in proportion to speed (simulated GPS)
  lat += speed * 0.0000015;
  lon += speed * 0.0000010;

  String body = "{\"vehicle_id\":" + String(VEHICLE_ID) +
                ",\"latitude\":" + String(lat, 6) +
                ",\"longitude\":" + String(lon, 6) +
                ",\"speed_kmph\":" + String(speed, 1) +
                ",\"temperature_c\":" + String(temp, 1) +
                ",\"humidity_pct\":" + String(hum, 1) +
                ",\"fuel_kmpl\":" + String(fuel, 1) +
                ",\"engine_temp_c\":" + String(engine, 1) +
                ",\"fuel_level_pct\":" + String(fuelLevel, 1) +
                ",\"distance_cm\":" + String(distance, 1) + "}";

  // Wokwi's virtual Wi-Fi sometimes drops a TLS connection (HTTP code -1), so retry a few times.
  bool sent = false;
  for (int attempt = 1; attempt <= 3 && !sent; attempt++) {
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("Wi-Fi lost, reconnecting...");
      WiFi.reconnect();
      delay(2000);
    }
    WiFiClientSecure client;
    client.setInsecure();               // demo only: skips certificate check
    client.setTimeout(20);              // seconds
    HTTPClient http;
    http.setReuse(false);
    http.setConnectTimeout(20000);
    http.setTimeout(60000);             // Render free tier may need time to wake up
    int code = -1;
    if (http.begin(client, API_URL)) {
      http.addHeader("Content-Type", "application/json");
      code = http.POST(body);
      http.end();
    }
    if (code == 201 || code == 200) {
      sent = true;
      Serial.printf("POST %d OK  %s\n", code, body.c_str());
    } else {
      Serial.printf("POST failed (code %d: %s), attempt %d of 3\n", code, HTTPClient::errorToString(code).c_str(), attempt);
      client.stop();
      delay(2000);
    }
  }
  digitalWrite(LED_PIN, sent ? HIGH : LOW);
  delay(5000);
}
