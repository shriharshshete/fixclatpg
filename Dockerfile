FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends clamav fonts-dejavu-core poppler-utils && rm -rf /var/lib/apt/lists/* && useradd -m campaign && mkdir /data /backups && chown campaign /data /backups
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py common.py maintenance.py schema.sql petition.txt ./
COPY docs docs
USER campaign
ENV DB=/data/campaign.sqlite
CMD ["gunicorn","--bind","0.0.0.0:8000","--threads","6","--timeout","90","app:app"]
