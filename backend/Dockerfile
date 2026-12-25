# StockSense API. Build from backend/:  docker build -t stocksense-api .
# Run:  docker run -p 8000:8000 -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... -e API_CORS_ORIGINS=https://... stocksense-api
# Never give it the service-role key: the API only reads. Steps and settings: docs/launch-checklist.md
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=8000 FORWARDED_ALLOW_IPS=*
WORKDIR /app
COPY requirements-api.txt .
RUN pip install --no-cache-dir -r requirements-api.txt && useradd --system --uid 10001 app

COPY stocksense ./stocksense
# NSE's list of companies with their ISINs.
COPY _nse_symbols_cache.json ./
# Its own user may write only here: STOCKSENSE_DATA_URL brings newer files.
COPY --chown=app data ./data
USER app

EXPOSE 8000
# Hosts set $PORT. They also sit in front as a proxy, so the visitor's address comes in a header; the one-upload-
# from-each-address limit needs it. More than one worker: 330 MB each.
# No request log: a request for prices names the shares someone owns, and the line would hold their address too.
CMD ["sh", "-c", "exec uvicorn stocksense.api:app --host 0.0.0.0 --port ${PORT} --workers ${WEB_CONCURRENCY:-1} --timeout-graceful-shutdown 20 --no-server-header --no-access-log"]
