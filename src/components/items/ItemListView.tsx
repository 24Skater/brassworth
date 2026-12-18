import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item } from '@/types';
import { Archive, Trash2 } from 'lucide-react';
import { getConditionColor } from './conditionColor';
import { useMoney } from '@/hooks/useMoney';

interface ItemListViewProps {
  item: Item;
  categoryName: string;
  locationName: string;
  onView: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function ItemListView({
  item,
  categoryName,
  locationName,
  onView,
  onArchive,
  onDelete,
}: ItemListViewProps) {
  const money = useMoney();
  return (
    <div
      className="flex items-center gap-4 p-4 border rounded-lg hover:border-primary transition-colors cursor-pointer group"
      onClick={onView}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <h3 className="font-semibold truncate">{item.name}</h3>
          <Badge variant="outline" className={getConditionColor(item.condition)}>
            {item.condition}
          </Badge>
        </div>
        <div className="flex gap-4 text-sm text-muted-foreground">
          <span>{categoryName}</span>
          <span>{locationName}</span>
          {item.brand && <span>{item.brand}</span>}
          {item.purchasePrice != null && (
            <span className="font-semibold text-foreground">{money(item.purchasePrice)}</span>
          )}
        </div>
      </div>
      <div className="flex gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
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
    </div>
  );
}
