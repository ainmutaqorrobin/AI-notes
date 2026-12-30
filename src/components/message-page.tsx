import { ReactNode } from "react";
import { SiteLogo } from "./site-logo";

interface MessagePageProps {
  title: string;
  message: string;
  /** Buttons that lead away from here. */
  children: ReactNode;
}

/** A whole page for when there is nothing else to show. */
export function MessagePage({ title, message, children }: MessagePageProps) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-4">
      <SiteLogo />
      <div className="flex flex-1 flex-col justify-center gap-4 pb-24">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-lg text-muted-foreground">{message}</p>
        <div className="mt-2 flex flex-wrap gap-3">{children}</div>
      </div>
    </main>
  );
}
