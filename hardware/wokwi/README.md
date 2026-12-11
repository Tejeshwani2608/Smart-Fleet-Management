# Virtual IoT node (Wokwi)
1. Open https://wokwi.com -> New Project -> ESP32.
2. Replace the three files (sketch.ino, diagram.json, libraries.txt) with the ones here.
3. In sketch.ino set API_URL (your Render URL + /api/readings) and VEHICLE_ID.
4. Press Start. Move the DHT22 temperature slider above 10 C -> High alert on the dashboard.
   Turn pot 1 for speed, pot 2 for engine temperature, pot 3 for fuel level (below 15 % -> Low fuel alert).
   Click the HC-SR04 and set distance below 30 cm -> Obstacle too close alert.
Note: Render free tier sleeps; open the API URL once in a browser first.
