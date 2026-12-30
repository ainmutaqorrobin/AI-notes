import desktopDark from "@/assets/home/desktop-dark.webp";
import desktopLight from "@/assets/home/desktop-light.webp";
import phoneDark from "@/assets/home/phone-dark.webp";
import phoneLight from "@/assets/home/phone-light.webp";
import { SiteLogo } from "@/components/site-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Image from "next/image";
import Link from "next/link";

const desktopAlt =
  "The notes screen: a list of notes, an open note called Pricing review, and an answer about it that links back to the note.";
const phoneAlt = "The notes screen on a phone: a searchable list of notes.";

// Only the picture that matches the screen and theme is downloaded, because
// browsers skip lazy images that are hidden.
const pictures = [
  { src: desktopLight, alt: desktopAlt, className: "hidden md:block md:dark:hidden" },
  { src: desktopDark, alt: desktopAlt, className: "hidden md:dark:block" },
  { src: phoneLight, alt: phoneAlt, className: "md:hidden dark:hidden" },
  { src: phoneDark, alt: phoneAlt, className: "hidden dark:block md:dark:hidden" },
];

/** For visitors. The middleware sends signed-in people to their notes. */
export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 md:px-8">
      <header className="flex h-14 items-center justify-between">
        <SiteLogo />
        <Button asChild variant="ghost">
          <Link href="/signin">Sign in</Link>
        </Button>
      </header>

      <main>
        <div className="max-w-2xl pt-10 pb-10 md:pt-16 md:pb-14">
          <h1 className="text-3xl leading-tight font-bold min-[22.5rem]:text-4xl md:text-6xl md:leading-[1.05]">
            <span className="block">Write it down now.</span>{" "}
            <span className="block">Ask for it later.</span>
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-balance text-muted-foreground md:text-xl">
            AI Notes saves as you type, then answers your questions from your own
            notes.
          </p>
          <Button asChild size="lg" className="mt-7">
            <Link href="/signin?create=1">Create an account</Link>
          </Button>
        </div>

        {pictures.map(({ src, alt, className }) => (
          <Image
            key={src.src}
            src={src}
            alt={alt}
            sizes="(min-width: 72rem) 68rem, 100vw"
            className={cn("h-auto w-full rounded-lg border shadow-float", className)}
          />
        ))}
      </main>
    </div>
  );
}
