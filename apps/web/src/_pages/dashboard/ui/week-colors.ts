// Own file, because both sides need it: a server component that imports a plain value from a
// "use client" file gets a reference to it, not the value.
// The grey is mixed into the card color instead of being transparent, so grid lines don't show through.
export const weekColors = {
  current: "bg-chart-1",
  previous: "bg-[color-mix(in_oklab,var(--foreground)_22%,var(--card))]",
};
