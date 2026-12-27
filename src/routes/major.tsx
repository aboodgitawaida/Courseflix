import { createFileRoute } from "@tanstack/react-router";
import { MyMajor } from "@/components/MyMajor";
import { pageHead } from "@/lib/site";

export const Route = createFileRoute("/major")({
  head: () =>
    pageHead({
      title: "My major",
      description:
        "Pick your UTM program, tick what you’ve taken, and see what’s left, what you can take this term and which courses still have seats.",
      path: "/major",
    }),
  component: MyMajor,
});
