import * as React from "react";

import { AuthProvider } from "@/components/auth/auth-provider";
import { OpsShell } from "@/components/ops/ops-shell";

export default function OpsSectionLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <AuthProvider>
      <OpsShell>{children}</OpsShell>
    </AuthProvider>
  );
}
