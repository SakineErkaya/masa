"use client"

import * as React from "react"
import { Drawer } from "@base-ui/react/drawer"
import { cn } from "cn"
import { XIcon } from "lucide-react"

import { Button } from "@repo/ui/components/button"
import { useIsMobile } from "@repo/ui/hooks/use-is-mobile"

type Layout = "right" | "left" | "center" | "bottom"

// One component for every surface that opens over a page:
// "right" for a summary panel, "center" for a modal, "left" for the mobile navigation.
// On phones "right" and "center" both become a bottom sheet that closes with a downward swipe.
// Built on Base UI's Drawer, which brings the swipe, focus trap, Escape and scroll lock.
const swipeDirection = { right: "right", left: "left", center: "down", bottom: "down" } as const

const viewport: Record<Layout, string> = {
  right: "justify-end",
  left: "justify-start",
  center: "items-center justify-center p-4",
  bottom: "items-end",
}

const ending = {
  right: "data-starting-style:translate-x-full data-ending-style:translate-x-full",
  left: "data-starting-style:-translate-x-full data-ending-style:-translate-x-full",
  center:
    "data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0",
  bottom: "data-starting-style:translate-y-full data-ending-style:translate-y-full",
}

const popup: Record<Layout, string> = {
  right: `h-full w-full max-w-md border-l [transform:translateX(var(--drawer-swipe-movement-x))] ${ending.right}`,
  left: `h-full w-72 max-w-[85vw] border-r [transform:translateX(var(--drawer-swipe-movement-x))] ${ending.left}`,
  center: `max-h-full w-full max-w-lg rounded-2xl border ${ending.center}`,
  bottom: `max-h-[88dvh] w-full rounded-t-2xl border-t pb-[env(safe-area-inset-bottom)] [transform:translateY(var(--drawer-swipe-movement-y))] ${ending.bottom}`,
}

function Sheet({
  open,
  onOpenChange,
  side = "right",
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  side?: Exclude<Layout, "bottom">
  children: React.ReactNode
}) {
  const isMobile = useIsMobile()
  const layout: Layout = isMobile && side !== "left" ? "bottom" : side

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection={swipeDirection[layout]}>
      {/* Keeps the focused field above the software keyboard */}
      <Drawer.VirtualKeyboardProvider>
        <Drawer.Portal>
          <Drawer.Backdrop className="fixed inset-0 z-50 bg-foreground/30 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0 motion-reduce:transition-none" />
          <Drawer.Viewport className={cn("fixed inset-0 z-50 flex overflow-hidden", viewport[layout])}>
            <Drawer.Popup
              data-slot="sheet"
              data-layout={layout}
              className={cn(
                "flex flex-col bg-popover text-popover-foreground outline-none transition-[transform,translate,scale,opacity] duration-350 ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-swiping:select-none motion-reduce:transition-none",
                popup[layout]
              )}
            >
              {layout === "bottom" && (
                <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border" />
              )}
              <Drawer.Content
                className="flex min-h-0 flex-1 flex-col"
                // A modal in the middle of the screen has no edge to be swiped to
                data-base-ui-swipe-ignore={layout === "center" ? "" : undefined}
              >
                {children}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.VirtualKeyboardProvider>
    </Drawer.Root>
  )
}

function SheetHeader({
  title,
  description,
  children,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <header className="flex shrink-0 items-start gap-3 border-b px-5 py-4">
      <div className="grid min-w-0 flex-1 gap-1">
        <Drawer.Title className="text-xl leading-tight font-semibold tracking-tight wrap-break-word">{title}</Drawer.Title>
        {description && (
          <Drawer.Description className="text-sm text-muted-foreground">{description}</Drawer.Description>
        )}
        {children}
      </div>
      <Drawer.Close render={<Button variant="ghost" size="icon" aria-label="Kapat" />}>
        <XIcon />
      </Drawer.Close>
    </header>
  )
}

// The only part that scrolls: header and footer stay in view
function SheetBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5", className)} {...props} />
}

function SheetFooter({ className, ...props }: React.ComponentProps<"footer">) {
  return (
    <footer
      className={cn("flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-5 py-3", className)}
      {...props}
    />
  )
}

export { Sheet, SheetBody, SheetFooter, SheetHeader }
