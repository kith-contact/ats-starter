// A pretend Kith ATS workspace, for tools/check.mjs: one job and, when asked
// for, people on it shaped like a real workspace's, more people on no job (the
// Rolodex), signals about some of them, clients with contacts and pitch pages, leads (companies still to win), stored outreach drafts, and people a client has asked to meet. It answers this app's own
// requests by their names (`query JobPeople`, `mutation Decide`, …) from what
// is below, and keeps the changes it is sent, so a check can press a button and
// read the result back. It is not GraphQL: it hands back whole records and
// ignores which fields were asked for, so it cannot tell you a field is
// misspelt. Check a new request against the published schema, or a test
// workspace, as well.
//
// Add a request of yours to `answer` at the bottom, under its name. A request
// that names a call in `REFUSED` is turned down as Kith ATS turns it down, so
// a screen built on one fails here too, before a recruiter finds out.

const DAY = 86400000;
const ago = days => new Date(Date.now() - days * DAY).toISOString();
const list = rows => ({ edges: rows.map(node => ({ node })), totalCount: rows.length, pageInfo: { hasNextPage: false, endCursor: null } });
/** A picture that needs no network: a banner or a face made of two colours. */
const picture = (a, b, text = "") => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><text x="50%" y="55%" font-family="sans-serif" font-size="80" fill="white" text-anchor="middle" dominant-baseline="middle">${text}</text></svg>`)}`;

// What Kith ATS refuses an app signed in with Kith, whatever the person may do
// in Kith ATS itself: keys and tokens, connecting another service, webhooks,
// agents and billing, workspace settings, the context library, and work that
// costs money or runs in bulk. Copied from Kith ATS on 9 December 2026. Kith
// ATS goes further and refuses every mutation it has not allowed by name, so a
// call missing from here may still be refused: try a new one on a test workspace.
const REFUSED = new Set(`createApiKey deleteApiKey approveCliLogin createRealtimeToken startDictationSession
  startCandidateReviewSession captureCandidateReviewTurn submitCandidateReviewTurn endCandidateReviewSession
  connectCallNotes disconnectCallNotes syncCallNotes startKithConnection completeKithConnection disconnectKith checkKithConnection
  importKithSearches startKithSearches resolveJobBriefConflicts
  createEventDestination createDemoEventDestination updateEventDestination pauseEventDestination resumeEventDestination deleteEventDestination retryEventDelivery sendTestEvent
  addDefaultAgents hireAgent runAgent terminateAgent deleteAgent setCatalogAgentEnabled openAgentBillingPeriods
  setCallVisibility updateWorkspaceBrand captureRecruiterFramework updateRecruiterFramework
  addContextSource retryContextSource approveContextEntry archiveContextEntry updateContextEntry startContextSourcingRun replayContextSourcingRun
  sourceCandidate enrichCandidate retryPitchPageSourcing`.split(/\s+/));
/** The first refused call a mutation names, if any. Not a parser: it looks for the name as a word. */
const refusedCall = query => (/^\s*mutation\b/.test(query) ? query.match(/\b[a-zA-Z]+\b/g)?.find(word => REFUSED.has(word)) : undefined);

const ORDER = ["SOURCED", "LONGLIST", "CONTACTED", "REPLIED", "SCREENED", "SHORTLISTED", "INTERVIEWING", "OFFERED", "HIRED", "REJECTED", "DECLINED"];
const ME = { id: "user_1", name: "Sam Carter" };
const TEAM = [ME, { id: "user_2", name: "Imogen Blake" }];

// ─── THE PEOPLE ─────────────────────────────────────────────────────────────
// Each is a person and their place on the job. Most real people look like the first: no grade, no decision, no photo.
function somebody(id, name, person = {}, place = {}, roles = []) {
  const candidate = {
    id: `c_${id}`, name, currentTitle: null, currentCompany: null, location: null, email: null, phone: null, linkedinUrl: null, photoUrl: null, bannerUrl: null,
    isEmailVerified: false, emailVerifiedAt: null, emailVerifiedBy: null, favouritedAt: null, availability: "UNKNOWN", isArchived: false, yearsExperience: null, salary: null, tags: [], notes: null, cvUrl: null,
    source: "kith", createdAt: ago(5), availabilityFollowUpOn: null, lastCallAt: null, lastCallTitle: null, currentEmployer: null, rolodexRank: null, owner: null, knownBy: list([]), documents: list([]), facts: list([]), ...person,
    roles: roles.map((role, index) => ({ id: `e_${id}_${index}`, companyName: null, company: null, startDate: null, endDate: null, isCurrent: index === 0, description: null, ...role })),
    timeline: [],
  };
  return {
    id: `p_${id}`, version: "v1", stage: "SOURCED", grade: null, decision: null, decisionReason: null, decidedAt: null, decidedBy: null, notes: null, createdAt: ago(5),
    contactedAt: null, repliedAt: null, viewerConnectedAt: null, signals: [], summary: null, contactChannels: [], nextAction: null, nextActionDueAt: null,
    placementVersion: "pv1", owner: null, offerSalary: null, placementFee: null, currency: "GBP", startDate: null, // the terms of a hire, once they are placed
    ...place, candidate,
  };
}
const people = () => [
  somebody(1, "Priya Raman", { currentTitle: "Enterprise Account Executive", currentCompany: "Flexport", location: "London, England, United Kingdom", linkedinUrl: "https://www.linkedin.com/in/priya-raman-example" }, { createdAt: ago(2) },
    [{ title: "Enterprise Account Executive", companyName: "Flexport", startDate: "2023-03-01" }, { title: "Account Executive", companyName: "Transporeon", startDate: "2019-06-01", endDate: "2023-02-28" }]),
  somebody(2, "Tom Okafor", { linkedinUrl: "https://www.linkedin.com/in/tom-okafor-example", source: "extension" }, { createdAt: ago(1) }),
  somebody(3, "Alexandra Whitfield-Montgomery", {
    currentTitle: "Strategic Account Executive", currentCompany: "Shippeo", location: "London, England, United Kingdom", email: "alexandra.wm@example.com", phone: "+447700900123", linkedinUrl: "https://www.linkedin.com/in/alexandra-wm-example",
    photoUrl: picture("#7c3aed", "#db2777", "AW"), bannerUrl: picture("#1e3a8a", "#0ea5e9"), isEmailVerified: true, emailVerifiedAt: ago(6), emailVerifiedBy: "PROVIDER", favouritedAt: ago(3), yearsExperience: 11, salary: "£95k base, £190k OTE",
    tags: ["logistics", "enterprise"], notes: "Met at Multimodal 2025. Prefers WhatsApp.", owner: TEAM[1], knownBy: list([{ id: "k_1", relationship: "Worked together at FourKites", user: TEAM[1] }]),
    documents: list([{ id: "d_1", filename: "Alexandra Whitfield-Montgomery CV 2026.pdf", sizeBytes: 284113, kind: "RESUME", summary: "Two pages. Quota attainment by year, named logos.", uploadedAt: ago(7) }]),
    facts: list([{ id: "f_1", kind: "largest_deal", value: "£1.4m ACV, three-year term" }, { id: "f_2", kind: "languages", value: ["English", "French"] }]),
  }, {
    grade: "A", createdAt: ago(8), notes: "Six years selling real-time visibility to the exact buyer this role sells to. Promoted in seat, quota beaten three years running.",
    signals: [{ sentiment: "GREEN", text: "Sells to heads of logistics at UK retailers today" }, { sentiment: "AMBER", text: "No US enterprise exposure" }],
    summary: [{ sentiment: "POSITIVE", text: "Closes seven-figure visibility deals with UK shippers, the role's core buyer." }, { sentiment: "NEUTRAL", text: "Likely needs a step up in base to move." }, { sentiment: "NEGATIVE", text: "Has not sold outside Europe." }],
  }, [{ title: "Strategic Account Executive", companyName: "Shippeo", startDate: "2022-05-01", description: "Named accounts across UK and Benelux retail. 132% of quota FY24." }, { title: "Account Executive", companyName: "FourKites", startDate: "2017-09-01", endDate: "2022-04-30" }]),
  somebody(4, "Dr. Maximilian Alexander von Hohenberg-Lichtenstein III", {
    currentTitle: "Senior Vice President, Global Strategic Enterprise Accounts & Partnerships (EMEA, APAC and LATAM)", currentCompany: "Kuehne+Nagel International Aktiengesellschaft", location: "Schindellegi, Canton of Schwyz, Switzerland",
    email: "maximilian.alexander.von.hohenberg-lichtenstein@a-very-long-company-domain.example", tags: ["executive", "relocation needed", "notice period 6 months"],
  }, { grade: "C", createdAt: ago(20), signals: [{ sentiment: "RED", text: "Far more senior than the role, with a six-month notice period" }], nextAction: "Send the compensation plan and the relocation policy he asked for", nextActionDueAt: ago(0) },
    [{ title: "Senior Vice President, Global Strategic Enterprise Accounts & Partnerships (EMEA, APAC and LATAM)", companyName: "Kuehne+Nagel International Aktiengesellschaft", startDate: "2016-01-01" }]),
  somebody(5, "Jonas Lindqvist", { currentTitle: "Account Executive", currentCompany: "Sennder", location: "Berlin, Germany", photoUrl: picture("#059669", "#065f46", "JL") },
    { stage: "LONGLIST", grade: "B", decision: "YES", decisionReason: "Right tenure / level", decidedAt: ago(3), decidedBy: ME, createdAt: ago(14) }, [{ title: "Account Executive", companyName: "Sennder", startDate: "2021-11-01" }]),
  somebody(6, "Aisha Bello", { currentTitle: "Senior Account Executive", currentCompany: "Zencargo", location: "London", bannerUrl: picture("#9a3412", "#f59e0b") },
    { stage: "CONTACTED", grade: "A", decision: "YES", decisionReason: "Strong overall fit", decidedAt: ago(9), decidedBy: ME, createdAt: ago(16), contactedAt: ago(4), contactChannels: [{ channel: "LINKEDIN", lastContactedAt: ago(4) }] }),
  somebody(7, "Greg Hollis", { currentTitle: "Sales Executive", currentCompany: "Parcelly", location: "Reading" },
    { stage: "REJECTED", grade: "REJECT", decision: "NO", decisionReason: "Too junior", decidedAt: ago(7), decidedBy: ME, createdAt: ago(19) }),
  // Placed: one with every term recorded, one with none yet.
  somebody(8, "Leila Haddad", { currentTitle: "Enterprise Account Executive", currentCompany: "Project44", location: "London" },
    { stage: "HIRED", grade: "A", decision: "YES", decidedAt: ago(40), decidedBy: ME, createdAt: ago(60), owner: TEAM[1], offerSalary: "95000.00", placementFee: "20900.00", startDate: "2027-01-12", notes: "Three-month rebate period." }),
  somebody(9, "Callum Reyes", {}, { stage: "HIRED", decision: "YES", decidedAt: ago(2), decidedBy: ME, createdAt: ago(30) }),
];

// ─── THE ROLODEX ────────────────────────────────────────────────────────────
// People the workspace knows who are on no job: one with nothing but a name, one with a call, a note and a suggested role.
const contacts = () => [
  somebody(20, "Maya Chen", { currentTitle: "VP Sales", currentCompany: "Northwind", location: "London, England, United Kingdom", availability: "OPEN_LATER", availabilityFollowUpOn: "2027-03-01", notes: "Met at SaaStr. Open to a CRO role next year, not before her earn-out.", lastCallAt: ago(12), lastCallTitle: "Intro call", currentEmployer: { id: "co_1" }, linkedinUrl: "https://www.linkedin.com/in/maya-chen-example", isEmailVerified: true }, {},
    [{ title: "VP Sales", companyName: "Northwind", startDate: "2021-02-01" }]).candidate,
  somebody(21, "Sam Oyelaran").candidate,
];
/** Signals about people: one of the rich person's own, one about a company a contact works at. */
const signals = () => [
  { id: "s_1", kind: "CANDIDATE_PROMOTED", status: "OPEN", actionLabel: "Open person", actionPath: "/candidates?candidate=3", candidate: { id: "c_3", name: "Alexandra Whitfield-Montgomery" }, company: null, evidence: { tenureMonths: null, currentTitle: "Strategic Account Executive", currentCompany: "Shippeo", roleTitles: [] } },
  { id: "s_2", kind: "CANDIDATE_TENURE_THRESHOLD", status: "OPEN", actionLabel: null, actionPath: null, candidate: { id: "c_3", name: "Alexandra Whitfield-Montgomery" }, company: null, evidence: { tenureMonths: 30, currentTitle: null, currentCompany: null, roleTitles: [] } },
  { id: "s_3", kind: "COMPANY_GTM_HIRING", status: "OPEN", actionLabel: "Review company", actionPath: "/clients/1", candidate: null, company: { id: "co_1", name: "Northwind" }, evidence: { tenureMonths: null, currentTitle: null, currentCompany: null, roleTitles: ["AE", "SDR", "CSM"] } },
];

// ─── CLIENTS ────────────────────────────────────────────────────────────────
// A client with contacts, the job and pitch pages; a lead with nothing but a name; one with very long words; an archived one.
const company = (id, name, more = {}) => ({ id, name, website: null, logoUrl: null, sector: null, location: null, relationship: "LEAD", isArchived: false, notes: null, createdAt: ago(60), pursuits: list([]), ...more });
const companies = () => [
  company("co_10", "Harbour & Vale", { website: "https://harbourandvale.example", sector: "Logistics software", location: "London", relationship: "CLIENT", notes: "Retained since 2025. Fee 22%.", pursuits: list([{ id: "pu_1", decision: "WON", updatedAt: ago(30) }]) }),
  company("co_11", "Tidewater"),
  company("co_12", "The International Consolidated Freight Forwarding & Customs Brokerage Company of Northern Europe", { sector: "Freight forwarding, customs brokerage and bonded warehousing", location: "Rotterdam, South Holland, Netherlands", pursuits: list([{ id: "pu_2", decision: "PURSUE", updatedAt: ago(3) }]) }),
  company("co_13", "Old Quay Shipping", { relationship: "CLIENT", isArchived: true }),
];
const clientContacts = () => [
  { id: "cc_1", company: { id: "co_10" }, name: "Rosa Delgado", role: "VP People", email: "rosa.delgado@harbourandvale.example", phone: "+44 20 7946 0000", linkedinUrl: "https://www.linkedin.com/in/rosa-delgado-example", updatedAt: ago(2) },
  { id: "cc_2", company: { id: "co_10" }, name: "Ben Achterberg", role: null, email: null, phone: null, linkedinUrl: null, updatedAt: ago(40) },
  { id: "cc_3", company: { id: "co_10" }, name: "Wilhelmina Featherstonehaugh-Cholmondeley", role: "Chief Revenue Officer and Interim Managing Director, EMEA", email: "wilhelmina.featherstonehaugh-cholmondeley@harbourandvale.example", phone: null, linkedinUrl: null, updatedAt: ago(9) },
];
const pitchRole = { title: "Head of Revenue Operations", description: "Owns forecasting and the CRM for a 40-person sales team.", location: "London, hybrid", salaryMin: 110000, salaryMax: 130000, currency: "GBP", mustHaves: ["Has run RevOps at a Series B+ SaaS company"], niceToHaves: ["Logistics"], redFlags: [] };
const pitchPage = (id, status, more = {}) => ({ id, company: { id: "co_10", name: "Harbour & Vale" }, contact: null, role: pitchRole, url: `https://ats.example/pitch/${id}`, status, candidateCount: 10, viewCount: 0, job: null, sentAt: null, lastViewedAt: null, expiresAt: new Date(Date.now() + 20 * DAY).toISOString(), createdAt: ago(4), isAnonymised: true, message: "Hi Rosa, ten people worth a look for your RevOps role.", bookingUrl: null, loomUrl: null, sender: { title: "Founder" }, ...more });
const pitches = () => [
  pitchPage("pp_1", "READY"),
  pitchPage("pp_2", "VIEWED", { role: { ...pitchRole, title: "Enterprise Account Executive" }, viewCount: 3, sentAt: ago(6), lastViewedAt: ago(1), createdAt: ago(9) }),
  pitchPage("pp_3", "BUILDING", { role: { ...pitchRole, title: null }, url: null, candidateCount: 0, createdAt: ago(0) }),
];

// ─── LEADS ──────────────────────────────────────────────────────────────────
// Companies still to win (Kith ATS's opportunities), one in most stages: nobody contacted yet, one who wrote last and
// has very long names, one gone quiet with two people on it, one with nobody on it and a step planned, one under a
// do-not-message rule, one lost, and one being worked whose client opened the people sent three hours ago (its two
// people go to the top of To contact's Clients). The people on them are people only, not candidates.
const leadPeople = () => [
  { id: "person_l_1", name: "Henrik Sørensen", title: null, linkedinUrl: null, emails: [], phones: [] },
  { id: "person_l_2", name: "Wilhelmina Featherstonehaugh-Cholmondeley", title: "Chief Revenue Officer and Interim Managing Director, EMEA", linkedinUrl: "https://www.linkedin.com/in/wilhelmina-fc-example", emails: [{ email: "wilhelmina.featherstonehaugh-cholmondeley@a-very-long-company-domain.example" }], phones: [] },
  { id: "person_l_3", name: "Ines Marchetti", title: "Head of Talent", linkedinUrl: "https://www.linkedin.com/in/ines-marchetti-example", emails: [{ email: "ines.marchetti@kestrelfreight.example" }], phones: ["+442079460001"] },
  { id: "person_l_4", name: "Obi Nwosu", title: "Finance Director", linkedinUrl: null, emails: [], phones: [] },
  { id: "person_l_5", name: "Petra Lindholm", title: "COO", linkedinUrl: null, emails: [{ email: "petra@quietharbour.example" }], phones: [] },
  { id: "person_l_6", name: "Dana Whitlock", title: "Head of Sales", linkedinUrl: "https://www.linkedin.com/in/dana-whitlock-example", emails: [{ email: "dana.whitlock@saltmarshsystems.example" }], phones: [] },
  { id: "person_l_7", name: "Felix Brandt", title: null, linkedinUrl: null, emails: [], phones: [] },
];
const lead = (id, company, role, stage, contacts = [], more = {}) => ({ id, name: role ? `${role} at ${company.name}` : company.name, stage, lostReason: null, nextStep: null, nextStepDate: null, summary: null, createdAt: ago(12), linkLastOpenedAt: null, company, contacts: contacts.map((personId, index) => ({ role: index ? "DECISION_MAKER" : "HIRING_MANAGER", personId })), ...more });
const day = days => new Date(Date.now() + days * DAY).toLocaleDateString("en-CA");
const leads = () => [
  lead("op_1", { id: "co_11", name: "Tidewater" }, "Head of Sales", "IDENTIFIED", ["person_l_1"]),
  lead("op_2", { id: "co_12", name: "The International Consolidated Freight Forwarding & Customs Brokerage Company of Northern Europe" }, "Senior Vice President, Global Strategic Enterprise Accounts", "REPLIED", ["person_l_2"], { summary: "Three roles this year. Uses two agencies already and is not happy with either." }),
  lead("op_3", { id: "co_30", name: "Kestrel Freight" }, "Enterprise Account Executive", "CONTACTED", ["person_l_3", "person_l_4"]),
  lead("op_4", { id: "co_31", name: "Brightwater Logistics" }, "", "TERMS_AGREED", [], { nextStep: "Send the agreement", nextStepDate: day(3) }),
  lead("op_5", { id: "co_32", name: "Quiet Harbour" }, "Sales Director", "CONTACTED", ["person_l_5"]),
  lead("op_6", { id: "co_33", name: "Marlow & Finch" }, "Account Manager", "LOST", [], { lostReason: "Hired in house" }),
  lead("op_7", { id: "co_34", name: "Saltmarsh Systems" }, "Regional Sales Manager", "WORKING", ["person_l_6", "person_l_7"], { linkLastOpenedAt: ago(0.13) }),
];
/** A stored outreach draft, as Kith ATS keeps one: to a person, about their place on a job or an opportunity. */
const storedDraft = (id, personId, more) => ({ id, kind: "FIRST_MESSAGE", status: "DRAFT", channel: "LINKEDIN", subject: null, body: "", reason: null, generatedAt: ago(0), approvedAt: null, sentAt: null, isAutomatic: false, presentationId: null, person: { id: personId }, jobCandidate: null, opportunity: null, ...more });
/** True when two drafts are of one kind, to the same person about the same place on a job, or the same opportunity. */
const sameContext = (a, b) => a.kind === b.kind && a.person.id === b.person.id && (a.jobCandidate?.id ?? null) === (b.jobCandidate?.id ?? null) && (a.opportunity?.id ?? null) === (b.opportunity?.id ?? null);
const leadTouches = () => [
  { id: "t_l_1", channel: "LINKEDIN", direction: "INCOMING", occurredAt: ago(1), body: "Thanks for getting in touch. We are opening three enterprise roles in the new year and I would like to understand how you work and what you charge before we speak.", author: null, authorName: null, person: { id: "person_l_2", name: "Wilhelmina Featherstonehaugh-Cholmondeley" }, company: null, job: null, opportunityId: "op_2", externalSource: "linkedin" },
  { id: "t_l_2", channel: "EMAIL", direction: "OUTGOING", occurredAt: ago(5), body: "Hello Ines, I place enterprise sellers into freight software companies and saw you are hiring.", author: ME, authorName: null, person: { id: "person_l_3", name: "Ines Marchetti" }, company: null, job: null, opportunityId: "op_3", externalSource: "ats-app", externalId: "seed-1" },
  { id: "t_l_3", channel: "EMAIL", direction: "OUTGOING", occurredAt: ago(6), body: null, author: ME, authorName: null, person: { id: "person_l_5", name: "Petra Lindholm" }, company: null, job: null, opportunityId: "op_5", externalSource: "ats-app", externalId: "seed-2" },
  { id: "t_l_4", channel: "EMAIL", direction: "OUTGOING", occurredAt: ago(2), body: "Hello Dana, the first three people for the role are at the link below. Tell me who you would like to meet.", author: ME, authorName: null, person: { id: "person_l_6", name: "Dana Whitlock" }, company: null, job: null, opportunityId: "op_7", externalSource: "ats-app", externalId: "seed-3" },
];

/** The pretend workspace. `withPeople` puts the people above on its job; without it the job has nobody. */
export function pretendWorkspace({ withPeople = false } = {}) {
  const job = { id: "job_1", title: "Senior Account Executive, Enterprise", location: "London, hybrid", status: "OPEN", createdAt: ago(41), updatedAt: ago(1), client: withPeople ? { id: "co_10", name: "Harbour & Vale", logoUrl: null } : null, briefRevision: withPeople ? 3 : 1,
    companyName: withPeople ? "Harbour & Vale" : null, description: "Sell real-time visibility to heads of logistics at UK retailers.", salaryMin: 90000, salaryMax: 110000,
    mustHaves: ["Closed six-figure deals with UK shippers"], niceToHaves: ["Logistics software"], redFlags: [] };
  const world = {
    hasJob: withPeople,
    people: withPeople ? people() : [],
    contacts: withPeople ? contacts() : [], // in the Rolodex, on no job
    // What has been logged with people (Activity, and a person's Activity tab). One a member logged, one a connection brought in with nobody's name on it,
    // one from a teammate with a lot said and a very long name, a meeting, and a reply.
    touches: withPeople ? [
      { id: "t_1", channel: "CALL", direction: "OUTGOING", occurredAt: ago(0.1), body: "Talked through the role. Wants to see the comp plan before a second call.", author: ME, authorName: null, person: { id: "person_c_1", name: "Priya Raman" }, company: { name: "Harbour & Vale" }, job: { id: job.id, title: job.title } },
      { id: "t_2", channel: "EMAIL", direction: "INCOMING", occurredAt: ago(0.2), body: "Thanks, Thursday after 3 works.", author: null, authorName: null, person: { id: "person_c_2", name: "Tom Okafor" }, company: null, job: null },
      { id: "t_3", channel: "LINKEDIN", direction: "OUTGOING", occurredAt: ago(1), body: "Hello Maximilian, I run a search for an enterprise sales lead at a logistics software company in London and your time at Kühne made me think of you. ".repeat(3).trim(), author: TEAM[1], authorName: null, person: { id: "person_c_4", name: "Dr. Maximilian Alexander von Hohenberg-Lichtenstein III" }, company: { name: "Internationale Speditions- und Logistikgesellschaft mbH" }, job: { id: job.id, title: job.title } },
      { id: "t_4", channel: "MEETING", direction: "OUTGOING", occurredAt: ago(2), body: null, author: null, authorName: "Fathom", person: { id: "person_c_20", name: "Maya Chen" }, company: { name: "Northwind" }, job: null },
      { id: "t_5", channel: "WHATSAPP", direction: "INCOMING", occurredAt: ago(3), body: "Can we move it to Friday?", author: null, authorName: null, person: { id: "person_c_1", name: "Priya Raman" }, company: null, job: null },
      // The rich person (c_3): something in the person view's Activity tab, brought in by a connection, so with no Undo.
      { id: "t_6", channel: "EMAIL", direction: "INCOMING", occurredAt: ago(5), body: "Happy to talk. I am free most mornings next week.", author: null, authorName: null, person: { id: "person_c_3", name: "Alexandra Whitfield-Montgomery" }, company: null, job: null, externalSource: "gmail" },
      ...leadTouches(),
    ] : [],
    signals: withPeople ? signals() : [],
    leads: withPeople ? leads() : [],
    leadPeople: withPeople ? leadPeople() : [],
    restrictions: withPeople ? [{ id: "r_1", person: null, company: { id: "co_32" } }] : [], // do-not-message rules in force
    companies: withPeople ? companies() : [],
    clientContacts: withPeople ? clientContacts() : [],
    pitches: withPeople ? pitches() : [],
    calls: [{ id: "cl_1", confidence: "HIGH", call: { id: "call_1", title: "Intro call", source: "granola", heldAt: ago(12), summary: "Open to a move for a team lead role.", participants: [{ name: "Alexandra Whitfield-Montgomery", email: "alexandra.wm@example.com" }, { name: "Sam Carter", email: null }] } }],
    roleChecks: {}, // by call id, once one is started
    styles: {}, // a job's own outreach style, by channel
    shares: [], // profile links made
    // Calls: two waiting to be matched (one with a guess, one with only a name from the call) and one matched already.
    unmatchedCalls: withPeople ? [
      { id: "uc_1", title: "Intro: Priya / Sam", preview: "Talked through her move from Transporeon.", summary: "Open to enterprise roles in London from March.", participants: [{ name: "Priya Raman", email: "priya@example.com" }, { name: "Sam Carter", email: null }], heldAt: ago(1), source: "granola", suggestedCandidates: [{ id: "c_1", name: "Priya Raman", currentTitle: "Enterprise Account Executive", currentCompany: "Flexport", location: "London", photoUrl: null, linkedinUrl: null }], isOwnedByViewer: true, owner: ME, suggestedPerson: null },
      { id: "uc_2", title: null, preview: null, summary: null, participants: [{ name: null, email: "h.okonkwo@example.com" }], heldAt: ago(3), source: "fathom", suggestedCandidates: [], isOwnedByViewer: false, owner: TEAM[1], suggestedPerson: { name: "H Okonkwo", email: "h.okonkwo@example.com" } },
    ] : [],
    callsEverArrived: withPeople,
    callSuggestions: withPeople ? [
      { candidate: { id: "c_20", name: "Maya Chen", currentTitle: "VP Sales", currentCompany: "Northwind", location: "London", photoUrl: null, linkedinUrl: null, email: null, favouritedAt: null }, call: { id: "call_2", heldAt: ago(12) }, grade: "B", reason: "Has sold visibility software to UK retailers.", suggestedAction: "Ask whether she would step back into an IC role.", blockers: ["Earn-out until 2027"], status: "OPEN", dismissedAt: null },
      { candidate: { id: "c_21", name: "Sam Oyelaran", currentTitle: null, currentCompany: null, location: null, photoUrl: null, linkedinUrl: null, email: null, favouritedAt: null }, call: { id: "call_3", heldAt: ago(30) }, grade: "C", reason: null, suggestedAction: null, blockers: [], status: "DISMISSED", dismissedAt: ago(2) },
    ] : [],
    rules: withPeople ? { criteria: [{ name: "Sold to enterprise buyers", weight: "MUST_HAVE", signal: "named six-figure deals" }, { name: "Stayed two years or more somewhere", weight: "IMPORTANT", signal: null }, { name: "Logistics or supply chain", weight: "NICE_TO_HAVE", signal: null }], redFlags: [{ name: "Job hopping", pattern: "three roles in three years" }], voiceGuide: "Plain and brief. First names. One question at the end.", outreachTones: [{ channel: "EMAIL", tone: "Three short paragraphs. Open with something they did." }] } : null,
    portal: null, // the job's live shortlist, once made
    jobShares: withPeople ? [{ id: "sh_0", url: "https://ats.example/p/tok0", status: "ACTIVE", isAnonymised: true, clientNote: "Strongest of the three on enterprise deals.", viewCount: 3, lastViewedAt: ago(1), createdAt: ago(5), clientResponse: { response: "INTERESTED", question: "Can she start in March?", respondedAt: ago(1) }, candidate: { id: "c_6", name: "Aisha Bello", currentTitle: "Senior Account Executive", currentCompany: "Zencargo" } }] : [],
    // Stored outreach drafts, newest first: a first message an outreach agent kept, and (with people) follow-ups still waiting. One is an email
    // to the person with very long names about his place on the job, one a LinkedIn message to a lead's contact with very long names, which
    // Kith ATS's agent wrote by itself (`isAutomatic`), one is to someone on To contact about another place of theirs, which their card must
    // not show or settle, and one is an introduction the agent wrote for someone on no job whom a client asked to meet.
    drafts: [
      ...(withPeople ? [
        storedDraft("od_2", "person_c_4", { jobCandidate: { id: "p_4" }, kind: "FOLLOW_UP", channel: "EMAIL", subject: "The compensation plan and the relocation policy you asked for", reason: "Send the compensation plan and the relocation policy he asked for (due today)", generatedAt: ago(0.05),
          body: "Hello Maximilian,\n\nAs promised, here is the compensation plan for the role, with the relocation policy beside it. Would Thursday or Friday suit you for twenty minutes to go through both?\n\nIf anything in either is unclear, tell me and I will ask the company before we speak.\n\nSam" }),
        storedDraft("od_5", "person_c_20", { opportunity: { id: "op_2" }, kind: "INTRODUCTION", presentationId: "pr_2", isAutomatic: true, channel: "LINKEDIN", generatedAt: ago(0.3),
          body: "Hello Maya, a company I work with has seen your profile and its Chief Revenue Officer would like to meet you about a senior enterprise sales role. Would you be open to a short call this week so I can tell you more?" }),
        storedDraft("od_3", "person_l_2", { opportunity: { id: "op_2" }, kind: "FOLLOW_UP", isAutomatic: true, channel: "LINKEDIN", reason: "Reply: they were last in touch", generatedAt: ago(0.5),
          body: "Hello Wilhelmina, thank you for the reply. I can send a one-page note on how I work and what I charge today. Would a short call on Thursday suit you after you have read it?" }),
        storedDraft("od_4", "person_c_2", { jobCandidate: { id: "p_elsewhere" }, kind: "FOLLOW_UP", channel: "EMAIL", subject: "Another role", reason: "No contact for 6 days", generatedAt: ago(1), body: "Hi Tom, a note about the other role we spoke about." }),
      ] : []),
      storedDraft("od_1", "person_c_3", { jobCandidate: { id: "p_3" }, channel: "EMAIL", subject: "A role at Harbour & Vale", body: "Hi Alexandra, a short note about a role I think fits.", generatedAt: ago(6) }),
    ],
    // People shown to a client, and what the client said, newest answer first. Two want an introduction: someone on the job, shown for a lead
    // being worked, and someone in the Rolodex on no job, shown to a buyer with very long names. One was turned down.
    presentations: withPeople ? [
      { id: "pr_1", candidateId: "c_3", shownToId: "person_l_6", opportunityId: "op_7", hasJob: false, response: "WANTS_INTRO", respondedAt: ago(0.1) },
      { id: "pr_2", candidateId: "c_20", shownToId: "person_l_2", opportunityId: "op_2", hasJob: false, response: "WANTS_INTRO", respondedAt: ago(0.4) },
      { id: "pr_3", candidateId: "c_1", shownToId: "person_l_6", opportunityId: "op_7", hasJob: false, response: "NOT_INTERESTED", respondedAt: ago(0.1) },
    ] : [],
    draftsDown: false, // true fails the read of the follow-ups waiting, as when Kith ATS cannot answer it: To contact must still list its people
    storage: "", // where a file's bytes go: tools/check.mjs points it at the pretend Kith ATS, which keeps what it is sent
    jobDocuments: withPeople ? [{ id: "jd_1", filename: "Senior AE job spec.pdf", kind: "SPEC", sizeBytes: 182044, summary: "The role, the team and the buyer it sells to.", isProcessing: false, uploadedAt: ago(41), downloadUrl: "https://storage.example/jd_1?signed=1" }] : [],
    connection: { status: "DISCONNECTED", isConfigured: !withPeople, viewerCanManage: true, error: null, workspaceName: null },
    search: null, // the job's search in Kith Sourcing, once started
    shortlists: [],
    startFails: false,
    started: [], // the job ids startKithSearch was asked for
    kithDraft: false, // a job Kith made from a brief it is still reading: a draft with a search
    brief: "works", // how starting a search from a brief goes: "works", "refused" (Kith ATS refuses this app the call) or "down" (Kith can't be reached)
    briefs: [], // what startKithSearchFromBrief was sent
    sent: [], // every change asked for: { name, input }
  };
  const place = id => world.people.find(p => p.id === id);
  const everyone = () => [...world.people.map(p => p.candidate), ...world.contacts];
  const person = id => everyone().find(c => c.id === id);
  /**
   * The last contact with someone, as Kith ATS works it out: the newest of what is logged with them, the "contacted
   * via" marks on their places on jobs, and their recorded calls. Nothing dated after now counts.
   */
  const lastContactOf = (personId, candidate) => {
    const now = new Date().toISOString();
    return [
      ...world.touches.filter(touch => touch.person.id === personId && touch.occurredAt <= now).map(touch => ({ occurredAt: touch.occurredAt, source: "TOUCH", direction: touch.direction, channel: touch.channel, isAwaitingReply: touch.direction === "INCOMING" && touch.channel !== "MEETING", touch: { id: touch.id, body: touch.body } })),
      ...(candidate ? world.people.filter(p => p.candidate === candidate).flatMap(p => p.contactChannels).map(mark => ({ occurredAt: mark.lastContactedAt, source: "CONTACT_MARK", direction: "OUTGOING", channel: mark.channel === "PHONE" ? "CALL" : mark.channel, isAwaitingReply: false, touch: null })) : []),
      ...(candidate?.lastCallAt ? [{ occurredAt: candidate.lastCallAt, source: "CALL", direction: null, channel: "CALL", isAwaitingReply: false, touch: null }] : []),
    ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))[0] ?? null;
  };
  /** A candidate with the person they are and their last contact. Every pretend candidate has a person, `person_<their id>`; one of them is a client's contact too. */
  const withContact = c => ({ ...c, person: { id: `person_${c.id}`, isClientContact: c.id === "c_20", company: c.id === "c_20" ? { relationship: "CLIENT" } : null }, lastContact: lastContactOf(`person_${c.id}`, c) });
  const leadOf = id => world.leads.find(one => one.id === id);
  /**
   * A presentation as To contact reads it. It is waiting on an introduction, as Kith ATS works it out, while the buyer's answer is
   * `WANTS_INTRO` and nothing the workspace sent or made with the person shown is dated after that answer.
   */
  const presentationRow = shown => {
    const c = person(shown.candidateId), personId = `person_${c.id}`, on = leadOf(shown.opportunityId);
    const since = [
      ...world.touches.filter(touch => touch.person.id === personId && touch.direction === "OUTGOING").map(touch => touch.occurredAt),
      ...world.people.filter(p => p.candidate === c).flatMap(p => p.contactChannels).map(mark => mark.lastContactedAt),
    ].some(at => at > shown.respondedAt);
    return {
      id: shown.id, response: shown.response, respondedAt: shown.respondedAt, isAwaitingIntroduction: shown.response === "WANTS_INTRO" && !since,
      person: { id: personId, name: c.name, title: c.currentTitle, linkedinUrl: c.linkedinUrl, emails: c.email ? [{ email: c.email }] : [], phones: c.phone ? [c.phone] : [], lastContact: lastContactOf(personId, c) },
      candidate: { ...c, employments: list(c.roles.filter(role => role.isCurrent)) },
      shownTo: { name: world.leadPeople.find(who => who.id === shown.shownToId).name },
      opportunity: on ? { id: on.id, name: on.name, company: on.company } : null,
      job: shown.hasJob ? { id: job.id, title: job.title, companyName: job.companyName } : null,
    };
  };
  const leadRow = one => ({ ...one, contacts: list(one.contacts.map(part => ({ role: part.role, person: { ...world.leadPeople.find(who => who.id === part.personId), lastContact: lastContactOf(part.personId) } }))) });
  /** What a change answers: the place's new version and standing, as the app asks for it. */
  const changed = p => { p.version = `v${Number(p.version.slice(1)) + 1}`; return { id: p.id, stage: p.stage, version: p.version, decision: p.decision, decisionReason: p.decisionReason }; };
  const note = n => ({ ...n, job: n.jobId ? { id: job.id, title: job.title } : null });
  /** A place with what a list reads beside it: the current role's start, and the newest note. */
  const row = p => ({ ...p, latestNote: p.candidate.timeline[0] ?? null, candidate: { ...p.candidate, employments: list(p.candidate.roles.filter(role => role.isCurrent)) } });
  const jobRow = () => ({
    ...job,
    pipelineSummary: { total: world.people.length, lastChangedAt: world.people.length ? ago(1) : null, stages: ORDER.map(stage => ({ stage, count: world.people.filter(p => p.stage === stage).length })).filter(s => s.count) },
    toReview: { totalCount: world.people.filter(p => ["SOURCED", "LONGLIST"].includes(p.stage) && !p.decision).length },
    tranches: list(world.shortlists),
  });
  const kept = (p, filter = {}) =>
    (!filter.stages || filter.stages.includes(p.stage)) && (!filter.grades || filter.grades.includes(p.grade)) && (!filter.decisions || filter.decisions.includes(p.decision))
    && (filter.isDecided == null || !!p.decision === filter.isDecided) && (filter.isContacted == null || p.contactChannels.length > 0 === filter.isContacted)
    && (!filter.search || `${p.candidate.name} ${p.candidate.currentTitle ?? ""} ${p.candidate.currentCompany ?? ""}`.toLowerCase().includes(filter.search.toLowerCase()));

  // ─── THE ANSWERS ──────────────────────────────────────────────────────────
  const reads = {
    Workspace: () => ({ viewer: { workspace: { name: "Pretend Workspace" }, alertCounts: { unmatchedCalls: world.unmatchedCalls.length } } }),
    // The jobs screen: the open job, and (with people) a closed and an archived one for its chips.
    OpenJobs: () => ({ jobs: list([...(world.kithDraft ? [{ id: "job_9", title: "Untitled role", location: null, status: "DRAFT", createdAt: ago(0), updatedAt: ago(0), client: null, kithSearch: { status: "DRAFT" }, pipelineSummary: { total: 0, lastChangedAt: null, stages: [] } }] : []), ...(world.hasJob ? [jobRow(), ...(withPeople ? [
      { id: "job_3", title: "Customer Success Lead", location: "Manchester", status: "CLOSED", createdAt: ago(200), updatedAt: ago(90), client: null, pipelineSummary: { total: 0, lastChangedAt: null, stages: [] } },
      { id: "job_4", title: "Sales Development Representative", location: null, status: "ARCHIVED", createdAt: ago(400), updatedAt: ago(300), client: null, pipelineSummary: null },
      { id: "job_5", title: "A lead's private brief", location: null, status: "DRAFT", createdAt: ago(3), updatedAt: ago(3), client: null, kithSearch: null, pipelineSummary: null },
    ] : [])] : [])]) }),
    Clients: () => ({ companies: list(world.companies.filter(c => !c.isArchived)) }),
    JobChoices: () => ({ jobs: list([jobRow(), { id: "job_2", title: "Head of Revenue Operations", client: { name: "Harbour & Vale" } }]) }),
    Job: () => ({ job: jobRow(), users: list(TEAM) }),
    JobPeople: ({ filter }) => ({ job: { candidates: list(world.people.filter(p => kept(p, filter)).map(row)) } }),
    Person: ({ id }) => {
      const candidate = person(id);
      const here = world.people.find(p => p.candidate === candidate);
      return { candidate: candidate && { ...candidate, jobs: list(here ? [{ ...here, job: { id: job.id, title: job.title, client: null } }] : []), timelineNotes: list(candidate.timeline.map(note)) }, viewer: { user: ME }, jobs: list([jobRow()]) };
    },
    Career: ({ id }) => ({ candidate: { employments: list(person(id)?.roles ?? []) } }),
    KithSourcing: () => ({ kithIntegration: world.connection }),
    JobSearch: () => ({ job: { kithSearch: world.search, tranches: list(world.shortlists) } }),
    // The Rolodex (src/pages/rolodex/). The search and the signal chip are honoured; the other filters are not.
    Rolodex: ({ filter }) => ({ candidates: list(everyone().filter(c => !c.isArchived
      && (!filter.search || `${c.name} ${c.currentTitle ?? ""} ${c.currentCompany ?? ""}`.toLowerCase().includes(filter.search.toLowerCase()))
      && (!filter.isFavourite || c.favouritedAt)
      && (!filter.relationshipSignalKinds || world.signals.some(s => filter.relationshipSignalKinds.includes(s.kind) && (s.candidate?.id === c.id || (s.company && s.company.id === c.currentEmployer?.id))))).map(withContact)) }),
    RolodexPerson: ({ id }) => ({ candidate: person(id) ? withContact(person(id)) : null }),
    RolodexPlaces: ({ ids }) => ({ jobCandidates: list(world.people.filter(p => ids.includes(p.candidate.id)).map(p => ({ ...p, score: p.grade === "A" ? 91 : p.grade ? 70 : null, adjustedScore: null, confidence: p.grade ? "HIGH" : null, candidate: { id: p.candidate.id }, job: { id: job.id, title: job.title, companyName: null } }))) }),
    RolodexCurrentRoles: ({ ids }) => ({ candidateEmployments: list(everyone().filter(c => ids.includes(c.id)).flatMap(c => c.roles.filter(role => role.isCurrent).map(role => ({ ...role, candidate: { id: c.id } })))) }),
    RolodexSuggestedRoles: ({ ids }) => ({ candidates: list(everyone().filter(c => ids.includes(c.id)).map(c => ({ id: c.id, roleRecommendations: c.id === "c_20" ? [{ label: "Harbour & Vale — Head of Revenue Operations", score: 84, job: { id: "job_2" } }, { label: "Chief Revenue Officer", score: 61, job: null }] : [] }))) }),
    RolodexTeam: () => ({ users: list(TEAM) }),
    RolodexSignals: ({ kinds }) => ({ relationshipSignals: list(world.signals.filter(s => s.status === "OPEN" && (!kinds || kinds.includes(s.kind)))) }),
    OwnedPeople: ({ ownerIds }) => ({ candidates: list(everyone().filter(c => ownerIds.includes(c.owner?.id))) }),
    // The person view's other tabs (src/people/person/). The rich person (c_3) has something in each; everyone else has nothing.
    SuggestedRoles: ({ ids }) => ({ candidates: list([{ id: ids[0], roleRecommendations: ids[0] === "c_3" ? [{ label: "Harbour & Vale — Head of Revenue Operations", score: 84, reason: "Said on the call she wants to run a team.", job: { id: "job_2" }, jobCandidate: null }] : [] }]) }),
    PersonSignals: ({ id }) => ({ relationshipSignals: list(world.signals.filter(s => s.candidate?.id === id).map(s => ({ ...s, whatChanged: s.kind === "CANDIDATE_PROMOTED" ? "Promoted to Strategic Account Executive at Shippeo." : "Thirty months in her current role.", whyItMatters: "People often start to look around now.", recommendedAction: "Check in before the quarter ends.", detectedAt: ago(3) }))) }),
    PersonCalls: ({ id }) => ({ candidate: { id, callLinks: list(id === "c_3" ? world.calls : []) } }),
    PersonCall: ({ id }) => ({ call: { transcript: null, segments: [{ speaker: "Sam Carter", text: "What would make you move?" }, { speaker: "Alexandra", text: "A team to run, and a base closer to £110k." }], roleCheck: world.roleChecks[id] ?? null } }),
    OutreachStyles: () => ({ jobCandidate: { job: { id: job.id, outreachStyles: ["EMAIL", "LINKEDIN_NOTE", "LINKEDIN_INMAIL", "WHATSAPP"].map(channel => ({ channel, label: channel, inForce: world.styles[channel] ?? "Short, specific, no hype. One question at the end.", defaultStyle: "Short, specific, no hype. One question at the end.", isCustom: !!world.styles[channel] })) } } }),
    PersonHistory: ({ id, filter }) => {
      const entries = (world.people.find(p => p.candidate.id === id) ? [
        { id: "h_3", kind: "NOTE", occurredAt: ago(1), actor: { label: "Imogen Blake", user: TEAM[1] }, job: { id: job.id, title: job.title }, fromStage: null, toStage: null, decision: null, reason: null, noteText: "Spoke briefly. Open to a call next week.", agentName: null, agentStatus: null },
        { id: "h_2", kind: "STAGE", occurredAt: ago(3), actor: { label: "Sam Carter", user: ME }, job: { id: job.id, title: job.title }, fromStage: "SOURCED", toStage: "LONGLIST", decision: "YES", reason: "Right tenure / level", noteText: null, agentName: null, agentStatus: null },
        { id: "h_1", kind: "AGENT", occurredAt: ago(8), actor: null, job: { id: job.id, title: job.title }, fromStage: null, toStage: null, decision: null, reason: null, noteText: null, agentName: "Assessor", agentStatus: "COMPLETED" },
      ] : []).filter(e => !filter?.category || { DECISIONS: "STAGE", NOTES: "NOTE", SYSTEM: "AGENT" }[filter.category] === e.kind);
      return { candidate: { id, history: list(entries) } };
    },
    PersonShares: ({ ids }) => ({ profileShares: list(world.shares.filter(share => share.candidateId === ids[0])) }),
    JobDocuments: () => ({ job: { id: job.id, documents: list(world.jobDocuments) } }),
    JobDocumentLink: () => ({ job: { id: job.id, documents: list(world.jobDocuments) } }),
    // A job's Audit and Present tabs, and the earlier versions of its brief
    JobAudit: ({ filter }) => ({ job: { id: job.id, auditTrail: list([
      { id: "a_2", kind: "STAGE", occurredAt: ago(3), actor: { label: "Sam Carter", user: ME }, job: { id: job.id, title: job.title }, candidate: { id: "c_5", name: "Jonas Lindqvist" }, fromStage: "SOURCED", toStage: "LONGLIST", decision: "YES", reason: "Right tenure / level", noteText: null, agentName: null, agentStatus: null },
      { id: "a_1", kind: "STAGE", occurredAt: ago(7), actor: { label: "Sam Carter", user: ME }, job: { id: job.id, title: job.title }, candidate: { id: "c_7", name: "Greg Hollis" }, fromStage: "SOURCED", toStage: "REJECTED", decision: "NO", reason: "Too junior", noteText: null, agentName: null, agentStatus: null },
    ].filter(() => !filter?.category || filter.category === "DECISIONS")) } }),
    BriefVersions: () => ({ job: { id: job.id, briefRevisions: list([
      { revision: 1, isCurrent: false, summary: "The brief as first written.", createdAt: ago(41), changes: [], brief: { title: "Senior Account Executive", companyName: null, description: "Sell visibility software.", location: "London", salaryMin: null, salaryMax: null, mustHaves: [], niceToHaves: [], redFlags: [] } },
      { revision: 2, isCurrent: false, summary: "Sam Carter edited the brief.", createdAt: ago(20), changes: [{ kind: "ADDED", field: "MUST_HAVES", value: "Closed six-figure deals with UK shippers", previousValue: null }, { kind: "SET", field: "SALARY_MAX", value: "110000", previousValue: null }], brief: { title: job.title, companyName: job.companyName, description: job.description, location: job.location, salaryMin: 90000, salaryMax: 110000, mustHaves: job.mustHaves, niceToHaves: [], redFlags: [] } },
      { revision: 3, isCurrent: true, summary: null, createdAt: ago(1), changes: [], brief: { title: job.title, companyName: job.companyName, description: job.description, location: job.location, salaryMin: 90000, salaryMax: 110000, mustHaves: job.mustHaves, niceToHaves: job.niceToHaves, redFlags: [] } },
    ]) } }),
    JobShares: () => ({ profileShares: list(world.shares.length ? world.shares.map(share => ({ ...share, viewCount: 0, lastViewedAt: null, createdAt: ago(0), clientResponse: null, candidate: person(share.candidateId) })) : world.jobShares) }),
    JobPortal: () => ({ job: { id: job.id, portal: world.portal } }),
    StoredDrafts: ({ id }) => ({ jobCandidate: { id, outreachDrafts: list(world.drafts.filter(draft => draft.jobCandidate?.id === id)) } }),
    // Calls (src/pages/calls/) and Rules (src/pages/rules/)
    UnmatchedCalls: ({ filter }) => ({ unmatchedCalls: { ...list(world.unmatchedCalls.filter(call => (filter?.hasSuggestedCandidates == null || call.suggestedCandidates.length > 0 === filter.hasSuggestedCandidates) && (!filter?.sources || filter.sources.includes(call.source)) && (!filter?.search || `${call.title} ${call.participants.map(p => p.name).join(" ")}`.toLowerCase().includes(filter.search.toLowerCase())))), hasAnyCallArrived: world.callsEverArrived } }),
    MatchedCalls: () => ({ calls: list(world.calls.map(link => ({ ...link.call, preview: link.call.summary, links: list([{ candidate: { id: "c_3", name: "Alexandra Whitfield-Montgomery" } }]) }))) }),
    UnmatchedCallTranscript: () => ({ unmatchedCall: { transcript: "A short call.", segments: [{ speaker: "Sam Carter", text: "Thanks for making time." }] } }),
    CallPeople: ({ search }) => ({ candidates: list(everyone().filter(c => c.name.toLowerCase().includes(search.toLowerCase()))) }),
    JobCallSuggestions: () => ({ job: { id: job.id, callSuggestions: list(world.callSuggestions) } }),
    Rules: () => ({ viewer: { recruiterFramework: world.rules } }),
    // Activity (src/pages/activity/): what was logged since a time, people by name, and who is signed in.
    Activity: ({ from }) => ({ touches: list(world.touches.filter(touch => touch.occurredAt >= from)) }),
    ActivityPeople: ({ search }) => ({ people: list(everyone().filter(c => c.name.toLowerCase().includes(search.toLowerCase())).map(c => ({ id: `person_${c.id}`, name: c.name, title: c.currentTitle, company: c.currentCompany ? { name: c.currentCompany } : null }))) }),
    ActivityMe: () => ({ viewer: { user: ME } }),
    // A person's Activity tab: what is logged with one candidate. Every pretend candidate has a person, `person_<their id>`.
    PersonActivity: ({ id }) => { const touches = list(world.touches.filter(touch => touch.person.id === `person_${id}`)); return { candidate: { person: { touches }, touches } }; },
    // Leads (src/pages/leads/): the open ones, the finished ones, who may not be messaged, and one lead's activity and notes.
    Leads: ({ stages }) => ({ opportunities: list(world.leads.filter(one => stages.includes(one.stage)).map(leadRow)) }),
    LeadsFinished: ({ stages }) => ({ opportunities: list(world.leads.filter(one => stages.includes(one.stage)).map(leadRow)) }),
    LeadRestrictions: () => ({ restrictions: list(world.restrictions) }),
    LeadActivity: ({ id }) => ({ opportunity: leadOf(id) ? { touches: list(world.touches.filter(touch => touch.opportunityId === id)), contacts: list(leadOf(id).contacts.map(part => ({ person: { touches: list(world.touches.filter(touch => touch.person.id === part.personId)) } }))) } : null }),
    LeadSummary: ({ id }) => ({ opportunity: leadOf(id) ? { summary: leadOf(id).summary } : null }),
    // To contact (src/pages/toContact/): places on the open job, narrowed as Kith ATS narrows them by the last contact and the next step.
    ToContact: ({ filter }) => ({ jobCandidates: list(world.people.filter(p => {
      const last = lastContactOf(`person_${p.candidate.id}`, p.candidate);
      return (!filter.jobStatuses || filter.jobStatuses.includes(job.status)) && (!filter.stages || filter.stages.includes(p.stage))
        && (filter.isAwaitingReply == null || !!last?.isAwaitingReply === filter.isAwaitingReply)
        && (filter.hasContact == null || !!last === filter.hasContact)
        && (!filter.lastContactBefore || (!!last && last.occurredAt < filter.lastContactBefore))
        && (!filter.nextActionDueBefore || (!!p.nextActionDueAt && p.nextActionDueAt < filter.nextActionDueBefore));
    }).map(p => ({ ...p, job: { id: job.id, title: job.title, client: job.client }, candidate: { ...withContact(p.candidate), employments: list(p.candidate.roles.filter(role => role.isCurrent)) } }))) }),
    // Who a client has asked to meet and nobody has contacted since, newest answer first. The request's filter is written into it
    // (`isAwaitingIntroduction: true`), so it is applied here by name.
    IntroductionsWanted: ({ first }) => ({ presentations: list(world.presentations.map(presentationRow).filter(shown => shown.isAwaitingIntroduction).slice(0, first)) }),
    // The follow-ups and introductions still waiting, newest first. The request's filter is written into it (`statuses: [DRAFT], kinds: [FOLLOW_UP, INTRODUCTION]`), so it is applied here by name.
    FollowUpDrafts: ({ first }) => {
      if (world.draftsDown) throw Object.assign(new Error("The drafts could not be read. Try again."), { code: "INTERNAL_SERVER_ERROR" });
      return { outreachDrafts: list(world.drafts.filter(draft => ["FOLLOW_UP", "INTRODUCTION"].includes(draft.kind) && draft.status === "DRAFT").slice(0, first)) };
    },
    // Placements (src/pages/placements/)
    Placements: ({ filter }) => ({ jobCandidates: list(world.people.filter(p => filter.stages.includes(p.stage) && (!filter.jobIds || filter.jobIds.includes(job.id))).map(p => ({ ...p, job: { id: job.id, title: job.title, companyName: job.client?.name ?? null } }))), users: list(TEAM) }),
    // Clients (src/pages/clients/)
    ClientCompanies: () => ({ companies: list(world.companies) }),
    ClientContacts: () => ({ clientContacts: list(world.clientContacts) }),
    ClientJobs: () => ({ jobs: list(world.hasJob && job.client ? [jobRow()] : []) }),
    ClientPitches: () => ({ pitchPages: list(world.pitches) }),
    ClientFeatures: () => ({ viewer: { workspace: { enabledFeatures: ["BUSINESS_DEVELOPMENT"] } } }),
    PitchForEdit: ({ id }) => ({ pitchPage: world.pitches.find(p => p.id === id) ?? null }),
    // tools/check.mjs's own reads
    Cast: () => ({ jobs: list(world.hasJob ? [{ ...job, candidates: list(world.people) }] : []), companies: list(world.companies.filter(c => !c.isArchived).slice(0, 1)), pitchPages: list(world.pitches.slice(0, 1)) }),
    Stages: () => ({ job: { candidates: list(world.people) } }),
  };
  const writes = {
    StartFromBrief: input => {
      world.briefs.push(input);
      if (world.brief === "refused") throw Object.assign(new Error("startKithSearchFromBrief can't be run by an app signed in with Kith."), { code: "FORBIDDEN" });
      if (world.brief === "down") throw Object.assign(new Error("KITH failed. Try again."), { code: "UPSTREAM_FAILED" });
      return { startKithSearchFromBrief: { searchId: "s_9", searchUrl: "https://kith.example/app/s_9" } };
    },
    StartSearch: input => {
      world.started.push(input.jobId);
      if (world.startFails) return { startKithSearch: { outcome: "FAILED", error: "Kith did not answer.", kithSearch: null } };
      world.search = { status: "SOURCING", searchUrl: "https://kith.example/searches/s_1", replyUrl: "https://kith.example/searches/s_1?reply=1", question: null };
      return { startKithSearch: { outcome: "STARTED", error: null, kithSearch: world.search } };
    },
    Move: input => {
      const p = place(input.jobCandidateId);
      if (p.stage !== input.stage) Object.assign(p, { stage: input.stage }, input.stage === "DECLINED" ? { decision: null, decisionReason: input.reason ?? null } : {});
      return { moveJobCandidate: { jobCandidate: changed(p) } };
    },
    Decide: input => {
      const p = place(input.jobCandidateId);
      Object.assign(p, { decision: input.decision, decisionReason: input.reason ?? null, decidedAt: ago(0), decidedBy: ME, stage: input.decision === "NO" ? "REJECTED" : input.contactedVia ? "CONTACTED" : p.stage === "SOURCED" ? "LONGLIST" : p.stage });
      if (input.contactedVia) p.contactChannels = [...p.contactChannels, { channel: input.contactedVia, lastContactedAt: ago(0) }];
      return { decideJobCandidate: { jobCandidate: changed(p) } };
    },
    RecordContact: input => {
      const p = place(input.jobCandidateId);
      p.contactChannels = [...p.contactChannels.filter(contact => contact.channel !== input.channel), { channel: input.channel, lastContactedAt: ago(0) }];
      if (["SOURCED", "LONGLIST"].includes(p.stage)) p.stage = "CONTACTED";
      return { recordCandidateContact: { jobCandidate: changed(p) } };
    },
    SetFavourite: (input, query) => {
      const candidate = person(input.candidateId);
      candidate.favouritedAt = query.includes("unfavouriteCandidate") ? null : candidate.favouritedAt ?? ago(0);
      return { favouriteCandidate: { candidate }, unfavouriteCandidate: { candidate } };
    },
    AddNote: input => {
      const added = { id: `n_${world.sent.length}`, source: input.source, text: input.note, writtenAt: ago(0), author: ME, agentName: null, externalAuthorName: null, jobId: input.jobId ?? null };
      person(input.candidateId).timeline.unshift(added);
      return { addCandidateNote: { candidateNote: added } };
    },
    DeleteNote: input => {
      for (const p of world.people) p.candidate.timeline = p.candidate.timeline.filter(n => n.id !== input.candidateNoteId);
      return { deleteCandidateNote: { deletedCandidateNoteId: input.candidateNoteId } };
    },
    SetAvailability: input => { const candidate = person(input.candidateId); candidate.availability = input.availability; return { updateCandidate: { candidate } }; },
    Transfer: input => { if (input.removeFromSource) world.people = world.people.filter(p => p.id !== input.jobCandidateId); return { transferJobCandidate: { wasAdded: true } }; },
    RenameJob: input => { job.title = input.title; job.briefRevision += 1; return { editJobBrief: { job } }; },
    EditBriefRules: ({ jobId, baseRevision, ...lists }) => { Object.assign(job, lists); job.briefRevision += 1; return { editJobBrief: { job } }; },
    SetJobClient: input => { job.client = world.companies.find(c => c.id === input.companyId) ?? { id: "co_new", name: input.companyName, logoUrl: null }; return { setJobClient: { job } }; },
    ArchiveJob: input => { job.status = input.status; return { setJobStatus: { job } }; },
    SetTags: input => { const candidate = person(input.candidateId); candidate.tags = input.tags; return { updateCandidate: { candidate } }; },
    AddContact: input => {
      const candidate = somebody(30 + world.contacts.length, input.description.split(/[,.]/)[0].trim().slice(0, 60) || "New contact", { notes: input.description, source: "description" }).candidate;
      world.contacts.push(candidate);
      return { addCandidateFromDescription: { wasCreated: true, candidate } };
    },
    SnoozeSignal: input => ({ snoozeRelationshipSignal: { relationshipSignal: Object.assign(world.signals.find(s => s.id === input.relationshipSignalId), { status: "SNOOZED" }) } }),
    DismissSignal: input => ({ dismissRelationshipSignal: { relationshipSignal: Object.assign(world.signals.find(s => s.id === input.relationshipSignalId), { status: "DISMISSED" }) } }),
    ActOnSignal: input => ({ markRelationshipSignalActedOn: { relationshipSignal: Object.assign(world.signals.find(s => s.id === input.relationshipSignalId), { status: "ACTED" }) } }),
    AddCompany: input => { const added = company(`co_${20 + world.companies.length}`, input.name, { ...input, createdAt: ago(0) }); world.companies.push(added); return { addCompany: { company: added } }; },
    UpdateCompany: ({ companyId, ...fields }) => ({ updateCompany: { company: Object.assign(world.companies.find(c => c.id === companyId), fields) } }),
    ArchiveCompany: input => ({ archiveCompany: { company: Object.assign(world.companies.find(c => c.id === input.companyId), { isArchived: true }) } }),
    RestoreCompany: input => ({ restoreCompany: { company: Object.assign(world.companies.find(c => c.id === input.companyId), { isArchived: false }) } }),
    AddClientContact: ({ companyId, ...fields }) => { const added = { id: `cc_${10 + world.clientContacts.length}`, company: { id: companyId }, updatedAt: ago(0), ...fields }; world.clientContacts.push(added); return { addClientContact: { clientContact: added } }; },
    UpdateContact: ({ clientContactId, ...fields }) => ({ updateClientContact: { clientContact: Object.assign(world.clientContacts.find(c => c.id === clientContactId), fields) } }),
    MarkPitchSent: input => ({ markPitchPageSent: { pitchPage: Object.assign(world.pitches.find(p => p.id === input.pitchPageId), { status: "SENT", sentAt: ago(0) }) } }),
    RevokePitch: input => ({ revokePitchPage: { pitchPage: Object.assign(world.pitches.find(p => p.id === input.pitchPageId), { status: "REVOKED" }) } }),
    ConvertPitch: input => ({ convertPitchPageToJob: { job: Object.assign(world.pitches.find(p => p.id === input.pitchPageId), { status: "WON", job: { id: job.id } }).job } }),
    ReadRoleText: () => ({ parseBriefText: { brief: { ...pitchRole, title: "Head of Revenue Operations (read)" } } }),
    ReadRoleLink: () => ({ parseBriefUrl: { brief: pitchRole } }),
    DraftPitchMessage: input => ({ draftPitchMessage: { message: `Hi, I put together ${input.candidateCount} people worth considering for your ${input.title} role.` } }),
    UpdatePitch: ({ pitchPageId, role, senderTitle, ...fields }) => ({ updatePitchPage: { pitchPage: Object.assign(world.pitches.find(p => p.id === pitchPageId), fields, { role: { ...role }, sender: { title: senderTitle } }) } }),
    StartRoleCheck: input => { world.roleChecks[input.callId] = { status: "COMPLETED", matches: [{ grade: "B", reason: "Wants to run a team.", job: { id: "job_2", title: "Head of Revenue Operations" } }] }; return { startCallRoleCheck: { call: { id: input.callId } } }; },
    UnlinkCall: input => { world.calls = world.calls.filter(link => link.call.id !== input.callId); return { unlinkCallFromCandidate: { call: { id: input.callId } } }; },
    DraftOutreach: input => ({ draftOutreach: { subject: "A Senior AE role in London", message: `Hi, I am working on a role I think fits what you do today. Worth a short call? (${input.channel})`, tone: "Direct, warm" } }),
    SetOutreachStyle: input => { world.styles[input.channel] = input.style; return { setOutreachStyle: { job: { id: input.jobId } } }; },
    CreateShare: input => { const share = { id: `sh_${world.shares.length + 1}`, url: `https://ats.example/p/tok${world.shares.length + 1}`, status: "ACTIVE", isAnonymised: input.isAnonymised, clientNote: input.clientNote, job: input.jobId ? { id: input.jobId } : null, candidateId: input.candidateId }; world.shares.push(share); return { createProfileShare: { profileShare: share } }; },
    UpdateShare: input => ({ updateProfileShare: { profileShare: Object.assign(world.shares.find(share => share.id === input.profileShareId), { clientNote: input.clientNote }) } }),
    // Files: server.mjs asks where one goes (AppUpload), sends the bytes there, and the page then names the key.
    AppUpload: input => ({ createUploadUrl: { key: `uploads/${input.filename}`, uploadUrl: `${world.storage}/${encodeURIComponent(input.filename)}?signed=1` } }),
    AttachDocument: input => { const document = { id: `d_${world.sent.length}`, filename: input.filename, sizeBytes: null, kind: "OTHER", summary: null, uploadedAt: ago(0) }; const candidate = person(input.candidateId); candidate.documents = list([...candidate.documents.edges.map(edge => edge.node), document]); return { attachCandidateDocument: { candidateDocument: document, changedFields: [] } }; },
    ReanalyseDocument: input => ({ reanalyseCandidateDocument: { candidateDocument: { id: input.candidateDocumentId } } }),
    AddContactFromCv: input => { const candidate = somebody(40 + world.contacts.length, input.filename.replace(/\.[a-z]+$/i, ""), { source: "cv" }).candidate; world.contacts.push(candidate); return { addCandidateFromCv: { wasCreated: true, candidate } }; },
    AddJobDocument: input => { const document = { id: `jd_${world.jobDocuments.length + 1}`, filename: input.filename, kind: input.kind, sizeBytes: null, summary: "Read and merged into the brief.", isProcessing: false, uploadedAt: ago(0), downloadUrl: null }; world.jobDocuments.push(document); return { addJobDocument: { document } }; },
    DeleteJobDocument: input => { world.jobDocuments = world.jobDocuments.filter(document => document.id !== input.documentId); return { deleteJobDocument: { deletedJobDocumentId: input.documentId } }; },
    AttachCall: input => { world.unmatchedCalls = world.unmatchedCalls.filter(call => call.id !== input.unmatchedCallId); return { attachUnmatchedCall: { unmatchedCall: { id: input.unmatchedCallId, status: "ATTACHED" } } }; },
    AttachCallToNew: input => { world.unmatchedCalls = world.unmatchedCalls.filter(call => call.id !== input.unmatchedCallId); return { attachUnmatchedCallToNewCandidate: { unmatchedCall: { id: input.unmatchedCallId, status: "ATTACHED" } } }; },
    DismissCall: input => { world.unmatchedCalls = world.unmatchedCalls.filter(call => call.id !== input.unmatchedCallId); return { dismissUnmatchedCall: { unmatchedCall: { id: input.unmatchedCallId, status: "DISMISSED" } } }; },
    LinkCall: () => ({ linkCallToCandidate: { callLink: { id: "cl_9" } } }),
    DismissCallSuggestion: input => ({ dismissJobCallSuggestion: { suggestion: Object.assign(world.callSuggestions.find(s => s.candidate.id === input.candidateId), { status: "DISMISSED", dismissedAt: ago(0) }) } }),
    ReopenCallSuggestion: input => ({ reopenJobCallSuggestion: { suggestion: Object.assign(world.callSuggestions.find(s => s.candidate.id === input.candidateId), { status: "OPEN", dismissedAt: null }) } }),
    ConfigurePortal: ({ jobId, expectedVersion, ...changes }) => { world.portal = { id: "portal_1", url: "https://ats.example/portal/tokA", version: `v${Number(world.portal?.version.slice(1) ?? 0) + 1}`, isEnabled: true, isAnonymised: false, candidateCount: 1, ...(world.portal ?? {}), ...changes }; return { configureJobPortal: { portal: world.portal } }; },
    ReplacePortalLink: () => { world.portal = { ...world.portal, url: "https://ats.example/portal/tokB" }; return { replaceJobPortalLink: { portal: world.portal } }; },
    PauseShare: input => ({ pauseProfileShare: { profileShare: Object.assign(world.jobShares.find(s => s.id === input.profileShareId) ?? {}, { status: "PAUSED" }) } }),
    ResumeShare: input => ({ resumeProfileShare: { profileShare: Object.assign(world.jobShares.find(s => s.id === input.profileShareId) ?? {}, { status: "ACTIVE" }) } }),
    ArchiveShare: input => ({ archiveProfileShare: { profileShare: Object.assign(world.jobShares.find(s => s.id === input.profileShareId) ?? {}, { status: "ARCHIVED" }) } }),
    // A stored draft's status. As Kith ATS does: only a follow-up or an introduction that was sent or dismissed goes back to waiting, and never while another one waits for the same person and context.
    ReviewDraft: input => {
      const draft = world.drafts.find(d => d.id === input.outreachDraftId);
      if (!draft) throw Object.assign(new Error("No such draft."), { code: "NOT_FOUND" });
      if (input.status === "DRAFT") {
        if (!["FOLLOW_UP", "INTRODUCTION"].includes(draft.kind) || !["SENT", "DISMISSED"].includes(draft.status)) throw Object.assign(new Error("Only a follow-up or an introduction that was sent or dismissed can be put back."), { code: "INVALID_INPUT" });
        if (world.drafts.some(other => other !== draft && other.status === "DRAFT" && sameContext(other, draft))) throw Object.assign(new Error("Another follow-up is already waiting."), { code: "OUTREACH_DRAFT_ALREADY_WAITING" });
      }
      Object.assign(draft, { status: input.status, approvedAt: input.status === "APPROVED" ? draft.approvedAt ?? ago(0) : draft.approvedAt, sentAt: input.status === "SENT" ? draft.sentAt ?? ago(0) : input.status === "DRAFT" ? null : draft.sentAt });
      return { reviewOutreachDraft: { outreachDraft: draft } };
    },
    // The next message to someone, drafted and kept. The words are fixed and say what they are: no model is asked. As Kith ATS does, it takes
    // exactly one of a place on a job and an opportunity, refuses someone a do-not-message rule covers, and lets one follow-up wait for a person
    // and context at a time: the one that was waiting is dismissed.
    DraftFollowUp: input => {
      const refuse = (code, message) => Object.assign(new Error(message), { code });
      if (!!input.jobCandidateId === !!input.opportunityId) throw refuse("INVALID_INPUT", "Give a place on a job or an opportunity, and not both.");
      const p = input.jobCandidateId ? place(input.jobCandidateId) : null, on = input.opportunityId ? leadOf(input.opportunityId) : null;
      if (!p && !on) throw refuse("NOT_FOUND", "No such place or opportunity.");
      const who = p ? (`person_${p.candidate.id}` === input.personId ? p.candidate : null) : (on.contacts.some(part => part.personId === input.personId) ? world.leadPeople.find(one => one.id === input.personId) : null);
      if (!who) throw refuse("INVALID_INPUT", "That person is not on that place or opportunity.");
      const covered = [input.personId, p?.candidate.currentEmployer?.id, on?.company.id].filter(Boolean);
      if (world.restrictions.some(rule => covered.includes(rule.person?.id) || covered.includes(rule.company?.id))) throw refuse("RESTRICTION_IN_FORCE", "A do-not-message rule in force covers this person. Nothing was drafted.");
      const draft = storedDraft(`od_${world.drafts.length + 1}`, input.personId, {
        kind: "FOLLOW_UP", channel: input.channel, reason: input.reason?.trim() || null, jobCandidate: p ? { id: p.id } : null, opportunity: on ? { id: on.id } : null,
        subject: input.channel === "EMAIL" ? "A pretend follow-up" : null,
        body: `Hi ${who.name.split(" ")[0]}, this is a pretend follow-up. The pretend Kith ATS wrote it for the check, with no model: a real one is written from the person, the job or lead, and your last messages.`,
      });
      for (const waiting of world.drafts) if (waiting.kind === "FOLLOW_UP" && waiting.status === "DRAFT" && sameContext(waiting, draft)) waiting.status = "DISMISSED";
      world.drafts.unshift(draft);
      return { draftFollowUp: { draft } };
    },
    // Your message to someone a client has asked to meet, drafted and kept. Fixed words that say what they are: no model is asked. As Kith ATS
    // does, it takes a presentation whose answer is `WANTS_INTRO`, refuses someone a do-not-message rule covers, stores the draft as an
    // introduction to the person shown about the presentation's opportunity (never a place on a job), and lets one wait at a time.
    DraftIntroduction: input => {
      const refuse = (code, message) => Object.assign(new Error(message), { code });
      const found = world.presentations.find(one => one.id === input.presentationId);
      if (!found) throw refuse("NOT_FOUND", "No such presentation.");
      const shown = presentationRow(found);
      if (shown.response !== "WANTS_INTRO") throw refuse("INVALID_INPUT", "The buyer has not asked for an introduction.");
      const covered = [shown.person.id, shown.candidate.currentEmployer?.id].filter(Boolean);
      if (world.restrictions.some(rule => covered.includes(rule.person?.id) || covered.includes(rule.company?.id))) throw refuse("RESTRICTION_IN_FORCE", "A do-not-message rule in force covers this person. Nothing was drafted.");
      const draft = storedDraft(`od_${world.drafts.length + 1}`, shown.person.id, {
        kind: "INTRODUCTION", channel: input.channel, presentationId: found.id, opportunity: shown.opportunity ? { id: shown.opportunity.id } : null,
        subject: input.channel === "EMAIL" ? "A pretend introduction" : null,
        body: `Hi ${shown.person.name.split(" ")[0]}, this is a pretend introduction. The pretend Kith ATS wrote it for the check, with no model: a real one says who would like to meet you and about which role, and asks for a time to talk.`,
      });
      for (const waiting of world.drafts) if (waiting.status === "DRAFT" && sameContext(waiting, draft)) waiting.status = "DISMISSED";
      world.drafts.unshift(draft);
      return { draftIntroduction: { draft } };
    },
    ReadRoleFile: () => ({ parseBriefUpload: { brief: { ...pitchRole, title: "Head of Revenue Operations (from a file)" } } }),
    SavePlacement: ({ jobCandidateId, expectedVersion, ownerId, ...terms }) => {
      const p = place(jobCandidateId);
      if (p.placementVersion !== expectedVersion) throw Object.assign(new Error("The placement changed."), { code: "STALE_VERSION" });
      Object.assign(p, terms, ownerId === undefined ? {} : { owner: TEAM.find(user => user.id === ownerId) ?? null }, { placementVersion: `pv${Number(p.placementVersion.slice(2)) + 1}` });
      return { updatePlacement: { jobCandidate: p } };
    },
    // As Kith ATS does: the same `externalId` from the same `externalSource` is stored once for a person.
    LogTouch: input => {
      const personId = input.personId ?? `person_${input.candidateId}`; // named by their person, or as a candidate
      const held = world.touches.find(touch => touch.person.id === personId && touch.externalSource === input.externalSource && touch.externalId === input.externalId);
      if (held) return { recordTouch: { wasCreated: false, touch: { id: held.id } } };
      const who = everyone().find(c => `person_${c.id}` === personId) ?? world.leadPeople.find(one => one.id === personId);
      const touch = { id: `t_logged_${world.sent.length}`, channel: input.channel, direction: input.direction, occurredAt: input.occurredAt ?? ago(0), body: input.body ?? null, author: TEAM.find(user => user.id === input.authorId) ?? null, authorName: null,
        person: { id: personId, name: who?.name ?? "Somebody" }, company: who?.currentCompany ? { name: who.currentCompany } : null, job: input.jobId ? { id: input.jobId, title: job.title } : null, externalSource: input.externalSource ?? null, externalId: input.externalId ?? null, opportunityId: input.opportunityId ?? null };
      world.touches.push(touch);
      return { recordTouch: { wasCreated: true, touch: { id: touch.id } } };
    },
    UndoTouch: input => { world.touches = world.touches.filter(touch => touch.id !== input.touchId); return { deleteTouch: { deletedTouchId: input.touchId } }; },
    // What to do next with someone on a job, and when. Refused when the place has changed since it was read, as Kith ATS refuses.
    SetNextStep: input => {
      const p = place(input.jobCandidateId);
      if (p.version !== input.expectedVersion) throw Object.assign(new Error("The place changed."), { code: "STALE_VERSION" });
      Object.assign(p, { nextAction: input.nextAction ?? null, nextActionDueAt: input.nextActionDueAt ?? null });
      return { updateJobCandidateFollowUp: { jobCandidate: changed(p) } };
    },
    // Leads. A lost lead needs a reason, as in Kith ATS.
    MoveLead: input => {
      if (input.stage === "LOST" && !input.lostReason?.trim()) throw Object.assign(new Error("Say why the lead was lost."), { code: "BAD_USER_INPUT" });
      Object.assign(leadOf(input.opportunityId), { stage: input.stage, lostReason: input.stage === "LOST" ? input.lostReason : null });
      return { moveOpportunityStage: { opportunity: { id: input.opportunityId } } };
    },
    UpdateLead: ({ opportunityId, ...fields }) => { Object.assign(leadOf(opportunityId), fields); return { updateOpportunity: { opportunity: { id: opportunityId } } }; },
    LeadCompany: input => { const added = company(`co_${40 + world.companies.length}`, input.name, { ...input, createdAt: ago(0) }); world.companies.push(added); return { addCompany: { company: added } }; },
    CreateLead: input => { const added = { ...lead(`op_${10 + world.leads.length}`, world.companies.find(c => c.id === input.companyId), "", "IDENTIFIED"), name: input.name, createdAt: ago(0) }; world.leads.push(added); return { createOpportunity: { opportunity: { id: added.id } } }; },
    LeadContact: ({ companyId, ...fields }) => {
      const who = { id: `person_l_${10 + world.leadPeople.length}`, name: fields.name, title: fields.role ?? null, linkedinUrl: fields.linkedinUrl ?? null, emails: fields.email ? [{ email: fields.email }] : [], phones: fields.phone ? [fields.phone] : [] };
      world.leadPeople.push(who);
      world.clientContacts.push({ id: `cc_${10 + world.clientContacts.length}`, company: { id: companyId }, updatedAt: ago(0), phone: null, email: null, linkedinUrl: null, role: null, ...fields });
      return { addClientContact: { clientContact: { person: { id: who.id } } } };
    },
    PutOnLead: input => { leadOf(input.opportunityId).contacts.push({ role: input.role, personId: input.personId }); return { addOpportunityContact: { wasCreated: true } }; },
    SetArchived: (input, query) => { const candidate = person(input.candidateId); candidate.isArchived = query.includes("archiveCandidate("); return { archiveCandidate: { candidate }, restoreCandidate: { candidate } }; },
  };

  world.answer = (query, variables) => {
    const name = /^\s*(?:query|mutation)\s+(\w+)/.exec(query)?.[1];
    // Refused before anything runs, whatever the request is called and whether or not it has an answer below.
    const refused = refusedCall(query);
    if (refused) return { data: null, errors: [{ message: `${refused} can't be run by an app signed in with Kith. The person does it in Kith ATS. Nothing was run.`, path: [refused], extensions: { code: "FORBIDDEN" } }] };
    // A read or a write that throws with a `code` is refused as Kith ATS refuses: no data, the error and its code.
    const refusal = error => { if (!error.code) throw error; return { data: null, errors: [{ message: error.message, extensions: { code: error.code } }] }; };
    if (reads[name]) {
      try { return { data: reads[name](variables ?? {}) }; }
      catch (error) { return refusal(error); }
    }
    if (writes[name]) {
      world.sent.push({ name, input: variables?.input });
      try { return { data: writes[name](variables?.input ?? {}, query) }; }
      catch (error) { return refusal(error); }
    }
    return { errors: [{ message: `The pretend Kith ATS has no answer for "${name ?? query.slice(0, 60)}". Add one to tools/pretend.mjs.` }] };
  };
  return world;
}
