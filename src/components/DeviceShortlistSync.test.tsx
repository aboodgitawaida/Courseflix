// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readDeviceShortlist, removeFromDevice, saveToDevice } from "@/lib/device-shortlist";
import { DeviceShortlistSync } from "./DeviceShortlistSync";

const state = vi.hoisted(() => ({
  user: null as { id: string } | null,
  upsert: vi.fn(),
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    // Anything but an upsert (a delete, say) would throw here.
    from: (table: string) => ({ upsert: (...args: unknown[]) => state.upsert(table, ...args) }),
  },
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DeviceShortlistSync />
    </QueryClientProvider>,
  );

beforeEach(() => {
  window.localStorage.clear();
  state.user = null;
  state.upsert.mockReset().mockResolvedValue({ error: null });
});
afterEach(cleanup);

describe("device shortlist", () => {
  it("keeps the newest first, without repeats", () => {
    saveToDevice("CSC108H5");
    saveToDevice("MAT135H5");
    saveToDevice("CSC108H5");
    expect(readDeviceShortlist()).toEqual(["CSC108H5", "MAT135H5"]);
    removeFromDevice(["CSC108H5"]);
    expect(readDeviceShortlist()).toEqual(["MAT135H5"]);
  });

  it("ignores damaged or unexpected data", () => {
    const key = "courseflix.shortlist.device";
    for (const [stored, expected] of [
      ["not json", []],
      ['{"a":1}', []],
      ['["CSC108H5", 5, "<script>", "csc108h5"]', ["CSC108H5"]],
    ] as const) {
      window.localStorage.setItem(key, stored);
      expect(readDeviceShortlist()).toEqual(expected);
    }
  });
});

describe("DeviceShortlistSync", () => {
  it("does nothing while signed out or with nothing saved", () => {
    saveToDevice("CSC108H5");
    show();
    expect(state.upsert).not.toHaveBeenCalled();
    window.localStorage.clear();
    state.user = { id: "u1" };
    show();
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it("adds the courses to the account, then clears the device", async () => {
    saveToDevice("CSC108H5");
    saveToDevice("MAT135H5");
    state.user = { id: "u1" };
    show();
    await waitFor(() => expect(readDeviceShortlist()).toEqual([]));
    expect(state.upsert).toHaveBeenCalledExactlyOnceWith(
      "shortlists",
      [
        { user_id: "u1", course_code: "MAT135H5" },
        { user_id: "u1", course_code: "CSC108H5" },
      ],
      // Courses already on the account are left exactly as they are.
      { onConflict: "user_id,course_code", ignoreDuplicates: true },
    );
  });

  it("keeps the courses on the device when the account can't be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    state.upsert.mockResolvedValue({ error: new Error("offline") });
    saveToDevice("CSC108H5");
    state.user = { id: "u1" };
    show();
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(readDeviceShortlist()).toEqual(["CSC108H5"]);
  });
});
