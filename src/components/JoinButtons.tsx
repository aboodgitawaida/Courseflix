import { Link } from "@tanstack/react-router";

/** Make an account, or sign in to one, then come back to this page. */
export function JoinButtons({ redirect }: { redirect: string }) {
  return (
    <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
      <Link
        to="/auth"
        search={{ redirect, mode: "signup" }}
        className="inline-flex min-h-11 items-center rounded-full bg-brand px-5 text-sm font-semibold text-primary-foreground transition hover:bg-brand-glow"
      >
        Make a free account
      </Link>
      <Link
        to="/auth"
        search={{ redirect }}
        className="inline-flex min-h-11 items-center text-sm font-semibold underline decoration-white/25 underline-offset-4 transition hover:decoration-brand"
      >
        I have one
      </Link>
    </div>
  );
}
