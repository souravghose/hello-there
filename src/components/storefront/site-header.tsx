import { Menu } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

/** Class for a storefront navigation link; apply it to the page's own Link or anchor. */
export const siteNavLinkClass =
  "link-underline pb-1 text-xs font-medium uppercase tracking-[0.2em] text-foreground";

/**
 * Minimal storefront navigation: links left, wordmark centred, actions right.
 * On phones the links move into a side menu.
 */
export function SiteHeader({
  links,
  actions,
}: {
  /** Navigation links, each already styled with siteNavLinkClass. */
  links: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="border-b border-border bg-background">
      <div className="mx-auto grid h-16 max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-8">
        <div className="flex items-center">
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="-ml-2 md:hidden"
                aria-label="Open menu"
              >
                <Menu aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-background">
              <SheetTitle className="font-display text-lg font-medium tracking-[0.3em]">
                ANDRESSCO
              </SheetTitle>
              <nav aria-label="Main menu" className="mt-8 flex flex-col items-start gap-6">
                {links}
              </nav>
            </SheetContent>
          </Sheet>
          <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
            {links}
          </nav>
        </div>
        <p className="font-display text-xl font-medium tracking-[0.3em] text-foreground sm:text-2xl">
          ANDRESSCO
        </p>
        <div className="flex items-center justify-end gap-1">{actions}</div>
      </div>
    </header>
  );
}
