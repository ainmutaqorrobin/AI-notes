import desktopDark from "@/assets/home/desktop-dark.webp";
import desktopLight from "@/assets/home/desktop-light.webp";
import { cn } from "@/lib/utils";
import Image from "next/image";

interface AppPreviewProps {
  /** Empty if the picture is only decoration. */
  alt: string;
  sizes: string;
  className?: string;
}

/**
 * The notes screen in the current theme. Only the picture that shows is
 * downloaded, because browsers skip lazy images that are hidden.
 */
export function AppPreview({ alt, sizes, className }: AppPreviewProps) {
  return [desktopLight, desktopDark].map((src) => (
    <Image
      key={src.src}
      src={src}
      alt={alt}
      sizes={sizes}
      className={cn(
        "rounded-lg border shadow-float",
        src === desktopLight ? "dark:hidden" : "hidden dark:block",
        className
      )}
    />
  ));
}
