# Bindery — The Defaced Grid
## Design Tokens

---

## Colors

### Key Plate (Foundation)

| Token       | Hex       | Description                          |
|-------------|-----------|--------------------------------------|
| `--bg`      | `#F4F4F0` | Uncoated warm off-white (base page)  |
| `--bg-mat`  | `#ECEBE4` | Recessed paper mat / inset surface   |
| `--ink`     | `#1A1714` | Warm near-black — the Key (black) plate |
| `--slate`   | `#5B564E` | Secondary text                       |
| `--slate-2` | `#8E887D` | Tertiary / captions                  |
| `--hair`    | `#CDC9BF` | 1px divider / rule                   |

### CMYK Plates (Zone Colors)

| Token         | Hex       | Zone / Usage                         |
|---------------|-----------|--------------------------------------|
| `--cyan`      | `#1497B3` | Library — cool, archival             |
| `--magenta`   | `#CE2C6E` | Studio — active, vibrant             |
| `--yellow`    | `#EFB70B` | Settings                             |
| `--vermilion` | `#D9431C` | Platen Engine — generate + playback  |

### Functional

| Token        | Value               | Description                          |
|--------------|---------------------|--------------------------------------|
| `--zone`     | `var(--cyan)`       | Active tab accent (rebinds per tab)  |
| `--zone-ink` | `#F4F4F0`           | Text on zone-colored surfaces        |
| Selection bg | `#D9431C`           | `::selection` highlight (vermilion)  |
| Selection fg | `#F4F4F0`           | `::selection` text                   |

---

## Typography

### Font Families

| Token     | Family          | Source        | Usage                                          |
|-----------|-----------------|---------------|------------------------------------------------|
| `--ui`    | Space Grotesk   | Google Fonts  | Architectural headers + structural UI          |
| `--read`  | Newsreader      | Google Fonts  | Editorial reading + syllabus body text         |
| `--mono`  | Space Mono      | Google Fonts  | Mechanical data / readouts / code              |

### Weights Loaded

- **Space Grotesk** — 400, 500, 600, 700
- **Newsreader** — 400, 500, 600, 700 (roman + italic)
- **Space Mono** — 400, 700 (roman + italic)

### Base Type Scale

| Property        | Value                        |
|-----------------|------------------------------|
| Base font-size  | 16px                         |
| Line-height     | 1.55                         |
| Default family  | Newsreader (serif/editorial) |
| Rendering       | `optimizeLegibility`, antialiased |

---

## Borders & Stroke

| Token       | Value                     | Description              |
|-------------|---------------------------|--------------------------|
| `--contour` | `2.5px solid #1A1714`     | Primary structural border |

---

## Halftone / Texture Patterns

| Class       | Dot size | Grid size | Usage              |
|-------------|----------|-----------|--------------------|
| `.bd-fine`  | 1px      | 6px       | Fine texture       |
| `.bd-bold`  | 1.8px    | 10px      | Medium texture     |
| `.bd-heavy` | 3px      | 10px      | Heavy texture      |
| `.bd-jumbo` | 4.6px    | 15px      | Jumbo / decorative |
| `.hatch`    | —        | 45° lines | Disabled / dead cells |

Halftone density is globally scalable via `--halftone-scale` (default `1`).

---

## Motion

| Token / Class | Value                                | Description            |
|---------------|--------------------------------------|------------------------|
| `.ink-rise`   | 360ms `cubic-bezier(.2, .7, .3, 1)` | Entrance: fade + rise 8px |
| Reduced motion | Disabled (respects `prefers-reduced-motion`) | — |

---

## Scrollbar

| Property         | Value                               |
|------------------|-------------------------------------|
| Width / Height   | 12px                                |
| Thumb color      | `#CDC9BF` (`--hair`)               |
| Thumb border     | 3px solid `#F4F4F0` (`--bg`)        |
| Track            | Transparent                         |

---

## Focus

| Property         | Value                               |
|------------------|-------------------------------------|
| Outline          | 2px solid `#D9431C` (vermilion)     |
| Offset           | 1px                                 |

---

*Generated from Bindery — Defaced Grid.html · June 2026*
