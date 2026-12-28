#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 Iskandar Putra (https://github.com/iskandarputra/agents_office)
"""A small AI agent that runs on an API key and shows up in the Agent office.

It works with DeepSeek, OpenAI and any other service that offers the same "chat completions" API.
The key stays in your own environment. It's read here, sent only to the service you chose, and never to the office.

    export AI_API_KEY=...                         # your own key
    python examples/api_agent.py "Which Python files here are the longest?"

DeepSeek is the default. For another service, also set AI_BASE_URL and AI_MODEL.
Using it costs whatever your AI service charges.
"""

import json
import os
import pathlib
import sys
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "clients"))
from agent_office import Agent

BASE = os.environ.get("AI_BASE_URL", "https://api.deepseek.com").rstrip("/")
MODEL = os.environ.get("AI_MODEL", "deepseek-flash")
KEY = os.environ.get("AI_API_KEY")
ROOT = pathlib.Path.cwd().resolve()

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "list_files",
            "description": "List files in the current folder with their size in lines",
            "parameters": {
                "type": "object",
                "properties": {"pattern": {"type": "string", "description": "for example **/*.py"}},
                "required": ["pattern"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "read_file",
            "description": "Read the start of a text file in the current folder",
            "parameters": {"type": "object", "properties": {"path": {"type": "string"}}, "required": ["path"]},
        },
    },
]


def inside(path):
    p = (ROOT / path).resolve()
    if p != ROOT and ROOT not in p.parents:
        raise ValueError("That's outside this folder.")
    return p


def list_files(pattern):
    if pattern.startswith("/") or ".." in pattern:
        raise ValueError("Only this folder can be listed.")
    out = []
    for p in sorted(ROOT.glob(pattern)):
        if (
            p.is_file()
            and ROOT in p.resolve().parents
            and not any(x.startswith(".") for x in p.relative_to(ROOT).parts)
            and p.stat().st_size < 1_000_000
        ):
            out.append(f"{p.relative_to(ROOT)}: {p.read_bytes().count(10)} lines")
    return "\n".join(out[:200]) or "Nothing matches."


def read_file(path):
    p = inside(path)
    if any(x.startswith(".") for x in p.relative_to(ROOT).parts):
        raise ValueError("Hidden files stay private.")
    return p.read_text(errors="replace")[:6000]


def ask(messages):
    req = urllib.request.Request(
        f"{BASE}/chat/completions",
        json.dumps({"model": MODEL, "messages": messages, "tools": TOOLS}).encode(),
        {"content-type": "application/json", "authorization": f"Bearer {KEY}"},
    )
    with urllib.request.urlopen(req, timeout=180) as r:
        return json.load(r)


def main():
    if not KEY:
        sys.exit("Set AI_API_KEY to your own key first.")
    question = " ".join(sys.argv[1:]) or "What is in this folder?"
    messages = [
        {"role": "system", "content": "Answer briefly. Use the tools to look at files before you answer."},
        {"role": "user", "content": question},
    ]
    with Agent("Folder helper", role="Example script", model=MODEL, source="api-script", via=BASE) as me, me.turn():
        for _ in range(12):
            answer = ask(messages)
            me.used(answer.get("usage") or {})
            reply = answer["choices"][0]["message"]
            messages.append(reply)
            if not reply.get("tool_calls"):
                print(reply.get("content") or "")
                return
            for call in reply["tool_calls"]:
                name = call["function"]["name"]
                try:
                    args = json.loads(call["function"]["arguments"] or "{}")
                    if name == "list_files":
                        with me.step("read", "Listing files"):
                            result = list_files(args["pattern"])
                    elif name == "read_file":
                        with me.step("read", f"Reading {pathlib.PurePath(args['path']).name}"):
                            result = read_file(args["path"])
                    else:
                        result = "There's no such tool."
                except Exception as e:  # the model gets the problem back and can try again
                    result = f"That didn't work: {e}"
                messages.append({"role": "tool", "tool_call_id": call["id"], "content": result})
        print("Stopped after 12 rounds.")


if __name__ == "__main__":
    main()
