// Rules: the screening rules and outreach voice Kith ATS uses by default for
// the person signed in, to read. They are set in Kith ATS: an app like this
// one is refused the save (`updateRecruiterFramework`), so this screen shows
// them and links there to change them. A job's own must-haves are changed on
// the job (src/pages/job/JobBrief.tsx).
import { BookOpenCheck, ExternalLink } from "lucide-react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Badge } from "@epicbagel/saas-kit/primitives/badge";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Callout } from "@epicbagel/saas-kit/primitives/callout";
import { Card } from "@epicbagel/saas-kit/primitives/card";
import { EmptyState } from "@epicbagel/saas-kit/primitives/empty-state";
import { PageHeader } from "@epicbagel/saas-kit/primitives/page-header";
import { PageShell } from "@epicbagel/saas-kit/primitives/page-shell";
import { Section } from "@epicbagel/saas-kit/primitives/section";
import { Skeleton } from "@epicbagel/saas-kit/primitives/skeleton";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@epicbagel/saas-kit/primitives/tabs";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { gql, useLoad } from "../../api";
import { loadKithAts } from "../clients/data";

interface Framework {
  criteria: { name: string; weight: "MUST_HAVE" | "IMPORTANT" | "NICE_TO_HAVE"; signal: string | null }[];
  redFlags: { name: string; pattern: string | null }[];
  voiceGuide: string;
  outreachTones: { channel: "EMAIL" | "LINKEDIN_NOTE" | "LINKEDIN_INMAIL" | "WHATSAPP"; tone: string }[];
}
const RULES = `query Rules { viewer { recruiterFramework { criteria { name weight signal } redFlags { name pattern } voiceGuide outreachTones { channel tone } } } }`;

/** The signed-in person's own rules, or null when they have never set any up; and where Kith ATS is. */
async function loadRules() {
  const [{ viewer }, kithAts] = await Promise.all([gql<{ viewer: { recruiterFramework: Framework | null } }>(RULES), loadKithAts()]);
  return { rules: viewer.recruiterFramework, link: kithAts ? `${kithAts}/rules` : null };
}

// ─── THE WORDS ──────────────────────────────────────────────────────────────
// What Kith ATS falls back on where nothing has been set.
const DEFAULT_VOICE = "Professional but warm. First-name basis. No corporate jargon — write like a real person, not a template. Keep it brief. Never use 'I hope this finds you well' or 'exciting opportunity'.";
const CHANNELS = [
  { channel: "EMAIL", label: "Email", fallback: "Professional but warm. 3-4 short paragraphs. Personalise the opening with something specific about their experience. Clear call to action." },
  { channel: "LINKEDIN_INMAIL", label: "LinkedIn", fallback: "Concise and personal (under 200 words). Reference something specific about their background. Conversational, not salesy." },
  { channel: "WHATSAPP", label: "WhatsApp", fallback: "Very brief and casual (2-3 sentences). Direct, no formalities. End with a simple question." },
] as const;

export function RulesPage() {
  const { data, error, loading, reload } = useLoad(loadRules, []);
  const rules = data?.rules;
  const edit = data?.link ? <Button asChild size="sm" variant="outline"><Anchor href={data.link} target="_blank" rel="noreferrer"><ExternalLink />Edit rules in Kith ATS</Anchor></Button> : null;
  const groups = rules ? [
    { title: "Must-haves", empty: "No must-haves yet", variant: "outline" as const, items: rules.criteria.filter(rule => rule.weight === "MUST_HAVE").map(rule => [rule.name, rule.signal]) },
    { title: "Nice-to-haves", empty: "No nice-to-haves yet", variant: "outline" as const, items: rules.criteria.filter(rule => rule.weight !== "MUST_HAVE").map(rule => [rule.name, rule.signal]) },
    { title: "Red flags", empty: "No red flags yet", variant: "error" as const, items: rules.redFlags.map(flag => [flag.name, flag.pattern]) },
  ] : [];

  return (
    <PageShell width="wide" padding="relaxed">
      <PageHeader title="Rules" description="The screening rules and outreach voice Kith ATS uses by default.">{edit}</PageHeader>
      <Callout padding="compact"><Text size="sm">Rules are set in Kith ATS and read here. To add, remove or reword one, open Rules in Kith ATS{data?.link ? <>: <Anchor variant="text" underline href={data.link} target="_blank" rel="noreferrer">edit rules in Kith ATS</Anchor></> : null}. A job's own must-haves are changed on the job.</Text></Callout>
      {loading && !data ? <Skeleton preset="panel" radius="xl" />
        : error ? <EmptyState variant="error" size="md" icon={BookOpenCheck} title="Rules could not be loaded" description={error} action={{ label: "Try again", onClick: () => void reload() }} />
        : !rules ? <EmptyState variant="empty" size="md" icon={BookOpenCheck} title="No rules yet" description="You have not set up your screening rules. Set them up in Kith ATS and they show here." />
        : (
          <Tabs defaultValue="screening">
            <TabsList scrollable width="full">
              <TabsTrigger value="screening">Screening rules</TabsTrigger>
              <TabsTrigger value="tone">Outreach tone</TabsTrigger>
            </TabsList>
            <TabsContent value="screening">
              <Stack gap="md">
                <Text size="sm" tone="muted">These apply to every job by default. Change them in Kith ATS.</Text>
                {groups.map(group => (
                  <Card key={group.title} padding="lg">
                    <Section title={group.title}>
                      {group.items.length ? (
                        <Stack direction="horizontal" gap="sm" wrap>
                          {group.items.map(([name, detail]) => <Badge key={`${name}${detail}`} variant={group.variant}>{name}{detail ? ` — ${detail}` : ""}</Badge>)}
                        </Stack>
                      ) : <Text size="sm" tone="muted">{group.empty}</Text>}
                    </Section>
                  </Card>
                ))}
              </Stack>
            </TabsContent>
            <TabsContent value="tone">
              <Stack gap="md">
                <Text size="sm" tone="muted">The default tone for all AI-generated outreach. A job's own tone for a channel is set from a person's Outreach tab.</Text>
                <Card padding="lg">
                  <Section title="Your voice" description="How outreach should sound. This applies across all channels as a baseline.">
                    <Tone set={rules.voiceGuide} fallback={DEFAULT_VOICE} />
                  </Section>
                </Card>
                <Card padding="lg">
                  <Section title="Channel defaults" description="The tone for each outreach channel.">
                    <Stack gap="md">
                      {CHANNELS.map(({ channel, label, fallback }) => (
                        <Stack key={channel} gap="xs">
                          <Text size="sm" weight="medium">{label}</Text>
                          <Tone set={rules.outreachTones.find(tone => tone.channel === channel)?.tone} fallback={fallback} />
                        </Stack>
                      ))}
                    </Stack>
                  </Section>
                </Card>
              </Stack>
            </TabsContent>
          </Tabs>
        )}
    </PageShell>
  );
}

/** A tone as set, or what Kith ATS uses when none is. */
function Tone({ set, fallback }: { set: string | undefined; fallback: string }) {
  return set?.trim() ? <Text size="sm" whitespace="pre-line">{set.trim()}</Text> : <Text size="sm" tone="muted">Default: {fallback}</Text>;
}
