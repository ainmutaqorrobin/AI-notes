# AI Notes

A notes app that saves as you type and answers questions from your own notes.

**Live site:** https://ai-notes-vert.vercel.app

![The notes screen: a list of notes, an open note, and an answer from the AI](src/assets/home/desktop-light.webp)

## What it does

- Write, edit and search notes. Everything saves by itself, and a deleted note can be brought back for 10 seconds.
- Ask a question, and get an answer with links to the notes it came from.
- If the same note is edited in two places, neither version is lost.
- Works on phones and in light and dark mode.

## How it fits together

```mermaid
flowchart LR
  Browser["Browser<br/>Next.js on Vercel"]
  Convex["Convex<br/>database, sign-in, functions"]
  OpenAI["OpenAI<br/>answers and search index"]
  Mail["send-jer<br/>password reset emails"]
  Browser <-->|"notes, live"| Convex
  Browser -->|"questions"| Convex
  Convex --> OpenAI
  Convex --> Mail
```

Notes are saved first and prepared for the AI afterwards, so they still save when OpenAI is down.

Built with Next.js 15, React 19, Convex, the AI SDK 7, Tailwind CSS 4 and Radix UI.

## Quick start

You need Node.js 22 or later, a Convex account and an OpenAI API key.

```bash
npm install
npx convex dev            # keep this running; the first time, it creates a database
```

In a second terminal:

```bash
npx @convex-dev/auth      # once, to set up sign-in
npm run dev               # http://localhost:3000
```

Then add `OPENAI_API_KEY` in the Convex dashboard. Password reset also needs an email token: see [Development](docs/development.md#settings).

## More

- [Architecture](docs/architecture.md): how saving, AI answers and password reset work, and where the code is.
- [Development](docs/development.md): settings, checks and releasing. **Merging to `main` releases to the live site.**
- [UI revamp plan](docs/ui-revamp-plan.md): why the app looks and behaves as it does.
