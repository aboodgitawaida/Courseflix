// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyRating, readDraft, writeDraft, type DraftRating } from "@/lib/rating-draft";
import { RatePage, type RateStep } from "./RatePage";

const state = vi.hoisted(() => ({
  user: null as { id: string; email: string } | null,
  verified: true,
  mine: [] as Array<{ course_code: string; rating: number }>,
  submit: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: object }) => (
    <a href={`${to}${search ? `?${new URLSearchParams({ ...search })}` : ""}`}>{children}</a>
  ),
  useNavigate: () => state.navigate,
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: state.user, loading: false }) }));
vi.mock("@/lib/session", () => ({
  getSessionUser: async () => ({ data: { user: state.user }, error: null }),
}));
vi.mock("@/lib/submit-ratings", () => ({ submitRatings: state.submit }));
vi.mock("@/lib/review-verification", () => ({ sendReviewVerification: vi.fn() }));
vi.mock("@/lib/ratings", () => ({
  useMyRatings: () => ({ data: state.mine, isPending: false }),
  useReviewVerification: () => ({ verified: state.verified, loading: false }),
  useAllCourseStats: () => ({ data: new Map([["CSC108H5", { rating_count: 2 }]]) }),
}));
vi.mock("@/components/TopNav", () => ({ TopNav: () => null }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }) }));

const rated = (code: string, more: Partial<DraftRating> = {}): DraftRating => ({
  ...emptyRating(code),
  rating: 4,
  difficulty: 3,
  workload: 2,
  again: true,
  ...more,
});
const accept = async ({ data }: { data: Array<{ course_code: string }> }) => ({
  saved: data.map((r) => r.course_code),
  alreadyRated: [],
  blocked: [],
});
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const toastError = () => vi.mocked(toast.error).mock.lastCall?.[0];

let goTo: (step?: RateStep) => void;
function Page({ start }: { start?: RateStep }) {
  const [step, setStep] = useState(start);
  goTo = setStep;
  return <RatePage step={step} />;
}
const show = (start?: RateStep) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Page start={start} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.scrollTo = vi.fn();
  state.user = null;
  state.verified = true;
  state.mine = [];
  state.submit.mockReset().mockImplementation(accept);
  state.navigate.mockImplementation(({ search }: { search: { step?: RateStep } }) =>
    goTo(search.step),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("rating several courses", () => {
  it("goes from ticking to rating to posting", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    state.user = { id: "u1", email: "a@b.ca" };
    show();
    fireEvent.click(screen.getByRole("checkbox", { name: /CSC108H5/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: /PSY100Y5/ }));
    fireEvent.click(button("Rate them"));

    // The four answers finish a course, and tapping the last one brings up the next.
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("CSC108H5");
    fireEvent.pointerDown(screen.getByRole("article"));
    fireEvent.click(screen.getByRole("radio", { name: "5 stars, Loved it" }));
    fireEvent.click(screen.getByRole("radio", { name: "2 out of 5, easy" }));
    fireEvent.click(screen.getByRole("radio", { name: "4 out of 5, heavy" }));
    fireEvent.click(screen.getByRole("radio", { name: "No" }));
    act(() => void vi.advanceTimersByTime(500));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("PSY100Y5");
    expect(screen.getAllByRole("radio").every((r) => !(r as HTMLInputElement).checked)).toBe(true);

    // Stopping early posts the finished one and keeps the other.
    fireEvent.click(button("Finish"));
    expect(heading()).toBe("Ready to post.");
    fireEvent.click(button("Post 1 rating"));
    await waitFor(() => expect(heading()).toBe("Thank you."));
    expect(state.submit).toHaveBeenCalledExactlyOnceWith({
      data: [
        {
          course_code: "CSC108H5",
          rating: 5,
          difficulty: 2,
          workload: 4,
          would_take_again: false,
          prof_name: null,
          comment: null,
        },
      ],
    });
    expect(screen.getByText("Needs 1 more rating")).toBeInTheDocument();
    expect(readDraft("u1")).toEqual([emptyRating("PSY100Y5")]);
    fireEvent.click(button("Rate the other 1"));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("PSY100Y5");
  });

  it("doesn't skip ahead while someone is choosing with the keyboard", () => {
    vi.useFakeTimers();
    writeDraft(null, [rated("CSC108H5", { again: null }), emptyRating("PSY100Y5")]);
    show("rate");
    fireEvent.keyDown(screen.getByRole("article"), { key: "ArrowRight" });
    fireEvent.click(screen.getByRole("radio", { name: "Yes" }));
    act(() => void vi.advanceTimersByTime(2000));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("CSC108H5");
  });

  it("lets someone rate first and sign in after, then takes them straight to posting", () => {
    writeDraft(null, [rated("CSC108H5")]);
    const { unmount } = show("post");
    expect(screen.getByRole("link", { name: "Sign in to post 1" })).toHaveAttribute(
      "href",
      "/auth?redirect=%2Frate",
    );
    expect(screen.queryByRole("button", { name: /^Post/ })).not.toBeInTheDocument();
    unmount();

    state.user = { id: "u1", email: "a@b.ca" };
    show();
    expect(heading()).toBe("Ready to post.");
    expect(button("Post 1 rating")).toBeInTheDocument();
    expect(readDraft(null)).toEqual([]);
  });

  it("asks for a confirmed email instead of posting", () => {
    state.user = { id: "u1", email: "a@b.ca" };
    state.verified = false;
    writeDraft("u1", [rated("CSC108H5")]);
    show();
    expect(button("Send confirmation link")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Post 1/ })).not.toBeInTheDocument();
  });

  it("goes back to the start when there's nothing to rate or post", () => {
    show("post");
    expect(heading()).toBe("Rate your courses.");
    expect(state.navigate).toHaveBeenCalledWith({ to: "/rate", search: {}, replace: true });
  });
});

describe("courses this account already rated", () => {
  beforeEach(() => {
    state.user = { id: "u1", email: "a@b.ca" };
    state.mine = [{ course_code: "CSC108H5", rating: 4 }];
  });

  it("can't be ticked again", () => {
    show();
    expect(screen.getByRole("checkbox", { name: /CSC108H5.*You gave it 4★/ })).toBeDisabled();
  });

  it("are taken off the list, and it says why", () => {
    writeDraft("u1", [rated("CSC108H5")]);
    show();
    expect(screen.getByText(/You had already rated CSC108H5/)).toBeInTheDocument();
    expect(readDraft("u1")).toEqual([]);
    expect(state.submit).not.toHaveBeenCalled();
  });
});

describe("when posting doesn't go to plan", () => {
  beforeEach(() => {
    state.user = { id: "u1", email: "a@b.ca" };
  });

  it("keeps a blocked rating with the reason next to it, and posts the rest", async () => {
    writeDraft("u1", [rated("CSC108H5", { comment: "Call 905…" }), rated("PSY100Y5")]);
    state.submit.mockResolvedValueOnce({
      saved: ["PSY100Y5"],
      alreadyRated: [],
      blocked: [{ code: "CSC108H5", message: "Take out the phone number." }],
    });
    show();
    fireEvent.click(button("Post 2 ratings"));
    const row = (await screen.findByRole("alert")).closest("li")!;
    expect(row).toHaveTextContent("Not posted yet. Take out the phone number.");
    expect(toastError()).toBe("1 rating posted. 1 comment needs a change first.");
    expect(heading()).toBe("Ready to post.");

    const comment = within(row).getByRole("textbox", { name: /Comment on CSC108H5/ });
    fireEvent.change(comment, { target: { value: "Go to office hours." } });
    fireEvent.click(button("Post 1 rating"));
    await waitFor(() => expect(heading()).toBe("Thank you."));
    expect(state.submit.mock.lastCall![0].data[0].comment).toBe("Go to office hours.");
    expect(screen.getByText(/2 ratings posted/)).toBeInTheDocument();
  });

  it("loses nothing when the connection drops partway", async () => {
    const codes = Array.from({ length: 12 }, (_, i) => `CSC${108 + i}H5`);
    writeDraft(
      "u1",
      ["CSC108H5", "CSC148H5", "CSC207H5", "CSC236H5", "CSC258H5", "CSC209H5", "CSC263H5"]
        .concat(["MAT102H5", "PSY100Y5", "SOC100H5", "ECO101H5", "STA256H5"])
        .map((code) => rated(code)),
    );
    state.submit
      .mockImplementationOnce(accept)
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    show();
    fireEvent.click(button(`Post ${codes.length} ratings`));
    await waitFor(() => expect(toastError()).toContain("still saved here"));
    expect(readDraft("u1").map((r) => r.code)).toEqual(["ECO101H5", "STA256H5"]);

    // The lost request had gone through after all, so these count as posted, not as repeats.
    state.submit.mockResolvedValueOnce({
      saved: ["STA256H5"],
      alreadyRated: ["ECO101H5"],
      blocked: [],
    });
    fireEvent.click(button("Post 2 ratings"));
    await waitFor(() => expect(heading()).toBe("Thank you."));
    expect(screen.getByText(/12 ratings posted/)).toBeInTheDocument();
    expect(screen.queryByText(/already rated/)).not.toBeInTheDocument();
  });

  it("says when the session has ended, in plain words", async () => {
    writeDraft("u1", [rated("CSC108H5")]);
    state.submit.mockRejectedValueOnce(new Error("Unauthorized: Invalid token"));
    show();
    fireEvent.click(button("Post 1 rating"));
    await waitFor(() => expect(toastError()).toContain("You've been signed out"));
    expect(readDraft("u1")).toEqual([rated("CSC108H5")]);
  });

  it("can undo removing a rating", () => {
    writeDraft("u1", [rated("CSC108H5", { comment: "Took ages to write" }), rated("PSY100Y5")]);
    show();
    fireEvent.click(button("Remove CSC108H5"));
    expect(readDraft("u1").map((r) => r.code)).toEqual(["PSY100Y5"]);
    const { action } = vi.mocked(toast).mock.lastCall![1] as unknown as {
      action: { onClick: () => void };
    };
    act(() => action.onClick());
    expect(readDraft("u1")).toContainEqual(rated("CSC108H5", { comment: "Took ages to write" }));
  });
});
