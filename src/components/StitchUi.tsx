import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { cn } from '@manacommunityapp/ui-kit';

export interface SecondaryTabItem {
  label: string;
  to?: string;
  active?: boolean;
  onClick?: () => void;
  badge?: ReactNode;
}

/**
 * Stitch secondary module tab bar (underline indicator, horizontal scroll on small viewports).
 */
export function ModuleTabs({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly SecondaryTabItem[];
  className?: string;
}) {
  const { pathname } = useLocation();

  return (
    <nav aria-label={label} className={cn('border-b border-[#DCE2F2] overflow-x-auto', className)}>
      <div className="flex min-w-max items-center gap-6">
        {items.map((item) => {
          const isActive = item.active ?? (item.to ? pathname === item.to : false);
          const classes = cn(
            'inline-flex items-center gap-2 border-b-2 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap',
            isActive
              ? 'border-[#4F46E5] text-[#4F46E5]'
              : 'border-transparent text-[#5B6084] hover:text-[#0D0D2B]',
          );

          if (item.to) {
            return (
              <Link key={item.label} to={item.to} aria-current={isActive ? 'page' : undefined} className={classes}>
                <span>{item.label}</span>
                {item.badge}
              </Link>
            );
          }

          return (
            <button
              key={item.label}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={item.onClick}
              className={classes}
            >
              <span>{item.label}</span>
              {item.badge}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export type StitchStatusTone = 'success' | 'warning' | 'error' | 'info' | 'neutral';

const TONE_CLASSES: Record<StitchStatusTone, string> = {
  success: 'bg-[#ECFDF5] text-[#065F46]',
  warning: 'bg-[#FFFBEB] text-[#92400E]',
  error: 'bg-[#FEF2F2] text-[#991B1B]',
  info: 'bg-[#ECFEFF] text-[#155E75]',
  neutral: 'bg-[#E8EDF8] text-[#0D0D2B]',
};

/**
 * Stitch semantic pill badge with optional Material Symbol icon.
 */
export function StatusPill({
  tone = 'neutral',
  icon,
  children,
  className,
}: {
  tone?: StitchStatusTone;
  icon?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {icon ? (
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </span>
  );
}

/**
 * Stitch elevated metric card matching `components/card.html` (`card-elevated`).
 */
export function MetricCard({
  label,
  value,
  meta,
  metaTone = 'neutral',
  icon,
  iconTone = 'primary',
}: {
  label: string;
  value: ReactNode;
  meta?: ReactNode;
  metaTone?: 'neutral' | 'success' | 'warning' | 'error' | 'info';
  icon?: string;
  iconTone?: 'primary' | 'success' | 'warning' | 'error' | 'info';
}) {
  const iconColor: Record<NonNullable<typeof iconTone>, string> = {
    primary: 'text-[#4F46E5]',
    success: 'text-[#047857]',
    warning: 'text-[#B45309]',
    error: 'text-[#DC2626]',
    info: 'text-[#0369A1]',
  };
  const metaColor: Record<NonNullable<typeof metaTone>, string> = {
    neutral: 'text-[#5B6084]',
    success: 'text-[#047857]',
    warning: 'text-[#B45309]',
    error: 'text-[#DC2626]',
    info: 'text-[#0369A1]',
  };

  return (
    <article className="flex h-full flex-col justify-between gap-2 rounded-xl border border-[#DCE2F2] bg-white p-4 lg:p-5">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-[#5B6084]">{label}</h2>
        {icon ? (
          <span className={cn('material-symbols-outlined text-[20px]', iconColor[iconTone])} aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </header>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-headline text-2xl font-semibold text-[#0D0D2B] tabular-nums">{value}</p>
        {meta ? <span className={cn('text-xs font-medium', metaColor[metaTone])}>{meta}</span> : null}
      </div>
    </article>
  );
}

/**
 * Stitch skeleton block for loading states (`components/skeleton.html`).
 */
export function SkeletonList({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <section
      aria-busy="true"
      aria-label={label}
      className="flex flex-col gap-3 rounded-xl border border-[#DCE2F2] bg-white p-4 lg:p-6"
    >
      <div className="h-5 w-48 animate-pulse rounded bg-[#DCE2F2] motion-reduce:animate-none" />
      <div className="flex flex-col gap-2.5 animate-pulse motion-reduce:animate-none">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="h-11 w-full rounded-lg bg-[#E8EDF8]" />
        ))}
      </div>
    </section>
  );
}

export function formatDisplayDate(date = new Date()): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
