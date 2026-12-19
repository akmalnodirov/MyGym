export function Badge({
  children,
  tone = "accent",
}: {
  children: string;
  tone?: "accent" | "neutral" | "danger";
}) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}
