# The session stage — new-session screen, session hosts, remote control

Status: **phases 1–3 landed (session stage + New chat route + ACP preload; SSH
session hosts incl. the Termux proot device; remote-control server + settings
card)** · Branch: `feature/prism-v2`
Evidence base: the official Vibe Desktop 1.8.0 install (`le-chat-desktop`), extracted and
read (shipped i18n tables + `docs/`), plus REA CLI analysis of the extracted tree —
see "Adopted from the official app" below.

## What this wave adds

1. **The new-session screen** — the first-open / "New chat" surface, rebuilt onto the
   official Vibe Desktop's home pattern: the greeting line *"{Evening}, let's start a
   [local session] in [Project] ×"* where both chips are live controls (session-host
   menu, project menu), a composer whose bottom row carries the project chip, the model
   dropdown, and send — and none of the old `⏎ starts a live thread…` hint text.
2. **New chat leads here** — the sidebar's New chat (and the chrome bar's) routes to the
   new-session screen instead of minting a draft Thread. A Thread is only minted when
   the first prompt is sent (the existing first-prompt seam), so clicking New chat
   twice leaves exactly zero threads behind.
3. **ACP preload** — the default Workspace's agent is spawned + handshaked at app
   start (and at new-session screen entry), not on first send. The screen shows a quiet
   "Starting agent…" state until warm; by the time the user types, the session is live.
4. **SSH session hosts** (phase 2) — the session-host chip gains configured SSH hosts
   (e.g. the user's Termux box, `ssh termux`). A host + remote dir is a Workspace: the
   agent spawns over `ssh <host> 'cd <dir> && exec vibe-acp'`, riding the same ACP
   stdio transport (the injectable `SpawnFn` seam), with `fs/read_text_file` /
   `fs/write_text_file` answered on the remote side via ssh exec.
5. **Remote control** (phase 3) — a token-authed HTTP/WebSocket endpoint in main serves
   a phone-shaped web page (session list, live transcripts, send) reachable over LAN
   and Tailscale, so the phone can check on / drive sessions when away from the desk.

## Adopted from the official app (evidence: extracted i18n + docs)

- Greeting: `session_greetings.*.start` — *"Evening, let's start a <placement>session
  </placement> in <project></project>"*; the placement chip renders the host
  ("local session" / "cloud session" / "worktree session"), the project chip carries
  its own ×.
- Host selector: `host_selector` — aria "Select session host"; official hosts are
  Local / Worktree / Cloud. SSH is **ours** — the official app has no SSH host yet
  (confirmed against its 1.8.0 backlog and docs; no `ssh` surface anywhere in the
  shipped strings).
- Project selector: `select_project` — "Select project"; clearing the chip surfaces
  `required_to_start_session` ("Select or create a project to start a session.").
- Model selector: `model_selector` — aria "Select model", grouped Default / Models /
  Preview. We reuse our existing `ModelDropdown` against the Workspace's pick store.
- The official composer shows **no** hint line under the card. Ours is deleted.
- Official 1.8.0 features NOT yet adopted (candidate follow-ups): scheduled loops,
  the unified New tab panel (`Cmd/Ctrl+T`), session forking, the files-panel audio
  player, "Paste in terminal".

## Phase 1 scope (this change)

- `nav-reducer`: new `'new-session'` view + `open-new-session` action (view-swapping
  contract like settings/skills: preserves Workspace selection, drops the Thread
  selection, referential no-op when already there).
- `App`: `startNewChat` routes to the view; an `ensureWorkspaceConnected` helper backs
  both the New chat click and a mount-time preload of the default Workspace.
- `shell/new-session/NewSessionScreen.tsx`: the screen (greeting headline with host +
  project chips, composer, model dropdown, agent-warming state). `EmptyState`'s idle
  branch delegates here; its needs-install / no-workspaces branches are unchanged.
- `hero-headline` is folded into the new screen's greeting line (greeting + chips).

## Phase 2 scope (SSH hosts)

- `shared/ipc`: host CRUD (`hosts:list/add/remove`), host probe (`ssh <host> …`), and a
  `sessionHost` field on `startThread` — a Workspace opened on a host keys as
  `ssh://<hostId>/<remoteDir>`.
- `main/acp/ssh-spawn.ts`: an ssh-backed `SpawnFn` + remote `fs` read/write answerers
  (base64-over-exec), remote `--version` probe for the host's setup panel.
- Renderer: host menu entries in the session-host chip + a host setup card (the exact
  Termux commands: `pkg install python`, `pip install mistral-vibe`, `vibe` to sign in).

## Phase 3 scope (remote control)

- `main/remote-control/`: HTTP + WebSocket server bound to all interfaces with a
  per-install random token (QR in Settings), serving a static mobile page.
- v1 surface: session list + status, live transcript stream, send-a-turn.

## Out of scope

- Worktree/Cloud hosts (official has them; we don't adopt yet).
- Any file-browsing side panel for remote hosts (chat + agent edits only, v1).
