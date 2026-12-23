import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useShortlist, useToggleShortlist } from "@/lib/ratings";

// One offer per visit is enough; after that a save just says it worked.
let offeredAccount = false;

/** Adds a course to the shortlist or takes it off, with or without an account. */
export function useSaveCourse(code: string) {
  const navigate = useNavigate();
  const { data: list = [] } = useShortlist();
  const toggle = useToggleShortlist();
  const saved = list.includes(code);

  /** Resolves to true when the course was added. */
  async function toggleSaved(): Promise<boolean> {
    try {
      const where = await toggle.mutateAsync({ code, saved });
      if (saved) {
        toast.success(`${code} removed from your shortlist`);
      } else if (where === "account") {
        toast.success(`${code} added to your shortlist`);
      } else if (offeredAccount) {
        toast.success(`${code} saved on this device`);
      } else {
        offeredAccount = true;
        toast.success(`${code} saved on this device`, {
          description: "Make a free account to keep your list on every device.",
          duration: 8000,
          action: {
            label: "Keep it",
            onClick: () =>
              void navigate({ to: "/auth", search: { redirect: "/list", mode: "signup" } }),
          },
        });
      }
      return !saved;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update shortlist");
      return false;
    }
  }

  return { saved, toggleSaved, saving: toggle.isPending };
}
