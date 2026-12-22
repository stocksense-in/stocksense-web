import httpx
import pytest

from stocksense.llm import Llm, LlmError

SCHEMA = {"type": "object", "properties": {"answer": {"type": "string"}}, "required": ["answer"]}


class Server:
    """Stands in for Ollama: remembers what it was sent and gives the answers it was told to."""

    def __init__(self, *replies, status=200):
        self.replies, self.status, self.sent = list(replies), status, []

    def get(self, url, timeout):
        body = {"models": [{"name": "small:1b", "digest": "abcdef0123456789"}]} if url.endswith("/api/tags") else {"version": "0.40"}
        return httpx.Response(200, json=body)

    def post(self, url, timeout, json):
        self.sent.append(json)
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return httpx.Response(self.status, json=reply)


def llm(server, model="small:1b"):
    return Llm(model, post=server.post, get=server.get)


def said(content, **extra):
    return {"message": {"content": content}, "prompt_eval_count": 90, "eval_count": 7, "done_reason": "stop", **extra}


def test_ask_sends_the_schema_at_temperature_0_and_records_the_model():
    server = Server(said('{"answer": "42"}'))
    reply = llm(server).ask("system", "question", SCHEMA)
    assert reply.data == {"answer": "42"} and reply.model == "small:1b@abcdef012345"
    assert (reply.prompt_tokens, reply.output_tokens) == (90, 7)
    body = server.sent[0]
    assert body["format"] == SCHEMA and body["options"]["temperature"] == 0 and body["stream"] is False
    assert body["truncate"] is False  # a prompt too long for the model is an error, not cut short
    assert [m["role"] for m in body["messages"]] == ["system", "user"]
    assert llm(server).server_version() == "0.40"


@pytest.mark.parametrize("reply,message", [
    (said("not json"), "JSON"),
    (said("{}"), "left out answer"),
    (said("[1]"), "left out"),
    (said('{"answer": "4', done_reason="length"), "ran out of room"),
])
def test_an_answer_in_the_wrong_shape_is_an_error(reply, message):
    with pytest.raises(LlmError, match=message):
        llm(Server(reply)).ask("s", "q", SCHEMA)


def test_a_dropped_connection_is_tried_once_more():
    server = Server(httpx.ConnectError("refused"), said('{"answer": "ok"}'))
    assert llm(server).ask("s", "q", SCHEMA).data == {"answer": "ok"}
    with pytest.raises(LlmError, match="no answer from the model server"):
        llm(Server(httpx.ConnectError("refused"), httpx.ConnectError("refused"))).ask("s", "q", SCHEMA)


def test_server_errors_and_unknown_models_say_what_happened():
    with pytest.raises(LlmError, match="400"):
        llm(Server({"error": "prompt too long"}, status=400)).ask("s", "q", SCHEMA)
    with pytest.raises(LlmError, match="isn't on this server; it has small:1b"):
        llm(Server(), model="big:70b").ask("s", "q", SCHEMA)
