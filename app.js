/* TodoPro — full-working premium task manager
   Data: localStorage. Stats/chart: computed from real tasks. */
"use strict";

/* ---------------- Storage ---------------- */
const TASKS_KEY = "todopro.tasks.v1";
const SETTINGS_KEY = "todopro.settings.v1";
const CATEGORIES = ["Work", "Personal", "Study", "Health", "Other"];
const PRIORITIES = ["low", "medium", "high"];
const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function atTime(base, h, m = 0) { const d = new Date(base); d.setHours(h, m, 0, 0); return d.toISOString(); }
function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }

/* Demo tasks were removed (23 Dec, Shami's order): the app starts empty.
   One-time migration below removes only the exact old demo tasks from
   browsers that still have them saved; user-added tasks are never touched. */
const DEMO_MIGRATION_KEY = "todopro.demoRemoved.v1";
const DEMO_FINGERPRINTS = [
  { title: "Finish React todo app project", priority: "high", category: "Work", reminder: true },
  { title: "Study JavaScript basics", priority: "medium", category: "Study", reminder: false },
  { title: "Read Web Development docs", priority: "low", category: "Study", reminder: false },
  { title: "Workout at gym", priority: "high", category: "Health", reminder: true },
  { title: "Plan next week schedule", priority: "low", category: "Personal", reminder: false },
];
const isDemoTask = (t) => DEMO_FINGERPRINTS.some((d) =>
  t && t.title === d.title && t.priority === d.priority &&
  t.category === d.category && !!t.reminder === d.reminder);

function loadTasks() {
  let list = [];
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (raw) { const t = JSON.parse(raw); if (Array.isArray(t)) list = t; }
  } catch (e) { list = []; }
  try {
    if (!localStorage.getItem(DEMO_MIGRATION_KEY)) {
      const cleaned = list.filter((t) => !isDemoTask(t));
      if (cleaned.length !== list.length)
        localStorage.setItem(TASKS_KEY, JSON.stringify(cleaned));
      localStorage.setItem(DEMO_MIGRATION_KEY, "1");
      list = cleaned;
    }
  } catch (e) {}
  return list;
}
const THEME_MIGRATION_KEY = "todopro.themeSystem.v2";
function loadSettings() {
  const defaults = { appearance: "system", notifications: true, sound: true, autoSave: true };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const loaded = raw ? { ...defaults, ...JSON.parse(raw) } : { ...defaults };
    /* One-time migration (23 Dec): an old saved "dark"/"light" value was
       overriding the device theme, so a light phone/laptop still showed a
       dark web. Reset appearance to System once; choices made in Settings
       after this migration are saved and respected. */
    if (!localStorage.getItem(THEME_MIGRATION_KEY)) {
      loaded.appearance = "system";
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(loaded));
      localStorage.setItem(THEME_MIGRATION_KEY, "1");
    }
    if (!["light", "dark", "system"].includes(loaded.appearance)) loaded.appearance = "system";
    return loaded;
  } catch (e) {}
  return defaults;
}

let tasks = loadTasks();
let settings = loadSettings();
let currentView = "dashboard";
let editingId = null;
let formPriority = "medium";
const filters = { status: "all", priority: "all", category: "all", due: "any", search: "" };
let draftFilters = { ...filters };
let sortBy = "due";
/* Pagination: My Tasks per page 5 (Shami 23 Dec) */
const TASKS_PAGE_SIZE = 5;
let tasksPage = 1;
function paginate(list, page, size = TASKS_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(list.length / size));
  const p = Math.min(Math.max(1, page), totalPages);
  return { items: list.slice((p - 1) * size, p * size), page: p, totalPages };
}
function paginationHTML(target, page, totalPages) {
  if (totalPages <= 1) return "";
  let nums = "";
  for (let i = 1; i <= totalPages; i++)
    nums += `<button class="page-btn ${i === page ? "active" : ""}" data-paginate="${target}:${i}" aria-label="Page ${i}" ${i === page ? 'aria-current="page"' : ""}>${i}</button>`;
  return `<button class="page-btn nav" data-paginate="${target}:prev" ${page === 1 ? "disabled" : ""} aria-label="Previous page">‹ Prev</button>${nums}<button class="page-btn nav" data-paginate="${target}:next" ${page === totalPages ? "disabled" : ""} aria-label="Next page">Next ›</button>`;
}
function renderPagination(el, target, page, totalPages) {
  if (!el) return;
  el.innerHTML = paginationHTML(target, page, totalPages);
  el.hidden = totalPages <= 1;
}

function persistTasks() {
  if (!settings.autoSave) return;
  try { localStorage.setItem(TASKS_KEY, JSON.stringify(tasks)); } catch (e) {}
}
function persistSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) {}
}

/* ---------------- Dates ---------------- */
const pad = (n) => String(n).padStart(2, "0");
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayKey = () => dayKey(new Date());
function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function dueInfo(task) {
  if (!task.due) return { label: "No Date", cls: "" };
  const due = new Date(task.due);
  const diff = Math.round((startOfDay(due) - startOfDay(new Date())) / 86400000);
  const time = due.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (diff === 0) return { label: `Today, ${time}`, cls: task.completed ? "" : "today" };
  if (diff === 1) return { label: `Tomorrow, ${time}`, cls: "" };
  if (diff === -1) return { label: `Yesterday, ${time}`, cls: task.completed ? "" : "overdue" };
  const date = due.toLocaleDateString([], { month: "short", day: "numeric", year: due.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined });
  return { label: `${date}, ${time}`, cls: diff < 0 && !task.completed ? "overdue" : "" };
}
function isOverdue(t) { return !t.completed && t.due && new Date(t.due) < new Date(); }
function isDueToday(t) { return t.due && dayKey(new Date(t.due)) === todayKey(); }
function isThisWeek(t) {
  if (!t.due) return false;
  const now = startOfDay(new Date());
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const sunday = addDays(monday, 6); sunday.setHours(23, 59, 59, 999);
  const due = new Date(t.due);
  return due >= monday && due <= sunday;
}

/* ---------------- Toast & sound ---------------- */
function toast(message, actionLabel, actionFn, type) {
  const wrap = $("#toastWrap");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = type === "error"
    ? `<span class="t-check" style="color:#fda4af">✕</span><span>${esc(message)}</span>`
    : `<span class="t-check">✓</span><span>${esc(message)}</span>`;
  if (actionLabel && actionFn) {
    const btn = document.createElement("button");
    btn.textContent = actionLabel;
    btn.className = "toast-action";
    btn.onclick = () => { actionFn(); dismiss(); };
    el.appendChild(btn);
  }
  wrap.appendChild(el);
  const dismiss = () => { el.classList.add("leaving"); setTimeout(() => el.remove(), 320); };
  setTimeout(dismiss, actionLabel ? 5200 : 3000);
}
function chime() {
  if (!settings.sound) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880].forEach((freq, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.type = "sine";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.11 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.11 + 0.28);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.11); o.stop(ctx.currentTime + i * 0.11 + 0.3);
    });
  } catch (e) {}
}

/* ---------------- Filtering / sorting ---------------- */
function matchesDueFilter(t, due) {
  switch (due) {
    case "today": return isDueToday(t);
    case "tomorrow": return t.due && dayKey(new Date(t.due)) === dayKey(addDays(new Date(), 1));
    case "week": return isThisWeek(t);
    case "overdue": return isOverdue(t);
    case "nodate": return !t.due;
    default: return true;
  }
}
function visibleTasks() {
  const q = filters.search.trim().toLowerCase();
  let list = tasks.filter((t) => {
    if (filters.status === "pending" && t.completed) return false;
    if (filters.status === "completed" && !t.completed) return false;
    if (filters.status === "high" && t.priority !== "high") return false;
    if (filters.status === "today" && !isDueToday(t)) return false;
    if (filters.priority !== "all" && t.priority !== filters.priority) return false;
    if (filters.category !== "all" && t.category !== filters.category) return false;
    if (!matchesDueFilter(t, filters.due)) return false;
    if (q && !(t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))) return false;
    return true;
  });
  const byDue = (a, b) => (a.due ? new Date(a.due) : Infinity) - (b.due ? new Date(b.due) : Infinity);
  switch (sortBy) {
    case "priority": list.sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || byDue(a, b)); break;
    case "newest": list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)); break;
    case "oldest": list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); break;
    case "title": list.sort((a, b) => a.title.localeCompare(b.title)); break;
    default: list.sort((a, b) => (a.completed - b.completed) || byDue(a, b));
  }
  return list;
}
function counts() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.completed).length;
  return {
    total, completed, pending: total - completed,
    high: tasks.filter((t) => t.priority === "high").length,
    week: tasks.filter(isThisWeek).length,
    pct: total ? Math.round((completed / total) * 100) : 0,
  };
}

/* ---------------- Rendering ---------------- */
function statCardsHTML(c) {
  return `
    <button class="stat-card" data-stat-nav="tasks" style="--wave:rgba(139,92,246,.4)">
      <span class="stat-ico violet">✓</span>
      <span><span class="stat-num">${c.total}</span><div class="stat-label">Total Tasks</div></span>
    </button>
    <button class="stat-card" data-stat-nav="completed" style="--wave:rgba(34,197,94,.35)">
      <span class="stat-ico green">✓</span>
      <span><span class="stat-num">${c.completed}</span><div class="stat-label">Completed <span class="stat-sub">(${c.pct}%)</span></div></span>
    </button>
    <button class="stat-card" data-stat-nav="pending" style="--wave:rgba(245,158,11,.35)">
      <span class="stat-ico amber">◷</span>
      <span><span class="stat-num">${c.pending}</span><div class="stat-label">Pending</div></span>
    </button>
    <button class="stat-card" data-stat-nav="week" style="--wave:rgba(59,130,246,.35)">
      <span class="stat-ico blue">▦</span>
      <span><span class="stat-num">${c.week}</span><div class="stat-label">This Week</div></span>
    </button>`;
}

function taskRowHTML(t) {
  const due = dueInfo(t);
  const overdue = isOverdue(t);
  const remind = t.reminder && !t.completed ? `<span class="meta-chip remind" title="Reminder on">⏰ Reminder</span>` : "";
  const over = overdue ? `<span class="meta-chip overdue-chip">⚠ Overdue</span>` : "";
  return `
  <li class="task-row prio-${t.priority} ${t.completed ? "done" : ""} ${overdue ? "is-overdue" : ""}" data-id="${t.id}">
    <button class="checkbox" data-action="toggle" aria-label="${t.completed ? "Mark pending" : "Mark complete"}: ${esc(t.title)}">${t.completed ? "✓" : ""}</button>
    <button class="task-main" data-action="edit" title="Edit task">
      <div class="task-title">${esc(t.title)}</div>
      <div class="task-meta"><span class="meta-chip cat">${esc(t.category)}</span>${remind}${over}</div>
    </button>
    <span class="priority-pill ${t.priority}"><i></i>${t.priority[0].toUpperCase() + t.priority.slice(1)}</span>
    <span class="due-label ${due.cls}">📅 ${due.label}</span>
    <span class="row-actions">
      <button class="row-btn edit" data-action="edit" aria-label="Edit ${esc(t.title)}" title="Edit">✎</button>
      <button class="row-btn del" data-action="delete" aria-label="Delete ${esc(t.title)}" title="Delete">🗑</button>
    </span>
  </li>`;
}

function renderPills() {
  const c = counts();
  const defs = [
    ["all", "All", c.total], ["pending", "Pending", c.pending],
    ["completed", "Completed", c.completed], ["high", "High Priority", c.high],
    ["today", "Today", tasks.filter(isDueToday).length],
  ];
  const html = defs.map(([key, label, n]) =>
    `<button class="pill ${filters.status === key ? "active" : ""}" data-status-pill="${key}">${label} <span class="pill-count">${n}</span></button>`).join("");
  $("#statusPills").innerHTML = html;
}

function renderActiveFilters() {
  const chips = [];
  if (filters.priority !== "all") chips.push(["priority", `Priority: ${filters.priority}`]);
  if (filters.category !== "all") chips.push(["category", `Category: ${filters.category}`]);
  if (filters.due !== "any") chips.push(["due", `Due: ${filters.due}`]);
  if (filters.search.trim()) chips.push(["search", `Search: “${filters.search.trim()}”`]);
  const box = $("#activeFilters");
  box.hidden = chips.length === 0;
  box.innerHTML = chips.length
    ? `<span>Active:</span>` + chips.map(([k, label]) => `<span class="chip">${esc(label)}<button data-clear-chip="${k}" aria-label="Clear ${k} filter">✕</button></span>`).join("")
    : "";
  $("#filterDot").hidden = !(filters.priority !== "all" || filters.category !== "all" || filters.due !== "any");
}

function renderTasks() {
  const list = visibleTasks();
  const pg = paginate(list, tasksPage, TASKS_PAGE_SIZE); tasksPage = pg.page;
  $("#taskList").innerHTML = pg.items.map(taskRowHTML).join("");
  renderPagination($("#tasksPagination"), "tasks", pg.page, pg.totalPages);
  $("#taskEmpty").hidden = list.length > 0;
  if (list.length === 0) {
    const trulyEmpty = tasks.length === 0;
    $("#taskEmptyTitle").textContent = trulyEmpty ? "No tasks yet" : "No tasks found";
    $("#taskEmptyText").textContent = trulyEmpty
      ? "Your list is empty. Add your first task with the + Add New Task button above."
      : "Try a different search or filter, or add a new task with the button above.";
  }
  const c = counts();
  $("#navTaskCount").textContent = c.pending;
  const mmCount = $("#mobileNavTaskCount"); if (mmCount) mmCount.textContent = c.pending;
  $("#tasksPageSub").textContent = `${c.pending} pending · ${c.completed} completed · ${c.total} total`;
  const ring = $("#tasksRing");
  if (ring) {
    ring.style.background = `conic-gradient(var(--violet-2) 0 ${c.pct}%, var(--violet-soft) ${c.pct}% 100%)`;
    $("#tasksRingPct").textContent = c.pct + "%";
    $("#tasksProgressBar").style.width = c.pct + "%";
    $("#tasksSummaryLine").textContent = c.total
      ? `${c.completed} of ${c.total} tasks completed${c.pending ? ` · ${c.pending} still to do` : " · all done, great work!"}`
      : "No tasks yet — add your first task to get started.";
    const todayN = tasks.filter((t) => !t.completed && isDueToday(t)).length;
    const overN = tasks.filter(isOverdue).length;
    const highN = tasks.filter((t) => !t.completed && t.priority === "high").length;
    $("#tasksSummaryChips").innerHTML =
      `<span class="ov-chip">◷ ${c.pending} pending</span>` +
      `<span class="ov-chip done-chip">✓ ${c.completed} completed</span>` +
      `<span class="ov-chip">▤ ${c.total} total</span>` +
      `<span class="ov-chip">📅 ${todayN} due today</span>` +
      (highN ? `<span class="ov-chip">● ${highN} high priority</span>` : "") +
      (overN ? `<span class="ov-chip warn">⚠ ${overN} overdue</span>` : "");
  }
  renderPills();
  renderActiveFilters();
}

function renderStats() {
  const c = counts();
  $("#statsGrid").innerHTML = statCardsHTML(c);
  renderOverview(c);
}
function renderOverview(c) {
  const ring = $("#overviewRing");
  if (!ring) return;
  const today = tasks.filter((t) => !t.completed && isDueToday(t)).length;
  const overdue = tasks.filter(isOverdue).length;
  const high = tasks.filter((t) => !t.completed && t.priority === "high").length;
  ring.style.background = `conic-gradient(var(--violet-2) 0 ${c.pct}%, var(--violet-soft) ${c.pct}% 100%)`;
  $("#overviewPct").textContent = c.pct + "%";
  $("#overviewBar").style.width = c.pct + "%";
  $("#overviewLine").textContent = c.total
    ? `${c.completed} of ${c.total} tasks completed · ${c.pending} still to do.`
    : "No tasks yet — add your first task to get started.";
  $("#overviewMotivation").textContent =
    c.total === 0 ? "Your next win starts with one small task. ✨" :
    c.pct === 100 ? "Everything done. Outstanding work! 🏆" :
    c.pct >= 75 ? "Almost there — finish strong! 🔥" :
    c.pct >= 40 ? "Great momentum, keep it rolling! 🚀" :
    c.pct > 0 ? "You've started — now build the streak! 💪" :
    "Small steps every day beat big plans someday. 🌱";
  $("#ovToday").textContent = `📅 ${today} due today`;
  const ov = $("#ovOverdue");
  ov.textContent = overdue ? `⚠ ${overdue} overdue` : "✓ Nothing overdue";
  ov.classList.toggle("warn", overdue > 0);
  $("#ovHigh").textContent = `🔴 ${high} high priority pending`;
}

function renderNotifications() {
  const alerts = tasks.filter((t) => !t.completed && (isOverdue(t) || isDueToday(t)))
    .sort((a, b) => new Date(a.due) - new Date(b.due));
  const badge = $("#bellBadge");
  badge.hidden = !settings.notifications || alerts.length === 0;
  badge.textContent = alerts.length;
  $("#bellList").innerHTML = !settings.notifications
    ? `<div class="bell-empty">Notifications are off in Settings.</div>`
    : alerts.length
      ? alerts.map((t) => `
        <button class="bell-item" data-edit-id="${t.id}">
          <span class="dot" style="background:${isOverdue(t) ? "var(--red)" : "var(--violet-2)"}"></span>
          <span><strong>${esc(t.title)}</strong><small>${isOverdue(t) ? "Overdue" : "Due today"} · ${dueInfo(t).label}</small></span>
        </button>`).join("")
      : `<div class="bell-empty">All clear — nothing due today. 🎉</div>`;
}

/* ---------------- Statistics ---------------- */
function renderStatistics() {
  const c = counts();
  const highPending = tasks.filter((t) => !t.completed && t.priority === "high").length;
  const ring = $("#statsRing");
  if (!ring) return;
  ring.style.background = `conic-gradient(var(--violet-2) 0 ${c.pct}%, var(--violet-soft) ${c.pct}% 100%)`;
  $("#statsRingPct").textContent = c.pct + "%";
  $("#statsRingLine").textContent = c.total
    ? `${c.completed} of ${c.total} tasks completed`
    : "No tasks yet — add your first task.";
  const overdue = tasks.filter(isOverdue).length;
  const dueToday = tasks.filter((t) => !t.completed && isDueToday(t)).length;
  $("#statsRingSub").textContent = c.total
    ? `${dueToday} due today${overdue ? ` · ${overdue} overdue` : " · nothing overdue"}`
    : "Your success rate will appear here.";
  const card = (ico, cls, num, label, nav) => `
    <button class="stat-card" data-stat-nav="${nav}">
      <span class="stat-ico ${cls}">${ico}</span>
      <span><span class="stat-num">${num}</span><div class="stat-label">${label}</div></span>
    </button>`;
  $("#statsCards").innerHTML =
    card("✓", "violet", c.total, "Total Tasks", "tasks") +
    card("✓", "green", c.completed, "Completed", "completed") +
    card("◷", "amber", c.pending, "Pending", "pending") +
    card("!", "red", highPending, "High Priority", "high");

  /* This week Mon-Sun: due vs completed, real data */
  const now = startOfDay(new Date());
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    const k = dayKey(d);
    return {
      label: d.toLocaleDateString([], { weekday: "short" }),
      isToday: k === todayKey(),
      due: tasks.filter((t) => t.due && dayKey(new Date(t.due)) === k).length,
      done: tasks.filter((t) => t.completedAt && dayKey(new Date(t.completedAt)) === k).length,
    };
  });
  const max = Math.max(1, ...days.map((d) => Math.max(d.due, d.done)));
  const W = 720, H = 190, padX = 34, padTop = 26, padBot = 14;
  const px = (i) => padX + (i * (W - padX * 2)) / 6;
  const py = (v) => H - padBot - (v / max) * (H - padTop - padBot);
  const smooth = (vals) => {
    const pts = vals.map((v, i) => [px(i), py(v)]);
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(6, i + 2)];
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  };
  const doneLine = smooth(days.map((d) => d.done));
  const dueLine = smooth(days.map((d) => d.due));
  const area = `${doneLine} L ${px(6)} ${H - padBot} L ${px(0)} ${H - padBot} Z`;
  $("#weekChart").innerHTML = `
    <svg class="week-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly activity chart">
      <defs>
        <linearGradient id="weekFill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#8b5cf6" stop-opacity=".55"/>
          <stop offset="100%" stop-color="#22d3ee" stop-opacity=".18"/>
        </linearGradient>
        <linearGradient id="weekStroke" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#06b6d4"/>
        </linearGradient>
      </defs>
      ${[0.25, 0.5, 0.75, 1].map((f) => `<line x1="${padX}" x2="${W - padX}" y1="${py(max * f)}" y2="${py(max * f)}" class="week-grid"/>`).join("")}
      <path d="${area}" fill="url(#weekFill)"/>
      <path d="${dueLine}" fill="none" stroke="#a78bfa" stroke-width="2.5" stroke-dasharray="6 6" stroke-linecap="round"/>
      <path d="${doneLine}" fill="none" stroke="url(#weekStroke)" stroke-width="3.5" stroke-linecap="round"/>
      ${days.map((d, i) => `
        <circle cx="${px(i)}" cy="${py(d.done)}" r="${d.isToday ? 6 : 4.5}" class="week-dot ${d.isToday ? "today" : ""}">
          <title>${d.label}: ${d.done} completed, ${d.due} due</title></circle>
        ${d.done ? `<text x="${px(i)}" y="${py(d.done) - 12}" class="week-val">${d.done}</text>` : ""}`).join("")}
    </svg>
    <div class="week-labels">${days.map((d) => `<span class="${d.isToday ? "today" : ""}">${d.label}</span>`).join("")}</div>`;

  const bar = (label, n, color) => `
    <div class="bar-row"><span>${label}</span>
      <span class="bar-track"><span class="bar-fill" style="display:block;width:${c.total ? (n / c.total) * 100 : 0}%;background:${color}"></span></span>
      <span class="bar-num">${n}</span></div>`;
  const catColors = ["#7c3aed", "#ec4899", "#2563eb", "#16a34a", "#d97706"];
  $("#categoryBars").innerHTML = CATEGORIES.map((cat, i) =>
    bar(cat, tasks.filter((t) => t.category === cat).length, catColors[i])).join("");

  const pri = ["high", "medium", "low"].map((k) => ({
    k, n: tasks.filter((t) => t.priority === k).length,
    color: { high: "#e11d48", medium: "#f59e0b", low: "#22c55e" }[k],
    label: k[0].toUpperCase() + k.slice(1),
  }));
  let acc = 0;
  const segs = pri.map((x) => {
    const from = c.total ? (acc / c.total) * 100 : 0;
    acc += x.n;
    const to = c.total ? (acc / c.total) * 100 : 0;
    return `${x.color} ${from}% ${to}%`;
  });
  $("#priorityDonut").style.background = c.total
    ? `conic-gradient(${segs.join(", ")})` : "var(--violet-soft)";
  $("#priorityDonutTotal").textContent = c.total;
  $("#priorityLegend").innerHTML = pri.map((x) =>
    `<div class="legend-row"><i style="background:${x.color}"></i>${x.label}<strong>${x.n}</strong><span>${c.total ? Math.round((x.n / c.total) * 100) : 0}%</span></div>`).join("");

  /* Insight from real data */
  const pendingByCat = CATEGORIES.map((cat) => ({
    cat, n: tasks.filter((t) => !t.completed && t.category === cat).length,
  })).sort((a, b) => b.n - a.n);
  const top = pendingByCat[0];
  if (!c.total) {
    $("#statsInsight").textContent = "No tasks yet.";
    $("#statsInsightSub").textContent = "Add your first task from the Dashboard and your insights will build from real data.";
  } else if (c.pending === 0) {
    $("#statsInsight").textContent = "Everything is done. Outstanding! 🏆";
    $("#statsInsightSub").textContent = `All ${c.total} tasks are completed.`;
  } else if (overdue) {
    $("#statsInsight").textContent = `${overdue} task${overdue === 1 ? " is" : "s are"} overdue.`;
    $("#statsInsightSub").textContent = "Clear the oldest one first to get back on track.";
  } else if (top && top.n) {
    $("#statsInsight").textContent = `Most pending work is in ${top.cat} (${top.n} task${top.n === 1 ? "" : "s"}).`;
    $("#statsInsightSub").textContent = dueToday
      ? `${dueToday} task${dueToday === 1 ? " is" : "s are"} due today.`
      : "Nothing due today — a good day to get ahead.";
  }
}

/* Har page ka alag heading right side (Shami final faisla 23 Dec) */
function renderHeadingExtras() {
  const c = counts();
  const t = $("#headTasks");
  if (t) t.innerHTML =
    `<div class="head-progress">
       <span class="head-ring" style="background:conic-gradient(var(--violet-2) 0 ${c.pct}%, var(--violet-soft) ${c.pct}% 100%)"><i>${c.pct}%</i></span>
       <span class="head-progress-text"><strong>${c.completed} of ${c.total} done</strong><small>${c.pending} pending</small></span>
     </div>`;
  const s = $("#headStats");
  if (s) s.innerHTML =
    `<div class="head-success"><strong>Success ${c.pct}%</strong>
       <span class="head-success-bar"><i style="width:${c.pct}%"></i></span>
     </div>`;
  $$("[data-head-theme]").forEach((b) =>
    b.classList.toggle("active", b.dataset.headTheme === settings.appearance));
}
function renderAll() {
  renderHeadingExtras();
  renderDataSummary();
  renderStats();
  renderTasks();
  renderNotifications();
  renderStatistics();
}

/* ---------------- Theme / settings ---------------- */
function effectiveTheme() {
  if (settings.appearance === "system")
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return settings.appearance;
}
function applyTheme() {
  const theme = effectiveTheme();
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  $$("#appearanceGrid .appearance-card").forEach((b) =>
    b.classList.toggle("active", b.dataset.appearance === settings.appearance));
  $$("[data-head-theme]").forEach((b) =>
    b.classList.toggle("active", b.dataset.headTheme === settings.appearance));
}
function renderSettings() {
  const set = (id, val) => $(id).setAttribute("aria-checked", String(val));
  set("#setNotifications", settings.notifications);
  set("#setSound", settings.sound);
  set("#setAutoSave", settings.autoSave);
  applyTheme();
  renderHeadingExtras();
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => {
  if (settings.appearance === "system") applyTheme();
});

/* ---------------- Navigation ---------------- */
function showView(view) {
  currentView = view;
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $$(".bottom-nav button[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $$(".mobile-menu-item").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (view === "statistics") renderStatistics();
}

/* Mobile 3-lines hamburger menu */
function openMobileMenu() {
  const menu = $("#mobileMenu"), overlay = $("#mobileMenuOverlay");
  if (!menu) return;
  overlay.hidden = false; menu.hidden = false;
  requestAnimationFrame(() => menu.classList.add("open"));
  $("#hamburgerBtn")?.setAttribute("aria-expanded", "true");
}
function closeMobileMenu() {
  const menu = $("#mobileMenu"), overlay = $("#mobileMenuOverlay");
  if (!menu || menu.hidden) return;
  menu.classList.remove("open");
  $("#hamburgerBtn")?.setAttribute("aria-expanded", "false");
  setTimeout(() => { menu.hidden = true; overlay.hidden = true; }, 280);
}
$("#hamburgerBtn")?.addEventListener("click", openMobileMenu);
$("#mobileMenuClose")?.addEventListener("click", closeMobileMenu);
$("#mobileMenuOverlay")?.addEventListener("click", closeMobileMenu);

/* ---------------- Task modal ---------------- */
function setFormPriority(p) {
  formPriority = p;
  $$("#fPriority .seg").forEach((b) => b.classList.toggle("active", b.dataset.priority === p));
}
function toLocalInput(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function openTaskModal(task = null, presetDue = null) {
  editingId = task ? task.id : null;
  $("#taskModalTitle").textContent = task ? "Edit Task" : "Add New Task";
  $("#taskModalSub").textContent = task ? "Update the details and save your changes." : "Plan it, then get it done.";
  $("#taskSubmitBtn").textContent = task ? "Update Task" : "Add Task";
  $("#fTitle").value = task ? task.title : "";
  $("#titleError").hidden = true;
  setFormPriority(task ? task.priority : "medium");
  $("#fDue").value = task?.due ? toLocalInput(task.due) : presetDue ? toLocalInput(presetDue) : "";
  $("#fReminder").setAttribute("aria-checked", String(task ? !!task.reminder : false));
  $("#fCategory").value = task ? task.category : "Work";
  $("#taskModalScrim").hidden = false;
  setTimeout(() => $("#fTitle").focus(), 60);
}
function closeTaskModal() { $("#taskModalScrim").hidden = true; editingId = null; }

$("#taskForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#fTitle").value.trim();
  if (!title) {
    $("#titleError").hidden = false;
    $("#fTitle").classList.remove("shake"); void $("#fTitle").offsetWidth;
    $("#fTitle").classList.add("shake"); $("#fTitle").focus();
    return;
  }
  const dueVal = $("#fDue").value;
  const data = {
    title, priority: formPriority, category: $("#fCategory").value,
    due: dueVal ? new Date(dueVal).toISOString() : null,
    reminder: $("#fReminder").getAttribute("aria-checked") === "true",
  };
  if (editingId) {
    const t = tasks.find((x) => x.id === editingId);
    if (t) Object.assign(t, data);
    toast("Task updated");
  } else {
    tasks.unshift({ id: uid(), ...data, completed: false, createdAt: new Date().toISOString(), completedAt: null });
    toast("Task added");
  }
  persistTasks();
  closeTaskModal();
  renderAll();
});

/* ---------------- Info / confirm modal ---------------- */
let infoOkHandler = null;
function openInfo(title, html, okLabel = "OK", onOk = null, cancelLabel = "Close") {
  $("#infoTitle").textContent = title;
  $("#infoText").innerHTML = html;
  $("#infoOkBtn").textContent = okLabel;
  $("#infoCancelBtn").textContent = cancelLabel;
  infoOkHandler = onOk;
  $("#infoModalScrim").hidden = false;
}
function closeInfo() { $("#infoModalScrim").hidden = true; infoOkHandler = null; }
$("#infoOkBtn").addEventListener("click", () => { const fn = infoOkHandler; closeInfo(); fn?.(); });

/* ---------------- Filters modal ---------------- */
function renderDraftFilters() {
  const pillGroup = (el, options, current, attr) => {
    el.innerHTML = options.map(([val, label]) =>
      `<button type="button" class="pill ${current === val ? "active" : ""}" data-${attr}="${val}">${label}</button>`).join("");
  };
  pillGroup($("#filterPriority"), [["all", "All"], ["high", "🔴 High"], ["medium", "🟠 Medium"], ["low", "🟢 Low"]], draftFilters.priority, "draft-priority");
  pillGroup($("#filterCategory"), [["all", "All"], ...CATEGORIES.map((c) => [c, c])], draftFilters.category, "draft-category");
  pillGroup($("#filterStatus"), [["all", "All"], ["pending", "Pending"], ["completed", "✓ Completed"], ["high", "High Priority"]], draftFilters.status, "draft-status");
  $("#filterDue").value = draftFilters.due;
}
function openFilters() { draftFilters = { ...filters }; renderDraftFilters(); $("#filterModalScrim").hidden = false; }

/* ---------------- Global click handling ---------------- */
document.addEventListener("click", (e) => {
  const nav = e.target.closest("[data-view]");
  if (nav) { showView(nav.dataset.view); closeMobileMenu(); return; }

  if (e.target.closest("[data-add-task]")) {
    if (currentView !== "tasks") showView("tasks");
    openTaskModal(null, null);
    return;
  }
  if (e.target.closest("[data-close-modal]")) { closeTaskModal(); return; }
  if (e.target.closest("[data-close-filter]")) { $("#filterModalScrim").hidden = true; return; }
  if (e.target.closest("[data-close-info]")) { closeInfo(); return; }

  const pag = e.target.closest("[data-paginate]");
  if (pag) {
    const [target, val] = pag.dataset.paginate.split(":");
    const move = (cur) => val === "prev" ? cur - 1 : val === "next" ? cur + 1 : Number(val);
    if (target === "tasks") { tasksPage = move(tasksPage); renderTasks(); }
    return;
  }

  const pill = e.target.closest("[data-status-pill]");
  if (pill) { filters.status = pill.dataset.statusPill; tasksPage = 1; renderTasks(); return; }

  const chip = e.target.closest("[data-clear-chip]");
  if (chip) {
    const k = chip.dataset.clearChip;
    if (k === "search") { filters.search = ""; $("#searchInput").value = ""; const h=$("#searchInputHeader"); if(h) h.value=""; }
    else if (k === "due") filters.due = "any";
    else filters[k] = "all";
    tasksPage = 1; renderAll(); return;
  }

  const statNav = e.target.closest("[data-stat-nav]");
  if (statNav) {
    const kind = statNav.dataset.statNav;
    if (kind === "week") { filters.due = "week"; filters.status = "all"; }
    else if (kind === "high") { filters.status = "high"; }
    else { filters.status = kind === "tasks" ? "all" : kind; }
    tasksPage = 1; showView("tasks"); renderAll(); return;
  }

  const editIdBtn = e.target.closest("[data-edit-id]");
  if (editIdBtn) {
    const t = tasks.find((x) => x.id === editIdBtn.dataset.editId);
    $("#bellDropdown").hidden = true;
    if (t) openTaskModal(t);
    return;
  }

  const rowBtn = e.target.closest(".task-row [data-action]");
  if (rowBtn) {
    const row = rowBtn.closest(".task-row");
    const t = tasks.find((x) => x.id === row.dataset.id);
    if (!t) return;
    const action = rowBtn.dataset.action;
    if (action === "toggle") {
      t.completed = !t.completed;
      t.completedAt = t.completed ? new Date().toISOString() : null;
      persistTasks(); renderAll();
      if (t.completed) { chime(); toast("Task completed. Well done! 🎉"); }
      else toast("Task moved back to pending");
    } else if (action === "edit") {
      openTaskModal(t);
    } else if (action === "delete") {
      const index = tasks.indexOf(t);
      tasks = tasks.filter((x) => x.id !== t.id);
      persistTasks(); renderAll();
      toast("Task deleted", "Undo", () => {
        tasks.splice(Math.min(index, tasks.length), 0, t);
        persistTasks(); renderAll();
      });
    }
    return;
  }

  const seg = e.target.closest("#fPriority .seg");
  if (seg) { setFormPriority(seg.dataset.priority); return; }

  const draft = e.target.closest("[data-draft-priority],[data-draft-category],[data-draft-status]");
  if (draft) {
    if (draft.dataset.draftPriority) draftFilters.priority = draft.dataset.draftPriority;
    if (draft.dataset.draftCategory) draftFilters.category = draft.dataset.draftCategory;
    if (draft.dataset.draftStatus) draftFilters.status = draft.dataset.draftStatus;
    renderDraftFilters(); return;
  }

  if (!e.target.closest(".bell-wrap")) $("#bellDropdown").hidden = true;
  if (!e.target.closest("#searchPanel") && !e.target.closest("#searchBtn")) closeSearch();
});

/* ---------------- Top header controls ---------------- */
$("#bellBtn").addEventListener("click", () => {
  renderNotifications();
  $("#bellDropdown").hidden = !$("#bellDropdown").hidden;
});
$("#bellClose").addEventListener("click", () => { $("#bellDropdown").hidden = true; });
$("#viewProgressBtn").addEventListener("click", () => showView("statistics"));
function openSearch() {
  /* Laptop: header search bar par focus. Mobile: overlay panel khule. */
  if (window.matchMedia("(min-width: 861px)").matches) {
    $("#searchInputHeader")?.focus();
    return;
  }
  $("#searchPanel").hidden = false;
  setTimeout(() => $("#searchInput").focus(), 30);
}
function closeSearch() { $("#searchPanel").hidden = true; }
$("#searchBtn").addEventListener("click", () => {
  if ($("#searchPanel").hidden) openSearch(); else closeSearch();
});
$("#searchClose").addEventListener("click", closeSearch);
function applySearch(value, source) {
  filters.search = value; tasksPage = 1;
  const panel = $("#searchInput"), header = $("#searchInputHeader");
  if (panel && source !== panel) panel.value = value;
  if (header && source !== header) header.value = value;
  if (currentView !== "tasks") showView("tasks");
  renderTasks();
}
[$("#searchInput"), $("#searchInputHeader")].forEach((input) => {
  if (!input) return;
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { closeSearch(); if (currentView !== "tasks") showView("tasks"); renderTasks(); }
    if (e.key === "Escape") { applySearch("", input); input.blur(); closeSearch(); }
  });
  input.addEventListener("input", (e) => applySearch(e.target.value, e.target));
});
$("#sortSelect").addEventListener("change", (e) => { sortBy = e.target.value; tasksPage = 1; renderTasks(); });

/* Filters */
$("#openFiltersBtn").addEventListener("click", openFilters);
$("#applyFiltersBtn").addEventListener("click", () => {
  Object.assign(filters, draftFilters, { due: $("#filterDue").value }); tasksPage = 1;
  $("#filterModalScrim").hidden = true;
  renderAll();
  toast("Filters applied");
});
$("#clearFiltersBtn").addEventListener("click", () => {
  draftFilters = { status: "all", priority: "all", category: "all", due: "any", search: filters.search };
  renderDraftFilters();
});

/* Reminder switch in form */
$("#fReminder").addEventListener("click", (e) => {
  const el = e.currentTarget;
  el.setAttribute("aria-checked", String(el.getAttribute("aria-checked") !== "true"));
});

/* Settings: left menu + right panel (Sample 2) */
$$("[data-settings-section]").forEach((b) =>
  b.addEventListener("click", () => {
    $$("[data-settings-section]").forEach((x) => x.classList.toggle("active", x === b));
    $$("[data-settings-panel]").forEach((p) => { p.hidden = p.dataset.settingsPanel !== b.dataset.settingsSection; });
  }));
/* Settings */
$$("#appearanceGrid .appearance-card").forEach((b) =>
  b.addEventListener("click", () => {
    settings.appearance = b.dataset.appearance;
    persistSettings(); renderSettings();
    toast(`Appearance: ${b.dataset.appearance}`);
  }));
/* Settings heading theme quick switch — Appearance cards se sync */
$$("[data-head-theme]").forEach((b) =>
  b.addEventListener("click", () => {
    settings.appearance = b.dataset.headTheme;
    persistSettings(); renderSettings();
    toast(`Appearance: ${b.dataset.headTheme}`);
  }));
function bindSwitch(id, key, onChange) {
  $(id).addEventListener("click", () => {
    settings[key] = !settings[key];
    persistSettings(); renderSettings(); renderNotifications();
    onChange?.(settings[key]);
  });
}
bindSwitch("#setNotifications", "notifications", (v) => toast(v ? "Notifications on" : "Notifications off"));
bindSwitch("#setSound", "sound", (v) => { toast(v ? "Sound effects on" : "Sound effects off"); if (v) chime(); });
bindSwitch("#setAutoSave", "autoSave", (v) => {
  if (v) { persistTasks(); toast("Auto save on — tasks saved"); }
  else toast("Auto save off — changes won't be stored");
});

$("#resetDataBtn")?.addEventListener("click", () =>
  openInfo("↺ Reset all data",
    `This deletes all current tasks and starts again with an empty list. This cannot be undone.`,
    "Yes, reset", () => {
      tasks = [];
      Object.assign(filters, { status: "all", priority: "all", category: "all", due: "any", search: "" });
      $("#searchInput").value = ""; const hh=$("#searchInputHeader"); if(hh) hh.value="";
      persistTasks(); renderAll();
      toast("Data reset — task list is empty");
    }, "Cancel"));

/* Settings: data summary, export / import / clear completed */
function renderDataSummary() {
  const el = $("#dataSummary");
  if (!el) return;
  const c = counts();
  el.textContent = `${c.total} task${c.total === 1 ? "" : "s"} saved in this browser · ${c.completed} completed · ${c.pending} pending.`;
}
$("#exportBtn")?.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ app: "TodoPro", version: 1, exportedAt: new Date().toISOString(), tasks }, null, 2)],
    { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "todopro-tasks.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast("Tasks exported ✓");
});
$("#importBtn")?.addEventListener("click", () => $("#importFile").click());
$("#importFile")?.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.tasks;
    if (!Array.isArray(list)) throw new Error("bad file");
    const clean = list.filter((t) => t && typeof t.title === "string" && t.title.trim()).map((t) => ({
      id: typeof t.id === "string" && t.id ? t.id : uid(),
      title: t.title.trim().slice(0, 120),
      priority: PRIORITIES.includes(t.priority) ? t.priority : "medium",
      category: CATEGORIES.includes(t.category) ? t.category : "Other",
      due: t.due && !isNaN(new Date(t.due)) ? new Date(t.due).toISOString() : null,
      reminder: !!t.reminder,
      completed: !!t.completed,
      createdAt: t.createdAt && !isNaN(new Date(t.createdAt)) ? new Date(t.createdAt).toISOString() : new Date().toISOString(),
      completedAt: t.completedAt && !isNaN(new Date(t.completedAt)) ? new Date(t.completedAt).toISOString() : null,
    }));
    if (!clean.length) throw new Error("no tasks");
    openInfo("⬆ Import tasks",
      `Import <strong>${clean.length}</strong> task${clean.length === 1 ? "" : "s"} from this file? They will replace your current tasks.`,
      "Yes, import", () => {
        tasks = clean;
          persistTasks(); renderAll();
        toast(`Imported ${clean.length} tasks ✓`);
      }, "Cancel");
  } catch (err) {
    toast("That file could not be imported", null, null, "error");
  }
});
$("#clearCompletedBtn")?.addEventListener("click", () => {
  const n = tasks.filter((t) => t.completed).length;
  if (!n) { toast("No completed tasks to clear"); return; }
  openInfo("✓ Clear completed",
    `Remove <strong>${n}</strong> completed task${n === 1 ? "" : "s"}? This cannot be undone.`,
    "Yes, clear", () => {
      tasks = tasks.filter((t) => !t.completed);
      persistTasks(); renderAll();
      toast(`Cleared ${n} completed tasks`);
    }, "Cancel");
});

/* Help FAQ search: type karne par matching sawal hi dikhen */
$("#helpSearchInput")?.addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  let shown = 0;
  $$(".faq").forEach((item) => {
    const match = !q || item.textContent.toLowerCase().includes(q);
    item.hidden = !match;
    if (match) shown++;
  });
  const none = $("#faqNone");
  if (none) none.hidden = shown > 0;
});

/* Help FAQ */
$$(".faq-q").forEach((q) => q.addEventListener("click", () => {
  const a = q.nextElementSibling;
  const open = !a.hidden;
  $$(".faq-a").forEach((x) => (x.hidden = true));
  a.hidden = open;
}));

/* Modal scrim click to close */
[["#taskModalScrim", closeTaskModal],
 ["#filterModalScrim", () => ($("#filterModalScrim").hidden = true)],
 ["#infoModalScrim", closeInfo]].forEach(([sel, close]) => {
  $(sel).addEventListener("click", (e) => { if (e.target === $(sel)) close(); });
});

/* Keyboard shortcuts */
document.addEventListener("keydown", (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
  if (e.key === "Escape") {
    closeTaskModal(); closeInfo(); closeMobileMenu();
    $("#filterModalScrim").hidden = true;
    $("#bellDropdown").hidden = true;
    closeSearch();
    return;
  }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  const views = ["dashboard", "tasks", "statistics", "settings", "help"];
  if (e.key.toLowerCase() === "n") { e.preventDefault(); if (currentView !== "tasks") showView("tasks"); openTaskModal(); }
  else if (e.key === "/") { e.preventDefault(); openSearch(); }
  else if (/^[1-5]$/.test(e.key)) showView(views[Number(e.key) - 1]);
});


/* ---------------- Footer: newsletter & filters ---------------- */
(function footerWire() {
  const form = $("#newsletterForm");
  if (form) {
    const input = $("#newsletterEmail");
    const note = $("#newsletterNote");
    const saved = localStorage.getItem("todopro_newsletter_email");
    if (saved && note) { note.textContent = `Subscribed as ${saved}`; note.classList.add("ok"); }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const email = (input.value || "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        toast("Please enter a valid email address", null, null, "error");
        input.focus();
        return;
      }
      localStorage.setItem("todopro_newsletter_email", email);
      input.value = "";
      if (note) { note.textContent = `Subscribed as ${email}`; note.classList.add("ok"); }
      toast("Subscribed! Welcome to TodoPro 🎉");
    });
  }
  const ff = $("#footerFiltersBtn");
  if (ff) ff.addEventListener("click", () => { showView("tasks"); openFilters(); });
})();

/* ---------------- Init ---------------- */
(function init() {
  const h = new Date().getHours();
  $("#greeting").textContent = h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
  const hd = $("#heroDate");
  if (hd) hd.textContent = new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase();
  const fy = $("#footerYear"); if (fy) fy.textContent = new Date().getFullYear();
  renderSettings();
  renderAll();
})();
