/* Potsis Lab: supervisor's site. Reads the lab data repo (or demo data) and renders it. */
(function () {
  "use strict";
  const { GitHubSource, DemoSource, safeStore } = window.LabSource;
  const CFG_KEY = "potsislab:config";
  const REFRESH_MS = 60000;

  const STATE = {
    working: { label: "Working", tone: "active", icon: "play" },
    analyzing: { label: "Analyzing", tone: "active", icon: "chart" },
    reading: { label: "Reading", tone: "active", icon: "book" },
    waiting_jobs: { label: "Waiting on jobs", tone: "", icon: "clock" },
    idle: { label: "Idle", tone: "", icon: "pause" },
    needs_you: { label: "Needs you", tone: "warning", icon: "alert" },
    target_reached: { label: "Target reached", tone: "good", icon: "check" },
  };
  const ALERTS = {
    needs_login: { label: "Needs login", tone: "critical" },
    usage_limit: { label: "Usage limit", tone: "serious" },
    error: { label: "Cycle failed", tone: "critical" },
    budget: { label: "Daily budget used", tone: "warning" },
    fallback: { label: "Model fallback", tone: "warning" },
    offline: { label: "Runner offline", tone: "critical" },
  };
  const KIND = {
    progress: { label: "Progress", tone: "active", icon: "chart" },
    idea: { label: "Idea", tone: "active", icon: "bulb" },
    direction: { label: "Direction?", tone: "warning", icon: "compass" },
    request: { label: "Request", tone: "", icon: "inbox" },
    needs_you: { label: "Needs you", tone: "warning", icon: "alert" },
    target_reached: { label: "Target reached", tone: "good", icon: "check" },
  };
  const COLORS = ["var(--s-inflow)", "var(--s-loads)", "var(--s-benchmarks)", "var(--s-rom)", "var(--s-cfi)", "var(--s-jimi)", "var(--s-grants)"];
  const ICON = {
    play: '<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>',
    chart: '<path d="M2.5 13.5h11M4.5 11V7.5M8 11V4M11.5 11V6" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round"/>',
    book: '<path d="M2.5 3.5h4a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 0-1.5-1.5h-4zM13.5 3.5h-4A1.5 1.5 0 0 0 8 5v8a1.5 1.5 0 0 1 1.5-1.5h4z" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>',
    clock: '<circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M8 5v3.2l2 1.3" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
    pause: '<path d="M5.5 4v8M10.5 4v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    alert: '<path d="M8 2.2l6 10.8H2z" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linejoin="round"/><path d="M8 6.5v3M8 11.3v.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    check: '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M5.3 8.2l1.8 1.8 3.6-3.8" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    inbox: '<path d="M2.5 9.5l1.6-5.5h7.8l1.6 5.5v3h-11zM2.5 9.5h3.2l.8 1.5h3l.8-1.5h3.2" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>',
    compass: '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" fill="none"/><path d="M10.6 5.4L9 9 5.4 10.6 7 7z" stroke="currentColor" stroke-width="1.3" fill="none" stroke-linejoin="round"/>',
    bulb: '<path d="M8 1.8a4.2 4.2 0 0 0-2.5 7.6c.5.4.8 1 .8 1.6v.5h3.4V11c0-.6.3-1.2.8-1.6A4.2 4.2 0 0 0 8 1.8zM6.4 13.4h3.2M6.9 15h2.2" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    x: '<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    file: '<path d="M4 2.5h5l3 3v8H4z M9 2.5v3h3" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linejoin="round"/>',
    clip: '<path d="M10.5 5.5l-4.3 4.3a1.3 1.3 0 0 0 1.8 1.8l4.6-4.6a2.6 2.6 0 0 0-3.7-3.7L4.3 8a3.9 3.9 0 0 0 5.5 5.5l3.4-3.4" stroke="currentColor" stroke-width="1.4" fill="none" stroke-linecap="round"/>',
  };

  let source = null;
  let model = null;
  let lastSha = "";
  let loading = false;
  let pendingRender = false;
  const view = { page: "overview", sub: {}, open: {} };
  const main = document.getElementById("main");

  // ------------------------------------------------------------ DOM helpers
  function h(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === "class") n.className = v;
        else if (k === "style") n.style.cssText = v;
        else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      n.appendChild(typeof kid === "string" || typeof kid === "number" ? document.createTextNode(String(kid)) : kid);
    }
    return n;
  }
  function icon(name, size) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 16 16");
    s.setAttribute("width", size || 14);
    s.setAttribute("height", size || 14);
    s.setAttribute("aria-hidden", "true");
    s.innerHTML = ICON[name] || "";
    return s;
  }
  function pill(tone, iconName, label) {
    return h("span", { class: "pill " + (tone || "") }, iconName ? icon(iconName, 13) : null, label);
  }
  function who(sid) {
    const s = studentInfo(sid);
    return h("span", { class: "who" }, h("i", { style: "background:" + colorOf(sid) }), s ? s.name : sid);
  }
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ------------------------------------------------------------ time
  function parseDate(s) {
    if (!s) return null;
    const d = new Date(s);
    return isNaN(d) ? null : d;
  }
  function rel(s) {
    const d = parseDate(s);
    if (!d) return "never";
    const sec = (Date.now() - d.getTime()) / 1000;
    const a = Math.abs(sec);
    const txt = a < 60 ? "now" : a < 3600 ? Math.round(a / 60) + " min" : a < 86400 ? Math.round(a / 3600) + " h" : Math.round(a / 86400) + " d";
    if (txt === "now") return "just now";
    return sec >= 0 ? txt + " ago" : "in " + txt;
  }
  function when(s) {
    const d = parseDate(s);
    return d ? d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  }
  function dayKey(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function lastDays(n) {
    const out = [];
    const t = new Date();
    for (let i = n - 1; i >= 0; i--) out.push(new Date(t.getFullYear(), t.getMonth(), t.getDate() - i));
    return out;
  }
  const fmtInt = (v) => Math.round(v).toLocaleString();
  const fmtK = (v) => (v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? Math.round(v / 1e3) + "k" : String(Math.round(v)));
  const fmtH = (v) => (v >= 100 ? Math.round(v).toLocaleString() : v.toFixed(1));

  // ------------------------------------------------------------ markdown
  function parseMd(txt) {
    const meta = {};
    let body = txt || "";
    if (body.startsWith("---\n")) {
      const end = body.indexOf("\n---", 4);
      if (end !== -1) {
        for (const line of body.slice(4, end).split("\n")) {
          const i = line.indexOf(":");
          if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
        }
        body = body.slice(end + 4).replace(/^\n+/, "");
      }
    }
    return { meta, body };
  }

  if (window.DOMPurify) {
    window.DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName === "IMG") {
        const s = node.getAttribute("src") || "";
        node.removeAttribute("src");
        if (s) node.setAttribute("data-src", s);
        node.setAttribute("loading", "lazy");
      }
      if (node.tagName === "A") {
        const href = node.getAttribute("href") || "";
        if (/^https:\/\//i.test(href)) {
          node.setAttribute("target", "_blank");
          node.setAttribute("rel", "noopener noreferrer");
        } else {
          node.removeAttribute("href");
          if (href && !/^[a-z]+:/i.test(href) && !href.startsWith("#")) node.setAttribute("data-file", href);
        }
      }
    });
  }

  function resolvePath(base, rel) {
    const parts = (base + rel).split("/");
    const out = [];
    for (const p of parts) {
      if (p === "..") out.pop();
      else if (p !== "." && p !== "") out.push(p);
    }
    return out.join("/");
  }

  function renderMd(text, baseDir) {
    const div = h("div", { class: "md" });
    const maths = [];
    const keep = (m) => { maths.push(m); return "@@M" + (maths.length - 1) + "@@"; };
    let src = (text || "").replace(/\$\$[\s\S]+?\$\$/g, keep)
      .replace(/(^|[^\\$\w])(\$[^\s$](?:[^$\n]*?[^\s$])?\$)(?![\w$])/g, (m, pre, inner) => pre + keep(inner));
    let html = window.marked ? window.marked.parse(src, { gfm: true, breaks: false }) : "<p>" + escapeHtml(src).replace(/\n/g, "<br>") + "</p>";
    html = html.replace(/@@M(\d+)@@/g, (m, i) => escapeHtml(maths[+i]));
    if (window.DOMPurify) {
      div.appendChild(window.DOMPurify.sanitize(html, {
        RETURN_DOM_FRAGMENT: true,
        FORBID_TAGS: ["form", "input", "button", "select", "textarea", "option", "style", "iframe", "object", "embed"],
        FORBID_ATTR: ["style", "class", "id"],
      }));
    } else {
      div.textContent = text || "";
    }
    div.querySelectorAll("img[data-src]").forEach((img) => {
      const s = img.getAttribute("data-src");
      if (/^(https?:|data:|blob:)/i.test(s) || !baseDir) return;
      const path = resolvePath(baseDir, s);
      source.blobURL(path).then((u) => { if (u) img.src = u; }).catch(() => {});
      img.addEventListener("click", () => openLightbox(path, img.getAttribute("alt") || s));
    });
    div.querySelectorAll("a[data-file]").forEach((a) => {
      const path = resolvePath(baseDir || "", a.getAttribute("data-file"));
      a.setAttribute("role", "link");
      a.setAttribute("tabindex", "0");
      a.style.cursor = "pointer";
      a.style.textDecoration = "underline";
      a.addEventListener("click", () => openFile(path));
    });
    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(div, {
          delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }],
          throwOnError: false,
        });
      } catch (e) { /* leave the TeX source visible */ }
    }
    return div;
  }

  // ------------------------------------------------------------ files
  async function openFile(path) {
    if (/\.html?$/i.test(path)) {
      // Show HTML (e.g. interactive plots) in a new tab inside a sandboxed frame: its scripts run, but it gets
      // its own origin and cannot read this site's storage (the GitHub token). The tab is opened before any
      // await so that pop-up blockers accept it.
      const name = path.split("/").pop();
      const w = window.open("", "_blank");
      if (!w) { toast("Allow pop-ups for this site to open HTML files."); return; }
      w.document.title = name;
      w.document.body.style.margin = "0";
      w.document.body.textContent = "Loading " + name + "...";
      try {
        const html = await source.text(path);
        const fr = w.document.createElement("iframe");
        fr.setAttribute("sandbox", "allow-scripts allow-popups allow-downloads");
        fr.style.cssText = "border:0;width:100vw;height:100vh;display:block";
        fr.srcdoc = html;
        w.document.body.textContent = "";
        w.document.body.appendChild(fr);
      } catch (e) {
        w.document.body.textContent = "Could not open " + name + ": " + e.message;
      }
      return;
    }
    try {
      const url = await source.blobURL(path);
      if (!url) return;
      if (/\.(png|jpe?g|gif|webp|svg)$/i.test(path)) return openLightbox(path, path.split("/").pop());
      const name = path.split("/").pop();
      // Browsers show these in a tab; anything else (Word, ...) is downloaded under its own name.
      const a = /\.(pdf|txt|md|csv|json)$/i.test(path)
        ? h("a", { href: url, target: "_blank", rel: "noopener" })
        : h("a", { href: url, download: name });
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {
      toast("Could not open the file: " + e.message);
    }
  }
  async function openLightbox(path, caption) {
    const dlg = document.getElementById("lightbox");
    const img = document.getElementById("lb-img");
    img.removeAttribute("src");
    document.getElementById("lb-cap").textContent = caption || "";
    const openBtn = document.getElementById("lb-open");
    openBtn.onclick = async () => {
      const u = await source.blobURL(path);
      const a = h("a", { href: u, target: "_blank", rel: "noopener" });
      document.body.appendChild(a); a.click(); a.remove();
    };
    if (!dlg.open) dlg.showModal();
    try { img.src = await source.blobURL(path); } catch (e) { toast(e.message); }
  }

  function fileList(baseDir, names, skip) {
    const wrap = h("div", { class: "files" });
    for (const name of names) {
      if (skip && skip.has(name)) continue;
      const path = baseDir + name;
      if (/\.(png|jpe?g|gif|webp|svg)$/i.test(name)) {
        const img = h("img", { alt: name, loading: "lazy" });
        source.blobURL(path).then((u) => { if (u) img.src = u; }).catch(() => {});
        wrap.appendChild(h("button", { class: "thumb", type: "button", onclick: () => openLightbox(path, name) }, img, h("span", null, name)));
      } else {
        wrap.appendChild(h("button", { class: "file-chip", type: "button", onclick: () => openFile(path) }, icon("file", 15), name));
      }
    }
    return wrap.childElementCount ? wrap : null;
  }

  // ------------------------------------------------------------ model
  async function pmap(items, fn, limit = 6) {
    const out = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
    }));
    return out;
  }
  async function readJSON(path, fallback) {
    const t = await source.text(path);
    if (t === null) return fallback;
    try { return JSON.parse(t); } catch (e) { return fallback; }
  }
  async function readJSONL(path) {
    const t = await source.text(path);
    if (!t) return [];
    return t.split("\n").filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);
  }

  async function loadAssistant() {
    const status = await readJSON("assistant/status.json", null);
    const paths = [...source.files.keys()].filter((p) => /^assistant\/thread\/[^/]+\.md$/.test(p)).sort().slice(-200);
    const messages = await pmap(paths, async (p) => {
      const { meta, body } = parseMd(await source.text(p));
      return { id: p.split("/").pop(), meta, body, files: (meta.files || "").split(",").map((s) => s.trim()).filter(Boolean) };
    });
    messages.sort((a, b) => (a.meta.date || a.id).localeCompare(b.meta.date || b.id));
    return { status, messages };
  }

  async function loadStudent(info) {
    const base = "students/" + info.id + "/";
    const [status, jobs, usage, notebook] = await Promise.all([
      readJSON(base + "status.json", {}), readJSON(base + "jobs.json", []),
      readJSONL(base + "usage.jsonl"), source.text(base + "notebook.md"),
    ]);
    const dirs = new Map();
    const msgPaths = [];
    for (const p of source.files.keys()) {
      if (!p.startsWith(base)) continue;
      const rest = p.slice(base.length);
      const m = rest.match(/^reports\/([^/]+)\/([^/]+)$/);
      if (m) {
        if (!dirs.has(m[1])) dirs.set(m[1], []);
        dirs.get(m[1]).push(m[2]);
      } else if (/^thread\/[^/]+\.md$/.test(rest)) {
        msgPaths.push(p);
      }
    }
    const peerPaths = [];
    for (const p of source.files.keys()) {
      const m = p.match(/^students\/([^/]+)\/peer\/[^/]+-to-([^/.]+)\.md$/);
      if (m && (m[1] === info.id || m[2] === info.id)) peerPaths.push([p, m[1], m[2]]);
    }
    const reports = await pmap([...dirs].filter(([, fs]) => fs.includes("report.md")), async ([rid, fs]) => {
      const dir = base + "reports/" + rid + "/";
      const { meta, body } = parseMd(await source.text(dir + "report.md"));
      return { id: rid, sid: info.id, dir, meta, body, files: fs.filter((f) => f !== "report.md" && f !== ".keep").sort() };
    });
    reports.sort((a, b) => (b.meta.date || b.id).localeCompare(a.meta.date || a.id));
    const messages = await pmap(msgPaths, async (p) => {
      const { meta, body } = parseMd(await source.text(p));
      return {
        id: p.split("/").pop(), sid: info.id, meta, body,
        files: (meta.files || "").split(",").map((s) => s.trim()).filter(Boolean),
      };
    });
    const peers = await pmap(peerPaths, async ([p, from, to]) => {
      const { meta, body } = parseMd(await source.text(p));
      return {
        id: p.split("/").pop(), sid: info.id, meta, body, peer: { from, to },
        files: (meta.files || "").split(",").map((s) => s.trim()).filter(Boolean),
      };
    });
    messages.push(...peers);
    messages.sort((a, b) => (a.meta.date || a.id).localeCompare(b.meta.date || b.id));
    return { info, status, jobs: Array.isArray(jobs) ? jobs : [], usage, notebook: notebook || "", reports, messages };
  }

  async function load(force) {
    if (loading) return false;
    loading = true;
    setSyncing(true);
    try {
      const sha = await source.head();
      if (!force && model && sha === lastSha) { model.checkedAt = Date.now(); return false; }
      await source.tree(sha);
      let lab = await readJSON("lab.json", null);
      if (!lab || !Array.isArray(lab.students)) {
        const ids = new Set();
        for (const p of source.files.keys()) { const m = p.match(/^students\/([^/]+)\//); if (m) ids.add(m[1]); }
        lab = { lab_name: "Potsis Lab", supervisor: "Supervisor", students: [...ids].map((id) => ({ id, name: id, role: "" })) };
      }
      const list = await pmap(lab.students, loadStudent, 3);
      const students = {};
      list.forEach((s) => { students[s.info.id] = s; });
      const plan = await readJSON("plan.json", null);
      const control = await readJSON("control.json", null);
      const discuss = await readJSON("discuss.json", null);
      const assistant = await loadAssistant();
      model = { lab, students, plan, assistant, control: control && control.students ? control : { students: {} },
        discuss: discuss && discuss.students ? discuss : { students: {} }, order: lab.students.map((s) => s.id), checkedAt: Date.now() };
      lastSha = sha;
      return true;
    } finally {
      loading = false;
      setSyncing(false);
    }
  }

  const studentInfo = (sid) => model && model.students[sid] ? model.students[sid].info : null;
  const colorOf = (sid) => COLORS[Math.max(0, model ? model.order.indexOf(sid) : 0) % COLORS.length];

  function supervisorReplies(st, rid) {
    return st.messages.filter((m) => m.meta.from === "supervisor" && m.meta.re === rid);
  }
  function isAnswered(st, r) {
    if (supervisorReplies(st, r.id).length) return true;
    if (r.meta.kind === "needs_you" || r.meta.kind === "target_reached") {
      const d = r.meta.date || "";
      return st.messages.some((m) => m.meta.from === "supervisor" && (m.meta.date || "") > d);
    }
    return false;
  }
  function ctlOf(sid) {
    const c = (model && model.control && model.control.students[sid]) || {};
    return { active: c.active !== false, research: c.research !== false, quality: c.quality || (model && model.lab.default_quality) || "high", engine: c.engine === "openai" ? "openai" : "claude" };
  }

  function liveness(st) {
    const s = st.status || {};
    if (!s.heartbeat) return { kind: "new", text: "Not started yet" };
    if (!ctlOf(st.info.id).active) {
      return { kind: "off", text: s.deactivated ? "Deactivated by you " + rel(s.deactivated_since || s.heartbeat) : "Deactivating within 2 minutes" };
    }
    if (s.stopped) return { kind: "new", text: "Stopped by you " + rel(s.heartbeat) };
    if (st.info.discuss && discussOn(st.info.id)) {
      return { kind: "cycle", text: s.discuss_replying ? "In discussion: replying to you now" : s.discussing ? "In discussion with you" : "Entering discussion mode" };
    }
    const age = (Date.now() - new Date(s.heartbeat).getTime()) / 60000;
    if (s.cycle_running && s.cycle_started) {
      const cAge = (Date.now() - new Date(s.cycle_started).getTime()) / 60000;
      if (cAge < 270) return { kind: "cycle", text: "In a work cycle since " + rel(s.cycle_started).replace(" ago", "") + (s.host ? " on " + s.host : "") };
    }
    const limit = Math.max(45, ((model.lab.heartbeat_minutes || 30) * 1.5));
    if (age > limit) return { kind: "offline", text: "Offline: last seen " + rel(s.heartbeat) + (s.host ? " on " + s.host : "") };
    return { kind: "ok", text: "Seen " + rel(s.heartbeat) + (s.host ? " on " + s.host : "") };
  }

  // Discussion mode (trial): the supervisor's Discuss switch, stored in discuss.json
  function discussOn(sid) {
    const d = model && model.discuss && model.discuss.students[sid];
    return !!(d && d.on);
  }
  async function setDiscuss(sid, on) {
    const out = { updated: new Date().toISOString(), students: Object.assign({}, model.discuss.students) };
    out.students[sid] = on ? { on: true, since: new Date().toISOString() } : { on: false, since: "" };
    await source.putFile("discuss.json", b64utf8(JSON.stringify(out, null, 2) + "\n"), "supervisor: " + sid + " discussion " + (on ? "on" : "off"));
    model.discuss = out;
  }
  function discussBtn(st) {
    const sid = st.info.id, on = discussOn(sid);
    const btn = h("button", { class: "btn small discuss-btn" + (on ? " on" : ""), type: "button",
      title: on ? "End the discussion: the student summarises the plan and starts working" : "Discuss before the next work cycle" },
      on ? "End discussion" : "Discuss");
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await setDiscuss(sid, !on);
        toast(on ? "Discussion ended." : "Discussion mode on.");
        refresh(true);
      } catch (e) {
        toast("Could not switch: " + e.message);
        btn.disabled = false;
      }
    });
    return btn;
  }

  function attentionItems() {
    const items = [];
    for (const sid of model.order) {
      const st = model.students[sid];
      const s = st.status || {};
      const live = liveness(st);
      if (live.kind === "offline") items.push({ sid, tone: "critical", label: ALERTS.offline.label, title: live.text + ". Reconnect to the login node and run lab start.", at: s.heartbeat });
      if (s.alert && s.alert.kind) {
        const a = ALERTS[s.alert.kind] || { label: s.alert.kind, tone: "warning" };
        items.push({ sid, tone: a.tone, label: a.label, title: s.alert.text || "", at: s.alert.since });
      }
      for (const r of st.reports) {
        const k = r.meta.kind;
        if (k === "needs_you" || k === "target_reached") {
          if (!isAnswered(st, r) && s.paused && s.blocking_report === r.id) {
            items.push({ sid, tone: k === "needs_you" ? "warning" : "good", label: KIND[k].label, title: r.meta.title, at: r.meta.date, report: r.id });
          }
        } else if (k === "request" && !supervisorReplies(st, r.id).length) {
          items.push({ sid, tone: "", label: "Request", title: r.meta.title, at: r.meta.date, report: r.id });
        }
      }
    }
    const rank = { critical: 0, serious: 1, warning: 2, good: 3, "": 4 };
    return items.sort((a, b) => rank[a.tone] - rank[b.tone] || (b.at || "").localeCompare(a.at || ""));
  }

  // ------------------------------------------------------------ writes
  function b64utf8(text) {
    const bytes = new TextEncoder().encode(text);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function b64file(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function stampNow() {
    return new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  }
  async function sendMessage(sid, reId, text, files, extraHead) {
    const stamp = stampNow();
    const base = sid === "@assistant" ? "assistant" : "students/" + sid;
    const who = sid === "@assistant" ? "the Lab Assistant" : sid;
    const names = [];
    for (const f of files) {
      const name = stamp + "-" + f.name.replace(/[^A-Za-z0-9._-]+/g, "_").slice(-80);
      await source.put(base + (sid === "@assistant" ? "/files/" : "/thread/files/") + name, await b64file(f), "supervisor: file for " + who);
      names.push(name);
    }
    const head = ["---", "from: supervisor", "date: " + new Date().toISOString().slice(0, 19) + "Z"];
    if (reId) head.push("re: " + reId);
    if (names.length) head.push("files: " + names.join(", "));
    for (const k in extraHead || {}) head.push(k + ": " + extraHead[k]);
    head.push("---", "", text.trim(), "");
    await source.put(base + "/thread/" + stamp + "-supervisor.md", b64utf8(head.join("\n")), "supervisor: message to " + who);
  }

  // ------------------------------------------------------------ components
  function composer(sid, reId, placeholder) {
    const key = "potsislab:draft:" + sid + ":" + (reId || "general");
    const id = "reply-" + sid + "-" + (reId || "general").replace(/[^A-Za-z0-9-]/g, "");
    const ta = h("textarea", { id, placeholder: placeholder || "Write to the student", "aria-label": placeholder || "Message" });
    ta.value = safeStore("get", key) || "";
    const saveDraft = () => safeStore(ta.value ? "set" : "del", key, ta.value);
    ta.addEventListener("input", saveDraft);
    ta.addEventListener("change", saveDraft);
    ta.addEventListener("blur", saveDraft);
    ta.addEventListener("blur", () => { if (pendingRender) setTimeout(() => { if (!editing() && !hasDraft()) render(); }, 200); });
    let files = [];
    const fileInfo = h("span", { class: "grow" });
    const err = h("div", { class: "err", hidden: true });
    const input = h("input", { type: "file", multiple: true, id: id + "-files" });
    input.addEventListener("click", () => { saveDraft(); pickerOpenUntil = Date.now() + 120000; });
    input.addEventListener("cancel", () => { pickerOpenUntil = 0; });
    input.addEventListener("change", () => {
      pickerOpenUntil = 0;
      files = [...input.files];
      const big = files.find((f) => f.size > 25e6);
      if (big) { err.textContent = big.name + " is larger than 25 MB."; err.hidden = false; files = []; input.value = ""; }
      else err.hidden = true;
      fileInfo.textContent = files.map((f) => f.name).join(", ");
    });
    const sendBtn = h("button", { class: "btn primary", type: "button" }, "Send");
    sendBtn.addEventListener("click", async () => {
      if (!ta.value.trim() && !files.length) return;
      // Chat-like: show the message at once, clear the box, send in the background, then poll for the reply.
      const text = ta.value || "(files attached)";
      const sendFiles = files;
      const pend = { key: sid + "|" + (reId || ""), text: text.trim(), files: sendFiles.map((f) => f.name), at: Date.now(), state: "sending" };
      pendingOut.push(pend);
      safeStore("del", key);
      ta.value = "";
      files = [];
      input.value = "";
      fileInfo.textContent = "";
      err.hidden = true;
      render();
      try {
        await sendMessage(sid, reId, text, sendFiles);
        pend.state = "sent";
        pollUntil[sid] = Date.now() + 20 * 60000;
        if (sid === "@assistant") chatPollUntil = Date.now() + 15 * 60000;
        refresh(true).then(() => schedulePoll());
      } catch (e) {
        pend.state = "failed";
        pend.error = e.message;
        safeStore("set", key, text);
      }
      render();
    });
    // Enter sends, Shift+Enter starts a new line (ignored while an input method is composing text)
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        if (!sendBtn.disabled) sendBtn.click();
      }
    });
    return h("div", { class: "composer" }, ta,
      h("div", { class: "composer-row" },
        h("label", { class: "btn small", for: id + "-files" }, icon("clip", 14), "Attach", input),
        fileInfo, sendBtn),
      err);
  }

  function studentName(sid) {
    const s = model.students[sid];
    return s ? s.info.name : sid;
  }

  function messageEl(st, m) {
    if (m.peer) {
      const base = "students/" + m.peer.from + "/peer/";
      return h("div", { class: "msg peer" },
        h("div", { class: "msg-head" }, h("b", null, studentName(m.peer.from) + " \u2192 " + studentName(m.peer.to)),
          h("span", { title: when(m.meta.date) }, rel(m.meta.date)), h("span", null, "between students")),
        renderMd(m.body, base),
        m.files.length ? fileList(base + "files/", m.files) : null);
    }
    const sup = m.meta.from === "supervisor";
    const name = sup ? (model.lab.supervisor || "Supervisor") : st.info.name;
    if (m.meta.report) {
      const k = KIND[m.meta.report_kind] || KIND.progress;
      const rid = m.meta.report, sid = st.info.id;
      return h("div", { class: "msg summary" },
        h("div", { class: "msg-head" }, h("b", null, name), h("span", { title: when(m.meta.date) }, rel(m.meta.date)),
          pill(k.tone, k.icon, k.label)),
        h("div", { class: "summary-title" }, m.meta.report_title || rid),
        renderMd(m.body, "students/" + sid + "/thread/"),
        h("div", null, h("button", { class: "btn small", type: "button",
          onclick: () => { view.sub[sid] = "reports"; view.open[rid] = true; go(sid); scrollToReport(rid); } }, "Open report")));
    }
    return h("div", { class: "msg" + (sup ? " sup" : "") },
      h("div", { class: "msg-head" }, h("b", null, name), h("span", { title: when(m.meta.date) }, rel(m.meta.date))),
      renderMd(m.body, "students/" + st.info.id + "/thread/"),
      m.files.length ? fileList("students/" + st.info.id + "/thread/files/", m.files) : null);
  }

  function reportEl(st, r, opts) {
    const kind = KIND[r.meta.kind] || KIND.progress;
    const answered = isAnswered(st, r);
    const blocking = (r.meta.kind === "needs_you" || r.meta.kind === "target_reached") && !answered && st.status.blocking_report === r.id;
    const openByDefault = opts.first || blocking;
    const open = view.open[r.id] !== undefined ? view.open[r.id] : openByDefault;
    const card = h("article", { class: "report" + (blocking ? " blocking" : ""), id: "r-" + r.id });
    const toggle = h("span", { class: "report-toggle" }, open ? "Collapse" : "Open");
    const head = h("div", { class: "report-head", role: "button", tabindex: "0", "aria-expanded": String(open) },
      h("h3", null, r.meta.title || r.id), toggle,
      h("div", { class: "report-meta" },
        pill(kind.tone, kind.icon, kind.label),
        h("span", { class: "chip num", title: when(r.meta.date) }, when(r.meta.date)),
        r.meta.cycle ? h("span", { class: "chip num" }, "Cycle " + r.meta.cycle) : null,
        r.meta.cluster ? h("span", { class: "chip" }, r.meta.cluster) : null,
        r.meta.release ? h("span", { class: "chip mono" }, r.meta.release) : null,
        supervisorReplies(st, r.id).length ? h("span", { class: "chip" }, supervisorReplies(st, r.id).length + " repl" + (supervisorReplies(st, r.id).length > 1 ? "ies" : "y")) : null));
    const flip = () => { view.open[r.id] = !open; render(); };
    head.addEventListener("click", flip);
    head.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } });
    card.appendChild(head);
    if (!open) return card;

    const body = h("div", { class: "report-body" });
    const md = renderMd(r.body, r.dir);
    body.appendChild(md);
    const inline = new Set([...md.querySelectorAll("img[data-src]")].map((i) => i.getAttribute("data-src")));
    const fl = fileList(r.dir, r.files, inline);
    if (fl) body.append(h("div", { class: "thread-title", style: "margin-top:16px" }, "Attachments"), fl);
    if (blocking) body.appendChild(h("p", { class: "waiting-note" }, "The student is paused until you reply to this report."));
    const thread = st.messages.filter((m) => m.meta.re === r.id);
    const tw = h("div", { class: "thread" }, h("div", { class: "thread-title" }, "Discussion of this report"));
    thread.forEach((m) => tw.appendChild(messageEl(st, m)));
    pendingFor(st.info.id + "|" + r.id, thread).forEach((p) => tw.appendChild(pendingEl(p)));
    if (!thread.length) tw.appendChild(h("div", { class: "muted", style: "font-size:13.5px" }, "No replies yet."));
    tw.appendChild(composer(st.info.id, r.id, r.meta.kind === "needs_you" ? "Your decision or feedback" : "Feedback on this report"));
    if (r.meta.kind === "request" && !supervisorReplies(st, r.id).length) {
      tw.appendChild(h("button", {
        class: "btn small", type: "button", style: "justify-self:start",
        onclick: async (e) => {
          e.target.disabled = true;
          try { await sendMessage(st.info.id, r.id, "Marked as done.", []); await load(true); render(); }
          catch (err) { toast(err.message); e.target.disabled = false; }
        },
      }, icon("check", 13), "Mark request done"));
    }
    body.appendChild(tw);
    card.appendChild(body);
    return card;
  }

  function statePill(st) {
    const s = st.status || {};
    const def = STATE[s.state] || { label: s.state || "Unknown", tone: "", icon: "pause" };
    return pill(def.tone, def.icon, def.label);
  }

  function jobsActive(st) {
    return st.jobs.filter((j) => ["PENDING", "RUNNING", "REQUEUED", "SUSPENDED", "CONFIGURING", "COMPLETING"].includes(j.state));
  }
  function coreHours(st, days) {
    const cut = Date.now() - days * 86400000;
    return st.jobs.reduce((s, j) => s + ((parseDate(j.end) || new Date()).getTime() > cut ? (j.core_hours || 0) : 0), 0);
  }
  function usageSince(st, days) {
    const cut = Date.now() - days * 86400000;
    return st.usage.filter((u) => (parseDate(u.start) || 0) > cut);
  }

  function studentCard(sid) {
    const st = model.students[sid];
    const s = st.status || {};
    const live = liveness(st);
    const active = jobsActive(st);
    const last = st.reports[0];
    const off = !ctlOf(sid).active;
    const card = h("article", {
      class: "card" + (off ? " off" : ""), style: "--sc:" + colorOf(sid), tabindex: "0", role: "link",
      "aria-label": st.info.name + ", open student page",
      onclick: () => go(sid), onkeydown: (e) => { if (e.key === "Enter") go(sid); },
    });
    const alert = s.alert && s.alert.kind ? (ALERTS[s.alert.kind] || { label: s.alert.kind, tone: "warning" }) : null;
    card.appendChild(h("div", { class: "card-body" },
      h("div", { class: "card-head" },
        h("div", null, h("div", { class: "card-name" }, st.info.name), h("div", { class: "card-role" }, st.info.role || "")),
        off ? pill("", "pause", "Off") : statePill(st)),
      off ? h("div", { class: "card-off" }, h("b", null, "Switched off. "),
        "It uses no tokens and runs no cycles; its jobs keep running. Turn it on in ",
        h("a", { href: "#control", onclick: (e) => e.stopPropagation() }, "Control"), ".") : null,
      alert && !off ? pill(alert.tone, "alert", alert.label) : null,
      h("div", { class: "card-headline" }, s.headline || "No status yet"),
      s.detail ? h("div", { class: "card-detail" }, s.detail) : null,
      h("div", { class: "facts" },
        h("div", { class: "fact" }, h("b", null, active.length ? active.length + " · " + active.reduce((a, j) => a + (j.cpus || 0), 0) : "0"), h("span", null, active.length ? "jobs · cores" : "jobs active")),
        h("div", { class: "fact" }, h("b", null, String(s.cycles_24h != null ? s.cycles_24h : (s.cycles_today || 0))), h("span", null, "cycles, last 24 h")),
        h("div", { class: "fact" }, h("b", null, last ? rel(last.meta.date).replace(" ago", "") : "none"), h("span", null, "last report")))));
    const fig = last && last.files.find((f) => /\.(png|jpe?g|webp|gif)$/i.test(f));
    if (fig) {
      const img = h("img", { alt: "Latest figure: " + fig, loading: "lazy" });
      source.blobURL(last.dir + fig).then((u) => { if (u) img.src = u; }).catch(() => {});
      card.appendChild(h("div", { class: "card-fig" }, img));
    }
    card.appendChild(h("div", { class: "card-foot" + (live.kind === "offline" ? " offline" : "") },
      h("span", { class: "dot " + (live.kind === "offline" ? "critical" : live.kind === "cycle" ? "active" : live.kind === "ok" ? "good" : "") }),
      live.text));
    return card;
  }

  // ------------------------------------------------------------ pages
  function renderOverview() {
    const frag = document.createDocumentFragment();
    const items = attentionItems();

    const needs = h("section", null, h("div", { class: "section-head" }, h("h2", null, "Needs you"),
      h("span", { class: "muted" }, items.length ? items.length + " item" + (items.length > 1 ? "s" : "") : "")));
    if (!items.length) {
      needs.appendChild(h("div", { class: "all-clear" }, icon("check", 18), "Nothing waits for you. The students are working on their own."));
    } else {
      const list = h("div", { class: "needs" });
      for (const it of items) {
        const open = () => { go(it.sid); if (it.report) { view.sub[it.sid] = "reports"; view.open[it.report] = true; render(); scrollToReport(it.report); } };
        list.appendChild(h("div", { class: "need " + it.tone },
          h("span", { class: "stripe" }),
          h("div", { class: "need-main" },
            h("div", { class: "need-title" }, it.title),
            h("div", { class: "need-meta" }, who(it.sid), pill(it.tone, it.tone === "good" ? "check" : it.label === "Request" ? "inbox" : "alert", it.label),
              it.at ? h("span", { title: when(it.at) }, rel(it.at)) : null)),
          h("button", { class: "btn small", type: "button", onclick: open }, it.report ? "Open report" : "Open")));
      }
      needs.appendChild(list);
    }
    frag.appendChild(needs);

    const ideas = model.order.flatMap((sid) => model.students[sid].reports.filter((r) => (r.meta.kind === "idea" || r.meta.kind === "direction") && !supervisorReplies(model.students[sid], r.id).length))
      .sort((a, b) => (b.meta.date || "").localeCompare(a.meta.date || ""));
    if (ideas.length) {
      const list = h("div", { class: "feed" });
      for (const r of ideas) {
        list.appendChild(h("div", {
          class: "feed-row", tabindex: "0", role: "link",
          onclick: () => { view.sub[r.sid] = "reports"; view.open[r.id] = true; go(r.sid); scrollToReport(r.id); },
          onkeydown: (e) => { if (e.key === "Enter") e.currentTarget.click(); },
        }, who(r.sid), h("span", { class: "k" }, r.meta.kind === "direction" ? pill("warning", "compass", "Direction?") : pill("active", "bulb", "Idea")), h("span", { class: "t" }, r.meta.title || r.id),
        h("span", { class: "d num", title: when(r.meta.date) }, rel(r.meta.date))));
      }
      frag.appendChild(h("section", null, h("div", { class: "section-head" }, h("h2", null, "Ideas and directions"),
        h("span", { class: "muted" }, ideas.length + " waiting for your opinion")), list));
    }

    const cards = h("div", { class: "cards" });
    model.order.forEach((sid) => cards.appendChild(studentCard(sid)));
    frag.appendChild(h("section", null, h("div", { class: "section-head" }, h("h2", null, "Students")), cards));

    const seenPeer = new Set();
    const chat = model.order.flatMap((sid) => model.students[sid].messages.filter((m) => m.peer))
      .filter((m) => { const k = m.peer.from + "/" + m.id; if (seenPeer.has(k)) return false; seenPeer.add(k); return true; })
      .sort((a, b) => (b.meta.date || "").localeCompare(a.meta.date || "")).slice(0, 5);
    if (chat.length) {
      const tw = h("div", { class: "thread", style: "margin-top:0" });
      chat.slice().reverse().forEach((m) => tw.appendChild(messageEl(model.students[m.peer.from], m)));
      frag.appendChild(h("section", null, h("div", { class: "section-head" }, h("h2", null, "Between students"),
        h("span", { class: "muted" }, "latest " + chat.length + "; all in each student's Discussion")), tw));
    }

    const all = model.order.flatMap((sid) => model.students[sid].reports).sort((a, b) => (b.meta.date || "").localeCompare(a.meta.date || "")).slice(0, 8);
    const feed = h("div", { class: "feed" });
    for (const r of all) {
      const k = KIND[r.meta.kind] || KIND.progress;
      feed.appendChild(h("div", {
        class: "feed-row", tabindex: "0", role: "link",
        onclick: () => { view.sub[r.sid] = "reports"; view.open[r.id] = true; go(r.sid); scrollToReport(r.id); },
        onkeydown: (e) => { if (e.key === "Enter") e.currentTarget.click(); },
      }, who(r.sid), h("span", { class: "k" }, pill(k.tone, k.icon, k.label)), h("span", { class: "t" }, r.meta.title || r.id),
      h("span", { class: "d num", title: when(r.meta.date) }, rel(r.meta.date))));
    }
    frag.appendChild(h("section", null, h("div", { class: "section-head" }, h("h2", null, "Latest reports")),
      all.length ? feed : h("div", { class: "empty" }, "No reports yet. The first ones are the onboarding reports.")));

    const tbl = h("table", { class: "data" },
      h("thead", null, h("tr", null, h("th", null, "Student"), h("th", { class: "r" }, "Claude cycles"), h("th", { class: "r" }, "Output tokens"),
        h("th", { class: "r" }, "Limit hits"), h("th", { class: "r" }, "Core-hours"), h("th", { class: "r" }, "Jobs now"))),
      h("tbody", null, model.order.map((sid) => {
        const st = model.students[sid];
        const u = usageSince(st, 7);
        return h("tr", null, h("td", null, who(sid)),
          h("td", { class: "r" }, fmtInt(u.filter((x) => x.outcome !== "usage_limit").length)),
          h("td", { class: "r" }, fmtK(u.reduce((a, x) => a + (x.output_tokens || 0), 0))),
          h("td", { class: "r" }, fmtInt(u.filter((x) => x.outcome === "usage_limit").length)),
          h("td", { class: "r" }, fmtH(coreHours(st, 7))),
          h("td", { class: "r" }, fmtInt(jobsActive(st).length)));
      })));
    frag.appendChild(h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "Usage, last 7 days"),
        h("a", { href: "#usage", class: "muted" }, "Open usage")),
      h("div", { class: "table-wrap" }, tbl)));
    return frag;
  }

  function renderStudent(sid) {
    const st = model.students[sid];
    if (!st) return h("div", { class: "empty" }, "No student called " + sid + ".");
    const s = st.status || {};
    const live = liveness(st);
    const frag = document.createDocumentFragment();
    const alert = s.alert && s.alert.kind ? (ALERTS[s.alert.kind] || { label: s.alert.kind, tone: "warning" }) : null;
    const active = jobsActive(st);
    // Compact head (name, state, liveness); the full status lives in the Status tab so that the tabs stay close
    // to the conversation and no scrolling is needed to switch between Discussion, Status and Reports.
    const liveDot = h("span", { class: "dot " + (live.kind === "offline" ? "critical" : live.kind === "cycle" ? "active" : live.kind === "ok" ? "good" : "") });
    frag.appendChild(h("section", { class: "s-head compact" },
      h("div", { class: "s-title" }, h("h1", { style: "border-left:4px solid " + colorOf(sid) + ";padding-left:12px" }, st.info.name), statePill(st),
        h("span", { class: "chip small" }, liveDot, live.text))));
    const statusBox = h("section", { class: "s-head" },
      h("div", { class: "s-role" }, st.info.role || ""),
      h("div", { class: "s-headline" }, s.headline || "No status yet"),
      s.detail ? h("div", { class: "s-detail" }, s.detail) : null,
      alert ? h("div", { class: "alert " + alert.tone }, icon("alert", 16), h("div", null, h("b", null, alert.label + ". "), s.alert.text || "")) : null,
      live.kind === "offline" ? h("div", { class: "alert critical" }, icon("alert", 16), h("div", null, h("b", null, "Runner offline. "), live.text + ". Connect to that login node and run lab start " + sid + ".")) : null,
      h("div", { class: "s-facts" },
        h("span", { class: "chip" }, h("span", { class: "dot " + (live.kind === "offline" ? "critical" : live.kind === "cycle" ? "active" : live.kind === "ok" ? "good" : "") }), live.text),
        h("span", { class: "chip num" }, "Cycle " + (st.usage.length ? st.usage[st.usage.length - 1].cycle || st.usage.length : 0)),
        h("span", { class: "chip num" }, (s.cycles_24h != null ? s.cycles_24h : (s.cycles_today || 0)) + " cycles in the last 24 h"),
        s.next_wake && !s.paused ? h("span", { class: "chip num" }, "Next scheduled wake-up " + rel(s.next_wake)) : null,
        h("span", { class: "chip num" }, active.length + " active job" + (active.length === 1 ? "" : "s")),
        h("span", { class: "chip num" }, fmtH(coreHours(st, 7)) + " core-h in 7 d")));

    const sub = view.sub[sid] || "discussion";
    const general = st.messages.filter((m) => m.peer || !m.meta.re);
    const tabs = [["discussion", "Discussion", general.length], ["status", "Status", null], ["reports", "Reports", st.reports.length],
      ["jobs", "Jobs", active.length], ["notebook", "Notebook", null], ["usage", "Usage", null]];
    const warn = !!alert || live.kind === "offline";
    const bar = h("div", { class: "subtabs sticky-tabs", role: "tablist" });
    for (const [id, label, n] of tabs) {
      bar.appendChild(h("button", {
        class: "subtab", role: "tab", type: "button", "aria-selected": String(sub === id),
        onclick: () => { view.sub[sid] = id; render(); },
      }, label, n !== null ? h("span", { class: "n" }, n) : null,
        id === "status" && warn ? h("span", { class: "tab-alert", title: "Needs attention" }, "!") : null));
    }
    if (st.info.discuss) bar.appendChild(discussBtn(st));
    frag.appendChild(bar);

    const box = h("section");
    if (sub === "reports") {
      if (!st.reports.length) box.appendChild(h("div", { class: "empty" }, "No reports yet."));
      const list = h("div", { class: "reports" });
      st.reports.forEach((r, i) => list.appendChild(reportEl(st, r, { first: i === 0 })));
      box.appendChild(list);
    } else if (sub === "discussion") {
      const tw = h("div", { class: "thread", style: "margin-top:0" });
      if (!general.length) tw.appendChild(h("div", { class: "empty" }, "No general messages yet. Messages about a report are shown under that report."));
      general.forEach((m) => tw.appendChild(messageEl(st, m)));
      const pend = pendingFor(sid + "|", st.messages);
      pend.forEach((p) => tw.appendChild(pendingEl(p)));
      const lastSup = general.length && general[general.length - 1].meta.from === "supervisor";
      if (s.discuss_replying) tw.appendChild(typingEl(st.info.name, "Replying"));
      else if ((lastSup || pend.some((p) => p.state === "sent")) && Date.now() < (pollUntil[sid] || 0))
        tw.appendChild(typingEl(st.info.name, discussOn(sid) ? "Will reply in about a minute" : "Reads it at the next check"));
      tw.appendChild(composer(sid, "", "Message to " + st.info.name + " (not about a specific report)"));
      box.appendChild(tw);
      // Jump to the latest messages when the Discussion opens, and again when a new message arrives.
      const key = sid + ":" + general.length + ":" + pend.map((p) => p.state).join(",") + ":" + (s.discuss_replying ? 1 : 0);
      if (key !== prevDiscKey) setTimeout(() => { const c = tw.querySelector(".composer"); if (c) c.scrollIntoView({ block: "end" }); }, 60);
      discKey = key;
      setTimeout(schedulePoll, 0);
    } else if (sub === "status") {
      box.appendChild(statusBox);
    } else if (sub === "jobs") {
      box.appendChild(jobsTable(st));
    } else if (sub === "notebook") {
      box.appendChild(h("div", { class: "report" }, h("div", { class: "report-body", style: "border-top:0;padding-top:12px" },
        st.notebook ? renderMd(st.notebook, "students/" + sid + "/") : h("p", { class: "muted" }, "The notebook is empty."))));
    } else if (sub === "usage") {
      box.appendChild(usageCharts([sid], 14));
      box.appendChild(cycleTable(st));
    }
    frag.appendChild(box);
    return frag;
  }

  function jobsTable(st) {
    if (!st.jobs.length) return h("div", { class: "empty" }, "No jobs submitted yet.");
    const tone = (s) => (s === "RUNNING" ? "active" : s === "COMPLETED" ? "good" : s === "PENDING" ? "" : /FAIL|TIMEOUT|OUT_OF|NODE_FAIL/.test(s) ? "critical" : s === "CANCELLED" ? "serious" : "");
    const dur = (sec) => { if (!sec) return ""; const hh = Math.floor(sec / 3600), mm = Math.round((sec % 3600) / 60); return hh + " h " + String(mm).padStart(2, "0") + " m"; };
    const rows = [...st.jobs].reverse().map((j) => h("tr", null,
      h("td", { class: "mono" }, j.id), h("td", { class: "mono" }, (j.name || "").replace(st.info.id + "__", "")),
      h("td", null, pill(tone(j.state), null, (j.state || "").toLowerCase())),
      h("td", { class: "r" }, j.cpus || ""), h("td", { class: "r" }, dur(j.elapsed_s)),
      h("td", { class: "r" }, fmtH(j.core_hours || 0)), h("td", null, when(j.submitted)),
      h("td", { class: "wrap" }, j.approved ? h("span", null, pill("warning", "check", "approved"), " ", j.approved) : (j.note || ""))));
    return h("div", { class: "table-wrap" }, h("table", { class: "data" },
      h("thead", null, h("tr", null, h("th", null, "Job"), h("th", null, "Name"), h("th", null, "State"), h("th", { class: "r" }, "Cores"),
        h("th", { class: "r" }, "Elapsed"), h("th", { class: "r" }, "Core-h"), h("th", null, "Submitted"), h("th", null, "Note"))),
      h("tbody", null, rows)));
  }

  function cycleTable(st) {
    const rows = [...st.usage].reverse().slice(0, 30).map((u) => h("tr", null,
      h("td", { class: "r" }, u.cycle || ""), h("td", null, when(u.start)),
      h("td", { class: "r" }, u.duration_s ? Math.round(u.duration_s / 60) + " min" : ""),
      h("td", { class: "r" }, u.turns || 0), h("td", { class: "r" }, fmtK(u.output_tokens || 0)),
      h("td", { class: "r" }, fmtK((u.input_tokens || 0) + (u.cache_read_tokens || 0) + (u.cache_write_tokens || 0))),
      h("td", null, pill(u.outcome === "ok" ? "good" : u.outcome === "usage_limit" ? "serious" : u.outcome === "max_turns" ? "warning" : "critical", null, (u.outcome || "").replace("_", " "))),
      h("td", { class: "wrap" }, (u.reasons || []).join("; ") || u.message || "")));
    return h("div", { style: "margin-top:16px" }, h("div", { class: "section-head" }, h("h2", null, "Recent cycles")),
      st.usage.length ? h("div", { class: "table-wrap" }, h("table", { class: "data" },
        h("thead", null, h("tr", null, h("th", { class: "r" }, "Cycle"), h("th", null, "Started"), h("th", { class: "r" }, "Length"), h("th", { class: "r" }, "Turns"),
          h("th", { class: "r" }, "Output tok."), h("th", { class: "r" }, "Input tok."), h("th", null, "Outcome"), h("th", null, "Why it woke"))),
        h("tbody", null, rows))) : h("div", { class: "empty" }, "No cycles yet."));
  }

  function usageCharts(sids, nDays) {
    const days = lastDays(nDays);
    const keys = days.map(dayKey);
    const labels = days.map((d) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    const full = days.map((d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
    const series = (fn) => sids.map((sid) => {
      const vals = new Array(nDays).fill(0);
      fn(model.students[sid], (date, v) => { const i = keys.indexOf(dayKey(date)); if (i >= 0) vals[i] += v; });
      return { name: model.students[sid].info.name, color: colorOf(sid), values: vals };
    });
    const cycles = series((st, add) => st.usage.forEach((u) => { if (u.outcome !== "usage_limit") add(new Date(u.start), 1); }));
    const tokens = series((st, add) => st.usage.forEach((u) => add(new Date(u.start), u.output_tokens || 0)));
    const coreh = series((st, add) => st.jobs.forEach((j) => {
      const d = j.end && j.end !== "Unknown" ? new Date(j.end) : new Date();
      if (!isNaN(d)) add(d, j.core_hours || 0);
    }));
    const grid = h("div", { class: "charts" });
    const mk = (title, subtitle, data, fmt, aria) => {
      const box = h("div");
      window.LabCharts.stackedBars(box, { labels, fullLabels: full, series: data, fmt, aria });
      return h("div", { class: "chart-card" }, h("h3", null, title), h("div", { class: "sub" }, subtitle), box);
    };
    grid.append(
      mk("Claude work cycles per day", "Each cycle is one wake-up of a student.", cycles, (v) => fmtInt(v), "Claude work cycles per day, stacked by student"),
      mk("Output tokens per day", "What the students wrote, a proxy for usage.", tokens, fmtK, "Output tokens per day, stacked by student"),
      mk("Core-hours per day", "Counted on the day a job ends; running jobs on today.", coreh, fmtH, "Core-hours per day, stacked by student"));
    return grid;
  }

  const PLAN_WINDOWS = [["five_hour", "5 h", "5-hour window"], ["seven_day", "Week", "Weekly limit"]];
  function planTone(w) {
    if (!w) return "";
    if (w.status === "rejected" || w.utilization >= 0.95) return "critical";
    if (w.utilization >= 0.8) return "warning";
    return "";
  }
  function planReset(w) {
    if (!w || !w.resets_at) return "";
    const d = new Date(w.resets_at * 1000);
    const days = (d - Date.now()) / 86400000;
    return d.toLocaleString(undefined, days > 0.9 ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" });
  }
  function planMeter(w, short, big) {
    const pct = Math.round((w.utilization || 0) * 100);
    const tone = planTone(w);
    return h("span", { class: "pm" + (big ? " big" : "") + (tone ? " " + tone : "") },
      h("span", { class: "pm-l" }, short),
      h("span", { class: "pm-bar", "aria-hidden": "true" }, h("i", { style: "width:" + Math.min(100, pct) + "%" })),
      h("b", { class: "num" }, pct + "%"));
  }
  function renderPlan() {
    const el = document.getElementById("plan");
    if (!el) return;
    const p = model && model.plan;
    el.textContent = "";
    if (!source || !p || !p.five_hour) { el.hidden = true; return; }
    el.hidden = false;
    const tip = [];
    const groups = [["Claude", p]];
    if (p.openai && (p.openai.five_hour || p.openai.seven_day)) groups.push(["OpenAI", p.openai]);
    for (const [name, g] of groups) {
      const box = h("span", { class: "pm-group" }, groups.length > 1 ? h("span", { class: "pm-name" }, name) : null);
      for (const [k, short, long] of PLAN_WINDOWS) {
        const w = g[k];
        if (!w) continue;
        box.appendChild(planMeter(w, short));
        tip.push(name + " " + long.toLowerCase() + ": " + Math.round(w.utilization * 100) + "% used, resets " + planReset(w));
      }
      el.appendChild(box);
    }
    tip.push("Checked " + rel(p.checked || p.at));
    el.title = tip.join("\n");
    el.setAttribute("aria-label", "Plan usage. " + tip.join(". "));
    const stale = Date.now() - new Date(p.checked || p.at).getTime() > 10 * 60000;
    el.classList.toggle("stale", stale);
  }

  function planSection() {
    const frag = document.createDocumentFragment();
    frag.appendChild(claudePlanSection());
    frag.appendChild(openaiPlanSection());
    return frag;
  }
  function planRows(p) {
    return PLAN_WINDOWS.filter(([k]) => p[k]).map(([k, short, long]) => {
      const w = p[k];
      const tone = planTone(w);
      return h("div", { class: "plan-row" },
        h("div", { class: "plan-row-head" }, h("b", null, long),
          h("span", { class: "muted" }, (w.status === "rejected" ? "limit reached, " : "") + (w.resets_at ? "resets " + planReset(w) : ""))),
        planMeter(w, "", true),
        tone ? h("div", { class: "plan-note" }, pill(tone, "alert", tone === "critical" ? "At the limit" : "Above 80 %")) : null);
    });
  }
  function openaiPlanSection() {
    const o = model.plan && model.plan.openai;
    const users = model.order.filter((sid) => ctlOf(sid).engine === "openai").map((sid) => studentInfo(sid).name);
    if (!o || !(o.five_hour || o.seven_day)) {
      return h("section", null, h("div", { class: "section-head" }, h("h2", null, "Your OpenAI plan")),
        h("div", { class: "empty" }, "No reading yet. It appears once Codex is logged in on the cluster; the monitor then checks it every 10 minutes."));
    }
    return h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "Your OpenAI plan"),
        h("span", { class: "muted", title: when(o.at) }, "checked " + rel(o.at))),
      h("div", { class: "plan-card" }, ...planRows(o)),
      h("p", { class: "note" }, "The share of your ChatGPT plan used by Codex, the same numbers Codex shows under /status. " +
        (users.length ? "Students on OpenAI now: " + users.join(", ") + ". " : "No student is on OpenAI now. ") +
        "When a window reaches 100 % those students wait for its reset."));
  }
  function claudePlanSection() {
    const p = model.plan;
    if (!p || !p.five_hour) {
      return h("section", null, h("div", { class: "section-head" }, h("h2", null, "Your Claude plan")),
        h("div", { class: "empty" }, "No reading yet. The monitor on the cluster (`lab monitor --start`) writes one every 2 minutes."));
    }
    const rows = PLAN_WINDOWS.filter(([k]) => p[k]).map(([k, short, long]) => {
      const w = p[k];
      const tone = planTone(w);
      return h("div", { class: "plan-row" },
        h("div", { class: "plan-row-head" }, h("b", null, long),
          h("span", { class: "muted" }, (w.status === "rejected" ? "limit reached, " : "") + "resets " + planReset(w))),
        planMeter(w, "", true),
        tone ? h("div", { class: "plan-note" }, pill(tone, "alert", tone === "critical" ? "At the limit" : "Above 80 %")) : null);
    });
    return h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "Your Claude plan"),
        h("span", { class: "muted", title: when(p.checked || p.at) }, "checked " + rel(p.checked || p.at))),
      h("div", { class: "plan-card" }, ...rows),
      h("p", { class: "note" }, "This is the share of your Claude plan already used, the same numbers Claude Code shows under /usage. " +
        "It covers everything on your account: the students and your own Claude sessions. When a window reaches 100 % the students wait for its reset and then continue on their own."));
  }

  let chatPollUntil = 0, chatTimer = 0, chatSeen = -1;
  // Messages shown before the site has them back from GitHub ("sending", "sent", "failed"), and fast polling
  // after a send so the student's reply appears without a manual refresh.
  const pendingOut = [];
  const pollUntil = {};
  let pollTimer = 0;
  function pendingFor(key, have) {
    const sup = have.filter((m) => m.meta && m.meta.from === "supervisor").map((m) => (m.body || "").trim());
    for (let i = pendingOut.length - 1; i >= 0; i--) {
      const p = pendingOut[i];
      if (p.key === key && p.state !== "failed" && sup.includes(p.text)) pendingOut.splice(i, 1);
      else if (Date.now() - p.at > 30 * 60000 && p.state === "sent") pendingOut.splice(i, 1);
      else if (Date.now() - p.at > 2 * 60000 && p.state === "failed") pendingOut.splice(i, 1);
    }
    return pendingOut.filter((p) => p.key === key);
  }
  function pendingEl(p) {
    const label = p.state === "sending" ? "Sending\u2026" : p.state === "sent" ? "Sent" : "Not sent: " + (p.error || "error") + " (the text is back in the box)";
    return h("div", { class: "msg sup pending" + (p.state === "failed" ? " failed" : "") },
      h("div", { class: "msg-head" }, h("b", null, (model && model.lab.supervisor) || "You"), h("span", null, label)),
      renderMd(p.text, ""),
      p.files.length ? h("div", { class: "muted small" }, "Attached: " + p.files.join(", ")) : null);
  }
  function typingEl(name, text) {
    return h("div", { class: "msg typing" }, h("div", { class: "msg-head" }, h("b", null, name)),
      h("div", null, text + " ", h("span", { class: "dots" }, h("i"), h("i"), h("i"))));
  }
  function schedulePoll() {
    clearTimeout(pollTimer);
    const sid = view.page;
    if (!model || !model.students[sid] || !(Date.now() < (pollUntil[sid] || 0) || discussOn(sid))) return;
    pollTimer = setTimeout(async () => { await refresh(false); schedulePoll(); }, 5000);
  }
  let discKey = null, prevDiscKey = null; // student Discussion last shown, to scroll to the newest message once
  function scheduleChatPoll() {
    clearTimeout(chatTimer);
    const a = model && model.assistant;
    const busy = a && a.status && a.status.state === "working";
    if (view.page !== "assistant" || !(busy || Date.now() < chatPollUntil)) return;
    chatTimer = setTimeout(async () => { await refresh(false); scheduleChatPoll(); }, 8000);
  }

  function renderAssistant() {
    const frag = document.createDocumentFragment();
    const a = model.assistant || { status: null, messages: [] };
    const s = a.status || {};
    const age = s.heartbeat ? (Date.now() - new Date(s.heartbeat).getTime()) / 60000 : Infinity;
    const online = age < Math.max(45, (model.lab.heartbeat_minutes || 30) * 1.5);
    const working = online && s.state === "working";
    const chip = !s.heartbeat ? pill("", "pause", "Not started")
      : !online ? pill("critical", "alert", "Offline")
      : working ? pill("active", "play", "Working") : pill("good", "check", "Ready");
    const newBtn = h("button", { class: "btn small", type: "button" }, "New conversation");
    newBtn.addEventListener("click", async () => {
      if (!confirm("Start a new conversation? The assistant forgets the current one (the messages stay here).")) return;
      newBtn.disabled = true;
      try {
        await sendMessage("@assistant", "", "(new conversation)", [], { reset: "true" });
        chatPollUntil = Date.now() + 5 * 60000;
        await load(true); render(); scheduleChatPoll();
      } catch (e) { toast("Not sent: " + e.message); newBtn.disabled = false; }
    });
    frag.appendChild(h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "Lab Assistant"), h("span", { class: "row-gap" }, chip, newBtn)),
      h("p", { class: "note", style: "margin-top:0" }, "Talk to Claude running on " + (s.host || "the cluster") +
        ". It can look at files and jobs, make figures, run short analyses and manage the students. It asks before anything that is hard to undo or uses significant resources, and it never deletes files or cancels jobs: it gives you the command instead.")));

    const tw = h("div", { class: "thread chat", style: "margin-top:0" });
    const shown = a.messages.filter((m) => !(m.meta.reset && m.body.trim() === "(new conversation)"));
    if (!shown.length) tw.appendChild(h("div", { class: "empty" }, online ? "Ask anything about the cluster, your runs or the lab." : "The Lab Assistant is not running on the cluster yet."));
    for (const m of shown) {
      const sup = m.meta.from === "supervisor";
      tw.appendChild(h("div", { class: "msg" + (sup ? " sup" : "") },
        h("div", { class: "msg-head" }, h("b", null, sup ? (model.lab.supervisor || "You") : "Lab Assistant"),
          h("span", { title: when(m.meta.date) }, rel(m.meta.date))),
        renderMd(m.body, "assistant/"),
        m.files.length ? fileList("assistant/files/", m.files) : null));
    }
    pendingFor("@assistant|", a.messages).forEach((p) => tw.appendChild(pendingEl(p)));
    if (working) {
      tw.appendChild(h("div", { class: "msg typing" }, h("div", { class: "msg-head" }, h("b", null, "Lab Assistant")),
        h("div", null, "Working on it" + (s.since ? ", " + rel(s.since).replace(" ago", "") + " so far" : "") + " ", h("span", { class: "dots" }, h("i"), h("i"), h("i")))));
    }
    tw.appendChild(composer("@assistant", "", "Message to the Lab Assistant"));
    frag.appendChild(h("section", null, tw));
    if (chatSeen !== shown.length) {
      chatSeen = shown.length;
      setTimeout(() => { const c = document.querySelector(".chat .composer"); if (c) c.scrollIntoView({ block: "end" }); }, 50);
    }
    setTimeout(scheduleChatPoll, 0);
    return frag;
  }

  const QUALITY_ORDER = ["low", "high", "very_high"];
  const QUALITY_NOTE = {
    low: "Cheapest model, about 1/40 of the cost of Opus. Fine for reading and simple checks, weaker on hard analysis and writing.",
    high: "Opus, the current choice. Good quality at a moderate cost.",
    very_high: "The most capable and most expensive model, about twice Opus. Your plan needs usage credits for it; without them the student runs on Opus at maximum effort.",
  };
  const OPENAI_QUALITY_NOTE = {
    low: "OpenAI's small, cheap model. Fine for reading and simple checks.",
    high: "OpenAI's main model at medium reasoning. Comparable to Opus for most work.",
    very_high: "OpenAI's main model at high reasoning. Slower and uses the plan faster.",
  };
  const ENGINE_NOTE = {
    claude: "",
    openai: "Runs through Codex on your ChatGPT plan, with the same brief, handbook, files and rules as on Claude. ",
  };
  let ctlDraft = null;   // {sid: {active, research, quality, engine}} while editing on the Control page
  let ctlSaving = false;

  function renderControl() {
    const frag = document.createDocumentFragment();
    if (!ctlDraft) ctlDraft = {};
    model.order.forEach((sid) => { if (!ctlDraft[sid]) ctlDraft[sid] = ctlOf(sid); });
    const qm = model.lab.quality_models || {};
    const changed = () => model.order.some((sid) => {
      const a = ctlDraft[sid], b = ctlOf(sid);
      return a.active !== b.active || a.research !== b.research || a.quality !== b.quality || a.engine !== b.engine;
    });
    const saveBtn = h("button", { class: "btn primary", type: "button", disabled: !changed() || ctlSaving ? "" : null }, ctlSaving ? "Saving" : "Save changes");
    const resetBtn = h("button", { class: "btn", type: "button", disabled: !changed() || ctlSaving ? "" : null }, "Undo");
    const bulk = (active) => h("button", { class: "btn small", type: "button", onclick: () => { model.order.forEach((sid) => { ctlDraft[sid].active = active; }); render(); } },
      active ? "Activate all" : "Deactivate all");

    const list = h("div", { class: "ctl-list" });
    for (const sid of model.order) {
      const st = model.students[sid];
      const d = ctlDraft[sid];
      const live = liveness(st);
      const last = st.usage.length ? st.usage[st.usage.length - 1] : null;
      const sw = h("input", { type: "checkbox", class: "switch", id: "ctl-" + sid, role: "switch" });
      sw.checked = d.active;
      sw.addEventListener("change", () => { d.active = sw.checked; render(); });
      const rs = h("input", { type: "checkbox", class: "switch", id: "ctl-r-" + sid, role: "switch" });
      rs.checked = d.research;
      rs.addEventListener("change", () => { d.research = rs.checked; render(); });
      const eng = h("div", { class: "seg seg-2", role: "radiogroup", "aria-label": "Engine for " + st.info.name });
      for (const [e, label] of [["claude", "Claude"], ["openai", "OpenAI"]]) {
        eng.appendChild(h("button", {
          type: "button", role: "radio", class: "seg-btn", "aria-checked": String(d.engine === e),
          onclick: () => { d.engine = e; render(); },
        }, h("b", null, label)));
      }
      const seg = h("div", { class: "seg", role: "radiogroup", "aria-label": "Quality for " + st.info.name });
      const table = d.engine === "openai" ? (model.lab.openai_quality_models || {}) : qm;
      for (const q of QUALITY_ORDER) {
        const info = table[q] || { label: q };
        seg.appendChild(h("button", {
          type: "button", role: "radio", class: "seg-btn", "aria-checked": String(d.quality === q),
          onclick: () => { d.quality = q; render(); },
        }, h("b", null, { low: "Low", high: "High", very_high: "Very high" }[q]), h("span", null, (info.label || "").replace(/^[^:]*:\s*/, ""))));
      }
      list.appendChild(h("div", { class: "ctl-row" + (d.active ? "" : " off") },
        h("div", { class: "ctl-who" },
          h("span", { class: "swatch", style: "background:" + colorOf(sid) }),
          h("div", null, h("b", null, st.info.name), h("div", { class: "muted" }, st.info.role || ""),
            h("div", { class: "muted small" }, (st.info.cluster ? "Runs on " + st.info.cluster.charAt(0).toUpperCase() + st.info.cluster.slice(1) + " \u00b7 " : "") + live.text + (last && last.model ? " \u00b7 last cycle on " + last.model + (last.effort ? " (" + last.effort + ")" : "") : "")))),
        h("div", { class: "ctl-switches" },
          h("label", { class: "ctl-active", for: "ctl-" + sid }, sw, h("span", null, d.active ? "Active" : "Off")),
          h("label", { class: "ctl-active", for: "ctl-r-" + sid }, rs, h("span", null, d.research ? "Own research" : "Only my tasks"))),
        h("div", { class: "ctl-model" }, eng, seg),
        h("p", { class: "ctl-note" }, (d.research
          ? "Own research on: between your tasks it reads papers, re-analyses results and proposes ideas and directions. "
          : "Own research off: it only does the tasks and tests you give it, and sleeps when they are done. ") + ENGINE_NOTE[d.engine] +
          ((d.engine === "openai" ? OPENAI_QUALITY_NOTE : QUALITY_NOTE)[d.quality] || ""))));
    }

    saveBtn.addEventListener("click", async () => {
      ctlSaving = true; render();
      try {
        const out = { updated: new Date().toISOString(), students: {} };
        model.order.forEach((sid) => { out.students[sid] = { active: ctlDraft[sid].active, research: ctlDraft[sid].research, quality: ctlDraft[sid].quality, engine: ctlDraft[sid].engine }; });
        await source.putFile("control.json", b64utf8(JSON.stringify(out, null, 2) + "\n"), "supervisor: student controls");
        model.control = out;
        ctlDraft = null;
        toast("Saved. The students follow it within 2 minutes; a cycle already running finishes first.");
        refresh(true);
      } catch (e) {
        toast("Could not save: " + e.message);
      } finally {
        ctlSaving = false; render();
      }
    });
    resetBtn.addEventListener("click", () => { ctlDraft = null; render(); });

    frag.appendChild(h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "Control"), h("span", { class: "row-gap" }, bulk(true), bulk(false))),
      h("p", { class: "note", style: "margin-top:0" }, "Switch a student off and it uses no tokens: no cycles at all, not even for your messages or finished jobs. " +
        "Its cluster jobs keep running, and everything waiting is handled when you switch it back on. Engine and quality choose the model for each student's next cycles; a switch of engine keeps everything the student knows."),
      list,
      h("div", { class: "ctl-actions" }, resetBtn, saveBtn)));
    frag.appendChild(planSection());
    return frag;
  }

  function renderUsage() {
    const frag = document.createDocumentFragment();
    frag.appendChild(planSection());
    const all = model.order.map((sid) => model.students[sid]);
    const u7 = all.flatMap((st) => usageSince(st, 7));
    const tiles = h("div", { class: "tiles" },
      h("div", { class: "tile" }, h("b", null, fmtInt(u7.filter((u) => u.outcome !== "usage_limit").length)), h("span", null, "Claude cycles, 7 days")),
      h("div", { class: "tile" }, h("b", null, fmtK(u7.reduce((a, u) => a + (u.output_tokens || 0), 0))), h("span", null, "Output tokens, 7 days")),
      h("div", { class: "tile" }, h("b", null, fmtInt(u7.filter((u) => u.outcome === "usage_limit").length)), h("span", null, "Usage-limit hits, 7 days")),
      h("div", { class: "tile" }, h("b", null, fmtH(all.reduce((a, st) => a + coreHours(st, 7), 0))), h("span", null, "Core-hours, 7 days")));
    frag.appendChild(h("section", null, h("div", { class: "section-head" }, h("h2", null, "Usage")), tiles));
    frag.appendChild(h("section", null, usageCharts(model.order, 14)));

    const per = (st, d) => {
      const u = usageSince(st, d);
      return [u.filter((x) => x.outcome !== "usage_limit").length, u.reduce((a, x) => a + (x.output_tokens || 0), 0),
        u.filter((x) => x.outcome === "usage_limit").length, u.reduce((a, x) => a + (x.cost_usd || 0), 0), coreHours(st, d)];
    };
    const rows = [];
    for (const st of all) {
      for (const [d, lab] of [[1, "24 h"], [7, "7 days"], [30, "30 days"]]) {
        const v = per(st, d);
        rows.push(h("tr", null, h("td", null, d === 1 ? who(st.info.id) : ""), h("td", null, lab),
          h("td", { class: "r" }, fmtInt(v[0])), h("td", { class: "r" }, fmtK(v[1])), h("td", { class: "r" }, fmtInt(v[2])),
          h("td", { class: "r" }, "$" + v[3].toFixed(2)), h("td", { class: "r" }, fmtH(v[4]))));
      }
    }
    frag.appendChild(h("section", null,
      h("div", { class: "section-head" }, h("h2", null, "By student")),
      h("div", { class: "table-wrap" }, h("table", { class: "data" },
        h("thead", null, h("tr", null, h("th", null, "Student"), h("th", null, "Period"), h("th", { class: "r" }, "Cycles"), h("th", { class: "r" }, "Output tokens"),
          h("th", { class: "r" }, "Limit hits"), h("th", { class: "r" }, "API-equivalent cost"), h("th", { class: "r" }, "Core-hours"))),
        h("tbody", null, rows))),
      h("p", { class: "note" }, (model.lab.max_cycles_per_day ? "Each student runs at most " + model.lab.max_cycles_per_day +
        " cycles a day (your messages are always answered). " : "There is no daily cycle limit: the students work until your Claude usage limit is reached. ") +
        "Jobs above " + (model.lab.core_cap || 192) +
        " cores need your approval. The Pro plan's usage limits are not published as numbers, so watch the limit hits: when a limit is hit the student waits for the reset and retries on its own. The cost column is the API price Claude Code reports for the same work. It is shown for comparison, it is not billed on a subscription.")));
    return frag;
  }

  // ------------------------------------------------------------ shell
  // Clicking Attach moves focus out of the text box; without these checks the auto-refresh rebuilt the
  // message box while the file picker was open and the draft and chosen files were lost.
  let pickerOpenUntil = 0;
  // Re-rendering is safe while typing: every keystroke is saved as a draft and the box, cursor and focus are
  // restored after the update, so new messages appear live like in a chat. Only an open file picker or a chosen
  // but unsent file holds the update back (a file cannot be restored).
  function editing() {
    if (Date.now() < pickerOpenUntil) return true;
    for (const f of document.querySelectorAll('.composer input[type="file"]')) if (f.files && f.files.length) return true;
    return false;
  }
  // Auto-refresh only (not navigation): also wait while a message box holds unsent text or files.
  function hasDraft() {
    return editing();
  }
  function go(page) {
    if (location.hash !== "#" + page) location.hash = page;
    else render();
  }
  function scrollToReport(rid) {
    requestAnimationFrame(() => {
      const n = document.getElementById("r-" + rid);
      if (n) n.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  function readHash() {
    const p = (location.hash || "").replace(/^#/, "");
    view.page = p || "overview";
  }
  let toastTimer = 0;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 5000);
  }
  function setSyncing(on) {
    document.getElementById("refresh").classList.toggle("spin", on);
  }
  function updateSync() {
    const el = document.getElementById("sync");
    if (!source) { el.textContent = ""; return; }
    el.textContent = source.demo ? "Demo data" : model ? "Checked " + rel(new Date(model.checkedAt).toISOString()) : "";
  }

  function renderTabs() {
    const tabs = document.getElementById("tabs");
    tabs.textContent = "";
    if (!source) { document.title = "Potsis Lab"; return; }
    const items = model ? attentionItems() : [];
    const mk = (id, label, extra) => h("a", { class: "tab", href: "#" + id, "aria-current": view.page === id ? "page" : null }, extra, label);
    tabs.appendChild(mk("overview", "Overview", items.length ? h("span", { class: "badge", title: items.length + " item(s) need you" }, items.length) : null));
    if (model) {
      for (const sid of model.order) {
        const st = model.students[sid];
        const s = st.status || {};
        const live = liveness(st);
        const tone = live.kind === "offline" || (s.alert && ALERTS[s.alert.kind] && ALERTS[s.alert.kind].tone === "critical") ? "critical"
          : (STATE[s.state] || {}).tone || "";
        tabs.appendChild(mk(sid, st.info.name, h("span", { class: "dot " + tone, title: (STATE[s.state] || {}).label || "" })));
      }
    }
    tabs.appendChild(mk("assistant", "Lab Assistant"));
    tabs.appendChild(mk("control", "Control"));
    tabs.appendChild(mk("usage", "Usage"));
    document.title = (items.length ? "(" + items.length + ") " : "") + ((model && model.lab.lab_name) || "Potsis Lab");
  }

  function renderWelcome() {
    const logo = document.querySelector(".brand svg").cloneNode(true);
    logo.setAttribute("width", "56");
    logo.setAttribute("height", "56");
    return h("section", { class: "welcome" },
      logo,
      h("h1", null, "Potsis Lab"),
      h("p", { class: "muted" }, "Private research group site."),
      h("button", { class: "btn primary", type: "button", onclick: openSettings }, "Connect"));
  }

  function render(force) {
    if (!force && editing()) { pendingRender = true; return; }
    pendingRender = false;
    const fa = document.activeElement && document.activeElement.tagName === "TEXTAREA" ? document.activeElement : null;
    const focusId = fa ? fa.id : "", selA = fa ? fa.selectionStart : 0, selB = fa ? fa.selectionEnd : 0;
    readHash();
    document.body.classList.toggle("signed-out", !source);
    document.getElementById("demo-bar").hidden = !(source && source.demo);
    renderTabs();
    updateSync();
    renderPlan();
    const y = window.scrollY;
    prevDiscKey = discKey;
    discKey = null;
    main.textContent = "";
    if (!source) {
      main.appendChild(renderWelcome());
      return;
    }
    if (!model) {
      main.appendChild(h("div", { class: "loading" }, "Loading the lab"));
      return;
    }
    if (view.page !== "control" && !ctlSaving) ctlDraft = null;
    if (view.page === "usage") main.appendChild(renderUsage());
    else if (view.page === "control") main.appendChild(renderControl());
    else if (view.page === "assistant") main.appendChild(renderAssistant());
    else if (model.students[view.page]) main.appendChild(renderStudent(view.page));
    else { view.page = "overview"; main.appendChild(renderOverview()); }
    window.scrollTo(0, y);
    if (focusId) {
      const t = document.getElementById(focusId);
      if (t) { t.focus({ preventScroll: true }); try { t.setSelectionRange(selA, selB); } catch (e) { /* ignore */ } }
    }
  }

  async function refresh(force) {
    try {
      const changed = await load(force);
      if ((changed || force) && hasDraft()) { pendingRender = true; renderTabs(); updateSync(); }
      else if (changed || force) render();
      else { renderTabs(); updateSync(); }
    } catch (e) {
      updateSync();
      toast(e.message);
      if (!model) {
        main.textContent = "";
        main.appendChild(h("div", { class: "empty" }, h("p", null, "Could not load the lab: " + e.message),
          h("button", { class: "btn primary", type: "button", onclick: openSettings }, "Open settings")));
      }
    }
  }

  // ------------------------------------------------------------ settings
  function getConfig() {
    try { return JSON.parse(safeStore("get", CFG_KEY) || "null"); } catch (e) { return null; }
  }
  function openSettings() {
    const c = getConfig() || {};
    document.getElementById("cfg-owner").value = c.owner || "";
    document.getElementById("cfg-repo").value = c.repo || "potsis-lab-data";
    document.getElementById("cfg-branch").value = c.branch || "main";
    document.getElementById("cfg-token").value = c.token || "";
    document.getElementById("cfg-err").hidden = true;
    document.getElementById("settings").showModal();
  }
  async function saveSettings() {
    const c = {
      owner: document.getElementById("cfg-owner").value.trim(),
      repo: document.getElementById("cfg-repo").value.trim(),
      branch: document.getElementById("cfg-branch").value.trim() || "main",
      token: document.getElementById("cfg-token").value.trim(),
    };
    const err = document.getElementById("cfg-err");
    if (!c.owner || !c.repo || !c.token) { err.textContent = "Fill in the owner, the repository and the token."; err.hidden = false; return; }
    const test = new GitHubSource(c);
    const btn = document.getElementById("cfg-save");
    btn.disabled = true;
    try {
      await test.head();
      safeStore("set", CFG_KEY, JSON.stringify(c));
      source = test;
      model = null;
      lastSha = "";
      document.getElementById("settings").close();
      render();
      await refresh(true);
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }
  function useDemo() {
    if (!window.LabDemo) {
      source = null;
      model = null;
      render();
      return;
    }
    source = new DemoSource(window.LabDemo());
    model = null;
    lastSha = "";
    const dlg = document.getElementById("settings");
    if (dlg.open) dlg.close();
    render();
    refresh(true);
  }
  function disconnect() {
    safeStore("del", CFG_KEY);
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && k.startsWith("potsislab:blob:")) localStorage.removeItem(k);
      }
    } catch (e) { /* nothing cached */ }
    useDemo();
  }

  // ------------------------------------------------------------ boot
  function boot() {
    document.getElementById("refresh").addEventListener("click", () => refresh(true));
    document.getElementById("open-settings").addEventListener("click", openSettings);
    document.getElementById("demo-connect").addEventListener("click", openSettings);
    document.getElementById("cfg-save").addEventListener("click", saveSettings);
    document.getElementById("cfg-demo").addEventListener("click", useDemo);
    document.getElementById("cfg-disconnect").addEventListener("click", disconnect);
    document.getElementById("cfg-cancel").addEventListener("click", () => document.getElementById("settings").close());
    document.getElementById("cfg-demo").hidden = !window.LabDemo;
    document.getElementById("lb-close").addEventListener("click", () => document.getElementById("lightbox").close());
    document.getElementById("lightbox").addEventListener("click", (e) => { if (e.target.id === "lightbox") e.target.close(); });
    window.addEventListener("hashchange", () => { chatSeen = -1; render(); window.scrollTo(0, 0); });
    // keep the student tabs pinned just under the (variable-height) site header
    const topEl = document.querySelector("header.top");
    const setTopH = () => { if (topEl) document.documentElement.style.setProperty("--top-h", topEl.offsetHeight + "px"); };
    setTopH();
    window.addEventListener("resize", setTopH);
    if (window.ResizeObserver && topEl) new ResizeObserver(setTopH).observe(topEl);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && source && !source.demo) refresh(false); });
    setInterval(() => {
      if (document.visibilityState === "visible" && source && !source.demo) refresh(false);
      else updateSync();
    }, REFRESH_MS);

    const c = getConfig();
    if (c && c.owner && c.token) {
      source = new GitHubSource(c);
      render();
      refresh(true);
    } else {
      useDemo();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
