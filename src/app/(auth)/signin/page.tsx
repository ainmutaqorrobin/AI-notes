import { SiteLogo } from "@/components/site-logo";
import { Metadata } from "next";
import { SigninForm } from "./signin-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to AI Notes, or create an account.",
};

interface PageProps {
  /** `noteId` is kept when a link to a note leads here first. */
  searchParams: Promise<{ create?: string; noteId?: string | string[] }>;
}

export default async function Page({ searchParams }: PageProps) {
  const { create, noteId } = await searchParams;

  return (
    <main className="mx-auto min-h-dvh max-w-sm px-4 pt-4 pb-16 sm:pt-[12vh]">
      <SiteLogo />
      <SigninForm
        startWithCreate={create !== undefined}
        nextPage={
          typeof noteId === "string"
            ? `/notes?noteId=${encodeURIComponent(noteId)}`
            : "/notes"
        }
      />
    </main>
  );
}
