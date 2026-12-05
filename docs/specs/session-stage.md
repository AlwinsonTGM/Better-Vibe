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
   menu, project menu), and the SESSION BAR'S OWN COMPOSER (conversation/Composer.tsx
   — the permission Mode picker, the model dropdown, reasoning effort, image
   attach/paste/drag, and send) instead of a hero lookalike — and none of the old
   `⏎ starts a live thread…` hint text.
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
  Preview. On the stage it rides inside `AgentControls` (the session bar's own
  controls row): a pick caches against the stage's pending thread id and applies
  when the first prompt mints and binds it — the draft-config seam, not a
  stage-specific store.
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

## Phase 2 scope (SSH hosts) — landed

- `shared/ipc/hosts.ts`: the host domain (records + `hosts:list/add/remove/probe`
  channels) + `sessionHost` on `startThread`; `shared/ssh-workspace.ts` mints and
  parses the synthetic `ssh://<hostId><remoteDir>` Workspace key (the key IS the
  record — no second column to disagree).
- `main/hosts/host-store.ts`: `hosts.json` in userData, injectable fs/clock/id,
  env + alias validation, add/remove persist-or-roll-back, upsert-by-alias.
- `main/acp/ssh-spawn.ts` + `ssh-fs.ts`: an ssh-backed `SpawnFn` (BatchMode,
  ConnectTimeout=15, `-T`) and the remote `fs/read_text_file` /
  `fs/write_text_file` answerers (base64 both ways, non-UTF-8 refused); remote
  warm-up bound is 120 s (`primaryOpenTimeoutFor`) — measured against the real
  device (a proot/Ubuntu phone answers `initialize` in ~48 s cold).
- **`shellCommand`** (found live): a host whose agent does not live in the alias's
  own shell — the proot/Ubuntu phone — declares a prefix that runs ONE quoted
  command inside the agent's environment (`proot-distro login ubuntu -- bash -c`),
  and EVERYTHING the app runs on that host composes through it: the session line
  (env exports, `cd`, launch), the probe, and the fs answerers. Without it the
  session's `cd '/root'` lands in the outer shell where `/root` does not exist.
- Renderer: the host chip lists hosts (radio) + an inline add-host form (label,
  alias, launch, shell command, env lines, explicit Test connection); an ssh host
  swaps the project chip for a REMOTE-DIR chip; `ssh://` Workspaces show a terminal
  icon in recents; `firstRunState` admits a remote-only install.

## Phase 3 scope (remote control) — landed

- `main/remote-control/`: `node:http` on `0.0.0.0:8321`, bound ONLY while enabled
  (default off). `GET /` serves the single-file mobile page (inlined at build);
  `/status` + `/transcript?threadId=` take Bearer or `?token=`; `/ws` authenticates
  BEFORE the upgrade, seeds a hello, pushes status + teed transcript entries, and
  accepts `{type:'send'}` routed through the app's own `runPromptTurn` (send is
  live v1; a cold remote Workspace refuses with a readable seam note).
- Token: 32 random bytes per install, persisted in `userData/remote-control.json`,
  constant-time compared, never logged.
- Settings: a "Remote control" card — on/off, each LAN + Tailscale URL tagged,
  token with copy, one warning line. Reaches the app over Wi-Fi or the tailnet.

## Out of scope

- Worktree/Cloud hosts (official has them; we don't adopt yet).
- Any file-browsing side panel for remote hosts (chat + agent edits only, v1).
- QR for the remote-control token (a copyable URL + token ships instead).

## The bring-up this wave was verified against

The user's old Android phone runs Termux (sshd on `termux` → 192.168.18.240:8024).
Bring-up, done once by hand: `pkg install proot-distro`, `proot-distro install
ubuntu`, and inside the distribution `pip3 install --break-system-packages
--ignore-installed mistral-vibe` (the `--ignore-installed` is load-bearing — apt's
`packaging` has no RECORD and pip refuses to upgrade it). `vibe`/`vibe-acp` 3.2.1
answer from `/usr/local/bin` inside the distribution; the host record is:

```
label:         Termux
sshAlias:      termux
shellCommand:  proot-distro login ubuntu -- bash -c
```

(the launch stays the default `exec vibe-acp` — it runs INSIDE the shell command).
The device is not yet signed in to a Mistral account; the app's existing
browser-auth surface handles that on first connect (Sign in → URL → open).
