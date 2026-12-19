# ElderCare – Medication Management System for an Old-Age Home

*"Simplifying Medication Care, One Reminder at a Time."*

ElderCare is a full-stack web application built as an academic community project to help old-age home caregivers and administrators manage elderly residents, medication schedules, interactive administration checklists, real-time reminder alarms, and emergency onboard doctor contacts.

---

## Tech Stack

- **Frontend:** React.js, Vite, Tailwind CSS, Lucide React, Recharts, Axios
- **Backend:** Python Flask REST API, Flask-JWT-Extended, Flask-CORS, Werkzeug
- **Database:** MongoDB (`pymongo`)

---

## Key Features

- **Public Landing Page & Secure Login:** Role-based authentication (`admin` and `caregiver`) with JWT tokens and protected routes.
- **Caregiver Dashboard:** Real-time statistics from MongoDB, 7-day administration overview chart, on-duty doctor quick card, and today's medication schedule.
- **Resident Management:** Auto-generated resident IDs (`EC-R-0001`), room numbers, emergency contacts, allergy/medical notes, search, archive, and dedicated resident profile pages.
- **Medication Management:** Link medicines, dosages, frequencies, multiple scheduled times, start/end dates, and instructions to residents.
- **Daily Schedule & Interactive Checklist:** Grouped by Morning, Afternoon, Evening, and Night rounds with progress bars, duplicate-dose prevention, deferral reasons, and round sign-off.
- **Medication Reminder Alarm:** In-app visual alert modal + Web Audio API synthesized chimes with pre-alert window, snooze, dismiss, and audio test/toggle controls.
- **Onboard Doctors & Emergency Directory:** One-tap `tel:` calling, copyable phone numbers, on-duty status badges, hospital tie-up details, and emergency call logging.
- **Administration Records & Audit Trail:** Permanent log of all administration events with controlled admin corrections that preserve history.
- **Reports & CSV Export:** Date-range analytics charts and downloadable CSV administration reports.
- **Medical Reports (Document Vault):** Securely upload, store, search, and view resident lab tests, prescriptions, scans, and discharge summaries.

---

## Medical Reports

- **What it does:** Allows authorised staff to upload, organize, search, and view resident medical documents (Lab Test, Prescription, Discharge Summary, X-Ray, Scan, ECG, Doctor Consultation, Vaccination Record, Other) with a per-resident timeline.
- **Allowed file types & size:** `PDF`, `JPG`, `JPEG`, and `PNG` only, up to `10 MB` per file (configurable via `MAX_REPORT_FILE_MB`) and up to 5 files per report. Both extensions and file magic bytes are validated on the server.
- **Storage:** Files are stored in **MongoDB GridFS** and are never publicly exposed; they are streamed exclusively through authenticated API endpoints.
- **Permissions:**
  - **Administrators** can upload, view, download, edit, soft-delete, restore, and view the access audit log.
  - **Caregivers** can upload, view, download, and edit only their own uploads within 24 hours; caregivers cannot delete reports.
- **Privacy & Audit Logging:** Every upload, view, download, edit, and delete event is recorded in `report_access_logs`. ElderCare only stores staff-uploaded documents and never interprets or gives medical advice.

---

## Project Structure

```text
eldercare/
├── backend/
│   ├── config/          # MongoDB connection & app settings
│   ├── middleware/      # Auth & error handling middleware
│   ├── routes/          # Flask REST API blueprints
│   ├── services/        # Schedule, report, doctor, notification services
│   ├── tests/           # Pytest API test suite (mongomock)
│   ├── app.py           # Flask application factory
│   ├── seed.py          # Fictional demo data seeding script
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/  # Reusable UI, alarm modal, emergency modal
│   │   ├── context/     # Auth, Alarm, Notification, Toast contexts
│   │   ├── layouts/     # Authenticated sidebar & header layout
│   │   ├── pages/       # All 12 application pages
│   │   ├── services/    # Axios API client & service modules
│   │   ├── utils/       # Formatters & Web Audio alarm utilities
│   │   ├── App.jsx
│   │   └── main.jsx
│   └── package.json
└── README.md
```

---

## Setup & Running Locally

### 1. Prerequisites
- Python 3.11+
- Node.js 18+
- MongoDB running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI)

### 2. Backend Setup
```powershell
cd backend
pip install -r requirements.txt
```
Configure `backend/.env` (see `backend/.env.example` for reference):
```env
MONGO_URI=mongodb://127.0.0.1:27017/eldercare
JWT_SECRET_KEY=your-secret-key
TIMEZONE=Asia/Kolkata
FRONTEND_URL=http://localhost:5173
PORT=5000
FLASK_DEBUG=true
```
Seed fictional demo data (optional):
```powershell
python seed.py
```
Start the Flask backend:
```powershell
python app.py
```

### 3. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Demo Accounts (Fictional Data)

- **Administrator:** `admin@eldercare.demo` / `Admin@123`
- **Caregiver:** `caregiver@eldercare.demo` / `Care@123`

---

## Running Backend Tests
```powershell
python -m pytest backend/tests/test_api.py -v
```

---

## Deployment (Render + MongoDB Atlas)

ElderCare is packaged as a **single Docker web service**: Flask serves the built React app (`frontend/dist`) and all `/api/*` endpoints from one port, while MongoDB Atlas hosts the database.

### 1. Set up MongoDB Atlas (Free Tier)
1. Create a free **M0** cluster on [MongoDB Atlas](https://www.mongodb.com/cloud/atlas).
2. Under **Database Access**, create a database user (e.g., `eldercare_user`) and save the password.
3. Under **Network Access**, add `0.0.0.0/0` so Render can connect from any IP.
4. Click **Connect → Drivers → Python** and copy your connection string:
   `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/eldercare?retryWrites=true&w=majority`

### 2. Push to GitHub
1. Make sure `.gitignore` is present and **no `.env` file** (`backend/.env`, `frontend/.env`) is committed.
2. Commit and push your repository to GitHub.

### 3. Deploy on Render
1. Go to [Render](https://render.com) → **New +** → **Web Service** and connect your GitHub repository.
   *(Or use **New + → Blueprint** to import `render.yaml` automatically.)*
2. Set:
   - **Runtime:** `Docker`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/api/health`
3. Add the environment variables:
   - `MONGO_URI` = your Atlas connection string
   - `DB_NAME` = `eldercare`
   - `JWT_SECRET_KEY` = a long random secret string
   - `TIMEZONE` = `Asia/Kolkata`
   - `MAX_REPORT_FILE_MB` = `10`
   - `FLASK_ENV` = `production`
4. Click **Create Web Service** and wait for the Docker build to finish.

### 4. Seed the Online Database
From your local computer (with `MONGO_URI` in `backend/.env` pointing to Atlas):
```powershell
cd backend
python seed.py --reset
```

### 5. Open and Test
Open your Render URL (e.g. `https://eldercare.onrender.com`) and sign in with:
- **Administrator:** `admin@eldercare.demo` / `Admin@123`
- **Caregiver:** `caregiver@eldercare.demo` / `Care@123`

> **Note on Render Free Plan:** The free service sleeps after 15 minutes of inactivity and takes ~45–60 seconds to wake up on the first request. Open the URL a minute before a live demonstration.

### Troubleshooting
- **Atlas connection errors:** Confirm `0.0.0.0/0` is active in Atlas **Network Access**, your username/password has no unescaped special characters, and `MONGO_URI` is set in Render's Environment tab.
- **Blank page on refresh:** Ensure the Docker build succeeded so `dist/index.html` exists and Flask's SPA fallback is serving it.
- **502 Bad Gateway while waking up:** Wait 30–60 seconds and refresh; Render is cold-starting the container.
- **Check Render logs:** Open your service in the Render dashboard → **Logs** to view Gunicorn and Flask startup messages.

