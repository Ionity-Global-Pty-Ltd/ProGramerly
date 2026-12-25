# Neumathway - static neuro-symbolic site layer

Antwerp Designs | Ionity (Pty) Ltd | AEDI - Policy 986 AED

Neumathway is the retrieval and routing layer behind **Ask Neumathway** on the
ProGramerly site. It is deliberately static: there is no model call, no
network request and no generated text. Every answer is a curated sentence from
`scripts/neumathway-source.json`, so it cannot hallucinate.

## Layers

| Layer | What it does | Where |
| --- | --- | --- |
| Symbolic | 18 regex intent rules map words to a subject (`platform_macos`, `git`, `pricing`, ...) and boost the facts that answer it. | `rules` in `neumathway-source.json` |
| Vector (RAG) | Each fact is tokenised with the same stemmer the browser uses and feature-hashed into a 192-dimension signed vector at build time. A query is hashed the same way and ranked by cosine similarity plus tag/title overlap. | `scripts/build-neumathway.js`, `docs/assets/neumathway.js` |
| Graph attention | 48 typed, weighted edges link related facts (for example `overview -> git-workbench`, `git-workbench -> tasks`). One single-head attention step lets neighbours compete through a softmax weighted by each edge, then adds `0.5 x context` to the fact's score. | `query()` in `docs/assets/neumathway.js` |
| Preference | A functional first-party cookie (`pg_pref`, 180 days, `SameSite=Lax`, `Secure` on https) stores only: chosen desktop platform (`p`), recent fact ids (`v`, max 6) and bounded per-fact click weights (`w`, max 12). It nudges ranking, never overrides a clear topic. No personal data. | `docs/assets/site.js` |

The graph-attention step is a fixed, one-head, edge-biased attention
calculation - an interpretable static GAT-style reranker, not a trained neural
network. Preference clicks update the input weights only.

## Answer shape

```json
{
  "ok": true,
  "fallback": false,
  "intent": "platform_macos",
  "docId": "download-macos",
  "title": "Download for macOS",
  "answer": "macOS builds cover Apple Silicon and Intel...",
  "actions": [{ "label": "Show macOS downloads", "href": "#downloads", "platform": "macos" }],
  "sources": ["download-macos", "installation", "download-linux"],
  "confidence": 0.55
}
```

Actions are real controls: they scroll to and flash the matching OS card, open
the matching workspace card, clear the preference cookie, or open an approved
destination (`www.ionity.co.za`, `mcp.ionity.co.za`, `mailto:ai@ionity.today`,
`tel:+27646999877`). The build fails if an action points anywhere else.

## Privacy

- No query or answer leaves the browser.
- The cookie holds `p`, `v`, `w` only; it is validated on read and can be
  cleared from the panel ("Reset preference") or the privacy answer.
- Greetings and unknown questions return a help card instead of guessing; no
  input is ever echoed back as HTML.

## CLI

```bash
node scripts/site-cli.js rag build
node scripts/site-cli.js rag ask "install on mac" --platform windows
node scripts/site-cli.js verify
node scripts/site-cli.js visual
node scripts/site-cli.js assets
```

## Verified performance

200 queries complete in about 12 ms in Node on the build machine (no model,
no network). The shipped index is 33 KB including all vectors, edges and rules.

## Extending facts

1. Add a fact `{ id, title, anchor, kind, tags, text, answer, actions }` to
   `scripts/neumathway-source.json` using only verified product facts.
2. Add graph edges and, if needed, a rule that references real ids.
3. Run `node scripts/build-neumathway.js` then `node scripts/test-neumathway.js`.
4. Run `node scripts/visual-check.js` (the browser test asks Neumathway and
   clicks its action).
