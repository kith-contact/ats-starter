// The first-run screen of an app that someone hosts themselves with a key and
// a password: shown while the server has no KITH_ATS_API_KEY, or when Kith ATS
// refuses the one it has. It explains how to get a key. It never asks for the
// key itself: a key typed into a web page is a key that page holds.
//
// An app that signs in with Kith never shows this. That covers every app Kith
// hosts, where there is nothing to set, and a self-hosted one with its own
// OAuth client (see the README).
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@epicbagel/saas-kit/primitives/card";
import { InlineCode } from "@epicbagel/saas-kit/primitives/inline-code";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Step, StepList } from "@epicbagel/saas-kit/primitives/step-list";
import { Text } from "@epicbagel/saas-kit/primitives/text";

const link = (href: string) => <Anchor variant="text" underline href={href} target="_blank" rel="noreferrer">{href.replace("https://", "")}</Anchor>;

export function SetupPage({ refused, onCheckAgain }: { refused: boolean; onCheckAgain: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card width="full" className="max-w-xl">
        <CardHeader>
          <CardTitle>Connect your Kith ATS account</CardTitle>
          <CardDescription>
            Your jobs and candidates are kept in your Kith ATS account, not in this app. To open them, the app needs your
            account's key: a long password that lets it act as you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            {refused ? (
              <Alert variant="destructive">
                <AlertDescription>Kith ATS did not accept the key this app has. It may have been deleted. Make a new one and put it in the same place.</AlertDescription>
              </Alert>
            ) : null}
            <StepList>
              <Step n={1}>Make an account at {link("https://ats.kith.contact/sign-up")}. If you have an account already, sign in.</Step>
              <Step n={2}>Open {link("https://ats.kith.contact/key")} and press <Text as="strong" variant="inherit" weight="semibold">Make my key</Text>.</Step>
              <Step n={3}>Copy the key straight away. It is shown once.</Step>
              <Step n={4}>
                Give it to this app under the name <InlineCode>KITH_ATS_API_KEY</InlineCode>. On your own computer: in the
                file called <InlineCode>.env</InlineCode> in the app's folder, on the line that starts{" "}
                <InlineCode>KITH_ATS_API_KEY=</InlineCode>, then stop the app and start it again. For Vercel, set it in the project's Environment Variables and redeploy.
              </Step>
            </StepList>
            <Text size="sm" tone="muted" leading="snug">
              This is for an app you host yourself. If Kith hosts this app for you, there is nothing to set and you
              should not be seeing this screen: tell Kith. If you would rather each person signed in with their own Kith
              account than share a key and a password, the README says how, under "Sign in with Kith on your own host".
            </Text>
            <Text size="sm" tone="muted" leading="snug">
              Treat the key like a password. This page has no box for it on purpose, and it never belongs in an email,
              a shared document or the app's code.
            </Text>
            <Button onClick={onCheckAgain}>I have done that: check again</Button>
          </Stack>
        </CardContent>
      </Card>
    </div>
  );
}
