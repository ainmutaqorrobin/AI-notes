import phoneDark from "@/assets/home/phone-dark.webp";
import phoneLight from "@/assets/home/phone-light.webp";
import { AppPreview } from "@/components/app-preview";
import { SiteLogo } from "@/components/site-logo";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";

const phoneAlt = "The notes screen on a phone: a searchable list of notes.";
const phoneClass = "h-auto w-full rounded-lg border shadow-float";

/** For visitors. The middleware sends signed-in people to their notes. */
export default function Home() {
  return (
    <div className="min-h-dvh bg-backdrop md:ruled">
      <div className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
        <header className="flex h-16 items-center justify-between">
          <SiteLogo />
          <Button asChild variant="outline">
            <Link href="/signin">Sign in</Link>
          </Button>
        </header>

        <main>
          <div className="max-w-2xl pt-8 pb-10 md:pt-16 md:pb-16">
            <h1 className="text-3xl leading-tight font-bold min-[22.5rem]:text-4xl md:text-6xl md:leading-16">
              <span className="block">Write it down now.</span>{" "}
              <span className="block">Ask for it later.</span>
            </h1>
            <p className="mt-5 text-lg leading-8 text-balance md:mt-8 md:text-xl md:leading-8">
              AI Notes saves as you type, then answers your questions from your
              own notes.
            </p>
            <Button asChild size="lg" className="mt-7 md:mt-8">
              <Link href="/signin?create=1">Create an account</Link>
            </Button>
          </div>

          <div className="hidden md:block">
            <AppPreview
              alt="The notes screen: a list of notes, an open note called Pricing review, and an answer about it that links back to the note."
              sizes="(min-width: 72rem) 68rem, 100vw"
              className="h-auto w-full"
            />
          </div>
          <div className="md:hidden">
            <Image src={phoneLight} alt={phoneAlt} sizes="100vw" className={`${phoneClass} dark:hidden`} />
            <Image src={phoneDark} alt={phoneAlt} sizes="100vw" className={`${phoneClass} hidden dark:block`} />
          </div>
        </main>
      </div>
    </div>
  );
}
