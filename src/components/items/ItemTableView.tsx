import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Item } from '@/types';
import { Archive, Trash2 } from 'lucide-react';
import { getConditionColor } from './conditionColor';
import { useMoney } from '@/hooks/useMoney';

interface ItemTableViewProps {
  items: Item[];
  getCategoryName: (categoryId?: string) => string;
  getLocationName: (locationId?: string) => string;
  onView: (item: Item) => void;
  onArchive: (item: Item) => void;
  onDelete: (item: Item) => void;
}

export function ItemTableView({
  items,
  getCategoryName,
  getLocationName,
  onView,
  onArchive,
  onDelete,
}: ItemTableViewProps) {
  const money = useMoney();
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Location</TableHead>
            <TableHead>Brand</TableHead>
            <TableHead>Condition</TableHead>
            <TableHead>Quantity</TableHead>
            <TableHead>Value</TableHead>
            <TableHead className="w-[100px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow
              key={item.id}
              className="cursor-pointer hover:bg-muted/50"
              onClick={() => onView(item)}
            >
              <TableCell className="font-medium">{item.name}</TableCell>
              <TableCell>{getCategoryName(item.categoryId)}</TableCell>
              <TableCell>{getLocationName(item.locationId)}</TableCell>
              <TableCell>{item.brand || '-'}</TableCell>
              <TableCell>
                <Badge variant="outline" className={getConditionColor(item.condition)}>
                  {item.condition}
                </Badge>
              </TableCell>
              <TableCell>{item.quantity}</TableCell>
              <TableCell>{item.purchasePrice ? money(item.purchasePrice) : '-'}</TableCell>
              <TableCell>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      onArchive(item);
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
                      onDelete(item);
                    }}
                    aria-label={`Delete ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
