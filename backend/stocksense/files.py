"""Saving files safely. Kept apart from lake.py, so the API needn't load the database engine for it."""

from __future__ import annotations

import time
import uuid
from pathlib import Path

REPLACE_TRIES, REPLACE_WAIT = 25, 0.2  # five seconds in all


def write_atomic(path: Path, data: str | bytes) -> None:
    """Save a file via a temp file and rename. Jobs skip raw files that exist, so one cut off by a
    reboot or power cut must never be left half-written under its real name; and the API reads the
    published files while they are being replaced. Windows refuses to replace a file someone has open,
    so that is tried again for a few seconds."""
    tmp = path.parent / f".tmp-{uuid.uuid4().hex}"
    try:
        if isinstance(data, bytes):
            tmp.write_bytes(data)
        else:
            tmp.write_text(data, encoding="utf-8")
        for attempt in range(REPLACE_TRIES):
            try:
                tmp.replace(path)
                return
            except PermissionError:
                if attempt == REPLACE_TRIES - 1:
                    raise
                time.sleep(REPLACE_WAIT)
    finally:
        tmp.unlink(missing_ok=True)
