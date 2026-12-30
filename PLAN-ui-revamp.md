# Plan: AI Notes revamp

Status: approved. Steps 1 and 2 are written and in review. They were tested on a temporary local Convex backend with a stand-in for OpenAI, and by hand on the development backend with real OpenAI calls.

- Step 1: `revamp/notes-backend`
- Step 2: `revamp/ai-sdk-upgrade`, which builds on step 1 and must be merged after it

**Deadline: OpenAI shuts down the live chat model, `gpt-4.1-mini`, on 14 January 2027.** Step 2 changes the default to `gpt-6-luna`, so steps 1 and 2 must be live before then or chat stops working. `OPENAI_CHAT_MODEL` in the Convex dashboard overrides the default.

## Goal

Open the app, see your notes at once, find or write one quickly, and ask AI about them.

## Decisions already made

| Topic | Decision |
| --- | --- |
| Look | Quiet neutral, one accent colour, light and dark modes |
| Backend | Changes allowed |
| Saving | Autosave with a visible status |
| AI packages | Upgrade before the chat redesign, on a separate branch |
| Home page | Short page; signed-in users go straight to their notes |
| Component library | Keep the current one (Radix and Tailwind) |

## Problems and where they are fixed

| # | Problem found in the audit | Fixed in step |
| --- | --- | --- |
| 1 | Notes start 585px down on desktop and 1,152px down on a phone | 4 |
| 2 | No editing, no search, oldest notes first | 1 and 4 |
| 3 | One click deletes a note permanently | 1 and 4 |
| 4 | A note cannot be saved if OpenAI fails | 1 |
| 5 | Chat panel does not work properly with a keyboard or screen reader | 5 |
| 6 | Sign-in form is 1,091px down on a phone | 6 |
| 7 | 13 one-off corner sizes, nested boxes, 3.6:1 button contrast | 3 |
| 8 | Link to a deleted note shows nothing; home and sign-in ignore dark mode | 3, 4 and 6 |

## Screens

Desktop notes screen:

```text
+--------------------+-----------------------------+------------------+
| AI Notes   [+ New] | Saved                 [...] | Ask your notes X |
| [ Search notes   ] |                             |                  |
|--------------------| Pricing review              | You: what did we |
| Pricing review     |                             | decide on tiers? |
| We agreed to hold  | We agreed to hold the       |                  |
| Today              | launch until pricing is     | Sales wants...   |
|--------------------| settled...                  | From: Pricing    |
| Dentist            |                             | review           |
| Tuesday 3pm        |                             |                  |
| 24 Jun             |                             |                  |
|--------------------|                             |                  |
| Account menu       |                             | [ Ask...     > ] |
+--------------------+-----------------------------+------------------+
       list                 note, always editable      opens on request
```

- **Phone:** the list comes first. A note or the chat opens full screen with a back button.
- **New note** is the only button in the accent colour. Ask AI is a quieter button in the note header.
- **Delete** is in the `...` menu. Theme and sign out are in the account menu.
- **Note links** stay as `/notes?noteId=...`, because chat answers already use them.
- **Home:** one headline, one line of text, a real screenshot with sample notes, and a sign-in button. The invented figures are removed.
- **Sign-in:** the form, with a clear switch between signing in and creating an account.

## Build steps

Each step is one branch and one pull request. The app works after every step.

### Step 1: Backend

- Add optional fields to notes: last updated time, revision number, indexing status and deleted time. Existing notes stay valid without a data migration.
- **Create and update** save the note at once, then index it in the background.
- **Indexing** waits until about 10 seconds after the last edit. It retries up to three times, then marks the note as failed.
- **Old results are ignored.** An indexing job only writes its result if the note's revision has not changed.
- **Delete** hides the note immediately and removes it for good after a short delay, so Undo works. Hidden notes are excluded from the list and from AI answers.
- **Two tabs:** a save based on an old revision is refused, so one tab cannot silently overwrite another.
- Stop logging users' questions and search results.
- Keep the old create function until the new screens are live, so tabs that are already open keep working.
- Add automated tests for saving, ownership, failed indexing, old results, and delete with undo.

### Step 2: AI package upgrade

- Move from `5.0.0-alpha.12` to the current stable version (7.1.23 when checked on 30 December 2026).
- This is a breaking change. Tool definitions, the limit on tool steps and the format of streamed messages all change.
- The new version needs Node 22 or later and a newer `zod`. Convex uses Node 24 by default. Check that Vercel is set to 22 or later before merging.
- Put the chat model name in configuration and log it. Treat an empty reply as an error.
- The chat should look the same after this step.

### Step 3: Design base

- Replace the colours with neutral tokens, plus one accent and one danger colour. All text must reach at least 4.5:1 contrast in both themes.
- Use three corner sizes, one shadow for floating items, and one font. Remove the glass effect, gradients, grid background and small uppercase labels.
- Restyle the existing buttons, inputs, dialogs and menus. Main controls are 44px.
- Make the theme work on every page, including pop-up messages.

### Step 4: Notes screen

- Build the list, search and editor. Search filters titles and text instantly, because the notes are already loaded in the browser.
- Sort by last updated, but do not move notes around while someone is typing.
- **Autosave** about 1 second after typing stops, and when switching notes. If a save fails, keep the text, say so, and warn before the page closes.
- **New note** creates a record only once something is typed, so empty notes do not pile up.
- Show Undo for about 10 seconds after a delete.

| State | What the user sees |
| --- | --- |
| Loading | Placeholders in the list and note |
| No notes | One line and a New note button |
| No search results | The search text and a Clear button |
| Note missing or deleted | "This note is not available" and a way back to the list |
| Saving, saved, save failed | Small status text above the note |
| Indexing | "AI is catching up" |
| Indexing failed | "Saved. AI can't search the latest version yet." |
| Indexing takes too long | The same calm message, never an endless spinner |

There is no public retry button, because each retry spends OpenAI credit. Editing the note tries again.

### Step 5: Chat

- Side panel on desktop, full screen on a phone. On a phone, keyboard focus stays inside it.
- Label every button, and announce replies to screen readers.
- Show "Searching your notes", then the answer, then links to the source notes that were searched.
- Add Stop, and a clear error that keeps the question. Offer a few example questions when the chat is empty.
- Do not pull the user back to the bottom while they are reading earlier messages.

### Step 6: Home, sign-in and clean-up

- Build the home and sign-in screens described above.
- Restyle the error page and add a "page not found" page.
- Remove unused styles and the old create function. Update the README.

## Checks in every step

- Type check, lint, production build and automated tests.
- Browser check at phone and desktop size, in light and dark, using realistic notes: very long titles, one-line notes, and 0, 12 and 500 notes.
- Keyboard-only use, visible focus, and reduced motion.
- One real create, edit and chat test on a development backend. Fake AI replies alone do not count as working.

The revamp is finished when a note is visible without scrolling on a 390 x 844 phone, all eight problems are retested, and each fix is confirmed on the live site.

## Risks

| Risk | How it is handled |
| --- | --- |
| **AI misses recent edits** until indexing finishes. It finds notes through the index, but always reads their current text. | Revision check, plus a visible indexing status |
| **Autosave raises OpenAI cost** | Index only after a pause, and skip if the text has not changed. Set a spending limit in the OpenAI account. |
| **Screens and backend go live at different times** | Release the backend first and keep it compatible with the old screens |
| **The AI upgrade breaks chat** | Separate branch, tested with a real question before merging |
| **Data loss** | New fields are optional, and a checked backup is taken before the first production release |

## Not included

Folders, tags, sharing, rich text or Markdown editing, saved chat history, password reset, and offline use.

## Deployment

Based on the tutorial transcript the project was built from. The actual Vercel settings have not been checked.

- Convex has separate development and production databases. Development is safe for testing.
- Vercel builds with `npx convex deploy --cmd 'npm run build'`. **Merging to `main` therefore releases the backend and the site together.** Treat every merge as a production release.
- Pull request previews cannot change production: the Convex tool refuses a production key in a preview build. Those preview builds will fail unless a separate Convex preview key is set up.

## Needed from the owner

1. **To finish step 1:** connect this folder to the development backend by running `npx convex dev`.
2. **Before the first merge:** confirm the Vercel build command, and make a Convex backup.
3. **Before any release:** approve it. Pushing, merging and deploying are never done without a clear yes.
