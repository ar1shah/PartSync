import Link from "next/link";
import { Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CONTACT_HREF } from "./contact";

const links = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "/changelog", label: "Changelog" },
];

/** Product-page nav for `/`. Other public pages keep PublicNav. */
export function LandingNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur supports-[backdrop-filter]:bg-white/70">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="PartSync home">
          <Boxes className="h-6 w-6 text-blue-700" aria-hidden="true" />
          <span className="text-base font-semibold sm:text-lg tracking-tight text-slate-900">PartSync</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Link
            href="/forms"
            className="inline-flex rounded-md px-1.5 py-2 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 sm:px-2"
          >
            <span className="sm:hidden">Forms</span>
            <span className="hidden sm:inline">Submit a form</span>
          </Link>
          <Button variant="ghost" size="sm" asChild className="hidden min-[360px]:inline-flex">
            <Link href="/login">Sign in</Link>
          </Button>
          <Button size="sm" asChild>
            <a href={CONTACT_HREF}>Get in touch</a>
          </Button>
        </div>
      </div>
    </header>
  );
}
