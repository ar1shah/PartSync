import { cn } from "@/lib/utils";

/**
 * A light browser-window mock around product media: traffic-light dots, a URL
 * bar, and a fixed 16:10 viewport so media never shifts layout.
 */
export function BrowserFrame({
  path,
  children,
  className,
}: {
  path: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_24px_60px_-20px_rgba(15,23,42,0.28),0_8px_20px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/5",
        className,
      )}
    >
      <div className="flex h-9 items-center gap-3 border-b border-slate-200 bg-slate-50 px-3.5" aria-hidden="true">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
        </div>
        <div className="mx-auto flex h-5 w-full max-w-xs items-center justify-center rounded-md border border-slate-200 bg-white px-2 font-mono text-[11px] text-slate-500">
          <span className="truncate">{path}</span>
        </div>
        <div className="w-[42px]" />
      </div>
      <div className="relative aspect-[16/10]">{children}</div>
    </div>
  );
}
