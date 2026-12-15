"""
Home screen "POS Shop" icon (v2.5.1): an isometric shop counter with a POS tablet, a receipt printer printing a
receipt and an open cash drawer, in the same blues as the Catalog and Tradeshow icons.
`python3 scripts/pos-art/home-icon.py OUT.svg`, then render at 512×512 (render.js does it for a folder).
"""
import sys

BLUE, DARK, LIGHT, MID, WHITE = '#2573FF', '#17479E', '#81AEFF', '#1E5ED1', '#FFFFFF'
U, CX, CY = 21.0, 256.0, 132.0


def iso(x: float, y: float, z: float) -> str:
    return f'{CX + (x - y) * U * 0.866:.1f},{CY + (x + y) * U * 0.5 - z * U:.1f}'


def poly(points, fill: str) -> str:
    return f'<polygon points="{" ".join(iso(*p) for p in points)}" fill="{fill}"/>'


def box(x, y, z, w, d, h, top, left, right) -> str:
    """A box seen from the front-left (+y face) and front-right (+x face)."""
    return (
        poly([(x, y, z + h), (x + w, y, z + h), (x + w, y + d, z + h), (x, y + d, z + h)], top)
        + poly([(x, y + d, z), (x + w, y + d, z), (x + w, y + d, z + h), (x, y + d, z + h)], left)
        + poly([(x + w, y, z), (x + w, y + d, z), (x + w, y + d, z + h), (x + w, y, z + h)], right)
    )


def line(a, b, color: str, width: float) -> str:
    (x1, y1), (x2, y2) = (map(float, iso(*p).split(',')) for p in (a, b))
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{color}" stroke-width="{width}" stroke-linecap="round"/>'


def scene() -> str:
    parts = [
        # Floor platform
        box(0, 0, 0, 14, 14, 0.8, LIGHT, BLUE, MID),
        # Counter
        box(1.5, 4.5, 0.8, 11, 5, 4.6, BLUE, MID, DARK),
        poly([(1.5, 9.5, 4.9), (12.5, 9.5, 4.9), (12.5, 9.5, 5.4), (1.5, 9.5, 5.4)], LIGHT),
        # Open cash drawer: pulled out of the counter front
        box(3.4, 9.5, 1.7, 7.2, 2.6, 1.5, DARK, WHITE, LIGHT),
        poly([(3.9, 9.9, 3.21), (6.6, 9.9, 3.21), (6.6, 11.7, 3.21), (3.9, 11.7, 3.21)], MID),
        poly([(7.4, 9.9, 3.21), (10.1, 9.9, 3.21), (10.1, 11.7, 3.21), (7.4, 11.7, 3.21)], MID),
        poly([(4.3, 10.3, 3.22), (6.2, 10.3, 3.22), (6.2, 11.3, 3.22), (4.3, 11.3, 3.22)], LIGHT),
        line((6.2, 12.1, 2.45), (7.8, 12.1, 2.45), DARK, 5),
        # POS tablet on a stand
        box(4.4, 6.0, 5.4, 0.7, 0.7, 2.6, DARK, DARK, DARK),
        box(3.6, 6.2, 5.4, 2.3, 1.6, 0.25, MID, DARK, DARK),
        poly([(2.2, 7.3, 6.6), (7.4, 7.3, 6.6), (7.4, 6.1, 10.2), (2.2, 6.1, 10.2)], DARK),
        poly([(2.6, 7.2, 6.95), (7.0, 7.2, 6.95), (7.0, 6.2, 9.85), (2.6, 6.2, 9.85)], WHITE),
        poly([(3.0, 6.55, 8.9), (6.6, 6.55, 8.9), (6.6, 6.35, 9.5), (3.0, 6.35, 9.5)], BLUE),
        line((3.1, 6.85, 8.15), (5.6, 6.85, 8.15), LIGHT, 5),
        line((3.1, 7.05, 7.55), (4.9, 7.05, 7.55), LIGHT, 5),
        poly([(5.6, 7.05, 7.25), (6.7, 7.05, 7.25), (6.7, 6.9, 7.7), (5.6, 6.9, 7.7)], BLUE),
        # Receipt printer and its receipt
        box(8.6, 5.6, 5.4, 3.2, 3.2, 1.9, LIGHT, WHITE, MID),
        poly([(8.6, 7.6, 7.3), (11.8, 7.6, 7.3), (11.8, 8.8, 7.3), (8.6, 8.8, 7.3)], DARK),
        poly([(9.3, 7.15, 7.3), (11.1, 7.15, 7.3), (11.1, 6.9, 10.6), (9.3, 6.9, 10.6)], WHITE),
        line((9.3, 7.15, 7.3), (9.3, 6.9, 10.6), BLUE, 3) + line((11.1, 7.15, 7.3), (11.1, 6.9, 10.6), BLUE, 3)
        + line((9.3, 6.9, 10.6), (11.1, 6.9, 10.6), BLUE, 3),
        line((9.7, 7.1, 9.9), (10.7, 7.1, 9.9), BLUE, 4),
        line((9.7, 7.1, 9.3), (10.5, 7.1, 9.3), LIGHT, 4),
        line((9.7, 7.1, 8.7), (10.7, 7.1, 8.7), LIGHT, 4),
        line((9.7, 7.1, 8.1), (10.2, 7.1, 8.1), LIGHT, 4),
        # Shopping bag on the floor
        box(11.6, 10.6, 0.8, 1.9, 1.3, 2.6, DARK, BLUE, MID),
    ]
    return ''.join(parts)


def main() -> None:
    with open(sys.argv[1], 'w') as f:
        f.write(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="240" height="240">'
            f'{scene()}</svg>'
        )


if __name__ == '__main__':
    main()
