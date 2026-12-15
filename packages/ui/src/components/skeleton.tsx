import { cn } from "cn"

// Placeholder shape for content that is still loading; decorative, so screen readers skip it
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      data-slot="skeleton"
      className={cn("rounded-md bg-foreground/8 motion-safe:animate-pulse", className)}
      {...props}
    />
  )
}

export { Skeleton }
