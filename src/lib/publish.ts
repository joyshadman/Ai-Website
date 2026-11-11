import { toast } from "sonner";
import api from "@/configs/axios";
import { getAppOrigin } from "@/config/env";

/**
 * The one publish action for the builder and the editor (spec 0016). It sets the state explicitly,
 * so a repeated click never flips it back. On publish the share link is copied and shown.
 * Resolves the new state, or null when it failed (the toast already explains why).
 */
export async function setPublished(projectId: string, published: boolean): Promise<boolean | null> {
  try {
    const { data } = await api.put(`/api/project/published/${projectId}`, { published });
    if (!data.isPublished) {
      toast.success("Your site is unpublished. The link now shows it as not published.");
      return false;
    }
    const link = `${getAppOrigin()}${data.url}`;
    const copied = await navigator.clipboard?.writeText(link).then(() => true, () => false);
    toast.success("Your site is live", {
      description: copied ? `Link copied: ${link}` : link,
      action: { label: "Open", onClick: () => window.open(link, "_blank", "noopener") },
      duration: 8000,
    });
    return true;
  } catch (err: any) {
    toast.error(err?.response?.data?.error || "Publishing failed. Try again.");
    return null;
  }
}
