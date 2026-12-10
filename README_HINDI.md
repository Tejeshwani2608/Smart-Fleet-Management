# Smart Fleet Management for Logistics
## Beginner-friendly software-only project starter

यह ZIP एक **working starter project** है: React frontend + Flask backend + PostgreSQL database + simulated IoT sensor data + basic anomaly detection.

> Important: GPS, temperature, fuel और engine readings इस version में software simulator से आती हैं। कोई physical truck या sensor connect नहीं है। इसे viva/demo में simulated IoT prototype कहें।

## 1. आवश्यक software
1. Python 3.10 या नया
2. Node.js LTS (npm सहित)
3. Docker Desktop (PostgreSQL चलाने के सबसे आसान तरीके के लिए)
4. VS Code
5. Git (वैकल्पिक, GitHub पर push करने के लिए)

## 2. ZIP extract करें
ZIP को extract करें। VS Code में `Smart-Fleet-Management` folder खोलें।

## 3. PostgreSQL start करें
VS Code terminal खोलें और project root में चलाएं:

```bash
docker compose up -d db
```

इससे PostgreSQL container बनेगा। Database: `fleet_db`, user: `fleet_user`, password: `fleet_pass`.

अगर Docker नहीं है, तो PostgreSQL अलग से install करके `.env` में `DATABASE_URL` बदल सकते हैं।

## 4. Backend setup (पहली बार)
एक नया terminal खोलें:

### Windows PowerShell
```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python seed.py
python app.py
```

अगर PowerShell activation रोकता है, तो इस session के लिए:
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.venv\Scripts\Activate.ps1
```

### macOS/Linux
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python seed.py
python app.py
```

Backend API: http://127.0.0.1:5000
Health check: http://127.0.0.1:5000/api/health

## 5. Frontend setup (पहली बार)
दूसरा terminal खोलें, project root से:

```bash
cd frontend
npm install
npm run dev
```

Browser में Vite द्वारा दिखाया गया URL खोलें, सामान्यतः http://localhost:5173

## 6. Demo sensor data चलाएं
तीसरा terminal खोलें:

### Windows
```powershell
cd simulator
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py simulator.py
```

### macOS/Linux
```bash
cd simulator
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python simulator.py
```

Simulator हर 5 seconds में sample vehicle readings backend API को भेजता है। Dashboard refresh करके updated readings और alerts देखें।

## 7. Project चलाने का क्रम
हर बार:
1. Docker Desktop खोलें।
2. `docker compose up -d db`
3. Backend terminal: activate `.venv`, फिर `python app.py`
4. Frontend terminal: `npm run dev`
5. Optional simulator terminal: `python simulator.py`

बंद करने के लिए terminals में `Ctrl + C`; database रोकने के लिए root में `docker compose down`।

## 8. मुख्य features
- Admin-style dashboard overview
- Vehicle list and status
- Simulated GPS coordinates and map link
- Temperature, humidity, speed, fuel and engine readings
- Threshold-based cargo alerts
- Basic Isolation Forest anomaly detection (जब पर्याप्त readings उपलब्ध हों; शुरुआती readings में rule-based fallback)
- Maintenance history and alerts
- PostgreSQL persistence

## 9. API endpoints
- `GET /api/health`
- `GET /api/dashboard`
- `GET /api/vehicles`
- `POST /api/vehicles`
- `GET /api/readings`
- `POST /api/readings`
- `GET /api/alerts`
- `GET /api/maintenance`

## 10. GitHub पर push कैसे करें
1. GitHub पर नया खाली repository बनाएं।
2. VS Code में project root terminal खोलें:
```bash
git init
git add .
git commit -m "Initial Smart Fleet Management project"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
git push -u origin main
```
`YOUR-USERNAME` और `YOUR-REPO` को अपने values से बदलें। `.env` या passwords GitHub पर push न करें; `.gitignore` उन्हें ignore करता है।

## 11. Deployment का beginner plan
Local version पहले सही चलाएं। फिर:
- Frontend: Vercel (Vite/React)
- Backend: Render Web Service
- Database: Render PostgreSQL या Supabase PostgreSQL

Deployment के समय backend service में `DATABASE_URL`, `CORS_ORIGINS` और `SECRET_KEY` environment variables set करें। Frontend में `VITE_API_BASE_URL` को deployed backend URL पर set करें। Database URL provider के दिए हुए URL से लें। Secrets कभी source code/GitHub में hard-code न करें।

यह ZIP deployment credentials या live hosting शामिल नहीं करता। Deployment provider के current dashboard steps बदल सकते हैं; पहले local setup verify करें।

## 12. Troubleshooting
- `docker` command not found: Docker Desktop install/start करें।
- `connection refused` / database error: `docker compose ps` और `docker compose logs db` देखें।
- `ModuleNotFoundError`: backend venv activate करके `pip install -r requirements.txt` चलाएं।
- Frontend API error: backend चालू है या नहीं, `http://127.0.0.1:5000/api/health` खोलकर देखें।
- CORS error: backend `.env` में `CORS_ORIGINS=http://localhost:5173` रखें।
- Port busy: बंद पड़ी दूसरी app रोकें या port बदलें।

## 13. Academic honesty / project scope
यह starter code है, final production-grade fleet platform नहीं। इसमें authentication, real GPS, secure driver identity, live traffic routing, actual engine diagnostics और validated failure prediction शामिल नहीं हैं। इन्हें बिना implement किए completed feature न बताएं।

## 14. Final version में किए गए बदलाव
- `POST /api/readings` में input validation जोड़ा गया: गलत type (जैसे `"abc"`), range से बाहर values (जैसे latitude 123) और गलत JSON body पर अब server error (500) की जगह साफ message के साथ `400` मिलता है।
- `FLASK_DEBUG` environment variable जोड़ा गया (default `1`)। Deployment में `FLASK_DEBUG=0` रखें।
- 25 API test cases इस version पर pass हुए (report के Chapter 7 में दिए गए हैं)।
