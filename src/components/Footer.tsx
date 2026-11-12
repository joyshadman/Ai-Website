import { Link } from "react-router-dom";
import { BrandLink } from "./shell/BrandLink";
import { NAV_LINKS } from "./shell/nav";
import { authClient } from "@/lib/auth-client";

const linkClass =
  "rounded-sm text-small text-text-muted outline-none transition-colors duration-fast ease-standard hover:text-text focus-visible:focus-ring";

/** The shell footer (spec 0020), with legal links (spec 0035). */
const Footer = () => {
  const { data: session } = authClient.useSession();
  const account = session?.user
    ? [{ name: "Settings", path: "/account/settings" }]
    : [{ name: "Sign in", path: "/auth/signin" }];

  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div className="flex flex-col items-start gap-4">
          <BrandLink full />
          <p className="max-w-xs text-small text-text-muted">
            Describe a website. Get a real one you can edit and publish.
          </p>
        </div>

        <nav aria-label="Product">
          <h2 className="mb-4 text-caption font-semibold uppercase tracking-wider text-text">Product</h2>
          <ul className="flex flex-col gap-3">
            {NAV_LINKS.map(link => (
              <li key={link.path}>
                <Link to={link.path} className={linkClass}>
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Account">
          <h2 className="mb-4 text-caption font-semibold uppercase tracking-wider text-text">Account</h2>
          <ul className="flex flex-col gap-3">
            {account.map(link => (
              <li key={link.path}>
                <Link to={link.path} className={linkClass}>
                  {link.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Legal">
          <h2 className="mb-4 text-caption font-semibold uppercase tracking-wider text-text">Legal</h2>
          <ul className="flex flex-col gap-3">
            <li><Link to="/privacy" className={linkClass}>Privacy</Link></li>
            <li><Link to="/terms" className={linkClass}>Terms</Link></li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-6 py-6 text-caption text-text-muted">
          &copy; {new Date().getFullYear()} Apexium AI. All rights reserved.
        </p>
      </div>
    </footer>
  );
};

export default Footer;
