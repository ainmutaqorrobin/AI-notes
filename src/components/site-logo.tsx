import logo from "@/assets/logo.png";
import Image from "next/image";
import Link from "next/link";

/** The name and logo, linking home, for pages outside the notes screen. */
export function SiteLogo() {
  return (
    <Link
      href="/"
      className="inline-flex h-9 touch:h-11 items-center gap-2 rounded-md text-lg font-semibold focus-visible:outline-2"
    >
      <Image src={logo} alt="" width={24} height={24} />
      AI Notes
    </Link>
  );
}
