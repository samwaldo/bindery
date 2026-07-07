# TP-16.5.4 - Domain Browsing + Install Polish

## Summary

- Added a real Domains segment to Library.
- Let Library drill into domain views instead of routing all domain browsing through Home.
- Split Home browsing into recent Domains and recent Topics shelves.
- Let loose lessons be filed under a domain while still remaining outside any topic.
- Reworked Lesson Move to destinations around Loose Leaf, Domains, and Specific Topics.
- Changed Move to create a new domain from the move flow, not a new topic.
- Kept Studio's New Session action on the same line as the Studio header on mobile.
- Normalized pinned built-in voice chips so Marin does not appear muted beside Sloane/Sterling.
- Added Bindery favicon, Apple touch icon, and web app manifest assets.

## Compatibility

- IndexedDB remains v3.
- Database remains `platen`; all `platen_*` keys are unchanged.
- No schema migration; domain-filed loose lessons use existing `domainId` with `topicId: null`.

## Verification

- `npm test` - 131/131
- `npm run build`
