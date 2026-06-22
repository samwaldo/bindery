# Bindery — TP-15 Build Spec
## Structure + "The Defaced Grid" skin
*v2 — folds in the realized Defaced Grid tokens, the intentional type stack, and a recast zone-colour system.*

---

### 0. What this is

A **decision-complete build spec** for TP-15. It consolidates the structural/flow decisions
from `platen-design-direction-tp15-16` and folds in the **realized "Defaced Grid"** visual
language (token sheet + rendered mockup).

**The mockup is a SKIN — a visual reference only.** Adopt its visual *language*; **ignore
every structural choice it makes** (its 3-tab Library/Studio/Settings nav, its tab→colour
mapping, anything about navigation or page structure). The designer was deliberately not
briefed on the real IA. The real structure lives in this spec.

- **For:** Codex / Claude Code (build) and Claude Design (further mocks if needed).
- **TP-15 = structure + the Bindery look. The entire chat surface is TP-16.**
- **Phasing is in §10. Three previously-open calls are now resolved with defaults (§11) —
  flag to override.**

Maps to Codex's suggested path: `docs/releases/tp15-plan.md`.

---

### 1. Scope

**In:** nav/IA shell; the Domain → Topic → Lesson model; New Domain + New Topic flows;
Lesson detail; Library/Inbox rework; schema v2→v3 + migration; the Defaced Grid skin on
every new or touched surface.

**Deferred to TP-16 (do NOT build):** the slide-over chat sidebar, threads, depth-1
forking, promote-to-lesson, the All-Chats index. Lesson detail gets a *placeholder*
"source conversation" slot, dark until TP-16.

**Carried forward unchanged:** all TP-14 generation / player / voices / settings /
export-import behaviour — see §9.

---

### 2. Information architecture (the REAL structure — overrides the mockup)

- **Bottom nav (4): Home · Studio · Library · More.**
- **Home** = the domain launcher (tier 1).
- **Studio + Library** = tier 2 (proud).
- **More** = Voices, Settings, All-Chats (TP-16), Cost (TP-17).
- Default-landing setting (Home / Studio / Library) exists; modular Home → TP-17.

---

### 3. Structural model — Domain → Topic → Lesson

- **Domain** — an area of study (tier 1, on Home). Carries shared memory across its topics.
- **Topic** — a curriculum/syllabus inside a domain. Holds lessons.
- **Lesson** — a generated artifact (text + audio) inside a topic, or unfiled.

Home lists domains (Cyan). Open a domain → its topics (each topic view is Magenta). Open a
topic → its lessons → lesson detail. Unfiled lessons (no topic) surface as a Library filter
(Yellow). Unfiled is the old "Inbox."

---

### 4. Key flows

**New Domain** — deliberately low-friction. A seed prompt ("What are you getting into?"),
**not** a brief. One throwaway line is fine; memory grows from use. The "prompting the AI"
*feel* is the requirement.

**New Topic** — conversational (chat → syllabus). Reuse + restyle the existing TP-13
syllabus-creation (already a one-shot conversational seed), now domain-aware. The richer
*threaded* version is TP-16.

**Lesson detail** — full text (Newsreader), player + render controls, edit title/text, and a
"source conversation" slot (present but inert until TP-16). Needs the schema add in §7.

---

### 5. Studio  *(resolved — §11.A)*

Studio stays the **primary deliberate-creation surface**, behaviour unchanged, restyled into
the skin. One functional change: its **"Save to"** becomes **Domain → Topic** aware. Studio's
zone colour is **Vermilion** — it is the engine room (see §8).

---

### 6. Library / Inbox rework

Inbox folds into Library as an **"Unfiled"** filter (Yellow accent), not a separate
destination. Library browses **by Domain → Topic**, plus All / Unfiled / starred / search /
sort. Flat "Topics" becomes the Domain → Topic hierarchy.

---

### 7. Data model & migration (IndexedDB v2 → v3)

**Additive:**
- New store **`domains`** — `{ id, name, seedPrompt, createdAt, …memory/context }`.
- Topic gains **`domainId`**.
- Lesson gains **`sourceThreadId`** — null in TP-15; TP-16 populates it.
- **Context-engine fix** — thread each topic's `domainId` through `composeContext`, so
  generation can use domain-level shared context.

**Migration (v2→v3):** create one default domain; assign every existing topic to it; leave
unfiled lessons unfiled; **delete nothing, rename nothing.** *(Default domain name: §11.B.)*

**Data-shape rule (non-negotiable):** DB name stays **`platen`**; all **`platen_*`** keys
verbatim; no runtime identifier renamed to `bindery_*`. v3 is additive + back-fill only.
Source code wins over spec on any data-shape question.

---

### 8. The Bindery skin — "The Defaced Grid"

Dieter Rams rigor through a misaligned offset press. Decoration = mechanical print artifacts
only (inked contours, misregistered colour plates, Ben-Day halftones). Never scribbles,
gradients, or soft shadows. **Full token values live in `Bindery - Defaced Grid - Design
Tokens.md`; the values below are the load-bearing ones plus the zone reassignment that
overrides that doc's (old, tab-based) zone labels.**

#### 8.1 Foundation (the "Key" / Rams layer)
| Token | Hex | Use |
|---|---|---|
| `--bg` | `#F4F4F0` | warm off-white page — never pure white |
| `--bg-mat` | `#ECEBE4` | recessed/inset surface |
| `--ink` | `#1A1714` | warm near-black: text, contours, line-art |
| `--slate` | `#5B564E` | secondary text |
| `--slate-2` | `#8E887D` | tertiary / captions |
| `--hair` | `#CDC9BF` | 1px dividers |
| `--contour` | `2.5px solid var(--ink)` | the inked border on panels/cards/CTAs |

#### 8.2 Type stack (intentional change — replaces Lora + DM Mono)
Deliberately chosen to move away from the "default modern-AI-app" feel.
| Token | Family | Use |
|---|---|---|
| `--ui` | **Space Grotesk** | structural headers + UI |
| `--read` | **Newsreader** | lesson / body / reading text |
| `--mono` | **Space Mono** | data / metadata / readouts |
All three load from Google Fonts — **update `index.html`'s font links** (drop Lora + DM Mono).

#### 8.3 Zone-colour system  *(designed for the REAL IA — use THIS, not the tokens doc's tab labels)*

The palette is **CMYK + one spot colour** — the complete printing logic, nothing more. Colour
is tied to *where you are / what's running*, and follows a **cool → hot by depth** logic.

| Context (sets `--zone`) | Colour | Token | Why |
|---|---|---|---|
| **Home · Library · Domains** | Cyan | `--cyan #1497B3` | the cool archive — browsing, finding, organising |
| **Inside a Topic** | Magenta | `--magenta #CE2C6E` | active curriculum — the hot centre of learning |
| **Studio · Generate/Stream · the player/playback** | Vermilion | `--vermilion #D9431C` | the Platen engine / the press running |
| **Unfiled · Inbox · one-off lessons** | Yellow | `--yellow #EFB70B` | loose, spontaneous, ungrouped — an *accent*, not a tab |
| **Settings · Voices · Cost · More** | Neutral | `--ink` + `--slate` | quiet machinery — no loud zone |

**Do we need more than CMY? No.** CMY + Vermilion + Key = CMYK + a spot colour = the whole
press. Full coverage without extra hues comes from three moves: **Yellow is the "unfiled"
accent** (not its own tab), **Studio adopts Vermilion** because it *is* the engine room, and
**utility surfaces stay neutral**. Adding a 4th/5th hue would dilute legibility and break the
print metaphor — the discipline is the point.

**Application:**
- `--zone` rebinds to the current context's colour (table above). Misregistered shadows,
  active-nav markers, and accents reference `var(--zone)`.
- **Spot-stamp badges** (§8.5): the offset block behind a glyph uses the *item's* zone colour
  — domains Cyan, topics Magenta, unfiled lessons Yellow.
- **Two always-on local overrides, regardless of area:** engine actions (Generate/Stream
  buttons, the "PRESSING…" progress, the playing waveform) are **always Vermilion**; unfiled
  markers are **always Yellow**.

#### 8.4 Print mechanics (always-on, structural)
- **Inked contour:** 2.5px `--ink` borders on panels/cards/CTAs — inked plates on the grid.
- **Misregistered shadow:** a hard-edged solid block of `--zone` (or Vermilion for engine),
  shifted **down+right**, **0 blur** (offset block / pseudo-element — never CSS `blur`).
- **Halftones (Ben-Day):** the `.bd-fine/.bd-bold/.bd-heavy/.bd-jumbo` dot classes + `.hatch`
  for dead/disabled cells. Functional: zone "messy" areas (Unfiled) from clean reading areas,
  and **fill progress/loading bars incrementally** ("LAYING INK"), never a smooth glide.

#### 8.5 Components & treatments to carry from the mockup *(these are the bits Sam liked)*
- **Contoured boxes** — the core card: `--contour` border + misregistered `--zone` shadow.
  The default container for domains, topics, lessons, panels.
- **Spot-stamp badges** — domain/topic/lesson icons: a thick black **line-art glyph** + a
  solid **zone-colour block** offset so it bleeds outside the lines + a light-grey **halftone
  mat**. This is the icon system.
- **The waveform player** — the wave-line player from the mockup. **Keep the TP-14 player
  controller/logic intact (parity);** add the waveform as a *visual layer* driven by play
  state + progress, in Vermilion. A stylised/animated waveform is sufficient for TP-15; a true
  audio-reactive one (Web Audio AnalyserNode) is a later nice-to-have — **do not re-architect
  the player or over-build this.**
- **Halftone "PRESSING…" progress** during generation (Vermilion dots).
- **General presentation** — numbered/lettered mono section labels, warm-paper canvas, the
  boxed/plated look throughout.

#### 8.6 Carries vs. retired
Nothing visual carries from TP-14 except the *roles* (a serif for reading, a mono for data).
The charcoal/amber dark theme **and** Lora + DM Mono are **retired**. Bindery is light, warm,
and printed. Full inversion — budget it as real work.

---

### 9. Parity — TP-14 behaviour that must carry forward unchanged

Reorganised under the new IA and restyled, but behaviour identical: all generation (Generate,
Stream+Generate, chunking, wake lock, gen-interrupted); the player (load/play/seek/±15/±30/
speed/fullscreen/source-toggle/mark-as-played/the loadedmetadata rate re-apply); voices
(gallery, profiles, pinned, default-on-load); settings (key coherence, defaults, export/import);
always-mounted tabs; all data-shape identifiers (§7).

**Clean the baseline first:** resolve the two flagged TP-14 regressions before/at the start of
TP-15 — the **auto-title Settings→Studio link** and the **voice-instructions payload**.

---

### 10. Phasing (each phase compiles cleanly; open a PR per phase)

**Phase 1 — Design-system foundation.** Install the type stack (Space Grotesk / Newsreader /
Space Mono) in `index.html`; add the Defaced Grid tokens to `app.css` (incl. the `--zone`
mechanism and halftone classes); build the core primitives (contoured box, misregistered
shadow, spot-stamp, halftone progress, primary CTA, the waveform player shell). Restyle the
structurally-stable surfaces — **Studio, Voices, Settings** — to prove the look. *No
structural or schema changes.*

**Phase 2 — Schema + IA shell.** IndexedDB v2→v3 (domains store, `domainId` on topics,
`sourceThreadId` on lessons, the `composeContext` domain fix) + the migration (one default
domain holds existing topics). Build the new nav (Home · Studio · Library · More) and **Home as
the domain launcher.** Bones only.

**Phase 3 — New content surfaces in the skin.** Domain view, Topic view, Lesson detail,
Library/Inbox→Unfiled rework, and the two creation flows (New Domain, New Topic). Each in the
Defaced Grid, with the right zone colour.

**Phase 4 — Polish + parity.** Finish the waveform player, spot-stamps across all content,
confirm the two TP-14 fixes, and run the full screen-by-screen parity pass vs TP-13.1. A
`tp15-checklist.md` is the artifact for this phase.

**No chat anywhere in TP-15** — that's TP-16.

---

### 11. Resolved calls (recommended defaults — flag to override)

**A. Studio's role** — unchanged in TP-15; restyled; "Save to" is Domain→Topic aware. Vermilion zone.
**B. Default-domain migration** — one default domain holds all existing topics; unfiled lessons stay unfiled; nothing deleted. **Proposed name: "General."**
**C. New Topic** — reuse/restyle the existing TP-13 conversational syllabus-creation, domain-aware; threaded version → TP-16.

---

*Ready to seed into `/docs`. Pair with the Design Tokens doc, the mockup screenshots, the
design-direction doc, and wireframe-d.*
