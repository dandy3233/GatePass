# GatePass — Event Ticketing System

**Tagline:** *Discover Events. Get Tickets. Enter with Confidence.*


---

## 1. Project Overview

GatePass is a modular monolithic web-based event ticketing and door check-in platform designed around transactional integrity, single-use ticket enforcement, and strict role-based security.

The platform serves three distinct user roles:

- **Organizers:** Create and edit events, manage drafts, publish events, set ETB pricing and capacities, track real-time ticket sales and simulated revenue, monitor check-in progress, and assign door staff to specific events.
- **Attendees:** Register accounts, discover and filter published events in Addis Ababa, reserve seats with a 5-minute checkout lock, complete simulated payments, and present unique individual QR-code passes.
- **Door Staff:** Access only assigned events, validate tickets via live browser camera QR scanning or manual code fallback, and receive instant full-screen **ADMIT** or **REFUSED** decisions with clear refusal reasons.

---

## 2. Main Features

### Implemented Features
- **Public Event Discovery:** Search by title, description, venue, or city; filter by category; sort by date or ETB price; view featured events and live remaining ticket capacity.
- **Session Authentication & CSRF Protection:** Same-origin Django session authentication with CSRF cookies, role-based frontend routing, and independent server-side authorization on every API endpoint.
- **5-Minute Ticket Reservation Engine:** Transactional capacity check (`select_for_update()`) with automatic server-side expiration filtering and idempotency keys to prevent overselling and duplicate orders.
- **Simulated Payment Processing:** Supports simulated **SUCCEED** (generates individual `GP-XXXX-XXXX` tickets) and **FAIL** (releases reserved seats immediately) outcomes with consistent `Event -> Order` row locking.
- **Single-Use QR-Code Tickets:** Cryptographically random codes generated with Python's `secrets` module, rendered on the attendee pass via `qrcode.react` alongside manual fallback codes.
- **Atomic Door Check-In:** Conditional database `UPDATE ... WHERE status = 'VALID'` ensures two simultaneous gate scans can never admit the same ticket twice. Every attempt (admitted or refused) is recorded in `CheckInLog`.
- **Organizer Studio:** Live KPI overview (total events, published events, sold tickets, available tickets, simulated revenue, check-ins), event creation/editing/publishing, capacity downsize protection, and door staff management.
- **Development Seed Command:** Idempotent `python manage.py seed_demo` command restricted to development mode.
- **Free Pass Limit & Venue Maps:** Free events (`ticket_price = 0`) enforce **1 ticket per Ethiopian phone number** under the same `select_for_update()` reservation lock. Events also support optional exact Google Maps pin links (`venue_map_url`).
- **Configurable Categories, Users & Settings:** Organizers can add/delete custom event categories, manage **Door Staff** and **Admin / Organizer** accounts (list by role, create with welcome email + `/login` link, edit, suspend/reactivate, delete), and update their profile/password in Settings.
- **Email Delivery:** SMTP delivery for QR ticket passes (inline + PNG attachment) and managed-user welcome emails, with safe fallback to Django's console email backend when `EMAIL_HOST_PASSWORD` is unset.
- **Door Box Office (Walk-Up Ticket Sales):** Assigned Door Staff can sell walk-up tickets directly at the gate (`/staff/events/:eventId/sell`) under the same `select_for_update()` capacity lock, creating/linking the guest's `ATTENDEE` account, emailing their QR pass, and offering one-tap check-in.
- **Organizer Sales & Orders Ledger:** Unified `/organizer/sales` view showing every Online checkout and Door Box Office sale across owned events, including revenue split, payment method, and which Door Staff member issued each walk-up ticket.

---

## 3. Technology Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Python 3.12, Django 6.1.4, Django REST Framework 3.18.3, `django-filter`, Gunicorn |
| **Database** | PostgreSQL 16 (`psycopg` 3.3.11) with `DecimalField` financial precision and `Africa/Addis_Ababa` timezone |
| **Frontend** | React 19, TypeScript 7, Vite 8, Tailwind CSS v4, TanStack Query, React Router, Axios, React Hook Form, Zod, Lucide React |
| **QR Codes** | `qrcode.react` (client QR rendering), `html5-qrcode` (camera scanning), manual code entry fallback |
| **Infrastructure** | Docker, Docker Compose, Nginx 1.27 (SPA delivery + `/api/` reverse proxy), PostgreSQL persistent volume |

---

## 4. Architecture

GatePass uses a **same-origin modular monolithic architecture**:

```text
Browser (React + TypeScript SPA)
   │
   ├── GET  /                     ──▶ Nginx serves compiled Vite static assets
   ├── GET  /media/*, /static/*   ──▶ Nginx serves static & uploaded media volumes
   └── HTTP /api/v1/*, /admin/*   ──▶ Nginx proxies with Host & X-Forwarded-* headers
                                        │
                                        ▼
                             Django + DRF + Gunicorn
                               ├── accounts   (Custom User, Session Auth, Permissions)
                               ├── events     (Events, Capacity Stats, Door Staff)
                               ├── orders     (5-min Reservations, Simulated Payment)
                               ├── tickets    (Unique Code & Digital Ticket Delivery)
                               └── checkins   (Atomic Check-In & Audit Logs)
                                        │
                                        ▼
                                  PostgreSQL 16
```

### Architectural & Service Layer Separation
- API views and serializers handle only HTTP parsing, authentication/permission checks, and response formatting.
- All transactional mutations (`create_event`, `update_event`, `publish_event`, `assign_door_staff`, `create_reservation`, `process_simulated_payment`, `issue_tickets_for_order`, `process_check_in`) live inside dedicated `services.py` modules.
- No Redis, Celery, or external message brokers are introduced; reservation expiration is evaluated deterministically against server timestamps (`expires_at > timezone.now()`).

---

## 5. Project Structure

```text
GATEPASS/
├── backend/
│   ├── accounts/          # Custom email User model, roles, permissions, auth API
│   ├── events/            # Event & EventStaff models, querysets, public/organizer APIs, seed_demo
│   ├── orders/            # Order model, reservation & simulated payment services/APIs
│   ├── tickets/           # Ticket model, secrets-based code generator, attendee ticket API
│   ├── checkins/          # CheckInLog model, atomic check-in service, door staff API
│   ├── config/            # Settings, URLs, exception handlers, pagination, health check
│   ├── Dockerfile
│   ├── entrypoint.sh
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/           # Centralized Axios client & typed endpoint modules
│   │   ├── components/    # Reusable UI components (Navbar, EventCard, QR scanner, dialogs)
│   │   ├── hooks/         # AuthContext & role navigation helpers
│   │   ├── layouts/       # PublicLayout & responsive OrganizerLayout sidebar
│   │   ├── pages/         # public/, auth/, organizer/, attendee/, staff/
│   │   ├── routes/        # AppRouter & role-based ProtectedRoute
│   │   ├── types/         # Strict TypeScript API contracts
│   │   └── utils/         # ETB currency and EAT (Africa/Addis_Ababa) date formatters
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── package.json
│   └── vite.config.ts
├── docker-compose.yml
├── .env.example
├── .gitignore
└── README.md
```

---

## 6. Database Model Explanation

1. **`accounts.User` (`AbstractBaseUser` + `PermissionsMixin`):**
   - Fields: `id`, `email` (unique, normalized lowercase), `full_name`, `password`, `role` (`ORGANIZER`, `ATTENDEE`, `DOOR_STAFF`), `is_active`, `is_staff`, `created_at`, `updated_at`.
2. **`events.Event`:**
   - Fields: `id`, `organizer` (`PROTECT` FK), `title`, `description`, `category`, `venue`, `city`, `starts_at`, `ends_at`, `cover_image`, `ticket_price` (`DecimalField(10, 2)`), `quantity`, `status` (`DRAFT`, `PUBLISHED`, `CANCELLED`), `is_featured`, `created_at`, `updated_at`.
   - DB `CheckConstraint`s enforce `ticket_price >= 0`, `quantity >= 1`, and `ends_at > starts_at`.
3. **`events.EventStaff`:**
   - Links `event` and `user` (`assigned_at`).
   - DB `UniqueConstraint` on `(event, user)` prevents duplicate staff assignments.
4. **`orders.Order`:**
   - Fields: `id`, `attendee`, `event`, `quantity`, `total_amount` (`DecimalField(12, 2)`), `payment_status` (`PENDING`, `SUCCESS`, `FAILED`, `EXPIRED`), `idempotency_key`, `expires_at`, `created_at`, `updated_at`.
   - DB `UniqueConstraint` on `(attendee, idempotency_key)` and `CheckConstraint`s enforce `quantity >= 1` and `total_amount >= 0`.
5. **`tickets.Ticket`:**
   - Fields: `id`, `order`, `event`, `attendee`, `code` (unique indexed `GP-XXXX-XXXX`), `status` (`VALID`, `USED`), `used_at`, `used_by`, `created_at`.
   - DB `CheckConstraint` guarantees a `USED` ticket always stores a non-null `used_at` timestamp.
6. **`checkins.CheckInLog`:**
   - Fields: `id`, `event`, `staff`, `ticket` (nullable FK for unknown-code logs), `submitted_code`, `result` (`ADMIT`, `REFUSED`), `reason`, `created_at`.

### Important Refinements Over the Initial Schema Proposal
- **Scoped Idempotency Constraint:** Replaced a global unique constraint on `idempotency_key` with a composite unique constraint on `(attendee, idempotency_key)` so two different attendees can never collide on key values while preventing duplicate orders per attendee.
- **Nullable `ticket` FK on `CheckInLog`:** Added an optional `ticket` foreign key alongside `submitted_code` so valid/already-used/wrong-event logs link directly to the ticket record for organizer auditing while `UNKNOWN_CODE` attempts still log cleanly.
- **Optional `is_featured` Flag & `UPDATED_AT` Columns:** Added `is_featured` on `Event` to power the landing page featured section from the backend rather than hardcoding featured items, plus `updated_at` timestamps on `User`, `Event`, and `Order`.
- **Database Check Constraints & `PROTECT` Foreign Keys:** Used `on_delete=models.PROTECT` on financial/audit relations (`Event.organizer`, `Order`, `Ticket`, `CheckInLog`) so historical orders, tickets, and audit logs cannot be silently cascaded away.

---

## 7. Environment Configuration

Copy `.env.example` to `.env` before customizing settings:

```bash
cp .env.example .env
```

Key variables:
- `DJANGO_ENVIRONMENT`: `development` or `production` (`production` requires a strong non-default `DJANGO_SECRET_KEY`).
- `DJANGO_DEBUG`: `True` in development, `False` in production.
- `DJANGO_SECRET_KEY`: Cryptographic secret key.
- `DJANGO_ALLOWED_HOSTS` & `DJANGO_CSRF_TRUSTED_ORIGINS`: Comma-separated allowed hosts and trusted origins.
- `DJANGO_TIME_ZONE`: `Africa/Addis_Ababa`.
- `DJANGO_SECURE_COOKIES`: Keep `False` on local HTTP `http://localhost`, set `True` behind HTTPS termination.
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_HOST_PORT` (defaults to `5436` on host to avoid colliding with local PostgreSQL on `5432`).
- `WEB_PORT`: Host port exposed by Nginx (defaults to `80`).
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL`: Optional SMTP configuration for delivering ticket QR PNGs and ticket numbers to attendees' registered emails (defaults to Django console email backend when `EMAIL_HOST` is blank).

---

## 8. Docker Startup Instructions

Start all three services (`db`, `backend`, `nginx`):

```bash
docker-compose up --build -d
```

*(Note: If your Docker installation provides the v2 CLI plugin, `docker compose up --build -d` works identically.)*

Verify container health:

```bash
docker-compose ps
curl http://localhost/api/v1/health/
```

Open the application in your browser at:
- **Application (Nginx):** `http://localhost`
- **Django Admin:** `http://localhost/admin/`

### Key Role URLs

| URL | Role | What It Does |
| --- | --- | --- |
| `http://localhost/organizer` *(or `http://localhost:5173/organizer` in Vite dev mode)* | **Organizer** | Organizer Studio — KPI dashboard, analytics rings, event management (`Your Events`), create/edit/publish events, sold-ticket & check-in rosters, **Users & Staff** CRUD, and **Settings** (custom categories, profile, password). |
| `http://localhost/staff` | **Door Staff** | Gate Scanner Portal — lists **only** events assigned to the logged-in staff member, opens the camera QR scanner (with **Scan QR Photo** and manual code fallback), and shows instant **ADMIT** / **REFUSED** results. |
| `http://localhost/tickets` | **Attendee** | My Tickets — lists all tickets the signed-in attendee has purchased or claimed (Free Pass), with status (`VALID` / `USED`) and click-through to individual digital QR-code passes. |

*(Use `http://localhost/...` when running the Docker Compose stack via Nginx. Use `http://localhost:5173/...` only when running the optional Vite dev server with `npm run dev`.)*

To stop and remove containers (or reset the database volume completely):

```bash
docker-compose down        # stop containers, preserve PostgreSQL data
docker-compose down -v     # stop containers and wipe database volume
```

### Local Frontend Development (Optional)
Vite is preconfigured (`vite --host`) to bind to your LAN IP and proxy `/api`, `/media`, and `/admin` to `http://localhost:8000`:

```bash
cd frontend
npm install
npm run dev
```

### Testing on a Mobile Phone (LAN HTTPS & Camera QR Scanning)
Browser camera access (`getUserMedia`) requires a secure origin (`https://` or `localhost`):

1. Add your machine's LAN IP (for example `192.168.1.19`) to `.env`:
   ```env
   DJANGO_ALLOWED_HOSTS=localhost,127.0.0.1,backend,192.168.1.19
   DJANGO_CSRF_TRUSTED_ORIGINS=http://localhost,https://localhost,http://127.0.0.1,https://127.0.0.1,http://192.168.1.19,https://192.168.1.19,http://localhost:5173,http://192.168.1.19:5173
   TLS_SAN_IPS=127.0.0.1,192.168.1.19
   ```
2. Restart the stack (`docker-compose up --build -d`) and open `https://<YOUR_LAN_IP>` on your phone (accepting the self-signed dev certificate warning once).
3. Alternatively, over USB debugging on Android, run `adb reverse tcp:80 tcp:80` and open `http://localhost` directly on the phone with zero certificate prompts.

---

## 9. Migration Instructions

Database migrations run automatically inside `backend/entrypoint.sh` when the `backend` container boots. To run or inspect migrations manually:

```bash
docker-compose exec backend python manage.py migrate
docker-compose exec backend python manage.py showmigrations
```

---

## 10. Sample Data Instructions

Run the idempotent development seed command:

```bash
docker-compose exec backend python manage.py seed_demo
```

Safety rules:
- Safe to execute multiple times without duplicating users, events, orders, or tickets.
- Refuses to execute if `DJANGO_ENVIRONMENT=production` or `DJANGO_DEBUG=False`.
- Never invoked automatically by Docker entrypoints or migrations.

---

## 11. Demo Credentials

Available after running `python manage.py seed_demo` (development environment only):

| Role | Email | Phone | Password |
| --- | --- | --- | --- |
| **Organizer 1** | `organizer1@gatepass.et` | `+251911000101` | `GatePassDemo2026!` |
| **Organizer 2** | `organizer2@gatepass.et` | `+251911000102` | `GatePassDemo2026!` |
| **Attendee 1** | `attendee1@gatepass.et` | `+251911000201` | `GatePassDemo2026!` |
| **Attendee 2** | `attendee2@gatepass.et` | `+251911000202` | `GatePassDemo2026!` |
| **Door Staff 1** | `staff1@gatepass.et` | `+251911000301` | `GatePassDemo2026!` |
| **Door Staff 2** | `staff2@gatepass.et` | `+251911000302` | `GatePassDemo2026!` |

---

## 12. API Documentation

Base URL: `/api/v1/`

All responses use JSON. Session cookies (`sessionid` + `csrftoken`) are used for authentication; state-changing requests (`POST`, `PATCH`, `DELETE`) require the `X-CSRFToken` header.

### Health & Authentication
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health/` | Public | Check API & PostgreSQL status |
| `GET` | `/api/v1/auth/csrf/` | Public | Set `csrftoken` cookie |
| `POST` | `/api/v1/auth/register/` | Public | Register `ATTENDEE` account & start session |
| `POST` | `/api/v1/auth/login/` | Public | Log in by email or phone number & start session |
| `POST` | `/api/v1/auth/phone-checkout/` | Public | Quick attendee onboarding by Ethiopian phone number (`+251`) |
| `POST` | `/api/v1/auth/set-password/` | Authenticated | Set a password for phone-onboarded attendees |
| `POST` | `/api/v1/auth/logout/` | Authenticated | End current session |
| `GET` / `PATCH` | `/api/v1/auth/me/` | Authenticated | Get or update active user profile (`full_name`, `phone_number`) |
| `POST` | `/api/v1/auth/change-password/` | Authenticated | Change password while preserving session |

### Public Events
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/events/` | Public | List `PUBLISHED` events (`q`, `category`, `city`, `featured`, `upcoming`, `ordering`, `page`) |
| `GET` | `/api/v1/events/categories/` | Public | List all configured event categories |
| `GET` | `/api/v1/events/{id}/` | Public | Retrieve single `PUBLISHED` event & live availability |

### Organizer
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/organizer/overview/` | `ORGANIZER` | Aggregate KPI summary across owned events |
| `GET` | `/api/v1/organizer/sales/` | `ORGANIZER` | Unified Online & Door Box Office sales ledger (`channel`, `status`, `event_id`, `q`) |
| `GET` / `POST` | `/api/v1/organizer/categories/` | `ORGANIZER` | List or create custom event categories |
| `DELETE` | `/api/v1/organizer/categories/{id}/` | `ORGANIZER` | Delete an unused event category (`409` if in use) |
| `GET` / `POST` | `/api/v1/organizer/users/` | `ORGANIZER` | List users by `role`/`status`/`q` or create user (sends welcome email with `/login` link) |
| `GET` / `PATCH` / `DELETE` | `/api/v1/organizer/users/{id}/` | `ORGANIZER` | Retrieve, edit, or delete user (`409` if protected records exist; self-actions blocked) |
| `POST` | `/api/v1/organizer/users/{id}/toggle-status/` | `ORGANIZER` | Suspend or reactivate a user account |
| `GET` | `/api/v1/organizer/events/` | `ORGANIZER` | List owned events |
| `POST` | `/api/v1/organizer/events/` | `ORGANIZER` | Create event (`DRAFT` or `PUBLISHED`, optional `venue_map_url`) |
| `GET` | `/api/v1/organizer/events/{id}/` | Owner | Retrieve owned event details |
| `PATCH` | `/api/v1/organizer/events/{id}/` | Owner | Edit event (blocks capacity below sold + active holds) |
| `POST` | `/api/v1/organizer/events/{id}/publish/` | Owner | Publish draft event |
| `GET` | `/api/v1/organizer/events/{id}/statistics/` | Owner | Sales, revenue, check-in counts, and recent logs |
| `GET` | `/api/v1/organizer/events/{id}/tickets/` | Owner | Paginated sold tickets & attendee check-in status (`status`, `q`) |
| `GET` / `POST` | `/api/v1/organizer/events/{id}/staff/` | Owner | List or assign `DOOR_STAFF` to event |
| `DELETE` | `/api/v1/organizer/events/{id}/staff/{staff_id}/` | Owner | Remove door staff assignment |
| `GET` | `/api/v1/organizer/door-staff/` | `ORGANIZER` | Directory of active door staff users |

### Attendee
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/v1/orders/` | `ATTENDEE` | Reserve tickets for 5 minutes (requires `idempotency_key`) |
| `GET` | `/api/v1/orders/` | `ATTENDEE` | List authenticated attendee's orders |
| `GET` | `/api/v1/orders/{id}/` | Order Owner | Retrieve order & countdown timestamp |
| `POST` | `/api/v1/orders/{id}/pay/` | Order Owner | Simulate payment (`{"outcome": "SUCCEED"}` or `"FAIL"`) |
| `GET` | `/api/v1/tickets/` | `ATTENDEE` | List authenticated attendee's issued tickets |
| `GET` | `/api/v1/tickets/{id}/` | Ticket Owner | Retrieve digital ticket & QR payload |

### Door Staff
| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/staff/events/` | `DOOR_STAFF` | List events assigned to the authenticated staff member |
| `GET` | `/api/v1/staff/events/{id}/logs/` | Assigned Staff | Recent check-in audit logs for assigned event |
| `POST` | `/api/v1/staff/events/{id}/sell/` | Assigned Staff | Walk-up box-office ticket sale (capacity-locked, emails QR pass) |
| `POST` | `/api/v1/staff/check-in/` | `DOOR_STAFF` | Atomic single-use check-in (`{"event_id": 1, "code": "GP-..."}`) |

### Example Requests & Responses

**1. Reserve Tickets (`POST /api/v1/orders/`)**
```json
// Request
{
  "event_id": 1,
  "quantity": 2,
  "idempotency_key": "8f2a9c40-6e8b-4a8e-91c2-3b7d1a5e4f11"
}

// Response (201 Created)
{
  "id": 14,
  "quantity": 2,
  "total_amount": "1500.00",
  "payment_status": "PENDING",
  "effective_status": "PENDING",
  "is_expired": false,
  "expires_at": "2026-12-24T17:05:00+03:00",
  "tickets": []
}
```

**2. Simulated Payment (`POST /api/v1/orders/14/pay/`)**
```json
// Request
{ "outcome": "SUCCEED" }

// Response (200 OK)
{
  "succeeded": true,
  "payment_status": "SUCCESS",
  "detail": "Payment confirmed. Your QR-code tickets are ready.",
  "order": {
    "id": 14,
    "payment_status": "SUCCESS",
    "tickets": [
      { "id": 21, "code": "GP-7K9M-3P4X", "status": "VALID" },
      { "id": 22, "code": "GP-9R4T-2W8N", "status": "VALID" }
    ]
  }
}
```

**3. Door Check-In (`POST /api/v1/staff/check-in/`)**
```json
// Request
{ "event_id": 1, "code": "GP-7K9M-3P4X" }

// Response (200 OK - First Scan)
{
  "admitted": true,
  "result": "ADMIT",
  "reason": "",
  "message": "Ticket verified. Admit attendee.",
  "ticket_code": "GP-7K9M-3P4X",
  "event_id": 1,
  "event_title": "Addis Ababa Tech & Cloud Summit 2026",
  "attendee_name": "Meron Tadesse",
  "checked_in_at": "2026-12-24T17:02:11+03:00"
}

// Response (200 OK - Duplicate Scan)
{
  "admitted": false,
  "result": "REFUSED",
  "reason": "ALREADY_USED",
  "message": "Already checked in. This ticket has already been used.",
  "submitted_code": "GP-7K9M-3P4X",
  "previous_used_at": "2026-12-24T17:02:11+03:00"
}
```

---

## 13. Test Commands

All backend tests run directly against **PostgreSQL** inside the containerized test database (never SQLite):

```bash
# Run the full backend unit, API, permission, and PostgreSQL concurrency test suite
docker-compose exec -T backend python manage.py test --verbosity=2

# Run frontend TypeScript strict type-checking and production bundle verification
cd frontend && npm run typecheck && npm run build
```

---

## 14. Ticket Reservation Logic

1. When an attendee initiates checkout, `create_reservation()` opens an atomic database transaction and locks the target `Event` row via `select_for_update()`.
2. It enforces idempotency by looking up `(attendee, idempotency_key)`. Re-submissions with matching `event_id` and `quantity` return the original order cleanly; mismatched reuse raises `409 Conflict` (`IDEMPOTENCY_CONFLICT`).
3. It checks `event.status == PUBLISHED` and `event.ends_at > now`.
4. Live capacity is computed on the server:
   $$\text{Available Tickets} = \text{Event.quantity} - \text{Issued Tickets} - \text{Unexpired Pending Reservations}$$
   where unexpired pending reservations satisfy `payment_status = 'PENDING'` and `expires_at > now`.
5. If `requested_quantity <= available_tickets`, a `PENDING` order is created with `total_amount = ticket_price * quantity` (database-sourced `Decimal`) and `expires_at = now + 5 minutes`.

---

## 15. Concurrency Protection

- **Reservation Locking:** `Event.objects.select_for_update()` serializes competing buyers targeting the same event in PostgreSQL so two concurrent requests for the final seat cannot read the same stale availability count.
- **Consistent Lock Ordering:** `process_simulated_payment()` resolves `event_id` first and locks **`Event` before `Order`**—matching `create_reservation()` and `update_event()`. Consistent lock acquisition order prevents cross-transaction deadlocks between concurrent payments, new reservations, and organizer capacity updates.
- **Capacity Downsize Guard:** `update_event()` locks the `Event` row and refuses reducing `quantity` below `tickets_sold + active_reserved`.
- **Verified with `TransactionTestCase`:** Multi-threaded `ThreadPoolExecutor` tests with separate PostgreSQL connections (`connections.close_all()`) and `threading.Barrier` synchronization verify that 10 concurrent buyers competing for 5 tickets yield exactly 5 reservations and 5 rejections, and 5 concurrent payment calls on one order issue tickets exactly once.

---

## 16. Single-Use Ticket Enforcement

- **Code Generation:** Each ticket code is generated via Python's `secrets.choice()` over an unambiguous uppercase alphabet (`23456789ABCDEFGHJKMNPQRSTUVWXYZ`, avoiding `0/O/1/I/L` lookalikes) formatted as `GP-XXXX-XXXX`, backed by a unique database constraint and retry handling.
- **Atomic Conditional Update:** `process_check_in()` verifies the staff member's `DOOR_STAFF` role and `EventStaff` assignment, then executes:
  ```python
  Ticket.objects.filter(
      code=normalized_code,
      event_id=event.id,
      status=Ticket.Status.VALID,
  ).update(status=Ticket.Status.USED, used_at=now, used_by_id=staff.id)
  ```
- PostgreSQL executes this single conditional `UPDATE` atomically with row-level write locking. Only one concurrent scan can match `status='VALID'` and receive `updated_rows == 1`.
- If `updated_rows == 0`, the service inspects the code to return the precise refusal reason (`UNKNOWN_CODE`, `WRONG_EVENT`, or `ALREADY_USED` with `previous_used_at`), and logs every outcome in `CheckInLog`.

---

## 17. Role-Based Authorization

- **Registration Isolation:** `POST /api/v1/auth/register/` explicitly restricts registration to `ATTENDEE` and rejects any payload attempting to pass `ORGANIZER`, `DOOR_STAFF`, or other roles. Privileged roles are provisioned only via Django admin or controlled commands.
- **Independent Endpoint Checks:** Every endpoint enforces DRF permissions (`IsOrganizer`, `IsAttendee`, `IsDoorStaff`) plus object-level permissions (`IsEventOrganizer`, `IsAttendeeOwner`) and filtered querysets (`Event.objects.filter(organizer=request.user)`, `Order.objects.filter(attendee=request.user)`, `Ticket.objects.filter(attendee=request.user)`, `Event.objects.filter(staff_assignments__user=request.user)`).
- **401 vs 403 Separation:** `GatePassSessionAuthentication` defines `authenticate_header` so unauthenticated requests receive `401 Unauthorized` while authenticated cross-role or cross-owner attempts receive `403 Forbidden`.

---

## 18. Main Architectural Decisions & Reasons

| Decision | Rationale |
| --- | --- |
| **Same-origin Nginx reverse proxy** | Serves React and proxies `/api/` under one origin, eliminating CORS complexity and making Django `HttpOnly` session cookies and CSRF tokens work reliably. |
| **Service layer (`services.py`)** | Keeps row locking, capacity arithmetic, payment state transitions, and atomic check-ins testable independent of DRF views. |
| **Server-evaluated expiration** | Computing `expires_at > now` inside SQL avoids introducing Redis/Celery workers just to expire 5-minute holds. |
| **Atomic conditional `UPDATE` at gate** | Avoids read-then-write races on check-in without requiring heavy multi-row locks; returns `rowcount == 1` directly from PostgreSQL. |
| **Vite / React / TanStack Query / Zod** | Gives strict compile-time TypeScript contracts, cached server state synchronization, and client-side form validation aligned with DRF validation. |

---

## 19. Known Limitations

- **Simulated Payments Only:** Checkout currently offers simulated `SUCCEED` and `FAIL` buttons instead of a live PSP (e.g., Telebirr, Chapa, CBE Birr).
- **Camera Scanning Protocol Requirement:** Browser WebRTC `getUserMedia` camera access requires `https://` or `http://localhost` (standard browser security restriction); manual ticket code entry works in all environments.
- **Email Delivery Configuration:** SMTP email delivery is implemented for QR ticket passes and managed-user welcome emails, falling back to Django's console backend until `EMAIL_HOST_PASSWORD` is configured in `.env`. SMS delivery is not yet implemented.
- **Single-Region Deployment:** Configured as a single Docker Compose stack without horizontal autoscaling or external object storage (S3/GCS) for uploaded event cover images.

---

## 20. Unfinished / Out-of-Scope Features

The following enterprise features were intentionally excluded to keep the assessment deliverable focused, secure, and maintainable:
- Live Ethiopian payment gateway webhooks (Chapa / Telebirr) and automated refunds.
- Multi-tier ticket categories (VIP / Early Bird / General Admission) per event.
- Multi-organization / team RBAC workspaces.
- Offline encrypted check-in sync for venues without internet connectivity.
- Automated SMS ticket delivery and background async email queues (email currently sends synchronously via Django's configured backend).

---

## Production Roadmap A: One Week (Launch Readiness)

Prioritized tasks to take the current implementation safely into live production within 7 days:

1. **HTTPS & TLS Termination (Day 1 — Critical):** Configure Nginx/Cloudflare TLS certificates, enable `DJANGO_SECURE_COOKIES=True`, HSTS headers, and `SECURE_SSL_REDIRECT` so session cookies and QR payloads cannot be intercepted in transit.
2. **Production Secrets & Security Hardening (Day 1–2):** Inject strong `DJANGO_SECRET_KEY`, database credentials, and restricted `ALLOWED_HOSTS`/`CSRF_TRUSTED_ORIGINS` via secret manager; disable Django admin or restrict it by VPN/IP allowlist.
3. **Automated PostgreSQL Backups & Point-in-Time Recovery (Day 2):** Schedule encrypted daily `pg_dump` backups + WAL archiving to off-host object storage so financial and ticket records are recoverable.
4. **Rate Limiting & Brute-Force Protection (Day 3):** Enforce Nginx + Django rate limits on `/auth/login/`, `/auth/register/`, `/orders/`, and `/staff/check-in/` to mitigate credential stuffing and reservation hoarding bots.
5. **Structured Logging & Error Reporting (Day 4):** Integrate Sentry for backend/frontend exception tracking and centralized JSON request/check-in logging for rapid incident triage during live events.
6. **Persistent Media Storage & CDN (Day 5):** Move `Event.cover_image` uploads from local Docker volume to S3-compatible object storage with image size/MIME validation.
7. **Deployment Validation & Smoke Automation (Day 5–6):** Add CI/CD pipeline running migrations, `check --deploy`, PostgreSQL tests, and Playwright E2E smoke checks before container rollout.
8. **Load & Concurrency Benchmarking (Day 6):** Run k6/Locust flash-sale simulations against PostgreSQL connection limits (`CONN_MAX_AGE` / PgBouncer) to tune Gunicorn worker counts.
9. **Accessibility & Mobile Device Audit (Day 7):** Run Lighthouse/axe checks, keyboard navigation verification, and physical mobile camera QR scan tests under low-light venue conditions.

---

## Production Roadmap B: Three Months (Enterprise Scale)

Prioritized capabilities for a 12-week enterprise evolution:

1. **Real Payment Gateway Integration & Webhooks (Weeks 1–3):** Integrate Chapa, Telebirr, and bank cards with signed webhook verification, idempotent callback handling, and pending-order reconciliation jobs.
2. **Refunds, Cancellations & Financial Reconciliation (Weeks 3–4):** Support partial/full refunds, event cancellation workflows, organizer payout ledgers, and immutable accounting entries.
3. **Email & SMS Ticket Notifications (Weeks 4–5):** Asynchronous transactional delivery of order receipts, QR passes (PDF/Apple/Google Wallet), and event reminders via worker queues.
4. **Fraud Prevention & Dynamic QR Signing (Weeks 6–7):** Sign QR payloads with HMAC/Ed25519 or rotating TOTP tokens, device fingerprinting, and per-account purchase velocity limits to stop screenshot reselling.
5. **Offline-Resilient Gate Check-In (Weeks 7–9):** Progressive Web App (PWA) caching signed ticket manifest snapshots in IndexedDB with conflict resolution when venue Wi-Fi drops.
6. **Multi-Organization Workspaces & Fine-Grained Permissions (Weeks 9–10):** Support organization accounts with team roles (Admin, Finance, Event Manager, Gate Supervisor).
7. **Comprehensive Immutable Audit Trails (Week 10):** Append-only audit logging across pricing edits, capacity changes, staff assignments, and manual ticket overrides.
8. **Advanced Organizer Analytics & Export (Week 11):** Cohort sales curves, hourly gate throughput charts, conversion funnels, and CSV/PDF settlement exports.
9. **High Availability & Horizontal Scaling (Week 12):** Managed primary/replica PostgreSQL with PgBouncer, stateless multi-replica Django containers behind a load balancer, read-replica routing for public catalog queries, and zero-downtime blue/green deployments.
