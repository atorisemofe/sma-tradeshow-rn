import { useWindowDimensions } from 'react-native';

/**
 * Column count for product grids: 3 in landscape, 2 in portrait
 * (Swift `sizeForItemAt` logic in the catalog collection view).
 */
export function useGridColumns(landscapeColumns = 3, portraitColumns = 2): number {
  const { width, height } = useWindowDimensions();
  return width > height ? landscapeColumns : portraitColumns;
}
