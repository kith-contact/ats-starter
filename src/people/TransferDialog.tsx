// "Add to other project": puts someone from this job's review queue on another
// open job as well, where Kith ATS grades them for that job's brief. They keep
// their place on this one.
import { useState } from "react";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { useLoad } from "../api";
import { FormDialog } from "../FormDialog";
import { loadOpenJobs, transferPlace, type Place } from "./data";

export function TransferDialog({ place, fromJobId, onDone, onClose }: { place: Place; fromJobId: string; onDone: () => void; onClose: () => void }) {
  const jobs = useLoad(async () => (await loadOpenJobs()).filter(job => job.id !== fromJobId), [fromJobId]);
  const [jobId, setJobId] = useState("");
  return (
    <FormDialog
      title="Add to other project"
      description={`Choose a job for ${place.candidate.name}. They stay on this one too.`}
      submitLabel="Add to project"
      canSubmit={!!jobId}
      onSubmit={async () => { await transferPlace(place.id, jobId, place.version); onDone(); }}
      onClose={onClose}
    >
      <FormField label="Destination job" htmlFor="transfer-job" description={jobs.data?.length === 0 ? "There are no other open jobs in this workspace." : undefined}>
        <NativeSelect
          id="transfer-job"
          value={jobId}
          onChange={event => setJobId(event.target.value)}
          options={[{ value: "", label: jobs.loading ? "Loading…" : "Choose a job…" }, ...(jobs.data ?? []).map(job => ({ value: job.id, label: job.client ? `${job.title} · ${job.client.name}` : job.title }))]}
        />
      </FormField>
    </FormDialog>
  );
}
