# Ritnome technical backlog

Items found during the game-by-game review. They are recorded here and are not part of any release until approved.

## Open

### B1 — Swipe It reports a response-speed average as personal BPM
- Found: Game 07 audit, 2026-11-28.
- The shared athletes' page (vreaction.com/vr-swipe-it.html) is launched from the desk. In institutional mode the Ritnome connection reads `#endHits`, which holds the BPM of the average hit-response time. That value is reported as `personal_bpm`, under setting `bpm<tempo>`.
- Why it matters: it is a response-speed average measured while playing at a facilitator-set tempo. It is not comparable with Reaction Speed (tap protocol 2, median) and should not be presented as a measured personal rhythm.
- Isolation: no athlete-database writes found (its save and history calls are guarded).
- Proposed: review in Swipe It's own game cycle (Ritnome-owned page or corrected reporting). Do not change the athletes' page.

### B2 — The Fortress can read the athletes' standings in institutional mode
- Found: Game 07 audit, 2026-11-28.
- hooporia.mobi/001-fortress.html blocks writes in institutional mode (`recordScoreToStandings` returns early). `renderStandings` / `fetchStandings`, however, can still GET the athletes' Fortress standings from the shared athlete database if the standings view is opened.
- Risk: low (read-only, only on that view). It still breaks the rule that institutional sessions never contact the athlete database.
- Proposed: review in The Fortress's own game cycle. Do not change the athletes' page.

### B3 — Browser CI job cannot check out the private site repo (RITNOME_SITE_TOKEN)
- Found: Phase 1 deploy verification, 2026-11-29 (run 46255359654; same failure on the earlier run 46253119457, so it predates Phase 1).
- The advisory "browser" job fails at the checkout step: the default workflow token cannot read the private hooporiapr-oss/ritnome-bpm repo. Unit and reporting-foundation jobs pass and the run is "success" overall.
- Effect: the site-dependent suites (website, identity, journey, report and the game suites) run in CI only once a token is available. They all pass locally.
- Proposed (owner side): confirm the RITNOME_SITE_TOKEN secret exists and has read access to the site repo, then re-run. Do not weaken or skip the tests and do not put credentials in the repo or in chat.

### B4 — Personal-BPM summaries combine legacy comfort-mode and tap-v2 measurements
- Found: Phase 4 sample review, 2026-11-29.
- The Mi Trayectoria summary ("tempo personal entre X y Y BPM, N ocasiones") and its lifetime counts take min, max and count over every personal_bpm value in the period (security-review/ritnome-r5-journey.sql, `tempo_min`, `tempo_max`, `tempo_n`). That mixes legacy comfort-mode readings with current Reaction Speed tap-v2 readings. The charts, the table and the per-activity rows already keep the settings separate.
- Effect: the one-line summary can blend two different measurement protocols. The fictional sample reproduces this because it mirrors the real calculation.
- Proposed: compute the summary range and count for tap-v2 only, and report legacy comfort-mode readings on a separate, labeled line. This changes reporting logic and the R5 SQL, so it needs its own cycle with approval. No change to stored historical records.

## Temporary suspensions (Ritnome catalog only)
- Zona — paused 2026-11-28; Ritnome-owned ritnome.com/zona.html is a candidate (Game 07, on hold).
- Zona Roja — paused 2026-11-28 (athlete-database writes; score reported as BPM). Review: Game 08.
- Encadena — paused 2026-11-28 (same defects). Being replaced by the Ritnome-owned ritnome.com/encadena.html (Encadena: Memoria y Ritmo).
