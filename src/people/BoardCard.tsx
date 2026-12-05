// One person on the board: a small card, so a column shows as many people as
// it can. Their name, role, company (which opens their career), grade and
// decision. The list cards (ReviewCard.tsx) carry the detail.
import { CandidateGradeBadge } from "@recruiteros/recruit-ui/recruit/candidate-grade";
import { CandidatePipelineCard } from "@recruiteros/recruit-ui/recruit/candidate-pipeline-card";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Image } from "@epicbagel/saas-kit/primitives/image";
import { gradeBadge } from "../grades";
import { CurrentCompany } from "./CurrentCompany";
import type { Place } from "./data";

export function BoardCard({ place, onOpen }: { place: Place; onOpen: () => void }) {
  const person = place.candidate;
  return (
    <CandidatePipelineCard
      name={person.name}
      headline={person.currentTitle ?? undefined}
      company={person.currentCompany ? <CurrentCompany candidateId={person.id} company={person.currentCompany} size="xs" /> : undefined}
      // A person's own banner shows; nobody gets a stock one here (null), so a column fits more people.
      cover={person.bannerUrl ? <Image src={person.bannerUrl} alt="" width="full" fit="cover" loading="lazy" /> : null}
      badges={place.grade || place.decision === "YES" || place.decision === "NO" ? (
        <>
          {place.grade ? <CandidateGradeBadge {...gradeBadge(place.grade)} tone="outline" size="micro-compact" format="inline" /> : null}
          {place.decision === "YES" ? <Badge variant="default" size="micro-compact">Yes</Badge> : place.decision === "NO" ? <Badge variant="destructive" size="micro-compact">No</Badge> : null}
        </>
      ) : undefined}
      onSelect={onOpen}
    />
  );
}
