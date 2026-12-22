import os, tempfile, pyotp, unittest, io
from cryptography.fernet import Fernet
from werkzeug.security import generate_password_hash

tmp = tempfile.TemporaryDirectory()
os.environ.update(
    DB=tmp.name + "/test.sqlite",
    SESSION_SECRET=os.urandom(30).hex(),
    PRIVATE_KEY=Fernet.generate_key().decode(),
    ADMIN_HASH=generate_password_hash("test-only"),
    TOTP_SECRET=pyotp.random_base32(),
    SITE="https://localhost",
    TURNSTILE_SECRET="test",
    TURNSTILE_SITE="test",
    RESEND_KEY="test",
    SENDER="test",
)
import app as a

out = []
a.mail = lambda address, body: out.append(body)
a.captcha = lambda: None
a.app.testing = True


class Journey(unittest.TestCase):
    def test_lifecycle(self):
        c = a.app.test_client()

        def get(p="public"):
            return c.get("/api/" + p, base_url=a.origin)

        def post(p, **kw):
            return c.post(
                "/api/" + p, data=kw, headers={"Origin": a.origin}, base_url=a.origin
            )

        self.assertEqual(get("admin/export/pdf").status_code, 403)
        self.assertEqual(get().json["total"], 0)
        self.assertEqual(
            post("submit/marks", year=2027, score=125, air=2, consent="on").status_code,
            400,
        )
        self.assertEqual(
            post("submit/marks", year=2027, score=75, air=2, consent="on").status_code,
            200,
        )
        self.assertEqual(get().json["marks"], [])
        self.assertEqual(
            post(
                "submit/evidence", category="Judgment", body="private evidence"
            ).status_code,
            200,
        )
        self.assertNotIn("private evidence", str(get().json))
        self.assertEqual(
            c.post(
                "/api/sign",
                base_url=a.origin,
                headers={"Origin": "https://other.invalid"},
            ).status_code,
            403,
        )
        for public in [False, True]:
            data = dict(
                v=a.version,
                email="Test@example.invalid",
                name="Test Only",
                typed="Test Only",
                state="Goa",
                role=a.roles[0],
                consent="on",
                reason="private text",
            )
            if public:
                data.update(wall="on", comment="on")
            self.assertEqual(post("sign", **data).status_code, 200)
            self.assertEqual(get().json["total"], 0)
            t = out[-1].split("#")[-1]
            self.assertEqual(post("verify", token=t).status_code, 400)
            self.assertEqual(post("verify", token=t, endorse="on").status_code, 200)
            self.assertEqual(post("verify", token=t, endorse="on").status_code, 400)
            w = out[-1].split("#")[-1]
            self.assertEqual(post("sign", **data).status_code, 200)
            d = get().json
            self.assertEqual(d["total"], 1)
            self.assertEqual(
                d["wall"], ["Test — Goa" if public else "Anonymous Supporter"]
            )
            self.assertNotIn("private text", str(d))
            self.assertNotIn("example.invalid", str(d))
            if not public:
                self.assertEqual(
                    post("login", password="test-only", otp="wrong").status_code, 403
                )
                self.assertEqual(
                    post(
                        "login",
                        password="test-only",
                        otp=pyotp.TOTP(a.env["TOTP_SECRET"]).now(),
                    ).status_code,
                    200,
                )
            pdf = get("admin/export/pdf")
            self.assertTrue(pdf.data.startswith(b"%PDF"))
            text = a.subprocess.check_output(["pdftotext", "-", "-"], input=pdf.data)
            self.assertIn(b"Test Only", text)
            self.assertNotIn(b"example.invalid", text)
            if public:
                post("admin/manage", action="approve", table="testimonials", id=1)
                self.assertEqual(len(get().json["voices"]), 1)
            self.assertEqual(post("withdraw", token=w).status_code, 200)
            self.assertEqual(get().json["total"], 0)
            self.assertEqual(get().json["voices"], [])
        with a.app.app_context():
            for i in range(2):
                a.sql("insert into evidence(ext) values('pdf')")
            a.g.db.commit()
        csv = a.Path("docs/template.csv").read_text() + "".join(
            f"{i},Star,Law,{i//5},(A) two words,B. one,one,one,A,A\n"
            for i in range(1, 121)
        )
        self.assertEqual(
            post(
                "admin/manage",
                action="import",
                table="questions",
                paper="2",
                key="3",
                reviewed="on",
                csv=(io.BytesIO(csv.encode()), "review.csv"),
            ).status_code,
            200,
        )
        self.assertEqual(get().json["audit"][0]["words"], [2, 1, 1, 1])


if __name__ == "__main__":
    unittest.main()
