import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
// The fonts the first screen needs (headline, body text, logo), fetched alongside the CSS.
import headlineFont from "@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2?url";
import bodyFont from "@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2?url";
import logoFont from "@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2?url";
import { Toaster } from "@/components/ui/sonner";
import { CourseUIProvider } from "@/hooks/use-course-ui";
import { SoundProvider } from "@/hooks/use-sound";
import { EagleProvider } from "@/hooks/use-eagle";
import { ThemeProvider } from "@/hooks/use-theme";
import { CommandPalette } from "@/components/CommandPalette";
import { CoursePreviewModal } from "@/components/CoursePreviewModal";
import { CompareDrawer } from "@/components/CompareDrawer";
import { StudyEagle } from "@/components/StudyEagle";
import { ProgramPickerSheet } from "@/components/ProgramPicker";
import { MajorProfileSync } from "@/components/MajorProfileSync";
import { DeviceShortlistSync } from "@/components/DeviceShortlistSync";
import { INTRO_HEAD_SCRIPT } from "@/lib/intro";
import { AUTH_HINT_HEAD_SCRIPT } from "@/lib/auth-hint";
import { NetworkStatusBanner } from "@/components/NetworkStatusBanner";
import { MobileTabBar } from "@/components/MobileTabBar";
import { InstallPrompt } from "@/components/InstallPrompt";
import { ConfirmEmailReminder } from "@/components/ConfirmEmailReminder";
import { supabase } from "@/integrations/supabase/client";
import { captureFirstTouchAttribution } from "@/lib/attribution";
import { inject as injectAnalytics } from "@vercel/analytics";
import { injectSpeedInsights } from "@vercel/speed-insights";
import { A11Y_ANNOUNCE_EVENT } from "@/lib/a11y";

function NotFoundComponent() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-4">
      {/* React moves this into <head>; search engines then skip the 404. */}
      <meta name="robots" content="noindex" />
      <div
        aria-hidden="true"
        className="mesh-blob left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 bg-brand/20"
      />
      <div className="relative max-w-xl text-center">
        <h1 className="text-outline font-mega text-[34vw] font-black leading-[0.8] md:text-[14rem]">
          404
        </h1>
        <h2 className="mt-2 font-mega text-3xl font-extrabold md:text-4xl">
          This episode{" "}
          <span className="font-serif-accent text-gradient-brand text-[1.15em]">
            doesn't exist.
          </span>
        </h2>
        <p className="mt-3 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-8">
          <Link
            to="/"
            className="shine inline-flex items-center justify-center rounded-full bg-brand px-6 py-3 text-sm font-semibold text-primary-foreground shadow-lg shadow-brand/30 transition-colors hover:bg-brand-glow"
          >
            Back to browsing
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { title: "Courseflix | Browse Every UTM Course" },
      {
        name: "description",
        content:
          "Pick UTM courses like you pick what to watch. Choose your program, get curated rows, save a shortlist, and share it with friends.",
      },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Courseflix" },
      { name: "theme-color", content: "#060607" },
      { property: "og:title", content: "Courseflix | Browse Every UTM Course" },
      {
        property: "og:description",
        content:
          "Pick UTM courses like you pick what to watch. Choose your program, get curated rows, save a shortlist, and share it with friends.",
      },
      { property: "og:site_name", content: "Courseflix" },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "https://www.courseflix.ca/og-image.jpg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      {
        property: "og:image:alt",
        content: "Courseflix: pick UTM courses like you pick what to watch",
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Courseflix | Browse Every UTM Course" },
      {
        name: "twitter:description",
        content:
          "Pick UTM courses like you pick what to watch. Choose your program, get curated rows, save a shortlist, and share it with friends.",
      },
      { name: "twitter:image", content: "https://www.courseflix.ca/og-image.jpg" },
      {
        name: "twitter:image:alt",
        content: "Courseflix: pick UTM courses like you pick what to watch",
      },
      { name: "robots", content: "index, follow" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      ...[headlineFont, bodyFont, logoFont].map((href) => ({
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href,
        crossOrigin: "anonymous" as const,
      })),
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/eagle-favicon-v5-32x32.png" },
      { rel: "shortcut icon", type: "image/x-icon", href: "/eagle-favicon-v5.ico" },
      { rel: "icon", type: "image/x-icon", href: "/eagle-favicon-v5.ico" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/eagle-apple-touch-icon-v5.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    // The intro and auth-hint scripts may add classes/styles to <html> before hydration.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_HEAD_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: AUTH_HINT_HEAD_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    captureFirstTouchAttribution();
    // Cookieless page-view and web-vitals tracking; no-ops outside Vercel.
    injectAnalytics();
    injectSpeedInsights();
  }, []);

  useEffect(() => {
    const onAnnouncement = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (typeof message === "string") setAnnouncement(message);
    };
    window.addEventListener(A11Y_ANNOUNCE_EVENT, onAnnouncement);
    return () => window.removeEventListener(A11Y_ANNOUNCE_EVENT, onAnnouncement);
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
      // Swap the account's list for this device's, so it isn't left up for the next person.
      else void queryClient.resetQueries({ queryKey: ["shortlist"] });
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SoundProvider>
          <EagleProvider>
            <CourseUIProvider>
              <NetworkStatusBanner />
              <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                {announcement}
              </p>
              <Outlet />
              <CommandPalette />
              <CoursePreviewModal />
              <ProgramPickerSheet />
              <MajorProfileSync />
              <DeviceShortlistSync />
              <CompareDrawer />
              <StudyEagle />
              <MobileTabBar />
              <InstallPrompt />
              <ConfirmEmailReminder />
              <Toaster position="top-center" />
            </CourseUIProvider>
          </EagleProvider>
        </SoundProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
