# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Iskandar Putra (https://github.com/iskandarputra/agents_office)
"""Shows any Python program that uses AI in the Agent office. One file, no packages needed.

    from agent_office import Agent
    with Agent("Price checker", role="My script", model="deepseek-flash") as me:
        with me.turn("Compare three suppliers"):
            with me.step("web", "Reading the price lists"):
                ...

Everything goes to the office on this computer. If the office is closed, your program carries on as if this weren't here.
Never pass keys, passwords or anything private as text: it shows on the screen.
"""

import atexit
import json
import os
import queue
import threading
import time
import uuid
import urllib.parse
import urllib.request
from contextlib import contextmanager

KINDS = ("edit", "read", "run", "web", "plan", "delegate", "other")


def _config():
    base = os.environ.get("AGENT_OFFICE_DIR") or os.path.join(
        os.environ.get("XDG_DATA_HOME") or os.path.join(os.path.expanduser("~"), ".local", "share"), "agent-office"
    )
    try:
        with open(os.path.join(base, "config.json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _host(url):
    """Where a program sends its AI requests, so work that goes through LiteLLM isn't counted twice."""
    if not url:
        return None
    u = urllib.parse.urlsplit(url)
    return f"{(u.hostname or '').replace('localhost', '127.0.0.1')}:{u.port or (443 if u.scheme == 'https' else 80)}"


class _Sender(threading.Thread):
    """Sends in the background, in order, so the office can never slow your program down."""

    def __init__(self):
        super().__init__(daemon=True)
        self.q, self.cfg = queue.Queue(maxsize=1000), _config()
        self.http = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # this computer only, never through a proxy
        if self.cfg:
            self.start()
            atexit.register(self.flush)

    def put(self, event):
        if self.cfg:
            try:
                self.q.put_nowait(event)
            except queue.Full:
                pass

    def run(self):
        while True:
            batch = [self.q.get()]
            while len(batch) < 100 and not self.q.empty():
                batch.append(self.q.get_nowait())
            try:
                req = urllib.request.Request(
                    f"http://127.0.0.1:{self.cfg['port']}/api/events",
                    json.dumps(batch).encode(),
                    {"content-type": "application/json", "authorization": f"Bearer {self.cfg['token']}"},
                )
                self.http.open(req, timeout=1.5).read()
            except Exception:
                pass  # the office is closed
            for _ in batch:
                self.q.task_done()

    def flush(self, seconds=2.0):
        end = time.time() + seconds
        while self.q.unfinished_tasks and time.time() < end:
            time.sleep(0.02)


_sender = None


class Agent:
    def __init__(self, name, role="Script", model=None, provider=None, project=None, parent=None, source="python", via=None):
        global _sender
        _sender = _sender or _Sender()
        self.id = f"{source}-{uuid.uuid4().hex[:12]}"
        self.base = {
            k: v
            for k, v in dict(
                agent=self.id,
                name=name,
                role=role,
                model=model,
                provider=provider,
                source=source,
                project=project or os.path.basename(os.getcwd()),
                parent=parent.id if parent else None,
                via=_host(via),
            ).items()
            if v
        }

    def send(self, type, **more):
        _sender.put({**self.base, "type": type, "ts": int(time.time() * 1000), **{k: v for k, v in more.items() if v}})

    def __enter__(self):
        self.send("agent.arrive")
        return self

    def __exit__(self, *_):
        self.send("agent.leave")

    @contextmanager
    def turn(self, text=None):
        """One piece of work you gave it. Outside a turn it's idle; inside a turn, between steps, it's thinking."""
        self.send("turn.start", text=text)
        try:
            yield self
        except BaseException:
            self.send("turn.failed", text="Stopped by an error")
            raise
        self.send("turn.end")

    @contextmanager
    def step(self, kind, text):
        """One thing it does. kind is edit, read, run, web, plan, delegate or other."""
        if kind not in KINDS:
            raise ValueError(f"kind must be one of {', '.join(KINDS)}")
        call = uuid.uuid4().hex[:12]
        self.send("tool.start", kind=kind, text=text, call=call)
        try:
            yield
        except BaseException:
            self.send("tool.error", call=call)
            raise
        self.send("tool.end", call=call)

    @contextmanager
    def needs_you(self, text):
        """Use around input() or anything else that waits for a person."""
        self.send("input.needed", text=text)
        try:
            yield
        finally:
            self.send("input.cleared")

    def used(self, usage, call=None):
        """Counts the tokens of one answer. Pass the "usage" part of the answer as the service sent it."""
        g = usage.get if isinstance(usage, dict) else lambda k, d=None: getattr(usage, k, d)
        total, out = g("prompt_tokens") or g("input_tokens") or 0, g("completion_tokens") or g("output_tokens") or 0
        if g("cache_read_input_tokens") is not None:  # Anthropic's format counts reused input separately
            new, read, write = total, g("cache_read_input_tokens") or 0, g("cache_creation_input_tokens") or 0
        else:  # OpenAI's and DeepSeek's formats include it in the total
            d = g("prompt_tokens_details") or g("input_tokens_details") or {}
            read = (
                g("prompt_cache_hit_tokens")
                or (d.get("cached_tokens") if isinstance(d, dict) else getattr(d, "cached_tokens", 0))
                or 0
            )
            new, write = max(0, total - read), 0
        self.send("tokens.used", call=call or uuid.uuid4().hex[:12], **{"in": new, "out": out, "read": read, "write": write})

    def helper(self, name, **more):
        return Agent(
            name,
            parent=self,
            **{
                "role": "Helper",
                "model": self.base.get("model"),
                "provider": self.base.get("provider"),
                "project": self.base.get("project"),
                **more,
            },
        )
