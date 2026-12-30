import { Metadata } from "next";
import { Suspense } from "react";
import { NotesWorkspace } from "./notes-workspace";

export const metadata: Metadata = {
  title: "Your notes",
};

export default function Page() {
  return (
    <Suspense>
      <NotesWorkspace />
    </Suspense>
  );
}
