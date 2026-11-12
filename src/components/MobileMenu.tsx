import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { LogOut, Menu as MenuIcon, Settings, X } from "lucide-react";
import { Button, buttonVariants } from "./ui/button";
import { ThemeSetting } from "./ThemeToggle";
import { BrandLink } from "./shell/BrandLink";
import RefillCountdown from "./RefillCountdown";
import { CreditsChip } from "./shell/CreditsChip";
import { NAV_LINKS, type Credits } from "./shell/nav";
import { authClient } from "@/lib/auth-client";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const DESKTOP = "(min-width: 768px)";

/*
 * Mobile menu (spec 0020): below 768 px the nav collapses into a full screen sheet on the Base UI
 * Dialog, which traps focus, closes on Escape, and returns focus to the menu button. Following a link
 * closes it without returning focus, so the route focus handling can put focus on the new page.
 */
export function MobileMenu({ credits }: { credits: Credits }) {
  const [open, setOpen] = useState(false);
  const navigatingRef = useRef(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { enabled: themeEnabled } = useTheme();
  const { data: session } = authClient.useSession();
  const user = session?.user;

  // Close on a route change, and when the window grows past the breakpoint.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    const onChange = () => query.matches && setOpen(false);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const go = () => {
    navigatingRef.current = true;
    setOpen(false);
  };

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={next => {
        if (next) navigatingRef.current = false;
        setOpen(next);
      }}
    >
      <DialogPrimitive.Trigger
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-10 md:hidden")}
      >
        <MenuIcon className="size-6" aria-hidden="true" />
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Popup
          id="mobile-menu"
          finalFocus={() => !navigatingRef.current}
          className={cn(
            "fixed inset-0 z-[60] flex flex-col overflow-y-auto overscroll-contain bg-bg text-text outline-none md:hidden",
            "transition-[opacity,translate] duration-base ease-enter",
            "data-[starting-style]:-translate-y-2 data-[starting-style]:opacity-0",
            "data-[ending-style]:-translate-y-2 data-[ending-style]:opacity-0 data-[ending-style]:ease-exit",
            "motion-reduce:data-[starting-style]:translate-y-0 motion-reduce:data-[ending-style]:translate-y-0"
          )}
        >
          <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>

          {/* Same position as the navbar bar, so the close button sits where the menu button was. */}
          <div className="px-4 py-4">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-transparent p-4">
              <BrandLink onClick={go} />
              <DialogPrimitive.Close
                aria-label="Close menu"
                className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-10")}
              >
                <X className="size-6" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>

          <nav aria-label="Main" className="px-8 pt-4">
            <ul className="flex flex-col gap-2">
              {NAV_LINKS.map(link => (
                <li key={link.path}>
                  <NavLink
                    to={link.path}
                    end
                    onClick={go}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-12 items-center gap-3 rounded-md text-h2 font-semibold outline-none transition-colors duration-fast ease-standard focus-visible:focus-ring",
                        isActive ? "text-accent-text" : "text-text hover:text-accent-text"
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          aria-hidden="true"
                          className={cn("h-6 w-1 rounded-full bg-accent transition-opacity duration-fast", isActive ? "opacity-100" : "opacity-0")}
                        />
                        {link.name}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-auto flex flex-col gap-6 border-t border-border px-8 py-8">
            {themeEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-small text-text-muted">Theme</span>
                <ThemeSetting />
              </div>
            )}

            {!user ? (
              <Button
                size="lg"
                className="w-full"
                onClick={() => {
                  go();
                  navigate("/auth/signin");
                }}
              >
                Sign in or create an account
              </Button>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-subtle text-body font-semibold text-accent-text"
                  >
                    {(user.name || user.email || "?").charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-small font-medium">{user.name || "Your account"}</p>
                    <p className="truncate text-caption text-text-muted">{user.email}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <CreditsChip credits={credits.credits} className="text-small" />
                  <RefillCountdown
                    credits={credits.credits}
                    refill={credits.refill}
                    onElapsed={credits.reload}
                    className="whitespace-nowrap text-small text-text-muted"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <NavLink to="/account/settings" onClick={go} className={cn(buttonVariants({ variant: "secondary", size: "lg" }))}>
                    <Settings aria-hidden="true" />
                    Settings
                  </NavLink>
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={async () => {
                      go();
                      await authClient.signOut();
                      navigate("/");
                    }}
                  >
                    <LogOut aria-hidden="true" />
                    Sign out
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
