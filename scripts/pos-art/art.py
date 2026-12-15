"""
POS Shop product illustrations (v2.6). Flat, hand-drawn SVGs on a 240×240 canvas with a pastel disc per
category. `python3 scripts/pos-art/art.py OUT_DIR` writes one SVG per product id; render.js turns them into PNGs.
"""
import os
import sys

INK = '#3B2F2A'  # outline colour shared by every drawing
SW = 'stroke="%s" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"' % INK
DISC = {'drinks': '#F4E8DE', 'snacks': '#FCEBD6', 'retail': '#DDEFEA'}


def svg(category: str, body: str) -> str:
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">'
        f'<circle cx="120" cy="120" r="112" fill="{DISC[category]}"/>'
        '<ellipse cx="120" cy="204" rx="62" ry="9" fill="#000" opacity="0.08"/>'
        f'{body}</svg>'
    )


ART = {
    # ---------------------------------------------------------------- Coffee & drinks
    'drink-latte': ('drinks', f'''
      <ellipse cx="120" cy="190" rx="78" ry="14" fill="#FFFFFF" {SW}/>
      <path d="M58 104 H182 L172 166 Q168 186 146 186 H94 Q72 186 68 166 Z" fill="#FFFFFF" {SW}/>
      <path d="M180 120 Q206 120 204 142 Q202 162 174 160" fill="none" {SW}/>
      <ellipse cx="120" cy="104" rx="62" ry="14" fill="#C08A5B" {SW}/>
      <path d="M120 96 Q108 92 106 100 Q106 108 120 114 Q134 108 134 100 Q132 92 120 96 Z" fill="#F7EBDD"/>
      <path d="M90 66 Q84 56 92 48 M120 62 Q112 50 122 40 M150 66 Q144 56 152 48" fill="none" stroke="#C9B6A8" stroke-width="5" stroke-linecap="round"/>
    '''),
    'drink-cold-brew': ('drinks', f'''
      <path d="M138 30 L128 92" stroke="#2E7D6B" stroke-width="9" stroke-linecap="round"/>
      <path d="M72 84 H168 L156 196 H84 Z" fill="#E9F3F6" {SW}/>
      <path d="M76 112 H164 L154 192 H86 Z" fill="#4A2C1D"/>
      <rect x="92" y="122" width="22" height="22" rx="4" fill="#BFE3EE" opacity="0.85" transform="rotate(-12 103 133)"/>
      <rect x="124" y="140" width="22" height="22" rx="4" fill="#BFE3EE" opacity="0.85" transform="rotate(10 135 151)"/>
      <rect x="100" y="158" width="20" height="20" rx="4" fill="#BFE3EE" opacity="0.7"/>
      <path d="M72 84 H168 L156 196 H84 Z" fill="none" {SW}/>
      <path d="M64 84 Q120 50 176 84 Z" fill="#F7FBFC" {SW}/>
    '''),
    'drink-mocha': ('drinks', f'''
      <path d="M70 92 H170 V176 Q170 196 150 196 H90 Q70 196 70 176 Z" fill="#8C4A3A" {SW}/>
      <path d="M170 108 Q200 108 200 136 Q200 164 170 162" fill="none" {SW}/>
      <path d="M66 96 Q62 72 86 72 Q90 52 112 58 Q124 40 140 58 Q162 52 160 74 Q180 76 174 96 Z" fill="#FFFDF8" {SW}/>
      <path d="M84 80 Q104 92 120 78 Q136 92 156 80" fill="none" stroke="#6B3423" stroke-width="5" stroke-linecap="round"/>
    '''),
    'drink-chai': ('drinks', f'''
      <path d="M78 76 H162 L150 196 H90 Z" fill="#FFFFFF" {SW}/>
      <path d="M82 116 H158 L153 160 H87 Z" fill="#D9A066" {SW}/>
      <circle cx="120" cy="138" r="10" fill="#FFF4E6"/>
      <rect x="70" y="58" width="100" height="20" rx="8" fill="#EDE3D9" {SW}/>
      <path d="M90 58 Q120 40 150 58" fill="#EDE3D9" {SW}/>
      <path d="M168 34 L196 106" stroke="#9A5B2E" stroke-width="10" stroke-linecap="round"/>
      <path d="M176 36 L204 108" stroke="#B87443" stroke-width="5" stroke-linecap="round"/>
    '''),
    'drink-water': ('drinks', f'''
      <rect x="104" y="22" width="32" height="22" rx="5" fill="#2F8FD8" {SW}/>
      <path d="M100 44 H140 Q140 62 156 76 Q166 86 166 102 V186 Q166 198 152 198 H88 Q74 198 74 186 V102 Q74 86 84 76 Q100 62 100 44 Z" fill="#D8EEFB" {SW}/>
      <rect x="74" y="116" width="92" height="44" fill="#2F8FD8" stroke="{INK}" stroke-width="5"/>
      <path d="M100 138 Q110 128 120 138 Q130 148 140 138" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
      <path d="M88 96 V108 M88 172 V184" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
    '''),
    'drink-orange-juice': ('drinks', f'''
      <path d="M76 66 H164 L152 196 H88 Z" fill="#FFF4D6" {SW}/>
      <path d="M80 98 H160 L152 192 H88 Z" fill="#FFA21F"/>
      <path d="M76 66 H164 L152 196 H88 Z" fill="none" {SW}/>
      <path d="M96 112 V176" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.6"/>
      <circle cx="162" cy="70" r="30" fill="#FFB33A" {SW}/>
      <circle cx="162" cy="70" r="20" fill="#FFD27A"/>
      <path d="M162 50 V90 M142 70 H182 M148 56 L176 84 M176 56 L148 84" stroke="#FFB33A" stroke-width="3"/>
    '''),
    'drink-espresso': ('drinks', f'''
      <ellipse cx="120" cy="178" rx="70" ry="14" fill="#FFFFFF" {SW}/>
      <path d="M78 112 H162 L156 152 Q152 172 130 172 H110 Q88 172 84 152 Z" fill="#FFFFFF" {SW}/>
      <path d="M160 124 Q182 124 180 142 Q178 158 156 156" fill="none" {SW}/>
      <ellipse cx="120" cy="112" rx="42" ry="10" fill="#6B3A1F" {SW}/>
      <ellipse cx="114" cy="110" rx="18" ry="3" fill="#B97A45"/>
      <path d="M104 88 Q98 76 106 66 M134 88 Q128 76 136 66" fill="none" stroke="#C9B6A8" stroke-width="5" stroke-linecap="round"/>
    '''),
    'drink-iced-tea': ('drinks', f'''
      <path d="M146 26 L132 96" stroke="#E04E4E" stroke-width="9" stroke-linecap="round"/>
      <path d="M80 60 H160 L150 198 H90 Z" fill="#F4FAFB" {SW}/>
      <path d="M83 88 H157 L150 194 H90 Z" fill="#C96B1E" opacity="0.9"/>
      <rect x="96" y="104" width="22" height="22" rx="4" fill="#F7E1C8" opacity="0.8" transform="rotate(-10 107 115)"/>
      <rect x="124" y="128" width="20" height="20" rx="4" fill="#F7E1C8" opacity="0.8" transform="rotate(12 134 138)"/>
      <path d="M80 60 H160 L150 198 H90 Z" fill="none" {SW}/>
      <circle cx="80" cy="66" r="26" fill="#F4E04D" {SW}/>
      <circle cx="80" cy="66" r="17" fill="#FFF6A8"/>
      <path d="M80 49 V83 M63 66 H97 M68 54 L92 78 M92 54 L68 78" stroke="#F4E04D" stroke-width="3"/>
    '''),
    # ---------------------------------------------------------------- Food & snacks
    'snack-muffin': ('snacks', f'''
      <path d="M70 120 H170 L158 196 H82 Z" fill="#E8A0B4" {SW}/>
      <path d="M92 122 L96 194 M110 122 L112 194 M128 122 L128 194 M146 122 L144 194" stroke="#C97A90" stroke-width="4"/>
      <path d="M62 124 Q52 92 82 82 Q90 50 124 56 Q160 52 164 84 Q192 96 176 124 Z" fill="#E7B474" {SW}/>
      <circle cx="96" cy="96" r="8" fill="#4B4E9E"/><circle cx="128" cy="78" r="8" fill="#4B4E9E"/>
      <circle cx="150" cy="104" r="8" fill="#4B4E9E"/><circle cx="118" cy="108" r="7" fill="#4B4E9E"/>
      <circle cx="80" cy="114" r="6" fill="#4B4E9E"/>
    '''),
    'snack-croissant': ('snacks', f'''
      <path d="M40 150 Q36 112 72 100 Q84 140 108 156 Q86 176 52 172 Q40 166 40 150 Z" fill="#E3A247" {SW}/>
      <path d="M200 150 Q204 112 168 100 Q156 140 132 156 Q154 176 188 172 Q200 166 200 150 Z" fill="#E3A247" {SW}/>
      <path d="M72 100 Q84 74 100 70 Q108 120 120 150 Q100 140 84 128 Z" fill="#EDB55E" {SW}/>
      <path d="M168 100 Q156 74 140 70 Q132 120 120 150 Q140 140 156 128 Z" fill="#EDB55E" {SW}/>
      <path d="M100 70 Q120 58 140 70 Q138 126 120 160 Q102 126 100 70 Z" fill="#F2C474" {SW}/>
    '''),
    'snack-bar': ('snacks', f'''
      <g transform="rotate(-14 120 124)">
        <rect x="36" y="94" width="168" height="62" rx="10" fill="#3E8E5E" {SW}/>
        <path d="M36 98 L24 92 V158 L36 152 M204 98 L216 92 V158 L204 152" fill="#2F6E48" {SW}/>
        <path d="M24 100 L32 108 L24 116 L32 124 L24 132 L32 140 L24 148" fill="none" stroke="{INK}" stroke-width="3"/>
        <rect x="70" y="108" width="100" height="34" rx="6" fill="#F6E6C4" {SW}/>
        <circle cx="90" cy="125" r="5" fill="#B07A3E"/><circle cx="110" cy="118" r="4" fill="#B07A3E"/>
        <circle cx="128" cy="130" r="5" fill="#8C5A2B"/><circle cx="150" cy="120" r="4" fill="#B07A3E"/>
      </g>
    '''),
    'snack-chips': ('snacks', f'''
      <path d="M66 46 H174 L180 66 Q170 130 182 196 H58 Q70 130 60 66 Z" fill="#E94B3C" {SW}/>
      <path d="M66 46 L72 38 L80 46 L88 38 L96 46 L104 38 L112 46 L120 38 L128 46 L136 38 L144 46 L152 38 L160 46 L168 38 L174 46" fill="none" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M86 128 Q84 96 116 92 Q148 90 150 116 Q150 146 116 150 Q88 152 86 128 Z" fill="#FFD447" {SW} transform="rotate(-12 118 120)"/>
      <path d="M100 118 Q104 112 110 114 M126 106 Q130 102 136 104 M118 132 Q122 128 128 130" fill="none" stroke="#E0A92A" stroke-width="4" stroke-linecap="round"/>
      <rect x="84" y="168" width="72" height="12" rx="6" fill="#FFFFFF" opacity="0.6"/>
    '''),
    'snack-chocolate': ('snacks', f'''
      <g transform="rotate(-10 120 120)">
        <rect x="64" y="40" width="112" height="160" rx="8" fill="#6B3A22" {SW}/>
        <path d="M101 40 V120 M139 40 V120 M64 80 H176" stroke="#4C2715" stroke-width="5"/>
        <rect x="70" y="46" width="26" height="28" rx="3" fill="#7E472B"/><rect x="107" y="46" width="26" height="28" rx="3" fill="#7E472B"/>
        <rect x="144" y="46" width="26" height="28" rx="3" fill="#7E472B"/><rect x="70" y="86" width="26" height="28" rx="3" fill="#7E472B"/>
        <rect x="107" y="86" width="26" height="28" rx="3" fill="#7E472B"/><rect x="144" y="86" width="26" height="28" rx="3" fill="#7E472B"/>
        <path d="M58 120 L182 120 L182 204 L58 204 Z" fill="#7C3AA6" {SW}/>
        <path d="M58 120 L72 132 L86 120 L100 132 L114 120 L128 132 L142 120 L156 132 L170 120 L182 130" fill="#C9C9D1" {SW}/>
        <rect x="80" y="152" width="80" height="26" rx="13" fill="#F4E04D"/>
      </g>
    '''),
    'snack-cookie': ('snacks', f'''
      <path d="M120 44 Q160 42 182 72 Q202 104 186 142 Q170 184 124 190 Q80 194 58 160 Q38 126 56 88 Q78 46 120 44 Z" fill="#E0A458" {SW}/>
      <path d="M86 70 Q96 66 100 74 M150 150 Q160 146 162 156" fill="none" stroke="#C88A3E" stroke-width="4" stroke-linecap="round"/>
      <circle cx="96" cy="96" r="10" fill="#4A2A18"/><circle cx="142" cy="82" r="9" fill="#4A2A18"/>
      <circle cx="160" cy="122" r="10" fill="#4A2A18"/><circle cx="116" cy="132" r="9" fill="#4A2A18"/>
      <circle cx="84" cy="146" r="8" fill="#4A2A18"/><circle cx="128" cy="166" r="8" fill="#4A2A18"/>
      <circle cx="120" cy="100" r="6" fill="#4A2A18"/>
    '''),
    'snack-bagel': ('snacks', f'''
      <ellipse cx="120" cy="130" rx="82" ry="62" fill="#D18A3C" {SW}/>
      <ellipse cx="120" cy="118" rx="76" ry="52" fill="#E6A85A"/>
      <ellipse cx="120" cy="124" rx="22" ry="14" fill="#B86E28" {SW}/>
      <g fill="#FFF4DC">
        <ellipse cx="78" cy="104" rx="5" ry="3" transform="rotate(30 78 104)"/><ellipse cx="100" cy="86" rx="5" ry="3"/>
        <ellipse cx="136" cy="82" rx="5" ry="3" transform="rotate(-20 136 82)"/><ellipse cx="164" cy="100" rx="5" ry="3" transform="rotate(40 164 100)"/>
        <ellipse cx="170" cy="134" rx="5" ry="3"/><ellipse cx="74" cy="138" rx="5" ry="3" transform="rotate(-30 74 138)"/>
        <ellipse cx="140" cy="156" rx="5" ry="3" transform="rotate(20 140 156)"/><ellipse cx="102" cy="158" rx="5" ry="3"/>
        <ellipse cx="118" cy="96" rx="4" ry="2.5"/><ellipse cx="150" cy="120" rx="4" ry="2.5"/><ellipse cx="90" cy="124" rx="4" ry="2.5"/>
      </g>
      <ellipse cx="120" cy="130" rx="82" ry="62" fill="none" {SW}/>
    '''),
    'snack-sandwich': ('snacks', f'''
      <path d="M44 148 H196 Q206 148 206 158 V170 Q206 180 196 180 H44 Q34 180 34 170 V158 Q34 148 44 148 Z" fill="#E9B872" {SW}/>
      <path d="M38 150 Q50 136 64 146 Q78 132 92 144 Q106 130 120 144 Q134 130 148 144 Q162 132 176 146 Q190 136 202 150 Z" fill="#7CC04B" {SW}/>
      <rect x="42" y="124" width="156" height="18" rx="6" fill="#F4D03F" {SW}/>
      <path d="M50 124 Q66 104 88 120 M110 124 Q126 102 150 120 M160 124 Q174 108 190 122" fill="#E2443A" {SW}/>
      <path d="M40 120 Q40 64 120 62 Q200 64 200 120 Z" fill="#E9B872" {SW}/>
      <g fill="#FFF4DC"><ellipse cx="94" cy="84" rx="5" ry="3" transform="rotate(-20 94 84)"/><ellipse cx="124" cy="76" rx="5" ry="3"/><ellipse cx="152" cy="86" rx="5" ry="3" transform="rotate(25 152 86)"/><ellipse cx="110" cy="100" rx="4" ry="2.5"/><ellipse cx="140" cy="102" rx="4" ry="2.5"/></g>
    '''),
    # ---------------------------------------------------------------- Retail shop
    'retail-tote': ('retail', f'''
      <path d="M90 96 Q90 44 120 44 Q150 44 150 96" fill="none" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>
      <path d="M90 96 Q90 44 120 44 Q150 44 150 96" fill="none" stroke="#E8DCC4" stroke-width="6" stroke-linecap="round"/>
      <path d="M58 88 H182 L192 196 H48 Z" fill="#E8DCC4" {SW}/>
      <circle cx="120" cy="140" r="26" fill="#2E7D6B"/>
      <path d="M108 140 L118 150 L134 130" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    '''),
    'retail-tshirt': ('retail', f'''
      <path d="M92 44 Q120 64 148 44 L196 68 L180 110 L162 102 V196 H78 V102 L60 110 L44 68 Z" fill="#3D7BD9" {SW}/>
      <path d="M92 44 Q120 72 148 44" fill="none" {SW}/>
      <path d="M78 102 L68 76 M162 102 L172 76" fill="none" stroke="#2F62B0" stroke-width="4"/>
      <circle cx="120" cy="128" r="18" fill="#FFFFFF" opacity="0.9"/>
      <path d="M120 116 L124 125 L134 126 L126 132 L129 142 L120 136 L111 142 L114 132 L106 126 L116 125 Z" fill="#F4C542"/>
    '''),
    'retail-water-bottle': ('retail', f'''
      <rect x="102" y="24" width="36" height="24" rx="8" fill="#3B3B3B" {SW}/>
      <path d="M112 24 Q120 10 128 24" fill="none" {SW}/>
      <path d="M94 48 H146 Q160 58 160 76 V184 Q160 198 146 198 H94 Q80 198 80 184 V76 Q80 58 94 48 Z" fill="#2BA89A" {SW}/>
      <rect x="80" y="104" width="80" height="44" fill="#1E7F74"/>
      <path d="M80 104 H160 M80 148 H160" stroke="{INK}" stroke-width="5"/>
      <path d="M96 70 V92 M96 160 V182" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity="0.6"/>
    '''),
    'retail-notebook': ('retail', f'''
      <rect x="64" y="40" width="120" height="158" rx="8" fill="#F28C38" {SW}/>
      <rect x="64" y="40" width="22" height="158" fill="#D9701E"/>
      <rect x="64" y="40" width="120" height="158" rx="8" fill="none" {SW}/>
      <rect x="104" y="72" width="62" height="34" rx="4" fill="#FFF4E0" {SW}/>
      <path d="M114 84 H156 M114 94 H144" stroke="#C9B6A8" stroke-width="4" stroke-linecap="round"/>
      <g fill="none" stroke="{INK}" stroke-width="5">
        <path d="M56 58 Q50 64 66 66"/><path d="M56 82 Q50 88 66 90"/><path d="M56 106 Q50 112 66 114"/>
        <path d="M56 130 Q50 136 66 138"/><path d="M56 154 Q50 160 66 162"/><path d="M56 178 Q50 184 66 186"/>
      </g>
      <path d="M160 40 V84 L168 76 L176 84 V40" fill="#E04E4E" {SW}/>
    '''),
    'retail-pen': ('retail', f'''
      <g transform="rotate(40 120 120)">
        <rect x="104" y="26" width="32" height="150" rx="10" fill="#2F5FD0" {SW}/>
        <path d="M104 176 L136 176 L124 206 L116 206 Z" fill="#E9E2D6" {SW}/>
        <path d="M116 206 L120 216 L124 206" fill="{INK}" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>
        <rect x="98" y="18" width="44" height="30" rx="8" fill="#1E3F8F" {SW}/>
        <path d="M140 30 H150 V104" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>
        <path d="M114 70 V150" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.45"/>
      </g>
    '''),
    'retail-sunglasses': ('retail', f'''
      <path d="M40 104 Q20 96 22 80 M200 104 Q220 96 218 80" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/>
      <path d="M36 98 H108 Q110 152 74 154 Q40 154 36 98 Z" fill="#2B2F3A" {SW}/>
      <path d="M132 98 H204 Q200 154 166 154 Q130 152 132 98 Z" fill="#2B2F3A" {SW}/>
      <path d="M108 104 Q120 92 132 104" fill="none" {SW}/>
      <path d="M50 108 L66 124 M146 108 L162 124" stroke="#7FB6E8" stroke-width="6" stroke-linecap="round"/>
      <path d="M58 106 L70 118 M154 106 L166 118" stroke="#7FB6E8" stroke-width="4" stroke-linecap="round" opacity="0.6"/>
    '''),
    'retail-mug': ('retail', f'''
      <path d="M68 66 H164 V176 Q164 196 144 196 H88 Q68 196 68 176 Z" fill="#FFFFFF" {SW}/>
      <path d="M164 92 Q204 92 204 126 Q204 160 164 158" fill="none" stroke="{INK}" stroke-width="14" stroke-linecap="round"/>
      <path d="M164 92 Q204 92 204 126 Q204 160 164 158" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="116" cy="66" rx="48" ry="10" fill="#6B3A1F" {SW}/>
      <path d="M116 112 Q100 96 92 112 Q88 126 116 148 Q144 126 140 112 Q132 96 116 112 Z" fill="#E04E4E"/>
    '''),
    'retail-cap': ('retail', f'''
      <path d="M48 150 Q46 70 120 64 Q194 70 192 150 Z" fill="#C93C3C" {SW}/>
      <path d="M120 64 V150 M84 76 Q96 110 100 150 M156 76 Q144 110 140 150" fill="none" stroke="#A52E2E" stroke-width="4"/>
      <circle cx="120" cy="64" r="8" fill="#A52E2E" {SW}/>
      <path d="M44 150 H196 Q226 154 222 170 Q216 184 186 178 Q120 166 54 176 Q34 176 36 162 Q38 150 44 150 Z" fill="#A52E2E" {SW}/>
      <circle cx="146" cy="116" r="14" fill="#FFFFFF" opacity="0.9"/>
    '''),
}


def main() -> None:
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for product_id, (category, body) in ART.items():
        with open(os.path.join(out, f'{product_id}.svg'), 'w') as f:
            f.write(svg(category, body))
    print(len(ART))


if __name__ == '__main__':
    main()
