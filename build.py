from common import *
import html, json, qrcode
import qrcode.image.svg

root = Path("docs")
root.mkdir(exist_ok=True)
import shutil
for asset in ["balance.svg","style.css","site.js","report.html","template.csv","CNAME"]:
    shutil.copy(asset,root/asset)
qr = qrcode.make(
    "https://fixclatpg.in/petition/", image_factory=qrcode.image.svg.SvgPathImage
)
qr.save(str(root / "qr.svg"))
pages = dict(
    zip(
        "home controversy analysis ai marks audit legal library voices petition updates media submit about contact privacy terms admin setup verify withdraw".split(),
        "Home|The Controversy|Longest Option Analysis|AI-Generated Content Investigation|Marks Inflation|Question Paper Audit|Legal Grounds|Evidence Library|Student Voices|Sign Petition|Campaign Updates|Media Centre|Submit Evidence|About Us|Contact|Privacy Policy|Terms and Disclaimer|Admin|Setup|Verify endorsement|Withdraw endorsement".split(
            "|"
        ),
    )
)
sources = [
    (
        "PG syllabus",
        "Consortium of NLUs",
        "https://consortiumofnlus.ac.in/clat-2027/pg-syllabus.html",
        "Official · syllabus",
    ),
    (
        "PG format",
        "Consortium of NLUs",
        "https://clat2027.consortiumofnlus.ac.in/clat-2027/pg-question-format.html",
        "Official · indexed only",
    ),
    (
        "PG instructions",
        "Consortium of NLUs",
        "https://clat2027.consortiumofnlus.ac.in/clat-2027/pg-instructions.html",
        "Official · indexed only",
    ),
    (
        "Objections to the provisional key",
        "Law Prep Tutorial",
        "https://www.lawpreptutorial.com/blog/clat-pg/objectional-questions-provisional-answer-key/",
        "Expert opinion · unverified",
    ),
    (
        "Reported final key revisions",
        "Physics Wallah",
        "https://www.pw.live/clat-pg/exams/clat-pg-answer-key",
        "Secondary report · original needed",
    ),
    (
        "Anam Khan v Consortium of National Law Universities",
        "Delhi High Court",
        "https://delhihighcourt.nic.in/app/showFileJudgment/59406062025CW23642025_151800.pdf",
        "Judgment · 6 June 2025",
    ),
    (
        "Vanshika Yadav v Union of India",
        "Supreme Court",
        "https://api.sci.gov.in/supremecourt/2024/22797/22797_2024_1_1501_54391_Judgement_02-Aug-2024.pdf",
        "Judgment · 2 August 2024",
    ),
    (
        "Ran Vijay Singh v State of UP",
        "Supreme Court",
        "https://api.sci.gov.in/pdfdate/index1.php?dno=412372015&dt=2017-12-11&filename=supremecourt%2F2015%2F41237%2F41237_2015_Judgement_11-Dec-2017.pdf",
        "Judgment · 11 December 2017",
    ),
]


def link(i):
    return f'<a href="{html.escape(sources[i][2])}">{sources[i][0]} ↗</a>'


def nav(keys):
    return "".join(f'<a href="{k if k!="home" else "."}/">{pages[k]}</a>' for k in keys)


dash = """<section id="counts"><small>Campaign dashboard</small><h2>Verified signatures</h2><strong id="total">—</strong> / 10,000<progress id="progress" value="0" max="10000"></progress><div id="stats" class="cards"></div><div id="steps"></div></section>"""
share = """<section><small>Spread the word</small><h2>Share the petition</h2><div id="share"></div><p>#JusticeForCLATPG2027 #ReCLATPG2027 #CLATPG2027 #FairExamFairFuture</p></section>"""
search = '<label>Search records<input type="search" id="search"></label>'
body = {}
body["home"] = (
    """<div class="hero"><div><small>National student campaign &nbsp; / &nbsp; India</small><h1>Did CLAT PG 2027 test legal knowledge or the ability to spot the <em>longest option?</em></h1><p>Thousands of law graduates prepared for an examination intended to evaluate legal knowledge, comprehension and analytical ability. Candidates are now questioning whether predictable answer patterns, ambiguous questions and inadequate quality control compromised the fairness of the examination.</p><a class="btn" href="petition/">Sign the petition ↗</a> <a class="outline" href="analysis/">Examine the evidence</a><p><a href="report.html" download>↓ Download investigation report</a></p></div><figure><img src="balance.svg" alt="A balance weighs four answer options against a law book"><figcaption>120 Questions. Thousands of Futures.<br>One Demand — Fairness.</figcaption></figure></div>"""
    + dash
    + """<section><small>The investigation</small><div class="cards">"""
    + "".join(
        f'<a class="card" href="{k}/">0{i+1} ↗<h3>{pages[k]}</h3>{t}</a>'
        for i, (k, t) in enumerate(
            [
                ("analysis", "Try a strategy without reading the passage."),
                ("audit", "Trace objections from the booklet to the key."),
                ("legal", "Explore what courts require for a remedy."),
            ]
        )
    )
    + "</div></section>"
)
body["controversy"] = (
    f"""<h2>What was the exam meant to measure?</h2><p>The {link(0)} asks candidates to understand legal extracts, identify arguments and apply principles. A length cue could reward a different skill. To test it, hide the passage, preserve all four choices and score a rule fixed in advance.</p><h2>What would settle this?</h2><p>Two readers should transcribe every original booklet separately, reconcile differences and map shuffled questions to one master number. Count subject coverage and distinguish literal retrieval from application to new facts. Compare passage difficulty using anonymised response rates. Flag giveaway grammar, implausible alternatives and proof-reading errors.</p><h2>Who could object?</h2><p>Compare the time allowed, cost per challenge, refund decisions, accessible formats and reasons supplied. Preserve dated notices, receipts and rejection messages with identities removed. A prior year's fee cannot establish this year's terms.</p><p>{link(3)} is a coaching provider’s assessment. {link(4)} describes three changes. Neither establishes systemic failure. Social posts are leads only. This inquiry covers PG exclusively.</p>"""
)
body["analysis"] = (
    """<h2>Could you score without reading the passage?</h2><p>A candidate who can reliably choose by length alone could gain marks without interpreting the law. Even a high simulated score cannot tell us who actually used the cue.</p><p id="pending">Analysis pending</p><div id="analysis"></div><h3>Reading the grid</h3>Green ✓ correct · Red × incorrect · Yellow = tie · Grey – pending or excluded.<div id="grid"></div><h2>The blind guessing challenge</h2><div id="guess">Analysis pending</div><h3>Counting rules</h3><p>Remove leading (A), A. or A) labels followed by whitespace. Collapse whitespace and count tokens containing a letter or number. Attached punctuation, hyphenated terms and decimals stay together. Standalone punctuation is ignored. Character counts include internal spaces and punctuation. The percentage gap divides the top two lengths’ difference by the runner-up. Equal maxima are ties. Excluded items earn nothing.</p><p>Each rank uses only unambiguous positions for accuracy. A random answer has a 25% chance under uniform guessing with one accepted choice. The exploratory 95% interval resamples whole passages. A one-sided randomisation test rotates the four answer labels together within each passage under a label-exchangeability assumption. Both use 4,000 draws. Few passages, unequal letter frequencies and choosing a rule after seeing the paper limit inference. No comparable previous booklet has been authenticated.</p>"""
)
body["ai"] = (
    """<h2>Who wrote our question paper?</h2><p>Authorship remains unknown. Repetitive syntax, generic distractors, long qualifications and repeated reasoning may arise from templates or human editing. Detector scores cannot establish authorship.</p><h3>Check each source</h3><p>Compare the extract with the signed decision, separate majority reasons from dissent, verify citations and terminology, and look for invented propositions or missing exceptions. Record differences before assessing their effect on the answer.</p><div id="comparisons"></div><h3>Disclosures requested</h3><p>Was generative AI used to draft, summarise or alter choices? Who reviewed each item? Did subject experts validate it? Was moderation independent? Were automated checks for answer patterns run before release?</p>"""
)
body["marks"] = (
    """<h2>When higher marks may no longer reflect higher merit</h2><p>Rank compression means many candidates sit within a small score interval. Compare equal exam scales and cohort sizes before drawing conclusions. Difficulty, stronger preparation and changes in participation can also move cutoffs. Linking a length cue to ranks would require anonymised item responses.</p><h3>Official series · 2022–2027</h3><div id="history"></div><div id="plots"></div><h3>Anonymous submissions</h3><p>Only groups of five or more are shown in five-mark bands. These volunteers cannot represent the entire cohort.</p><div id="bands"></div><div id="entry"></div>"""
)
body["audit"] = (
    """<p>Compare provisional and final keys by canonical question number. Equivalent items from different sets share a single record. Publication requires source review. No original key has been authenticated here yet.</p>"""
    + search
    + '<div id="disputes"></div><div id="changes"></div>'
)
body["legal"] = (
    f"""<h2>What could a court review?</h2><p>An Article 14 argument needs evidence of arbitrary treatment or an irrational link between selection and the skills advertised. An identical paper for everyone makes a simple unequal-treatment claim harder. Compare the notified syllabus with performance under a content-blind rule.</p><p>For Article 226, counsel should address public duty, jurisdiction, timing and the exact relief sought. Identify a published assurance before alleging legitimate expectation. Preserve evidence of denied access to objections, departures from stated procedure or missing reasons. A request for disclosure must account for legitimate confidentiality.</p><article><h3>{link(5)}</h3>Delhi High Court · 6 June 2025 · 2025:DHC:4915-DB · ¶17<p>The court used authoritative attribution to correct the answer to master Q98. A precise contradiction supported by original material gives a court a narrower option than cancelling an examination. This concerned an earlier PG paper.</p></article><article><h3>{link(7)}</h3>Supreme Court · 11 December 2017 · 2017 INSC 1209 · ¶30<p>Courts generally defer to expert evaluation. Establish a manifest error with clear evidence. A competing interpretation or suspicion alone is weak.</p></article><article><h3>{link(6)}</h3>Supreme Court · 2 August 2024 · 2024 INSC 568 · Part B, reproduced order ¶12<p>The reach of a breach, ability to isolate its effects and costs of a retest matter. This concerned NEET. For a design challenge, demonstrate why corrections or rescoring cannot protect merit before seeking a fresh examination.</p></article><p>Research notes only. Check subsequent orders and obtain individual advice promptly. A petition does not suspend deadlines.</p>"""
)
body["library"] = (
    search
    + "<p>Checked 22 December 2026. Publication dates are unspecified where unavailable. Prioritise official records, independently verified analyses, expert opinion, media reports, then uncorroborated accounts.</p>"
    + "".join(
        f"<article><small>{s[3]}</small><h3>{link(i)}</h3>{s[1]}</article>"
        for i, s in enumerate(sources)
    )
    + '<div id="sources"></div>'
)
body["voices"] = (
    '<p>Anonymous experiences are reviewed before publication. Remove names, contact details and allegations against individuals.</p><div id="voices"></div><div id="entry"></div>'
)
body["petition"] = (
    dash
    + '<div class="split"><article><small>Petition version '
    + version
    + "</small>"
    + "".join("<p>" + html.escape(l) + "</p>" for l in petition.split("\n\n"))
    + "<p>Source for reported changes · "
    + link(4)
    + '</p></article><aside id="entry"></aside></div>'
    + share
    + '<h2>Supporter wall</h2><div id="wall"></div>'
)
body["updates"] = '<div id="campaign_updates"></div>'
body["media"] = (
    share
    + '<h2>Press kit</h2><p><a href="report.html" download>Download the research brief</a> · <a href="contact/">Contact the campaign</a></p><div id="posters"></div>'
    + dash
)
body["submit"] = (
    '<p>Include the booklet, number, exact issue, source and requested remedy. Remove personal information before uploading. Submissions remain private during review. Nothing is automatically published.</p><div id="entry"></div>'
)
body["about"] = (
    '<h2>120 Questions. Thousands of Futures. One Demand — Fairness.</h2><p>Students across India seek independent academic and statistical review. We support a fee-free fresh examination if material systemic defects are established. Organisers welcome contrary evidence and expert scrutiny.</p><a href="contact/">Request a correction</a>'
)
body["contact"] = (
    '<h2>Contact and corrections</h2><p>Include the page, disputed wording, supporting source and proposed change. Editors will check the original, correct substantiated errors and record material changes in Campaign Updates. Include a reply address if needed.</p><div id="entry"></div>'
)
body["privacy"] = (
    '<p>Endorsement details are encrypted for review. Name, state, reference and verification status may accompany the petition to its addressees. Only optional first name and state or moderated comments appear individually online. Counts include all supporters. Email delivery uses Resend and abuse prevention uses Turnstile. Do not send identity documents or login details.</p><p>Use the confirmation link to withdraw. Pending links last 30 minutes. Private uploads and messages are scheduled for removal after 90 days. Active endorsements stay until withdrawal or campaign closure. Backups may persist for 30 days. To request erasure include your reference and a return address for verification.</p><div id="entry"></div>'
)
body["terms"] = (
    "<p>Submit only material you can lawfully share. Do not identify third parties. Campaign research is open to correction and provides no guarantee of legal relief. Signing is voluntary. This platform does not file official objections or court proceedings.</p>"
)
body["setup"] = (
    '<h2>Submissions are paused</h2><p>The campaign server must be connected before collecting any information. No signature is counted here. Administrators should configure persistent storage, email, two-factor access and Turnstile on the server.</p><a href="https://github.com/shriharshshete/fixclatpg#deployment">Deployment instructions ↗</a>'
)
for k in ["admin", "verify", "withdraw"]:
    body[k] = '<div id="entry"></div>'
for k, title in pages.items():
    base = "../" if k != "home" else "./"
    folder = root / k if k != "home" else root
    folder.mkdir(exist_ok=True)
    (folder / "index.html").write_text(
        f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><base href="{base}"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>{title} | Justice for CLAT PG 2027</title><meta name="description" content="Student-led investigation into CLAT PG 2027. Review the evidence and sign for an independent audit."><meta property="og:title" content="{title} | Justice for CLAT PG 2027"><meta property="og:image" content="https://fixclatpg.in/balance.svg"><link rel="stylesheet" href="style.css"><script defer src="config.js"></script><script defer src="site.js?v=bc690a5"></script></head><body data-page="{k}"><header><a class="logo" href="./"><b>§</b> Justice for CLAT PG 2027</a><nav>{nav(['controversy','analysis','library'])}</nav><button id="theme" aria-label="Toggle dark mode">◐</button><button id="menu" aria-expanded="false">☰ Menu</button><a class="btn" href="petition/">Sign petition</a></header><div hidden id="drawer">{nav(list(pages)[:18])}</div><main><div id="notice" role="status"></div>{'' if k=='home' else '<small>Justice for CLAT PG 2027 &nbsp; / &nbsp; India</small><h1>'+title+'</h1>'}{body[k]}</main><footer><div>{nav(list(pages)[:18])}</div><p>Justice for CLAT PG 2027 is an independent student-led initiative. It is not affiliated with or endorsed by the Consortium of National Law Universities. Reported concerns are distinguished from independently verified findings. The campaign seeks transparency, an independent investigation and appropriate remedies through lawful and peaceful means.</p></footer></body></html>"""
    )
(root / "config.js").write_text(
    "const config="
    + json.dumps(
        dict(
            states=states,
            roles=roles,
            fields=fields,
            consent=consent,
            version=version,
            petition=petition,
        )
    )
    + ";"
)
(root / "sitemap.xml").write_text(
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
    + "".join(
        "<url><loc>https://fixclatpg.in/"
        + (k + "/" if k != "home" else "")
        + "</loc></url>"
        for k in list(pages)[:17]
    )
    + "</urlset>"
)

for path in root.rglob("*"):
    if path.is_dir(): continue
    if path.parent==root:
        shutil.copy(path,path.name)
    else:
        name=path.parent.name
        Path(name+".html").write_text(f"---\npermalink: /{name}/\n---\n"+path.read_text())
