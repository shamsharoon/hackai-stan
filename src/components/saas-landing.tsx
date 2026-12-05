import * as React from "react"
import { ArrowRightIcon, CheckIcon, PlusIcon, XIcon } from "lucide-react"
import { cn } from "cn"

import { buttonVariants } from "@/components/ui/button"

// The Leadsort landing page as parts: centred sections, big tight headings, a brand
// underline on one hero phrase, hairline lists instead of boxes, one pricing card.

type NavLink = { label: string; href: string }

const NAV_LINK_CLASS =
  "text-sm text-foreground/55 transition-colors duration-150 hover:text-foreground"

const KICKER_CLASS = "font-mono text-[11px] tracking-[0.18em] uppercase"

function SaasLanding({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="saas-landing"
      className={cn("w-full px-5 py-6 sm:px-8", className)}
      {...props}
    />
  )
}

type SaasHeaderProps = React.ComponentProps<"header"> & {
  logo: React.ReactNode
  links?: NavLink[]
  action?: React.ReactNode
}

function SaasHeader({
  logo,
  links = [],
  action,
  className,
  ...props
}: SaasHeaderProps) {
  return (
    <header
      data-slot="saas-header"
      className={cn(
        "mx-auto flex max-w-5xl items-center justify-between gap-4",
        className
      )}
      {...props}
    >
      {logo}
      <nav className="hidden items-center gap-8 sm:flex">
        {links.map((link) => (
          <a key={link.href} href={link.href} className={NAV_LINK_CLASS}>
            {link.label}
          </a>
        ))}
      </nav>
      {action ?? <span />}
    </header>
  )
}

type SaasButtonProps = React.ComponentProps<"a"> & {
  size?: "default" | "lg"
  arrow?: boolean
}

// A link styled as the page's button. lg is the hero and pricing size; the arrow nudges on hover.
function SaasButton({
  size = "lg",
  arrow = false,
  className,
  children,
  ...props
}: SaasButtonProps) {
  const sizeClass = size === "lg" ? "group h-12 gap-2 px-6 text-base" : "px-3"
  return (
    <a
      data-slot="saas-button"
      className={buttonVariants({
        size: size === "lg" ? "lg" : "default",
        className: cn(sizeClass, className),
      })}
      {...props}
    >
      {children}
      {arrow ? (
        <ArrowRightIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-soft group-hover:translate-x-0.5"
        />
      ) : null}
    </a>
  )
}

type SaasHeroProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  highlight?: React.ReactNode
  subtitle?: React.ReactNode
  action?: React.ReactNode
  note?: React.ReactNode
  media?: React.ReactNode
  mediaCaption?: React.ReactNode
}

function SaasHero({
  title,
  highlight,
  subtitle,
  action,
  note,
  media,
  mediaCaption,
  className,
  ...props
}: SaasHeroProps) {
  return (
    <section
      data-slot="saas-hero"
      className={cn(
        "mx-auto mt-16 max-w-5xl animate-in text-center duration-200 ease-soft fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none sm:mt-24",
        className
      )}
      {...props}
    >
      <h1 className="mx-auto max-w-3xl text-5xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-6xl lg:text-7xl">
        {title}
        {highlight ? (
          <>
            {" "}
            <span className="bg-linear-to-r from-brand/15 to-brand/15 box-decoration-clone bg-[length:100%_0.3em] bg-[position:0_86%] bg-no-repeat px-1">
              {highlight}
            </span>
          </>
        ) : null}
      </h1>
      {subtitle ? (
        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-balance text-foreground/55 sm:text-xl">
          {subtitle}
        </p>
      ) : null}
      {action || note ? (
        <div className="mt-9 flex flex-col items-center gap-3">
          {action}
          {note ? <p className="text-sm text-foreground/55">{note}</p> : null}
        </div>
      ) : null}
      {media ? (
        <figure className="-mx-5 mt-14 sm:mx-auto sm:mt-16 sm:max-w-[880px]">
          {media}
          {mediaCaption ? (
            <figcaption className="mt-2 text-xs text-foreground/40">
              {mediaCaption}
            </figcaption>
          ) : null}
        </figure>
      ) : null}
    </section>
  )
}

function SaasHeading({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    <h2
      data-slot="saas-heading"
      className={cn(
        "text-center text-3xl font-semibold tracking-tight text-balance sm:text-4xl",
        className
      )}
      {...props}
    />
  )
}

type CompareColumn = { label: React.ReactNode; items: React.ReactNode[] }

type SaasCompareProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  without: CompareColumn
  with: CompareColumn
}

// The old way, dimmed with crosses, beside your way in the brand colour with checks.
function SaasCompare({
  title,
  without,
  with: withColumn,
  className,
  ...props
}: SaasCompareProps) {
  return (
    <section
      data-slot="saas-compare"
      className={cn("mx-auto mt-28 max-w-3xl", className)}
      {...props}
    >
      <SaasHeading>{title}</SaasHeading>
      <div className="mt-12 grid gap-10 sm:grid-cols-2 sm:gap-12">
        <CompareList column={without} good={false} />
        <CompareList column={withColumn} good />
      </div>
    </section>
  )
}

function CompareList({
  column,
  good,
}: {
  column: CompareColumn
  good: boolean
}) {
  const Icon = good ? CheckIcon : XIcon
  return (
    <div>
      <p
        className={cn(
          KICKER_CLASS,
          "mb-4",
          good ? "text-brand" : "text-foreground/40"
        )}
      >
        {column.label}
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {column.items.map((item, index) => (
          <li
            key={index}
            className={cn(
              "flex items-start gap-3 py-3.5 text-[15px]",
              good ? "" : "text-foreground/55"
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn(
                "mt-1 size-4 shrink-0",
                good ? "text-brand" : "text-foreground/30"
              )}
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

type Step = {
  title: React.ReactNode
  body: React.ReactNode
  picture?: React.ReactNode
}

type SaasStepsProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  steps: Step[]
}

// Numbered cards. The optional picture sits on a white strip above the words.
function SaasSteps({ title, steps, className, ...props }: SaasStepsProps) {
  return (
    <section
      data-slot="saas-steps"
      className={cn("mx-auto mt-32 max-w-4xl scroll-mt-8", className)}
      {...props}
    >
      <SaasHeading>{title}</SaasHeading>
      <ol className="mt-12 grid gap-4 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={index}
            className="overflow-hidden rounded-[10px] border border-border bg-card"
          >
            {step.picture ? (
              <div className="flex h-32 items-center border-b border-border bg-popover px-5">
                {step.picture}
              </div>
            ) : null}
            <div className="p-5">
              <p
                className={cn(KICKER_CLASS, "text-foreground/35 tabular-nums")}
              >
                {String(index + 1).padStart(2, "0")}
              </p>
              <p className="mt-2 text-base font-medium">{step.title}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-foreground/55">
                {step.body}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

type SaasPricingProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  price: React.ReactNode
  period?: React.ReactNode
  summary?: React.ReactNode
  includes?: React.ReactNode[]
  action?: React.ReactNode
  note?: React.ReactNode
}

// One plan, one card. The price is the serif moment.
function SaasPricing({
  title,
  price,
  period,
  summary,
  includes = [],
  action,
  note,
  className,
  ...props
}: SaasPricingProps) {
  return (
    <section
      data-slot="saas-pricing"
      className={cn("mx-auto mt-32 max-w-md scroll-mt-8", className)}
      {...props}
    >
      <SaasHeading>{title}</SaasHeading>
      <div className="mt-10 rounded-[10px] border border-border bg-card p-8 shadow-[0_10px_30px_rgba(21,22,26,.06)]">
        <p className="flex items-baseline gap-2">
          <span className="font-serif text-6xl leading-none tabular-nums">
            {price}
          </span>
          {period ? (
            <span className="text-sm text-foreground/55">{period}</span>
          ) : null}
        </p>
        {summary ? (
          <p className="mt-3 text-sm text-foreground/55">{summary}</p>
        ) : null}
        {includes.length > 0 ? (
          <ul className="mt-6 space-y-3">
            {includes.map((item, index) => (
              <li key={index} className="flex items-start gap-3 text-[15px]">
                <CheckIcon
                  aria-hidden="true"
                  className="mt-1 size-4 shrink-0 text-brand"
                />
                {item}
              </li>
            ))}
          </ul>
        ) : null}
        {action || note ? (
          <div className="mt-8 flex flex-col items-stretch gap-3 text-center">
            {action}
            {note ? <p className="text-xs text-foreground/40">{note}</p> : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}

type Faq = { question: React.ReactNode; answer: React.ReactNode }

type SaasFaqProps = Omit<React.ComponentProps<"section">, "title"> & {
  title?: React.ReactNode
  items: Faq[]
}

// Plain <details> rows on hairlines. They glide open where the browser supports ::details-content
// and open instantly elsewhere.
function SaasFaq({
  title = "Questions",
  items,
  className,
  children,
  ...props
}: SaasFaqProps) {
  return (
    <section
      data-slot="saas-faq"
      className={cn("mx-auto mt-32 max-w-2xl scroll-mt-8", className)}
      {...props}
    >
      <SaasHeading>{title}</SaasHeading>
      <div className="mt-10 divide-y divide-border border-y border-border [interpolate-size:allow-keywords]">
        {items.map((item, index) => (
          <SaasFaqItem key={index} question={item.question}>
            <p className="pb-5 text-[15px] leading-relaxed text-foreground/55">
              {item.answer}
            </p>
          </SaasFaqItem>
        ))}
        {children}
      </div>
    </section>
  )
}

type SaasFaqItemProps = Omit<React.ComponentProps<"details">, "children"> & {
  question: React.ReactNode
  children: React.ReactNode
}

// One row. Use it directly inside SaasFaq for an answer that needs more than a paragraph.
function SaasFaqItem({
  question,
  className,
  children,
  ...props
}: SaasFaqItemProps) {
  return (
    <details
      data-slot="saas-faq-item"
      className={cn(
        "group [&::details-content]:h-0 [&::details-content]:overflow-hidden [&[open]::details-content]:h-auto",
        "motion-safe:[&::details-content]:[transition:height_250ms_cubic-bezier(0.2,0.7,0.2,1),content-visibility_250ms_allow-discrete]",
        className
      )}
      {...props}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-base font-medium transition-colors duration-150 hover:text-foreground/70 [&::-webkit-details-marker]:hidden">
        {question}
        <PlusIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-foreground/40 transition-transform duration-200 ease-soft group-open:rotate-45"
        />
      </summary>
      {children}
    </details>
  )
}

type SaasCtaProps = Omit<React.ComponentProps<"section">, "title"> & {
  title: React.ReactNode
  action?: React.ReactNode
}

function SaasCta({ title, action, className, ...props }: SaasCtaProps) {
  return (
    <section
      data-slot="saas-cta"
      className={cn("mx-auto mt-32 max-w-2xl text-center", className)}
      {...props}
    >
      <h2 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
        {title}
      </h2>
      {action ? <div className="mt-8 flex justify-center">{action}</div> : null}
    </section>
  )
}

export {
  SaasLanding,
  SaasHeader,
  SaasButton,
  SaasHero,
  SaasHeading,
  SaasCompare,
  SaasSteps,
  SaasPricing,
  SaasFaq,
  SaasFaqItem,
  SaasCta,
}
