# TP-15 Phase 2: Schema + IA Shell

Branch: `codex/tp15-ia-shell`

## Scope

Phase 2 adds the TP-15 structure underneath the app while keeping TP-14 generation, voice, player, export/import, and storage-key behavior intact.

## Included

- Bumped the visible marker to `TP-15.2` / `Test Press 15.2`.
- Advanced IndexedDB from v2 to v3 while keeping DB name `platen`.
- Activated the `domains` store and added a default `General` domain.
- Back-filled existing topics into `General`.
- Added `domainId` and `sourceThreadId` to lesson records. Unfiled lessons remain unfiled with `topicId: null`.
- Added domain helpers and default-domain helpers in the data layer.
- Fixed `composeContext` so a topic's `domainId` is threaded into domain-aware context even when callers only pass `topicId`.
- Changed the primary shell to `Home · Studio · Library · More`.
- Added Home as a domain launcher.
- Moved Voices and Settings under More, while preserving legacy `#voices` and `#settings` links.
- Made Studio's "Save to" picker Domain → Topic aware.
- Added a bones-only Library domain scope and switched visible Inbox language to Unfiled.

## Deliberately Not Included

- No full Domain view yet.
- No full Topic view redesign yet.
- No Lesson detail surface yet.
- No New Domain / New Topic conversational flows yet.
- No chat or TP-16 work.
- No player polish beyond Phase 1's waveform shell.

## Verification

- `npm test` passed: 69/69 checks, including an explicit v2→v3 migration fixture.
- `npm run build` passed.
- Local browser sanity check passed:
  - App opens on Home.
  - Top nav reads `Home · Studio · Library · More`.
  - Default `General` domain appears.
  - `#more/settings` shows Settings and TP-15.2 About text.
  - `#library/domain/default_domain_general` opens Library with a Domain header and `All / Unfiled / Topics` filters.
  - No browser console errors.

## Next Phase

Phase 3 should build the new content surfaces in the skin: Domain view, Topic view, Lesson detail, Library/Unfiled polish, New Domain flow, and New Topic flow.
