import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ItemStatusBadge } from './ItemStatusBadge';
import type { ItemStatus } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Item } from '@/types';
import { Archive, Trash2 } from 'lucide-react';
import { getConditionColor } from './conditionColor';
import { useMoney } from '@/hooks/useMoney';

interface ItemCardProps {
  item: Item;
  status?: ItemStatus;
  overdue?: boolean;
  categoryName: string;
  locationName: string;
  onView: () => void;
  onArchive: () => void;
  onDelete: () => void;
  selected?: boolean;
  onToggleSelect?: () => void;
}

export function ItemCard({
  item,
  status,
  overdue,
  categoryName,
  locationName,
  onView,
  onArchive,
  onDelete,
  selected,
  onToggleSelect,
}: ItemCardProps) {
  const money = useMoney();
  return (
    <Card
      className={`cursor-pointer hover:border-primary transition-colors group relative ${selected ? 'ring-2 ring-primary' : ''}`}
    >
      {onToggleSelect && (
        <div className="absolute top-3 left-3 z-10" onClick={(e) => e.stopPropagation()}>
          <Checkbox
            checked={selected}
            onCheckedChange={onToggleSelect}
            aria-label={`Select ${item.name}`}
          />
        </div>
      )}
      <div onClick={onView} className={onToggleSelect ? 'pl-6' : ''}>
        <CardHeader>
          <div className="flex justify-between items-start">
            <CardTitle className="text-lg">{item.name}</CardTitle>
            <div className="flex flex-col items-end gap-1">
              <Badge variant="outline" className={getConditionColor(item.condition)}>
                {item.condition}
              </Badge>
              {status && status !== 'IN_POSSESSION' && (
                <ItemStatusBadge status={status} overdue={overdue} />
              )}
            </div>
          </div>
          <CardDescription>{categoryName}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            {item.brand && <p className="text-muted-foreground">Brand: {item.brand}</p>}
            <p className="text-muted-foreground">Location: {locationName}</p>
            {item.purchasePrice != null && (
              <p className="font-semibold">Value: {money(item.purchasePrice)}</p>
            )}
            {item.quantity > 1 && (
              <p className="text-muted-foreground">Quantity: {item.quantity}</p>
            )}
          </div>
        </CardContent>
      </div>
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex gap-1">
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={(e) => {
            e.stopPropagation();
            onArchive();
          }}
          aria-label={item.isArchived ? `Restore ${item.name}` : `Archive ${item.name}`}
        >
          <Archive className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          aria-label={`Delete ${item.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </Card>
  );
}
