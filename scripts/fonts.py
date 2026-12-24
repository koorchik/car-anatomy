"""The site's fonts, cut to what its text uses: writes src/shell/fonts/*.woff2 and src/shell/fonts.css.

    python3 scripts/fonts.py        (needs: pip install fonttools brotli, and npm ci for the source files)

The source is Fira Sans as @fontsource ships it: a Latin file of a weight is 24 kB and a Cyrillic one 11, a third of it
small capitals of digits, fractions, accents and hinting that no page shows. The files written here hold the characters
of the site's own text and the whole Ukrainian and basic Latin alphabets, with the kerning, the tabular figures and the
unmarked Cyrillic forms, which in Fira Sans are the Ukrainian ones. A character outside them comes from the source file,
as before, so nothing is lost; tests/fonts.test.ts asks for this script when the site's text has grown one of those.

Only the browsers that hint TrueType (Windows) see the hinting gone, as thinner stems of small type on a coarse screen.
"""

import glob
import os
import re
import subprocess
import sys
import tempfile

from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'shell', 'fonts')
CSS = os.path.join(ROOT, 'src', 'shell', 'fonts.css')
FAMILIES = [('Fira Sans', 'fira-sans', [400, 500, 600]), ('Fira Sans Extra Condensed', 'fira-sans-extra-condensed', [600, 700, 800])]
FEATURES = 'kern,mark,mkmk,ccmp,calt,liga,locl,tnum,pnum'

# Held whatever the text says today: the alphabets, the digits and the punctuation of the two languages.
ALWAYS = {
    'latin': [*range(0x20, 0x7F), 0xA0, 0xAB, 0xB0, 0xB1, 0xB2, 0xB3, 0xB7, 0xBB, 0xD7, 0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x201E, 0x2026, 0x2212],
    'cyrillic': [*range(0x410, 0x450), 0x404, 0x406, 0x407, 0x454, 0x456, 0x457, 0x490, 0x491, 0x301, 0x2116],
    'latin-ext': [],
    'greek': [],
}
# The subsets whose other characters still come from the source file. The rest of the alphabets no page has written yet.
WHOLE = ['latin', 'latin-ext']


# What stands in until a font has come: a font of the visitor's system at the size that gives the same line lengths, with
# Fira's own ascent and descent, so that the swap moves nothing. The shares are the mean width of a Ukrainian paragraph
# (of the headings, for the condensed family) in Fira against Arial, which Roboto and Liberation Sans match within 2 %.
FALLBACKS = [
    ('Fira Sans Fallback', '400', ['Arial', 'ArialMT', 'Roboto', 'Liberation Sans'], 1.02),
    ('Fira Sans Fallback', '600', ['Arial Bold', 'Arial-BoldMT', 'Roboto Bold', 'Roboto-Bold', 'Liberation Sans Bold'], 0.95),
    ('Fira Sans Extra Condensed Fallback', '600 800', ['Arial Bold', 'Arial-BoldMT', 'Roboto Bold', 'Roboto-Bold', 'Liberation Sans Bold'], 0.8),
]
ASCENT, DESCENT = 0.935, 0.265


def used():
    """Every character of the sources that is not in a comment, and of index.html."""
    out = set()
    for path in glob.glob(os.path.join(ROOT, 'src', '**', '*.ts'), recursive=True) + [os.path.join(ROOT, 'index.html')]:
        text = open(path, encoding='utf8').read()
        text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
        out.update(ord(c) for line in text.split('\n') if not line.lstrip().startswith('//') for c in line)
    return {c for c in out if c >= 0x20}


def ranges(codes):
    out = []
    for c in sorted(codes):
        if out and out[-1][1] == c - 1:
            out[-1][1] = c
        else:
            out.append([c, c])
    return ','.join(f'U+{a:04X}' if a == b else f'U+{a:04X}-{b:04X}' for a, b in out)


def source_range(package, subset):
    css = open(os.path.join(ROOT, 'node_modules', '@fontsource', package, '400.css'), encoding='utf8').read()
    text = re.search(rf'/\* {package}-{subset}-400-normal \*/.*?unicode-range: ([^;]+);', css, re.S).group(1)
    codes = set()
    for part in text.split(','):
        a, _, b = part.strip()[2:].partition('-')
        codes.update(range(int(a, 16), int(b or a, 16) + 1))
    return codes


def main():
    os.makedirs(OUT, exist_ok=True)
    for old in glob.glob(os.path.join(OUT, '*.woff2')):
        os.remove(old)
    text = used()
    faces, total = [], 0
    for family, package, weights in FAMILIES:
        for weight in weights:
            for subset, always in ALWAYS.items():
                name = f'{package}-{subset}-{weight}-normal.woff2'
                source = os.path.join(ROOT, 'node_modules', '@fontsource', package, 'files', name)
                has = set(TTFont(source).getBestCmap())
                own = source_range(package, subset)
                core = {c for c in has & own if c in always or c in text}
                if core:
                    file = f'{package}-{subset}-{weight}.woff2'
                    with tempfile.NamedTemporaryFile('w', suffix='.txt') as codes:
                        codes.write('\n'.join(f'{c:04X}' for c in sorted(core)))
                        codes.flush()
                        subprocess.run([sys.executable, '-m', 'fontTools.subset', source, f'--unicodes-file={codes.name}', f'--layout-features={FEATURES}', '--no-hinting', '--flavor=woff2', f'--output-file={os.path.join(OUT, file)}'], check=True)
                    size = os.path.getsize(os.path.join(OUT, file))
                    total += size
                    print(f'{file:52}{size / 1000:6.1f} kB of {os.path.getsize(source) / 1000:.1f}, {len(core)} characters')
                    faces.append((family, weight, f'./fonts/{file}', ranges(core)))
                if subset in WHOLE:
                    # A character the source does not have itself is not asked of it either: the next font has it.
                    faces.append((family, weight, f'@fontsource/{package}/files/{name}', ranges(own - core - (text - has))))
    lines = ['/* Written by scripts/fonts.py, which says what is in the files: do not edit. */', '']
    for family, weight, url, codes in faces:
        lines.append(f"@font-face {{\n  font-family: '{family}';\n  font-weight: {weight};\n  font-display: swap;\n  src: url('{url}') format('woff2');\n  unicode-range: {codes};\n}}\n")
    # Only for the letters: an arrow or a root, which Fira does not have either, stays the system's own.
    letters = ranges({*ALWAYS['latin'], *ALWAYS['cyrillic']})
    for family, weight, names, share in FALLBACKS:
        local = ', '.join(f"local('{n}')" for n in names)
        lines.append(f"@font-face {{\n  font-family: '{family}';\n  font-weight: {weight};\n  src: {local};\n  size-adjust: {share * 100:.0f}%;\n  ascent-override: {ASCENT / share * 100:.1f}%;\n  descent-override: {DESCENT / share * 100:.1f}%;\n  line-gap-override: 0%;\n  unicode-range: {letters};\n}}\n")
    open(CSS, 'w', encoding='utf8').write('\n'.join(lines))
    print(f'{total / 1000:.1f} kB in all')


main()
