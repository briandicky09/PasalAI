import * as React from "react";

import { DarkImpactSection } from "@/components/landing/dark-impact-section";
import { EditorialHighlight } from "@/components/landing/editorial-highlight";
import { HeroSection } from "@/components/landing/hero-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHeader } from "@/components/landing/landing-header";
import { PlatformShowcase } from "@/components/landing/platform-showcase";
import { SecurityAuthority } from "@/components/landing/security-authority";
import { SolutionsSection } from "@/components/landing/solutions-section";

export default function HomePage(): React.JSX.Element {
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand-ink">
      <LandingHeader />
      <main>
        <HeroSection />
        <SolutionsSection />
        <PlatformShowcase />
        <EditorialHighlight />
        <DarkImpactSection />
        <SecurityAuthority />
      </main>
      <LandingFooter />
    </div>
  );
}
