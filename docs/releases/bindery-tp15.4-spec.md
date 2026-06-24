# Bindery — TP-15.3.1 + TP-15.4 Spec
## Correctness sweep, then "Plate Ownership + Bespoke Controls"

---

### 0. What this is

Two increments off `main` (TP-15.3):

- **TP-15.3.1** — a tiny correctness sweep (one usability buglet + two carried-over TP-14 fixes). Do first.
- **TP-15.4** — the design-review pass: app-wide visual polish that matches the roadmap's "Polish + parity" phase. **15.4 absorbs the TP-15 Phase-4 parity pass, so completing it closes out TP-15.**

Source: the *Defaced Grid · Design Review* (3 notes) + the two TP-14 fixes that never got confirmed.

**Non-negotiables (unchanged):**
- **Data-shape:** DB name `platen`, all `platen_*` keys verbatim, nothing renamed to `bindery_*`. Any schema touch is additive + idempotent back-fill only.
- **Parity:** do not re-architect generation, the player, voices, settings, or import/export. Restyle and rewire only.
- **No chat / no TP-16** anything (slide-over chat, threads, forking, promote, all-chats index, the conversational New Topic).
- **Reading stays clean paper** (see 2-B, item 11) — a hard rule, not a preference.

**Two judgment calls need conscious sign-off — see §3.**

---

### 1. TP-15.3.1 — Correctness sweep (small; first)

1. **OpenAI key message → a real link/button to Settings.** The "set your OpenAI API key" notice should navigate to Settings, not just inform.
2. **Auto-title Settings→Studio link.** The Studio auto-title toggle must initialize from the stored default (`platen_auto_title_default`), so Settings ON ⇒ a fresh Studio session starts ON. *(The link is at load, not live; typing a title auto-unchecks the Studio toggle by design — isolate on a fresh load with no typed title.)*
3. **Voice-instructions payload.** Confirm/fix that `instructions` actually reaches the `audio/speech` request body when the model is `gpt-4o-mini-tts` (the DevTools `ERR`-free-but-flat issue Sam was mid-diagnosing — verify the field is in the payload).
4. Quick behavior check vs. the old build; ship on its own branch + PR.

---

### 2. TP-15.4 — Plate Ownership + Bespoke Controls

#### A. Bespoke controls — review notes 01 + 02 (same root bug: native `<select>` breaks the skin)

5. **Shared voice-picker grid.** Promote the existing 6-timbre Studio plate grid to a **shared component** and use it in *every* voice context — Studio, the profile editor's Base voice, and Settings' Default reading voice. Remove every native `<select>` for voice. Selected cell takes the ink fill + the active plate-colour mark, exactly as Studio already does.
6. **Bespoke "Save to" picker.** Replace the native `Save to` dropdown (with its OS `<optgroup>`s) with a contoured Bindery picker that **matches the existing `DOMAIN ▾` field** — domain-grouped, with a plate-colour swatch per domain.

#### B. Plate ownership — review note 03 (the real upgrade: colour as *territory*, not trim)

7. **Bind `--zone` to the real domain's plate, not a hardcoded class.** Today `Topic.svelte` is always magenta and `Domain.svelte` always cyan, so a magenta domain wrongly renders cyan when entered. **Store a plate per domain and set `--zone` from it.** *(Schema touch — see §4.)*
8. **Re-key Home to vermilion** as the brand masthead; reserve cyan for Library / archival domains. **(Judgment call — §3.A.)**
9. **Add a `--zone-wash` token** (≈7% of the plate over `--bg`) applied to entered-surface backgrounds. This is the single change that makes colour read as territory rather than trim.
10. **Promote entered-section headers to a full-bleed plate band** with knockout type — not a thin border-bottom accent.
11. **Hold the reading line (hard rule).** The lesson body itself stays on clean paper — Newsreader on `--bg`, never washed. Colour owns navigation, chrome, headers, stats, and rows; it steps back for long-form reading.

#### C. Parity — this is the Phase-4 pass that closes TP-15

12. Run the full parity sweep in §5 once A + B are in.

---

### 3. Two judgment calls (conscious sign-off, not drift)

**A. Vermilion = Home *and* the engine.** The locked token system reserves vermilion for the **engine** (Generate + active playback). Making Home vermilion too is probably the right call — Home-as-masthead is a strong idea and the two rarely share a screen — but it's a deliberate change to a rule set on purpose. **Keep Generate/playback unmistakably the engine even on a vermilion Home** (engine = the loud verb/action; Home-vermilion = ambient brand chrome). Confirm before building.

**B. 15.3.1 bundling.** The two carried TP-14 fixes ride with the key-link buglet in 15.3.1 so 15.4 starts from a clean baseline. Confirm.

---

### 4. Data & schema notes

- 15.4's **only** schema touch: a **plate / colour field on domain records** (e.g. `plate: 'cyan' | 'magenta' | 'yellow' | …`). **Additive.** DB name `platen`, all `platen_*` keys verbatim, no `bindery_*` renames.
- **Back-fill existing domains with a default plate, idempotently** — same spirit as the "General" domain back-fill (runs once, doesn't clobber a plate already set). Assign a plate on new-domain creation; ideally let the user change it later.
- **No DB version bump needed** (no new index required) — a runtime field add + back-fill.
- Everything else in 15.4 is CSS + component work.

---

### 5. Parity checklist (the Phase-4 punch-list — verify each before closing TP-15)

**Generation**
- [ ] Generate — audio, correct destination, auto-load-only-if-nothing-playing, "saved" toast.
- [ ] Stream + Generate — first chunk fast, seamless continuation, final save, player swaps to full file.
- [ ] Streaming scrubber, wake lock, generation-interrupted handling.

**Player**
- [ ] Play/pause, ±15/±30, speed menus, fullscreen + source toggle, mark-as-played at 5s, the `loadedmetadata` rate re-apply.
- [ ] The waveform layer still rides correctly over the scrubber.

**Voices (now all via the shared grid — no native select anywhere)**
- [ ] Studio voice pick, profile-editor Base voice, Settings default reading voice — all the shared grid; selection shows the plate mark.
- [ ] Profiles: pinned, default-applied-on-load, edit/test preview.

**Creation & filing**
- [ ] "Save to" bespoke picker writes to the correct Domain → Topic.
- [ ] Draft render (Library + Lesson detail): voice → render → publish.

**Settings**
- [ ] Key coherence (save / tab-away / remove-clears-both); the new key→Settings link; the auto-title default link.
- [ ] Export (.zip) / Import (lands in Unfiled).

**Plate ownership (the new visual contract)**
- [ ] Each domain renders *its own* plate — a magenta domain is magenta when entered, not cyan.
- [ ] `--zone-wash` visible on entered surfaces; Home is vermilion; cyan reserved for Library/archival.
- [ ] Entered-section headers are full-bleed plate bands with knockout type.
- [ ] **Lesson reading body stays clean paper** — never washed.

**Data**
- [ ] Example library intact; existing domains all received a default plate; nothing orphaned.

**Mobile**
- [ ] Bottom nav, fullscreen player, and the two new pickers all usable on touch.

---

### 6. Scope guardrails (explicitly OUT)

- No chat / TP-16 work of any kind.
- No re-architecting of the player, generation, voices, or settings.
- Reading bodies stay on clean paper.

---

*Sequence: ship 15.3.1 (branch + PR), merge; then 15.4 (branch + PR), build A → B → run §5 → merge. When §5 is green, TP-15 is closed and TP-16 (the chat surface, + conversational New Topic) is the next chapter.*
