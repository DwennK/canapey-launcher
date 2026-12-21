type Anchor = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// Use viewport coordinates throughout. The preview and menu must stay together
// when the selected card is near an edge or the action list changes height.
export function cardMenuLayout(anchor: Anchor, width: number, height: number, menuHeight: number, scale: number) {
  const stacked = width < 760;
  const margin = stacked ? 16 : 26;
  const gap = stacked ? 16 : 24;
  const available = width - 2 * margin;
  const menuWidth = Math.min(available, stacked ? 410 : clamp(width * 0.246 * scale, 334, Math.min(490, width * 0.52)));
  const cardWidth = stacked
    ? height < 540 ? 0 : Math.min(width * 0.74, 340, (height - 440) * 16 / 9)
    : Math.min(available - menuWidth - gap, clamp(width * 0.235, 238, 445), height * 1.1);
  const cardHeight = cardWidth * 9 / 16;
  const offset = stacked && cardWidth ? cardHeight + gap : 0;
  const maxHeight = height - margin * 2 - offset;
  const visibleHeight = Math.min(menuHeight, maxHeight);
  const midX = anchor.left + anchor.width / 2;
  const midY = anchor.top + anchor.height / 2;
  const before = !stacked && midX > width / 2;
  const leftSpace = before ? menuWidth + gap : 0;
  const rightSpace = before ? 0 : menuWidth + gap;
  const x = stacked ? (width - cardWidth) / 2
    : clamp(midX - cardWidth / 2, margin + leftSpace, width - margin - rightSpace - cardWidth);
  const y = stacked ? (height - visibleHeight - offset) / 2
    : clamp(midY - cardHeight / 2, margin, height - margin - cardHeight);
  const menuX = stacked ? (width - menuWidth) / 2 : before ? x - leftSpace : x + cardWidth + gap;
  const menuY = stacked ? y + offset : clamp(midY - visibleHeight / 2, margin, height - margin - visibleHeight);
  return {
    card: { x, y, width: cardWidth, height: cardHeight },
    menu: { x: menuX, y: menuY, width: menuWidth, maxHeight },
    origin: stacked ? 'center top' : before ? 'right center' : 'left center',
  };
}
