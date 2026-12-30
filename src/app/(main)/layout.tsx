import { Navbar } from "./navbar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="page-shell">
      <Navbar />
      <main className="page-container py-6 sm:py-8">{children}</main>
    </div>
  );
}
