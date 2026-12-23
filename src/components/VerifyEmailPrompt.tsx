import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { sendReviewVerification } from "@/lib/review-verification";

/** Shown in place of posting to people who signed up by email and haven't confirmed it yet. */
export function VerifyEmailPrompt({ email, loading }: { email?: string; loading: boolean }) {
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function send() {
    setSending(true);
    try {
      const result = await sendReviewVerification();
      if (result.error) toast.error(result.error);
      else if (result.alreadyVerified)
        await queryClient.invalidateQueries({ queryKey: ["review-verified"] });
      else {
        setSent(true);
        toast.success("Check your inbox for the confirmation link.");
      }
    } catch {
      toast.error("Could not send the email. Please try again.");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return <div className="glass mb-4 h-24 animate-pulse rounded-3xl" />;
  }

  return (
    <div className="glass mb-4 space-y-3 rounded-3xl border-brand/30 p-6">
      <h3 className="font-semibold">Confirm your email to post reviews</h3>
      <p className="text-sm text-muted-foreground">
        Reviews are only open to confirmed accounts, so nobody can post under someone else&apos;s
        email. We&apos;ll send a one-click link{email ? ` to ${email}` : ""}. Saving courses and
        adding friends work without it.
      </p>
      {sent ? (
        <p className="text-sm text-emerald-400">
          Link sent. Open it on any device, then come back here to rate.
        </p>
      ) : (
        <button
          type="button"
          onClick={send}
          disabled={sending}
          className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow disabled:opacity-60"
        >
          {sending ? "Sending…" : "Send confirmation link"}
        </button>
      )}
    </div>
  );
}
