# TodoPro — Plan · Organize · Achieve ✅

A premium, full-working task manager with a purple glass dashboard, live
statistics, smart filters, reminders and a unified light/dark theme. Built
with plain **HTML, CSS and JavaScript** — no build step, no frameworks,
works offline.

**Live demo:** https://todopro1.vercel.app

## Features

- **Dashboard** — animated greeting hero, real progress ring and stat cards
  (Total / Completed / Pending / This Week) with quick actions
- **My Tasks** — full task CRUD: add, edit, delete and complete tasks, each
  with priority (High / Medium / Low), due date & time, reminder toggle and
  category (Work / Personal / Study / Health / Other). Paginated at
  **5 tasks per page**
- **Search, filters & sorting** — instant search from the header, status
  pills (All / Pending / Completed / High Priority / Today) with live
  counts, and sorting by due date, priority, newest, oldest or title
- **Statistics** — glass-premium page with a success-rate ring, weekly
  activity chart, and category/priority breakdowns, all computed live from
  your real task data
- **Settings** — Light / Dark / System appearance (follows your device by
  default, never half light and half dark), notification, sound and
  auto-save toggles, plus real data export/import, clear-completed and
  reset
- **Help & Support** — getting-started steps, an FAQ with live search
  filtering, and keyboard shortcuts
- **Notifications** — bell panel with due-today and overdue alerts
- **Private by design** — no login, no account, no server. Tasks and
  settings are saved only in your own browser via `localStorage`; nobody
  else can see your tasks
- **Responsive** — centered top-header navigation on laptop/desktop, and on
  mobile a bottom navigation bar with a centre add button plus a
  left-opening hamburger menu
- **Keyboard shortcuts** — `N` new task, `/` search, `1–5` switch pages,
  `Esc` close panels

## Tech

| Layer | Choice |
| --- | --- |
| Markup | Semantic HTML5 (`index.html`) |
| Styling | Modern CSS — custom properties, gradients, glassmorphism, grid/flex, animations (`style.css`) |
| Logic | Vanilla JavaScript, no dependencies (`app.js`) |
| Storage | Browser `localStorage` |
| Hosting | Vercel — https://todopro1.vercel.app (any static host works) |

## Run locally

```bash
git clone https://github.com/ahtshamsaeed/TodoPro.git
cd TodoPro
# then either open index.html directly, or serve it:
python3 -m http.server 8000
# visit http://localhost:8000
```

No install or build step is required.

## Screenshots

![TodoPro dashboard](screenshots/final-laptop-dashboard.png)

![TodoPro My Tasks](screenshots/addbtn-laptop-light.png)

![TodoPro mobile](screenshots/addbtn-mobile-light.png)

---

Made by **Ahtesham Saeed** ·
[GitHub](https://github.com/ahtshamsaeed) ·
[LinkedIn](https://www.linkedin.com/in/ahtesham-saeed-b60240405)
