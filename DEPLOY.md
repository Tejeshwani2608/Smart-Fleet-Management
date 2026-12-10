# Deploy guide (Render backend + Vercel frontend)

## 1. GitHub par push
```bash
git init && git add . && git commit -m "Smart Fleet Management"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
git push -u origin main
```

## 2. Backend + database (Render)
1. render.com -> New -> **Blueprint** -> apna GitHub repo select karo (root `render.yaml` automatically padh liya jayega).
2. `CORS_ORIGINS` ki value poochhe to abhi `http://localhost:5173` daal do (step 4 me update hogi).
3. Deploy hone par URL milega, jaise `https://smart-fleet-api.onrender.com`. `/api/health` kholkar check karo.
   Start command pehle `seed.py` chalata hai, isliye 4 demo vehicles apne aap ban jate hain.

## 3. Frontend (Vercel)
1. vercel.com -> Add New Project -> same repo -> **Root Directory = `frontend`**.
2. Environment variable: `VITE_API_BASE_URL` = Render backend ka URL (bina last `/` ke).
3. Deploy. Vercel URL milega, jaise `https://smart-fleet.vercel.app`.

## 4. CORS update
Render -> smart-fleet-api -> Environment -> `CORS_ORIGINS` = apna Vercel URL -> Save (service restart hogi).

## 5. Live data (simulator)
Simulator apne laptop se chalao, deployed API ko data bhejega:
```bash
cd simulator
API_BASE_URL=https://smart-fleet-api.onrender.com python simulator.py      # macOS/Linux
$env:API_BASE_URL="https://smart-fleet-api.onrender.com"; py simulator.py   # Windows PowerShell
```

## Dhyan rakhein
- Render free service ~15 min inactivity par sleep ho jati hai; pehli request 30-60 sec le sakti hai. Demo se pehle `/api/health` khol lo.
- Render free PostgreSQL limited time ke baad expire hota hai; viva ke liye ye theek hai, long-term ke liye Supabase use karo.
