# Does Better-Vibe breach Mistral's terms? — API-usage review

Investigated: 2026-12-02, revised the same day after the allowance change (§2) was found. Sources
fetched live (see §9 for what could **not** be fetched).
Question: does this project's use of Mistral's API/service violate Mistral AI's terms?

**This is a sourced reading of published terms, not legal advice.** Every clause below is
quoted verbatim from the page named beside it. Where Mistral publishes no rule, that is stated
explicitly rather than inferred.

---

## 1. Verdict up front

| Surface | Status | Why |
|---|---|---|
| Local, personal use (you, your account, your machine) | **No published rule broken** | The app never supplies, pools or transfers a key; each user's own `MISTRAL_API_KEY` stays on their machine. §2.2(h) bars *buying/selling/transferring* keys, not using your own. |
| **Distributing the app to others** | **Real exposure — the one clause that matters** | Commercial Terms §2.2(i) names Vibe and bars combining it "with your own products you offer to third-parties including any other software". A downloadable GUI around Vibe sits in that sentence's field of fire. |
| The `console.mistral.ai/api/vibe/whoami` call | **Undocumented endpoint; no named rule found** | Not `api.mistral.ai`, no version segment, not in any doc. Closest clauses are §2.2(d)/(f), which are about reverse engineering and bypassing security — neither of which this is. Still the app's most legally novel behaviour. |
| Reading `MISTRAL_API_KEY` off disk / out of the keychain | **No published rule found, but it is the app's boldest act** | No clause anywhere addresses reading a key from disk. §2.2(h) and Additional Terms §2 cover *transfer* and *confidentiality*, not local read. The key never leaves the machine and never crosses IPC. |
| Name/marks ("Better-Vibe", "Mistral Vibe" in UI) | **Separate from the ToS; no published naming policy exists** | §14.4 is a publicity clause (no use of the other party's marks without written pre-approval). There is **no** Mistral trademark/naming policy anywhere in the Legal Center. This is trademark-law risk, not ToS risk. |
| Model/inference traffic | **Clean** | The app makes no inference call, bundles no model and no Mistral SDK. All model traffic stays inside the `vibe-acp` the user installed. |
| **Which allowance it bills to (from 2026-12-01)** | **The accepted side — but by a carve-out, not by the written rule** | Docs bill "third-party coding tools and harnesses" to the API allowance; the announcement carves out "Mistral harnesses via ACP with third-party tools". This app is the latter (§2). |

The short version: **nothing in the app breaks a written rule when used by the person who owns
the key. What is exposed is *shipping it*, because §2.2(i) is written to stop exactly that, and
because the app makes one call to an endpoint Mistral never documented. Separately, since
2026-12-01 there are two billing pools and this app sits on the favourable side of the split —
but only via an announcement carve-out, not via anything in the terms (§2).**

---

## 2. The 1 December 2026 allowance change

**This section was missing from the first pass.** It is the most material rule for this project
and it lives in the billing docs and an announcement post, not in any legal document — which is
why a terms-only search missed it.

### The rule, as published

> "Usage made through non-Mistral products, such as third-party coding tools and harnesses,
> counts toward the API monthly usage."
> — https://docs.mistral.ai/admin/billing-usage/subscriptions

> "Pro, Education, and Team plans include both Vibe & Studio usage and API usage, as two separate
> monthly allowances. Free mode includes only Vibe & Studio usage … Usage consumes these
> allowances first."
> — same page

**In force since 1 December 2026** — i.e. it applies now (2026-12-02).

### It is a reclassification, not a prohibition

Mistral emailed users of Vibe keys in third-party tools on ~2026-11-24. Full text, as reproduced
verbatim in two independent repos ([HermesAgent-Mistral-Vibe#1](https://github.com/WyliGr/HermesAgent-Mistral-Vibe/issues/1),
[opencode-mistral-vibe#1](https://github.com/thorstenkramm/opencode-mistral-vibe/issues/1)):

> "**What's changing:** Paid Mistral plans include dedicated Vibe usage plus a free API usage
> allowance. Starting with your next billing cycle (December 1, 2026), usage made through
> non-Mistral products, such as third-party coding tools or harnesses, will count towards your
> monthly free API allowance, rather than your Vibe allowance. In addition, the Free plan will no
> longer include any free monthly API usage.
> **What is not changing:**
> • Your total API allowance is unchanged: all paid plans keep the same free monthly API usage;
> • Your dedicated Vibe usage in Mistral products is unaffected."

Nothing there forbids anything. What changes is **which pool pays**, and the pools are not close:
on Pro the Vibe & Studio allowance is ≈$300/month against ≈$25.50/month of API allowance — roughly
12× ([t3code#45673](https://github.com/pingdotgg/t3code/issues/45673), reading the pricing page and
the billing docs). On Free there is now **no** API allowance at all, which is why the community
reads this as "stopped" rather than "re-metered".

### The carve-out that decides this project

The official r/MistralAI announcement (*[Vibe Update] Vibe Allowance Changes*, posted 2026-11-23 by
a moderator carrying the **Official / Mistral Team** flair) is quoted identically by three
independent projects:

> "…usage made through non-Mistral products, such as third-party coding tools or harnesses, will
> count toward your monthly API allowance instead of your Vibe allowance. In addition, the Free
> plan will no longer include any monthly API usage. […] **The use of Mistral harnesses via ACP
> with third-party tools is accepted.**"
> — r/MistralAI, 2026-11-23, quoted in [magpie#7727](https://github.com/yetone/magpie/issues/7727)
> and in the [pi-vibe-acp package docs](https://pi.dev/packages/@juanbenjumea/pi-vibe-acp)

`pi-vibe-acp` states the operational consequence directly:

> "ACP sessions are served by Mistral's own `vibe-acp`, and Mistral has confirmed that they keep
> drawing from the Vibe allowance whichever editor launches them."
> — https://pi.dev/packages/@juanbenjumea/pi-vibe-acp

**Which bucket is Better-Vibe in?** The accepted one, on the evidence:

| | Billed to API allowance (restricted) | Billed to Vibe allowance (accepted) |
|---|---|---|
| Shape | Third-party harness sends the key straight to `api.mistral.ai` | Third-party client drives **Mistral's own `vibe-acp`** over ACP |
| Examples | magpie, Hermes, opencode-mistral-vibe, DSH plugin | pi-vibe-acp, Zed, JetBrains, **Better-Vibe** |
| Better-Vibe | ✗ never sends a key to `api.mistral.ai` | ✓ spawns `vibe-acp`, uses Vibe's own sign-in |

Better-Vibe spawns `vibe-acp` (`main/acp/client.ts:106`), authenticates through Vibe's own browser
flow, and holds no key of its own. Its single Mistral request is `console.mistral.ai/api/vibe/whoami`,
which is account metadata, not metered inference.

**The condition that keeps it there:** the app must never (a) point requests at `api.mistral.ai`
itself, or (b) tag requests as Vibe's own to reach the subscription pool. Verified absent: no
`api_base` override and no `metadata.call_source` anywhere in `apps/`. That matters because
[magpie#7216](https://github.com/yetone/magpie/issues/7216) identified `metadata.call_source` as
exactly the lever that would route a third-party tool through Vibe's budget, and
[magpie#7727](https://github.com/yetone/magpie/issues/7727) explicitly declined to use it —
"that would bill Vibe usage against Mistral's stated rule". **Treat that as a hard boundary for
this repo: no request tagging, ever.**

### Honest caveat about sourcing

The carve-out exists only in the announcement post. It is **not** in the Commercial Terms, **not**
in the Usage Policy, and **not** on the billing docs page — I searched all three. The
linkable, durable text says only that third-party tools count toward API usage. And the
announcement itself could not be retrieved directly (Reddit blocks automated access); it is
evidenced by three independent projects quoting it verbatim and consistently. If this matters
commercially, get it confirmed in writing rather than relying on a Reddit post.

---

## 3. What the app actually does

Audited across `apps/desktop/src`, `apps/web/src`, `scripts/`. Excluding `node_modules`, `out`,
`dist`, `_research`. One outbound Mistral request exists in the whole codebase.

| # | Behaviour | Citation |
|---|---|---|
| 1 | **The only outbound HTTP to a Mistral host:** `GET https://console.mistral.ai/api/vibe/whoami`, `Authorization: Bearer <user key>`, no body, no timeout, no retry, no rate limit | `apps/desktop/src/main/auth/whoami.ts:28,165-167` |
| 2 | Cadence: once per app launch (sidebar chip) + once per Settings open, no cache | `renderer/src/auth/use-account-plan.ts:8-23`; mounts at `shell/Shell.tsx:410` |
| 3 | Key resolved env → `~/.vibe/.env` → macOS keychain (`ai.mistral.vibe`, then `vibe`) | `whoami.ts:105-151` |
| 4 | Key is **never persisted, never logged, never sent over IPC** — only `{planType, planName}` crosses the bridge | `whoami.ts:154-190`; `shared/ipc/auth.ts:103-116`; `main/index.ts:1274-1290` |
| 5 | Agent driven over ACP stdio; the app reimplements **no** agent capability — no model call, no tool execution | `main/acp/client.ts:106-110,170-214`; no `api.mistral.ai` reference exists in the repo |
| 6 | Sign-in delegates to Vibe: opens Vibe's `signInUrl` in the OS browser | `main/index.ts:176`; captured URL `docs/acp-capture.md:250` |
| 7 | Uses underscore-prefixed private ACP extensions (`_auth/status`, `_auth/signOut`) | `main/workspace-agent.ts:432,441,456,493,515-516`; ADR-0003 calls these "unstable surface" |
| 8 | Mirrors upstream Python internals: keyring service names, dotenv format, auth precedence, whoami response shape | `whoami.ts:16-31,35-86` (cites `keyring.py`, `auth_state.py`, `http_whoami_gateway.py`) |
| 9 | No telemetry, no analytics, no crash SDK anywhere | grep for `telemetry|analytics|sentry|posthog|…` matched only CSS/GLSL comments |
| 10 | Other network calls are **not** to Mistral: PyPI version check, GitHub Releases self-update every 4 h | `main/vibe-update.ts:8`; `main/app-update.ts:94`; `electron-builder.yml:44-51` |
| 11 | "Mistral Vibe" appears in the UI as a **descriptive** product reference, e.g. `Mistral Vibe · Pro`, "Not signed in to Mistral Vibe" | `shell/Shell.tsx:425`; `auth/SignInPanel.tsx:135`; `settings/SettingsView.tsx:152` |
| 12 | Marketing page h1 is `Mistral Vibe`, with `Not affiliated with Mistral AI.` in the footer | `apps/web/src/pages/index.astro:90,562` |
| 13 | Product name is `Better-Vibe` / `com.bettervibe.desktop` — "Mistral" is not in it | `electron-builder.yml:8-9` |
| 14 | GPL-3.0 app; **no Mistral code vendored or copied**; the CLI is discovered on `PATH`, never bundled | `LICENSE`; `THIRD_PARTY_NOTICES.md:3-14`; no `mistral-vibe` dependency |

Three things this codebase deserves credit for, because they are the mitigations that matter:
the key is not stored, not logged, and does not cross to the renderer; the app is not a proxy or
a key-pooling service; and the agent loop is entirely Vibe's.

---

## 4. The clause that decides it

**Commercial Terms of Service**, https://legal.mistral.ai/terms/commercial-terms-of-service,
"Effective: September 25, 2026". This is the document that governs API use — there is **no
separate API Terms**. The consumer terms carve the API out entirely:

> "These Terms of Service … govern your personal use as an EEA consumer of Vibe and the other
> websites, products, software, services, and technologies we offer, but excluding Mistral AI
> Studio and access to any of our APIs, which are limited to business customers"
> — https://legal.mistral.ai/terms/eu-consumers-terms-of-service

§2.2 opens: *"Customer will not, and will not permit any other person (including any End User)
to:"* and then:

> "(i) integrate or combine Vibe with your own products you offer to third-parties including any
> other software, hardware, or other technology, nor grant any third party access to the Mistral
> AI Products without our prior written authorization or except as provided under these Terms."
> — Commercial Terms §2.2(i)

That names **Vibe** by name. It does not say "resell the API" — that is a different clause. It
says *do not combine Vibe with software you offer to third parties without written
authorisation.* A published desktop client for Vibe is, on the plain text, in scope.

Two honest qualifications:

- The sentence is **grammatically irregular as published** ("integrate … nor grant"). Its exact
  reach is genuinely unclear on the face of the document; I am not resolving that ambiguity.
- It is scoped to what *Customer* offers **to third parties**. Running the app yourself is not
  "offering to third parties". Publishing a download is.

Supporting text that widens the same net:

> "Customer is solely responsible for any activities conducted … in connection with a Customer
> Offering." / "'End User' means anyone who accesses the Mistral AI Products through or under a
> Customer Account … or in connection with a Customer Offering."
> — Commercial Terms §1.4

> "Customer will maintain and enforce restrictions substantially equivalent to those included in
> this Section 2.2 (Use Restrictions) with its End Users."
> — Commercial Terms §2.2, closing sentence

The counterweight, and it is a real one:

> "2.1. Customer Usage. Subject to Customer's compliance with these Terms, Mistral AI grants
> Customer a limited, non-exclusive, non-transferrable …, non-sublicensable (except to its End
> Users) license to access and use the Mistral AI Products."
> — Commercial Terms §2.1

"non-sublicensable **(except to its End Users)**" shows Mistral contemplates downstream
distribution. Whether a third-party GUI is an "End User" arrangement or the §2.2(i) prohibition
is the unresolved question, and no published document answers it.

---

## 5. Clause-by-clause, against what the app does

| Mistral clause | Quote (truncated) | Does Better-Vibe trip it? |
|---|---|---|
| Com. §2.2(i) integration | "integrate or combine Vibe with your own products you offer to third-parties" | **Yes, on distribution.** The live wire. Personal use is outside "offer to third parties". |
| Com. §2.2(h) keys | "buy, sell, or transfer API keys or any type of Mistral AI account from, to, or with a third party" | **No.** Each user's own key, on their own machine, never relayed. There is no key in the app. |
| Add. Terms §2 credentials | "all account credentials remain confidential at all times" | **No.** Key never persisted, logged, or IPC'd. Structurally safe, and no account sharing. |
| Com. §2.2(d)/(e) reverse engineering | "attempt to reverse engineer, decompile, or otherwise attempt to discover the source code or underlying components … of the Mistral AI Products" | **Not on this evidence.** Reading a key from documented locations and calling one endpoint mirrors what Vibe itself does; no decompilation, no code copied (`whoami.ts` cites upstream files in comments only). |
| Com. §2.2(f) security | "circumventing, or bypassing security or moderation mechanisms" | **No.** No auth bypass, no filter circumvention, no vulnerability probing. |
| Com. §2.2(g) extraction | "use any method to extract any content … other than as permitted through the Mistral AI Products" | **No.** One metadata GET per launch scrapes nothing. |
| Com. §2.3 beta | "Customer will not distribute … Beta Products to any third party" | **Only if** the Vibe tier in use is designated beta. Not determinable from this repo. |
| Com. §14.4 publicity | "Neither Party may use the other Party's name, logos, or marks without the other Party's written pre-approval … including on websites" | **Borderline.** Descriptive references to the product you interoperate with are normally nominative fair use, and the app carries a "Not affiliated with Mistral AI." disclaimer. But the clause is broad, and it is not a fair-use carve-out. |
| Com. §14.5 no partnership | "There is no relationship of partnership, joint venture, employment, franchise, or agency" | **Borderline marketing risk.** "built for the Mistral Vibe subscription you already use" (`index.astro:528`) is a compatibility claim, not an affiliation claim — but it is the kind of line to keep free of endorsement framing. |
| Usage Policy, Security Violations | "You shall not try to circumvent security protections and AI safety filters." | **No.** |
| Usage Policy, scope | "applies to … Vibe and Mistral AI Studio"; "does not apply to … our open-source AI models and products" | The app's users are in scope as users of Vibe. Nothing in the policy restricts clients, wrappers or GUIs — it is silent on all of it. |
| Privacy Policy, Vibe retention | "we keep your Input and Output until you delete your account or until you delete the conversation" | **N/A / user's own setting.** Not the app's exposure — but worth telling users in the README, since the app makes threads feel local. |

---

## 6. Where the real exposure is, ranked

1. **Billing-pool drift on the allowance split (§2).** Not a ToS breach, but the shape that costs
   users money: the moment anything in this app (or its config) sends a request to `api.mistral.ai`
   or tags it as Vibe's own, usage drops from a ≈$300/month pool to a ≈$25.50/month one — and on
   Free, to nothing. The carve-out that protects the app is an announcement sentence, not
   documentation, so it is the softest thing the project stands on. Keep `vibe-acp` as the only
   path to models, and keep `metadata.call_source` out of the codebase permanently.

2. **§2.2(i) on distribution.** Not the endpoint, not the key. Shipping a client that wraps Vibe
   is the behaviour the clause was drafted against, and it names Vibe explicitly. If the project
   ever wants certainty, the named mechanism is right there in the text: *"prior written
   authorization"* — an email suffices for the §14.4 marks question, so asking is cheap and
   concrete.
3. **The `whoami` call.** Undocumented, unversioned, `/api/vibe/…`. The repo itself flags it
   (`docs/adr/0003-auth-delegated-to-vibe.md:55-56` calls it "unversioned console surface"). No
   clause forbids undocumented endpoints as a category — but this is the app talking to a-private-
   by-omission surface with a user's bearer token, and it is the first thing that would break.
4. **Trademark framing, not ToS.** `Mistral Vibe` as the marketing page's `<h1>`, a `Mistral Vibe`
   account chip in the app, palette comments claiming to mirror "the live mistral.ai dark
   palette" (`styles.css:89`). All defensible as description; all of it leans on a disclaimer
   that currently appears **only in the web footer** — not in the README, not in the app.
5. **Reading the key out of another vendor's credential store.** No clause speaks to it, and it
   is done as carefully as it can be done (read-only, transient, never logged, never IPC'd). But
   it contradicts the repo's own headline — `README.md:9-10` says the app "never stores
   credentials" — and only survives because ADR-0003 was amended. **That doc/code drift is a real
   accuracy bug** regardless of what Mistral thinks, because the honest sentence is "reads the
   key but never stores or transmits it".
6. **Binding to private surfaces.** Underscore-prefixed ACP methods, mirrored Python internals,
   copied keyring service names. This is not a legal risk; it is a durability risk that makes the
   app depend on undocumented behaviour, which is the same category of act as item 3.

**What is genuinely clean:** no inference traffic, no bundled model, no key storage, no key
transmission, no telemetry, no analytics, no scraping, no rate-limit evasion, no Mistral code
copied, Apache-2.0 CLI used as an external binary, GPL-3.0 client whose licence Mistral's terms
never mention.

---

## 7. Cheap things that reduce exposure

Ordered by risk removed per unit of effort. None of these is a legal opinion, and none removes
the §2.2(i) question.

1. **Fix the README claim.** `README.md:9-10` "never stores credentials" → "reads the key Vibe
   stored, uses it for one request, never stores, logs or transmits it." The code is already
   careful; the sentence is just wrong, and it is the sentence a lawyer would read first.
2. **Put the disclaimer where the name is.** "Not affiliated with Mistral AI." exists at
   `index.astro:562` only. Add it to `README.md`, to the app's About/Settings, and to
   `electron-builder.yml`'s description. Costs nothing.
3. **Email Mistral for the §2.2(i) authorisation.** The clause names the mechanism. Ask whether
   an open-source desktop client for Vibe on a user's own key is permitted; keep the reply. This
   is the only step that converts "probably fine" into "answered".
4. **Take `Mistral Vibe` out of the `<h1>`.** Make the headline the product's own value and let
   "for Mistral Vibe" sit beneath it as description. Cheapest trademark posture improvement.
5. **Make the `whoami` call optional or lazy.** It is decoration — a plan badge. Gating it behind
   a Settings tap, or dropping it, removes the app's only call to an undocumented endpoint at the
   cost of a label. Also add a timeout; it currently has none (`whoami.ts:165-167`).
6. **Redact agent stderr before it reaches the renderer.** `acp/client.ts:115` →
   `workspace-agent.ts:242` re-emits raw `vibe-acp` stderr into the conversation stream with no
   filter. Not a ToS issue, but if upstream ever prints a key fragment, the app displays it. A
   `sk-[A-Za-z0-9]{20,}` scrub is five lines.
7. **Don't claim the free tier's plan badge.** `plan-label.ts:22-23` hardcodes "Mistral Code
   Free"/"Enterprise" strings; that is where a naming dispute would look least like fair use.
8. **Say which allowance it spends.** Not a compliance fix — a user-protection one. Since
   2026-12-01 users cannot tell from inside this app that keeping `vibe-acp` as the only model path
   is what keeps their usage on the Vibe allowance rather than the 12× smaller API pool. One line
   in the README prevents a user "optimising" by pasting a key into a direct-API setting.

---

## 8. What Mistral does not publish (verified negatives)

Stated plainly so nothing here is mistaken for an inferred answer. All thirteen Legal Center
documents were enumerated and read; the Vibe repo's full 8,453-file tree was searched.

1. **No trademark or naming policy.** No document covers marks; `/brand/` asserts ownership
   ("Our name, trademarks, logos … are the property of Mistral. Please use them responsibly")
   without prescribing naming. `/trademark`, `/press`, `/brand-guidelines` all 404. **The brand-kit
   ZIP returned HTTP 403 and could not be read — a naming rule could live inside it.**
2. **No rule on putting "Mistral" in a third-party product name.** Not prohibited, not permitted,
   not conditioned.
3. **No separate API Terms, no developer agreement, no API AUP.**
4. **No EULA for the Vibe CLI.** Apache-2.0 only; no `NOTICE`, no `TERMS.md` anywhere in the repo.
5. **No clause on reading an API key from disk.** Docs *describe* the env → `.env` → keyring
   order; no term speaks to a client doing the same.
6. **No clause on proxying or on third-party clients as a category.**
7. **No anti-scraping clause by name.**
8. **No rate-limit clause in the Commercial Terms** — only in the consumer terms, the Admin docs,
   and the pricing page.
9. **No clause about GPL or open-source clients calling the service** — anywhere.
10. **No free-tier-vs-paid contractual distinction** — only a pricing-page FAQ.

The asymmetry worth naming: **Apache-2.0 gives broad freedom over the CLI's source, and nothing
in it restricts building a fork. The Commercial Terms restrict the service, and §2.2(i) restricts
combining Vibe with what you offer third parties. The two instruments never reference each
other, and no published Mistral document reconciles them.**

---

## 9. Sources

| Document | URL | Effective |
|---|---|---|
| Commercial Terms of Service **(governs API)** | https://legal.mistral.ai/terms/commercial-terms-of-service | 2026-09-25 |
| Additional Product Terms | https://legal.mistral.ai/terms/additional-terms | 2026-09-25 |
| Usage Policy | https://legal.mistral.ai/terms/usage-policy | 2026-06-11 |
| EEA Consumer Terms | https://legal.mistral.ai/terms/eu-consumers-terms-of-service | 2026-10-08 |
| ROW Consumer Terms | https://legal.mistral.ai/terms/row-consumer-terms | 2026-10-12 |
| Privacy Policy | https://legal.mistral.ai/terms/privacy-policy | 2026-09-03 |
| Data Processing Addendum | https://legal.mistral.ai/terms/data-processing-addendum | 2026-07-27 |
| License Notice | https://legal.mistral.ai/terms/license-notice | 2025-11-28 |
| Partner-Served Deployment Terms | https://legal.mistral.ai/terms/partner-served-deployment-terms | 2026-05-28 |
| Brand assets (no naming policy) | https://mistral.ai/brand/ | none shown |
| Vibe CLI licence (Apache-2.0) | https://github.com/mistralai/mistral-vibe/blob/main/LICENSE | 2025 |
| Vibe CLI key docs (not a term) | https://docs.mistral.ai/vibe/code/cli/api-keys-profiles | none |

**The allowance split (§2)** — none of these is a legal instrument; the split is enforced in
billing, not in contract:

| Source | URL | Date |
|---|---|---|
| Subscriptions / allowances (primary) | https://docs.mistral.ai/admin/billing-usage/subscriptions | n/a |
| Announcement post (carve-out source) | https://www.reddit.com/r/MistralAI/comments/1y3nr3a/ — **blocked to fetchers; quoted via three repos** | 2026-11-23 |
| Email text, reproduced | https://github.com/WyliGr/HermesAgent-Mistral-Vibe/issues/1 | 2026-11-24 |
| ACP carve-out, quoted + operational reading | https://github.com/yetone/magpie/issues/7727 · https://pi.dev/packages/@juanbenjumea/pi-vibe-acp | 2026-11-25 |
| Pool sizes (≈$300 vs ≈$25.50 on Pro) | https://github.com/pingdotgg/t3code/issues/45673 | 2026-11-29 |

**Caveat on retrieval:** `mistral.ai/terms` redirects; the authoritative host is
`legal.mistral.ai`, which returns 403 to generic fetchers and needs a direct request for
server-rendered HTML. Prior-version Commercial Terms PDFs are linked from the page's "Versions"
control and were not fetched. The brand-kit ZIP could not be retrieved (403).

**Not legal advice.** If the project ships publicly and wants certainty, the concrete next step
is the one §2.2(i) itself names: ask Mistral for written authorisation and keep the answer.
