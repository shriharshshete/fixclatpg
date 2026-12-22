from flask import Flask, request, session, g, abort, send_from_directory, Response
from common import *
import sqlite3, os, json, io, secrets, hmac, time, csv, re, pyotp, subprocess, urllib.request, urllib.parse, base64
from cryptography.fernet import Fernet
from werkzeug.security import check_password_hash
from PIL import Image
from collections import Counter
from datetime import datetime, timezone
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

env = os.environ
origin = env.get("SITE", "https://fixclatpg.in")
dbfile = env.get("DB", "private.sqlite")
app = Flask(__name__, static_folder=None)
app.config.update(
    SECRET_KEY=env.get("SESSION_SECRET") or secrets.token_hex(32),
    SESSION_COOKIE_SECURE=True,
    SESSION_COOKIE_SAMESITE="Strict",
    MAX_CONTENT_LENGTH=6 * 1024**2,
)
needed = "SESSION_SECRET PRIVATE_KEY ADMIN_HASH TOTP_SECRET SITE TURNSTILE_SECRET TURNSTILE_SITE RESEND_KEY SENDER".split()
missing = [k for k in needed if not env.get(k)]
box = Fernet(env["PRIVATE_KEY"]) if env.get("PRIVATE_KEY") else None
if (
    env.get("RAILWAY_ENVIRONMENT_ID")
    and env.get("RAILWAY_VOLUME_MOUNT_PATH") != "/data"
):
    missing.append("persistent volume at /data")
if env.get("RAILWAY_ENVIRONMENT_ID") and env.get("OPEN_COLLECTION") != "yes":
    missing.append("OPEN_COLLECTION")
os.umask(0o077)
with sqlite3.connect(dbfile) as c:
    c.executescript(Path("schema.sql").read_text())
    c.execute(
        "insert or ignore into petition_versions values(?,?)", (version, petition)
    )
    c.execute("create table if not exists petition_clicks (browser_hash text primary key)")
    c.execute("insert or ignore into administrators values(1,0)")


def now():
    return int(time.time())


def sql(query, *args):
    if "db" not in g:
        g.db = sqlite3.connect(dbfile, timeout=10)
        g.db.row_factory = sqlite3.Row
    return g.db.execute(query, args)


def rows(*args):
    return [dict(i) for i in sql(*args)]


def log(event):
    sql("insert into audit_logs values(?,?)", now(), event)


def digest(s):
    return hmac.digest(env["PRIVATE_KEY"].encode(), s.encode(), "sha256").hex()


def pack(d):
    return box.encrypt(json.dumps(d).encode())


def unpack(b):
    return json.loads(box.decrypt(b))


def require(x):
    if not x:
        abort(400)


def post(url, d, key=None):
    headers = {"User-Agent": "FixCLAT/1.0"}
    if key:
        headers.update(
            {"Content-Type": "application/json", "Authorization": "Bearer " + key}
        )
    data = json.dumps(d).encode() if key else urllib.parse.urlencode(d).encode()
    try:
        with urllib.request.urlopen(
            urllib.request.Request(url, data, headers), timeout=8
        ) as r:
            return json.load(r)
    except Exception:
        abort(503)


def mail(email, body):
    if not post(
        "https://api.resend.com/emails",
        {
            "from": env["SENDER"],
            "to": [email],
            "subject": "Justice for CLAT PG 2027 | Petition",
            "text": body,
        },
        env["RESEND_KEY"],
    ).get("id"):
        abort(503)


def captcha():
    result = post(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        {
            "secret": env["TURNSTILE_SECRET"],
            "response": request.form.get("cf-turnstile-response", ""),
        },
    )
    require(
        result.get("success")
        and result.get("hostname") == urllib.parse.urlparse(origin).hostname
    )


def limit(label, maxn):
    k = digest(label)
    sql(
        "insert into limits values(?,?,1) on conflict(k) do update set n=n+1",
        k + str(now() // 900),
        now(),
    )
    n = sql("select n from limits where k=?", k + str(now() // 900)).fetchone()[0]
    g.db.commit()
    if n > maxn:
        abort(429)


@app.before_request
def gate():
    if not request.path.startswith("/api/"):
        return
    if request.method == "OPTIONS":
        return "", 204
    if request.method == "POST":
        if request.headers.get("Origin") != origin:
            abort(403)
        if missing:
            abort(503)
        limit(
            request.remote_addr + request.path,
            8 if request.path.endswith("login") else 60,
        )
    if request.path.startswith("/api/admin/"):
        if missing:
            abort(503)
        if session.get("until", 0) < now():
            abort(403)
        log(request.path)


@app.after_request
def end(r):
    if "db" in g and r.status_code < 400:
        g.db.commit()
    r.headers.update(
        {
            "Cache-Control": "no-store",
            "Access-Control-Allow-Origin": origin,
            "Access-Control-Allow-Credentials": "true",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY",
        }
    )
    return r


@app.teardown_request
def close(e):
    if "db" in g:
        g.db.close()


@app.get("/healthz")
def health():
    sql("select 1 from petition_versions limit 1").fetchone()
    return {"service": "online", "accepting": not missing}


def scanning():
    root = Path("/var/lib/clamav")
    return any(
        f.is_file() and f.stat().st_mtime > now() - 7 * 86400
        for f in root.glob("daily.c?d")
    )


@app.get("/")
@app.get("/<path:path>")
def page(path="index.html"):
    return send_from_directory(
        "docs", path.rstrip("/") + "/index.html" if "." not in path else path
    )


def form(name, required=True, size=300):
    v = request.form.get(name, "").strip()
    require(len(v) <= size and (v or not required))
    return v


@app.post("/api/sign")
def sign():
    captcha()
    require(form("v") == version and form("consent") == "on")
    d = {
        k: form(
            k,
            k in ["name", "email", "state", "role", "typed"],
            1000 if k == "reason" else 150,
        )
        for k in "name email state role typed city university reason".split()
    }
    email = d["email"] = d["email"].casefold()
    require(
        re.fullmatch(r"[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+", email)
        and d["name"] == d["typed"]
        and d["role"] in roles
        and d["state"] in states
    )
    for k in ["wall", "updates", "comment"]:
        d[k] = request.form.get(k) == "on"
    d["drawing"] = form("drawing", False, 180000)
    if d["drawing"]:
        require(re.fullmatch("data:image/png;base64,[a-zA-Z0-9+/=]+", d["drawing"]))
    key = digest(email)
    limit(email, 4)
    token = secrets.token_urlsafe(32)
    if sql(
        "select 1 from signatures where email_hash=? and v=?", key, version
    ).fetchone():
        log("duplicate")
    else:
        d["at"] = now()
        sql(
            "insert into verification_requests values(?,?,?,?,?)",
            digest(token),
            key,
            version,
            now() + 1800,
            pack(d),
        )
        mail(
            email,
            "Confirm your endorsement within 30 minutes. Ignore this if you did not sign.\n"
            + origin
            + "/verify/#"
            + token,
        )
    return {
        "msg": "If eligible, check your email for a verification link. Existing endorsements are counted only once."
    }


@app.post("/api/verify")
def verify():
    require(form("endorse") == "on")
    sql("begin immediate")
    t = digest(form("token"))
    row = sql(
        "select * from verification_requests where token=? and expires>? and v=?",
        t,
        now(),
        version,
    ).fetchone()
    require(row)
    key = row["email_hash"]
    d = unpack(row["data"])
    sql("delete from verification_requests where email_hash=?", key)
    old = sql("select * from signatures where email_hash=?", key).fetchone()
    if old:
        if old["v"] == version:
            abort(409)
        erase(old["ref"])
    ref = "PG-" + secrets.token_hex(8).upper()
    token = secrets.token_urlsafe(32)
    sql(
        "insert into signatures values(?,?,?,?,?,?,?,?,?)",
        ref,
        key,
        version,
        d["state"],
        d["role"],
        d["name"].split()[0] if d["wall"] else "",
        pack(d),
        now(),
        digest(token),
    )
    sql(
        "insert into consent_records values(?,?,?,?,?,?)",
        ref,
        version,
        d["at"],
        d["wall"],
        d["updates"],
        d["comment"],
    )
    if d["comment"] and d["reason"]:
        sql(
            "insert into testimonials(at,category,body,ref) values(?,?,?,?)",
            now(),
            "Endorsement",
            d["reason"],
            ref,
        )
    mail(
        d["email"],
        "Verified endorsement "
        + ref
        + " • "
        + version
        + "\nWithdraw and erase your endorsement here:\n"
        + origin
        + "/withdraw/#"
        + token,
    )
    log("verified")
    return {
        "msg": "Verified. Your reference is " + ref + ". Keep the withdrawal email."
    }


def erase(ref):
    sql(
        "delete from verification_requests where email_hash in (select email_hash from signatures where ref=?)",
        ref,
    )
    for table in ["testimonials", "consent_records", "signatures"]:
        sql("delete from " + table + " where ref=?", ref)


@app.post("/api/withdraw")
def withdraw():
    row = sql(
        "select ref,email_hash from signatures where withdraw=?", digest(form("token"))
    ).fetchone()
    require(row)
    sql("delete from verification_requests where email_hash=?", row[1])
    erase(row[0])
    log("withdrawn")
    return {"msg": "Your endorsement and associated details have been removed."}


def upload(imageonly=False):
    f = request.files.get("file")
    if not f or not f.filename:
        return None, None
    if not scanning():
        abort(503)
    b = f.read()
    require(len(b) <= 5 * 1024**2)
    try:
        r = subprocess.run(
            ["clamscan", "--no-summary", "-"], input=b, timeout=25, capture_output=True
        )
    except Exception:
        abort(503)
    if r.returncode == 2:
        abort(503)
    require(r.returncode == 0)
    if (
        not imageonly
        and f.filename.lower().endswith(".pdf")
        and b.startswith(b"%PDF-")
        and b"%%EOF" in b[-1024:]
    ):
        return box.encrypt(b), "pdf"
    try:
        im = Image.open(io.BytesIO(b), formats=["JPEG", "PNG"])
        require(im.width * im.height <= 10000000)
        out = io.BytesIO()
        im.convert("RGB").save(out, "JPEG", quality=90)
    except Exception:
        abort(400)
    return box.encrypt(out.getvalue()), "jpg"


@app.post("/api/submit/<kind>")
def submit(kind):
    captcha()
    body = form("body", kind != "marks", 6000)
    if kind == "marks":
        year, score, air = int(form("year")), float(form("score")), int(form("air"))
        require(
            2022 <= year <= 2027
            and -30 <= score <= 120
            and 0 < air <= 500000
            and form("consent") == "on"
        )
        if request.files.get("file"):
            require(form("redacted") == "on")
        sql(
            "insert into marks_submissions(at,year,score,air,file) values(?,?,?,?,?)",
            now(),
            year,
            score,
            air,
            upload(True)[0],
        )
    elif kind == "voices":
        require(form("consent") == "on")
        sql(
            "insert into testimonials(at,category,body) values(?,?,?)",
            now(),
            form("category"),
            body,
        )
    elif kind == "delete":
        sql("insert into deletion_requests(at,body) values(?,?)", now(), pack(body))
    elif kind in ["evidence", "contact"]:
        sql(
            "insert into evidence(at,kind,body,file,ext) values(?,?,?,?,?)",
            now(),
            form("category"),
            pack(
                dict(body=body, confidential=request.form.get("confidential") == "on")
            ),
            *upload(),
        )
    else:
        abort(400)
    return {"msg": "Received privately. Thank you."}


@app.route("/api/petition-clicks", methods=["GET", "POST"])
def petition_clicks():
    if request.method == "POST":
        key = request.form.get("browser", "")
        if not re.fullmatch(r"[0-9a-f]{32}", key):
            abort(400)
        sql("insert or ignore into petition_clicks values(?)", digest("petition-click:" + key))
    return {"total": sql("select count(*) from petition_clicks").fetchone()[0]}


@app.get("/api/public")
def public():
    data = {
        k: [
            json.loads(r[0]) for r in sql("select data from " + k + " order by id desc")
        ]
        for k in fields
    }
    data["audit"] = [
        json.loads(r[0]) for r in sql("select data from audit_results order by n")
    ]
    data["voices"] = rows(
        "select category,body from testimonials where approved=1 and (ref is null or ref in (select ref from signatures where v=?)) order by id desc",
        version,
    )
    data["marks"] = rows(
        "select year,cast((score+30)/5.0 as int)-6 as band,count(*) as n from marks_submissions group by year,band having count(*)>=5"
    )
    s = rows(
        'select state,role,public_name,date(verified,"unixepoch") as day from signatures where v=? order by verified desc',
        version,
    )
    return dict(
        data,
        missing=missing,
        uploads=scanning(),
        site=env.get("TURNSTILE_SITE", ""),
        v=version,
        total=len(s),
        states=Counter(i["state"] for i in s),
        days=Counter(i["day"] for i in s),
        candidates=sum(i["role"] == roles[0] for i in s),
        wall=[
            (
                i["public_name"] + " — " + i["state"]
                if i["public_name"]
                else "Anonymous Supporter"
            )
            for i in s[:50]
        ],
    )


@app.post("/api/login")
def login():
    step = now() // 30
    if not check_password_hash(env["ADMIN_HASH"], form("password")) or not pyotp.TOTP(
        env["TOTP_SECRET"]
    ).verify(form("otp")):
        abort(403)
    if not sql(
        "update administrators set laststep=? where laststep<?", step, step
    ).rowcount:
        abort(403)
    session.clear()
    session["until"] = now() + 1800
    log("login")
    return {"msg": "Authenticated"}


@app.post("/api/admin/logout")
def logout():
    session.clear()
    return {"msg": "Signed out"}


tables = ["evidence", "marks_submissions", "testimonials", "deletion_requests"]


@app.get("/api/admin/dashboard")
def dashboard():
    data = {k: rows("select * from " + k + " order by id desc") for k in tables}
    for k in tables:
        for i in data[k]:
            if "file" in i:
                i["file"] = bool(i["file"])
            if isinstance(i.get("body"), bytes):
                i["body"] = unpack(i["body"])
    for k in fields:
        data[k] = rows("select * from " + k)
    return dict(
        data,
        pending=sql(
            "select count(*) from verification_requests where expires>?", now()
        ).fetchone()[0],
        events=rows("select event,count(*) as n from audit_logs group by event"),
        logs=rows("select * from audit_logs order by rowid desc limit 50"),
        roles=rows(
            "select role,count(*) as n from signatures where v=? group by role", version
        ),
        week=sql(
            "select count(*) from signatures where v=? and verified>?",
            version,
            now() - 604800,
        ).fetchone()[0],
    )


@app.get("/api/admin/file/<table>/<int:i>")
def download(table, i):
    require(table in tables[:2])
    r = sql("select * from " + table + " where id=?", i).fetchone()
    require(r and r["file"])
    return attachment(
        box.decrypt(r["file"]),
        "private." + (r["ext"] if table == "evidence" else "jpg"),
    )


@app.post("/api/admin/manage")
def manage():
    k = form("table")
    action = form("action")
    if action == "publish":
        require(k in fields)
        d = {x: form(x, False, 4000) for x in fields[k].split()}
        require(any(d.values()) and ("URL" not in d or d["URL"].startswith("https://")))
        if k == "disputes":
            require(1 <= int(d["Number"]) <= 120)
            sql(
                "insert or replace into disputes values(?,?)",
                int(d["Number"]),
                json.dumps(d),
            )
        else:
            sql("insert into " + k + "(data) values(?)", json.dumps(d))
    elif action == "approve" and k == "testimonials":
        sql("update testimonials set approved=1 where id=?", int(form("id")))
    elif action == "delete" and k in tables + list(fields):
        sql("delete from " + k + " where id=?", int(form("id")))
    elif action == "erase" and k == "signatures":
        require(sql("select 1 from signatures where ref=?", form("ref")).fetchone())
        erase(form("ref"))
    elif action == "import":
        import_audit()
    else:
        abort(400)
    log(action + " " + k[:40])
    return {"msg": "Saved"}


def import_audit():
    require(form("reviewed") == "on" and form("paper") != form("key"))
    data = list(
        csv.DictReader(io.StringIO(request.files["csv"].read().decode("utf-8-sig")))
    )
    require(
        len(data) == 120
        and sorted(int(d["n"]) for d in data) == list(range(1, 121))
        and len({d["set"] for d in data}) == 1
    )
    for kind in ["paper", "key"]:
        require(
            sql(
                "select 1 from evidence where id=? and ext=?", int(form(kind)), "pdf"
            ).fetchone()
        )
    for table in ["questions", "answer_options", "audit_results"]:
        sql("delete from " + table)
    for d in data:
        n = int(d["n"])
        require(
            d["final"] in list("ABCD") + ["X"]
            and d["provisional"] in list("ABCD") + [""]
            and d["passage"]
            and d["subject"]
        )
        sql(
            "insert into questions values(?,?,?,?,?,?)",
            n,
            d["set"],
            d["subject"],
            d["passage"],
            d["final"],
            d["provisional"],
        )
        a = {k: d[k] for k in "set subject passage final provisional".split()}
        a.update(n=n, words=[], chars=[])
        for letter in "ABCD":
            s = " ".join(
                re.sub(
                    r"^\s*(?:\(" + letter + r"\)|" + letter + r"[.)])\s+", "", d[letter]
                ).split()
            )
            w = len([x for x in s.split() if any(c.isalnum() for c in x)])
            require(0 < w < 1000)
            sql("insert into answer_options values(?,?,?,?)", n, letter, w, len(s))
            a["words"].append(w)
            a["chars"].append(len(s))
        sql("insert into audit_results values(?,?)", n, json.dumps(a))
    log("reviewed paper " + form("paper") + " key " + form("key"))


def attachment(b, name):
    return Response(
        b,
        mimetype="application/octet-stream",
        headers={"Content-Disposition": "attachment; filename=" + name},
    )


@app.get("/api/admin/export/<kind>")
def export(kind):
    s = [
        [i, unpack(r["private"])["name"], r["state"], r["ref"], "Email verified"]
        for i, r in enumerate(
            sql("select * from signatures where v=? order by verified", version), 1
        )
    ]
    if kind == "pdf":
        buf = io.BytesIO()
        p = Canvas(buf, pagesize=(595, 842))
        pdfmetrics.registerFont(
            TTFont(
                "Body",
                env.get("FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
            )
        )
        y = 770

        def line(t, size=11):
            nonlocal y
            for l in simpleSplit(t, "Body", size, 490):
                if y < 55:
                    p.showPage()
                    y = 770
                p.setFont("Body", size)
                p.drawString(50, y, l)
                y -= size + 6
            y -= 6

        line("JUSTICE FOR CLAT PG 2027", 22)
        line(petition.splitlines()[0], 17)
        line(f"{len(s)} verified endorsements | Version {version}")
        line(datetime.now(timezone.utc).isoformat())
        p.showPage()
        y = 770
        for l in petition.split("\n\n"):
            line(l)
        p.showPage()
        y = 770
        line("Verified signatories", 16)
        for row in s:
            line("  |  ".join(map(str, row)), 9)
        p.save()
        return attachment(buf.getvalue(), "petition.pdf")
    if kind == "states":
        s = [["State", "Count"]] + list(
            sql(
                "select state,count(*) from signatures where v=? group by state",
                version,
            )
        )
    elif kind == "list":
        s = [["No", "Name", "State", "Reference", "Status"]] + s
    elif kind == "evidence":
        s = [["ID", "Time", "Type", "Format"]] + list(
            sql("select id,at,kind,ext from evidence")
        )
    else:
        abort(404)
    b = io.StringIO()
    for row in s:
        csv.writer(b).writerow(
            [
                (
                    "'" + x
                    if isinstance(x, str)
                    and x.lstrip().startswith(("=", "+", "-", "@"))
                    else x
                )
                for x in row
            ]
        )
    return attachment(b.getvalue(), kind + ".csv")


@app.errorhandler(ValueError)
@app.errorhandler(KeyError)
def invalid(e):
    return "Invalid fields", 400
