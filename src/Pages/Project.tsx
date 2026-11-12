import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ExternalLink, FolderOpen, Loader2, Plus, RotateCw, Search, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import api from "@/configs/axios";
import { getApiErrorMessage } from "@/lib/api-error";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { thumbnailHtml } from "@/lib/thumbnailHtml";

/* Your sites (spec 0023). */

interface ProjectData {
  id: string;
  name: string;
  updatedAt: string;
  isPublished: boolean;
  current_code?: string | null;
}

const GRID = "grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3";

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface" aria-hidden="true">
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="flex flex-col gap-3 p-5">
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-2 h-9 w-full" />
      </div>
    </div>
  );
}

function Thumbnail({ project }: { project: ProjectData }) {
  return (
    <Link
      to={`/project/${project.id}`}
      tabIndex={-1}
      aria-hidden="true"
      className="relative block aspect-video overflow-hidden border-b border-border bg-raised"
    >
      {project.current_code ? (
        // Only the Tailwind styling script survives thumbnailHtml; the opaque origin sandbox keeps it away from the app (AC-7).
        <iframe
          srcDoc={thumbnailHtml(project.current_code)}
          title=""
          sandbox="allow-scripts"
          loading="lazy"
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-25 border-0 bg-bg"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center gap-2 text-small text-text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Generating
        </span>
      )}
    </Link>
  );
}

function ProjectCard({ project, onDelete }: { project: ProjectData; onDelete: (p: ProjectData) => void }) {
  const updated = new Date(project.updatedAt);
  return (
    <li className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm transition-shadow duration-base ease-standard hover:shadow-md">
      <Thumbnail project={project} />
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-body font-semibold text-text" title={project.name}>
              {project.name}
            </h2>
            <p className="mt-1 text-small text-text-muted">
              <time dateTime={updated.toISOString()} title={updated.toLocaleString()}>
                Edited {formatDistanceToNow(updated, { addSuffix: true })}
              </time>
            </p>
          </div>
          <span
            className={cn(
              "shrink-0 rounded-full px-2.5 py-0.5 text-caption font-medium",
              project.isPublished ? "bg-success-subtle text-success" : "bg-raised text-text-muted"
            )}
          >
            {project.isPublished ? "Live" : "Draft"}
          </span>
        </div>
        <div className="mt-auto flex items-center gap-2">
          <Link to={`/project/${project.id}`} className={cn(buttonVariants({ size: "sm" }), "flex-1")}>
            Open
            <span className="sr-only">: {project.name}</span>
          </Link>
          {project.current_code && (
            <Link to={`/preview/${project.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
              <ExternalLink aria-hidden="true" />
              Preview
              <span className="sr-only">: {project.name}</span>
            </Link>
          )}
          <Button variant="ghost" size="icon" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project)}>
            <Trash2 />
          </Button>
        </div>
      </div>
    </li>
  );
}

function DeleteDialog({ project, onClose, onDeleted }: { project: ProjectData | null; onClose: () => void; onDeleted: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setBusy(false);
    setError("");
  }, [project?.id]);

  const confirm = async () => {
    if (!project) return;
    setBusy(true);
    setError("");
    try {
      await api.delete(`/api/project/${project.id}`);
      onDeleted(project.id);
      toast.success("Site deleted");
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, "Couldn't delete the site. Try again."));
      setBusy(false);
    }
  };

  return (
    <Dialog open={project !== null} onOpenChange={open => !open && !busy && onClose()}>
      <DialogContent>
        <DialogTitle>Delete "{project?.name}"?</DialogTitle>
        <DialogDescription>This deletes the site and all its versions. You can't undo this.</DialogDescription>
        {error && (
          <p role="alert" className="mt-4 rounded-md bg-danger-subtle px-3 py-2 text-small text-danger">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={confirm} loading={busy}>
            Delete site
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EmptyState({ icon, title, body, action }: { icon: React.ReactNode; title: string; body: string; action: React.ReactNode }) {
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

export default function ProjectPage() {
  const [projects, setProjects] = useState<ProjectData[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [toDelete, setToDelete] = useState<ProjectData | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await api.get<{ projects: ProjectData[] }>("/api/user/projects");
      setProjects(data.projects ?? []);
      setStatus("ready");
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "The server didn't respond."));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const query = search.trim().toLowerCase();
  const filtered = query ? projects.filter(p => p.name.toLowerCase().includes(query)) : projects;
  const newSite = (
    <Link to="/" className={buttonVariants()}>
      <Plus aria-hidden="true" />
      New site
    </Link>
  );

  return (
    <div className="bg-bg px-4 pb-24 pt-[calc(var(--header-height)+48px)] text-text sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-h1 font-semibold">Your sites</h1>
            <p className="mt-2 text-body text-text-muted" aria-live="polite">
              {status === "ready" ? `${projects.length} ${projects.length === 1 ? "site" : "sites"}` : " "}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative sm:w-64">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
              <Input
                type="search"
                aria-label="Search sites"
                placeholder="Search sites"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            {newSite}
          </div>
        </header>

        {status === "loading" && (
          <ul className={GRID} aria-busy="true" aria-label="Loading your sites">
            {Array.from({ length: 6 }, (_, i) => (
              <li key={i}>
                <CardSkeleton />
              </li>
            ))}
          </ul>
        )}

        {status === "error" && (
          <EmptyState
            icon={<TriangleAlert />}
            title="Couldn't load your sites."
            body={loadError}
            action={
              <Button variant="secondary" onClick={() => void load()}>
                <RotateCw aria-hidden="true" />
                Try again
              </Button>
            }
          />
        )}

        {status === "ready" && projects.length === 0 && (
          <EmptyState
            icon={<FolderOpen />}
            title="No sites yet"
            body="Describe a website and Apexium builds the first version."
            action={
              <Link to="/" className={buttonVariants({ size: "lg" })}>
                <Plus aria-hidden="true" />
                Create a site
              </Link>
            }
          />
        )}

        {status === "ready" && projects.length > 0 && filtered.length === 0 && (
          <EmptyState
            icon={<Search />}
            title={`No sites match "${search.trim()}"`}
            body="Check the spelling, or search for another word in the name."
            action={
              <Button variant="secondary" onClick={() => setSearch("")}>
                Clear search
              </Button>
            }
          />
        )}

        {status === "ready" && filtered.length > 0 && (
          <ul className={GRID}>
            {filtered.map(project => (
              <ProjectCard key={project.id} project={project} onDelete={setToDelete} />
            ))}
          </ul>
        )}
      </div>

      <DeleteDialog
        project={toDelete}
        onClose={() => setToDelete(null)}
        onDeleted={id => setProjects(prev => prev.filter(p => p.id !== id))}
      />
    </div>
  );
}
