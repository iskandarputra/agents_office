# Use cases

What people can get out of the office, and how to set it up. The office doesn't earn money by itself. It helps with two things that cost money: agents that stand still without anyone noticing, and work you can't show.

## Freelancer or small agency with AI agents

**The problem:** three client projects run at once. One agent has been waiting for a yes for twenty minutes. At the end of the month you guess what was done for whom.

1. Keep one folder per client project. The folder's name is the project's name in the office, so call it something you can show, such as `acme-website`. Don't use the same folder name for two clients.
2. `node bin/office.mjs connect`, then `node bin/office.mjs start`. Leave it running while you work.
3. Click the bell to get alerts.
4. At the end of the week or month: **Work**, pick the client's project, **Copy summary**. For a spreadsheet, **Save as CSV**.

You get something like this:

```
Mar 1, 2026 to Mar 31, 2026
acme-website: AI agents worked 12 h 30 min on 9 days, 41 requests, about $3.10 for the API (estimate)
```

**Be straight with the client.** These are the agents' hours, not yours. Good ways to use them:

- a fixed price, with the summary as proof that work went on
- your own hours at your rate, with API costs passed on
- a monthly retainer, with the CSV as the report

Don't send agent hours as if you had worked them. The API cost is an estimate from list prices, so use your provider's bill for the exact amount.

## Developer with several sessions

**The problem:** you switch between terminals to see who is done.

1. Put the office on a second screen, or leave it in a tab with alerts on.
2. Someone waves: go to that session and answer, or [answer on the page](GUIDE.md#answer-from-the-page) if you switched that on. **Finished, your turn** in the list: press **N** to go from one to the next, read what happened, and give them the next thing.
3. Look at **Waited** under **Work** after a week. If it's high, sessions often ask for things you always allow. Claude Code's own permission settings are the place to change that.
4. Check the limits in the corner before you start something long.
5. Several things in one project: give each task [a copy of its own](GUIDE.md#work-from-the-office), and bring in the ones you like. Put the rest on the board and let them run one after another.

## More than one account or tool

Folders like `~/.claude-work` or `~/.codex-work` show under **Set up**, each with its own **Connect**. **New task** then lets you choose the account. As a command, also for folders with other names:

```bash
node bin/office.mjs connect --dir ~/.claude-work --account work
node bin/office.mjs connect codex
```

Subscription and API use stay apart, so you see which work costs money per token.

## Your own agents and scripts

A nightly report, a scraper or a support agent can sit in the office too. Send `--project` with it, and its time shows under **Work** with the client's name. See [EVENTS.md](EVENTS.md) and `examples/api_agent.py`.

## Showing AI work: talks, lessons, videos, sales meetings

"An agent called a tool" means little to most people. Somebody who sits down and types is clear at once.

- Use the demo: `http://127.0.0.1:4317/?demo=work`. Every name and number in it is invented, and it says so.
- The live office shows your real project names. Look at what's on the list before you share your screen.
- Under **Work**, the menu with projects lists all your clients. Open it before the meeting, not in it.

## What it isn't for

- Running agents without you. It passes on your answer or message, and starts or stops a session when you say so, but it decides nothing.
- Watching employees. It runs on one computer, for the person who uses it.
- Proof for tax or law. The times are careful counts by a program, not a signed time sheet.
- Judging quality. It knows how long an agent worked, not whether the work is good.
