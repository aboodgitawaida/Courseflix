import { createFileRoute } from "@tanstack/react-router";
import { RatePage, type RateStep } from "@/components/RatePage";
import { pageHead } from "@/lib/site";

export const Route = createFileRoute("/rate")({
  validateSearch: (search: Record<string, unknown>): { step?: RateStep } =>
    search["step"] === "rate" || search["step"] === "post" ? { step: search["step"] } : {},
  head: () =>
    pageHead({
      title: "Rate your UTM courses",
      description:
        "Tick the UTM courses you've taken and rate them all in a few minutes, four taps each. Your name is never shown, and it helps the next student choose.",
      path: "/rate",
    }),
  component: function Rate() {
    return <RatePage step={Route.useSearch().step} />;
  },
});
