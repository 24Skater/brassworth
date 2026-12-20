import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Building2,
  FileText,
  FolderOpen,
  Heart,
  Home,
  Keyboard,
  LogOut,
  MapPin,
  Package,
  Plus,
  Printer,
  QrCode,
  Settings as SettingsIcon,
  SunMoon,
  type LucideIcon,
} from 'lucide-react';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTheme } from '@/components/ThemeProvider';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { usePermission } from '@/contexts/RolesContext';
import { storage } from '@/lib/storage';
import type { Item } from '@/types';
import { itemPath } from '@/lib/labels/itemUrl';

/** Dispatch on window to open the palette from anywhere, e.g. the nav button. */
export const OPEN_COMMAND_PALETTE_EVENT = 'brassworth:open-command-palette';

export const openCommandPalette = (): void => {
  window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT));
};

/** Most item matches shown at once; the Items page is the place for long lists. */
const MAX_ITEM_RESULTS = 8;

// The same pages, in the same order, as Navigation.tsx; none of them is role-gated there.
const PAGES: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/dashboard', label: 'Dashboard', icon: Home },
  { to: '/items', label: 'Items', icon: Package },
  { to: '/categories', label: 'Categories', icon: FolderOpen },
  { to: '/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/locations', label: 'Locations', icon: MapPin },
  { to: '/labels', label: 'Labels', icon: QrCode },
  { to: '/report', label: 'Report', icon: FileText },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
  { to: '/organizations', label: 'Switch property', icon: Building2 },
];

export const SHORTCUTS: { keys: string; does: string }[] = [
  { keys: 'Ctrl K  or  ⌘ K', does: 'Open search and commands' },
  { keys: '/', does: 'Open search and commands' },
  { keys: '?', does: 'Show these keyboard shortcuts' },
  { keys: 'Esc', does: 'Close the open dialog or menu' },
];

export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[contenteditable="true"]') !== null
  );
}

const anotherDialogOpen = (): boolean =>
  document.querySelector('[role="dialog"], [role="alertdialog"]') !== null;

/** The text an item is found by: what the Items page search matches. */
const searchText = (item: Item): string =>
  [item.name, item.brand, item.model, item.serialNumber].filter(Boolean).join(' ');

export function matchItems(items: Item[], query: string): Item[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return items
    .filter((item) => searchText(item).toLowerCase().includes(q))
    .slice(0, MAX_ITEM_RESULTS);
}

/**
 * Ctrl+K / "/" search-and-command palette and the "?" shortcuts list. Mounted
 * once in the app shell; renders nothing for someone signed out.
 */
export function CommandPalette() {
  const { user, logout } = useAuth();
  const { currentOrg } = useOrganization();
  const canAddItems = usePermission('canAddItems');
  const { resolvedTheme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Item[]>([]);

  const signedIn = user !== null;

  useEffect(() => {
    if (!signedIn) return;
    const show = () => setOpen(true);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target) || anotherDialogOpen()) return;
      const isPaletteKey =
        (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey) && !event.altKey) ||
        (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey);
      if (isPaletteKey) {
        event.preventDefault();
        setOpen(true);
      } else if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, show);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, show);
    };
  }, [signedIn]);

  // Fresh items each time it opens, so an edit made a moment ago is findable.
  useEffect(() => {
    if (!open || !currentOrg) return;
    let cancelled = false;
    storage
      .getItems()
      .then((all) => {
        if (!cancelled) setItems(all.filter((item) => item.organizationId === currentOrg.id));
      })
      .catch(() => {
        if (!cancelled) toast.error('Your items could not be loaded for search.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, currentOrg]);

  const matches = useMemo(() => matchItems(items, query), [items, query]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) setQuery('');
  };

  const run = useCallback((action: () => void) => {
    setOpen(false);
    setQuery('');
    action();
  }, []);

  if (!signedIn) return null;

  return (
    <>
      <CommandDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Search and commands"
        description="Search your items, go to a page, or run an action."
      >
        <CommandInput
          placeholder="Search items, pages and actions…"
          value={query}
          onValueChange={setQuery}
        />
        <CommandList>
          <CommandEmpty>Nothing matches that.</CommandEmpty>
          {matches.length > 0 && (
            <CommandGroup heading="Items">
              {matches.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`item ${item.id} ${searchText(item)}`}
                  onSelect={() => run(() => navigate(itemPath(item.id)))}
                >
                  <Package aria-hidden />
                  <span className="truncate">{item.name}</span>
                  {(item.brand || item.model) && (
                    <span className="ml-2 truncate text-xs text-muted-foreground">
                      {[item.brand, item.model].filter(Boolean).join(' ')}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Go to">
            {PAGES.map(({ to, label, icon: Icon }) => (
              <CommandItem key={to} value={`go ${label}`} onSelect={() => run(() => navigate(to))}>
                <Icon aria-hidden />
                {label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Actions">
            {canAddItems && (
              <CommandItem value="new item add" onSelect={() => run(() => navigate('/items/new'))}>
                <Plus aria-hidden />
                New item
              </CommandItem>
            )}
            <CommandItem
              value="toggle theme dark light"
              onSelect={() => run(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'))}
            >
              <SunMoon aria-hidden />
              Switch to {resolvedTheme === 'dark' ? 'light' : 'dark'} theme
            </CommandItem>
            <CommandItem value="print labels" onSelect={() => run(() => navigate('/labels'))}>
              <Printer aria-hidden />
              Print labels
            </CommandItem>
            <CommandItem
              value="keyboard shortcuts help"
              onSelect={() => run(() => setHelpOpen(true))}
            >
              <Keyboard aria-hidden />
              Keyboard shortcuts
            </CommandItem>
            <CommandItem
              value="sign out log out"
              onSelect={() =>
                run(() => {
                  logout();
                  navigate('/');
                })
              }
            >
              <LogOut aria-hidden />
              Sign out
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Keyboard shortcuts</DialogTitle>
            <DialogDescription>
              These work anywhere except while you are typing in a field.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            {SHORTCUTS.map(({ keys, does }) => (
              <div key={does + keys} className="contents">
                <dt>
                  <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs whitespace-pre">
                    {keys}
                  </kbd>
                </dt>
                <dd className="text-muted-foreground">{does}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}
