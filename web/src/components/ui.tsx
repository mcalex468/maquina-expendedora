import Link from "next/link";

/** Logo PRIMEPLUG (imagen). size: altura en px. */
export function Wordmark({ className = "", size = 22 }: { className?: string; size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo.png" alt="PRIMEPLUG" width={Math.round((size * 741) / 148)} height={size} className={`block select-none ${className}`} style={{ height: size, width: "auto" }} />
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div className="min-w-0">
        <h1 className="text-[26px] font-semibold leading-tight tracking-tightest text-ink md:text-[34px]">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-[14px] text-ink-3 md:text-[15px]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

type Tone = "neutral" | "green" | "orange" | "red" | "blue" | "brand";

const TONES: Record<Tone, { pill: string; dot: string }> = {
  neutral: { pill: "bg-black/[0.05] text-ink-2", dot: "bg-ink-4" },
  green: { pill: "bg-sys-green/15 text-[#1f8a3b]", dot: "bg-sys-green" },
  orange: { pill: "bg-sys-orange/15 text-[#b35f00]", dot: "bg-sys-orange" },
  red: { pill: "bg-sys-red/10 text-[#d70015]", dot: "bg-sys-red" },
  blue: { pill: "bg-sys-blue/10 text-sys-blue", dot: "bg-sys-blue" },
  brand: { pill: "bg-brand-100 text-brand-700", dot: "bg-brand-500" },
};

export function Badge({ children, tone = "neutral", dot = false }: { children: React.ReactNode; tone?: Tone; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${TONES[tone].pill}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${TONES[tone].dot}`} />}
      {children}
    </span>
  );
}

export function Dot({ tone }: { tone: Tone }) {
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${TONES[tone].dot}`} />;
}

export function Stat({
  label,
  value,
  hint,
  href,
  tone = "neutral",
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
  tone?: Tone;
}) {
  const color = {
    neutral: "text-ink",
    green: "text-[#1f8a3b]",
    orange: "text-[#b35f00]",
    red: "text-[#d70015]",
    blue: "text-sys-blue",
    brand: "text-brand-600",
  }[tone];
  const body = (
    <div className="card h-full transition duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <div className="text-[12px] font-medium text-ink-3 sm:text-[13px]">{label}</div>
      <div className={`mt-2 text-[24px] font-semibold leading-none tracking-tightest sm:text-[32px] ${color}`}>{value}</div>
      {hint && <div className="mt-2 text-[12px] leading-snug text-ink-4 sm:text-[13px]">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2.5xl border border-dashed border-hairline bg-white/50 p-12 text-center text-[15px] text-ink-3">{children}</div>;
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "ok" | "error" }) {
  const c = {
    info: "bg-sys-blue/[0.07] text-[#0058b0]",
    ok: "bg-sys-green/10 text-[#1f7a36]",
    error: "bg-sys-red/[0.08] text-[#c4001a]",
  }[tone];
  return <div className={`mb-6 rounded-2xl px-4 py-3 text-[14px] ${c}`}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h2 className="text-[17px] font-semibold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}
