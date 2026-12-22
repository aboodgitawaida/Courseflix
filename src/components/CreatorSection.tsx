import { Mail, Code2, ArrowUpRight } from "lucide-react";
import { GithubIcon, InstagramIcon, LinkedinIcon } from "@/components/BrandIcons";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useReveal } from "@/hooks/use-reveal";

const SOCIALS = [
  { href: "https://github.com/aboodgitawaida", label: "GitHub", icon: GithubIcon },
  {
    href: "https://www.linkedin.com/in/abood-awaida/",
    label: "LinkedIn",
    icon: LinkedinIcon,
  },
  { href: "https://www.instagram.com/abood.awaida/", label: "Instagram", icon: InstagramIcon },
];

export function CreatorSection() {
  const ref = useReveal<HTMLElement>();

  // scroll-mt keeps the Creator link from landing under the sticky nav and filter chips (plus the 28px
  // the reveal animation lifts the section after the jump).
  return (
    <section ref={ref} id="creator" className="reveal scroll-mt-40 px-6 pb-12 md:px-10 md:pb-32">
      <div className="glass relative overflow-hidden rounded-[2rem] p-5 md:p-14">
        <div
          className="mesh-blob pointer-events-none -right-24 -top-24 h-80 w-80 bg-brand/25"
          aria-hidden="true"
        />
        <div
          className="mesh-blob pointer-events-none -bottom-32 left-1/3 h-72 w-72 bg-violet/15 [animation-delay:-8s]"
          aria-hidden="true"
        />

        <div className="relative grid grid-cols-[auto_1fr] items-center gap-x-3.5 md:gap-x-14">
          <div className="glow-ring grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand via-brand-glow to-brand-2 font-mega text-xl font-black text-primary-foreground shadow-2xl shadow-brand/40 md:row-span-2 md:h-48 md:w-48 md:rounded-[2rem] md:text-6xl">
            AA
          </div>
          <div className="max-w-3xl">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-brand md:text-xs md:tracking-[0.3em]">
              Made by a student<span className="max-md:hidden">, for students</span>
            </div>
            <h2 className="mt-1 whitespace-nowrap font-mega text-2xl font-extrabold leading-[0.95] md:mt-3 md:whitespace-normal md:text-6xl">
              Abood{" "}
              <span className="font-serif-accent text-gradient-brand text-[1.15em]">Awaida</span>
              <VerifiedBadge className="ml-1.5 h-[0.6em] w-[0.6em] md:ml-2" />
            </h2>
            <p className="mt-1 text-xs font-semibold text-muted-foreground md:mt-2 md:text-sm">
              Software developer ·{" "}
              <abbr className="no-underline md:hidden" title="University of Toronto Mississauga">
                UTM
              </abbr>
              <span className="max-md:hidden">University of Toronto Mississauga</span>
            </p>
          </div>
          <div className="col-span-2 max-w-3xl md:col-span-1">
            <p className="mt-4 text-sm leading-relaxed text-foreground/75 md:mt-6 md:text-base">
              I built Courseflix after spending way too many hours digging through the academic
              calendar, Reddit threads and rating sites just to figure out which courses were
              actually worth taking. Picking courses should feel like picking what to watch tonight:
              fast, visual and honest. So I pulled the entire UTM catalog into one place, organised
              it by program, and opened it up so students can rate courses for each other instead of
              guessing.
            </p>
            <div className="mt-5 flex flex-wrap gap-1.5 md:mt-8 md:gap-2">
              <a
                href="mailto:abood.awaida@mail.utoronto.ca"
                className="shine inline-flex items-center gap-2 rounded-full bg-brand px-3.5 py-2.5 text-sm md:px-5 md:py-3 font-semibold text-primary-foreground shadow-lg shadow-brand/30 transition hover:bg-brand-glow focus-visible:ring-2 focus-visible:ring-red-600/50"
              >
                <Mail className="h-4 w-4" /> Get in touch
              </a>
              {SOCIALS.map(({ href, label, icon: Icon }) => (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-surface-2/70 px-2.5 py-2.5 text-sm font-semibold transition md:px-5 md:py-3 hover:-translate-y-0.5 hover:border-brand/60 hover:shadow-lg hover:shadow-red-900/20 focus-visible:ring-2 focus-visible:ring-red-600/50"
                >
                  <Icon className="h-4 w-4" /> <span className="max-md:sr-only">{label}</span>
                  <ArrowUpRight className="hidden h-3.5 w-3.5 opacity-50 md:block transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                </a>
              ))}
              <span className="hidden items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-sm font-semibold text-neutral-400 md:inline-flex">
                <Code2 className="h-4 w-4" /> Student project · unofficial
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
