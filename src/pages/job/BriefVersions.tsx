// "N earlier versions" under the job's brief: every change to a brief (an
// edit, a document, the client in Kith Sourcing) makes a new version, and
// grading uses the current one. This lists the ones before it, newest first,
// each with what it changed. Recruit UI's JobBriefCard and JobBriefChanges draw them.
import { useState } from "react";
import { JobBriefCard } from "@recruiteros/recruit-ui/recruit/job-brief-card";
import { JobBriefChanges } from "@recruiteros/recruit-ui/recruit/job-brief-changes";
import { jobBriefView, type JobBriefChange } from "@recruiteros/recruit-ui/recruit/job-brief-view";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { Loading } from "@epicbagel/saas-kit/primitives/loading";
import { ResponsiveDialog, ResponsiveDialogBody, ResponsiveDialogContent, ResponsiveDialogDescription, ResponsiveDialogHeader, ResponsiveDialogTitle } from "@epicbagel/saas-kit/primitives/responsive-dialog";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { gql, useLoad } from "../../api";

interface Change { kind: "ADDED" | "REMOVED" | "SET" | "CLEARED"; field: string; value: string | null; previousValue: string | null }
interface Revision {
  revision: number; isCurrent: boolean; summary: string | null; createdAt: string; changes: Change[];
  brief: { title: string; companyName: string | null; description: string | null; location: string | null; salaryMin: number | null; salaryMax: number | null; mustHaves: string[]; niceToHaves: string[]; redFlags: string[] };
}
const REVISIONS = `query BriefVersions($id: ID!) {
  job(id: $id) { id briefRevisions(last: 30) { edges { node {
    revision isCurrent summary createdAt changes { kind field value previousValue }
    brief { title companyName description location salaryMin salaryMax mustHaves niceToHaves redFlags }
  } } } }
}`;

// ─── THE WORDS ──────────────────────────────────────────────────────────────
// A field as a change line names it mid-sentence ("Added must-have: …"), and a list's name for several entries.
const FIELDS: Record<string, string> = {
  TITLE: "role", COMPANY_NAME: "company", DESCRIPTION: "role description", LOCATION: "location", SALARY_MIN: "minimum salary", SALARY_MAX: "maximum salary",
  MUST_HAVES: "must-have", NICE_TO_HAVES: "nice-to-have", RED_FLAGS: "red flag", TARGET_COMPANY_TYPES: "target company type", TARGET_COMPANIES: "target company", DOCUMENTS: "document",
  ON_TARGET_EARNINGS: "OTE", QUOTA: "quota", EQUITY: "equity", AVERAGE_DEAL_SIZE: "average deal size", BIGGEST_DEAL: "biggest deal", SALES_CYCLE: "sales cycle", SALES_MOTION: "sales motion",
  FOUNDED_YEAR: "founding year", HEADCOUNT: "headcount", HEADQUARTERS: "HQ", RECURRING_REVENUE: "ARR history", TEAM_DISTRIBUTION: "team distribution",
};
const PLURALS: Record<string, string> = { MUST_HAVES: "must-haves", NICE_TO_HAVES: "nice-to-haves", RED_FLAGS: "red flags", TARGET_COMPANY_TYPES: "target company types", TARGET_COMPANIES: "target companies", DOCUMENTS: "documents" };

/** A version's changes as Recruit UI's change lines take them. */
const lines = (changes: Change[]): JobBriefChange[] => changes.map((change, index) => {
  const shown = { id: String(index), field: FIELDS[change.field] ?? change.field.toLowerCase().replace(/_/g, " "), ...(change.field === "DESCRIPTION" ? { prose: true } : {}) };
  return change.kind === "ADDED" || change.kind === "REMOVED"
    ? { ...shown, kind: change.kind === "ADDED" ? "added" as const : "removed" as const, fieldPlural: PLURALS[change.field], item: change.value ?? "" }
    : { ...shown, kind: change.kind === "SET" ? "set" as const : "cleared" as const, from: change.previousValue ?? undefined, to: change.value ?? undefined };
});

export function BriefVersions({ jobId, revision }: { jobId: string; /** The brief's current version: there are `revision - 1` before it. */ revision: number }) {
  const [open, setOpen] = useState(false);
  if (revision < 2) return null;
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>{revision - 1} earlier {revision === 2 ? "version" : "versions"}</Button>
      {open ? <Versions jobId={jobId} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function Versions({ jobId, onClose }: { jobId: string; onClose: () => void }) {
  const read = useLoad(async () => ((await gql<{ job: { briefRevisions: { edges: { node: Revision }[] } } | null }>(REVISIONS, { id: jobId })).job?.briefRevisions.edges.map(edge => edge.node) ?? []).filter(version => !version.isCurrent).sort((a, b) => b.revision - a.revision), [jobId]);
  return (
    <ResponsiveDialog open onOpenChange={isOpen => { if (!isOpen) onClose(); }}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader align="start">
          <ResponsiveDialogTitle>Earlier versions of the brief</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>Every change to the brief (an edit, a document, the client in Kith) makes a new version. Sourcing and grading use the current one.</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          {read.loading ? <Loading />
            : read.error ? <EmptyState variant="error" size="sm" title="Earlier versions couldn't be loaded" description="Close this and try again." />
            : !read.data?.length ? <EmptyState variant="empty" size="sm" title="No earlier versions yet" description="The brief has had one version so far." />
            : (
              <Stack gap="lg">
                {read.data.map(version => (
                  <Stack key={version.revision} gap="sm">
                    {version.summary ? <Text size="xs" tone="muted">{version.summary}</Text> : null}
                    <JobBriefCard
                      {...jobBriefView({ roleTitle: version.brief.title, companyName: version.brief.companyName, roleDescription: version.brief.description, location: version.brief.location, salaryMin: version.brief.salaryMin, salaryMax: version.brief.salaryMax, mustHaves: version.brief.mustHaves, niceToHaves: version.brief.niceToHaves, redFlags: version.brief.redFlags }, { title: "generic", current: false })}
                      presentation="preview"
                      // The dialog is titled; each earlier version is a one-line strip that opens to its card.
                      hideTitle
                      titleLevel={3}
                      version={{ number: version.revision, current: false }}
                    />
                    <JobBriefChanges version={version.revision} changes={lines(version.changes)} />
                  </Stack>
                ))}
              </Stack>
            )}
        </ResponsiveDialogBody>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
