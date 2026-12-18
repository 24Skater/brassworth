import type { Item } from '@/types';

/**
 * Badge colours for an item's condition. The text is the 800/300 shade, not
 * the 500, so it reads at WCAG AA on its own 10% tint in light and dark.
 */
export const getConditionColor = (condition: Item['condition']): string => {
  switch (condition) {
    case 'NEW':
      return 'bg-green-500/10 text-green-800 border-green-500/30 dark:text-green-300';
    case 'GOOD':
      return 'bg-blue-500/10 text-blue-800 border-blue-500/30 dark:text-blue-300';
    case 'FAIR':
      return 'bg-yellow-500/10 text-yellow-800 border-yellow-500/30 dark:text-yellow-300';
    case 'POOR':
      return 'bg-orange-500/10 text-orange-800 border-orange-500/30 dark:text-orange-300';
    case 'DAMAGED':
      return 'bg-red-500/10 text-red-800 border-red-500/30 dark:text-red-300';
    default:
      return 'bg-muted text-muted-foreground';
  }
};
