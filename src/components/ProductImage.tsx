import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { getProductImage } from '../assets/images';
import { strings } from '../i18n/strings';

export interface ProductImageProps {
  /** Catalog image key (e.g. "mc-print3-1-blk"). */
  imageKey: string;
  productName: string;
  style: StyleProp<ImageStyle>;
}

/** Product photo with the "image not available" fallback. */
export function ProductImage({
  imageKey,
  productName,
  style,
}: ProductImageProps): React.JSX.Element {
  return (
    <Image
      source={getProductImage(imageKey)}
      style={style}
      resizeMode="contain"
      accessibilityLabel={strings.productInfo.imageAccessibility(productName)}
    />
  );
}
