import { toast } from "sonner";

export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(done);
  } catch {
    toast.error("Your browser blocked copying. Select the text and copy it instead.");
  }
}

/** The phone's own share sheet (Messages, Instagram, WhatsApp); a copied link everywhere else. */
export async function shareLink({
  title,
  text,
  url,
}: {
  title: string;
  text: string;
  url: string;
}) {
  const phone = window.matchMedia?.("(pointer: coarse)").matches;
  if (phone && navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return; // they changed their mind
    }
  }
  await copyText(url, "Link copied");
}
