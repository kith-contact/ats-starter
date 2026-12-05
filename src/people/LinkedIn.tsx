// The link to a person's LinkedIn profile, or to a LinkedIn search for their
// name when Kith ATS holds no profile address for them. Opens in a new tab.
import { FaLinkedinIn } from "react-icons/fa";
import { CandidateProfileLinkButton } from "@recruiteros/recruit-ui/recruit/candidate-profile-link-button";

export function LinkedIn({ name, url, size = "default" }: { name: string; url: string | null; size?: "default" | "lg" }) {
  return (
    <CandidateProfileLinkButton
      href={url ?? `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(name)}`}
      title={url ? "Open LinkedIn profile" : `Search "${name}" on LinkedIn`}
      icon={FaLinkedinIn}
      size={size}
    />
  );
}
