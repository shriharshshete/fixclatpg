FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends clamav fonts-dejavu-core poppler-utils gosu && rm -rf /var/lib/apt/lists/* && useradd -m campaign && mkdir /data /backups && chown campaign /data /backups
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py common.py maintenance.py schema.sql petition.txt build.py test_app.py ./
COPY balance.svg style.css site.js report.html template.csv CNAME ./
RUN python build.py && python test_app.py
ENV DB=/data/campaign.sqlite
CMD ["sh","-ec","chown campaign /data /backups; exec gosu campaign gunicorn --bind 0.0.0.0:${PORT:-8000} --threads 6 --timeout 90 app:app"]
