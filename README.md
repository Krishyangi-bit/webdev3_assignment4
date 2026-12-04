# Secure Connect & Communication Platform

Web Dev III, Lab 4. A Node.js/Express application with signup and login, JWT access and
refresh tokens, protected routes, role-based access control, a secure Notes API, real-time
chat over Socket.IO and event-driven features built on Node's `EventEmitter`.

No authentication boilerplate or starter kit is used. Runtime dependencies are only
`express`, `jsonwebtoken`, `bcrypt`, `dotenv` and `socket.io`.

## Running it

Requires Node.js 18 or newer.

```bash
npm install
cp .env.example .env      # then set two different, long random JWT secrets
npm start                 # or: npm run dev  (restarts on file changes)
```

Open http://localhost:5000. The **first account created becomes the admin**; every later
account is a regular user.

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Project structure

```
server.js                   HTTP server + Socket.IO bootstrap
src/
  config/env.js             dotenv loading, validation, typed config
  db/store.js               JSON-file document database (data/db.json)
  models/                   userModel (bcrypt), noteModel
  services/tokenService.js  access/refresh JWTs, rotation, revocation
  middleware/
    authenticate.js         protected routes (Bearer header or cookie)
    authorize.js            RBAC: authorize('admin')
    errorHandler.js         404 + JSON error responses
  controllers/              auth, notes, admin
  routes/                   /api/auth, /api/notes, /api/admin
  events/
    appEvents.js            EventEmitter event bus + event names
    listeners.js            console audit log, activity history, chat log
  sockets/
    index.js                socket JWT auth, rooms, event bus -> socket bridge
    chat.js                 chat rooms, messages, typing, presence
  utils/                    validation, cookies, HttpError
public/                     frontend (plain HTML/CSS/JS modules)
api.http                    ready-made API requests
```

## Topics covered

| Topic | Where |
| --- | --- |
| Environment variables, configuration management, dotenv | `.env.example`, `src/config/env.js`: loaded once, required keys validated at start-up, secrets never committed |
| Authentication | `POST /api/auth/signup`, `POST /api/auth/login` in `authController.js` |
| Authorization concepts | `authenticate.js` (who are you?) vs `authorize.js` and note ownership checks (what may you do?) |
| Password hashing (bcrypt) | `userModel.js`: `bcrypt.hash` on signup, `bcrypt.compare` on login, constant-time path for unknown emails |
| JWT | `tokenService.js`: signed with separate secrets, expiry, verified on every request |
| Access tokens and refresh tokens | 15 min access token; 7 day refresh token in an httpOnly cookie, stored hashed, **rotated on every use**, and reuse of an old token revokes all of the user's sessions |
| Protected routes | `router.use(authenticate)` on `/api/notes` and `/api/admin`; missing token → `403 {"message":"No token provided"}` |
| RBAC | `authorize(ROLES.ADMIN)` on `/api/admin/*`; admin-only `staff` chat room; admins may open any note |
| EventEmitter | `appEvents.js`: controllers publish `user:*`, `note:*`, `chat:*` events; independent listeners log, persist and push them |
| WebSockets / Socket.IO | `src/sockets/`: JWT checked during the handshake, rooms, history, typing indicator, online list |
| Full-stack integration | The frontend uses the REST API and the socket together: notes sync live across tabs, admins see a live activity feed, a role change updates the other user's UI immediately |

## REST API

All bodies are JSON. Protected endpoints accept `Authorization: Bearer <accessToken>`
or the `token` cookie set at login.

### Auth: `/api/auth`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/signup` | none | `{ username, email, password }` → `201 { message, id, username, email }` |
| POST | `/login` | none | `{ email, password }` → `{ accessToken, user }`, sets `token` and `refreshToken` cookies |
| POST | `/refresh` | refresh cookie | Rotates the refresh token and returns a new `accessToken` |
| POST | `/logout` | refresh cookie | Revokes this session and clears cookies |
| POST | `/logout-all` | access token | Revokes every session of the user |
| GET | `/me` | access token | Current user |

### Notes: `/api/notes` (protected)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | The current user's notes, newest first |
| POST | `/` | `{ title, content }` → `201` note |
| GET | `/:id` | One note (owner or admin) |
| PUT | `/:id` | Update `title` and/or `content` |
| DELETE | `/:id` | Delete |

Note shape: `{ _id, title, content, owner, createdAt, updatedAt }`. Other users' notes
return `404` so their existence is not revealed.

### Admin: `/api/admin` (admin role only)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/stats` | User and note counts |
| GET | `/users` | All users with note counts |
| PATCH | `/users/:id/role` | `{ role: "user" \| "admin" }` |
| DELETE | `/users/:id` | Deletes the user, their notes and sessions |
| GET | `/activity?limit=50` | Recent events recorded by the EventEmitter listeners |

### Status codes

`400` invalid input · `401` bad credentials or expired/invalid token · `403` no token or
insufficient role · `404` not found · `409` email/username taken.

## Socket.IO events

Connect with `io({ auth: { token: accessToken } })` (the browser cookie also works).

| Direction | Event | Payload |
| --- | --- | --- |
| server → client | `rooms` | rooms this user may join |
| client → server | `room:join` | `room`, ack `{ ok, history }` |
| client → server | `chat:message` | `text`, ack `{ ok }` |
| client → server | `chat:typing` | `true` / `false` |
| server → client | `chat:message` | `{ id, room, user, text, at }` |
| server → client | `chat:system`, `chat:typing`, `room:users` | join/leave notices, typing, online list |
| server → client | `notes:changed` | pushed to the note owner's sockets |
| server → client | `activity` | pushed to admins for every app event |
| server → client | `session:changed` | role changed or account deleted; client re-authenticates |

Server console while chatting:

```
[server] listening on http://localhost:5000
User connected: sK92_xT31Qp (Aditi)
sK92_xT31Qp joined room general
[general] Aditi: Hey team, backend is ready
[event] note:created     Aditi created note "My First Note"
```

## Database

The PDF allows "MongoDB / any preferred database". To run with no external services, the
app uses a small document store (`src/db/store.js`) that keeps collections in memory and
writes them atomically to `data/db.json`. Ids are 24-character hex strings like MongoDB
ObjectIds. Delete `data/db.json` to reset all data.
