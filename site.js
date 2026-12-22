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
document.body.classList.toggle("dark", localStorage.theme === "dark");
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
    signal: AbortSignal.timeout(35000),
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
  if (["withdraw", "verify"].includes(page))
    return put(
      "entry",
      form(
        page,
        hidden("token", token),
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
  let script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
  document.head.append(script);
}
document.addEventListener("submit", async (e) => {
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
    const r = await call(p, new FormData(f));
    o.textContent = r.msg;
    if (page === "admin") await admin();
    else {
      f.reset();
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
function audit(data) {
  if (!$("grid")) return;
  put(
    "grid",
    Array.from(
      { length: 120 },
      (_, i) => "<span>" + (i + 1) + " –</span>",
    ).join(""),
  );
  if (!data.length) return;
  put("pending", "Reviewed booklet " + esc(data[0].set));
  put(
    "analysis",
    '<label>Length metric<select id="length">' +
      opts(["words", "chars"]) +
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
        infer(unique),
    );
    put(
      "groups",
      ["subject", "passage", "final"]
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
      put("results", table(head, rows));
      $("csv").onclick = () =>
        download(
          "audit.csv",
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
    $("run").click();
  }
  $("length").onchange = refresh;
  refresh();
}
const url = "https://fixclatpg.in/petition/",
  message =
    "Did CLAT PG 2027 fairly assess legal knowledge? Students are demanding an independent audit of answer patterns, question quality and examination integrity. Read the evidence and sign the petition for a fair examination.";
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
    if (navigator.share) await navigator.share({ text: message, url });
    else {
      await navigator.clipboard.writeText(message + " " + url);
      $("social").textContent = "Copied for Instagram";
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
async function start() {
  sharing();
  audit([]);
  try {
    D = await call("public");
  } catch {}
  if (D) {
    counts(D);
    records(D);
    audit(D.audit);
  }
  if (!D || D.missing.length || D.v !== config.version) {
    let msg =
      '<a href="setup/">Setup required</a> · Signing and submissions are paused.';
    if ($("entry")) put("entry", msg);
    else if ($("total")) put("notice", msg);
    if (page === "setup" && D)
      put(
        "notice",
        "Missing server configuration · " + esc(D.missing.join(", ")),
      );
    return;
  }
  entry();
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
