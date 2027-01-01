# StockSense API. Build from backend/:  docker build -t stocksense-api .
# Run:  docker run -p 8000:8000 -e SUPABASE_URL=... -e SUPABASE_ANON_KEY=... -e API_CORS_ORIGINS=https://... stocksense-api
# Never give it the service-role key: the API only reads. Steps and settings: docs/launch-checklist.md
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 PORT=8000
# Whose word about the visitor's address counts: private networks (the host's own proxy) and Cloudflare's (https://www.cloudflare.com/ips/,
# read 25 December 2026). The header is read from the right, past these, so an address a visitor writes into it himself is never used. Never "*".
ENV FORWARDED_ALLOW_IPS=127.0.0.1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,100.64.0.0/10,fc00::/7,173.245.48.0/20,103.21.244.0/22,103.22.200.0/22,103.31.4.0/22,141.101.64.0/18,108.162.192.0/18,190.93.240.0/20,188.114.96.0/20,197.234.240.0/22,198.41.128.0/17,162.158.0.0/15,104.16.0.0/13,104.24.0.0/14,172.64.0.0/13,131.0.72.0/22,2400:cb00::/32,2606:4700::/32,2803:f800::/32,2405:b500::/32,2405:8100::/32,2a06:98c0::/29,2c0f:f248::/32
WORKDIR /app
COPY requirements-api.txt .
# The packages' own tests are a fifth of their size. Python's library comes uncompiled, and the API's user can't save it compiled: every start, and every
# prospectus (a process of its own), would compile it again.
RUN pip install --no-cache-dir --root-user-action=ignore -r requirements-api.txt \
    && find /usr/local/lib/python3.12/site-packages -name tests -prune -exec rm -r {} + \
    && python -m compileall -q --invalidation-mode unchecked-hash -x site-packages /usr/local/lib/python3.12 \
    && useradd --system --uid 10001 app

COPY stocksense ./stocksense
RUN python -m compileall -q --invalidation-mode unchecked-hash stocksense
# NSE's list of companies with their ISINs.
COPY _nse_symbols_cache.json ./
# Its own user may write only here: STOCKSENSE_DATA_URL brings newer files.
COPY --chown=app data ./data
USER app

EXPOSE 8000
# Hosts set $PORT. They also sit in front as a proxy, so the visitor's address comes in a header; the one-upload-
# from-each-address limit needs it. Some hosts (Fly.io) add the app's own public address at the end: give that in APP_ADDRESS, or every visitor
# counts as one. More than one worker: nearly 400 MB each, so not on a machine of 1 GB. Give it 30 seconds to stop.
# No request log: a request for prices names the shares someone owns, and the line would hold their address too.
CMD ["sh", "-c", "exec uvicorn stocksense.api:app --host 0.0.0.0 --port ${PORT} --workers ${WEB_CONCURRENCY:-1} --timeout-graceful-shutdown 20 --no-server-header --no-access-log --forwarded-allow-ips \"$FORWARDED_ALLOW_IPS${APP_ADDRESS:+,$APP_ADDRESS}\""]
