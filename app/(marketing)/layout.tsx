import { LandingNav } from "@/components/landing/LandingNav";
import { PublicFooter } from "@/components/nav/PublicFooter";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <LandingNav />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
