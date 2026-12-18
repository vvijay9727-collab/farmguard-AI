import { ArrowRight, Square, Volume2 } from "lucide-react";

/**
 * High-contrast, farmer-friendly clickable card with icon, title, short description, and action label.
 */
export function ActionCard({
  icon: Icon,
  title,
  description,
  actionLabel,
  badge,
  onClick,
  accent = "green",
  onListen,
  isSpeaking = false,
  listenLabel,
  stopLabel,
}) {
  const iconBadgeStyles =
    accent === "emerald"
      ? "bg-green-800 text-white"
      : "bg-green-700 text-white";

  const sharedClassName =
    "group flex w-full cursor-pointer flex-col justify-between rounded-3xl border-2 border-green-300 bg-white p-6 text-left shadow-sm transition hover:border-green-700 hover:bg-green-50/70 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-900 active:scale-[0.99]";

  const content = (
    <>
      <div>
        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex h-16 w-16 items-center justify-center rounded-2xl ${iconBadgeStyles}`}
          >
            {Icon && <Icon className="h-8 w-8" aria-hidden="true" />}
          </div>
          <div className="flex items-center gap-2">
            {onListen && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onListen();
                }}
                aria-label={isSpeaking ? stopLabel : listenLabel}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-green-300 bg-green-50 px-3 py-1.5 text-sm font-extrabold text-green-950 hover:bg-green-100"
              >
                {isSpeaking ? (
                  <Square className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{isSpeaking ? stopLabel : listenLabel}</span>
              </button>
            )}
            {badge !== undefined && badge !== null && (
              <span className="rounded-full border border-green-300 bg-green-100 px-3 py-1 text-sm font-extrabold text-green-950">
                {badge}
              </span>
            )}
          </div>
        </div>

        <h3 className="mt-5 text-2xl font-bold text-green-950">{title}</h3>

        {description && (
          <p className="mt-2 text-base leading-relaxed text-slate-800">
            {description}
          </p>
        )}
      </div>

      {actionLabel && (
        <div className="mt-6 inline-flex min-h-12 w-full items-center justify-between rounded-2xl bg-green-700 px-5 py-3 text-base font-bold text-white transition group-hover:bg-green-800">
          <span>{actionLabel}</span>
          <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
        </div>
      )}
    </>
  );

  if (onListen) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className={sharedClassName}
      >
        {content}
      </div>
    );
  }

  return (
    <button type="button" onClick={onClick} className={sharedClassName}>
      {content}
    </button>
  );
}
