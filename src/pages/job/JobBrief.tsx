// The job's brief: the role, what it pays and where, and the three lists that
// people are graded against (must-haves, nice-to-haves, red flags). The lists
// are changed in place; each save is a new version of the brief, and Kith ATS
// grades against the current one. Recruit UI's JobBriefCard draws it.
import { JobBriefCard } from "@recruiteros/recruit-ui/recruit/job-brief-card";
import { jobBriefView, type JobBriefRuleKind } from "@recruiteros/recruit-ui/recruit/job-brief-view";
import { ApiError, gql } from "../../api";
import { BriefVersions } from "./BriefVersions";

export interface Brief {
  id: string; title: string; briefRevision: number; companyName: string | null; description: string | null; location: string | null;
  salaryMin: number | null; salaryMax: number | null; mustHaves: string[]; niceToHaves: string[]; redFlags: string[];
}
/** What the job screen asks for to draw the brief. */
export const BRIEF_FIELDS = `briefRevision companyName description salaryMin salaryMax mustHaves niceToHaves redFlags`;

const EDIT = `mutation EditBriefRules($input: EditJobBriefInput!) { editJobBrief(input: $input) { job { id briefRevision } } }`;
const LISTS: Record<JobBriefRuleKind, string> = { mustHaves: "must-haves", niceToHaves: "nice-to-haves", redFlags: "red flags" };

export function JobBrief({ job, onChanged, say }: { job: Brief; onChanged: () => Promise<unknown>; say: (problem: string | null) => void }) {
  async function saveList(kind: JobBriefRuleKind, items: string[]) {
    say(null);
    try { await gql(EDIT, { input: { jobId: job.id, baseRevision: job.briefRevision, [kind]: items.map(item => item.trim()).filter(Boolean) } }); }
    catch (caught) {
      say(caught instanceof ApiError && caught.code === "BRIEF_CONFLICT" ? `The brief changed since you opened it, so your ${LISTS[kind]} weren't saved. It has been reloaded: make your change again.` : `Couldn't save ${LISTS[kind]}`);
    }
    await onChanged();
  }
  return (
    <JobBriefCard
      {...jobBriefView({ roleTitle: job.title, companyName: job.companyName, roleDescription: job.description, location: job.location, salaryMin: job.salaryMin, salaryMax: job.salaryMax, mustHaves: job.mustHaves, niceToHaves: job.niceToHaves, redFlags: job.redFlags }, { title: "generic" })}
      presentation="preview"
      // The page's header names the job: the card keeps "Job brief" as its name only.
      hideTitle
      version={{ number: job.briefRevision, current: true }}
      onRulesChange={saveList}
      footer={<BriefVersions jobId={job.id} revision={job.briefRevision} />}
    />
  );
}
