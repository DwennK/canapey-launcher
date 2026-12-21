import { describe, expect, it } from 'vitest';
import { cardMenuLayout } from '../src/lib/card-menu';

describe('card actions', () => {
  it.each([[320, 568], [390, 844], [688, 360], [760, 440], [1024, 768], [1440, 900], [1920, 1080], [3840, 2160]])(
    'keeps all actions reachable without covering the artwork at %i × %i',
    (width, height) => {
      for (const scale of [0.8, 1, 1.4]) {
        for (const left of [-120, width / 2, width - 90]) {
          for (const top of [-65, height / 2, height - 32]) {
            for (const measured of [210, 450, 1250]) {
              const anchor = { left, top, width: 180, height: 102 };
              const { card, menu } = cardMenuLayout(anchor, width, height, measured, scale);
              for (const rect of [menu, card]) {
                expect(rect.x).toBeGreaterThanOrEqual(15);
                expect(rect.y).toBeGreaterThanOrEqual(15);
                expect(rect.x + rect.width).toBeLessThanOrEqual(width - 15);
              }
              expect(menu.maxHeight).toBeGreaterThanOrEqual(250);
              expect(menu.y + Math.min(menu.maxHeight, measured)).toBeLessThanOrEqual(height - 15);
              expect(card.y + card.height).toBeLessThanOrEqual(height - 15);
              expect(card.y + card.height <= menu.y || card.x + card.width < menu.x || menu.x + menu.width < card.x).toBe(true);
            }
          }
        }
      }
    },
  );
  it('opens on the side with space and aligns to the middle of the card', () => {
    const anchor = { left: 80, top: 420, width: 200, height: 112 };
    const right = cardMenuLayout(anchor, 1440, 900, 320, 1);
    expect(right.menu.x).toBeGreaterThan(right.card.x);
    expect(right.menu.y + 160).toBe(476);
    const left = cardMenuLayout({ ...anchor, left: 1160 }, 1440, 900, 320, 1);
    expect(left.menu.x).toBeLessThan(left.card.x);
  });
});
