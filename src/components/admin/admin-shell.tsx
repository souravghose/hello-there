import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Award,
  BarChart3,
  Bell,
  Boxes,
  ChevronRight,
  FolderTree,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Package,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getSupabase } from "@/integrations/external-supabase/client";
import {
  ROLE_LABELS,
  sectionsForRole,
  type AdminSection,
  type AdminSectionKey,
} from "@/lib/admin/access";
import { dashboardSummaryQuery } from "@/lib/admin/queries";
import type { AdminSession } from "@/lib/admin/session";
import { cn } from "@/lib/utils";

const ICONS: Record<AdminSectionKey, LucideIcon> = {
  overview: LayoutDashboard,
  products: Package,
  categories: FolderTree,
  brands: Award,
  inventory: Boxes,
  orders: ShoppingBag,
  customers: Users,
  "shop-pages": LayoutTemplate,
  media: ImageIcon,
  discounts: Tag,
  reviews: Star,
  analytics: BarChart3,
  settings: Settings,
  "admin-management": ShieldCheck,
};

function useSignOut() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await getSupabase().auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };
}

function Wordmark() {
  return (
    <>
      <span className="hidden font-display text-lg tracking-[0.32em] text-foreground lg:inline">
        ANDRESSCO
      </span>
      <span
        className="font-display text-xl font-semibold text-primary lg:hidden"
        aria-hidden="true"
      >
        A
      </span>
      <span className="sr-only lg:hidden">ANDRESSCO Admin</span>
    </>
  );
}

function sectionIsActive(currentPath: string, destination: string): boolean {
  if (currentPath === destination || currentPath === `${destination}/`) return true;
  return destination !== "/admin" && currentPath.startsWith(`${destination}/`);
}

function SectionList({ sections, currentPath }: { sections: AdminSection[]; currentPath: string }) {
  return (
    <ul className="space-y-1">
      {sections.map((section) => {
        const Icon = ICONS[section.key];
        if (!section.to) {
          return (
            <li
              key={section.key}
              aria-disabled="true"
              title={`${section.label} — coming soon`}
              className="flex items-center justify-center gap-3 rounded-lg px-2 py-2.5 text-sm text-muted-foreground/60 lg:justify-start lg:px-3 lg:py-2"
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden min-w-0 flex-1 truncate lg:inline">{section.label}</span>
              <span className="hidden shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wider lg:inline">
                Soon
              </span>
              <span className="sr-only lg:hidden">{section.label} — coming soon</span>
            </li>
          );
        }
        const active = sectionIsActive(currentPath, section.to);
        return (
          <li key={section.key}>
            <Link
              to={section.to}
              title={section.label}
              aria-label={section.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center justify-center gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors lg:justify-start lg:px-3 lg:py-2",
                active
                  ? "bg-brand-gradient text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="hidden min-w-0 truncate lg:inline">{section.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarBody({ admin, currentPath }: { admin: AdminSession; currentPath: string }) {
  const signOut = useSignOut();
  return (
    <div className="flex h-full flex-col">
      <div className="px-2 pb-5 pt-6 text-center lg:px-5 lg:text-left">
        <Wordmark />
        <p className="mt-1 hidden text-xs uppercase tracking-[0.2em] text-muted-foreground lg:block">
          Admin
        </p>
      </div>
      <nav aria-label="Admin sections" className="min-h-0 flex-1 overflow-y-auto px-2 pb-4 lg:px-3">
        <SectionList sections={sectionsForRole(admin.role)} currentPath={currentPath} />
      </nav>
      <div className="border-t border-border p-2 lg:p-3">
        <Button
          variant="ghost"
          aria-label="Logout"
          title="Logout"
          className="w-full justify-center gap-3 px-2 text-muted-foreground hover:text-foreground lg:justify-start lg:px-3"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden lg:inline">Logout</span>
        </Button>
      </div>
    </div>
  );
}

function SectionSearch({ sections }: { sections: AdminSection[] }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-9 justify-start gap-2 border-border bg-transparent text-muted-foreground hover:bg-secondary/50 sm:w-56"
      >
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Search sections</span>
        <span className="sr-only sm:hidden">Search sections</span>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Go to a section…" />
        <CommandList>
          <CommandEmpty>No section matches.</CommandEmpty>
          <CommandGroup heading="Sections">
            {sections.map((section) => {
              const Icon = ICONS[section.key];
              const to = section.to;
              return (
                <CommandItem
                  key={section.key}
                  value={section.label}
                  disabled={!to}
                  onSelect={() => {
                    if (!to) return;
                    setOpen(false);
                    void navigate({ to });
                  }}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{section.label}</span>
                  {!to && <span className="ml-auto text-xs text-muted-foreground">Soon</span>}
                </CommandItem>
              );
            })}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

function Notifications() {
  const { data } = useQuery(dashboardSummaryQuery);
  const items: string[] = [];
  if (data) {
    if (data.out_of_stock > 0) items.push(`${data.out_of_stock} item(s) out of stock`);
    if (data.low_stock > 0) items.push(`${data.low_stock} item(s) running low`);
    if (data.pending_orders !== undefined && data.pending_orders > 0) {
      items.push(`${data.pending_orders} order(s) waiting to be confirmed`);
    }
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="size-4" aria-hidden="true" />
          {items.length > 0 && (
            <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="glass-strong w-72">
        <p className="text-sm font-semibold">Notifications</p>
        {items.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nothing needs your attention.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-sm text-muted-foreground">
            {items.map((item) => (
              <li key={item} className="flex gap-2">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                {item}
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ProfileMenu({ admin }: { admin: AdminSession }) {
  const signOut = useSignOut();
  const name = admin.fullName ?? admin.email;
  const initial = name.trim().charAt(0).toUpperCase() || "A";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label="Account menu">
          <span className="bg-brand-gradient flex size-7 items-center justify-center rounded-full text-xs font-semibold text-primary-foreground">
            {initial}
          </span>
          <span className="hidden max-w-36 truncate text-sm md:inline">{name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="glass-strong w-60">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs font-normal text-muted-foreground">{admin.email}</p>
          <p className="text-xs font-normal text-muted-foreground">{ROLE_LABELS[admin.role]}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut className="size-4" aria-hidden="true" />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AdminShell({ admin, children }: { admin: AdminSession; children: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const sections = sectionsForRole(admin.role);
  const current =
    sections.find((section) => section.to && sectionIsActive(pathname, section.to)) ?? sections[0];
  const title = current?.label ?? "Admin";

  return (
    <div className="min-h-screen pl-16 lg:pl-64">
      <aside className="glass-strong fixed inset-y-0 left-0 z-30 block w-16 border-y-0 border-l-0 lg:w-64">
        <SidebarBody admin={admin} currentPath={pathname} />
      </aside>

      <header className="glass-strong sticky top-0 z-20 border-x-0 border-t-0">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="min-w-0">
              <nav
                aria-label="Breadcrumb"
                className="flex items-center gap-1 text-xs text-muted-foreground"
              >
                <span>Admin</span>
                <ChevronRight className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate text-foreground/80">{title}</span>
              </nav>
              <h1 className="truncate font-display text-xl leading-tight sm:text-2xl">{title}</h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <SectionSearch sections={sections} />
            <Notifications />
            <ProfileMenu admin={admin} />
          </div>
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:py-8">{children}</main>
    </div>
  );
}
