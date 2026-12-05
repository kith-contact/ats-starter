// A company's logo: a job's client, or this app's own brand in the menu. With no logo it is the name's initial.
import { Avatar, AvatarFallback, AvatarImage } from "@epicbagel/saas-kit/primitives/avatar";

export interface Company { name: string; logoUrl: string | null }

export function CompanyLogo({ company, size = "sm" }: { company: Company; size?: "xs" | "sm" | "md" }) {
  return (
    <Avatar size={size} shape="square" border>
      {company.logoUrl ? <AvatarImage src={company.logoUrl} alt="" fit="contain" /> : null}
      <AvatarFallback shape="square" textSize="micro">{company.name.trim()[0]?.toUpperCase() ?? "?"}</AvatarFallback>
    </Avatar>
  );
}
