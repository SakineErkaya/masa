"use client";

import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@repo/ui/components/popover";
import { ChevronDownIcon } from "lucide-react";
import { roleLabel, type Session } from "@/entities/session";
import { LogoutButton } from "@/features/auth";

// First letters of the first and last name; Turkish rules, so "irem" gives "İ"
function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;
  return letters.map((word) => word?.charAt(0).toLocaleUpperCase("tr")).join("");
}

// Who is signed in, and the way out. A popover, not a menu: it holds information plus one button.
export function UserMenu({ session: { user, role, restaurant } }: { session: Session }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Hesap: ${user.name}, ${roleLabel[role]}`}
        className="group/user flex h-10 items-center gap-2.5 rounded-lg pr-2 pl-1 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-expanded:bg-muted"
      >
        <Avatar name={user.name} />
        <span className="leading-tight font-medium max-sm:hidden">
          {user.name}
          <span className="block text-xs font-normal text-muted-foreground">{roleLabel[role]}</span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200 group-aria-expanded/user:rotate-180"
        />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="gap-0 p-0">
        <div className="flex items-center gap-3 p-4">
          <Avatar name={user.name} />
          <div className="min-w-0">
            <PopoverTitle className="truncate text-base font-semibold">{user.name}</PopoverTitle>
            <PopoverDescription className="truncate">{user.email}</PopoverDescription>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t px-4 py-3">
          <dt className="text-muted-foreground">Restoran</dt>
          <dd className="truncate text-right">{restaurant.name}</dd>
          <dt className="text-muted-foreground">Görev</dt>
          <dd className="text-right">{roleLabel[role]}</dd>
        </dl>
        <div className="border-t p-1">
          <LogoutButton />
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
    >
      {initials(name)}
    </span>
  );
}
