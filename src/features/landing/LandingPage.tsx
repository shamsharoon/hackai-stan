import { FancyLink } from "@/components/fancy-link";
import {
  SaasCta,
  SaasHeader,
  SaasHeading,
  SaasHero,
  SaasLanding,
} from "@/components/saas-landing";
import { Wordmark } from "@/components/shell/Wordmark";
import { SignInForm } from "@/features/auth/components/SignInForm";
import { HeroDemo, LazyDemo } from "@/features/landing/Demos";
import {
  SIGN_IN_ID,
  SignInButton,
  SignInLink,
} from "@/features/landing/SignInButton";

const SLIDES_URL = "https://stan.shamsharoon.com";

const NAV_LINKS = [
  { label: "How it works", href: "#how" },
  { label: "Goals", href: "#goals" },
  { label: "Sources", href: "#sources" },
];

// One line under each station of the pipeline demo, in the same order.
const STEPS = [
  "Stan buyers, commenters and your public links.",
  "Autumn looks up each person once, with sources.",
  "Who you know, how, and where they work.",
  "The best path, the reason, and the ask.",
];

const GOALS = [
  {
    goal: "promote" as const,
    title: "Promote",
    body: "A bigger creator shares your product.",
    label:
      "Promote: Warm Path finds Jordan, who introduces you to Maya Chen. Maya shares your program and it brings 38 sales.",
  },
  {
    goal: "partner" as const,
    title: "Partner",
    body: "A brand sponsors you.",
    label:
      "Partner: Warm Path finds Priya, who introduces you to Oat & Co. They book a $2,400 sponsorship.",
  },
  {
    goal: "retail" as const,
    title: "Retail",
    body: "A local shop stocks your product.",
    label:
      "Retail: Warm Path finds Hana, who brings you to Northside Market. They place a first order of 24 units.",
  },
];

function Section(props: {
  id: string;
  title: string;
  lead: string;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={props.id}
      className={`mx-auto mt-32 scroll-mt-8 ${props.className}`}
    >
      <SaasHeading>{props.title}</SaasHeading>
      <p className="text-foreground/55 mx-auto mt-3 max-w-xl text-center text-balance">
        {props.lead}
      </p>
      {props.children}
    </section>
  );
}

function SignIn(props: { linkExpired: boolean }) {
  return (
    <div id={SIGN_IN_ID} className="w-full max-w-[340px] scroll-mt-24">
      {props.linkExpired ? (
        <p
          data-testid="signin-link-error"
          className="text-destructive mb-3 text-sm"
        >
          That sign-in link has expired or was already used. Ask for a new one.
        </p>
      ) : null}
      <SignInForm />
    </div>
  );
}

// The public front page: what Warm Path does, shown with the demos from the
// team slides, and the sign-in form in the hero.
export function LandingPage(props: { linkExpired: boolean }) {
  return (
    <SaasLanding data-testid="signin-page" className="py-8">
      <SaasHeader
        logo={<Wordmark />}
        links={NAV_LINKS}
        action={<SignInLink />}
      />

      <SaasHero
        className="mt-12 sm:mt-16"
        title="Say who you want to reach, get the"
        highlight="warm path"
        subtitle="A tool for creators. It finds someone you already know who can make the intro, and writes the ask."
        action={<SignIn linkExpired={props.linkExpired} />}
        media={
          <HeroDemo label="The Warm Path app. Searching Notion lights the path from you, through Jonathan, to Notion. A card says why, with the source, and the ask is drafted." />
        }
        mediaCaption="Real data from one of our own networks."
      />

      <Section
        id="how"
        title="How it works"
        lead="Map your network once. Every search after that is instant."
        className="max-w-[960px]"
      >
        <div className="-mx-5 mt-10 sm:mx-0">
          <LazyDemo
            name="pipeline"
            label="Four steps: read the sources, Autumn researches, map the network, find the path."
          />
        </div>
        <ol className="text-foreground/55 mt-5 grid gap-x-[58px] gap-y-2 text-sm sm:grid-cols-4">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="text-foreground/35 font-mono text-[11px] leading-5 tabular-nums sm:hidden">
                {String(index + 1).padStart(2, "0")}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </Section>

      <Section
        id="goals"
        title="One tool, three goals"
        lead="The goal you pick changes who counts as a target and how the ask is written."
        className="max-w-[1104px]"
      >
        <ol className="border-border divide-border mt-10 grid divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {GOALS.map((item) => (
            <li key={item.goal} className="py-6 sm:px-6">
              <LazyDemo name={item.goal} label={item.label} />
              <p className="mt-4 text-base font-medium">{item.title}</p>
              <p className="text-foreground/55 mt-1 text-[15px]">{item.body}</p>
            </li>
          ))}
        </ol>
        <p className="text-foreground/40 mt-3 text-center text-xs">
          Example stories. The people and numbers are made up.
        </p>
      </Section>

      <Section
        id="sources"
        title="What it reads"
        lead="Stan audience data plus public sources. Every fact links to where it came from."
        className="max-w-[960px]"
      >
        <div className="-mx-5 mt-10 sm:mx-0">
          <LazyDemo
            name="network"
            label="A network map. Devpost, GitHub and LinkedIn on the left, the 15 people found in the middle, and the companies they work at or worked at on the right."
          />
        </div>
        <p className="text-foreground/40 mt-3 text-center text-xs">
          One of us, mapped by Autumn. Solid lines are current jobs, dashed are
          past ones.
        </p>
      </Section>

      <SaasCta title="Who do you want to reach?" action={<SignInButton />} />

      <footer className="border-border text-foreground/55 mx-auto mt-32 flex max-w-5xl items-baseline justify-between gap-4 border-t pt-6 text-[13px]">
        <p>Built at HackAI by Stan.</p>
        <FancyLink href={SLIDES_URL} className="text-foreground/55">
          Team slides
        </FancyLink>
      </footer>
    </SaasLanding>
  );
}
