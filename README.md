# Nerd dashboard

A colourful dashboard for your [Claude Code](https://claude.com/claude-code) session. It sits beside the chat and keeps itself up to date while you work.

<img src="docs/screenshot.png" width="400" alt="The dashboard with sample figures: context, start time and cost, limits, a dot for each tool call with the latest calls listed below, running and earlier subagents, and the files changed, with arrows to turn the pages of each list.">

## What it shows

- **Context:** how full the context is, up to the point where Claude Code compacts it, what fills it, and how it grew turn by turn
- **Started and cost:** when the session began, and what it has cost so far (an estimate), with something else that money would have bought, such as 13 bananas or 3 seconds of a lawyer’s time
- **Limits:** how much of each usage limit is gone, read on a fine ruler that breaks up from 90%, and when it resets
- **Activity:** one dot for each tool call, in order, with a slash through a call that failed, then the latest calls with their times and what each was for
- **Subagents:** which ones are running and since when, then the earlier ones: whether each finished, failed or was stopped, and after how long
- **Files changed:** the lines added and removed in each file, newest first, with an icon for its type, including edits made by shell commands

The latest calls, subagents and changed files each turn pages when there are more to see: with the arrows on the card in the desktop app, and with **Newer** and **Older** elsewhere. In the desktop app, a page holds fewer rows when the pane is short, so that the dashboard fits. If it still doesn't, the subagents and changed files share one place, with a button to switch.

Sizes ease and digits roll when a number changes. It follows light and dark mode, and if you've turned on reduced motion, nothing moves.

## Install

At the prompt of a terminal session:

```
/plugin install oyama-dashboard --marketplace SmirnovaOyama/nerd-dashboard
```

Answer `y` to add the marketplace, then choose a scope. The user scope turns it on in all your sessions.

Or from a shell:

```
claude plugin install oyama-dashboard --marketplace SmirnovaOyama/nerd-dashboard
```

In the desktop app, click **+** next to the prompt box, then **Plugins**, then **Add marketplace**. Enter `SmirnovaOyama/nerd-dashboard`, then click **Add plugin**.

## Use

The dashboard opens when a session starts. If you close it, type `/oyama` to bring it back.

It speaks English and Japanese: `/oyama ja` switches to Japanese, with the reading of each word in small hiragana over it, and `/oyama en` back to English, and it remembers which for your next sessions.

The desktop and mobile apps draw the cards. The terminal and VS Code show the same figures as text.

## Good to know

- It counts from the moment it loads, so tool calls and file changes made before that aren't included.
- **Files changed** covers Claude's Edit and Write tools, and shell commands when Claude Code reports what they changed, as it does in the desktop app. Edits made by a shell command that failed aren't counted.
- A call to a connected (MCP) tool is noted by the tool's name only, never by what was sent to it.
- The limits show up only when Claude Code has them for your account.
- The prices behind the cost comparisons are rough ones in US dollars, kept in `hooks/costs.ts`.
- It makes no network requests, and its figures stay in the session. Only the language you choose is kept between sessions.

## Develop

Built and tested on Claude Code 2.1.353.

```
git clone https://github.com/SmirnovaOyama/nerd-dashboard
claude --plugin-dir nerd-dashboard
claude plugin test nerd-dashboard
```

| File | What's in it |
| --- | --- |
| `hooks/register.tsx` | Reads the session's figures and opens the pane |
| `hooks/cards.ts` | The cards |
| `hooks/scene.ts` | Turns one picture into the next: easing, fades and rolling digits |
| `hooks/palette.ts` | The colours |
| `hooks/icons.ts` | The icons, and which file types get which |
| `hooks/words.ts` | Times, names and numbers |
| `hooks/text.ts` | Every word it says, in English and Japanese |
| `hooks/kana.ts` | The readings over Japanese words |
| `hooks/costs.ts` | What a cost would have bought |

The colours, icons and motion come from the Oyama Journal design system.

## License

Copyright 2026 SmirnovaOyama

[Apache License 2.0](LICENSE)
