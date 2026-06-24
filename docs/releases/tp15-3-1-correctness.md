# TP-15.3.1 — Correctness Sweep

Small baseline pass before TP-15.4.

## Changes

- The Studio OpenAI-key banner now routes directly to the current Settings surface (`#more/settings`).
- Studio auto-title now re-reads the stored `platen_auto_title_default` value when Studio is entered or cleared for a new session, while preserving the per-session override behavior.
- The OpenAI TTS payload path is covered by an added regression check: `instructions` is sent for `gpt-4o-mini-tts` and omitted for non-mini TTS models.
- Visible app markers now read `TP-15.3.1`.

## Verification

- `npm test`
- `npm run build`

