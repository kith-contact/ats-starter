// "Log activity": a call, a message or a meeting with someone, either way, at
// any time, with what was said. The person is found by name first, unless the
// form was opened from them (`candidateId`). It keeps a record in Kith ATS and
// sends nothing.
import { useEffect, useRef, useState } from "react";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { NativeSelect } from "@epicbagel/saas-kit/primitives/native-select";
import { Textarea } from "@epicbagel/saas-kit/primitives/textarea";
import { useLoad } from "../../api";
import { FormDialog } from "../../FormDialog";
import { CHANNELS, findPeople, logTouch, type Channel, type Direction } from "./data";

/** Now, as a date and time box holds it. */
const nowForBox = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };

interface LogDialogProps {
  /** Who it was with, when the form is opened from a person: there is then nobody to find. */
  candidateId?: string;
  /** The job it was about, when the person was opened from one. */
  jobId?: string;
  title?: string;
  /** What the form opens on. */
  channel?: Channel;
  direction?: Direction;
  onLogged: () => unknown;
  onClose: () => void;
}

export function LogDialog({ candidateId, jobId, title = "Log activity", channel: firstChannel = "CALL", direction: firstDirection = "OUTGOING", onLogged, onClose }: LogDialogProps) {
  const [name, setName] = useState("");
  const [sought, setSought] = useState("");
  const [personId, setPersonId] = useState("");
  const [channel, setChannel] = useState<Channel>(firstChannel);
  const [direction, setDirection] = useState<Direction>(firstDirection);
  const [at, setAt] = useState(nowForBox);
  const [body, setBody] = useState("");
  const once = useRef(crypto.randomUUID()); // the same for every try of this one form
  useEffect(() => { const timer = setTimeout(() => setSought(name.trim()), 250); return () => clearTimeout(timer); }, [name]);
  const people = useLoad(async () => (sought.length > 1 ? findPeople(sought) : []), [sought]);
  useEffect(() => setPersonId(""), [sought]);

  async function save() {
    await logTouch({ ...(candidateId ? { candidateId, jobId } : { personId }), channel, direction, occurredAt: new Date(at).toISOString(), body, once: once.current });
    void onLogged();
  }
  return (
    <FormDialog title={title} description="This keeps a record. Nothing is sent." submitLabel="Log it" canSubmit={!!(candidateId || personId) && !!at} onSubmit={save} onClose={onClose}>
      {candidateId ? null : <FormField label="Find the person" htmlFor="log-find" description={people.error ?? (sought.length > 1 && people.data?.length === 0 ? "Nobody has that name or job title." : undefined)}>
        <Input id="log-find" autoFocus value={name} onChange={event => setName(event.target.value)} placeholder="Type a name…" />
      </FormField>}
      {!candidateId && people.data?.length ? (
        <FormField label="Who" htmlFor="log-person">
          <NativeSelect id="log-person" value={personId} onChange={event => setPersonId(event.target.value)} options={[{ value: "", label: "Choose…" }, ...people.data.map(one => ({ value: one.id, label: [one.name, one.title, one.company?.name].filter(Boolean).join(", ") }))]} />
        </FormField>
      ) : null}
      <FormField label="What" htmlFor="log-channel"><NativeSelect id="log-channel" value={channel} onChange={event => setChannel(event.target.value as Channel)} options={Object.entries(CHANNELS).map(([value, label]) => ({ value, label }))} /></FormField>
      <FormField label="Which way" htmlFor="log-direction"><NativeSelect id="log-direction" value={direction} onChange={event => setDirection(event.target.value as Direction)} options={[{ value: "OUTGOING", label: "From you to them" }, { value: "INCOMING", label: "From them to you" }]} /></FormField>
      <FormField label="When" htmlFor="log-at"><Input id="log-at" type="datetime-local" required value={at} onChange={event => setAt(event.target.value)} /></FormField>
      <FormField label="What was said" htmlFor="log-body"><Textarea id="log-body" rows={4} maxLength={10000} value={body} onChange={event => setBody(event.target.value)} /></FormField>
    </FormDialog>
  );
}
