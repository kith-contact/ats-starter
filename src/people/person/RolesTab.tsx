// The person view's Suggested roles tab: open roles Kith ATS thinks they fit,
// from what their calls said. "Add" puts them on the role, new there.
import { useNavigate } from "react-router";
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidateRoleMatchList } from "@recruiteros/recruit-ui/recruit/candidate-role-matches";
import { CandidateSuggestedRolesPanel } from "@recruiteros/recruit-ui/recruit/candidate-suggested-roles-panel";
import { useLoad } from "../../api";
import { gradeBadge, type Grade } from "../../grades";
import { stageLabel } from "../../stages";
import { addToJob, loadRoleSuggestions } from "../data";
import type { PersonTabProps } from "../PersonDialog";

/** A suggestion's letter, from its score: A from 80, B from 65, otherwise C. */
const letterFor = (score: number | null): Grade | null => (score === null ? null : score >= 80 ? "A" : score >= 65 ? "B" : "C");

export function RolesTab({ person, change, onClose }: PersonTabProps) {
  const navigate = useNavigate();
  const roles = useLoad(() => loadRoleSuggestions(person.id), [person.id]);
  const first = person.name.split(" ")[0];
  const matches = (roles.data ?? []).filter(role => role.job).map(role => {
    const place = person.jobs.edges.find(edge => edge.node.job.id === role.job!.id)?.node;
    const stage = role.jobCandidate?.stage ?? place?.stage;
    const letter = letterFor(role.score);
    return {
      id: role.job!.id, title: role.label, reason: role.reason ?? "Review this role against the call.",
      grade: letter ? <CandidateGradeBadge {...gradeBadge(letter)} showLabel={false} size="micro-compact" /> : undefined,
      added: !!stage, addedLabel: stage ? `Added · ${stageLabel(stage)}` : undefined,
    };
  });
  return (
    <CandidateSuggestedRolesPanel
      count={matches.length}
      description="Roles raised from this person's calls. Adding someone keeps the suggestion here and marks it as added."
      empty={{ title: roles.loading ? "Loading…" : "No suggested roles yet", description: "When a call surfaces a fit with an open role, it will appear here." }}
    >
      <CandidateRoleMatchList
        heading={`Possible roles for ${first}`}
        matches={matches}
        onOpen={jobId => { onClose(); navigate(`/jobs/${jobId}/screen`); }}
        onAddToRole={jobId => change("Could not add them to that role.", () => addToJob(person.id, jobId, "SOURCED")).then(() => roles.reload())}
        confirm={{ title: match => `Add ${first} to ${match.title}?`, description: match => match.reason }}
      />
    </CandidateSuggestedRolesPanel>
  );
}
