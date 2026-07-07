# TP-16.6 - Flow Consolidation

## Summary

TP-16.6 is a small hardening and clarity pass after the Home/Library domain browsing work. The main cleanup is making the new "loose lesson filed under a domain" state visible everywhere it matters, instead of falling back to the older generic Loose Leaf label.

## Changes

- Library All now labels domain-filed loose lessons as `DOMAIN / Loose` and uses the domain plate color.
- Home Keep Listening now shows domain-filed loose lessons as `DOMAIN · Loose` instead of plain Loose Leaf.
- Lesson detail now:
  - uses the domain plate for domain-filed loose lessons,
  - labels the header as a loose lesson filed in that domain,
  - routes the back button to the Domain view,
  - keeps global loose lessons in yellow Loose Leaf.
- Seeded example copy now teaches Loose Leaf, Domain filing, and Topic filing using the current vocabulary.
- Visible build marker is now TP-16.6 / Test Press 16.6.

## Compatibility

- IndexedDB remains version 3.
- Database name remains `platen`.
- All `platen_*` localStorage keys are unchanged.
- No stored lesson, topic, domain, thread, message, or cost-log shape changes.

## Verification

- `npm test`
- `npm run build`
