// The person view's Calls tab: the calls they were on, each with who was
// there and what was said, a check of the call against the open jobs, and a
// way to take the call off them. Calls reach Kith ATS from a call-notes
// service connected there; this app cannot connect one.
import { useEffect, useState } from "react";
import { CandidateCallCard } from "@recruiteros/recruit-ui/recruit/candidate-call-card";
import { CandidateCallList } from "@recruiteros/recruit-ui/recruit/candidate-call-list";
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidateRoleMatchSummary } from "@recruiteros/recruit-ui/recruit/candidate-role-matches";
import { useLoad } from "../../api";
import { gradeBadge } from "../../grades";
import { When } from "../../When";
import { loadCall, loadCalls, startRoleCheck, unlinkCall, type CallLink } from "../data";
import type { PersonTabProps } from "../PersonDialog";

export function CallsTab({ person, change, onOpenRoles }: PersonTabProps & { onOpenRoles: () => void }) {
  const calls = useLoad(() => loadCalls(person.id), [person.id]);
  return (
    <CandidateCallList count={calls.data?.length ?? 0} loading={calls.loading} empty={{ title: "No calls linked yet", description: "Synced calls that match this person by email attach here automatically; ambiguous ones can be attached in Kith ATS." }}>
      {(calls.data ?? []).map(link => (
        <CallCard key={link.id} link={link} onOpenRoles={onOpenRoles} onUnlink={() => change("The call was not removed.", () => unlinkCall(link.call.id, person.id)).then(() => calls.reload())} />
      ))}
    </CandidateCallList>
  );
}

function CallCard({ link, onUnlink, onOpenRoles }: { link: CallLink; onUnlink: () => Promise<unknown>; onOpenRoles: () => void }) {
  const { call } = link;
  const detail = useLoad(() => loadCall(call.id).catch(() => null), [call.id]); // a refusal leaves the card without a transcript
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const check = detail.data?.roleCheck;
  const pending = starting || check?.status === "PENDING";
  // A check takes a little while: read the call again until it has an answer.
  useEffect(() => {
    if (check?.status !== "PENDING") return;
    const timer = setInterval(() => void detail.reload(), 3000);
    return () => clearInterval(timer);
  }, [check?.status]);

  async function generate(force: boolean) {
    setStarting(true);
    setFailed(null);
    try { await startRoleCheck(call.id, force); await detail.reload(); }
    catch { setFailed("Could not check this call against open jobs"); }
    finally { setStarting(false); }
  }

  return (
    <CandidateCallCard
      title={call.title}
      source={call.source ?? undefined}
      timestamp={call.heldAt ? <When value={call.heldAt} /> : undefined}
      participants={call.participants.map(participant => ({ name: participant.name ?? participant.email ?? "Unknown", email: participant.email ?? undefined }))}
      segments={detail.data?.segments?.map(segment => ({ speaker: segment.speaker ?? "Speaker", text: segment.text })) ?? null}
      transcript={detail.data?.transcript ?? call.summary ?? undefined}
      confidence={link.confidence?.toLowerCase()}
      onUnlink={async () => { await onUnlink(); }}
      insights={{ status: check?.status === "COMPLETED" ? "ready" : check?.status === "FAILED" ? "failed" : "idle", generating: pending, error: failed ?? (check?.status === "FAILED" ? "Role matching did not finish" : null), onGenerate: force => void generate(force) }}
      roleMatches={check?.status === "COMPLETED" && check.matches.length ? (
        <CandidateRoleMatchSummary matches={check.matches.map(match => ({ id: match.job.id, title: match.job.title, grade: <CandidateGradeBadge {...gradeBadge(match.grade)} showLabel={false} size="micro-compact" /> }))} onOpen={onOpenRoles} />
      ) : undefined}
      labels={{ unlinkDescription: "The call will be removed from this candidate, but the transcript will be retained." }}
    />
  );
}
