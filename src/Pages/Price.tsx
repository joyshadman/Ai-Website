import { Link } from "react-router-dom";
import { Check, Clock, Coins, Megaphone } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { usePublicConfig, type PublicConfig } from "./landing/usePublicConfig";

/*
 * Pricing (spec 0027). Paid plans are shown but cannot be bought yet: the API's purchase route
 * is not built, so no element on this page may lead to it.
 */

type Plan = {
  title: string;
  description: string;
  features: string[];
  comingSoon?: boolean;
};

const freeFeatures = (c: PublicConfig | null) =>
  c
    ? [
        `${c.dailyCredits} credits when you sign up`,
        `Each AI generation or edit uses ${c.generationCost} credits`,
        `Credits refill to ${c.dailyCredits} every day at midnight UTC`,
        `Up to ${c.dailyStartLimit} generations a day`,
        "Visual editor and publishing included",
      ]
    : [
        "Free credits when you sign up",
        "Each AI generation or edit uses credits",
        "Credits refill every day at midnight UTC",
        "A daily limit on generations",
        "Visual editor and publishing included",
      ];

function PlanCard({ plan, free }: { plan: Plan; free?: boolean }) {
  return (
    <li
      className={cn(
        "relative flex flex-col rounded-lg border p-8",
        free ? "border-accent-text bg-raised shadow-lg" : "border-border bg-surface"
      )}
    >
      <span
        className={cn(
          "absolute -top-3 left-8 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-caption font-medium",
          free ? "bg-accent text-on-accent" : "border border-border bg-bg text-text-muted"
        )}
      >
        {plan.comingSoon && <Clock aria-hidden="true" className="size-3" />}
        {plan.comingSoon ? "Coming soon" : "Available now"}
      </span>
      <h2 className="text-h3 font-semibold text-text">{plan.title}</h2>
      <p className="mt-2 text-small text-text-muted">{plan.description}</p>
      <p className="mt-6 flex items-baseline gap-1">
        {plan.comingSoon ? (
          <span className="text-display font-semibold text-text-muted">Soon</span>
        ) : (
          <>
            <span className="text-display font-semibold text-text">$0</span>
            <span className="text-small text-text-muted">/month</span>
          </>
        )}
      </p>
      <ul className={cn("mt-8 flex flex-1 flex-col gap-3", plan.comingSoon && "opacity-60")}>
        {plan.features.map(f => (
          <li key={f} className="flex items-start gap-3 text-small text-text">
            <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-subtle text-accent-text">
              <Check className="size-3" />
            </span>
            {f}
          </li>
        ))}
      </ul>
      {plan.comingSoon ? (
        <Button variant="outline" size="lg" disabled className="mt-10 w-full">
          Coming soon
        </Button>
      ) : (
        <Link to="/" className={cn(buttonVariants({ size: "lg" }), "mt-10 w-full")}>
          Start building free
        </Link>
      )}
    </li>
  );
}

export default function Price() {
  const config = usePublicConfig();
  const plans: Plan[] = [
    { title: "Free", description: "Everything you need to build and publish a site today. No card needed.", features: freeFeatures(config) },
    {
      title: "Premium",
      comingSoon: true,
      description: "For creators who build often. Not available to buy yet.",
      features: ["More credits every day", "More websites", "Custom domains", "Priority generation"],
    },
    {
      title: "Luxury",
      comingSoon: true,
      description: "For teams and agencies. Not available to buy yet.",
      features: ["Everything in Premium", "Team access", "White label options", "Direct support"],
    },
  ];

  return (
    <div className="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+64px)] text-text sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mx-auto mb-16 max-w-2xl text-center">
          <h1 className="text-display font-semibold">Pricing</h1>
          <p className="mt-4 text-body text-text-muted md:text-h4 md:font-normal">
            Building is free today. Paid plans are coming, and nothing on this page charges you.
          </p>
        </header>

        <ul className="grid grid-cols-1 gap-8 md:grid-cols-3">
          {plans.map((plan, i) => (
            <PlanCard key={plan.title} plan={plan} free={i === 0} />
          ))}
        </ul>

        <section aria-label="Notes" className="mx-auto mt-20 grid max-w-4xl gap-8 border-t border-border pt-16 md:grid-cols-2">
          {[
            { Icon: Coins, title: "What uses credits", body: "New sites and AI changes use credits. Editing on the canvas doesn't." },
            { Icon: Megaphone, title: "Paid plans", body: "We'll announce paid plans here first. Until then, Apexium is free to use." },
          ].map(({ Icon, title, body }) => (
            <div key={title} className="flex gap-4">
              <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-md bg-accent-subtle text-accent-text">
                <Icon className="size-5" />
              </span>
              <div>
                <h2 className="text-h4 font-semibold">{title}</h2>
                <p className="mt-1 text-small text-text-muted">{body}</p>
              </div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
