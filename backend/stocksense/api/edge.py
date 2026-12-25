"""
What stands between the open internet and the routes: how long each answer may be kept, and limits on uploads.

`CacheHeaders` lets browsers and a CDN answer repeat requests, so a busy day costs the server little:
Cache-Control by route, an ETag so an unchanged answer is sent as a few bytes, and one CORS header that is
the same for everybody. `UploadLimits` refuses oversized, crowded or endless uploads before they fill the disk.
"""

from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import json
import re
from typing import Callable

from starlette.datastructures import Headers, MutableHeaders

# (browser seconds, CDN seconds). A CDN may also hand out an old answer while it fetches a new one, or if we are down.
PRICES = (30, 60)
NEWS = (120, 300)
DAILY = (300, 1800)  # files the engine rewrites once a day
NEVER = "no-store"
# With delayed prices on, a page must not put together answers from two different days, so none outlives the others.
LATE = "public, max-age=30, s-maxage=60"

RULES: list[tuple[re.Pattern, tuple[int, int]]] = [(re.compile(p), kept) for p, kept in (
    (r"^/(news|geopolitics|ipos|ipos/listings|stocks/[^/]+/news)$", NEWS),
    (r"^/(learn|mf|themes|prospectus|geopolitics/analogues)(/|$)", DAILY),
    (r"^/(addresses|alerts|calendar|directory|economy|ipos/pipeline|ipos/record|sectors|stocks/actions|stocks/names)$", DAILY),
    (r"^/stocks/[^/]+/(events|holders|financials|dividends|concall|trading)$", DAILY),
    (r"^/(market/|stocks)", PRICES),
)]


def cache_control(path: str, query: str, status: int, late: bool = False) -> str:
    if status == 404 and path != "/health":
        return "public, max-age=60"
    rule = next((kept for pattern, kept in RULES if pattern.match(path)), None)
    if rule is None or status not in (200, 304):
        return NEVER
    if path.endswith("/history") and "range=1d" not in query:
        rule = NEWS
    browser, cdn = rule
    if "symbols=" in query:  # one person's watchlist: nobody else will ask for it
        return f"private, max-age={min(browser, 30) if late else browser}"
    if late:
        return LATE
    return f"public, max-age={browser}, s-maxage={cdn}, stale-while-revalidate={cdn * 10}, stale-if-error=86400"


class CacheHeaders:
    """Buffers GET answers (all are JSON of known size) to give them an ETag."""

    def __init__(self, app, late: bool = False, brief: Callable[[], bool] = lambda: False):
        """`brief`: whether what we say now should soon be asked again."""
        self.app, self.late, self.brief = app, late, brief

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in ("GET", "HEAD"):
            return await self.app(scope, receive, send)
        start, body = None, bytearray()

        async def hold(message):
            nonlocal start
            if message["type"] == "http.response.start":
                start = message
                return
            body.extend(message.get("body", b""))
            if message.get("more_body"):
                return
            headers = MutableHeaders(raw=start["headers"])
            headers["X-Content-Type-Options"] = "nosniff"
            # A route says "no-store" itself when its answer is only empty because something is down.
            if headers.get("cache-control") != NEVER:
                headers["Cache-Control"] = cache_control(scope["path"], scope.get("query_string", b"").decode("latin-1"), start["status"], self.late or self.brief())
            # Anyone may read these answers: there is no sign-in and nothing private in them. One value for every site, because
            # a CDN keeps one copy; kept with a single site's name, it would be refused by the browser everywhere else.
            headers["Access-Control-Allow-Origin"] = "*"
            if "vary" in headers:
                del headers["vary"]
            sent = bytes(body)
            if start["status"] == 200:
                tag = f'W/"{hashlib.blake2b(sent, digest_size=12).hexdigest()}"'
                headers["ETag"] = tag
                asked = Headers(scope=scope).get("if-none-match", "")
                if tag in (t.strip() for t in asked.split(",")):
                    start["status"], sent = 304, b""
                    for name in ("content-length", "content-type"):
                        if name in headers:
                            del headers[name]
            await send(start)
            await send({"type": "http.response.body", "body": sent})

        await self.app(scope, receive, hold)


class UploadLimits:
    """
    At most `at_once` uploads in all and one from each address, no more than `max_bytes`, sent within `seconds`.
    The rest are told to come back at once: waiting uploads would hold disk space, threads or both.
    """

    def __init__(self, app, max_bytes: int, at_once: int = 4, seconds: float = 300):
        self.app, self.max_bytes, self.at_once, self.seconds = app, max_bytes, at_once, seconds
        self.uploading: list[str] = []

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        who = _connection((scope.get("client") or ("?",))[0])
        too_big = f"That file is over {self.max_bytes // (1024 * 1024)} MB. Upload the DRHP or RHP PDF only."
        length = Headers(scope=scope).get("content-length", "")
        if length.isdigit() and int(length) > self.max_bytes:
            return await _refuse(send, 413, too_big)
        if who in self.uploading:
            return await _refuse(send, 429, "A prospectus from your connection is still being read. Try again when it is done.")
        if len(self.uploading) >= self.at_once:
            return await _refuse(send, 503, "The scanner is busy with other prospectuses. Try again in a minute.")

        deadline = asyncio.get_running_loop().time() + self.seconds
        received, ended, refused, started = 0, False, None, False

        async def limited():
            nonlocal received, ended, refused
            if ended:
                return await receive()
            try:
                message = await asyncio.wait_for(receive(), max(0.0, deadline - asyncio.get_running_loop().time()))
            except asyncio.TimeoutError:
                refused = (408, "The upload took too long. Try again on a faster connection.")
                raise _Refused from None
            received += len(message.get("body", b""))
            ended = not message.get("more_body")
            if received > self.max_bytes:
                refused = (413, too_big)
                raise _Refused
            return message

        async def watched(message):
            nonlocal started
            if refused is None:
                started = True
                await send(message)

        self.uploading.append(who)
        try:
            await self.app(scope, limited, watched)
        except _Refused:
            pass
        finally:
            self.uploading.remove(who)
        if refused and not started:
            await _refuse(send, *refused)


def _connection(address: str) -> str:
    """One line, however many addresses it has: over IPv6 each is given a /64."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    if ip.version == 4:
        return address
    return str(ip.ipv4_mapped or ipaddress.ip_network((int(ip), 64), strict=False))


class _Refused(Exception):
    """The upload broke a limit; what to say is already decided."""


async def _refuse(send, status: int, detail: str) -> None:
    body = json.dumps({"detail": detail}).encode()
    await send({"type": "http.response.start", "status": status, "headers": [
        (b"content-type", b"application/json"), (b"content-length", str(len(body)).encode()), (b"cache-control", b"no-store")]})
    await send({"type": "http.response.body", "body": body})
