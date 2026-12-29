# Plugins

A plugin is a small view in a window of its own. It gets what everybody in the room can see and returns what to show.

## Try the example

Copy `examples/plugins/longest-wait` into the `plugins` folder that **Settings**, **Plugins** shows. Open that section again, click **Allow**, then **Show**.

## Write one

A folder with two files. Its name has small letters, digits and `-`.

`plugin.json`:

```json
{ "name": "Longest wait", "about": "Who has been waiting for you the longest." }
```

`main.js`:

```js
office.on(({ now, agents }) => [
  { value: agents.filter((a) => a.state === 'need').length, label: 'need you' },
  { list: agents.map((a) => ({ title: a.name, text: a.text, need: a.state === 'need' })) },
]);
```

| Call | Does |
|---|---|
| `office.on(f)` | Calls `f` now and whenever something changes, and shows what it returns |
| `office.again()` | Calls it once more, for example from a timer |
| `office.show(x)` | Shows something in between |

**What it gets:** `now`, and `agents` with `name`, `project`, `role`, `state` (`need`, `work`, `think`, `idle`, `failed`, `quiet`), `text`, `since` (when that began), `tool` and `helper`.

**What it can show:** a text, or a list of these:

| Block | Shows |
|---|---|
| `{ title }` | A heading |
| `{ text }` or a string | A paragraph |
| `{ value, label }` | A large number |
| `{ list: [{ title, text, need }] }` | Rows. `need: true` marks the ones that need you |
| `{ bar, label }` | A bar, from 0 to 1 |

All of it is shown as plain text. At most 100 blocks, 100 rows in a list and 500 letters in a text. Each file can have 500 kB.

## What it can't do

It runs in a worker in a sealed frame: no page, no requests, no storage, no files, no key. It never sees ids, accounts, folders, questions or conversations. While you present, no plugin shows.

Your yes is for one exact version and stays in the browser. When a file changes, the plugin stops until you allow it again.
