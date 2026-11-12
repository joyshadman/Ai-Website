import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** 404 (spec 0020): any path no route matches, rendered inside the shell. */
const NotFound = () => {
  const { pathname } = useLocation();

  return (
    <section className="relative isolate flex min-h-[80vh] items-center justify-center overflow-hidden px-6 pt-32 pb-20">
      {/* Soft accent glow behind the content. Decorative. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[560px] max-w-[140vw] -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent-subtle opacity-70 blur-3xl"
      />

      <div className="flex max-w-xl flex-col items-center text-center">
        <p aria-hidden="true" className="font-mono text-display-lg font-semibold text-accent-text sm:text-[96px] sm:leading-none">
          404
        </p>
        <h1 className="mt-6 text-h1 font-semibold text-text">This page doesn't exist</h1>
        <p className="mt-3 text-body text-text-muted">The link may be broken, or the page may have moved.</p>
        <p className="mt-6 max-w-full truncate rounded-md border border-border bg-surface px-3 py-1.5 font-mono text-small text-text-muted">
          <span className="sr-only">Requested path: </span>
          {pathname}
        </p>

        <div className="mt-10 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link to="/" className={cn(buttonVariants({ size: "lg" }))}>
            <ArrowLeft aria-hidden="true" />
            Go home
          </Link>
          <Link to="/community" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            <Compass aria-hidden="true" />
            Browse the community
          </Link>
        </div>
      </div>
    </section>
  );
};

export default NotFound;
