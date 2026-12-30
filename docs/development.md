# Development

## Settings

These are set in Convex, in the dashboard or with `npx convex env set NAME value`. The live site has its own: add `--prod`. The dashboard keeps keys out of your terminal history.

| Name | Needed for |
| --- | --- |
| `OPENAI_API_KEY` | Answers and search. Notes save without it. |
| `SEND_JER_TOKEN` | Password reset emails. Everything else works without it. |
| `OPENAI_CHAT_MODEL` | Optional. The default is `gpt-6-luna`. |

`npx @convex-dev/auth` sets up the sign-in settings. `npx convex dev` writes the backend's address to `.env.local`.

## Email

Password reset emails go through [send-jer](https://send-jer.adlee.my/app/). Create an account there, wait for its admin to approve it, then generate a token. Use separate tokens for development and the live site. The sender's address is part of the token's SMTP settings.

If a code never arrives, look at Email logs in send-jer. It tries to deliver each email only once.

The logo in the email is loaded from the live site. If the site moves, change its address in [resetEmail.ts](../convex/resetEmail.ts).

## Checks

Nothing runs these for you on GitHub, so run them before merging:

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

The tests use fake OpenAI and email replies, so they are free to run. Before releasing a change to the chat or email, try it once with the real service.

## Release

Merging to `main` releases the website and the backend together. Vercel builds with `npx convex deploy --cmd 'npm run build'`.

- Add new settings to the live backend before merging.
- Afterwards, check in Vercel that a **Production** build started and finished, then check the live site.
- Pull requests get no preview build, so a passing Vercel check on one proves nothing. `ignoreCommand` in [vercel.json](../vercel.json) skips it, because Convex refuses to change the live backend from a preview.
