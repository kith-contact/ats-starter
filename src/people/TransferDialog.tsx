// "Add to other project": puts someone from this job's review queue on another
// open job, where Kith ATS grades them for that job's brief. They keep their
// place on this one, or (the second choice) leave it, with its history.
import { useState } from "react";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { useLoad } from "../api";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { loadOpenJobs, transferPlace, type Place } from "./data";

export function TransferDialog({ place, fromJobId, onDone, onClose }: { place: Place; fromJobId: string; onDone: () => void; onClose: () => void }) {
  const jobs = useLoad(async () => (await loadOpenJobs()).filter(job => job.id !== fromJobId), [fromJobId]);
  const [jobId, setJobId] = useState("");
  const [remove, setRemove] = useState("keep");
  return (
    <FormDialog
      title="Add to other project"
      description={`Choose a project for ${place.candidate.name}.`}
      submitLabel={remove === "remove" ? "Move to project" : "Add to project"}
      canSubmit={!!jobId}
      onSubmit={async () => { await transferPlace(place.id, jobId, place.version, remove === "remove"); onDone(); }}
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
      <FormField label="This project" htmlFor="transfer-remove" description={remove === "remove" ? "Moving removes them from this project, including its stage history, interviews, drafts, tasks and placement details." : undefined}>
        <NativeSelect id="transfer-remove" value={remove} onChange={event => setRemove(event.target.value)} options={[{ value: "keep", label: "Keep in this project" }, { value: "remove", label: "Remove from this project" }]} />
      </FormField>
    </FormDialog>
  );
}
