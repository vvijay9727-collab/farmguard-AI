/**
 * Large, rounded, high-contrast button designed for easy tapping on mobile screens.
 */
export function BigButton({
  children,
  onClick,
  type = "button",
  variant = "primary",
  icon: Icon,
  fullWidth = false,
  disabled = false,
  className = "",
}) {
  const variantStyles = {
    primary:
      "bg-green-700 text-white border-2 border-green-800 hover:bg-green-800 active:bg-green-900",
    secondary:
      "bg-white text-green-950 border-2 border-green-700 hover:bg-green-50 active:bg-green-100",
    subtle:
      "bg-green-100 text-green-950 border-2 border-green-300 hover:bg-green-200",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={[
        "inline-flex min-h-14 cursor-pointer items-center justify-center gap-3 rounded-2xl px-6 py-3.5 text-lg font-bold shadow-xs transition",
        "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-green-900",
        "disabled:cursor-not-allowed disabled:opacity-50",
        fullWidth ? "w-full" : "",
        variantStyles[variant] || variantStyles.primary,
        className,
      ].join(" ")}
    >
      {Icon && <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
