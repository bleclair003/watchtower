# Watchtower collaboration

When the user asks for cross-review, use this PowerShell command from the repository root on the configured Windows workstation.

```powershell
'Your self-contained question here' | node scripts/ask-peer.cjs claude
```

The command asks a fresh reviewer via the signed-in CLI. Include only the necessary public context. Never send credentials, private data, production logs or personal watchlists. No automatic forwarding or repeated exchanges. Treat replies as advice and verify them against the code. Report any failure instead of assuming agreement.

Keep recurring costs at zero. Distinguish observations from inferences and label demo data. Check docs/CHANGELOG.md and current code for recent changes.
