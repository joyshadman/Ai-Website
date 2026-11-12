import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Globe, Loader2, Plus, RotateCw, Search, TriangleAlert } from "lucide-react";
import api from "@/configs/axios";
import { getApiErrorMessage } from "@/lib/api-error";
import { thumbnailHtml } from "@/lib/thumbnailHtml";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/* Community gallery (spec 0026). */

interface GalleryProject {
  id: string;
  name: string;
  author: string;
  updatedAt: string;
  code: string;
}
type Sort = "new" | "old";

const GRID = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";
const dateFormat = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

function CardSkeleton() {
  return (
    <div aria-hidden="true" className="overflow-hidden rounded-lg border border-border bg-surface">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="flex flex-col gap-2 p-5">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
    </div>
  );
}

function GalleryCard({ project }: { project: GalleryProject }) {
  const updated = new Date(project.updatedAt);
  return (
    <li>
      <Link
        to={`/preview/${project.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm outline-none transition-shadow duration-base ease-standard hover:shadow-md focus-visible:focus-ring"
      >
        <span className="relative block aspect-video overflow-hidden border-b border-border bg-raised">
          {project.code ? (
            // Only the Tailwind styling script survives thumbnailHtml; no allow-same-origin (AC-3).
            <iframe
              srcDoc={thumbnailHtml(project.code)}
              title=""
              sandbox="allow-scripts"
              loading="lazy"
              tabIndex={-1}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-25 border-0 bg-bg"
            />
          ) : (
            <Globe aria-hidden="true" className="absolute inset-0 m-auto size-8 text-text-muted" />
          )}
        </span>
        <span className="flex flex-col gap-1 p-5">
          <span className="truncate text-body font-semibold text-text group-hover:text-accent-text" title={project.name}>
            {project.name}
          </span>
          <span className="text-small text-text-muted">
            by {project.author} · <time dateTime={updated.toISOString()}>{dateFormat.format(updated)}</time>
          </span>
        </span>
      </Link>
    </li>
  );
}

function StateBlock({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-border bg-surface px-6 py-20 text-center">
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-accent-subtle text-accent-text [&_svg]:size-6">
        {icon}
      </span>
      <h2 className="mt-5 text-h4 font-semibold text-text">{title}</h2>
      <p className="mt-2 max-w-sm text-body text-text-muted">{body}</p>
      <div className="mt-6">{action}</div>
    </div>
  );
}

export default function Community() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [sort, setSort] = useState<Sort>("new");
  const [projects, setProjects] = useState<GalleryProject[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const load = useCallback(
    async (cursor: string | null) => {
      const id = ++requestId.current;
      if (cursor) setLoadingMore(true);
      else setStatus("loading");
      try {
        const { data } = await api.get<{ projects: GalleryProject[]; nextCursor: string | null }>("/api/project/published", {
          params: { q: debounced || undefined, sort, cursor: cursor ?? undefined },
        });
        if (id !== requestId.current) return; // a newer search replaced this one
        setProjects(prev => (cursor ? [...prev, ...data.projects] : data.projects));
        setNextCursor(data.nextCursor);
        setStatus("ready");
      } catch (err) {
        if (id !== requestId.current) return;
        setError(getApiErrorMessage(err, "The server didn't respond."));
        if (!cursor) setStatus("error");
      } finally {
        if (id === requestId.current) setLoadingMore(false);
      }
    },
    [debounced, sort]
  );

  useEffect(() => {
    void load(null);
  }, [load]);

  return (
    <div className="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+48px)] text-text sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-h1 font-semibold">Community</h1>
            <p className="mt-2 max-w-lg text-body text-text-muted">Sites people published with Apexium. Open one to see it live.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <Input type="search" aria-label="Search sites" placeholder="Search sites" value={query} onChange={e => setQuery(e.target.value)} className="pl-9" />
            </div>
            <label className="flex items-center gap-2 text-small text-text-muted">
              Sort
              <select
                value={sort}
                onChange={e => setSort(e.target.value as Sort)}
                className="h-9 rounded-md border border-border-strong bg-surface px-3 text-small text-text outline-none focus-visible:focus-ring"
              >
                <option value="new">Newest</option>
                <option value="old">Oldest</option>
              </select>
            </label>
          </div>
        </header>

        {status === "loading" && (
          <ul className={GRID} aria-busy="true" aria-label="Loading the gallery">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <CardSkeleton />
              </li>
            ))}
          </ul>
        )}

        {status === "error" && (
          <StateBlock
            icon={<TriangleAlert />}
            title="Couldn't load the gallery."
            body={error}
            action={
              <Button variant="secondary" onClick={() => void load(null)}>
                <RotateCw aria-hidden="true" />
                Try again
              </Button>
            }
          />
        )}

        {status === "ready" && projects.length === 0 && (debounced ? (
          <StateBlock
            icon={<Search />}
            title={`No sites match "${debounced}"`}
            body="Check the spelling, or search for another word in the name."
            action={<Button variant="secondary" onClick={() => setQuery("")}>Clear search</Button>}
          />
        ) : (
          <StateBlock
            icon={<Globe />}
            title="No published sites yet"
            body="Publish a site and it shows up here for everyone."
            action={
              <Link to="/" className={buttonVariants({ size: "lg" })}>
                <Plus aria-hidden="true" />
                Create a site
              </Link>
            }
          />
        ))}

        {status === "ready" && projects.length > 0 && (
          <>
            <ul className={GRID}>
              {projects.map(p => (
                <GalleryCard key={p.id} project={p} />
              ))}
            </ul>
            {nextCursor && (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" onClick={() => void load(nextCursor)} disabled={loadingMore} aria-busy={loadingMore || undefined}>
                  {loadingMore && <Loader2 aria-hidden="true" className="animate-spin" />}
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
