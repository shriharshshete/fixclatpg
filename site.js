"use strict";
const $ = (id) => document.getElementById(id),
  page = document.body.dataset.page,
  api = ["localhost", "127.0.0.1"].includes(location.hostname)
    ? "/api/"
    : "https://api.fixclatpg.in/api/",
  esc = (x) =>
    String(x ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;"),
  put = (id, s) => {
    if (id === "entry" && $("verifiedForm")) id = "verifiedForm";
    if ($(id)) $(id).innerHTML = s;
  },
  opts = (a) => a.map((x) => `<option>${esc(x)}</option>`).join(""),
  field = (k, t = k, type = "text", req = true) =>
    `<label>${esc(t)}<input name="${k}" type="${type}" ${req ? "required" : ""}></label>`,
  pick = (k, t, a) =>
    `<label>${t}<select required name="${k}"><option value="">Select</option>${opts(a)}</select></label>`,
  check = (k, t, req = false) =>
    `<label><input type="checkbox" name="${k}" ${req ? "required" : ""}> ${esc(t)}</label>`,
  hidden = (k, v) => `<input type="hidden" name="${k}" value="${esc(v)}">`,
  table = (head, rows) =>
    `<div class="scroll"><table><thead><tr>${head.map((x) => "<th>" + esc(x) + "</th>").join("")}</tr></thead><tbody>${rows.map((r) => "<tr>" + r.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>").join("")}</tbody></table></div>`,
  bars = (obj) =>
    Object.entries(obj)
      .map(
        ([k, n]) =>
          `<label>${esc(k)} · ${n}<meter max="${Math.max(1, ...Object.values(obj))}" value="${n}"></meter></label>`,
      )
      .join(""),
  cards = (obj) =>
    Object.entries(obj)
      .map(
        ([label, n]) => `<div class="card"><b>${esc(n)}</b>${esc(label)}</div>`,
      )
      .join(""),
  download = (filename, data, type = "text/plain") => {
    let a = document.createElement("a");
    a.download = filename;
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
let D,
  token = location.hash.slice(1);
if (["verify", "withdraw"].includes(page))
  history.replaceState(null, "", location.pathname);
$("menu").onclick = () => {
  $("drawer").hidden = !$("drawer").hidden;
  $("menu").setAttribute("aria-expanded", !$("drawer").hidden);
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("drawer").hidden) $("menu").click();
});
try {
  document.body.classList.toggle("dark", localStorage.theme === "dark");
} catch {}
$("theme").onclick = () =>
  (localStorage.theme = document.body.classList.toggle("dark")
    ? "dark"
    : "light");
if ($("search"))
  $("search").oninput = (e) =>
    document
      .querySelectorAll("article")
      .forEach(
        (a) =>
          (a.hidden = !a.textContent
            .toLowerCase()
            .includes(e.target.value.toLowerCase())),
      );
async function call(path, data) {
  const r = await fetch(api + path, {
    credentials: "include",
    ...(data ? { method: "POST", body: data } : {}),
    signal: AbortSignal.timeout(path === "public" ? 12000 : 45000),
  });
  if (!r.ok)
    throw Error(
      {
        403: "Authentication required or expired.",
        429: "Too many attempts. Try again later.",
        503: "Service unavailable. Check email, verification or scanner configuration.",
        413: "File too large.",
      }[r.status] ||
        "Check your fields, verification link or file. Links expire and can only be used once.",
    );
  return r.json();
}
function counts(d) {
  if (!$("total")) return;
  $("total").textContent = d.total.toLocaleString("en-IN");
  $("progress").value = d.total;
  put(
    "stats",
    cards({
      "Self-declared candidates": d.candidates,
      "Other supporters": d.total - d.candidates,
      "States & UTs": Object.keys(d.states).length,
      "Questions analysed": d.audit.length,
      "Documented objections": d.disputes.length,
      "Verified revisions": d.audit.filter(
        (x) => x.provisional && x.final !== x.provisional && x.final !== "X",
      ).length,
    }),
  );
  put(
    "steps",
    [100, 500, 1000, 2500, 5000, 10000, 25000]
      .map((x) => (d.total >= x ? "✓ " : "○ ") + x.toLocaleString("en-IN"))
      .join("　") +
      "<details><summary>Daily growth and state participation</summary>" +
      bars(d.days) +
      bars(d.states) +
      "</details>",
  );
  put(
    "wall",
    d.wall.map((x) => "<article>" + esc(x) + "</article>").join("") ||
      "No verified endorsements yet.",
  );
}
function records(d) {
  for (let k of [...Object.keys(config.fields), "voices"]) {
    put(
      k,
      d[k]
        .map(
          (r) =>
            '<article class="' +
            (k === "comparisons" ? "cards" : "") +
            '">' +
            Object.entries(r)
              .filter(([, v]) => v)
              .map(
                ([key, v]) =>
                  `<div><b>${esc(key)} </b>${key === "URL" && v.startsWith("https://") ? '<a href="' + esc(v) + '">Original source ↗</a>' : esc(v)}</div>`,
              )
              .join("") +
            "</article>",
        )
        .join("") || "<p>No reviewed entries available.</p>",
    );
  }
  put(
    "changes",
    table(
      ["Q", "Set", "Provisional", "Final"],
      d.audit
        .filter((x) => x.provisional && x.provisional !== x.final)
        .map((x) => [x.n, x.set, x.provisional, x.final]),
    ),
  );
  put(
    "bands",
    bars(
      Object.fromEntries(
        d.marks.map((r) => [
          r.year + " · " + r.band * 5 + " to <" + (r.band + 1) * 5,
          r.n,
        ]),
      ),
    ),
  );
  if ($("plots")) {
    let years = [2022, 2023, 2024, 2025, 2026, 2027],
      keys = config.fields.history.split(" ").slice(1, 10);
    put(
      "plots",
      table(
        ["Year", ...keys],
        years.map((y) => [
          y,
          ...keys.map(
            (k) => d.history.find((x) => +x.Year === y && x[k])?.[k] || "—",
          ),
        ]),
      ) +
        '<label>Plot<select id="metric">' +
        opts(keys) +
        '</select></label><div id="line"></div>',
    );
    $("metric").onchange = () => {
      let k = $("metric").value,
        a = years.map((y) => d.history.find((x) => +x.Year === y && x[k])?.[k]),
        max = Math.max(1, ...a.map((x) => Number(x) || 0));
      put(
        "line",
        '<svg viewBox="0 0 600 250" width="100%">' +
          a
            .map((x, i) => {
              let cx = 45 + i * 100,
                cy = 180 - (140 * x) / max;
              return (
                `<text x="${cx - 19}" y="230" fill="currentColor">${years[i]}</text>` +
                (isFinite(cy)
                  ? `<circle cx="${cx}" cy="${cy}" r="5" fill="#c6a15b"><title>${esc(x)}</title></circle>` +
                    (i && isFinite(+a[i - 1])
                      ? `<line x1="${cx - 100}" y1="${180 - (140 * a[i - 1]) / max}" x2="${cx}" y2="${cy}" stroke="currentColor"/>`
                      : "")
                  : "")
              );
            })
            .join("") +
          "</svg>",
      );
    };
    $("metric").onchange();
  }
}
const form = (path, body, label, cap = false) =>
    `<form data-path="${path}">${body}${cap ? '<div class="cf-turnstile" data-size="flexible" data-sitekey="' + esc(D.site) + '"></div>' : ""}<button>${label}</button><output role="status"></output></form>`,
  area = (k, t, req = true) =>
    `<label>${t}<textarea name="${k}" maxlength="6000" ${req ? "required" : ""}></textarea></label>`;
function entry() {
  if (!$("entry")) return;
  if (page === "admin") return admin();
  if (["withdraw", "verify"].includes(page) && !token)
    return put("entry", "Open the complete private link in your email.");
  if (["withdraw", "verify"].includes(page))
    return put(
      "entry",
      form(
        page,
        hidden("token", token) +
          (page === "verify"
            ? '<p><a target="_blank" rel="noopener" href="petition/">Read petition</a></p>' +
              check("endorse", config.consent, true)
            : ""),
        page === "verify"
          ? "Confirm my endorsement"
          : "Withdraw and erase my endorsement",
      ),
    );
  if (page === "petition") {
    put(
      "entry",
      form(
        "sign",
        "<h2>Sign the petition</h2><p>Email verification confirms mailbox control only. It cannot certify identity, candidate status or a legal digital signature.</p>" +
          hidden("v", config.version) +
          field("name", "Full name") +
          field("email", "Email", "email") +
          pick("state", "State or Union Territory", config.states) +
          pick("role", "Relationship to exam", config.roles) +
          field("typed", "Typed signature · repeat full name") +
          field("city", "City (optional)", "text", false) +
          field("university", "University (optional)", "text", false) +
          area("reason", "Reason for supporting (optional)", false) +
          '<label>Handwritten signature (optional, encrypted)</label><canvas id="pad" width="600" height="200"></canvas><button type="button" id="clear">Clear drawing</button>' +
          hidden("drawing", "") +
          check("consent", config.consent, true) +
          check("wall", "Display my first name and state publicly.") +
          check("updates", "Send me campaign updates by email.") +
          check("comment", "Publish my supporting comment after moderation.") +
          '<a href="privacy/">Privacy and withdrawal</a><br>',
        "Email verification link",
        true,
      ),
    );
    const c = $("pad"),
      ctx = c.getContext("2d"),
      input = c.closest("form").elements.drawing;
    const pt = (e) => [
      (e.offsetX * 600) / c.clientWidth,
      (e.offsetY * 200) / c.clientHeight,
    ];
    c.onpointerdown = (e) => {
      c.setPointerCapture(e.pointerId);
      ctx.beginPath();
      ctx.moveTo(...pt(e));
    };
    c.onpointermove = (e) => {
      if (c.hasPointerCapture(e.pointerId)) {
        ctx.lineWidth = 3;
        ctx.lineTo(...pt(e));
        ctx.stroke();
      }
    };
    c.onpointerup = () => (input.value = c.toDataURL());
    $("clear").onclick = () => {
      ctx.clearRect(0, 0, 600, 200);
      input.value = "";
    };
  } else {
    let inputs = {
      marks:
        pick("year", "Exam year", [2027, 2026, 2025, 2024, 2023, 2022]) +
        field("score", "Marks obtained") +
        field("air", "All India Rank", "number") +
        '<label>Optional cropped scorecard · cover all identifiers before upload<input type="file" name="file" accept="image/jpeg,image/png"></label>' +
        check(
          "redacted",
          "I removed names, photos, QR codes and all identifying numbers from this image.",
        ) +
        check("consent", "I consent to anonymous statistical analysis.", true),
      voices:
        pick("category", "Experience", [
          "Longest option",
          "Ambiguous questions",
          "Rank and marks",
          "Objections",
          "Financial impact",
          "Academic impact",
          "Preparation",
        ]) +
        area("body", "Your experience") +
        check("consent", "Allow anonymous publication after moderation.", true),
      submit:
        pick("category", "Evidence type", [
          "Question objection",
          "Judgment",
          "Legal research",
          "Statistics",
          "Irregularity",
          "Screenshot",
          "Official paper",
          "Answer key",
        ]) +
        area("body", "Details and source") +
        '<label>Optional PDF, JPG or PNG · 5 MB maximum<input type="file" name="file" accept=".pdf,.jpg,.jpeg,.png"></label>' +
        check("confidential", "Keep confidential"),
      privacy: area("body", "Deletion request"),
      contact:
        pick("category", "Contact topic", ["Correction", "Media", "General"]) +
        area("body", "Message"),
    };
    put(
      "entry",
      form(
        "submit/" + ({ submit: "evidence", privacy: "delete" }[page] || page),
        inputs[page],
        "Submit privately",
        true,
      ),
    );
  }
  if (!D.uploads) {
    const picker = document.querySelector("input[type=file]");
    if (picker)
      picker.parentNode.outerHTML =
        "<p>Attachments are paused while scanning is unavailable. You can submit text or marks without a file.</p>";
    document.querySelector('input[name="redacted"]')?.parentNode.remove();
  } else if (page === "marks") redact();
  let script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
  document.head.append(script);
}
document.addEventListener("submit", async (e) => {
  if(e.target.id==="communityForm")return;
  e.preventDefault();
  let f = e.target,
    p = f.dataset.path,
    o = f.querySelector("output"),
    b = f.querySelector("button:not([type])");
  if (
    f.elements.action?.value === "delete" &&
    !confirm("Permanently remove this record?")
  )
    return;
  b.disabled = true;
  o.textContent = "Sending…";
  try {
    const payload = new FormData(f);
    if (p === "submit/marks" && f.elements.file?.files.length) {
      if (!cleanCard) throw Error("Finish reviewing the redacted image first.");
      payload.set("file", cleanCard, "redacted.jpg");
    }
    const r = await call(p, payload);
    o.textContent = r.msg;
    if (page === "admin") await admin();
    else {
      f.reset();
      if (page === "marks") {
        cleanCard = null;
        put("redaction", "");
      }
      $("clear")?.click();
      if (p === "verify" || p === "withdraw")
        put("entry", "<article>" + esc(r.msg) + "</article>");
    }
  } catch (err) {
    o.textContent = err.message;
  } finally {
    b.disabled = false;
    window.turnstile?.reset();
  }
});
async function admin() {
  let d;
  try {
    d = await call("admin/dashboard");
  } catch {
    put(
      "entry",
      form(
        "login",
        field("password", "Administrator password", "password") +
          field("otp", "Authenticator code"),
        "Sign in",
      ),
    );
    return;
  }
  const manage = (k, a, x, t) =>
    form("admin/manage", hidden("table", k) + hidden("action", a) + x, t);
  let content =
    form("admin/logout", "", "Sign out") +
    '<div class="cards">' +
    cards({
      Verified: D.total,
      Pending: d.pending,
      "Last 7 days": d.week,
      ...Object.fromEntries(d.events.map((r) => [r.event, r.n])),
    }) +
    "</div>" +
    bars(D.states) +
    bars(D.days) +
    bars(Object.fromEntries(d.roles.map((r) => [r.role, r.n]))) +
    ["list", "states", "pdf", "evidence"]
      .map((k) => `<a class="outline" href="${api}admin/export/${k}">${k}</a>`)
      .join("") +
    '<h3>Replace reviewed audit</h3><a href="template.csv">CSV template</a> · Upload both PDFs through Submit Evidence first.' +
    manage(
      "questions",
      "import",
      field("paper", "Paper evidence ID") +
        field("key", "Final key evidence ID") +
        field("csv", "Reviewed CSV", "file") +
        check(
          "reviewed",
          "I checked all 120 rows against the originals and reconciled booklet sets.",
          true,
        ),
      "Replace audit",
    ) +
    manage(
      "signatures",
      "erase",
      field("ref", "Verified deletion request reference"),
      "Erase endorsement",
    );
  for (let k of [
    "testimonials",
    "evidence",
    "marks_submissions",
    "deletion_requests",
    ...Object.keys(config.fields),
    "logs",
  ]) {
    content += "<details><summary>" + k + " (" + d[k].length + ")</summary>";
    if (config.fields[k])
      content += manage(
        k,
        "publish",
        config.fields[k]
          .split(" ")
          .map((x) => area(x, x, false))
          .join(""),
        "Publish reviewed record",
      );
    content +=
      d[k]
        .map(
          (r) =>
            "<article><pre>" +
            esc(JSON.stringify(r, null, 2)) +
            "</pre>" +
            (r.file
              ? `<a href="${api}admin/file/${k}/${r.id}">Private attachment</a>`
              : "") +
            (k === "testimonials" && !r.approved
              ? manage(k, "approve", hidden("id", r.id), "Approve public text")
              : "") +
            (r.id ? manage(k, "delete", hidden("id", r.id), "Delete") : "") +
            "</article>",
        )
        .join("") + "</details>";
  }
  put("entry", content);
}
const letters = "ABCD",
  random = (a) => a[Math.floor(Math.random() * a.length)],
  pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "—");
function measure(x, m) {
  let a = x[m],
    sorted = [...a].sort((a, b) => b - a),
    rank = (i) => [0, 1, 2, 3].filter((j) => a[j] === sorted[i]),
    long = rank(0),
    gap = sorted[0] - sorted[1],
    key = letters.indexOf(x.final);
  return {
    ...x,
    key,
    long,
    rank,
    gap,
    delta: pct(gap, sorted[1]),
    status:
      key < 0
        ? "excluded"
        : long.length > 1
          ? "tie"
          : long.includes(key)
            ? "hit"
            : "miss",
  };
}
function infer(a) {
  let groups = {};
  for (let x of a) {
    let k = "p" + x.passage;
    (groups[k] ??= []).push((x.key - x.long[0] + 4) % 4);
  }
  let g = Object.values(groups),
    hit = a.filter((x) => x.status === "hit").length;
  if (g.length < 2) return "Insufficient passage groups.";
  let rates = [],
    extreme = 0;
  for (let i = 0; i < 4000; i++) {
    let n = 0,
      h = 0,
      r = 0;
    for (let b of g) {
      let t = random(g),
        shift = Math.floor(Math.random() * 4);
      n += t.length;
      h += t.filter((x) => !x).length;
      r += b.filter((x) => x === shift).length;
    }
    rates.push(h / n);
    if (r >= hit) extreme++;
  }
  rates.sort((x, y) => x - y);
  return `${g.length} passages · 95% cluster interval ${pct(rates[100], 1)}–${pct(rates[3899], 1)} · one-sided p = ${((extreme + 1) / 4001).toFixed(5)}`;
}
function audit(data, preliminary = false) {
  if (!$("grid")) return;
  put(
    "grid",
    Array.from(
      { length: 120 },
      (_, i) => "<span>" + (i + 1) + " –</span>",
    ).join(""),
  );
  if (!data.length) return;
  put(
    "pending",
    preliminary
      ? '<b>Official analysis pending</b><br>Exploratory mode uses word counts and answer letters transcribed from the edited Star booklet review dated 22 December 2026. The original text, passage groups, subjects and final key remain unverified. <a href="report.html">Read the limitations</a>.'
      : "Reviewed booklet " + esc(data[0].set),
  );
  put(
    "analysis",
    '<label>Length metric<select id="length">' +
      opts(preliminary ? ["words"] : ["words", "chars"]) +
      '</select></label><div id="metrics"></div><details><summary>Subject, passage and answer position</summary><div id="groups"></div></details><label>Filter by subject, passage or status<input id="filter"></label><label>Sort by<select id="sort">' +
      opts(["n", "gap", "subject", "status"]) +
      '</select></label><button id="csv">Download CSV</button><div id="results"></div>',
  );
  put(
    "guess",
    '<select aria-label="Strategy" id="strategy">' +
      opts([
        "Longest",
        "Shortest",
        "A",
        "B",
        "C",
        "D",
        "Random",
        "Unique longest only",
        "Second-longest",
      ]) +
      '</select><label>Ties<select id="ties">' +
      opts(["Skip", "Random among tied"]) +
      '</select></label><button id="run">Run strategy</button><div id="score"></div>',
  );
  function refresh() {
    let a = data.map((x) => measure(x, $("length").value)),
      valid = a.filter((x) => x.key >= 0),
      unique = valid.filter((x) => x.long.length === 1);
    const rate = (v, i) => {
      let t = v.filter((x) => x.rank(i).length === 1),
        h = t.filter((x) => x.rank(i)[0] === x.key).length;
      return pct(h, t.length) + " (" + h + "/" + t.length + ")";
    };
    put(
      "grid",
      a
        .map(
          (x) =>
            `<span class="${x.status}" title="${x.status}">${x.n} ${{ hit: "✓", miss: "×", tie: "=", excluded: "–" }[x.status]}</span>`,
        )
        .join(""),
    );
    put(
      "metrics",
      '<div class="cards">' +
        cards({
          Longest: rate(valid, 0),
          Shortest: rate(valid, 3),
          Second: rate(valid, 1),
          Random: "25%",
        }) +
        "</div>" +
        (preliminary
          ? "Exploratory figures only. Passage-level inference requires the original booklet."
          : infer(unique)),
    );
    put(
      "groups",
      (preliminary ? ["final"] : ["subject", "passage", "final"])
        .map((k) =>
          table(
            [k, "Items", "Unique longest accuracy"],
            Array.from(new Set(valid.map((x) => x[k]))).map((v) => {
              let s = valid.filter((x) => x[k] === v);
              return [v, s.length, rate(s, 0)];
            }),
          ),
        )
        .join(""),
    );
    function render() {
      let rows = a
        .filter((x) =>
          [x.n, x.subject, x.passage, x.status]
            .join(" ")
            .toLowerCase()
            .includes($("filter").value.toLowerCase()),
        )
        .sort((x, y) =>
          String(x[$("sort").value]).localeCompare(
            String(y[$("sort").value]),
            "en",
            { numeric: true },
          ),
        )
        .map((x) => [
          x.n,
          x.set,
          x.subject,
          x.passage,
          ...x.words,
          ...x.chars,
          x.long.map((i) => letters[i]).join(""),
          x.final,
          x.status,
          x.gap,
          x.delta,
        ]);
      let head =
        "Q Set Subject Passage WordsA WordsB WordsC WordsD CharsA CharsB CharsC CharsD Longest Key Status Gap Percent".split(
          " ",
        );
      put(
        "results",
        "<details><summary>View " +
          rows.length +
          " matching rows</summary>" +
          table(head, rows) +
          "</details>",
      );
      $("csv").onclick = () =>
        download(
          preliminary ? "edited-star-unverified.csv" : "audit.csv",
          [head, ...rows]
            .map((r) =>
              r
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^\s*[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\n"),
          "text/csv",
        );
    }
    $("filter").oninput = $("sort").onchange = render;
    render();
    $("run").onclick = () => {
      let n = 0,
        h = 0,
        s = $("strategy").selectedIndex;
      for (let x of valid) {
        let choices =
          s === 6
            ? [0, 1, 2, 3]
            : s >= 2 && s <= 5
              ? [s - 2]
              : x.rank(s === 1 ? 3 : s === 8 ? 1 : 0);
        if (
          choices.length > 1 &&
          s !== 6 &&
          (s === 7 || !$("ties").selectedIndex)
        )
          continue;
        n++;
        if (random(choices) === x.key) h++;
      }
      put(
        "score",
        '<div class="cards">' +
          cards({
            Attempted: n,
            Correct: h,
            Incorrect: n - h,
            Skipped: valid.length - n,
            Accuracy: pct(h, n),
            Score: h - (n - h) * 0.25,
          }) +
          "</div>+1 correct · −0.25 incorrect · 0 skipped",
      );
    };
    $("strategy").onchange = $("ties").onchange = () => $("run").click();
    $("run").click();
  }
  if (preliminary) {
    $("groups").parentNode.querySelector("summary").textContent =
      "Listed answer positions";
    $("guess").insertAdjacentHTML(
      "afterbegin",
      "<p>Edited copy only · scores are simulations. Ties are skipped by default.</p>",
    );
    $("filter").parentNode.firstChild.textContent =
      "Filter by number or status";
    $("sort").querySelector("option:nth-child(3)").remove();
  }
  $("length").onchange = refresh;
  refresh();
}
const url = "https://fixclatpg.in/petition/",
  message =
    "Did CLAT PG 2027 fairly assess legal knowledge? Students are demanding an independent audit of answer patterns, question quality and examination integrity. Read the evidence and read the petition for a fair examination.";
function sharing() {
  if (!$("share")) return;
  let t = encodeURIComponent(message + " " + url),
    u = encodeURIComponent(url);
  put(
    "share",
    Object.entries({
      WhatsApp: "https://wa.me/?text=" + t,
      Telegram:
        "https://t.me/share/url?url=" +
        u +
        "&text=" +
        encodeURIComponent(message),
      X: "https://twitter.com/intent/tweet?text=" + t,
      LinkedIn: "https://www.linkedin.com/sharing/share-offsite/?url=" + u,
      Facebook: "https://www.facebook.com/sharer/sharer.php?u=" + u,
      Reddit:
        "https://www.reddit.com/submit?url=" +
        u +
        "&title=" +
        encodeURIComponent(message),
      Email: "mailto:?body=" + t,
    })
      .map(([k, v]) => `<a rel="noopener" target="_blank" href="${v}">${k}</a>`)
      .join("") +
      '<button id="social">Instagram / Share</button><p><img style="width:145px;background:white" src="qr.svg" alt="QR link to petition"></p>',
  );
  $("social").onclick = async () => {
    try {
      if (navigator.share) await navigator.share({ text: message, url });
      else {
        await navigator.clipboard.writeText(message + " " + url);
        $("social").textContent = "Copied for Instagram";
      }
    } catch (e) {
      if (e.name !== "AbortError")
        window.prompt("Copy this message", message + " " + url);
    }
  };
  if (!$("posters")) return;
  for (let [name, h] of Object.entries({
    "Instagram post": 1080,
    "Instagram story": 1920,
    "WhatsApp status": 1920,
    "X post": 610,
  })) {
    let b = document.createElement("button");
    b.textContent = name;
    $("posters").append(b);
    b.onclick = async () => {
      let c = document.createElement("canvas");
      c.width = 1080;
      c.height = h;
      let a = c.getContext("2d"),
        y = h / 2;
      a.fillStyle = "#081526";
      a.fillRect(0, 0, 1080, h);
      a.fillStyle = "#c6a15b";
      a.font = "bold 31px Arial";
      a.fillText("JUSTICE FOR CLAT PG 2027", 64, y - 180);
      a.fillStyle = "white";
      a.font = "bold 69px Georgia";
      a.fillText("120 questions.", 64, y - 63);
      a.fillText("One demand.", 64, y + 15);
      a.fillStyle = "#ff9181";
      a.fillText("Fairness.", 64, y + 97);
      a.fillStyle = "white";
      a.font = "30px Arial";
      a.fillText(
        (D ? D.total + " verified signatures  •  " : "") +
          "fixclatpg.in/petition",
        64,
        y + 195,
      );
      let im = new Image();
      im.src = "qr.svg";
      await im.decode();
      a.fillRect(720, y - 150, 300, 300);
      a.drawImage(im, 720, y - 150, 300, 300);
      c.toBlob((blob) => download(name + ".png", blob, "image/png"));
    };
  }
}
let cleanCard;
function redact() {
  const picker = document.querySelector("input[type=file]");
  picker.insertAdjacentHTML("afterend", '<div id="redaction"></div>');
  let revision = 0;
  picker.onchange = async () => {
    const current = ++revision;
    cleanCard = null;
    put("redaction", "");
    const file = picker.files[0];
    if (!file) return;
    try {
      if (
        !["image/jpeg", "image/png"].includes(file.type) ||
        file.size > 5242880
      )
        throw Error();
      const bitmap = await createImageBitmap(file);
      if (current !== revision) return;
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      put(
        "redaction",
        '<p>Drag over any remaining personal details to cover them. Only the flattened image below will be sent. Review names, photos, roll numbers, barcodes and QR codes.</p><canvas id="cardCanvas"></canvas><button type="button" id="review">Use this redacted image</button><output id="ready"></output>',
      );
      let canvas = $("cardCanvas"),
        ctx = canvas.getContext("2d");
      canvas.width = bitmap.width * scale;
      canvas.height = bitmap.height * scale;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      let point = (e) => [
          (e.offsetX * canvas.width) / canvas.clientWidth,
          (e.offsetY * canvas.height) / canvas.clientHeight,
        ],
        start;
      canvas.onpointerdown = (e) => {
        e.preventDefault();
        start = point(e);
        canvas.setPointerCapture(e.pointerId);
        cleanCard = null;
        $("ready").textContent = "";
      };
      canvas.onpointerup = (e) => {
        if (!start) return;
        let [x, y] = point(e);
        ctx.fillStyle = "#000";
        ctx.fillRect(start[0], start[1], x - start[0], y - start[1]);
        start = null;
      };
      $("review").onclick = () =>
        canvas.toBlob(
          (blob) => {
            if (current === revision) {
              cleanCard = blob;
              $("ready").textContent = "Reviewed image ready.";
            }
          },
          "image/jpeg",
          0.9,
        );
    } catch {
      picker.value = "";
      put("redaction", "Choose a valid JPG or PNG up to 5 MB.");
    }
  };
}
function explore() {
  if (!$("guess")) return;
  put(
    "guess",
    '<p>Official analysis pending. You can test the arithmetic separately on an edited copy. Its answer letters have not been authenticated.</p><button id="explore">Explore edited copy</button>',
  );
  $("explore").onclick = () => {
    const rows = [
      [1, 20, 25, 44, 23, "C"],
      [2, 6, 6, 7, 5, "C"],
      [3, 7, 5, 5, 9, "D"],
      [4, 21, 21, 32, 16, "C"],
      [5, 18, 45, 14, 22, "B"],
      [6, 6, 12, 6, 7, "B"],
      [7, 22, 18, 19, 21, "D"],
      [8, 5, 8, 11, 4, "B"],
      [9, 6, 6, 4, 4, "A"],
      [10, 18, 28, 18, 18, "B"],
      [11, 29, 19, 20, 23, "B"],
      [12, 25, 32, 27, 22, "B"],
      [13, 4, 4, 6, 6, "C"],
      [14, 23, 15, 9, 11, "A"],
      [15, 37, 23, 21, 15, "A"],
      [16, 8, 9, 8, 6, "B"],
      [17, 8, 16, 8, 10, "B"],
      [18, 9, 21, 10, 14, "B"],
      [19, 10, 12, 9, 6, "B"],
      [20, 6, 6, 16, 6, "C"],
      [21, 9, 18, 8, 8, "B"],
      [22, 8, 8, 11, 15, "D"],
      [23, 10, 7, 5, 5, "A"],
      [24, 18, 18, 26, 19, "C"],
      [25, 16, 23, 21, 15, "B"],
      [26, 16, 30, 20, 16, "B"],
      [27, 13, 14, 34, 16, "C"],
      [28, 20, 17, 34, 22, "C"],
      [29, 25, 30, 24, 25, "B"],
      [30, 21, 19, 17, 13, "B"],
      [31, 21, 18, 20, 10, "A"],
      [32, 17, 17, 22, 16, "C"],
      [33, 14, 12, 16, 21, "D"],
      [34, 16, 15, 14, 13, "B"],
      [35, 9, 9, 10, 9, "C"],
      [36, 22, 20, 33, 22, "C"],
      [37, 28, 22, 19, 19, "A"],
      [38, 21, 19, 34, 18, "C"],
      [39, 36, 21, 18, 27, "A"],
      [40, 24, 33, 18, 22, "B"],
      [41, 16, 33, 18, 23, "B"],
      [42, 8, 5, 16, 7, "C"],
      [43, 13, 9, 14, 7, "C"],
      [44, 9, 17, 5, 7, "B"],
      [45, 13, 16, 13, 8, "B"],
      [46, 11, 25, 11, 13, "B"],
      [47, 12, 15, 22, 13, "C"],
      [48, 7, 7, 5, 5, "A"],
      [49, 10, 20, 16, 16, "B"],
      [50, 27, 26, 17, 30, "B"],
      [51, 17, 40, 20, 19, "B"],
      [52, 13, 21, 23, 13, "B"],
      [53, 22, 18, 22, 20, "A"],
      [54, 9, 12, 15, 12, "C"],
      [55, 10, 18, 12, 12, "B"],
      [56, 10, 9, 20, 11, "C"],
      [57, 12, 17, 16, 11, "B"],
      [58, 11, 20, 15, 14, "B"],
      [59, 16, 21, 15, 9, "B"],
      [60, 28, 23, 26, 18, "A"],
      [61, 15, 22, 15, 23, "B"],
      [62, 16, 15, 30, 14, "C"],
      [63, 17, 12, 21, 14, "C"],
      [64, 16, 27, 19, 13, "B"],
      [65, 17, 20, 24, 19, "C"],
      [66, 6, 6, 4, 4, "A"],
      [67, 6, 6, 4, 4, "C"],
      [68, 6, 6, 4, 4, "D"],
      [69, 6, 6, 4, 4, "C"],
      [70, 13, 23, 12, 11, "B"],
      [71, 9, 7, 8, 9, "A"],
      [72, 11, 9, 27, 11, "C"],
      [73, 10, 28, 13, 10, "B"],
      [74, 7, 7, 20, 8, "C"],
      [75, 9, 20, 13, 8, "B"],
      [76, 13, 11, 25, 10, "C"],
      [77, 9, 9, 25, 12, "C"],
      [78, 6, 6, 6, 6, "A"],
      [79, 22, 15, 26, 18, "C"],
      [80, 17, 26, 16, 19, "B"],
      [81, 20, 20, 18, 25, "D"],
      [82, 14, 21, 25, 17, "C"],
      [83, 16, 21, 29, 17, "C"],
      [84, 16, 21, 16, 25, "D"],
      [85, 13, 24, 14, 21, "B"],
      [86, 15, 12, 22, 14, "C"],
      [87, 15, 12, 20, 20, "C"],
      [88, 10, 20, 15, 16, "B"],
      [89, 15, 25, 16, 12, "B"],
      [90, 6, 6, 4, 4, "C"],
      [91, 20, 11, 13, 20, "A"],
      [92, 16, 15, 21, 21, "B"],
      [93, 8, 10, 7, 12, "B"],
      [94, 24, 26, 35, 24, "D"],
      [95, 16, 17, 27, 12, "C"],
      [96, 11, 16, 12, 15, "C"],
      [97, 16, 10, 10, 11, "A"],
      [98, 9, 8, 16, 14, "C"],
      [99, 18, 16, 12, 24, "D"],
      [100, 3, 7, 7, 7, "B"],
      [101, 25, 10, 11, 17, "A"],
      [102, 4, 4, 9, 8, "D"],
      [103, 15, 26, 18, 25, "B"],
      [104, 18, 27, 21, 19, "B"],
      [105, 31, 16, 22, 24, "A"],
      [106, 23, 19, 22, 32, "D"],
      [107, 26, 23, 39, 20, "C"],
      [108, 6, 7, 6, 7, "B"],
      [109, 6, 7, 7, 7, "B"],
      [110, 21, 24, 36, 26, "C"],
      [111, 22, 26, 22, 25, "B"],
      [112, 7, 4, 5, 4, "A"],
      [113, 5, 4, 5, 7, "D"],
      [114, 27, 28, 26, 19, "B"],
      [115, 8, 7, 10, 9, "D"],
      [116, 34, 38, 28, 30, "B"],
      [117, 22, 23, 24, 34, "D"],
      [118, 21, 20, 31, 22, "C"],
      [119, 25, 19, 24, 24, "A"],
      [120, 31, 47, 34, 35, "B"],
    ].map(([n, a, b, c, d, final]) => ({
      n,
      set: "Star (edited, unverified)",
      words: [a, b, c, d],
      chars: ["", "", "", ""],
      final,
      subject: "Unavailable",
      passage: "Unavailable",
    }));
    audit(rows, true);
    $("guess").scrollIntoView({ block: "center" });
  };
}
function publicFallback() {
  const empty = Object.fromEntries(
    Object.keys(config.fields).map((k) => [k, []]),
  );
  records({ ...empty, voices: [], marks: [], audit: [] });
  put(
    "campaign_updates",
    '<article><small>22 December 2026</small><h2>The campaign website is online</h2><p>DNS validation succeeded and HTTPS is enabled. The original paper and answer key still require review.</p><a href="analysis/">Explore the audit method ↗</a></article>',
  );
  put(
    "voices",
    "<p>Student submissions are temporarily unavailable. Only moderated accounts will appear here.</p>",
  );
  put(
    "changes",
    "<p>See the revised answer table in Marks Inflation. The booklet transcription is still under review.</p>",
  );
  put("bands", "No publishable data available.");
  put("sources", "");
  put("wall", "Supporter records are unavailable.");
}
async function campaignRequest(path, data, secret) {
  const options = {credentials:"omit", cache:"no-store", signal:AbortSignal.timeout(12000)};
  if (data) Object.assign(options,{method:"POST",body:new URLSearchParams(data)});
  if (secret) options.headers={Authorization:"Bearer "+secret};
  const response=await fetch(api+path,options);
  if (!response.ok) {
    const messages={403:"Access denied. Check your review key.",422:"Remove email addresses, links and long numbers.",429:"Please wait 15 minutes before trying again.",400:"Check the length and consent box."};
    throw Error(messages[response.status]||"Service unavailable. Try again shortly.");
  }
  return response.json();
}
function supportPanel(){
  const total=$("browserTotal"), yes=$("supportClick"), no=$("undoSupport");
  if(!total) return;
  let busy=false;
  async function update(action){
    if(busy)return;
    busy=true;
    if(yes) yes.disabled=no.disabled=true;
    try{
      let data;
      if(action){
        const k="fixclatpg.support.v1";
        let browser=localStorage.getItem(k);
        if(!browser&&action==="support"){
          browser=crypto.randomUUID().replaceAll("-","");
          localStorage.setItem(k,browser);
        }
        if(browser)data={browser,action};
        if(!browser&&action==="withdraw")throw Error();
      }
      const r=await campaignRequest("support",data);
      if(!Number.isSafeInteger(r.total))throw Error();
      total.textContent=r.total.toLocaleString("en-IN");
      if(yes&&typeof r.active==="boolean"){
        yes.hidden=r.active;
        no.hidden=!r.active;
        $("clickStatus").textContent=r.active?"Thank you for supporting the petition. This browser is counted once.":action==="withdraw"?"Your support has been withdrawn.":"";
      }
    }catch{
      if(yes&&action&&action!=="status") $("clickStatus").textContent="We could not confirm the change. Allow browser storage and try again.";
      if(total.textContent==="…")total.textContent="Unavailable";
    }finally{
      busy=false;
      if(yes)yes.disabled=no.disabled=false;
    }
  }
  if(yes){
    yes.onclick=()=>update("support");
    no.onclick=()=>update("withdraw");
  }
  update(yes?"status":null);
  setInterval(()=>{if(!document.hidden)update(null)},30000);
}
function communityUI(){
  const feed=$("publicComments");
  async function reload(){
    try{
      const {comments}=await campaignRequest("community");
      feed.innerHTML=comments.map(r=>'<article><small>Anonymous · '+new Date(r.date*1000).toLocaleDateString("en-IN")+' · '+esc(r.id)+'</small><p>'+esc(r.text)+'</p></article>').join("")||"<p>No approved comments yet. Share your experience below.</p>";
    }catch{feed.textContent="Comments could not be retrieved. Use Refresh comments to retry."}
  }
  if(feed){reload();$("reloadComments").onclick=reload}
  const f=$("communityForm");
  if(f)f.onsubmit=async e=>{
    e.preventDefault();e.stopPropagation();
    const b=f.querySelector("button"),o=f.querySelector("output");
    const data=new FormData(f);
    b.disabled=true;o.textContent="Sending…";
    try{
      const r=await campaignRequest("community",data);
      o.textContent=(data.get("kind")==="comment"?"Received for review. Only approved comments appear publicly.":"Received privately by the campaign team.")+" Save your reference "+r.reference+".";
      f.reset();
    }catch(err){o.textContent="Delivery unconfirmed. "+err.message+" Your draft remains here."}
    finally{b.disabled=false}
  };
  const review=$("reviewBox");
  if(!review)return;
  const msg=$("reviewMessage"),key=$("reviewKey");
  async function manage(action="list",id=""){
    if(!key.value.trim()){msg.textContent="Enter the review key.";return}
    if(action==="remove"&&!confirm("Remove this record permanently?"))return;
    if(action==="publish"&&!confirm("Publish this comment anonymously after checking for personal details and abuse?"))return;
    review.replaceChildren();msg.textContent="Loading…";
    try{
      const {records}=await campaignRequest("review",{action,id},key.value.trim());
      msg.textContent=records.length+" records shown · up to 500";
      for(const r of records){
        const item=document.createElement("article");
        item.innerHTML="<small>"+esc(r.kind)+" · "+esc(r.id)+" · "+new Date(r.date*1000).toLocaleDateString("en-IN")+" · "+(r.live?"Published":"Private")+"</small><p>"+esc(r.text)+"</p>";
        for(const op of (r.kind==="comment"&&!r.live?["publish","remove"]:["remove"])){
          let b=document.createElement("button");b.type="button";b.textContent=op==="publish"?"Publish":"Remove";b.onclick=()=>manage(op,r.id);item.append(b);
        }
        review.append(item);
      }
    }catch(err){msg.textContent=err.message}
  }
  $("loadQueue").onclick=()=>manage();
  $("clearQueue").onclick=()=>{review.replaceChildren();key.value="";msg.textContent=""};
}
function offlineNotice(){
  if($("counts"))$("counts").hidden=true;
  if(page==="admin"){put("entry","");return}
  if($("verifiedForm")){put("verifiedForm","");return}
  if($("entry"))put("entry",'<p>Email verification is unavailable. <a href="privacy/">Request help or removal</a> or <a href="petition/">read the petition</a>.</p>');
}
function petitionLinks(){
  supportPanel();
  communityUI();
  const floating=document.querySelector("header .btn");
  if(!floating)return;
  if(page==="petition"){
    floating.href=location.pathname+location.search+"#entry";
    floating.textContent="Support options";
    $("entry").style.scrollMarginTop="110px";
  }
}
async function start() {
  petitionLinks();
  if ($("downloadPetition")) $("downloadPetition").onclick = () => download("CLAT-PG-2027-petition.txt", config.petition);
  sharing();
  if ($("posters")) {
    let kit = document.createElement("button");
    kit.textContent = "Download press kit";
    $("posters").prepend(kit);
    kit.onclick = async () => {
      const report = await (await fetch("report.html")).text();
      download(
        "campaign-press-kit.html",
        report +
          "<h2>Petition in full</h2><div style='white-space:pre-wrap'>" +
          esc(config.petition) +
          "</div>" +
          (D ? "<p>Verified signatures at download: " + D.total + "</p>" : "") +
          "<p>Campaign website · https://fixclatpg.in/</p>",
        "text/html",
      );
    };
  }
  // These pages use independent support and message endpoints.
  if (["petition","voices","privacy","contact","submit"].includes(page)) return;
  audit([]);
  explore();
  if (page==="marks") return;
  if ($("entry") && !$("verifiedForm")) put("entry", "Checking submission availability…");
  if ($("counts")) $("counts").hidden = true;
  try {
    D = await call("public");
  } catch {}
  if (D && Array.isArray(D.missing) && D.v === config.version && !D.missing.length) {
    records(D);
    if (D.audit.length) audit(D.audit);
  } else publicFallback();
  if (!D || !Array.isArray(D.missing) || D.missing.length || D.v !== config.version) {
    offlineNotice();
    return;
  }
  if ($("counts")) $("counts").hidden = false;
  counts(D);
  if ($("entry")) entry();
  if (page === "petition" && location.hash === "#entry") $("entry").scrollIntoView({block:"start"});
  if ($("total"))
    setInterval(async () => {
      try {
        D = await call("public");
        counts(D);
      } catch {
        put(
          "notice",
          "Live refresh unavailable. Showing the last received snapshot.",
        );
      }
    }, 30000);
}
start();
