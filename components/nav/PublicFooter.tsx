import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:items-center sm:px-6">
        <p>
          <span className="font-medium text-slate-700">PartSync</span> &middot; spare-parts
          inventory for maintenance teams.
        </p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <Link href="/forms" className="hover:text-slate-900">
            Submit a form
          </Link>
          <Link href="/changelog" className="hover:text-slate-900">
            Changelog
          </Link>
          <Link href="/login" className="hover:text-slate-900">
            Sign in
          </Link>
          <span>&copy; {new Date().getFullYear()} PartSync</span>
        </nav>
      </div>
    </footer>
  );
}
