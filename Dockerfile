FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
COPY requirements-otel.txt .
RUN pip install --no-cache-dir -r requirements.txt -r requirements-otel.txt
COPY main.py storage.py admin_api.py monitoring.py clerk_auth.py mcp_clerk_auth.py studio.html ./
COPY scripts scripts/
ENV PYTHONUNBUFFERED=1 DATA_DIR=/data PORT=8080
RUN mkdir -p /data
EXPOSE 8080
CMD ["sh", "-c", "exec opentelemetry-instrument uvicorn main:app --host 0.0.0.0 --port ${PORT:-8080} --workers 1"]
