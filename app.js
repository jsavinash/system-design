/* Grokking Modern System Design — Study Guide app */
(function () {
  "use strict";

  let DATA = null;
  const LS_DONE = "gmsd.done.v1";
  const LS_THEME = "gmsd.theme.v1";
  let done = loadSet(LS_DONE);

  const $ = (id) => document.getElementById(id);
  const nav = $("nav"), content = $("content"), crumb = $("breadcrumb");
  const search = $("search"), searchResults = $("searchResults");
  const overlay = $("overlay"), sidebar = $("sidebar");

  // ---------- helpers ----------
  function loadSet(key) {
    try { return new Set(JSON.parse(localStorage.getItem(key) || "[]")); }
    catch (e) { return new Set(); }
  }
  function saveSet(key, set) {
    localStorage.setItem(key, JSON.stringify([...set]));
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  // Minimal inline markdown: **bold**, *em*, `code`, [text](url), ![alt](src)
  function inline(md) {
    // Pull out LaTeX formulas \( ... \) before escaping, render via KaTeX later.
    const formulas = [];
    let s = String(md).replace(/\\\((.+?)\\\)/g, (m, tex) => {
      formulas.push(tex);
      return `\u0000F${formulas.length - 1}\u0000`;
    });
    s = esc(s);
    s = s.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, alt, src) =>
      `<figure><img src="${src}" alt="${alt}" loading="lazy"><figcaption>${alt || "diagram"}</figcaption></figure>`);
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, t, u) => {
      if (/^https?:/.test(u)) return `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
      if (u === "#/" || /^#\/\d+\/\d+$/.test(u)) return `<a href="${u}" class="int-link">${t}</a>`;
      return t;
    });
    s = s.replace(/`([^`]+)`/g, (m, c) => `<code>${c}</code>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, (m, b) => `<strong>${b}</strong>`);
    s = s.replace(/\*([^*]+)\*/g, (m, i) => `<em>${i}</em>`);
    // Reinsert formula spans (data-tex holds raw LaTeX; rendered after DOM insert).
    s = s.replace(/\u0000F(\d+)\u0000/g, (m, i) => {
      const tex = formulas[+i];
      return `<span class="tex" data-tex="${esc(tex)}"></span>`;
    });
    return s;
  }

  // Render all [data-tex] spans within a root element using KaTeX.
  function renderTex(root) {
    if (typeof katex === "undefined") return;
    root.querySelectorAll("[data-tex]").forEach((el) => {
      try { katex.render(el.dataset.tex, el, { throwOnError: false, displayMode: false }); }
      catch (e) { el.textContent = el.dataset.tex; }
    });
  }

  // ---------- build index of lessons ----------
  const lessons = []; // {chapIdx, chapName, chapNum, idx, name, title, slug, blocks}
  function buildIndex() {
    DATA.forEach((ch, ci) => {
      ch.lessons.forEach((l, li) => {
        lessons.push({ ci, li, ch, lesson: l });
      });
    });
  }
  function lessonKey(ci, li) { return ci + ":" + li; }

  // ---------- render blocks ----------
  function renderBlocks(blocks) {
    let html = "";
    let listDepth = 0;   // number of currently open <ul>
    let liOpen = false;  // whether an <li> is left open to receive a sublist
    const closeLi = () => { if (liOpen) { html += "</li>"; liOpen = false; } };
    const closeList = () => {
      closeLi();
      while (listDepth > 0) { html += "</ul>"; listDepth--; }
    };
    // Open/close <ul> levels so the next <li> sits at `depth` (0-based),
    // nesting a sublist inside the previous <li> when going deeper.
    const startLi = (depth) => {
      const target = depth + 1; // an li at `depth` lives inside depth+1 open <ul>s
      if (liOpen && target > listDepth) {
        while (listDepth < target) { html += "<ul>"; listDepth++; }
      } else {
        if (liOpen) closeLi();
        while (listDepth > target) { html += "</ul>"; listDepth--; }
        while (listDepth < target) { html += "<ul>"; listDepth++; }
      }
      html += "<li>";
      liOpen = true;
    };
    for (const b of blocks) {
      switch (b.t) {
        case "h1": closeList(); break; // title rendered separately
        case "h2": closeList(); html += `<h2 id="${slug(b.text)}">${inline(b.text)}</h2>`; break;
        case "h3": closeList(); html += `<h3 id="${slug(b.text)}">${inline(b.text)}</h3>`; break;
        case "h4": closeList(); html += `<h4 id="${slug(b.text)}">${inline(b.text)}</h4>`; break;
        case "p": closeList(); html += `<p>${inline(b.html)}</p>`; break;
        case "li":
          startLi(b.depth || 0);
          html += inline(b.html);
          break;
        case "quote": closeList(); html += `<blockquote>${inline(b.html)}</blockquote>`; break;
        case "pre": closeList(); html += `<pre><code>${esc(b.text)}</code></pre>`; break;
        case "table": {
          closeList();
          const rows = b.rows || [];
          if (rows.length) {
            html += '<div class="table-wrap"><table><thead><tr>' + rows[0].map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>";
            for (let i = 1; i < rows.length; i++) {
              html += "<tr>" + rows[i].map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>";
            }
            html += "</tbody></table></div>";
          }
          break;
        }
        case "img": closeList(); html += `<figure><img src="${b.src}" alt="${esc(b.alt || "diagram")}" loading="lazy"><figcaption>${esc(b.alt || "diagram")}</figcaption></figure>`; break;
      }
    }
    closeList();
    return html;
  }
  function slug(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  }

  // ---------- navigation ----------
  function buildNav() {
    nav.innerHTML = "";
    DATA.forEach((ch, ci) => {
      if (ci > 0) {
        const sep = document.createElement("div");
        sep.className = "chapter-sep";
        nav.appendChild(sep);
      }
      const div = document.createElement("div");
      div.className = "chapter";
      div.dataset.ci = ci;
      const head = document.createElement("div");
      head.className = "chapter-head";
      head.setAttribute("role", "button");
      head.innerHTML = `<div class="chapter-head-inner">` +
        `<h5 class="chapter-h5"><span class="chapter-num">${ch.num}.</span><span class="chapter-name">${esc(ch.name)}</span></h5>` +
        `<span class="chapter-caret"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg></span>` +
        `</div>`;
      head.addEventListener("click", () => div.classList.toggle("open"));
      const list = document.createElement("div");
      list.className = "chapter-lessons";
      ch.lessons.forEach((l, li) => {
        const a = document.createElement("div");
        a.className = "lesson-link";
        a.dataset.ci = ci; a.dataset.li = li;
        const isDone = done.has(lessonKey(ci, li));
        if (isDone) a.classList.add("done");
        let icon;
        if (l.premium) {
          icon = `<span class="premium-badge">Premium</span>`;
        } else if (l.locked) {
          icon = `<span class="dot-wrap lock"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 8h-1V6A5 5 0 007 6v2H6a2 2 0 00-2 2v10c0 1.1.9 2 2 2h12a2 2 0 002-2V10a2 2 0 00-2-2zM9 6a3 3 0 116 0v2H9V6zm9 14H6V10h12v10zm-6-3c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"/></svg></span>`;
        } else {
          icon = `<span class="dot-wrap"><span class="dot"></span></span>`;
        }
        a.innerHTML = `<span class="lesson-inner">` +
          icon +
          `<span class="lbl">${esc(l.title || l.name)}</span>` +
          `</span>`;
        a.addEventListener("click", () => go(ci, li));
        list.appendChild(a);
      });
      div.appendChild(head);
      div.appendChild(list);
      nav.appendChild(div);
    });
  }

  function setActive(ci, li) {
    document.querySelectorAll(".lesson-link.active").forEach((e) => e.classList.remove("active"));
    const el = nav.querySelector(`.lesson-link[data-ci="${ci}"][data-li="${li}"]`);
    if (el) {
      el.classList.add("active");
      const chap = el.closest(".chapter");
      if (chap) chap.classList.add("open");
      el.scrollIntoView({ block: "nearest" });
    }
  }

  // ---------- routing ----------
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    if (!h) return null;
    const m = h.match(/^(\d+)\/(\d+)$/);
    if (m) return { ci: +m[1], li: +m[2] };
    return null;
  }
  function go(ci, li) {
    location.hash = `#/${ci}/${li}`;
  }

  // ---------- quiz ----------
  function renderQuiz(quiz) {
    const items = quiz.map((q, qi) => {
      const opts = q.options.map((o) => {
        const inner = (o.t ? `<span class="qo-t">${inline(o.t)}</span>` : "") +
          (o.img ? `<img class="qo-img" src="${o.img}" alt="option ${o.k}" loading="lazy">` : "");
        return `<button class="quiz-opt" data-k="${o.k}"><span class="qo-k">${o.k}</span>${inner}</button>`;
      }).join("");
      return `<div class="quiz-item" data-qi="${qi}">` +
        `<div class="quiz-q"><span class="quiz-num">Q${qi + 1}</span><span class="quiz-qtext">${inline(q.q)}</span></div>` +
        `<div class="quiz-opts">${opts}</div>` +
        (q.multi ? `<button class="quiz-check" hidden>Check answer</button>` : "") +
        `<div class="quiz-exp" hidden></div>` +
        `</div>`;
    }).join("");
    return `<section class="quiz">` +
      `<div class="quiz-head"><h2>Quiz</h2><span class="quiz-progress">0 / ${quiz.length} correct</span></div>` +
      `<div class="quiz-list">${items}</div>` +
      `<div class="quiz-foot"><button class="quiz-reset">↺ Reset quiz</button></div>` +
      `</section>`;
  }

  function initQuiz(root, quiz) {
    const section = root.querySelector(".quiz");
    if (!section) return;
    const prog = section.querySelector(".quiz-progress");
    const items = [...section.querySelectorAll(".quiz-item")];
    const states = items.map(() => ({ picked: new Set(), checked: false }));
    const total = quiz.length;
    function updateScore() {
      let c = 0;
      states.forEach((s, i) => {
        const ans = quiz[i].answer;
        if (s.checked && s.picked.size === ans.length && ans.every((a) => s.picked.has(a))) c++;
      });
      prog.textContent = `${c} / ${total} correct`;
    }
    items.forEach((item, qi) => {
      const q = quiz[qi], st = states[qi];
      const opts = [...item.querySelectorAll(".quiz-opt")];
      const checkBtn = item.querySelector(".quiz-check");
      const exp = item.querySelector(".quiz-exp");
      function reveal() {
        st.checked = true;
        opts.forEach((op) => {
          const k = op.dataset.k;
          op.classList.remove("sel");
          if (q.answer.includes(k)) op.classList.add("correct");
          if (st.picked.has(k) && !q.answer.includes(k)) op.classList.add("wrong");
        });
        const notes = q.options.filter((o) => o.exp).map((o) => `<b>${o.k}.</b> ${esc(o.exp)}`);
        if (notes.length) { exp.innerHTML = notes.join("<br>"); exp.hidden = false; }
        if (checkBtn) checkBtn.hidden = true;
        updateScore();
      }
      opts.forEach((op) => op.addEventListener("click", () => {
        if (st.checked) return;
        const k = op.dataset.k;
        if (q.multi) {
          if (st.picked.has(k)) { st.picked.delete(k); op.classList.remove("sel"); }
          else { st.picked.add(k); op.classList.add("sel"); }
          if (checkBtn) checkBtn.hidden = st.picked.size === 0;
        } else {
          st.picked.clear(); st.picked.add(k);
          opts.forEach((o) => o.classList.remove("sel"));
          op.classList.add("sel");
          reveal();
        }
      }));
      if (checkBtn) checkBtn.addEventListener("click", () => { if (st.picked.size) reveal(); });
    });
    const reset = section.querySelector(".quiz-reset");
    if (reset) reset.addEventListener("click", () => {
      states.forEach((st) => { st.picked.clear(); st.checked = false; });
      items.forEach((item) => {
        item.querySelectorAll(".quiz-opt").forEach((op) => op.classList.remove("sel", "correct", "wrong"));
        const e = item.querySelector(".quiz-exp"); if (e) { e.hidden = true; e.innerHTML = ""; }
        const cb = item.querySelector(".quiz-check"); if (cb) cb.hidden = true;
      });
      updateScore();
    });
  }

  function render(ci, li) {
    const ch = DATA[ci], l = ch.lessons[li];
    document.getElementById("lessonFooter").style.display = "flex";
    document.getElementById("contentScroll").scrollTop = 0;
    const idx = lessons.findIndex((x) => x.ci === ci && x.li === li);
    const isDone = done.has(lessonKey(ci, li));
    crumb.innerHTML =
      `<a href="#/">Home</a><span class="sep">›</span>` +
      `<a href="#/">Courses</a><span class="sep">›</span>` +
      `<span class="current">Ch ${ch.num} · ${esc(ch.name)}</span><span class="sep">›</span>` +
      `<span class="current">${esc(l.title || l.name)}</span>`;
    content.innerHTML = `<div class="content-inner">` +
      `<h1>${esc(l.title || l.name)}</h1>` +
      renderBlocks(l.blocks) +
      (l.quiz ? renderQuiz(l.quiz) : "") +
      `</div>`;
    renderTex(content);
    if (l.quiz) initQuiz(content, l.quiz);
    setActive(ci, li);
    updateFooter(idx, ci, li, isDone);
    closeSidebar();
    document.title = (l.title || l.name) + " — System Design Study Guide";
  }

  function renderCover() {
    document.getElementById("lessonFooter").style.display = "none";
    document.getElementById("contentScroll").scrollTop = 0;
    crumb.innerHTML = `<a href="#/">Home</a><span class="sep">›</span><a href="#/">Courses</a><span class="sep">›</span><span class="current">Grokking Modern System Design Interview</span>`;
    const totalLessons = lessons.length;
    const doneCount = done.size;
    let cards = "";
    DATA.forEach((ch, ci) => {
      cards += `<button class="cover-card" data-ci="${ci}">` +
        `<div class="cn">Chapter ${ch.num}</div>` +
        `<div class="ct">${esc(ch.name)}</div>` +
        `<div class="cs">${ch.lessons.length} lesson${ch.lessons.length > 1 ? "s" : ""}</div>` +
        `</button>`;
    });
    content.innerHTML = `<div class="cover">` +
      `<h1>Grokking Modern System Design</h1>` +
      `<p class="tagline">A complete, self-paced study guide for engineers &amp; managers — from core building blocks to full real-world system designs.</p>` +
      `<div class="cover-stats">` +
        `<div class="stat"><div class="n">${DATA.length}</div><div class="l">Chapters</div></div>` +
        `<div class="stat"><div class="n">${totalLessons}</div><div class="l">Lessons</div></div>` +
        `<div class="stat"><div class="n">${doneCount}</div><div class="l">Completed</div></div>` +
      `</div>` +
      `<h2>Course contents</h2>` +
      `<div class="cover-grid">${cards}</div>` +
      `</div>`;
    document.getElementById("contentScroll").scrollTop = 0;
    content.querySelectorAll(".cover-card").forEach((c) =>
      c.addEventListener("click", () => {
        const ci = +c.dataset.ci;
        // open first lesson of chapter
        go(ci, 0);
      }));
    document.title = "Grokking Modern System Design — Study Guide";
    closeSidebar();
  }

  function updateFooter(idx, ci, li, isDone) {
    const prev = $("prevBtn"), next = $("nextBtn");
    prev.disabled = idx <= 0;
    next.disabled = idx >= lessons.length - 1;
    // Populate prev/next with lesson titles (Educative-style)
    if (idx > 0) {
      const p = lessons[idx - 1].lesson;
      prev.innerHTML = `<span class="nb-label">← Previous</span><span class="nb-title">${esc(p.title || p.name)}</span>`;
    } else {
      prev.innerHTML = `<span class="nb-label">← Previous</span>`;
    }
    if (idx < lessons.length - 1) {
      const n = lessons[idx + 1].lesson;
      next.innerHTML = `<span class="nb-label">Next →</span><span class="nb-title">${esc(n.title || n.name)}</span>`;
    } else {
      next.innerHTML = `<span class="nb-label">Next →</span>`;
    }
    const mark = $("markBtn");
    mark.textContent = isDone ? "✓ Completed" : "Mark as complete";
    mark.classList.toggle("done", isDone);
  }

  // ---------- progress ----------
  function updateProgress() {
    const total = lessons.length, d = done.size;
    const pct = total ? Math.round((d / total) * 100) : 0;
    const pctEl = $("progressPct");
    if (pctEl) pctEl.textContent = pct + "%";
    const bar = $("progressBar");
    if (bar) bar.style.width = pct + "%";
    const reset = $("resetBtn");
    if (reset) reset.disabled = d === 0;
  }

  // ---------- search ----------
  function buildSearchIndex() {
    // simple: title + name + block text (lowercased) per lesson, lazy
    return lessons.map((x, i) => {
      const parts = [x.lesson.title, x.lesson.name, x.ch.name];
      for (const b of x.lesson.blocks) {
        if (b.text) parts.push(b.text);
        if (b.html) parts.push(b.html.replace(/<[^>]+>/g, ""));
      }
      return { i, ci: x.ci, li: x.li, title: x.lesson.title || x.lesson.name, chap: x.ch.name, text: parts.join(" ").toLowerCase() };
    });
  }
  let searchIdx = null;
  function runSearch(q) {
    if (!searchIdx) searchIdx = buildSearchIndex();
    q = q.trim().toLowerCase();
    if (!q) { searchResults.hidden = true; return; }
    const terms = q.split(/\s+/);
    const hits = [];
    for (const e of searchIdx) {
      let ok = true;
      for (const t of terms) if (!e.text.includes(t)) { ok = false; break; }
      if (ok) hits.push(e);
      if (hits.length >= 30) break;
    }
    if (!hits.length) {
      searchResults.innerHTML = `<div class="sr-empty">No lessons match “${esc(q)}”.</div>`;
    } else {
      searchResults.innerHTML = hits.map((h) =>
        `<div class="sr-item" data-ci="${h.ci}" data-li="${h.li}">` +
        `<div class="sr-chap">${esc(h.chap)}</div>` +
        `<div class="sr-title">${esc(h.title)}</div></div>`).join("");
      searchResults.querySelectorAll(".sr-item").forEach((it) =>
        it.addEventListener("click", () => {
          go(+it.dataset.ci, +it.dataset.li);
          search.value = ""; searchResults.hidden = true;
        }));
    }
    searchResults.hidden = false;
  }

  // ---------- theme ----------
  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    const btn = $("themeToggle");
    if (btn) {
      const icon = btn.querySelector(".theme-icon");
      const label = btn.querySelector(".theme-label");
      if (icon) icon.textContent = t === "dark" ? "☀" : "☾";
      if (label) label.textContent = t === "dark" ? "Light mode" : "Dark mode";
    }
    localStorage.setItem(LS_THEME, t);
  }

  // ---------- sidebar mobile ----------
  function openSidebar() { sidebar.classList.add("open"); overlay.hidden = false; }
  function closeSidebar() { sidebar.classList.remove("open"); overlay.hidden = true; }

  // ---------- wire events ----------
  function wire() {
    $("themeToggle").addEventListener("click", () => {
      const cur = document.documentElement.getAttribute("data-theme");
      applyTheme(cur === "dark" ? "light" : "dark");
    });
    const fmb = $("floatingMenuBtn");
    if (fmb) fmb.addEventListener("click", openSidebar);
    overlay.addEventListener("click", closeSidebar);

    $("prevBtn").addEventListener("click", () => {
      const idx = lessons.findIndex((x) => location.hash === `#/${x.ci}/${x.li}`);
      if (idx > 0) go(lessons[idx - 1].ci, lessons[idx - 1].li);
    });
    $("nextBtn").addEventListener("click", () => {
      const idx = lessons.findIndex((x) => location.hash === `#/${x.ci}/${x.li}`);
      if (idx < lessons.length - 1) go(lessons[idx + 1].ci, lessons[idx + 1].li);
    });
    $("markBtn").addEventListener("click", () => {
      const r = parseHash();
      if (!r) return;
      const key = lessonKey(r.ci, r.li);
      if (done.has(key)) done.delete(key); else done.add(key);
      saveSet(LS_DONE, done);
      // update nav dot
      const el = nav.querySelector(`.lesson-link[data-ci="${r.ci}"][data-li="${r.li}"]`);
      if (el) el.classList.toggle("done", done.has(key));
      updateProgress();
      updateFooter(lessons.findIndex((x) => x.ci === r.ci && x.li === r.li), r.ci, r.li, done.has(key));
    });

    const resetBtn = $("resetBtn");
    if (resetBtn) resetBtn.addEventListener("click", () => {
      if (done.size === 0) return;
      done.clear();
      saveSet(LS_DONE, done);
      document.querySelectorAll(".lesson-link.done").forEach((e) => e.classList.remove("done"));
      updateProgress();
      const r = parseHash();
      if (r) updateFooter(lessons.findIndex((x) => x.ci === r.ci && x.li === r.li), r.ci, r.li, false);
    });

    search.addEventListener("input", () => runSearch(search.value));
    search.addEventListener("focus", () => { if (search.value) runSearch(search.value); });
    document.addEventListener("click", (e) => {
      if (!searchResults.contains(e.target) && e.target !== search) searchResults.hidden = true;
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== search) { e.preventDefault(); search.focus(); }
      if (e.key === "Escape") { searchResults.hidden = true; closeSidebar(); search.blur(); closeZoom(); }
    });

    // Image zoom (like Educative's "Zoom image")
    content.addEventListener("click", (e) => {
      if (e.target.tagName === "IMG") openZoom(e.target.src, e.target.alt);
    });

    window.addEventListener("hashchange", route);
  }

  function openZoom(src, alt) {
    closeZoom();
    const ov = document.createElement("div");
    ov.className = "zoom-overlay";
    ov.id = "zoomOverlay";
    const img = document.createElement("img");
    img.src = src; img.alt = alt || "diagram";
    ov.appendChild(img);
    ov.addEventListener("click", closeZoom);
    document.body.appendChild(ov);
  }
  function closeZoom() {
    const ov = document.getElementById("zoomOverlay");
    if (ov) ov.remove();
  }

  function route() {
    const r = parseHash();
    if (r && DATA[r.ci] && DATA[r.ci].lessons[r.li]) render(r.ci, r.li);
    else renderCover();
    updateProgress();
  }

  // ---------- init ----------
  async function init() {
    const savedTheme = localStorage.getItem(LS_THEME);
    applyTheme(savedTheme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    try {
      const res = await fetch("content.json");
      DATA = await res.json();
    } catch (e) {
      content.innerHTML = `<div class="cover"><h1>Could not load content.json</h1><p>Serve this folder over HTTP (e.g. <code>python3 -m http.server</code>) and open index.html.</p></div>`;
      return;
    }
    buildIndex();
    buildNav();
    wire();
    route();
  }

  init();
})();