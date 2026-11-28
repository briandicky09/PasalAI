import * as React from "react";

import { AppShell } from "@/components/app-shell/app-shell";
import { AuthProvider } from "@/components/auth/auth-provider";

export default function AppSectionLayout({
  children,
}: {
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <AuthProvider>
      <AppShell>{children}</AppShell>
    </AuthProvider>
  );
}
