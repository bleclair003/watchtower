---
name: live-check
description: Read-only checks of WATCHTOWER's live Firestore data (snapshot document sizes, source state, record counts) with the local service-account key. Use after a release or when diagnosing what the collector actually wrote.
---

# Read-only live check

The service-account key is used only through `GOOGLE_APPLICATION_CREDENTIALS=C:/Users/Brody/.watchtower/service-account.json`. Never read, print, copy or commit the key file.

## Rules

- **Read only.** No `set`, `update`, `delete`, `add` or batch writes. Production holds no test data.
- Write the script to the session scratchpad, not the repo.
- Print counts, sizes, ids, timestamps and statuses only. Never print watchlist terms, alert-rule names or bodies, area names, uids or emails; summarise them as counts.
- The output goes only to the conversation, never to a public log or commit.

## Template (scratchpad `check.mjs`)

```js
import { createRequire } from 'node:module';
const require = createRequire('C:/Users/Brody/Documents/Codex/watchtower/package.json');
const { initializeApp, applicationDefault } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

initializeApp({ credential: applicationDefault(), projectId: 'watchtower-b9b2a' });
const db = getFirestore();

for (const id of ['dashboard', 'layers', 'ships', 'satellites']) {
  const s = await db.collection('snapshots').doc(id).get();
  console.log(id, s.exists ? `${Buffer.byteLength(JSON.stringify(s.data()))} bytes, generated ${s.get('generatedAt') ?? s.get('fetchedAt') ?? '?'}` : 'missing');
}
```

Run it:

```bash
GOOGLE_APPLICATION_CREDENTIALS=C:/Users/Brody/.watchtower/service-account.json node <scratchpad>/check.mjs
```

## Useful facts

- Source state is stored as `{stateJson: string}` since v0.79.1 (older docs may still have a `state` map).
- Firestore's document limit is 1 MiB; `snapshots/layers` warns in the run log above 900 KB.
- Collection names live in `COLLECTIONS` in `shared/domain/snapshot.ts`.
