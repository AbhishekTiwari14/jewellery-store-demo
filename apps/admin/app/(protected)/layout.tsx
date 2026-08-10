import type { ReactNode } from "react";

import { ProtectedAdminShell } from "../../components/protected-admin-shell";

export default function ProtectedLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <ProtectedAdminShell>{children}</ProtectedAdminShell>;
}
