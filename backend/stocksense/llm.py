"""
A small client for a language model on this PC, served by Ollama (M3.5, M3.6).

    llm = Llm.from_settings()
    reply = llm.ask("You read filings.", "Page 1: … Who is the auditor?", SCHEMA)
    reply.data      # the answer, parsed: Ollama holds the model to the JSON schema
    reply.model     # "qwen3.5:9b-q4_K_M@56671c2ab938": the exact weights, for the record

Temperature 0 and a fixed seed, so a run can be repeated. A prompt that doesn't fit the context is an
error, never cut short without saying so: a page the model didn't see can't be cited. `post` and `get`
are injected in tests, so nothing here needs a server or a GPU to be tested.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from typing import Callable

import httpx

from .config import get_settings

CONTEXT = 24_576     # tokens: ten pages of a prospectus and the answer
MAX_TOKENS = 700
TIMEOUT = 300.0      # seconds; the first call also loads the model
KEEP_ALIVE = "10m"   # then the GPU is free again
RETRIES = 1


class LlmError(RuntimeError):
    """The model couldn't be asked, or didn't answer in the shape asked for."""


@dataclass(frozen=True)
class Reply:
    data: dict
    model: str
    seconds: float
    prompt_tokens: int = 0
    output_tokens: int = 0


@dataclass
class Llm:
    model: str
    url: str = "http://127.0.0.1:11434"
    context: int = CONTEXT
    timeout: float = TIMEOUT
    keep_alive: str = KEEP_ALIVE
    post: Callable = httpx.post
    get: Callable = httpx.get
    _name: str | None = field(default=None, repr=False)

    @classmethod
    def from_settings(cls, model: str | None = None, **kwargs) -> "Llm":
        s = get_settings()
        return cls(model=model or s.llm_model, url=s.llm_url, **kwargs)

    def name(self) -> str:
        """The model with the first 12 characters of its weights' digest, so a result says what wrote it."""
        if self._name is None:
            models = self._json(self.get, "/api/tags").get("models", [])
            digest = next((m.get("digest", "") for m in models if m.get("name") == self.model), None)
            if digest is None:
                raise LlmError(f"{self.model} isn't on this server; it has {', '.join(m['name'] for m in models) or 'none'}")
            self._name = f"{self.model}@{digest.removeprefix('sha256:')[:12]}"
        return self._name

    def server_version(self) -> str:
        return self._json(self.get, "/api/version").get("version", "")

    def ask(self, system: str, user: str, schema: dict, max_tokens: int = MAX_TOKENS) -> Reply:
        """The model's answer as JSON that fits the schema. Raises LlmError if it can't be had."""
        body = {"model": self.model, "stream": False, "think": False, "format": schema, "keep_alive": self.keep_alive,
                "truncate": False, "shift": False,
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
                "options": {"temperature": 0, "seed": 0, "num_ctx": self.context, "num_predict": max_tokens}}
        name = self.name()
        t0 = time.monotonic()
        for attempt in range(RETRIES + 1):
            try:
                out = self._json(self.post, "/api/chat", json=body)
                break
            except LlmError as exc:
                if attempt == RETRIES or not isinstance(exc.__cause__, httpx.TransportError):
                    raise
        if out.get("done_reason") == "length":
            raise LlmError(f"{self.model} ran out of room for its answer ({max_tokens} tokens)")
        try:
            data = json.loads((out.get("message") or {}).get("content") or "")
        except ValueError as exc:
            raise LlmError(f"{self.model} didn't answer in JSON") from exc
        missing = [k for k in schema.get("required", []) if k not in data] if isinstance(data, dict) else ["everything"]
        if missing:
            raise LlmError(f"{self.model} left out {', '.join(missing)}")
        return Reply(data, name, round(time.monotonic() - t0, 2),
                     out.get("prompt_eval_count", 0), out.get("eval_count", 0))

    def load(self) -> None:
        """Put the model on the GPU with the context `ask` uses, without asking it anything."""
        self._json(self.post, "/api/generate", json={"model": self.model, "keep_alive": self.keep_alive,
                                                     "options": {"num_ctx": self.context}})

    def loaded(self) -> bool:
        return any(m.get("name") == self.model for m in self._json(self.get, "/api/ps").get("models", []))

    def weights_mb(self) -> int:
        """The size of the model's file, which its GPU memory can't be far above."""
        models = self._json(self.get, "/api/tags").get("models", [])
        return next((m.get("size", 0) for m in models if m.get("name") == self.model), 0) >> 20

    def unload(self) -> None:
        """Give the GPU back now rather than after `keep_alive`."""
        self._json(self.post, "/api/generate", json={"model": self.model, "keep_alive": 0})

    def _json(self, call: Callable, path: str, **kwargs) -> dict:
        try:
            res = call(self.url.rstrip("/") + path, timeout=self.timeout, **kwargs)
        except httpx.HTTPError as exc:
            raise LlmError(f"no answer from the model server at {self.url}: {exc}") from exc
        if res.status_code != 200:
            raise LlmError(f"the model server said {res.status_code}: {res.text[:200]}")
        return res.json()
