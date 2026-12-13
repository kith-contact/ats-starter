// "Log activity": a call, a message or a meeting with someone, either way, at
// any time, with what was said. The person is found by name first, unless the
// form was opened from them (`candidateId` or `personId`). It keeps a record
// in Kith ATS and sends nothing. The fields are Recruit UI's.
import { useEffect, useRef, useState } from "react";
import { emptyRecordActivity, RecordActivityFields } from "@recruiteros/recruit-ui/recruit/record-activity-fields";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { FormDialog } from "@epicbagel/saas-kit/primitives/form-dialog";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { useLoad } from "../../api";
import { channelShown, channelStored, directionShown, directionStored, findPeople, logTouch, type Channel, type Direction, type Said } from "./data";

interface LogDialogProps {
  /** Who it was with, when the form is opened from them: there is then nobody to find. A candidate's id, or a person's. */
  candidateId?: string; personId?: string;
  /** The job it was about, when the person was opened from one. */
  jobId?: string;
  title?: string;
  /** What the form opens on. */
  channel?: Channel;
  direction?: Direction;
  /** Logs it, in place of `logTouch`: a lead logs with `logOnLead`, which also moves the lead on. */
  log?: (said: Said) => Promise<unknown>;
  onLogged: () => unknown;
  onClose: () => void;
}

export function LogDialog({ candidateId, personId: givenPerson, jobId, title = "Log activity", channel = "CALL", direction = "OUTGOING", log, onLogged, onClose }: LogDialogProps) {
  const known = !!(candidateId || givenPerson);
  const [name, setName] = useState("");
  const [sought, setSought] = useState("");
  const [foundPerson, setFoundPerson] = useState("");
  const [value, setValue] = useState(() => ({ ...emptyRecordActivity(), channel: channelShown(channel), direction: directionShown(direction) }));
  const once = useRef(crypto.randomUUID()); // the same for every try of this one form
  useEffect(() => { const timer = setTimeout(() => setSought(name.trim()), 250); return () => clearTimeout(timer); }, [name]);
  const people = useLoad(async () => (sought.length > 1 ? findPeople(sought) : []), [sought]);
  useEffect(() => setFoundPerson(""), [sought]);

  async function save() {
    const said: Said = { channel: channelStored(value.channel), direction: directionStored(value.direction), occurredAt: new Date(value.occurredAt).toISOString(), body: value.body, once: once.current };
    await (log ? log(said) : logTouch({ ...(candidateId ? { candidateId, jobId } : { personId: givenPerson || foundPerson }), ...said }));
    void onLogged();
  }
  return (
    <FormDialog title={title} description="This keeps a record. Nothing is sent." submitLabel="Log it" canSubmit={(known || !!foundPerson) && !!value.occurredAt} onSubmit={save} onClose={onClose}>
      <RecordActivityFields
        idPrefix="log"
        value={value}
        onChange={setValue}
        maxBodyLength={10000}
        labels={{ direction: "Which way" }}
        before={known ? undefined : <>
          <FormField label="Find the person" htmlFor="log-find" description={people.error ?? (sought.length > 1 && people.data?.length === 0 ? "Nobody has that name or job title." : undefined)}>
            <Input id="log-find" autoFocus value={name} onChange={event => setName(event.target.value)} placeholder="Type a name…" />
          </FormField>
          {people.data?.length ? (
            <FormField label="Who" htmlFor="log-person">
              <NativeSelect id="log-person" value={foundPerson} onChange={event => setFoundPerson(event.target.value)} options={[{ value: "", label: "Choose…" }, ...people.data.map(one => ({ value: one.id, label: [one.name, one.title, one.company?.name].filter(Boolean).join(", ") }))]} />
            </FormField>
          ) : null}
        </>}
      />
    </FormDialog>
  );
}
