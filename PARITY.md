# Parity with Kith ATS

This app starts as Kith ATS's own screens, composed from the same parts (Recruit UI and
`@epicbagel/saas-kit`). This file is the list: one row per Kith ATS screen and major feature,
and where it stands here. Keep it true: change a row's status in the commit that changes the app.

**Status**

- **Matched**: here, built from the same components as the product.
- **Not allowed**: Kith ATS refuses an app signed in with Kith the operation (named, with the rule
  from `packages/api/src/graph/hosted-app.ts` in the Recruit repo).
- **Not a workspace feature**: general SaaS chrome, staff-only, or part of running Kith ATS itself.
- **Needs lifting**: the piece exists only inside the Kith ATS app (file named). It is not imitated
  here. Once it is in Recruit UI or the kit, both the product and this app use it.

"Product" paths are under `apps/web/src/` in the Recruit repo.

## Frame

| Kith ATS | Product | Status | Here |
|---|---|---|---|
| Sidebar: Recruitment (Jobs, Placements, Rolodex, Clients) | `components/Layout.tsx` | Matched (Clients for an agency with the `clients` module) | `src/App.tsx` (`SCREENS`) |
| Sidebar: Tools (Calls with its count, Rules, Integrations, Your ATS) | `components/Layout.tsx` | Matched for Calls and Rules. Integrations, Your ATS: not a workspace feature (connections and the builder live in Kith ATS) | "Build with Claude Code" is this app's own Tools entry |
| Workspace switcher, user menu, theme switcher, Help, Docs | `components/WorkspaceSidebar.tsx` | Not a workspace feature: general SaaS chrome. One app is one workspace; the colour is `brand.colour` in `kith.config.json` | Sign out only |
| Impersonation banner, locked-feature gates, onboarding modal, deep-link recovery | `components/Layout.tsx` | Not a workspace feature: staff and Kith ATS's own onboarding | |
| Live refresh when a teammate changes something | `RealtimeBridge.tsx` | Not allowed: `createRealtimeToken` (CREDENTIALS). Screens read again on focus or after a change | |
| Call actions banner, team actions strip | `components/CallActionsBanner.tsx`, `TeamActionsStrip.tsx` | Needs lifting (see Jobs) | |
| Updates inbox (`/updates`) | `pages/Updates.tsx` | Not a workspace feature: Kith staff write the updates (`createClientUpdate` is STAFF) | |

## Jobs (`/`, `/jobs/:id/*`)

| Kith ATS | Product | Status | Here |
|---|---|---|---|
| Jobs list: cards, search, New job (title, client, location, description) | `pages/Dashboard.tsx` | Matched | `src/pages/Jobs.tsx` |
| Jobs list: Open / Closed / Archived / All with counts, Status and Client filters, newest first, a Kith brief's draft listed as open and tagged "Synced from Kith" | `pages/Dashboard.tsx` | Matched | `src/pages/Jobs.tsx` |
| New job by dropping the brief's documents | `pages/Dashboard.tsx`, `packages/shared-ui/src/job-spec-upload.tsx` | Matched inside the New job form (a dropzone under its fields). The product's own upload card and first-run hero (`JobSpecUpload`) need lifting | `src/pages/Jobs.tsx` |
| Strips over the jobs list: latest calls (add to rolodex, add to job, dismiss), team call actions, worth revisiting | `components/CallActionsBanner.tsx`, `TeamActionsStrip.tsx` | Needs lifting: both are app-local. `callActions`, `completeCallAction` and `dismissCallAction` are allowed | |
| Import briefs from Kith Sourcing | `components/KithBriefImportDialog.tsx` | Not allowed: `importKithSearches` (INTEGRATIONS) | |
| Start a search in Kith from Jobs: drop a brief (drop zone, sending, sent, then the search in Kith); "Need people for a role?" until connected | `pages/Dashboard.tsx`, `components/SourcingStart.tsx` | Matched. The drop zone hands the brief to Kith through `startKithSearchFromBrief`; if that fails, the plain link to Kith. Jobs refresh on return. "Email a brief" is not offered (Kith has no inbound address yet). | `src/KithSourcing.tsx`, `src/pages/Jobs.tsx` |
| Connect Kith Sourcing; send a job that already exists to Kith; a job's search status and "View in Kith Sourcing" | `components/KithSourcingPrompt.tsx`, `pages/JobDetail/KithSearchStrip.tsx` | Matched | `src/KithSourcing.tsx` |
| Job header: client logo and badge, location | `pages/JobDetail/JobHeader.tsx` | Matched | `src/pages/Job.tsx` |
| Job header: rename, archive, view client, set or change the client | `JobHeader.tsx`, `JobClientPicker.tsx` | Matched, as dialogs from the Actions menu. Renaming by pressing the title (`EditableText`) and the search-or-create client popover (`JobClientPicker.tsx`) need lifting | `src/pages/job/JobActions.tsx` |
| Job brief card: the role, pay, location, and must-haves, nice-to-haves and red flags changed in place | `pages/JobDetail/JobBrief.tsx` | Matched | `src/pages/job/JobBrief.tsx` |
| Job brief: earlier versions and what each changed | `pages/JobDetail/JobBrief.tsx` | Matched | `src/pages/job/BriefVersions.tsx` |
| Source tab (the review feed): cards, Yes/No with reasons, grade chips, filters, wave filter | `pages/JobDetail/SourceTab.tsx`, `components/JobCandidateCard.tsx` | Matched | `src/pages/job/ReviewTab.tsx`, `src/people/ReviewCard.tsx` |
| Review feed: wave summary | `SourceTab.tsx` | Matched with a stand-in (a kit `Callout`); the product's own block needs lifting | `ReviewTab.tsx` |
| Review feed: tick several and rule out at once; Owner filter | `components/review-queue/` | Matched | `src/pages/job/ReviewTab.tsx`, `job/filters.ts` |
| Review feed: voice review assistant | `pages/JobDetail/CandidateReviewAssistant.tsx` | Not allowed: `startCandidateReviewSession` (VOICE_SESSIONS) | |
| Screen tab: next step, contacted via, rule out, withdrew, filters | `pages/JobDetail/ScreenTab.tsx` | Matched | `src/pages/job/ScreenTab.tsx` |
| Screen tab: follow-up date | none: the product's job screen has no such control (`updateJobCandidateFollowUp` is allowed) | Nothing to match on the job. "Set next step" on To contact saves it | `src/pages/toContact/` |
| Board tab | `pages/JobDetail/BoardTab.tsx` | Matched | `src/pages/job/BoardTab.tsx` |
| Add to other project, keeping or removing them from this one | `pages/JobDetail/TransferProjectDialog.tsx` | Matched with a stand-in (`src/people/TransferDialog.tsx`); the dialog needs lifting | |
| From calls tab: people a call suggests for the job, add to role, dismiss, restore | `pages/JobDetail/CallSuggestionsTab.tsx` | Matched | `src/pages/job/FromCallsTab.tsx` |
| Present tab: share one candidate's profile; the profiles shared, with views and the client's answer; open, copy, pause, resume, archive | `pages/JobDetail/PresentTab.tsx` | Matched (an agency with the `clients` module) | `src/pages/job/PresentTab.tsx` |
| Placements tab | `pages/JobDetail/PlacementTab.tsx` | Matched | `src/pages/Job.tsx`, `placements/PlacementsList.tsx` |
| Documents tab: list, kind, upload, download, delete | `components/JobDocumentsTab.tsx` | Matched | `src/pages/job/DocumentsTab.tsx`, `server.mjs` (`POST /api/upload`) |
| Documents tab: preview a PDF in the page | `components/JobDocumentsTab.tsx` | Not allowed here: the page rules let a page show nothing from another address, and this app has no route that reads a file back. Download opens it | |
| Live shortlist (one link to everyone at the later stages): make it, copy, preview, blind profiles, pause, resume, replace the link | `pages/JobDetail/JobPortalCard.tsx` | Matched | `job/PresentTab.tsx` |
| Live shortlist options: which stages, the hiring team shown, "Copy email" | `pages/JobDetail/JobPortalCard.tsx` | Needs lifting: the options panel is app-local (`configureJobPortal` takes `stages` and the team) | |
| Agent tab (the sourcing agent's conversation) | `pages/JobDetail/AgentTab.tsx` | Needs lifting: the conversation is drawn by app-local parts (`SourcingConversationMessage`). `sendJobAgentMessage` is allowed; running an agent is not (`runAgent`, AGENTS_AND_BILLING) | |
| Audit tab: every decision, stage move and note on the job, by day, with All / Decisions / Notes / System | `components/JobAuditTab.tsx` | Matched with `CandidateActivityTimeline`; the product's own feed needs lifting | `src/pages/Job.tsx`, `src/people/person/AuditTab.tsx` |
| Example candidates (people the brief should find more like) | `components/ExampleCandidates.tsx` | Needs lifting: the picker is app-local (`setJobExampleCandidates` is allowed) | |

## A person

| Kith ATS | Product | Status | Here |
|---|---|---|---|
| Header, favourite, LinkedIn, archive, tabs | `components/CandidateDetail.tsx` | Matched | `src/people/PersonDialog.tsx` |
| Availability | `components/candidate-detail/OpenToWorkButton.tsx` | Matched with a stand-in (a button and a select); needs lifting | `PersonDialog.tsx` |
| Detail tab: why sourced, decision and grade, notes, tags, jobs, add to job, summaries | `components/candidate-detail/` | Matched | `src/people/person/DetailTab.tsx` |
| Career tab: history, documents (list and delete), facts | `components/candidate-detail/` | Matched | `person/CareerTab.tsx` |
| Documents: upload, read again, delete; open the CV | `components/CandidateDocuments.tsx` | Matched | `person/CareerTab.tsx` |
| Documents: open one that is not the CV | `components/CandidateDocuments.tsx` | Not allowed: the only link is a REST route (`downloadPath`) an app signed in with Kith cannot reach. The product has no button for it either | |
| Contact tab: details, outreach log | `components/candidate-detail/` | Matched | `person/ContactTab.tsx` |
| Contact tab: set the owner and who knows them | `components/CandidateOwnership.tsx` | Needs lifting (read-only here); `assignCandidate`, `addCandidateRelationship` are allowed | `person/ContactTab.tsx` |
| Suggested roles tab: roles raised from their calls, add to a role | `components/candidate-detail/` | Matched | `src/people/person/RolesTab.tsx` |
| Signals tab: every signal about them, act, snooze, dismiss | `components/candidate-detail/` | Matched | `person/SignalsTab.tsx` |
| Outreach tab: draft a message per channel, copy it, set the job's style for the channel | `components/candidate-detail/CandidateOutreachSection.tsx` | Matched | `person/OutreachTab.tsx` |
| Outreach tab: drafts an agent stored (approve, mark sent, dismiss, copy) | `components/OutreachDraftsPanel.tsx` | Matched: shown when there are any. The drafter itself is an agent, which this app cannot run (`runAgent`, AGENTS_AND_BILLING) | `person/OutreachTab.tsx` |
| Calls tab: their calls, who was there, the transcript, check against open jobs, unlink | `components/candidate-detail/CandidateCallCard.tsx` | Matched | `person/CallsTab.tsx` |
| Audit tab: stage moves, decisions, notes and agent runs on every job, by day, with All / Decisions / Notes / System | `packages/shared-ui/src/audit-feed.tsx` | Matched with Recruit UI's `CandidateActivityTimeline`; the product's own feed (teammate filter, search, status pills) needs lifting | `person/AuditTab.tsx` |
| Share a profile with a client (a button in the header): named or blind, a written note, the link | `components/ShareProfileDialog.tsx` | Matched (an agency with the `clients` module) | `src/people/ShareDialog.tsx` |
| Share a profile: a recorded voice note | `components/PresentationVoiceRecorder.tsx` | Not allowed: its transcript is `POST /api/voice/transcribe`, a route an app signed in with Kith cannot reach | |
| The dock at the foot: Yes and No until decided, then the stage | `components/CandidateDetail.tsx` | Matched | `PersonDialog.tsx` |
| Voice notes | `components/VoiceCapture.tsx` | Not allowed: `startDictationSession` (CREDENTIALS) | |
| Enrich a profile | `candidate-write-graph.ts` | Not allowed: `enrichCandidate` (PAID_OR_BULK_WORK) | |
| Dates with the exact time in a pop-up | Recruit UI `RelativeDate` | Matched | `src/When.tsx` |
| A company's logo found from its website | Recruit UI `CompanyLogo` | Matched when enabled. Set `companyLogoLookup` to `true` to send the recorded domain to logo providers. The default shows a stored logo or the company initial. | `src/CompanyLogo.tsx` |

## Rolodex (`/candidates`)

| Kith ATS | Product | Status | Here |
|---|---|---|---|
| Everyone in the workspace as cards: cover, who and where, favourite, LinkedIn, availability, rating, pipeline, last call, recruiter note | `pages/Candidates.tsx`, `components/RolodexCandidateCard.tsx` | Matched | `src/pages/rolodex/` |
| Search by name, title or company | `pages/rolodex-graph.ts` | Matched | `rolodex/data.ts` |
| Filters: availability, favourites, verified email, LinkedIn, unassigned, location (five), title, has email, notes, call transcripts, owner, known by | `pages/Candidates.tsx` | Matched | `rolodex/filters.ts` |
| One or two cards a row, remembered | `components/CandidateCardViewToggle.tsx` | Matched | `CandidateCardList` |
| Signal chips (Everyone, Has signals, Job moves, …) and a card's signal with act, snooze, dismiss | `components/RolodexSignals.tsx` | Matched | `rolodex/signals.ts` |
| Suggested roles on a card | `components/useRolodexJobRecommendations.ts` | Matched (it opens the person) | `rolodex/RolodexCard.tsx` |
| Open a person; a link to one (`?candidate=`) | `pages/Candidates.tsx` | Matched | `rolodex/Rolodex.tsx` |
| New contact from a description | `components/CreateContactDialog.tsx` | Matched | `rolodex/AddContactDialog.tsx` |
| New contact from a CV | `components/CreateContactDialog.tsx` | Matched | `rolodex/AddContactDialog.tsx` |
| First-run blank slate | `components/MajorFeatureEmptyStates.tsx` | Matched, without the preview picture (app-local `RolodexPreview`: needs lifting) | `rolodex/Rolodex.tsx` |
| Ask in plain words ("senior engineers in London") | `components/RolodexSearchControls.tsx` | Needs lifting: `SmartSearch` is in Kith's private kit and not in `@epicbagel/saas-kit` 1.53.0. `searchCandidates` is allowed | |
| Dictate a search or a new contact | `components/VoiceCapture.tsx` | Not allowed: `startDictationSession` (CREDENTIALS) | |
| Add from LinkedIn (the browser extension) | `pages/ExtensionConnect.tsx` | Not allowed: `syncLinkedinProfile` (FIRST_PARTY_CLIENTS) | |
| "Connections from update" | `components/client-updates-graph.ts` | Not a workspace feature: follows a Kith staff update | |

## Clients, Placements, Calls, Rules

| Kith ATS | Product | Status | Here |
|---|---|---|---|
| Clients list: cards (contacts, open jobs, pitches, last activity), search, All / Clients / Leads / Archived, filters (relationship, archived, pitch, pursuit), Add company | `pages/Business.tsx`, `pages/business/` | Matched | `src/pages/clients/Clients.tsx` |
| A client: header, Create job, Archive and Restore, tabs with their own addresses | `pages/business/ClientDetail.tsx` | Matched | `clients/Client.tsx` |
| Overview tab: the company's details, changed in place | `pages/business/ClientOverview.tsx` | Matched | `clients/OverviewTab.tsx` |
| Contacts tab: list, search, add and edit a contact | `pages/business/ClientContacts.tsx` | Matched | `clients/ContactsTab.tsx` |
| Jobs tab: the client's jobs, All / Open, status filter | `pages/business/ClientJobs.tsx` | Matched | `clients/JobsTab.tsx` |
| Create job on a client by dropping the brief's documents | `components/JobBriefUpload.tsx` | Matched inside the New job form | `src/pages/Jobs.tsx` |
| Pitches tab (the `gtm` module, where Kith ATS has business development on): list, filters, Edit, Preview, Copy link, Mark sent, Revoke link, Mark won | `pages/business/PitchList.tsx` | Matched | `clients/PitchesTab.tsx` |
| Edit a pitch page: the role (read again from pasted text or a link), blind profiles, the note with "Draft for me", title, booking link, Loom, expiry | `pages/OutreachPageNew.tsx`, `pages/outreach-page/` | Matched | `clients/PitchEdit.tsx` |
| Read a pitch's role from an uploaded file | `pages/OutreachPageNew.tsx` | Matched for documents (`parseBriefUpload`). A screenshot is not taken: this app's upload route takes documents only | `clients/PitchEdit.tsx` |
| Create a pitch page ("Build pitch and source 10 candidates"), sourcing progress, "Try sourcing again" | `pages/OutreachPageNew.tsx` | Not allowed: `createPitchPage` with `sourceCandidates` or `requestFill` (its resolver refuses an app signed in with Kith), `retryPitchPageSourcing` (PAID_OR_BULK_WORK), `fillPitchPage` (STAFF). The product has no way to pick the candidates by hand, so there is no screen to match | "Create pitch page in Kith ATS" on a client opens Kith ATS's own builder |
| Dictate a pitch's note | `pages/outreach-page/ClaimPresentationFields.tsx` | Not allowed: `startDictationSession` (CREDENTIALS) | |
| Colours and "about us" on the pages a client sees | `components/ClientPageBranding.tsx` | Not allowed: `updateWorkspaceBrand` (WORKSPACE_SETTINGS) | |
| Activity (`/activity`): every call, message and meeting logged with anyone, by day, with counts, with channel tabs, search and filters for time and teammate, "Log activity", and Undo for what was logged by hand | `pages/activity/` | Matched: the kit's `ResourceList` round Recruit UI's `RecordTouchTimeline` | `src/pages/activity/` |
| The way between Kith's apps: the app's name in the menu opens Launchpad, Kith Sourcing, Kith ATS and this app, ticked (signed in with Kith only) | `components/WorkspaceSidebar.tsx`, `lib/kith-products.ts` | Matched with the kit's `ProductSwitcher`, in Kith's words and order | `src/KithApps.tsx` |
| A person's Activity tab: the calls, messages and meetings logged with them, by month, a press to log one ("LinkedIn sent", "Email sent", "Called", "They replied") and Undo | none | Built here: nothing to match | `src/people/person/ActivityTab.tsx` |
| Leads (`/leads`): the companies you are trying to win as a board, a column a stage, each card with who is hiring, what to do next and the last contact; one lead with its contact, next step, stage, one-press logging, activity and notes; "New lead"; a reason for a lost one | `pages/leads/` | Matched, with Recruit UI's `CandidatePipelineBoard`, `LeadCard` and `LeadHeader` | `src/pages/leads/` |
| To contact (`/to-contact`): who to write to or call today and why, candidates and the people on leads, with one-press logging, Undo, "Set next step", follow-up drafts ("Draft a follow-up", the waiting draft on its card, "Dismiss draft", a draft marked sent by a log on its own channel and put back by Undo, "Draft by your agent" on one the agent wrote by itself), someone a client asked to meet first on Candidates with "Draft an introduction", a lead's people first on Clients for 48 hours after its client opened the people sent, and a prompt for a draft | `pages/to-contact/` | Matched, with Recruit UI's `RecordFollowUpCard`, laid out as a review card is. Kith ATS writes a draft when asked; no message is sent, and nobody is skipped by hand | `src/pages/toContact/` |
| Pursuits, timeline notes on a company, setting a do-not-contact rule, client briefs | none: the product has no screen for any of them (the API allows them) | Nothing to match. A do-not-message rule in force is read: it marks a lead "Do not contact" and keeps a person off To contact | |
| Placements (`/placements`): everyone at the placed stage as cards (start date, fee, owner), search, filters (job, owner, start date recorded) | `pages/placements/PlacementsList.tsx` | Matched | `src/pages/placements/` |
| A placement's terms: start date, owner, salary, fee, currency, notes; links to the person and the job | `pages/placements/PlacementDialog.tsx` | Matched | `placements/PlacementDialog.tsx` |
| Calls (`/reconcile` in the product, `/calls` here): the inbox of calls to match (attach to a guess, a search or someone new; dismiss), filters (source, possible match), search | `pages/Reconcile.tsx` | Matched | `src/pages/calls/Calls.tsx` |
| Calls: matched calls, link another person, check against open jobs | `components/MatchedCalls.tsx` | Matched | `calls/Calls.tsx` |
| Calls: first run, connecting a call-notes service, "Call settings" | `components/CallNotesConnections.tsx` | Not allowed: `connectCallNotes`, `syncCallNotes`, `disconnectCallNotes` (INTEGRATIONS). The first-run screen links to Kith ATS to connect | `calls/Calls.tsx` |
| Calls: the count beside "Calls" in the menu | `components/Layout.tsx` | Matched | `src/App.tsx` |
| Rules: screening rules (must-haves, nice-to-haves, red flags) and outreach tone, to read | `pages/Rules.tsx`, `pages/rules/` | Matched, read-only, with a link to Kith ATS to change them | `src/pages/rules/Rules.tsx` |
| Rules: add, remove or reword a rule; edit a tone | `pages/Rules.tsx` | Not allowed: every save is `updateRecruiterFramework` (WORKSPACE_SETTINGS); `captureRecruiterFramework` likewise | |

## Not a workspace's own ATS

| Kith ATS | Product | Status |
|---|---|---|
| Settings: organisation, members, branding, call sharing, keys, theme | `pages/Settings.tsx` | Not a workspace feature: account and workspace settings are set in Kith ATS (`updateWorkspaceBrand`, `setCallVisibility` are WORKSPACE_SETTINGS; `createApiKey` is CREDENTIALS) |
| Integrations | `pages/Integrations.tsx` | Not allowed: `startKithConnection`, `connectCallNotes` (INTEGRATIONS). This app links to Kith ATS to connect |
| Agents, Scout | `pages/Agents.tsx`, `pages/Scout.tsx` | Not allowed: `hireAgent`, `runAgent` (AGENTS_AND_BILLING) |
| Context library | `pages/ContextLibrary.tsx` | Not allowed: `addContextSource` and the rest (CONTEXT_LIBRARY) |
| Your ATS, the builder (`/build`, `/vibe`) | `pages/build/` | Not a workspace feature: it is what makes this app |
| Keys, CLI and extension sign-in, impersonation (`/key`, `/cli-auth`, `/connect*`, `/extension/connect`, `/impersonate`) | `pages/` | Not a workspace feature: Kith ATS's own sign-in and staff tools |
| Public pages a link opens (`/portal/*`, `/p/*`, `/pitch/*`, `/brief/*`, `/claim*`), sign-in, legal | `pages/` | Not a workspace feature: Kith ATS serves them. This app makes the links (parts (b) and (d)) |

## Needs lifting into Recruit UI or the kit

Pieces that exist only inside the Kith ATS app. This app does without each, or has a plain
stand-in in one file, until it is lifted and both use it.

| Piece | In the product | What it draws | Here until then |
|---|---|---|---|
| `SmartSearch` | `@epicbagel/ui-kit/primitives/smart-search` (not in the public kit) | The Rolodex's "search or ask" box: suggestions, the interpretation, the error | Plain search |
| Live shortlist options | `pages/JobDetail/JobPortalCard.tsx` | Which stages the shortlist shows, the hiring team on it, "Copy email" | The link, blind profiles, pause, replace |
| Sourcing agent conversation | `pages/JobDetail/AgentTab.tsx` (`SourcingConversationMessage`) | A job's Agent tab: the conversation with the sourcing agent | Nothing: "View in Kith Sourcing" on the job |
| `ExampleCandidates` | `components/ExampleCandidates.tsx` | Example candidates on a brief: search the Rolodex or paste a LinkedIn address | Nothing |
| `JobSpecUpload` | `packages/shared-ui/src/job-spec-upload.tsx` | The jobs screen's upload card: staged files, "Create job from N files", the first-run hero, "email your brief" | A dropzone in the New job form |
| `CallActionsBanner`, `TeamActionsStrip` | `components/CallActionsBanner.tsx`, `components/TeamActionsStrip.tsx` | The "Latest calls" bar over the jobs list: each call's person, add to rolodex or to a job, dismiss | Nothing: the Calls screen and a job's From calls tab |
| `RolodexCandidateCard` wiring | `components/RolodexCandidateCard.tsx` | Which job leads a card, its facts, the note and signal wording | `src/pages/rolodex/RolodexCard.tsx` composes `CandidateRelationshipCard` the same way |
| `RolodexPreview` | `components/MajorFeatureEmptyStates.tsx` | The picture in the Rolodex's first-run blank slate | No picture |
| `RemoteAuditFeed` | `packages/shared-ui/src/audit-feed.tsx`, `audit-graph.ts` | The audit trail: teammate and candidate filters, search, status pills, "Load more" | `CandidateActivityTimeline` with the category chips |
| `OpenToWorkButton` | `components/candidate-detail/OpenToWorkButton.tsx` | Availability, with a follow-up date | A button and a select in `src/people/PersonDialog.tsx` |
| `CandidateOwnership` | `components/CandidateOwnership.tsx` | Set a person's owner and who knows them | Read-only "Team" in `src/people/person/ContactTab.tsx` |
| `EditableText` | `@epicbagel/ui-kit` (not in the public kit) | Rename a job by pressing its title | A "Rename" dialog |
| `JobClientPicker` | `pages/JobDetail/JobClientPicker.tsx` | Search for a client or create one, in a popover | A dialog with a select and a name field |
| `TransferProjectDialog` | `pages/JobDetail/TransferProjectDialog.tsx` | Add to other project, with remove from this one | `src/people/TransferDialog.tsx` |
| Wave summary | `pages/JobDetail/SourceTab.tsx` | What a shortlist searched for and why | A kit `Callout` in `src/pages/job/ReviewTab.tsx` |
