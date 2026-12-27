# Your AI

Two ways: a chat linked to your account works on your trips itself; without an account, any chat
writes the trip and you paste it.

## Link it to your account

"Plan four days in Lisbon in May for two", then, on the way, "add a dinner near the hotel on
Saturday".

1. In Tascavia, **You** → **Your AI**: choose your app and copy the address.
2. Add it as a connector:
   - **Claude**: Settings → Connectors → Add custom connector.
   - **ChatGPT**, on chatgpt.com in a browser (not in its app): Plugins → + → Add custom MCP server.
   - **Gemini**, on gemini.google.com in a browser (not in its app): Settings → Connected Apps →
     Add a custom app, where Google has opened them to your account.
3. Allow it in Tascavia with your passkey.

Taking anything away always asks you first. It never touches a locked trip, your private expenses
(unless you allow them) or your account. History marks what it did; **Unlink** stops it at once.

## Without an account

- **Any chat**: Tascavia has the message ready (**Plan it with your AI**); paste the answer back with
  **Paste trip**. The message, to write by hand:

  ```text
  Read https://github.com/tascavia/tascavia/blob/main/llms.txt and follow it exactly: write a
  Tascavia trip file, and give me the whole JSON in one block.
  My trip: [where, dates or number of days, who travels, what you like, how you get around].
  ```
- **A coding agent** (Claude Code, Codex, Cursor…) in this repository follows
  [AGENTS.md](../AGENTS.md) and writes the file into `private/`, which Git ignores.
- **By hand**: start from [examples/demo-trip.json](../examples/demo-trip.json);
  `node tools/validate-trip.mjs --map my-trip.json` points at every mistake.

How to write a good one: [creating a trip](creating-a-trip.md). Every field:
[the trip format](trip-format.md). To change a trip this way:
[using the app](using-the-app.md#changing-a-trip-with-an-ai-assistant-without-an-account).
Never commit a real trip: it has your hotels and your dates.
