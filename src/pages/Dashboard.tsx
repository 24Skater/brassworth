import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { storage } from '@/lib/storage';
import { groupByItem } from '@/lib/lifecycle';
import {
  ATTENTION_LABELS,
  formatDay,
  needsAttention,
  warrantyNote,
} from '@/lib/reporting/attention';
import {
  buildReport,
  byBrand,
  byCategory,
  byLocation,
  heldItems,
  portfolioTotals,
  reportFileName,
  reportToCsv,
} from '@/lib/reporting';
import { ValueBreakdown } from '@/components/ValueBreakdown';
import { toast } from 'sonner';
import type { ItemEvent } from '@/types';
import { AlertTriangle, Package, MapPin, FolderOpen, FileDown } from 'lucide-react';
import { Navigation } from '@/components/Navigation';
import { DashboardSkeleton } from '@/components/common/Skeletons';
import { Item, Location, Category } from '@/types';
import { useMoney } from '@/hooks/useMoney';

export default function Dashboard() {
  const money = useMoney();
  const { user, isLoading } = useAuth();
  const { currentOrg } = useOrganization();
  const navigate = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [itemEvents, setItemEvents] = useState<ItemEvent[]>([]);

  useEffect(() => {
    if (!isLoading && !user) {
      navigate('/auth');
    }
  }, [user, isLoading, navigate]);

  useEffect(() => {
    const loadData = async () => {
      if (!currentOrg) {
        setDataLoading(false);
        return;
      }

      setDataLoading(true);
      try {
        const [allItems, allLocations, allCategories, allEvents] = await Promise.all([
          storage.getItems(),
          storage.getLocations(),
          storage.getCategories(),
          storage.getItemEvents(),
        ]);

        setItems(allItems.filter((item) => item.organizationId === currentOrg.id));
        setLocations(allLocations.filter((loc) => loc.organizationId === currentOrg.id));
        setCategories(allCategories.filter((cat) => cat.organizationId === currentOrg.id));
        setItemEvents(allEvents.filter((e) => e.organizationId === currentOrg.id));
      } catch (error) {
        console.error('Failed to load dashboard data:', error);
      } finally {
        setDataLoading(false);
      }
    };

    loadData();
  }, [currentOrg]);

  // Show loading skeleton while auth is loading or data is loading
  if (isLoading || dataLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="container mx-auto px-4 py-8">
          <DashboardSkeleton />
        </main>
      </div>
    );
  }

  if (!user) return null;

  const eventsByItem = groupByItem(itemEvents);
  const attention = needsAttention(items, eventsByItem);
  const hasOverdue = attention.some((entry) => entry.reason.endsWith('OVERDUE'));
  const held = heldItems(items, eventsByItem);
  const totals = portfolioTotals(items, eventsByItem);
  const categoryBreakdown = byCategory(held, eventsByItem, categories);
  const locationBreakdown = byLocation(held, eventsByItem, locations);
  const brandBreakdown = byBrand(held, eventsByItem);

  const handleDownloadReport = () => {
    try {
      const csv = reportToCsv(buildReport(items, eventsByItem, categories, locations));
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = reportFileName();
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Report downloaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not build the report');
    }
  };

  // Both figures now come from the valuation engine, so depreciation and sold
  // items are reflected rather than every item counting at its purchase price.
  const totalValue = totals.purchaseTotal;
  const estimatedValue = totals.currentTotal;

  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <main className="container mx-auto px-4 py-8">
        {!currentOrg ? (
          <Card>
            <CardHeader>
              <CardTitle>Welcome to Brassworth</CardTitle>
              <CardDescription>Create your first property to get started</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => navigate('/organizations')}>Create Property</Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Total Items</CardTitle>
                  <Package className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{items.length}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Purchase Value</CardTitle>
                  <Package className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{money(totalValue)}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Estimated Value</CardTitle>
                  <Package className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{money(estimatedValue)}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Locations</CardTitle>
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{locations.length}</div>
                </CardContent>
              </Card>
            </div>

            {attention.length > 0 && (
              <Card
                className={hasOverdue ? 'border-destructive' : undefined}
                data-testid="attention-card"
              >
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle
                      className={`h-5 w-5 ${hasOverdue ? 'text-destructive' : 'text-muted-foreground'}`}
                      aria-hidden="true"
                    />
                    Needs attention
                  </CardTitle>
                  <CardDescription>
                    Overdue loans and repairs, and warranties ending within 30 days.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {attention.map((entry) => (
                      <li
                        key={`${entry.reason}-${entry.itemId}`}
                        className="flex flex-wrap items-baseline gap-x-2 text-sm"
                      >
                        <button
                          type="button"
                          className="font-medium underline underline-offset-2 hover:text-primary"
                          onClick={() => navigate(`/items/${entry.itemId}`)}
                        >
                          {entry.itemName}
                        </button>
                        <span
                          className={
                            entry.reason.endsWith('OVERDUE') ? 'text-destructive' : undefined
                          }
                        >
                          {ATTENTION_LABELS[entry.reason]}
                        </span>
                        {entry.holder && <span>with {entry.holder}</span>}
                        <span className="text-muted-foreground">
                          {entry.reason.endsWith('OVERDUE')
                            ? `due ${new Date(entry.date).toLocaleDateString()}`
                            : `${warrantyNote(entry.date)}, ${formatDay(entry.date)}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            <ValueBreakdown
              byCategory={categoryBreakdown}
              byLocation={locationBreakdown}
              byBrand={brandBreakdown}
            />

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Quick Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => navigate('/items')}
                  >
                    <Package className="h-4 w-4 mr-2" />
                    Manage Items
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => navigate('/locations')}
                  >
                    <MapPin className="h-4 w-4 mr-2" />
                    Manage Locations
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => navigate('/categories')}
                  >
                    <FolderOpen className="h-4 w-4 mr-2" />
                    Manage Categories
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={handleDownloadReport}
                    data-testid="download-report"
                  >
                    <FileDown className="h-4 w-4 mr-2" />
                    Download report (CSV)
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Recent Activity</CardTitle>
                  <CardDescription>Latest items added</CardDescription>
                </CardHeader>
                <CardContent>
                  {items.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No items yet. Add your first item to get started!
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {items.slice(0, 5).map((item) => (
                        <div key={item.id} className="flex justify-between items-center">
                          <span className="text-sm">{item.name}</span>
                          <span className="text-sm text-muted-foreground">
                            {money(item.purchasePrice ?? 0)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
