# token-saver (a Claude mod)

Small helpers that save credits.

- `/quick <question>` answers a simple question with the cheap Haiku model (no tools, no chat history).
- A 💡 hint appears when a message looks like a short, simple question (at most 3 times per load).
- A 💰 status line shows the session's estimated cost after each reply.
- `/spend` shows the current model and the estimated cost so far.

## Limits
- A mod cannot switch Claude's main model by itself. You still choose the main model with `/model`.
- The cost figure is an estimate, not your bill.
- The "simple question" detection is a rough word-pattern guess.

## Files
- `.claude-plugin/plugin.json`: the mod's name card
- `hooks/hooks.json`: points to the code
- `hooks/register.ts`: the mod's code
- `hooks/register.test.ts`: automatic tests for `/quick` (run with `claude plugin test`)

Status: written and validated; `/quick` passes its 3 tests with a pretend Haiku. Not yet checked live on a screen.
