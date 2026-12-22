"""Route anonymous button metrics separately from verified petition submissions."""
import os, sqlite3, re, hmac, time
from contextlib import closing
from flask import Flask, request, abort
from app import app as campaign

counter = Flask("petition_counter")
counter.config["MAX_CONTENT_LENGTH"] = 512
origin = "https://fixclatpg.in"
db = os.environ.get("DB") or "/data/campaign.sqlite"
key = os.environ["PRIVATE_KEY"].encode()
with closing(sqlite3.connect(db, timeout=10)) as conn:
    conn.execute("CREATE TABLE IF NOT EXISTS petition_clicks (browser_hash TEXT PRIMARY KEY)")
    conn.execute("CREATE TABLE IF NOT EXISTS click_limits (k TEXT PRIMARY KEY, expires INTEGER, n INTEGER)")
    conn.commit()

@counter.after_request
def headers(response):
    response.headers["Access-Control-Allow-Origin"] = origin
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
    target = counter if environ.get("PATH_INFO") == "/api/petition-clicks" else campaign
    return target(environ, start_response)
