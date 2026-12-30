# AI Notes

A notes app that saves as you type and answers questions from your own notes.

**Live site:** https://ai-notes-vert.vercel.app

## What it does

- Write, edit and search notes. Everything saves by itself, and a deleted note can be brought back for 10 seconds.
- Ask a question, and get an answer with links to the notes it came from.
- If the same note is edited in two places, neither version is lost.
- Works on phones and in light and dark mode.

## How it is built

| Part | Used for |
| --- | --- |
| Next.js 15, React 19 | The website |
| Convex | Database, sign-in and server functions |
| OpenAI, through the AI SDK 7 | Answers, and the search index behind them |
| send-jer | Password reset emails |
| Tailwind CSS 4, Radix UI | Styles, buttons and menus |

When a note changes, it is saved first and indexed for the AI about 10 seconds later. If OpenAI is down, notes still save.

## Run it on your computer

You need Node.js 22 and an OpenAI API key.

1. Install the packages:

   ```bash
   npm install
   ```

2. Start the backend. The first time, this asks you to sign in to Convex and creates a development database.

   ```bash
   npx convex dev
   ```

3. In a second terminal, set up sign-in, then add your OpenAI key. You only need to do this once. To keep the key out of your terminal history, you can add it in the Convex dashboard instead.

   ```bash
   npx @convex-dev/auth
   npx convex env set OPENAI_API_KEY your-key
   ```

4. Start the website, then open http://localhost:3000:

   ```bash
   npm run dev
   ```

Password reset emails go through [send-jer](https://send-jer.adlee.my/app/). Create an account there and wait for its admin to approve it. Then generate a token secret and set it in Convex. Without it, everything else works, but no reset code can be sent.

```bash
npx convex env set SEND_JER_TOKEN your-token-secret
```

The live site has its own settings. Add `--prod` to set them there. Use a separate token for it.

The address that emails come from is part of the token's SMTP settings in send-jer. If send-jer is down, the app tries three times, then asks the person to try again later. Once send-jer has taken an email, it tries to deliver it only once, so if a code never arrives, look at Email logs there for the reason.

To use a different chat model, set `OPENAI_CHAT_MODEL` in Convex. The default is `gpt-6-luna`.

## Check your changes

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The tests use fake OpenAI replies, so they are free to run. Ask a real question in the app before releasing a change to the chat.

## Release

Merging to `main` releases the website and the backend together. Vercel builds with:

```bash
npx convex deploy --cmd 'npm run build'
```

Pull requests get no preview build (`ignoreCommand` in `vercel.json` skips it), because Convex refuses to change the live backend from a preview.

## Good to know

- At most five password reset emails a day are sent to one address, one minute apart.
- Conversations with the AI are not saved.
