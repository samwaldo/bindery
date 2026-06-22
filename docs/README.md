# Bindery Docs

This folder is the shared project memory for human work, Codex, Claude Code, and future agents.

## Read Order

1. `docs/agent-handoff.md` - collaboration rules, branch flow, and what to update.
2. `docs/roadmap.md` - product direction and near-term sequence.
3. `docs/data-schema.md` - current IndexedDB/local data shape and planned schema notes.
4. `docs/releases/` - what shipped, what changed, and what still needs testing.
5. `docs/testing/` - manual browser checklists.

## Update Rule

Every meaningful branch should update at least one doc before merge:

- Product or UX change: update roadmap, release note, or testing checklist.
- Schema or storage change: update data schema and release note.
- Agent/process change: update agent handoff.
- Bug fix or hardening: update the relevant release note.

Keep docs practical. They are for making the next handoff easier, not for ceremony.
