# MutiaraLink

Notices, road closures and tracked feedback for the Penang LRT Mutiara Line (CMT322 Part B).
Node.js, Express and PostgreSQL. All notices, closures and reports are made-up sample data.

This version puts the backend behind the redesigned pages (blue bar, PT Sans, photo home page).
The static prototype in the folder above is not used by the app and can still be opened on its own.
Ticket numbers are random (for example `MUT-7K3QF9`), so nobody can guess other people's reports.

## Run it on your computer
Needs Node.js 20 or newer. No database to install.

    npm install
    npm start

Open http://localhost:3000. The first start creates sample data and prints the sample
accounts in the terminal. **Note the passwords down: they are shown once.**
To choose your own, copy `.env.example` to `.env` and set `SEED_PASSWORD` before the first start.

| Account | Role |
| --- | --- |
| admin@mutiaralink.test | Admin |
| team@mutiaralink.test | Construction project team |
| agency@mutiaralink.test | Government agency (read only) |
| resident@mutiaralink.test | Public user |

Lost the passwords or want fresh data? Stop the server, then run `npm run seed -- --reset`.
This deletes everything in the database first.

Run the automated tests with `npm test`.

## Folder
| Path | What it holds |
| --- | --- |
| `public/` | Pages anyone can open, CSS and browser JavaScript |
| `src/views/` | Pages that need a role (dashboard, users, my reports) |
| `src/routes/` | URL, rate limit, role check, validation |
| `src/controllers/` | Read the request, send the response |
| `src/services/` | Rules: statuses, tickets, exports |
| `src/repositories/` | SQL only, always parameterized |
| `src/middleware/` | Sessions, CSRF, roles, headers, uploads, errors |
| `src/validators/` | Input rules (zod) |
| `db/` | Schema and sample data |

## Security, and how to show it in the demo
| Control | Where | Demo |
| --- | --- | --- |
| argon2id password hashing | `utils/password.js` | Show `password_hash` in the Neon table view |
| Parameterized SQL | `repositories/` | Sign in with `' OR 1=1 --`: refused |
| Input validation | `validators/` | Publish a notice whose end date is before its start |
| CSRF token | `middleware/session.js` | `npm test`, "without the CSRF token" |
| XSS: text only, plus CSP | `public/js/api.js`, `middleware/security.js` | Report `<script>alert(1)</script>`: shown as text |
| Server sessions, HttpOnly cookie | `middleware/session.js` | Browser tools, Application, Cookies |
| 20 minute idle, 8 hour maximum | `config/index.js` | Explain the two settings |
| Rate limits | `middleware/security.js` | 11 wrong passwords: blocked |
| HTTPS redirect, HSTS, Secure cookie | production only | Open the `http://` address of the live site |

## Put it online (Render and Neon)
1. Create a Neon database and copy its connection string.
2. Fill the database from your computer: put `DATABASE_URL` and `SEED_PASSWORD` in `.env`, run `npm run seed`, then remove those two lines.
3. Push this folder to GitHub. In Render, create a web service from it (see `render.yaml` at the top of the repository) and set `DATABASE_URL`.
4. Open the site over `https://` and sign in.

Render's free service sleeps when idle, so open the site a few minutes before the demo.

## Credits
- `public/images/hero-komtar.jpg`: "Komtar LRT station site January 2025" by HundenvonPenang, CC BY-SA 4.0,
  https://commons.wikimedia.org/wiki/File:Komtar_LRT_station_site_January_2025.jpg (resized)
- `public/images/lrt-hoarding.jpg`: "LRT Mutiara Line (Under Construction)" by LEE 003, CC BY 4.0,
  https://commons.wikimedia.org/wiki/File:LRT_Mutiara_Line_(Under_Construction).jpg (resized)
- `public/fonts/`: PT Sans, SIL Open Font License (`public/fonts/PT-Sans-OFL.txt`)

The visual style takes its palette and layout cues from the MRT Corp public website.
MutiaraLink is a student project and is not connected to MRT Corp.
