# INDUSTRIUM Hybrid Engine Roadmap

## Architecture: Alpha 0.24 (Stage 1, implemented)

Phaser remains the renderer, input layer, camera and UI. The existing `js/world.js` remains the canonical 240 × 160 material grid, and `js/factory.js` owns machines, inventory, power and credits.

The new `engine/hybrid.js` is an optional, isolated enhancement layer:

- **Microphysics:** bounded, deterministic sampling for liquid pressure relief, heat-driven steam/obsidian reactions, and granular edge slides. This runs periodically on the main thread, does not create new material IDs, and respects machine-blocked cells.
- **Visuals:** Phaser Graphics lighting shafts, machine glows, local hot-machine sparks, activity particles, and biome weather tints. These are lightweight approximations, not true physically based lighting or GPU shaders.
- **Performance:** particle and machine-light counts are capped and scale down with the existing adaptive performance controller. Rendering can be disabled independently using Settings.
- **Save compatibility:** no change to the existing `industrium-phaser-engine-v1` localStorage save key or world/factory schema. Hybrid effects are transient and reset on load/new world. Graphics preferences are stored separately in localStorage.

## Stage 2: Conservative active-chunk acceleration (implemented in Alpha 0.24.2)

Implemented 16 × 16 active-chunk occupancy, wake-up propagation, periodic reconciliation for legacy direct writes, and span skipping. A Settings toggle restores full-grid processing. Three deterministic world comparisons, each covering 110 ticks, yielded identical material grids. Android FPS improvement is not yet measured.

## Stage 3: Structural physics foundation (implemented in Alpha 0.25)

Implemented optional bounded structural sampling with exposed-roof stress, limited collapse of fragile tiles, confined-liquid pressure release, and heat/acid exposure damage to machinery. Added subtle visible stress/pressure indicators, Settings toggle, and versioned summary/history in autosaves and manual slots. Old saves restore with default structural state. These are simplified structural rules, not a complete finite-element solver. **Pipe networks and burst mechanics remain planned**, as do stronger load-bearing supports and dedicated pressure debugging.

## Stage 4: Hybrid renderer 2.0 (Alpha 0.26 initial implementation)

**Implemented in Alpha 0.26:** visible-region culling for machine vector drawing and hybrid lighting effects, capped draw budgets, quality-aware simplified machinery rendering on Fast/Ultra tiers, and additional animated details for drills, pumps, furnaces and batteries. All remain Phaser Graphics, without new external dependencies or save changes. **Still planned:** true sprite atlases, engineer sprite animation, optional fluid/heat shaders, WebGL/Canvas device compatibility testing and measured Android performance.

## Stage 4.1: Animated world and machinery (Alpha 0.27 initial implementation)

**Implemented:** runtime-generated sprite atlas with four animation frames across five machine families, camera-limited sprite creation and cleanup, adaptive frame cadence, and an in-game switch between sprites and classic vector machinery. No additional asset downloads, no save-schema changes. **Still planned:** authored industrial sprite sheets, engineer walk/jump animation atlas, fluid refraction and heat shaders, better ambient environmental lighting and measured Android FPS. These additions should be tested on actual devices before the next stage.

## Stage 4.2: Engineer animation and fluid visuals (Alpha 0.28 implemented)

Added a procedural engineer sprite atlas for idle, walking, jumping and damage states, with directional mirroring and vector fallback. Added camera-limited fluid glints and lava heat ripples. No new material IDs, save schema changes or external assets. Authored sprites, true refraction shaders and Android profiling remain planned.

## Stage 4.3: Mobile input and frame pacing (Alpha 0.29)

Touch jump and joystick up queue a jump for the player physics step, with a short buffer for presses just before landing. Auto performance starts at Balanced on touch-first devices and reduces workload when frame cadence or JavaScript timing indicates sustained slowdown. Save format is unchanged. Physical Android validation remains open. Alpha 0.29.1 creates the vector engineer only when the animated sprite is unavailable.

## Stage 4.4: Touch navigation and construction (Alpha 0.30)

Multi-touch cancels pending terrain strokes and suppresses world actions until all fingers lift. Touch construction previews the selected cell with a separate Place button, blocked-placement feedback and rotation for directional machinery. Mouse placement remains immediate. Existing saves already store each machine’s direction.

## Stage 4.5: Factory diagnostics (Alpha 0.31)

Inspect shows live machine conditions, buffer contents, grid demand and the latest factory action. Belts, filters, hoppers, pumps and condensers show their outlet or currently available receiver on the world map. Diagnostics read existing simulation state and add no save fields.

## Stage 4.6: World interface (Alpha 0.32)

Consolidated the world tools into one dock, moved telemetry and diagnostics to their relevant panels, and show camera, engineer and placement controls when their tools are active. The build catalog shows unlocked machines by default and the settings panel groups related controls.

## Stage 4.7: Factory Overview (Alpha 0.33)

Industry opens on an overview with machine bottlenecks grouped by cause. Select a machine to focus the camera and open its inspector. Production shows ore mined, metal refined and automated transfers over up to 30 factory cycles since the world was opened.

## Stage 4.8: Machine pixel art (Alpha 0.34)

The generator, mining drill, conveyor and water pump have dedicated hand-drawn sprite frames, packed into the existing runtime atlas. Conveyors and pumps rotate with their saved direction. Animation uses machine activity and the existing performance tiers.

## Stage 4.9: Android package and save transfer (Alpha 0.35)

The Android launcher bundles Phaser and the game for offline play. Save codes in World management transfer a factory between browser and app.

## Stage 5: Worker evaluation (experimental integration implemented; shipping gated)

Profile the full simulation, then test worker-owned physics using transferable snapshots and a command queue. Keep factory, player, machine placement, saves and world physics synchronized. Only ship worker mode if it produces a measured improvement on actual mobile devices.

## Acceptance criteria

1. Existing Career and Creative saves open unchanged.
2. Phone drag, pinch zoom, walk and joystick controls remain usable.
3. Hybrid On/Off does not change materials when disabled.
4. FPS and main-thread work are measured on Android, not inferred from desktop.
5. Fallback mode remains usable on lower-end phones.
6. Every new physics rule has deterministic test fixtures and a bounded work budget.

**Status (Alpha 0.35):** Stages 1–3 have initial implementations; Stage 4 includes camera-aware rendering and the first runtime machine sprite atlas. Stage 5 was planned at this release. Pipe failures, advanced structural supports, authored sprite assets and GPU shaders remain unfinished. Android gameplay and FPS require device validation.

## Alpha 0.36 preview
- Fix persisted sprite preference; save immediately on confirmed construction and on page visibility transitions.
- One-tap CORE from the HUD; machine-specific recommendations link to the existing inspector.
- Market delivery offers rotate every 90 factory cycles, pay a fixed gross amount, deduct stock, respect loan repayment, and record deliveries in the existing factory save. No automatic acceptance or new save slot.
- Browser preview tests are separate from Android installation. The original release must retain its signing identity for native upgrades.

## Alpha 0.37 gameplay preview
- Select an actual market supply offer as a production target. The selected resource is reserved against manual or automatic inventory sales up to the target quantity.
- CORE tracks the remaining quantity, expiry, and advice based on installed machines and their actual diagnostics. Auto-delivery is optional, only for the selected order, with normal contract settlement/loan repayment.
- Cancel or let a plan expire to release reserved stock; no fee. A persistent track record, delivery history and supplier reputation unlock bulk contracts at the next market round after 3, 8 and 20 deliveries.
- Existing saves default to no active order and no historical supply reputation; no change to the existing save key.

## Alpha 0.38 dynamic economy preview
- Local simulated rival businesses ship distinct resource types and reinvest in capacity. Demand shocks and rival/player shipments affect bounded independent commodity quotes every 30 factory cycles.
- Player spot sales settle at current commodity prices; fixed supply contracts remain fixed during their offer window. Market and CORE show spot-vs-contract choices, headlines, rankings by actual last-window trading turnover, and news history.
- Market state, competitor activity, player shipments and history persist in the existing factory save. Older saves start with their existing market multiplier and new rival economy state. No outsider can access or change the factory.

## Alpha 0.39 engine preview — Stage 5.1 profiling and worker prototype

- Settings → Diagnostics → Record 10 seconds measures active gameplay: average frame cadence, p95 frame interval, frames over 33 ms, and CPU update cost by terrain, environmental, hybrid and structural physics, factory/CORE and render preparation. Recordings stop automatically, or when paused/hidden; no save fields, network requests, or persisted settings. This measures CPU update code, not GPU execution.
- The isolated terrain lab (`tests/worker-lab.html`, serve repository over HTTP) runs the real World simulation in a dedicated module worker with a bounded ordered command queue and transferable copies of grid, age, block and active-chunk state. One outstanding request at a time; compares the complete snapshot with the synchronous World after each step. No game worker switch is exposed yet. `node tests/alpha039.test.mjs` independently checks bounded profiling, command validation and deterministic snapshots.
- **Measured on cloud Chromium with 360×800 touch viewport, software WebGL, not physical Android:** small factory: 58.0 FPS, p95 22.7 ms, 9 intervals over 33 ms, terrain 71% of measured CPU update work. Seed-42 disposable 96-machine mixed factory (Balanced profile): 58.8 FPS, p95 20.1 ms, 3 intervals over 33 ms; terrain 53%, render preparation 19%, factory/CORE 12%. These are single illustrative 10-second samples; they do not establish a phone performance improvement.
- **Terrain-only worker result:** 480 ticks across two world seeds and 1/4-tick batches matched the canonical synchronous implementation exactly, including material age, machine blocks, world tick, active chunks and counters. Snapshots transfer 115,350 bytes. Median one-step synchronous CPU cost 0.5–0.6 ms, worker round trip 0.9 ms; four-step synchronous 2.2–2.3 ms, worker round trip 2.7–4.4 ms. Offloading frees the calling thread while waiting, but round trips were slower and the lab has no concurrent factory/render workload.
- **Stage 5.2 plan (at Alpha 0.39):** establish one authority and an ordered protocol for all interleaved world mutations (including direct writes by the factory/environment), collision reads, machine placement, save/load, pause/reset and back-pressure. Capture Android FPS, p95, tick throughput and update costs on matched busy and quiet workloads with and without the worker. Only enable the worker if full-game state remains equivalent and a real device demonstrates a meaningful gain. Keep synchronous mode as the fallback.
- Pipe networks, advanced supports, authored assets and GPU shaders remain open. Existing Alpha 0.38 saves and the original Android signing identity must remain compatible.

## Alpha 0.40 engine preview — Stage 5.2 synchronized terrain worker

- Settings → Diagnostics → Experimental terrain worker is opt-in for the current session, off on reload, and limited to 1× simulation speed. Faster speeds continue synchronously. The original terrain, factory, economy, CORE and save schema remain canonical on the main thread. No save key or signing identity change.
- A single speculative terrain tick receives transferable copies of grid, age, machine blocks, chunk activity and counters. The update loop keeps the engineer and renderer reading the last committed terrain. The worker never commits independently. The main thread verifies the complete base state, including direct array edits, and applies the result only at a valid update boundary, preserving buffer identities. Stale results are discarded and replayed synchronously; invalid data, errors or timeout disable worker mode and advance the ordinary simulation. Pause, page hide, reset, import/load and speed/chunk changes invalidate outstanding work. No queued old result may overwrite a newly loaded or edited factory.
- A shared downstream cycle runs environment, hybrid effects, structures, factory, living world, intelligence and CORE exactly once for each successful terrain tick and in the original order. Auto-delivery autosaves now occur after that complete cycle. Manual and background saves read committed main-thread state, not speculative worker data. The existing save format does not capture every transient physics detail; this change does not extend it.
- `node tests/alpha040.test.mjs`: 360 synchronized terrain ticks, 60 factory cycles and 2 market rounds match the synchronous reference with a controlled random stream. Fixture checks interleaved machine placement, raw array edits, material painting, chunk toggle, engineer collision, factory and environment state, auto-delivery save order, one outstanding request, pause/reset invalidation, late/malformed messages, timeouts, native worker errors and synchronous fallback. All Alpha 0.36–0.39 tests pass too.
- Real 360×800 touch-browser test using the actual module worker: worker committed terrain; engineer jump controls, generator placement, pagehide save, reload, one auto-supply payment and fallback from a deliberately unavailable Worker passed. Profile recordings now include completed terrain ticks, worker commits and stale replays as well as FPS/p95. Worker compute and GPU work are not measured by the CPU update recorder.
- **Stage 5.3 shipping gate:** Keep worker disabled by default. Optimise snapshot/validation overhead, run equivalent quiet and busy tests on physical Android hardware, and require a measured frame-time improvement without lost simulation throughput or save regressions before considering it a standard engine mode. Android emulator launch is not evidence of physical device FPS. Pipe failures, advanced supports and authored rendering assets remain planned.
- Matched 96-machine seed-42, Balanced, 10-second cloud Chromium recordings (one active 360×800 browser context at a time, software WebGL, two samples per mode): standard 57.9–59.9 FPS, p95 19.5–24.1 ms, 209 terrain ticks each; worker 57.5–59.6 FPS, p95 20.0–24.9 ms, 208–210 commits, zero stale replays. No meaningful performance improvement demonstrated, so do not enable worker by default. These are illustrative browser results, not Samsung measurements.

## Alpha 0.41 – connected water pipes (initial bounded implementation)

A separate fluid logistics advance, not an assertion of Stage 5.3 mobile-performance success. The existing simulation coordinator commits the terrain tick before factory operations; pipe transport runs exactly once per factory cycle with the standard and experimental worker paths.

- Build a $15 Water Pipe 7–11 cells in front of a powered pump. Existing unattached pumps still discharge directly. Add straight-line segments 4–6 cells apart (nearby touch placements snap to a connection); corners and junctions connect automatically to the nearest segment in each cardinal direction. Finish with a $35 directional Pipe Outlet facing free terrain four cells ahead.
- One physical water cell is one buffered unit, four per segment; transfers are bounded to one hop/cycle. Clear outlets return water to the actual terrain. Outlets cannot generate liquid and a pump cannot extract when the inlet is full. Networks without clear discharge or with inlet backpressure build a simplified 0–100 pressure score by five each powered cycle; pressure subsides when pumping stops or free discharge resumes. At 100 a water-bearing weak segment bursts, retaining water that cannot escape and leaking stored units only into free cells. These are game units, not physical pressure measurements.
- Pipe links show empty, flowing, high-pressure and burst colors; Inspector reads the buffer, pressure and condition, Overview counts delivered units/bursts and CORE flags risky segments. Pause simulation while placing a line, or isolate the supply pump in Inspector. Clear discharge and repair a burst for a damage-scaled charge; repair preserves remaining water and resets burst status. Pump isolation is saved. Bursts trigger a save at the complete simulation boundary.
- Limits: 192 pipe/outlet segments per factory, six-cell cardinal links, four-unit buffers and capped local intake/leak scans. No network simulation runs in the absence of pipes. Existing save grid/key and ordinary pump behavior remain intact. Water-only initial release; oil, steam and valves/tanks are possible later expansions.
- Tests: deterministic flow and conservation, blocked/dead-end burst, isolation and pressure decay, paid repair, JSON save/restore, direct legacy pump, starvation/no power, network limit; previous production/market/worker tests retained. Disposable phone-sized browser tested touchscreen construction/save/reload, actual blocked burst and Inspector repair, actual open line delivery.
- Stage 5.3 remains the physical Android synchronized-engine performance gate. No Samsung performance or APK installation claim is made by this pipe update.

## Alpha 0.42 – load-bearing mine supports and cave-ins (initial bounded implementation)

- Build a $45 **Mine Support** in underground tunnel air with a solid roof and firm floor within seven cells vertically. Its visible strut connects both anchors. No power is needed. Props protect roofs up to six cells either side, with overlapping props sharing sampled load. Inspect the support's load, integrity-derived rating, roof anchor and foundation. Excavating away an anchor immediately removes support; high load progressively damages the prop and a failed prop remains repairable. Foundation, bearing capacity and load scores are simplified game abstractions, not engineering units.
- The underground scanner estimates unsupported roof span from natural side pillars and samples contiguous overburden; fragile sandsoil, ice and glass are vulnerable, while stone falls only in wider, deeply loaded spans. Firm basalt, metal and obsidian remain stable. A bounded stress watchlist advances risky cells toward a warning, then a cave-in. At most two cells can fall per structural call; the cell above is removed and its rubble occupies the free cell below (sandsoil and stone become existing loose sand, ice becomes snow, glass dislodges as glass). Nearby machinery may lose integrity; this rule does not delete machinery.
- Structural overlays show stressed roof cells; CORE and Overview list actual high-risk coordinates with a map shortcut, support condition, load/rating and repair advice. Build preview validates anchors and draws the strut. Stop the simulation while preparing a mine and keep firm side pillars or additional props for long spans. Structural physics remains optional in Settings.
- Bounds: 64 support props per factory; vertical anchor checks of at most seven cells; roof span checks of at most 12 cells per side; 320 rolling candidate cells per call; 192 tracked risky cells, at most 64 hot checks and two cave-in cells per call. No change to the existing terrain worker commit ordering or water-pipe transport. Structural snapshots migrate to version 2 with sparse stress values and scan cursor; version 1 saves default safely without existing tracked stress. The game keeps its existing save key, legacy terrain IDs and pipe state. Cave-ins and support failures save after the committed simulation boundary.
- Deterministic tests cover supported versus unsupported spans, warnings before cave-in, rubble conservation, strong-rock wide/deep cave-ins, overload and foundation loss, paid repair, disabled structural mode, stress snapshot/restore parity, legacy saves and limits; previous factory/market/worker/pipe tests remain. The Android Stage 5.3 physical-device performance gate remains unverified.
- Actual 360×800 Chromium touch-browser fixture: placed two $45 props using the visible build controls, verified exact cost and reload persistence, and observed the protected roof remain intact. The Inspector showed a load of 65/100 and both anchors. CORE's Show roof shortcut navigated to a dangerous unsupported roof; a separate unbraced fixture recorded 11 cave-ins. This is a disposable browser fixture, not a physical Samsung or user-save test.

## Alpha 0.43 – Stage 4 authored industrial pixel art

- Dedicated 32-pixel hand-authored sprite drawings now cover all 33 catalog machine types, including separate support prop, pipe coupling and directional outlet, tanks, processors, generation and exploration equipment. A single atlas is built at startup; no external image downloads. All ten rotatable machines follow the saved four-way direction. Pipe links, structural links and warning colors remain overlaid; the sprite and classic vector rendering options remain available. Machinery animation uses recorded activity, stored water and operating state instead of animating every idle machine.
- Three engineer outfits have individual coat/helmet accents, six authored walking poses, separate rising/falling poses and a damage reaction. Feet and body position remain aligned to the original rendering origin. Facing mirrors the sprite. Fast and Ultra profiles sample fewer animation frames and avoid idle engineer motion. The original player movement/collision rules, save fields, factory physics/finances and Android signing identity are unchanged.
- The regression test checks catalog coverage, integer rectangle bounds, real frame distinctions, texture atlas frame registration, four-way rotation, culling, low quality, activity, engineer poses, mirroring and no-canvas fallbacks. A dedicated browser sprite-gallery fixture validates real canvas pixels at phone viewport; the native preview workflow retains all previous business/physics tests. Physical Samsung gameplay/FPS and visual assessment on a phone remain unverified; Stage 5.3 physical performance gate is still open. True GPU shaders remain future work.

## Alpha 0.44 – optional WebGL material lighting (Stage 4)

- An experimental Phaser SinglePipeline shader draws one terrain-aligned layer above the terrain and below all machines, engineers, build previews and structural hazard overlays. It uses a 240×160 exact material-code / exposed-edge mask updated only alongside terrain rendering or when first enabled. No material classification by guessed colors and no scene displacement, refraction or post-process blurring. Water gets cool animated sheen, oil a muted purple/gold film, lava warm emissive shimmer, acid retains green accents, and open surface air has subtle ambient shafts. Solid cells are transparent in this layer; opacity is capped at 0.20.
- Settings → Graphics and performance → GPU fluid lighting is session-only and Off by default; WebGL only, automatically Standby with Fast/Ultra, Battery Saver, Effects Off, hidden tab or renderer area greater than 2.4 million pixels. Allocation is lazy and capped at one mask texture + one terrain-sized draw; Phaser's viewport clips the visible fragment work. Context loss and compile/link failure hide the layer and fall back to existing classic terrain/vector effects (the WebGL renderer itself must recover from context loss). All original material IDs, physics, save key/state, worker coordination and signing identity are unchanged.
- Tests cover exact distinct material codes, mask bounds/edge classification/determinism, unchanged grid/input, skipped duplicate uploads, opt-in/off/low-quality gates, no allocation on Canvas, context loss and failed pipeline registration. The preview workflow runs the previous eight regression suites plus the new deterministic tests, actual 360×800 touch-game WebGL/Settings checks with disposable save and paused canvas screenshot comparisons (including exact visual restoration when disabled), and Android native install/launch smoke. This verifies a material-lighting overlay, not material-specific refraction or real-device performance. Physical Samsung FPS and Stage 5.3 remain unverified; leave the experimental terrain worker and GPU effect opt-in.

## Alpha 0.45 – Stage 5.3 preparation: pooled terrain transport and matched diagnostic

- The speculative 1× worker keeps main-thread authority and complete base comparison. Private base snapshots and returned transfer packets reuse their independent buffers after the initial dispatch; the worker owns incoming arrays exclusively, simulates in its reusable World and transfers those same arrays back rather than copying on entry and exit. Aligned 32-bit validation compares every byte of all four arrays, including trailing bytes; unaligned views fall back to byte comparison. Result shape, independent buffers, immutable block map, scalar invariants and exact base validation remain enforced. A stale write still replays synchronously, and cancellation, timeout, invalid response and worker failure retain the existing fallback. Save format, simulation order and gameplay rules are unchanged.
- Settings → Diagnostics → **Run matched benchmark** pauses the real factory, runs four independent seed-137 disposable simulations with 120 committed ticks each (quiet 4 machines and busy 96 machines, standard and worker), then leaves the real factory paused. Both use the same bounded animation-frame scheduler, actual downstream environmental, structural, factory, living-world and CORE cycle, deterministic per-step random stream, and exact comparison of final terrain state/counters and serialized downstream systems. No live edits, uploads, worker setting changes or save writes; cancellation discards only the disposable fixtures. Copy the report from Diagnostics.
- Report includes measured elapsed seconds, committed ticks/s, RAF FPS and p95 interval, actual worker commits/stale/fallbacks, arrays reused, snapshot copy/validation/apply time, worker compute and mean round-trip. It measures the diagnostic simulation beside the paused game renderer, **not** full busy-factory rendering throughput or physical device performance. Any worker fallback is flagged as unsuitable for a performance comparison. The existing live 10-second profiler also reports committed ticks/s and transport CPU timings.
- The new tests cover transfer ownership and reuse, all-byte parity including tail, direct writes, exact quiet/busy states, cancellation, fallback, and prior 360-tick full simulation equivalence. The hosted touch-game regression runs the actual Settings benchmark with its real worker, validates exact states and unchanged disposable save, checks repeat cancellation, and preserves the measured report/screenshot for review. All earlier nine suites, real GPU/Canvas browser and Android emulator smoke remain in CI.
- **Physical Android Stage 5.3 shipping gate remains open**. Fewer allocations/copies is not proof of better FPS or simulation throughput. Do not enable the worker by default unless matching physical-device workloads demonstrate meaningful benefit without throughput, correctness or save regressions.

## Alpha 0.46 – Stage 5.3 preparation: bounded response-driven scheduling

- Alpha 0.45's saturated diagnostic allowed two standard commits per frame but the worker necessarily waited for the next animation frame to collect a reply. Round trips of around 4 ms were materially shorter than the frame interval in that browser sample. Alpha 0.46 adds a bounded main-thread response pump at 1×. A reply may use remaining credit from the **current** frame to validate and commit terrain, debit the existing simulation accumulator, run the complete downstream cycle, and dispatch the next single speculative request. It cannot grant a new frame, run more than two commits per frame (one at lower quality), exceed the existing CPU scheduling budget for additional steps, continue beyond a 14ms frame wall deadline, outrun the accumulator, or schedule a recursive loop.
- Complete direct-write/base validation, result shape, buffer ownership and stale synchronous replay remain unchanged. Pause, hidden page, reset/import/load, speed switch or worker toggle revoke frame credit and cancel the pending worker. Faster speeds remain synchronous. A result waiting after the wall or CPU budget is collected on a subsequent animation frame. Existing worker failure/timeout fallback and main-thread save authority remain intact. Async response CPU is included in live performance diagnostics; reply queue time is distinct from worker round trip and compute. Worker is still optional, Off by default.
- Diagnostics now compares standard, RAF-only worker (old collection policy) and response-driven worker on identical seed-137 quiet/busy fixtures, same 120 committed ticks, 2-step / 10ms CPU / 14ms wall frame cap, deterministic downstream cycles, two rounds with reversed order. Reports each sample's throughput, frame cadence/p95, main-thread simulation CPU, round trip, reply queue, worker compute, response commits, multi-tick frames, reuse/stale/fallback and average throughput by mode. Exact final state equality is required across all samples; no live save replacement and cancellation discards only disposable work. As before, this is a saturated diagnostic beside the paused real renderer, not real busy-world rendering or physical Samsung FPS.
- Regression tests cover multiple response-driven commits without extra credit, one in-flight request, stale direct edit replay, wall/CPU caps, cancellation and speed transitions, ordered downstream state parity, repeated benchmark fairness, and all prior mechanics. The hosted touch-game regression checks the benchmark's actual worker results, unchanged disposable real-factory save, then exercises the live opt-in response path, freezes on pause and verifies faster mode remains synchronous. Native emulator smoke and previous GPU/Canvas browser checks remain.
- Physical Android Stage 5.3 shipping gate remains open. Even a diagnostic throughput improvement relative to RAF-only collection does not establish a production device benefit; leave experimental worker disabled until physical matched-device evidence supports it.
