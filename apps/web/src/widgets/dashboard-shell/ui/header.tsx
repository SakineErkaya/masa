import type { Session } from "@/entities/session";
import { MobileNav } from "./mobile-nav";
import { UserMenu } from "./user-menu";

// Stays at the top of every panel page: which restaurant this is, and whose account
export function Header({ session }: { session: Session }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background px-3 sm:px-5 lg:px-10">
      <MobileNav role={session.role} />
      <p className="truncate font-semibold tracking-tight">{session.restaurant.name}</p>
      <div className="ml-auto shrink-0">
        <UserMenu session={session} />
      </div>
    </header>
  );
}
