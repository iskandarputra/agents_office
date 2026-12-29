# Usage

The bars in the corner show how much of a plan's limits is used. A click opens the Usage view, with tokens for 5 hours, today and 7 days. The meeting room screen shows the limits too, and each agent's panel shows its own tokens.

Work paid by a subscription and work paid per token are always listed apart. They are never added together.

## Where the numbers come from

| Number | Source | Setup |
|---|---|---|
| **5-hour and weekly limits, Claude** | Claude Code gives them to its [status line](https://code.claude.com/docs/en/statusline) | Done by `connect` |
| **Tokens, Claude Code** (also DeepSeek and other services through it) | Claude Code's own [telemetry](https://code.claude.com/docs/en/monitoring-usage), sent to this computer | Done by `connect` |
| **Limits and daily tokens, Codex** | Asked from Codex itself, with `codex app-server` | Done by `connect codex` |
| **API usage, LiteLLM** | Your LiteLLM proxy's `/user/daily/activity` | Two variables, see below |
| **Tokens, your own scripts** | `me.used(answer["usage"])` in `clients/agent_office.py`, or a `tokens.used` event | One line in the script |

`connect --no-usage` leaves all of this out. If you connected before usage existed, or changed the port, run `connect` again and restart your sessions.

## Claude Code

- **Limits** appear after the first answer in an interactive session, and only on a Pro, Max or Ultra subscription. They cover the whole account, including work on other computers. Until then the view says "aren't available yet".
- **Your own status line** keeps working. `connect` puts the office in front of it and passes everything through. `disconnect` puts it back. If you had none, you get a short line with the limits. Claude Code then hides a few of its own hints below the prompt.
- **Token counts** start when you connect. Earlier work isn't included.
- **If you already send telemetry somewhere else,** `connect` leaves it alone and says that token counts are left out.
- **What arrives:** Claude Code's telemetry holds no messages unless you turned that on. The office keeps the time, session, helper, model and token counts, and drops everything else.

**How sessions are sorted:** a session that reported plan limits is "Claude subscription". One with an API key, another address or a cloud provider in its environment is "API keys and other services". The office looks only at whether such a setting exists. The rest is "Signed in, plan not confirmed".

## LiteLLM

[LiteLLM](https://docs.litellm.ai) is a gateway for many AI services. You only need it if you want one place for API usage. It needs its own database to keep usage.

```bash
export LITELLM_BASE_URL=http://localhost:4000
export LITELLM_API_KEY=sk-...
node bin/office.mjs start
```

Use a key that can only read usage. With your LiteLLM admin key:

```bash
curl http://localhost:4000/key/generate -H "Authorization: Bearer $LITELLM_MASTER_KEY" -H "Content-Type: application/json" \
  -d '{"key_alias": "agent-office", "user_id": "YOUR_USER", "allowed_routes": ["/user/daily/activity"]}'
```

That key sees one user's usage and can't call a model. An admin key sees everyone's.

- The key stays in the office program on your computer. It isn't stored, logged or sent to the page.
- LiteLLM counts by day, so there is no 5-hour figure. The Usage view asks once a minute while a page is open.
- Costs are LiteLLM's estimate.
- Sessions that send their requests to the same address are counted from LiteLLM only. That includes scripts that pass `via=` to `Agent`.
- Don't send a Claude subscription through LiteLLM for this. Its limits and tokens are already counted here, and LiteLLM would show list prices you don't pay.

### API costs over time

**API costs**, on the left, shows today, this month, a month-end estimate and a bar for every 4 hours. The office program collects this itself, so there are no gaps when no page is open. It has to be running, though.

- **Checks:** at the start, then every 4 hours. You can choose 1 to 24 hours, or **Refresh now**. After an error it tries again every 10 minutes.
- **What a bar is:** LiteLLM gives totals per day, so a bar is the difference between two checks. The first bar needs two checks. If the computer slept, there is one longer, paler bar, not a guess at how to split it.
- **Budget:** an amount per day or month. You're told at 50, 80 and 100%, after the check that finds it, so up to 4 hours late. It stops nothing: LiteLLM has its own limits for that.
- **Unusual costs:** you're told when a bar is over $1 and more than three times the usual one. That needs six earlier bars.
- **Projects:** write a project next to a LiteLLM key, and its costs are added up. This works best with one key per client.
- **Days:** LiteLLM's day may start at another hour than yours, so "today" can be off by some hours of work.
- If you change to a key of another user on the same LiteLLM, close the office and delete `costs.json`. Otherwise the first bar compares two people.

### When a limit runs out

Under Usage, a limit says when it's used up at the pace of the last hour and a half, but only if that is before it resets.

## Reading the numbers

- **New input** is what was sent for the first time, including what is stored for reuse. **Reused from cache** was sent before and costs much less. Agents reuse a lot, so that number is large.
- **Cost** is always an estimate. Claude Code calculates it from list prices, so it is shown only for Claude models on an API key.
- A limit that has reset shows no number until the next answer.
- Counts are kept for 100 days in `usage.jsonl`, in the office's own folder. This view shows the last 7. The Work view shows them per project and day.

## Work: time per project

`server/work.mjs` turns the same events that move the people into times, and keeps them for 100 days in `work.jsonl`. `GET /api/work` returns them per day and project.

- **Worked** runs from one event of a session to the next while it works or thinks. A helper's time belongs to its session. In a project, and in the total for all projects, time that overlaps counts once. So the total can be less than the projects added up.
- **Waited** runs from a question to the answer. A question that stays open overnight counts for the whole night, up to 12 hours.
- **Silence isn't counted:** more than 10 minutes without news, or 45 during a long step, adds nothing, and what showed until then goes away again. A session that was killed, or an office that was closed, can't add hours nobody worked. A real step longer than 45 minutes is missing for the same reason.
- **Requests** are your messages. A helper's result that starts a turn by itself isn't one.
- Tokens stay apart by how they're paid for, as above. A cost appears only for Claude models on an API key. What goes through LiteLLM shows only under **Two weeks**, on its own, for projects you gave a LiteLLM key to.
- A dash or an empty cell means not known, such as the time for days before this view existed.

To start again, close the office and delete `work.jsonl`.

## In the code

| File | Job |
|---|---|
| `server/work.mjs`, `site/js/work.js` | Time per project, and the Work view with its summary and CSV |
| `server/usage.mjs` | Counts, sorts and keeps everything. `group()` decides who pays, `report()` makes what the page gets |
| `server/costs.mjs`, `site/js/costs.js` | Costs from LiteLLM over time, budgets, and the view and wall that show them |
| `server/sources/telemetry.mjs` | Claude Code telemetry to counts |
| `server/sources/litellm.mjs`, `codex-account.mjs` | Ask LiteLLM and Codex |
| `hook/office-status.mjs` | The status line |
| `site/js/usage.js` | The corner, the view and the sample numbers of the demo |

`GET /api/usage` returns the report, `GET /api/costs` the costs, `GET /api/notices` what is worth an alert. `POST /api/usage/limits` takes limits, `POST /api/usage/telemetry` takes telemetry and has a token of its own, because that one is written into Claude Code's settings. The same request is counted once.
