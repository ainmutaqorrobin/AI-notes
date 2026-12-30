# Architecture

The website runs on Vercel. Everything else, including the database, sign-in and calls to outside services, runs in Convex. The browser talks to Convex directly, and only Convex holds the OpenAI and email keys.

## Saving a note

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Convex
  participant O as OpenAI
  B->>C: Save, 1 second after typing stops
  C-->>B: Saved, new revision number
  Note over C: Wait 10 seconds for more edits
  C->>O: Turn the text into embeddings
  O-->>C: Embeddings
  C->>C: Store them, if the note has not changed
```

- **Two tabs:** every save names the revision it started from. If the note has changed since, the save is refused and the person chooses what to keep.
- **Failures:** indexing is tried three times, then marked as failed. The note itself is safe, and editing it tries again.
- **Deleting** hides a note at once and removes it for good after a minute.

## Asking a question

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Convex /api/chat
  participant O as OpenAI
  B->>C: Question and recent messages
  C->>O: Ask the chat model
  O-->>C: Search the notes for this
  C->>C: Find this person's closest notes
  C->>O: The full text of those notes
  O-->>B: Answer with links, streamed through Convex
```

The search compares embeddings, and only looks at notes of the person asking. It can miss an edit for a few seconds, but it always reads the current text of the notes it finds. Conversations are not saved.

## Resetting a password

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as Convex
  participant S as send-jer
  B->>C: Email address
  opt The account exists and the limit is not reached
    C->>S: Email with an 8-digit code
  end
  C-->>B: Same reply either way
  B->>C: Code and new password
  C-->>B: Signed in, other devices signed out
```

- A code works once, for 15 minutes. One address gets at most one email a minute and five a day.
- If send-jer is down, sending is tried three times, then the person is asked to try again later. In that case the reply is an error, not the usual one.

## Limits

These stop one person, or a script, from running up costs or guessing passwords.

| What | Each person | Everyone together |
| --- | --- | --- |
| Questions to the AI | 20 at once, then 60 an hour | 500 at once, then 1,000 a day |
| Preparing notes for the AI | 60 at once, then 120 an hour | |
| New accounts | | 50 an hour |
| Password reset emails | 1 a minute, 5 a day per address | 50 at once, then 100 a day |
| Wrong passwords or codes | 10 an hour per account | |

Saving a note is never refused. Over the limit, only preparing it for the AI waits. The numbers are in [rateLimits.ts](../convex/rateLimits.ts), except the per-address email limit ([passwordReset.ts](../convex/passwordReset.ts)) and the last row, which comes from Convex Auth.

## Data

```mermaid
erDiagram
  users ||--o{ notes : writes
  notes ||--o{ noteEmbeddings : "is indexed as"
  notes {
    string title
    string body
    number revision
    string indexStatus "pending, ready or failed"
    number deletedAt "only while it can be restored"
  }
  noteEmbeddings {
    string content "one part of the note"
    array embedding
  }
  resetEmails {
    string email
    number sentAt "for the sending limit"
  }
```

`users` and the other sign-in tables come from Convex Auth. The full schema is in [schema.ts](../convex/schema.ts).

## Where the code is

| Place | What is there |
| --- | --- |
| [convex/notes.ts](../convex/notes.ts) | Reading, saving, deleting, and the steps of indexing |
| [convex/notesActions.ts](../convex/notesActions.ts) | Indexing and searching with OpenAI |
| [convex/http.ts](../convex/http.ts) | The chat |
| [convex/auth.ts](../convex/auth.ts), [passwordReset.ts](../convex/passwordReset.ts) | Sign-in and password reset |
| [convex/email.ts](../convex/email.ts), [resetEmail.ts](../convex/resetEmail.ts) | Sending email, and what it looks like |
| [src/app](../src/app) | Pages. `(main)/notes` is the notes screen, `(auth)/signin` is sign-in. |
| [src/lib](../src/lib) | Logic without a screen, such as autosave |
| [src/app/globals.css](../src/app/globals.css) | Colours, corner sizes and shadows, with their rules |
| [tests](../tests) | Automated tests |
