// A person's current company, as every card and the person view show it.
// Resting the pointer on it (or pressing it) opens where they have worked,
// read from Kith ATS only then. With `startDate` it also says how long they
// have been there.
import { CandidateCareerHistoryPanel } from "@recruiteros/recruit-ui/recruit/candidate-career-history-panel";
import { CurrentCompanyPopover } from "@recruiteros/recruit-ui/recruit/current-company-popover";
import { useLoad } from "../api";
import { When } from "../When";
import { careerItems, loadCareer } from "./data";

interface CurrentCompanyProps {
  candidateId: string;
  company: string | null;
  /** When their current role began. */
  startDate?: string | null;
  size?: "xs" | "sm" | "base";
  tone?: "inherit" | "muted" | "subtle";
}

export function CurrentCompany({ candidateId, company, startDate, size = "sm", tone = "muted" }: CurrentCompanyProps) {
  if (!company) return null;
  return (
    <CurrentCompanyPopover
      company={company}
      tenure={startDate ? <When value={startDate} prefix="started " tone={tone} /> : undefined}
      size={size}
      tone={tone}
      triggerTitle={`View ${company} career history`}
      renderContent={() => <Career candidateId={candidateId} />}
    />
  );
}

function Career({ candidateId }: { candidateId: string }) {
  const { data, loading } = useLoad(() => loadCareer(candidateId), [candidateId]);
  return <CandidateCareerHistoryPanel items={careerItems(data?.roles ?? [])} loading={loading} />;
}
