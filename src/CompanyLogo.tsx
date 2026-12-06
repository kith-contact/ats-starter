import { CompanyLogo as RecruitCompanyLogo } from "@recruiteros/recruit-ui/recruit/company-logo";
import { config } from "./config";

export interface Company {
  name: string;
  website?: string | null;
  logoUrl: string | null;
}

export function CompanyLogo({ company, size = "sm" }: { company: Company; size?: "xs" | "sm" | "md" }) {
  return (
    <RecruitCompanyLogo
      name={company.name}
      website={company.website}
      logoUrl={company.logoUrl}
      lookupByDomain={config.companyLogoLookup}
      size={size}
      alt=""
    />
  );
}
