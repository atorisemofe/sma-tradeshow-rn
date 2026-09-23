import { useWindowDimensions } from 'react-native';
import { useGridColumns } from './useGridColumns';

/**
 * Computes the column count and item width for a grid that spans the window width.
 *
 * @param horizontalPadding Padding on each side of the grid.
 * @param gap Space between columns.
 */
export function useGridItemWidth(
  horizontalPadding: number,
  gap: number,
  landscapeColumns = 3,
  portraitColumns = 2,
): { columns: number; itemWidth: number } {
  const { width } = useWindowDimensions();
  const columns = useGridColumns(landscapeColumns, portraitColumns);
  const available = width - horizontalPadding * 2 - gap * (columns - 1);
  return { columns, itemWidth: Math.floor(available / columns) };
}
