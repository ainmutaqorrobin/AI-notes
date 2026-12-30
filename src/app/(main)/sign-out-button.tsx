"use client";

import { Button } from "@/components/ui/button";
import { useAuthActions } from "@convex-dev/auth/react";
import { LogOut } from "lucide-react";

export function SignOutButton() {
  const { signOut } = useAuthActions();
  return (
    <Button
      variant="outline"
      onClick={() => signOut()}
      title="Sign out"
      size="icon"
      aria-label="Sign out"
    >
      <LogOut />
    </Button>
  );
}
