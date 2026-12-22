"""Route anonymous button metrics separately from verified petition submissions."""
import secrets, base64, json, urllib.request
from cryptography.fernet import Fernet
import os, sqlite3, re, hmac, time
from contextlib import closing
from flask import Flask, request, abort
from app import app as campaign

counter = Flask("petition_counter")
counter.config["MAX_CONTENT_LENGTH"] = 8192
origin = "https://fixclatpg.in"
db = os.environ.get("DB") or "/data/campaign.sqlite"
key = os.environ["PRIVATE_KEY"].encode()
with closing(sqlite3.connect(db, timeout=10)) as conn:
    conn.execute("CREATE TABLE IF NOT EXISTS petition_clicks (browser_hash TEXT PRIMARY KEY)")
    conn.execute("CREATE TABLE IF NOT EXISTS click_limits (k TEXT PRIMARY KEY, expires INTEGER, n INTEGER)")
    conn.execute("CREATE TABLE IF NOT EXISTS explicit_support_v1 (tag TEXT PRIMARY KEY)")
    conn.execute("CREATE TABLE IF NOT EXISTS inbox_v1 (id TEXT PRIMARY KEY,kind TEXT,body BLOB,created INTEGER, published INTEGER DEFAULT 0)")
    conn.commit()

box = Fernet(base64.urlsafe_b64encode(hmac.digest(key,b"campaign-inbox-v1","sha256")))
def tag(s):
    return hmac.digest(key,s.encode(),"sha256").hex()

@counter.before_request
def protect():
    if request.method == "POST" and request.headers.get("Origin") != origin:
        abort(403)
    if request.method == "OPTIONS":
        return "",204

def throttle(c, group, maximum):
    slot = int(time.time()) // 900
    addr = request.headers.get("X-Real-IP") or request.remote_addr or ""
    k = tag(f"{group}:{slot}:{addr}")
    c.execute("DELETE FROM click_limits WHERE expires<=?",(slot,))
    c.execute("INSERT INTO click_limits VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n=n+1",(k,slot+1))
    if c.execute("SELECT n FROM click_limits WHERE k=?",(k,)).fetchone()[0]>maximum:
        abort(429)
    c.commit()

@counter.route("/api/support",methods=["GET","POST"])
def support():
    with closing(sqlite3.connect(db, timeout=10)) as c, c:
        if request.method=="POST":
            throttle(c,"support",100)
            raw=request.form.get("browser","")
            action=request.form.get("action")
            if not re.fullmatch("[a-f0-9]{32}",raw) or action not in ("support","withdraw","status"):
                abort(400)
            k=tag("support-v1:"+raw)
            if action=="support":
                c.execute("INSERT OR IGNORE INTO explicit_support_v1 VALUES(?)",(k,))
            elif action=="withdraw":
                c.execute("DELETE FROM explicit_support_v1 WHERE tag=?",(k,))
            active=bool(c.execute("SELECT 1 FROM explicit_support_v1 WHERE tag=?",(k,)).fetchone())
        else:
            active=None
        return {"total":c.execute("SELECT COUNT(*) FROM explicit_support_v1").fetchone()[0],"active":active}

def forward_contact(ref, message):
    token=os.environ.get("CONTACT_RESEND_KEY","").strip()
    destination=os.environ.get("CONTACT_RECIPIENT","").strip()
    sender=os.environ.get("CONTACT_SENDER","onboarding@resend.dev").strip()
    if not (token and destination and sender):
        return "unconfigured"
    payload={"from":sender,"to":[destination],"subject":"FixCLATPG contact message "+ref,
             "text":"Contact the organisers | Reference "+ref+"\n\nVisitor message (unverified)\n\n"+message}
    try:
        req=urllib.request.Request("https://api.resend.com/emails",data=json.dumps(payload).encode(),
            headers={"Content-Type":"application/json","Authorization":"Bearer "+token,
                     "User-Agent":"fixclatpg-contact/1.0","Idempotency-Key":"contact-"+ref})
        with urllib.request.urlopen(req,timeout=5) as response:
            if json.load(response).get("id"):
                return "accepted"
    except Exception:
        pass
    return "unconfirmed"

@counter.route("/api/community",methods=["GET","POST"])
def community():
    now=int(time.time())
    with closing(sqlite3.connect(db,timeout=10)) as c,c:
        c.execute("DELETE FROM inbox_v1 WHERE published=0 AND created<?",(now-90*86400,))
        if request.method=="GET":
            rows=c.execute("SELECT id,body,created FROM inbox_v1 WHERE kind='comment' AND published=1 ORDER BY created DESC LIMIT 100")
            return {"comments":[dict(id=i,text=box.decrypt(b).decode(),date=t) for i,b,t in rows]}
        throttle(c,"inbox",15)
        kind=request.form.get("kind","")
        msg=request.form.get("text","").strip()
        if kind not in ("comment","contact","evidence","privacy","marks") or not 5<=len(msg)<= (600 if kind=="comment" else 1500):
            abort(400)
        if request.form.get("consent")!="yes": abort(400)
        if kind=="comment" and re.search(r"@|https?://|www[.]|(?:[0-9][ .+-]*){8}",msg,re.I):
            abort(422)
        ref=secrets.token_hex(8)
        c.execute("INSERT INTO inbox_v1(id,kind,body,created) VALUES(?,?,?,?)",(ref,kind,box.encrypt(msg.encode()),now))
        c.commit()
        if kind=="contact":
            status=forward_contact(ref,msg)
            if status!="accepted":
                counter.logger.warning("Contact saved. Email status: %s",status)
        return {"reference":ref},201

@counter.post("/api/review")
def review():
    with closing(sqlite3.connect(db,timeout=10)) as c,c:
        throttle(c,"review",150)
        secret=os.environ.get("CAMPAIGN_REVIEW_KEY","")
        if len(secret)<32 or not hmac.compare_digest(request.headers.get("Authorization","").encode(),("Bearer "+secret).encode()):
            abort(403)
        c.execute("DELETE FROM inbox_v1 WHERE published=0 AND created<?",(int(time.time())-90*86400,))
        action=request.form.get("action","list")
        ref=request.form.get("id","")
        if action=="publish":
            if not c.execute("UPDATE inbox_v1 SET published=1 WHERE kind='comment' AND id=?",(ref,)).rowcount: abort(400)
        elif action=="remove":
            c.execute("DELETE FROM inbox_v1 WHERE id=?",(ref,))
        elif action!="list": abort(400)
        rows=c.execute("SELECT id,kind,body,created,published FROM inbox_v1 ORDER BY published,created DESC LIMIT 500")
        return {"records":[dict(id=i,kind=k,text=box.decrypt(b).decode(),date=t,live=bool(p)) for i,k,b,t,p in rows]}


@counter.after_request
def headers(response):
    response.headers["Access-Control-Allow-Origin"] = origin
    response.headers["Access-Control-Allow-Headers"]="Authorization, Content-Type"
    response.headers["Access-Control-Allow-Methods"]="GET, POST, OPTIONS"
    response.headers["Cache-Control"] = "no-store"
    return response

@counter.route("/api/petition-clicks", methods=["GET","POST"])
def clicks():
    with closing(sqlite3.connect(db, timeout=10)) as c, c:
        if request.method == "POST":
            if request.headers.get("Origin") != origin:
                abort(403)
            browser = request.form.get("browser","")
            if not re.fullmatch("[a-f0-9]{32}",browser):
                abort(400)
            bucket = int(time.time()) // 900
            address = request.headers.get("X-Real-IP") or request.remote_addr or ""
            tag = hmac.digest(key, f"limit:{bucket}:{address}".encode(),"sha256").hex()
            c.execute("DELETE FROM click_limits WHERE expires<=?",(bucket,))
            c.execute("INSERT INTO click_limits VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n=n+1",(tag,bucket+1))
            if c.execute("SELECT n FROM click_limits WHERE k=?",(tag,)).fetchone()[0] > 120:
                abort(429)
            digest = hmac.digest(key,("petition-click:"+browser).encode(),"sha256").hex()
            c.execute("INSERT OR IGNORE INTO petition_clicks(browser_hash) VALUES(?)",(digest,))
        return {"total": c.execute("SELECT COUNT(*) FROM petition_clicks").fetchone()[0]}

def app(environ, start_response):
    target = counter if environ.get("PATH_INFO") in ("/api/petition-clicks","/api/community","/api/support","/api/review") else campaign
    return target(environ, start_response)

