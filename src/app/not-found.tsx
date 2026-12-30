import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";
import { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <MessagePage
      title="Page not found"
      message="The address may be mistyped, or the page may have moved."
    >
      <Button asChild>
        <Link href="/notes">Go to your notes</Link>
      </Button>
    </MessagePage>
  );
}
