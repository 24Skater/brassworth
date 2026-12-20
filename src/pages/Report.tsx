import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Printer } from 'lucide-react';
import { Navigation } from '@/components/Navigation';
import { useOrganization } from '@/contexts/OrganizationContext';
import { useMoney } from '@/hooks/useMoney';
import { storage } from '@/lib/storage';
import { groupByItem, STATUS_LABELS } from '@/lib/lifecycle';
import { inventoryReport } from '@/lib/reporting';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { Category, Item, ItemEvent, Location } from '@/types';

const COLUMNS = [
  'Item',
  'Category',
  'Brand / model',
  'Serial number',
  'Purchase date',
  'Purchase price',
  'Current value',
  'Condition',
  'Status',
];

/**
 * A printable inventory for an insurer, grouped by where things live.
 *
 * Prints through the browser's own dialog, the same way Labels does, so
 * "save as PDF" comes free from the print dialog rather than a PDF library.
 */
export default function Report() {
  const { currentOrg } = useOrganization();
  const navigate = useNavigate();
  const money = useMoney();
  const [items, setItems] = useState<Item[]>([]);
  const [events, setEvents] = useState<ItemEvent[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [includeGone, setIncludeGone] = useState(false);

  useEffect(() => {
    if (!currentOrg) return;
    const mine = <T extends { organizationId: string }>(rows: T[]) =>
      rows.filter((row) => row.organizationId === currentOrg.id);

    void (async () => {
      try {
        const [allItems, allEvents, allCategories, allLocations] = await Promise.all([
          storage.getItems(),
          storage.getItemEvents(),
          storage.getCategories(),
          storage.getLocations(),
        ]);
        setItems(mine(allItems));
        setEvents(mine(allEvents));
        setCategories(mine(allCategories));
        setLocations(mine(allLocations));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not load the report');
      }
    })();
  }, [currentOrg]);

  if (!currentOrg) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card>
          <CardHeader>
            <CardTitle>No Property Selected</CardTitle>
            <CardDescription>Please select or create a property first</CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={() => navigate('/organizations')}>Go to Properties</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const report = inventoryReport(items, groupByItem(events), categories, locations, {
    includeGone,
  });
  const amount = (value: number | undefined) => (value === undefined ? '—' : money(value));

  return (
    // Prints black on white whatever the theme; the [&_*] variant reaches muted text too.
    <div className="min-h-screen bg-background print:bg-white print:text-black print:[&_*]:!text-black">
      <div className="print:hidden">
        <Navigation />
      </div>

      <main className="container mx-auto px-4 py-8 space-y-6 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Inventory report</h1>
            <p className="text-muted-foreground">
              {currentOrg.name} · generated {new Date().toLocaleDateString()}
            </p>
          </div>
          <div className="flex items-center gap-4 print:hidden">
            <div className="flex items-center gap-2">
              <Switch id="include-gone" checked={includeGone} onCheckedChange={setIncludeGone} />
              <Label htmlFor="include-gone">Include archived, sold and lost</Label>
            </div>
            <Button onClick={() => window.print()}>
              <Printer className="h-4 w-4 mr-2" />
              Print or save as PDF
            </Button>
          </div>
        </div>

        <dl className="grid grid-cols-3 gap-4 max-w-xl">
          <div>
            <dt className="text-sm text-muted-foreground">Items</dt>
            <dd className="text-xl font-semibold">{report.count}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Total paid</dt>
            <dd className="text-xl font-semibold">{money(report.purchaseTotal)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Estimated value today</dt>
            <dd className="text-xl font-semibold">{money(report.currentTotal)}</dd>
          </div>
        </dl>

        {includeGone && (
          <p className="text-sm text-muted-foreground">
            Archived, sold and lost items are listed but not counted in any total.
          </p>
        )}

        {report.groups.length === 0 && (
          <p className="text-muted-foreground">
            Nothing to report yet. Add an item and it will appear here.
          </p>
        )}

        {report.groups.map((group) => (
          <Table key={group.location}>
            <TableCaption className="caption-top text-left text-base font-semibold text-foreground mb-2">
              {group.location} · {group.lines.length} {group.lines.length === 1 ? 'item' : 'items'}
            </TableCaption>
            <TableHeader>
              <TableRow>
                {COLUMNS.map((column) => (
                  <TableHead key={column} scope="col" className="h-auto px-2 py-1">
                    {column}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.lines.map((line) => (
                <TableRow key={line.item.id} className="break-inside-avoid">
                  <TableCell className="px-2 py-1 font-medium">{line.item.name}</TableCell>
                  <TableCell className="px-2 py-1">{line.category}</TableCell>
                  <TableCell className="px-2 py-1">
                    {[line.item.brand, line.item.model].filter(Boolean).join(' ') || '—'}
                  </TableCell>
                  <TableCell className="px-2 py-1">{line.item.serialNumber || '—'}</TableCell>
                  <TableCell className="px-2 py-1">{line.purchaseDate ?? '—'}</TableCell>
                  <TableCell className="px-2 py-1">{amount(line.purchasePrice)}</TableCell>
                  <TableCell className="px-2 py-1">{amount(line.currentValue)}</TableCell>
                  <TableCell className="px-2 py-1">{line.item.condition}</TableCell>
                  <TableCell className="px-2 py-1">
                    {STATUS_LABELS[line.status]}
                    {line.item.isArchived && ' (archived)'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter className="print:bg-transparent">
              <TableRow className="break-inside-avoid">
                <TableHead scope="row" colSpan={5} className="h-auto px-2 py-1">
                  Subtotal
                </TableHead>
                <TableCell className="px-2 py-1">{money(group.purchaseTotal)}</TableCell>
                <TableCell className="px-2 py-1">{money(group.currentTotal)}</TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
        ))}
      </main>
    </div>
  );
}
