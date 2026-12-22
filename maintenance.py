"""Run daily in a private job with the same DB and secrets as the server."""

from app import *
from tempfile import TemporaryDirectory

backup = Path(env["BACKUPS"])
backup.mkdir(mode=0o700, parents=True, exist_ok=True)
key = Fernet(env["BACKUP_KEY"])
with sqlite3.connect(dbfile) as db:
    for table, col, days in [
        ("limits", "t", 1),
        ("verification_requests", "expires", 0),
        ("evidence", "at", 90),
        ("deletion_requests", "at", 90),
        ("audit_logs", "at", 180),
    ]:
        db.execute(f"delete from {table} where {col}<?", (now() - days * 86400,))
    db.execute(
        "update marks_submissions set file=null where at<?", (now() - 90 * 86400,)
    )
    db.execute(
        "delete from testimonials where approved=0 and at<?", (now() - 90 * 86400,)
    )
    db.commit()
    with TemporaryDirectory() as tmp:
        f = Path(tmp) / "snapshot"
        with sqlite3.connect(f) as dest:
            db.backup(dest)
        (backup / f"campaign-{now()}.bak").write_bytes(key.encrypt(f.read_bytes()))
for f in backup.glob("campaign-*.bak"):
    if f.stat().st_mtime < now() - 30 * 86400:
        f.unlink()
