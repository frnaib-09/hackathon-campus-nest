# Campus Nest Booking — University Room Booking System

**WebFusion 2026 Hackathon · Team Next Blade**

Students and teachers find and request classrooms, labs and seminar rooms. An admin approves or rejects every request. The server refuses double bookings, and a QR code in each room handles attendance.

- **Live app:** https://hackathon-null-pointer.vercel.app
- **API:** Laravel 13 REST API, deployed on Railway
- **Built by:** [Foyjur Rafee](https://github.com/frnaib-09) (solo), full stack: Laravel API + Next.js frontend

---

## Demo accounts

| Role | Email | Password |
|------|-------|----------|
| Admin | `admin@campusnest.test` | `Admin@1234` |
| Teacher | `teacher@campusnest.test` | `Teacher@1234` |
| Student | `student@campusnest.test` | `Student@1234` |

More seeded accounts: teachers `nusrat@` / `kamal@` (password `Teacher@1234`); students `tanvir@` / `sadia@` / `rafiul@` / `mehjabin@` (password `Student@1234`), all `@campusnest.test`.

Admins can't sign up; the only admin account is created by the seeder. Students and teachers can register from the site.

> ⚠️ Before going live, change the passwords in `backend/database/seeders/UserSeeder.php` and remove the demo account hint (`frontend/lib/demoAccounts.js`, used by `<DemoAccount />` in `frontend/components/auth/AuthForm.jsx`).

---

## Features

### Core (from the handbook)
| Requirement | Where |
|---|---|
| Register as a standard user | `/student/register`, `/teacher/register` |
| Search / browse rooms and free slots | Home page room finder (date, time, people, building, room type, features), `/dashboard/book` shows each room's busy times |
| Request a booking for a specific room | `/dashboard/book` → status **Pending** |
| **Overlap block** | Server-side check inside a DB transaction with the room row locked (`BookingController@store`, re-checked on approve). A clash returns **409** with the conflicting times |
| Admin login, approve / reject | `/login` (admin) → `/dashboard/bookings`; reject needs a reason |
| View & cancel my bookings | `/dashboard/bookings` |
| Database | 21 active rooms (10 classrooms incl. lecture halls, labs, seminar rooms, study pods, auditorium) + 1 closed lab, 9 users (1 admin, 3 teachers, 5 students), demo bookings |

### Security
- **RBAC:** every protected route uses `auth:sanctum` and a `role:` middleware (`EnsureRole`). Admin routes live under `/api/admin/*` and return 403 for anyone else.
- Overlap rule enforced on the server, not just the UI, with row locking against race conditions.
- Passwords hashed with bcrypt; Sanctum API tokens.
- Rate limiting on login/register (10/min), booking (20/min) and check-in.
- Validation on every input; other users' bookings return 404 so IDs can't be probed.
- CORS limited to the frontend URL.

### Bonus
- **QR attendance:** every room has a QR code (admin/teacher can show or print it). Students scan it, or type the 6-digit live code that changes every 5 minutes, to check in to the class running in that room.
- Teachers see the attendance list per class and can mark students manually.
- **No-show release:** an approved booking with no check-in 20 minutes after it starts is cancelled automatically, freeing the room.
- Students can book a class for a teacher (class representative); the teacher can see and cancel it.
- Batch check warns students when their batch already has a booking at that time.
- Admin room management (add/edit/close rooms, regenerate QR) and a user list.
- Role-specific dashboards for admin, teacher and student.

---

## Tech stack
- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS 4, html5-qrcode → Vercel
- **Backend:** Laravel 13 REST API, Sanctum, simple-qrcode → Railway
- **Database:** SQLite locally, MySQL/PostgreSQL in production

## Run locally

Requires PHP 8.4+, Composer, Node 20+.

```bash
# backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
touch database/database.sqlite      # Windows: type nul > database\database.sqlite
php artisan migrate:fresh --seed
php artisan serve                   # http://localhost:8000

# frontend (new terminal)
cd frontend
npm install
echo NEXT_PUBLIC_API_URL=http://localhost:8000/api > .env.local
npm run dev                         # http://localhost:3000
```

Run the backend tests with `php artisan test`.

## API

Base URL: `http://localhost:8000/api`. Authentication uses Sanctum bearer tokens (`Authorization: Bearer <token>`).

| Method | Endpoint | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/auth/{role}/register` | — | `role` = `student` or `teacher` |
| POST | `/auth/{role}/login` | — | `role` = `admin`, `teacher` or `student` |
| GET | `/auth/me` | Bearer token | Current user |
| POST | `/auth/logout` | Bearer token | Revokes the token |

Register and login are rate limited to 10 requests per minute.

## Frontend pages

| Path | Page |
| --- | --- |
| `/` | Home page |
| `/login` | Admin sign in |
| `/student/login`, `/student/register` | Student sign in / sign up |
| `/teacher/login`, `/teacher/register` | Teacher sign in / sign up |

## Project structure
```
backend/   Laravel API (routes/api.php, app/Http/Controllers, database/seeders)
frontend/  Next.js app (app/ pages, components/, lib/api.js)
```
