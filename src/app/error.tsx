"use client";

import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";
import { useEffect } from "react";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessagePage
      title="This page stopped working"
      message="Your saved notes are safe. Try again, or reload your notes."
    >
      <Button onClick={reset}>Try again</Button>
      <Button asChild variant="outline">
        {/* A full reload, so that nothing broken is carried over. */}
        <a href="/notes">Reload your notes</a>
      </Button>
    </MessagePage>
  );
}
