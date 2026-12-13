# AddaPlay — Architecture & Product Design Specification

**Date:** 2026-12-13  
**Brand:** AddaPlay (আড্ডাপ্লে)  
**Tagline:** *"Your Adda. Your People. Endless Games."* / *"তোমার আড্ডা। তোমার মানুষ। অফুরন্ত খেলা।"*  
**Milestone Scope:** Option A — Full Core Platform (Phase 1) + 4 Complete Playable Games (Phase 2) + Full UX/Bangla/PWA Polish (Phase 4), with the full 10-game library browsable and engineered for Phase 3 expansion.

---

## 1. Intent & Why

Bangladeshi cousins, families, and friend groups gather physically for Eid, weddings/holud nights, weekend cousins' nights, and university hangouts, yet offline party games (Guess the Spy, Mafia, UNO, Truth or Dare, Who Is Most Likely To) require paper slips, manual scorekeeping, someone sitting out to act as moderator, or Western question decks that miss local humor.

**AddaPlay** turns everyone's phones into private game-master screens while the group sits together in the same room. One person creates a room in seconds (no login), everyone scans a QR code or enters a 6-character code, and the backend secretly distributes roles/words, orchestrates turns, timers, and anonymous voting, and drives celebratory reveals—with full English and Bangla (বাংলা) support and Bangladeshi cultural packs.

---

## 2. Goals, Non-Goals, & Anti-Goals

### Goals
- **Zero-friction join:** No accounts or passwords. Host creates a room in <10 seconds; friends join via 6-character code, shareable link, or QR code.
- **Strict server-authoritative secrecy:** Secret roles, Spy/Imposter words, and hidden votes are generated and validated strictly on the backend and delivered only to the authorized player's WebSocket.
- **Commercial-grade mobile-first UX:** Distinct visual identity per game (never copy-pasted screens), vibrant Jackbox/Kahoot-inspired energy, smooth Framer Motion transitions, sound effects, haptics, confetti, Dark & Light themes, and instant English/Bangla switching.
- **Culturally authentic Bangladeshi experience:** Built-in bilingual packs for Family Friendly, Eid Gathering, Wedding & Holud, Cousins' Night, and University Friends—plus an in-app Custom Pack Studio to add/edit packs.
- **Resilient real-time multiplayer:** Instant lobby sync, reconnection recovery without losing secret roles/scores, graceful host disconnection with automatic host transfer, and concurrency-safe voting/turn locking.
- **Pluggable game engine:** Adding Phase 3 games (Mafia, RangCard/UNO, Charades, Word Association, Never Have I Ever, GK Quiz) requires only adding a new engine module and frontend view without rewriting room/socket infrastructure.

### Non-Goals (v1)
- User accounts, OAuth, friend lists, or global cross-room matchmaking.
- In-app voice/video chat (players are physically in the same room).
- Implementing gameplay engines for the 6 Phase 3 games in v1 (they appear in the Game Library with dedicated detail/rules pages marked "Coming Soon").
- Native iOS/Android app store builds (delivered as a mobile-first installable PWA).

### Anti-Goals (Failure Conditions Even If Technically Working)
- **Leaking secret state:** Any Spy/Imposter word or hidden vote target appearing in another player's WebSocket frame or REST response.
- **Generic dashboard look:** Uniform gray/white tables or identical UI templates reused across different games.
- **Fragile local setup:** Requiring Docker, PostgreSQL, or Redis services to be running locally just to boot or test the app.
- **Shoulder-surf leaks:** Showing a player's secret Spy word automatically in huge text on screen without a tap/hold privacy shield.

---

## 3. Environment & Technical Constraints

- **Local Machine:** Windows, Python 3.14.10, Node v26.13.1, npm 11.20.0 (`npm.cmd` required in PowerShell due to script execution policy). No Docker, PostgreSQL, or Redis installed locally.
- **Zero-Setup Dev + Production Parity:**
  - Database defaults to SQLite via `aiosqlite` (`DATABASE_URL=sqlite+aiosqlite:///./addaplay.db`) locally and switches seamlessly to PostgreSQL (`postgresql+asyncpg://...`) via environment variable with Alembic migrations.
  - Real-time room state defaults to `InMemoryStateStore` locally and supports `RedisStateStore` when `REDIS_URL` is configured.
  - **Deployment Topology (Design Call):** Single ASGI worker process per deployment (standard for FastAPI real-time party rooms serving hundreds of concurrent rooms). `RoomManager` owns live WebSocket maps, `asyncio.Lock` per room, and `asyncio.Task` timers in-process, while `RedisStateStore` provides JSON snapshot persistence & TTL recovery across restarts when `REDIS_URL` is configured (leaving a clean abstraction seam if multi-worker Redis Pub/Sub is ever needed later).
- **Mobile-first viewport:** Tested down to 360px width (Android/iPhone) with >=44px touch targets, up to desktop monitors.

---

## 4. Approaches Considered & Selection

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **1. FastAPI + Native Async WebSockets + SQLAlchemy + React/Vite** | FastAPI ASGI backend with async WS room manager, pluggable Python `BaseGameEngine`, SQLAlchemy 2 + Alembic (SQLite/PostgreSQL), optional Redis store, React + TS + Vite + Tailwind + Framer Motion + Zustand SPA. | Fastest per-socket private-state fan-out, cleanest Python 3.14 compatibility, auto OpenAPI docs, fast async `pytest` WebSocket testing, zero external services needed locally. Replaces Django Admin with an in-app mobile-friendly Custom Pack Studio. | **Selected** |
| **2. Django + Django Channels + React/Vite** | Django ASGI via Daphne, `AsyncJsonWebsocketConsumer`, Django ORM + Admin, `InMemoryChannelLayer` / `channels_redis`. | Built-in Django Admin for pack management, but heavier Channels boilerplate for atomic per-room voting locks, slower test loops, and higher friction on Python 3.14. | Rejected |
| **3. Unified TypeScript Monorepo (Fastify + Socket.IO + React/Vite)** | Shared TS types between Node backend and React frontend, Prisma/Drizzle DB layer. | Compile-time WS type sharing, but departs from the requested Python backend stack. | Rejected |

**Why Approach 1 was picked:** Matches the user's Python + React stack preference, handles per-player private WebSocket projection and per-room `asyncio.Lock` concurrency cleanly, runs immediately on the user's Python 3.14 + Node 26 environment, and scales cleanly to PostgreSQL + Redis in production.

---

## 5. System Architecture

### Repository Structure
```text
Cousin game/
├── backend/
│   ├── alembic/                  # DB migrations
│   ├── alembic.ini
│   ├── pyproject.toml            # Dependencies & pytest config
│   ├── .env.example
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, lifespan, routers
│   │   ├── config.py             # Pydantic Settings (env config)
│   │   ├── db/
│   │   │   ├── base.py           # Async engine, sessionmaker, Base
│   │   │   ├── models.py         # SQLAlchemy 2 ORM models
│   │   │   └── seed.py           # Idempotent bilingual BD packs seeder
│   │   ├── schemas/              # Pydantic REST & WS schemas
│   │   ├── services/
│   │   │   ├── state_store.py    # RoomStateStore protocol + InMemory + Redis
│   │   │   ├── room_manager.py   # Room lifecycle, locks, sockets, timers, host transfer
│   │   │   ├── rate_limiter.py   # Token-bucket WS/REST abuse protection
│   │   │   └── pack_service.py   # CRUD + random content selection for games
│   │   ├── games/
│   │   │   ├── base.py           # BaseGameEngine ABC + GameMetadata + ActionResult
│   │   │   ├── registry.py       # Game catalog (4 playable + 6 Phase 3 catalog defs)
│   │   │   ├── guess_the_spy/    # Engine, models, scoring, quips
│   │   │   ├── imposter_word/    # Engine, models, scoring
│   │   │   ├── truth_or_dare/    # Engine, models, scoring
│   │   │   └── most_likely_to/   # Engine, models, scoring
│   │   └── api/
│   │       ├── rooms.py          # Create, inspect, join, public rooms, leave
│   │       ├── games.py          # Game catalog & details
│   │       ├── packs.py          # Custom BD word/question pack CRUD
│   │       ├── history.py        # Room/match history endpoints
│   │       └── ws.py             # WebSocket endpoint /ws/rooms/{room_code}
│   └── tests/
│       ├── conftest.py
│       ├── test_rooms_api.py
│       ├── test_ws_multiplayer.py
│       ├── test_guess_the_spy.py
│       ├── test_imposter_word.py
│       ├── test_truth_or_dare.py
│       ├── test_most_likely_to.py
│       └── test_packs_api.py
└── frontend/
    ├── public/
    │   ├── manifest.webmanifest
    │   ├── sw.js
    │   └── icons/
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx               # Route definitions & providers
    │   ├── i18n/                 # en.ts, bn.ts, useTranslation hook
    │   ├── lib/
    │   │   ├── api.ts            # Typed REST client
    │   │   ├── ws.ts             # Auto-reconnecting WS client + heartbeat
    │   │   ├── sound.ts          # Web Audio API synth SFX + haptics
    │   │   ├── session.ts        # Room token storage (localStorage/sessionStorage)
    │   │   └── avatars.ts        # 16 playful original SVG character avatars
    │   ├── store/
    │   │   ├── usePrefsStore.ts  # Theme, language, sound, haptics
    │   │   └── useRoomStore.ts   # Real-time room, players, gamePublic, gamePrivate
    │   ├── components/
    │   │   ├── layout/           # Navbar, MobileNav, Footer, PageTransition
    │   │   ├── ui/               # Button, Card, Modal, Badge, Countdown, Toast, QRCodeCard
    │   │   ├── room/             # LobbyRoster, HostControlsSheet, ReactionOverlay
    │   │   └── games/            # Dedicated UIs per game (4 distinct modules)
    │   │       ├── guess-the-spy/
    │   │       ├── imposter-word/
    │   │       ├── truth-or-dare/
    │   │       └── most-likely-to/
    │   └── pages/                # All 13+ routes
    └── tests/                    # Vitest component & store tests
```

---

## 6. Database Models (Persistent Layer)

Active live room runtime state lives in `RoomManager` + `StateStore` for low-latency WebSocket updates and strict secret isolation. Persistent entities live in SQLAlchemy 2 (SQLite locally / PostgreSQL in production):

### 1. `content_packs`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK (UUID) | |
| `slug` | `String(80)` UNIQUE | e.g., `bd-food-classic`, `eid-most-likely` |
| `game_type` | `String(40)` INDEX | `word_pairs` (shared by Spy & Imposter), `truth_or_dare`, `most_likely_to` |
| `title_en` | `String(120)` | |
| `title_bn` | `String(120)` | |
| `description_en` | `String(300)` | |
| `description_bn` | `String(300)` | |
| `cultural_mode` | `String(40)` INDEX | `family_friendly`, `eid_gathering`, `wedding_holud`, `cousins_night`, `university_friends`, `general_bd` |
| `is_builtin` | `Boolean` | Built-in packs are read-only; user packs are editable/deletable |
| `owner_token_hash` | `String(64)` nullable | SHA-256 hash of browser-generated `X-Creator-Token` for custom packs (`null` for built-in) |
| `created_at` / `updated_at` | `DateTime(timezone=True)` | |

> **Custom Pack Ownership & Access Control (Design Call):** Because user accounts are a non-goal, each browser auto-generates a persistent `X-Creator-Token` (UUID in `localStorage`). Any room can browse and play all built-in and custom packs on the server, while `PUT /api/v1/packs/{id}` and `DELETE /api/v1/packs/{id}` verify the caller's `X-Creator-Token` hash matches `owner_token_hash` (returning `403` for built-in packs or packs created by another device). This keeps pack creation zero-friction on mobile without letting strangers vandalize someone else's pack.

### 2. `word_pairs`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK | |
| `pack_id` | `String(36)` FK → `content_packs.id` (`CASCADE`) | |
| `category_en` | `String(80)` | e.g., `Bangladeshi Food` |
| `category_bn` | `String(80)` | e.g., `দেশি খাবার` |
| `common_word_en` | `String(80)` | e.g., `Mango` |
| `common_word_bn` | `String(80)` | e.g., `আম` |
| `common_aliases` | `JSON` (list[str]) | Optional phonetic/Banglish aliases for Spy Last Guess matching (e.g., `["aam", "am"]`) |
| `spy_word_en` | `String(80)` | e.g., `Jackfruit` |
| `spy_word_bn` | `String(80)` | e.g., `কাঁঠাল` |
| `difficulty` | `String(20)` INDEX | `easy`, `medium`, `hard` |
| `created_at` | `DateTime(timezone=True)` | |

### 3. `prompt_items`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK | |
| `pack_id` | `String(36)` FK → `content_packs.id` (`CASCADE`) | |
| `prompt_type` | `String(30)` INDEX | `truth`, `dare`, `most_likely_to` |
| `text_en` | `String(400)` | |
| `text_bn` | `String(400)` | |
| `intensity` | `String(20)` | `mild`, `fun`, `bold` |
| `cultural_mode` | `String(40)` INDEX | |
| `created_at` | `DateTime(timezone=True)` | |

### 4. `room_records`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK | |
| `room_code` | `String(6)` UNIQUE INDEX | Uppercase unambiguous alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` |
| `privacy` | `String(16)` | `private`, `public` |
| `max_players` | `Integer` | 2–20 |
| `status` | `String(20)` | `lobby`, `countdown`, `in_game`, `results`, `closed` |
| `host_nickname` | `String(40)` | |
| `selected_game` | `String(40)` nullable | |
| `created_at` / `closed_at` | `DateTime(timezone=True)` | |

### 5. `match_histories` & `match_player_scores`
- `match_histories`: `id` (UUID), `room_code` (indexed), `game_type`, `winner_summary_en`, `winner_summary_bn`, `rounds_played`, `player_count`, `result_payload` (JSON sanitized post-game summary: words revealed, spy identity, voting history, awards), `started_at`, `ended_at`.
- `match_player_scores`: `id` (UUID), `match_id` (FK → `match_histories.id` `CASCADE`), `nickname`, `avatar_id`, `score` (int), `is_winner` (bool), `role` (nullable).

---

## 7. Room Lifecycle & Concurrency Model

```text
  [Create Room]
        │
        ▼
    ┌────────┐   Host starts (all rules met)   ┌───────────┐   3s timer   ┌─────────┐
    │ LOBBY  │ ──────────────────────────────► │ COUNTDOWN │ ───────────► │ IN_GAME │
    └────────┘                                 └───────────┘              └─────────┘
        ▲                                            ▲                         │
        │        Host: Back to Lobby                 │ Host: Play Again        │ Game ends / Host ends
        │                                            │                         ▼
        │                                       ┌─────────┐               ┌─────────┐
        └───────────────────────────────────────│ RESULTS │◄──────────────│RESULTS  │
                                                └─────────┘               └─────────┘
        │                                                                      │
        └────────────────────── Host closes / idle TTL ────────────────────────┴──► [CLOSED]
```

### Room Membership & Reconnection
- **Join Validation (REST `POST /api/v1/rooms/{code}/join`):**
  1. Code format check (6 uppercase alphanumeric) → else `INVALID_ROOM_CODE` (400).
  2. Room exists and not closed → else `ROOM_NOT_FOUND` (404).
  3. Room status must be `lobby` (or `results` returning to lobby) → else `GAME_ALREADY_STARTED` (409).
  4. Active player count `< max_players` → else `ROOM_FULL` (409).
  5. Nickname trimmed 2–20 chars, unique case-insensitively inside the room → else `DUPLICATE_NICKNAME` (409).
  6. Issues `{ player_id, session_token, room_code, is_host }`.
- **Reconnection:**
  - Disconnecting marks player `connection_status = "reconnecting"` and starts a **90s grace timer** (`RECONNECT_GRACE_SECONDS`, configurable for tests).
  - Reconnecting via WebSocket with valid `session_token` cancels the grace timer, restores `connected`, and emits a full `state_sync` including private role/word.
  - After 90s offline: in `LOBBY`, player is removed; in `IN_GAME`, player is marked `disconnected` and engine's `handle_player_disconnect` adjusts turn/voting eligibility (eliminating stalls).
- **Host Disconnection & Transfer:**
  - When host drops, a **15s host-grace timer** (`HOST_RECONNECT_GRACE_SECONDS`, configurable) starts and broadcasts a reconnecting banner.
  - If host does not return within 15s (or explicitly leaves), host role transfers deterministically to the earliest-joined `connected` player, emitting `host_transferred`.
  - Host can also manually transfer host or kick any non-host player at any time.
- **Concurrency Safety:**
  - Every room owns an `asyncio.Lock`. All REST joins, WebSocket messages, kick/transfer actions, and async timer callbacks acquire `room.lock` before mutating state—preventing double joins on last seat, duplicate votes, or late votes racing timer expiry.

---

## 8. Pluggable Game Engine Interface

All games live under `backend/app/games/<game_id>/` and register in `GAME_REGISTRY`.

```python
class BaseGameEngine(ABC):
    game_id: str
    meta: GameMetadata

    def default_settings(self) -> dict[str, Any]: ...
    def validate_settings(self, settings: dict[str, Any], player_count: int) -> dict[str, Any]: ...
    def validate_start(self, players: list[RoomPlayer], settings: dict[str, Any]) -> None: ...
    def initialize(self, players: list[RoomPlayer], settings: dict[str, Any], content: dict[str, Any]) -> dict[str, Any]: ...
    def handle_action(
        self, state: dict[str, Any], actor_id: str, action: str, data: dict[str, Any], is_host: bool
    ) -> EngineTransition: ...
    def handle_timeout(self, state: dict[str, Any], expected_phase: str, timer_token: str) -> EngineTransition: ...
    def handle_player_leave(self, state: dict[str, Any], player_id: str) -> EngineTransition: ...
    def serialize_public_state(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> dict[str, Any]: ...
    def serialize_private_state(self, state: dict[str, Any], player_id: str) -> dict[str, Any]: ...
    def build_results(self, state: dict[str, Any], players: dict[str, RoomPlayer]) -> MatchResultData: ...
```

`EngineTransition` returns:
- `state`: updated internal engine state dict (JSON-serializable so it works with both InMemory and Redis stores)
- `events`: optional toast/announcement events (`bilingual`)
- `next_timer`: optional `TimerSpec(phase, seconds, timer_token)` managed by `RoomManager`
- `finished`: `bool` — triggers `RoomManager` to transition room to `RESULTS` and persist `MatchHistory`

---

## 9. Detailed Game Specifications (4 Playable v1 Games)

### Game 1: Guess the Spy (`guess_the_spy`)
- **Players:** 3–12 | **Category:** Social Deduction | **Visual Theme:** Midnight Classified Dossier (deep navy, amber stamps, radar pulse, hold-to-peek classified file card).
- **Configurable Settings:**
  - `spy_count` (default 1; max `max(1, (N - 1) // 2)`)
  - `difficulty` (`mixed` | `easy` | `medium` | `hard`)
  - `pack_id` (`random` or specific `word_pairs` pack)
  - `turn_timer_seconds` (0 = off, 15, 30, 45, 60; default 30)
  - `discussion_seconds` (30–180; default 60)
  - `voting_seconds` (20–90; default 45)
  - `allow_spy_last_guess` (bool, default `true`)
  - `tie_break_rule` (`revote_then_host` | `revote_then_no_elimination`, default `revote_then_host`)
  - `spy_win_threshold` (int, configurable `2` or `3`, default `2`). **Win Condition (Design Call):** Spies win immediately if `alive_spies >= alive_civilians` OR (`alive_spies > 0` and `alive_players <= spy_win_threshold`). Keeping `spy_win_threshold` at `2` by default (rather than scaling statically with initial `spy_count`) ensures eliminating 1 of 2 spies never accidentally hands victory to the surviving spy while civilians still outnumber them.
- **Phases:**
  1. `SECRET_REVEAL`: Server selects Spy(ies) via `secrets.SystemRandom()` and assigns a word pair.
     - **Private payload (Civilian):** `{ role: "civilian", is_spy: false, word_en, word_bn, category_en, category_bn }`.
     - **Private payload (Spy):** `{ role: "spy", is_spy: true, word_en: spy_word_en, word_bn: spy_word_bn, category_en, category_bn, spy_briefing: true }` — rendered in a distinct red/amber **SPY DOSSIER** interface so the Spy knows their cover word and mission to deduce the common word. **Multi-Spy Visibility (Design Call):** When `spy_count > 1`, Spies do **not** see fellow Spies' identities (preserving full deduction tension and guaranteeing no player's private payload ever reveals another player's secret role).
     - Card is hidden by default behind a tap/hold privacy shield to prevent shoulder-surfing. Players click `confirm_word`; when all alive players confirm (or host clicks `advance_phase`), moves to `HINT_ROUND`.
  2. `HINT_ROUND`: Randomized turn order of alive players. Current player gives a verbal or typed hint (`submit_hint`, optional text up to 60 chars, or "Done Speaking"). Host can skip turn, reorder next player, pause timer, or jump to `DISCUSSION`/`VOTING`. Auto-advances on timer expiry. After final alive player → `DISCUSSION`.
  3. `DISCUSSION`: Open room discussion with timer; host can add +30s, pause/resume, or click `start_voting`; players can tap `ready_to_vote` (triggers voting if all alive players ready or timer ends).
  4. `VOTING`: Alive players cast 1 secret vote (`cast_vote`, `target_id != actor_id`, target must be alive). Eliminated players cannot vote. Rejects duplicates (`ALREADY_VOTED`), self-vote (`CANNOT_VOTE_SELF`), and post-deadline votes (`VOTING_CLOSED`). Public state broadcasts only `voted_ids` count/avatars—never vote targets—until reveal. Ends when all eligible connected players vote, timer expires, or host clicks `end_voting`.
  5. **Tie Handling:**
     - If 2+ players tie for highest vote count (or 0 votes cast → no elimination):
     - First tie → `TIE_DISCUSSION` (20s) → `REVOTE` (candidates restricted to tied player IDs; tied players may vote for any other tied player, or abstain if 1v1 self-excluded? Correction: in a 2-way tie `[A, B]`, `A` can vote for `B` and `B` can vote for `A`, while non-tied players vote for `A` or `B`—self-voting stays disallowed!).
     - Persistent tie after revote:
       - `revote_then_host` → `HOST_TIE_DECISION` (Host picks a tied suspect to eliminate or chooses "No Elimination").
       - `revote_then_no_elimination` → no elimination, proceed to next `HINT_ROUND`.
  6. `ELIMINATION_REVEAL`: Reveals complete vote breakdown, funny bilingual elimination quip, and whether the eliminated player was a **Spy** or **Civilian**.
     - If all Spies eliminated:
       - If `allow_spy_last_guess` is enabled → `SPY_LAST_GUESS` (30s for the exposed last Spy to submit a guess of the common word). **Last-Guess Resolution (Design Call):**
         1. Server normalizes the submission (lowercase, trimmed, stripped punctuation) and compares against `common_word_en`, `common_word_bn`, and `common_aliases` (curated Banglish spellings).
         2. Exact/alias match → immediate **Spy Steals Victory!** (`RESULTS`, persists `MatchHistory`).
         3. Non-exact text guess → transitions to `SPY_GUESS_REVIEW` (15s window, holding `MatchHistory` persistence) showing the Spy's guess beside the Common Word to the **Designated Reviewer** (the Host, or if the Host is the exposed Spy, the earliest-joined alive Civilian). Reviewer taps **"Accept (Close/Banglish)"** → Spy Steals Victory, or **"Reject"** (or 15s timeout) → Civilians Win!
         4. If the 30s `SPY_LAST_GUESS` timer expires with no submission → immediate **Civilians Win!**.
       - Else → **Civilians Win!**
     - Else if `alive_players <= spy_win_threshold` or `alive_spies >= alive_civilians` → **Spy Wins!**
     - Else → Host clicks `next_round` (or 8s auto-advance) to start Round + 1 (`HINT_ROUND`).
  7. `RESULTS`: Winner banner + confetti, Spy identity, Common Word vs Spy Word, full round-by-round voting history, rounds played, funny bilingual result banner, scores (+100 winning team, +25 per accurate Spy vote, +50 Spy steal), Play Again / Back to Lobby.

### Game 2: Imposter Word Game (`imposter_word`)
- **Players:** 3–12 | **Category:** Word Games | **Visual Theme:** Neon Chameleon (emerald, electric cyan, magenta pulses).
- **Distinct Mechanics:** Unlike Guess the Spy, the Imposter is **NOT told** they are the Imposter—everyone receives a word card without a role badge!
- **Settings:** `total_rounds` (1, 3, 5; default 3), `imposter_count` (1–2), `clue_seconds` (30–60), `vote_seconds` (30–60), `pack_id`, `difficulty`.
- **Phases per Round:** `WORD_AND_CLUE` (simultaneous private word peek + secret 1-word/short clue submission under timer) → `CLUE_BOARD_VOTE` (all clues reveal simultaneously in an animated grid; each player casts **1 secret vote** `target_id != actor_id` for who they suspect holds the odd word) → `ROUND_REVEAL` (reveals both words, all Imposters, full vote tally, and round points) → next round or `RESULTS` cumulative scoreboard.
- **Multi-Imposter Detection & Scoring Rules (Design Call):**
  - Every player casts exactly **1 vote** (`target_id: str`) even when `imposter_count == 2`, keeping mobile voting fast and simple.
  - Rank players by votes received. The top `k` players (`k = imposter_count`) with strictly positive votes are "caught". If a tie crosses the top-`k` boundary, tied players at the boundary are **not** caught (tie favors the Imposter).
  - **Scoring:** Each **Civilian** who voted for an actual Imposter earns `+50` detective points (plus `+50` bonus if at least one Imposter was caught by the group). Each **Imposter** earns `+100` if they avoided being caught (even if an individual civilian voted for them), and `0` if caught. An Imposter voting for a fellow Imposter earns `0` detective points.

### Game 3: Truth or Dare (`truth_or_dare`)
- **Players:** 2–16 | **Category:** Party Challenges | **Visual Theme:** Electric Carnival Stage (coral, mango orange, royal magenta, animated spin wheel).
- **Settings:** `cultural_mode`, `pack_id`, `intensity` (`mild` | `fun` | `bold`), `rounds_per_player` (1–5; default 2), `selection_mode` (`spin_wheel` | `sequential`), `dare_timer_seconds` (0 / 30 / 60).
- **Phases:** `SPIN_PLAYER` (fair randomized wheel lands on active player) → `CHOOSE_MODE` (active player selects **Truth**, **Dare**, or **Mystery**) → `CHALLENGE_ACTIVE` (displays bilingual prompt card, optional countdown, 1-per-game "Swap Card" lifeline, "Done" / "Skip" actions) → `GROUP_VERDICT` (other players tap *Nailed It!* / *Epic!* / *Chickened Out!*, host can advance immediately) → awards Courage Points → next player or `RESULTS` (Bravest Cousin, Drama Star, Chicken Crown).

### Game 4: Who Is Most Likely To? (`most_likely_to`)
- **Players:** 3–16 | **Category:** Funny & Creative Games | **Visual Theme:** Gold Award-Show Spotlight (deep violet, gold trophies, live spotlight bars).
- **Settings:** `cultural_mode`, `pack_id`, `total_rounds` (5 / 8 / 10 / 15; default 8), `vote_seconds` (15–45; default 25), `allow_self_vote` (bool, default `true`), `show_voters` (bool, default `true`).
- **Phases:** `QUESTION_VOTING` (big bilingual question marquee e.g., *"কে সবচেয়ে বেশি দেরি করে?"*, all players tap an avatar secretly) → `SUPERLATIVE_REVEAL` (animated percentage bar chart races up, top-voted player(s) crowned with spotlight + confetti + optional voter breakdown + live emoji reactions) → next question → `RESULTS` ("Adda Awards Night" showing each player's earned funny superlatives & most-nominated champion).

---

## 10. REST API & WebSocket Event Protocol

### REST Endpoints (`/api/v1`)
- `GET /health` — health + store/DB status
- `GET /games` — all 10 games with metadata, categories, playable flag
- `GET /games/{slug}` — full rules, settings metadata, cultural notes
- `POST /rooms` — create room (`nickname`, `avatar_id`, `max_players`, `privacy`) → `{ room_code, player_id, session_token, room }`
- `GET /rooms/public` — list joinable public rooms in `lobby`
- `GET /rooms/{code}` — lightweight public room check (exists, privacy, player count, status — no secrets)
- `POST /rooms/{code}/join` — join room (`nickname`, `avatar_id`) → `{ room_code, player_id, session_token, room }`
- `GET /rooms/{code}/me` — validate `X-Player-Token` header for protected route entry & rejoin
- `GET /rooms/{code}/history` — completed matches played in this room
- `GET /packs` — list built-in & custom content packs (filter by `game_type`, `cultural_mode`)
- `POST /packs` — create custom pack with word pairs or prompt items (stores SHA-256 of `X-Creator-Token` header)
- `PUT /packs/{pack_id}` — update custom pack (requires matching `X-Creator-Token`; rejects built-in or non-owned packs with 403)
- `DELETE /packs/{pack_id}` — delete custom pack (requires matching `X-Creator-Token`; rejects built-in or non-owned packs with 403)

### WebSocket Protocol (`/ws/rooms/{room_code}?token={session_token}`)

**Client → Server (`{ type, request_id?, payload }`):**
- `ping` — keep-alive heartbeat
- `toggle_ready` (`{ ready: bool }`)
- `update_avatar` (`{ avatar_id: str }`)
- `host_select_game` (`{ game_id: str, settings?: dict }`)
- `host_update_settings` (`{ settings: dict }`)
- `host_start_game` (`{}`)
- `host_kick_player` (`{ target_player_id: str }`)
- `host_transfer` (`{ target_player_id: str }`)
- `host_end_game` (`{}`)
- `host_return_lobby` (`{}`)
- `host_play_again` (`{}`)
- `host_close_room` (`{}`)
- `game_action` (`{ action: str, data: dict }`)
- `send_reaction` (`{ emoji: str }`)

**Server → Client (`{ type, timestamp, payload }`):**
- `state_sync` — `{ room, players, you, game_public, game_private }`
- `lobby_updated` — `{ room, players }`
- `countdown_tick` — `{ seconds_remaining: 3 | 2 | 1 }`
- `game_state_updated` — `{ public, private, events }` (always personalized per socket!)
- `timer_sync` — `{ phase, ends_at, remaining_seconds, paused }`
- `player_status_changed` — `{ player_id, connection_status }`
- `host_transferred` — `{ new_host_id, new_host_nickname, reason }`
- `player_kicked` — `{ reason }`
- `room_closed` — `{ reason }`
- `reaction_burst` — `{ player_id, nickname, emoji }`
- `action_ack` — `{ request_id, ok: true }`
- `error` — `{ request_id?, code, message_en, message_bn }`
- `pong`

---

## 11. Security Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Secret word / role leakage** | Strict separation between `serialize_public_state` and `serialize_private_state`. Per-socket broadcast loop ensures a Civilian never receives Spy identity or Spy word over the wire; verified by automated WebSocket privacy tests. |
| **Vote tampering / double voting / late voting** | Per-room `asyncio.Lock`, server-tracked voter map, monotonic server phase deadlines, actor derived solely from authenticated `session_token`, never from client payload. |
| **Host privilege escalation / impersonation** | 256-bit `secrets.token_urlsafe(32)` session token issued per player on join; all `host_*` messages verified against `room.host_id == actor_id`. |
| **XSS / injection in nicknames, hints, custom packs** | Strict Pydantic length/character sanitization + React escaped rendering (zero `dangerouslySetInnerHTML`). |
| **WS spam / memory DoS** | Per-socket token-bucket rate limiting (20 msg/s, 3 reactions/s), 8 KB frame cap, max 20 players/room, automatic idle room expiry (`ROOM_IDLE_TTL_SECONDS`). |
| **Physical shoulder-surfing** | Secret word cards default to locked/blurred privacy shield with tap-or-hold peek and quick hide. |

---

## 12. UI Routes, Localization, & Polish

### Routes
- `/` — Landing Page (Hero: *"Your Adda. Your People. Endless Games."*, Create/Join buttons, Featured & Popular animated game cards, How It Works, 7 Categories, Cultural Modes showcase, Footer)
- `/games` — Full 10-game Filterable Library
- `/games/:slug` — Dedicated detail/rules pages (`/games/guess-the-spy`, `/games/imposter-word`, `/games/truth-or-dare`, `/games/most-likely-to`, `/games/mafia`, `/games/uno`, etc.)
- `/create-room` — Host setup (nickname, avatar, player limit, Private/Public)
- `/join-room` — Room code input (pre-filled via `?code=`), live camera QR scanner (with native-camera URL support), nickname, avatar picker, public rooms browser
- `/room/:roomCode` — Protected router (redirects to active room phase or `/join-room?code=...`)
- `/room/:roomCode/lobby` — Real-time Lobby (room code, QR card, Web Share button, animated player roster, ready status, host game picker & settings, host controls)
- `/room/:roomCode/game` — Active Game Arena (game-specific visual theme + top bar with connection dot, language switcher, mute, rules modal, host quick-control sheet)
- `/room/:roomCode/results` — Confetti Victory & Results Screen (breakdown, history, funny messages, Play Again, Back to Lobby)
- `/how-to-play` — Hosting guide & quick rules for every game
- `/settings` — Theme (Dark/Light), Language (English/বাংলা), Sound/Haptics toggles, and **Custom Pack Studio**

### Polish & Cultural Features
- **Bilingual i18n:** Default English (`en`) with 1-tap header switch to Bangla (`bn`) across every UI label, error message, rule, and game prompt.
- **Audio & Haptics:** Built-in Web Audio API synthesizer for join chime, ready pop, countdown ticks, card peek whoosh, vote click, reveal sting, victory fanfare (zero external MP3 dependencies), with mute toggle + `navigator.vibrate`.
- **PWA:** `manifest.webmanifest`, app icons, and offline-safe shell service worker.

---

## 13. Verification & Test Plan

Automated backend `pytest` suite covering unit + async WebSocket integration tests, plus frontend Vitest + responsive Playwright/browser verification:
1. Two players joining simultaneously (concurrency lock / last-seat protection).
2. Multiple players joining one room & instant lobby sync.
3. Host disconnecting → grace period → automatic host transfer.
4. Player disconnecting mid-game & reconnecting with preserved private word/role.
5. Invalid room code, room not found, room full, game already started, duplicate nickname.
6. Voting twice (rejected) & self-voting (rejected).
7. Voting after deadline / phase transition (rejected).
8. Tied votes → revote → persistent tie resolution (host decision & no-elimination rules).
9. Spy elimination → Spy Last Guess (win steal & civilian win paths).
10. Spy surviving until final threshold → Spy victory.
11. Multiple rooms running simultaneously with zero state cross-talk + strict wire-level secret privacy check.
12. Complete round-trip tests for Imposter Word, Truth or Dare, Most Likely To, and Custom Pack CRUD.
13. Mobile (375px) & desktop UI rendering, theme toggle, Bangla/English toggle, and real multi-tab room flow verification.

---

## 14. Left to the Builder

- Exact Tailwind utility tokens, Framer Motion spring curves, and custom SVG illustrations for each game thumbnail and the 16 player avatars (within the visual identity defined above).
- Exact copy of the 170+ bilingual Bangladeshi word pairs, Truth/Dare prompts, and Most Likely To questions—**with these 5 verbatim Bangla prompts guaranteed in the built-in `most_likely_to` seed packs**:
  1. `কে সবচেয়ে বেশি দেরি করে?` (*Who is always the latest?*)
  2. `কে সবচেয়ে বেশি খাবার খায়?` (*Who eats the most food?*)
  3. `কে সবচেয়ে বেশি নাটক করে?` (*Who is the biggest drama queen/king?*)
  4. `কে পরিবারের সবচেয়ে বড় গোয়েন্দা?` (*Who is the biggest detective/gossip sleuth in the family?*)
  5. `কে সবচেয়ে বেশি মোবাইল ব্যবহার করে?` (*Who uses their phone the most?*)
- Exact Vite proxy configuration for local `/api` and `/ws` forwarding to FastAPI during development.
