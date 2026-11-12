import { lazy, Suspense, useRef } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { BrandLink } from "./shell/BrandLink";
import { CreditsChip } from "./shell/CreditsChip";
import { NAV_LINKS, useCredits } from "./shell/nav";
import RefillCountdown from "./RefillCountdown";
import { authClient } from "@/lib/auth-client";
import { useMeasuredHeaderHeight } from "@/lib/layout";
import { cn } from "@/lib/utils";

const AccountButton = lazy(() => import("./shell/AccountButton"));
// Base UI menus load after first paint (spec 0021 AC-11). Same size placeholders keep the bar still.
const ThemeToggle = lazy(() => import("./ThemeToggle").then(m => ({ default: m.ThemeToggle })));
const MobileMenu = lazy(() => import("./MobileMenu").then(m => ({ default: m.MobileMenu })));

const Navbar = () => {
  const navigate = useNavigate();
  const barRef = useRef<HTMLDivElement>(null);
  useMeasuredHeaderHeight(barRef);

  const { data: session } = authClient.useSession();
  const signedIn = Boolean(session?.user);
  const credits = useCredits(signedIn);

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-4 py-4 md:px-6 md:py-6">
      <div
        ref={barRef}
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-xl border border-border bg-surface/80 p-4 shadow-lg backdrop-blur-xl"
      >
        <BrandLink />

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-8">
            {NAV_LINKS.map(link => (
              <li key={link.path}>
                <NavLink
                  to={link.path}
                  end
                  className={({ isActive }) =>
                    cn(
                      "group relative rounded-sm py-1 text-small font-medium outline-none transition-colors duration-fast ease-standard focus-visible:focus-ring",
                      isActive ? "text-text" : "text-text-muted hover:text-text"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {link.name}
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute inset-x-0 -bottom-0.5 h-0.5 origin-left rounded-full bg-accent transition-transform duration-base ease-standard",
                          isActive ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                        )}
                      />
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-h-10 items-center gap-2">
          <Suspense fallback={null}><ThemeToggle className="hidden md:inline-flex" /></Suspense>
          <div className="hidden items-center gap-2 md:flex">
            {!signedIn ? (
              <Button size="sm" onClick={() => navigate("/auth/signin")}>
                Get started
              </Button>
            ) : (
              <>
                <CreditsChip credits={credits.credits} />
                <RefillCountdown
                  credits={credits.credits}
                  refill={credits.refill}
                  onElapsed={credits.reload}
                  className="whitespace-nowrap text-caption text-text-muted"
                />
                <Suspense fallback={<span aria-hidden="true" className="size-9 rounded-full bg-raised" />}>
                  <AccountButton />
                </Suspense>
              </>
            )}
          </div>
          <Suspense fallback={<span aria-hidden="true" className="size-10 md:hidden" />}><MobileMenu credits={credits} /></Suspense>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
