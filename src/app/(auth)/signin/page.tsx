import { AppPreview } from "@/components/app-preview";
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
    <div className="grid min-h-dvh lg:grid-cols-[minmax(28rem,2fr)_3fr]">
      <main className="mx-auto w-full max-w-sm px-4 pt-4 pb-16 sm:pt-[12vh]">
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
      {/* Runs off the edge on purpose, to look like the app is behind it. */}
      <div className="relative hidden overflow-hidden border-l bg-backdrop ruled lg:block">
        <AppPreview
          alt=""
          sizes="70rem"
          className="absolute top-[12vh] left-16 h-auto w-[70rem] max-w-none"
        />
      </div>
    </div>
  );
}
