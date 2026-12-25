"""Makes linux/estedad-arabic.woff2 out of the Estedad that all versions of Kooshi use.

Estedad draws the dots of a letter as separate glyphs and then lifts them into place. WebKitGTK, the
web view on Linux, gets that lift wrong: the dots land inside the letter and whole words jump up. Here
each letter gets one glyph together with its dots, in the same place. Nothing else changes.

Usage: python3 linux/font.py   (needs fonttools, brotli and uharfbuzz)
"""
import io
from collections import Counter, defaultdict
from itertools import product

import uharfbuzz as hb
from fontTools.otlLib.builder import buildLigatureSubstSubtable, buildLookup
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.ttLib.tables.TupleVariation import TupleVariation

SOURCE = 'node_modules/@fontsource-variable/estedad/files/estedad-arabic-wght-normal.woff2'
TARGET = 'linux/estedad-arabic.woff2'
WEIGHTS = (400, 100, 900)
LETTERS = 'ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیءآأؤإئةۀيك'
VOWELS = '\u064b\u064c\u064d\u064e\u064f\u0650\u0651\u0652\u0654\u0670'


def shaper(font):
    """Shapes a text at a weight: [(glyph, x, y, advance)] from left to right."""
    data = io.BytesIO()
    font.flavor = None
    font.save(data)
    face = hb.Face(data.getvalue())
    fonts = {}
    for weight in WEIGHTS:
        fonts[weight] = hb.Font(face)
        fonts[weight].set_variations({'wght': weight})
    order = font.getGlyphOrder()

    def shape(text, weight=400):
        buffer = hb.Buffer()
        buffer.add_str(text)
        buffer.guess_segment_properties()
        hb.shape(fonts[weight], buffer)
        return [
            (order[i.codepoint], p.x_offset, p.y_offset, p.x_advance)
            for i, p in zip(buffer.glyph_infos, buffer.glyph_positions)
        ]

    return shape


def words():
    """Every letter among all others, and with every vowel sign."""
    for size in (1, 2, 3):
        for letters in product(LETTERS, repeat=size):
            yield ''.join(letters)
    signs = [*VOWELS, *('\u0651' + vowel for vowel in VOWELS)]
    for letter, vowel, before, after in product([*LETTERS, 'لا', 'لآ', 'لأ'], signs, ('', 'س'), ('', 'س')):
        yield before + letter + vowel + after


def clusters(shaped, marks):
    """Each letter with the marks on it: (letter, marks in the order of typing), places."""
    above = []
    for glyph, x, y, _ in shaped:
        if glyph in marks:
            above.append((glyph, x, y))
            continue
        if above:
            above.reverse()
            yield (glyph, *(m for m, _, _ in above)), tuple((mx - x, my - y) for _, mx, my in above)
        above = []


def find_places(shape, marks):
    seen = defaultdict(Counter)
    example = {}
    for word in words():
        for names, places in clusters(shape(word), marks):
            seen[names][places] += 1
            example.setdefault((names, places), word)
    result = {}
    for names, places in seen.items():
        # A few words move a dot by a hair. The usual place is good for all of them.
        usual = places.most_common(1)[0][0]
        word = example[names, usual]
        at = list(clusters(shape(word), marks))
        index = at.index((names, usual))
        result[names] = {w: list(clusters(shape(word, w), marks))[index][1] for w in WEIGHTS}
    return result


def add_glyph(font, names, places):
    base = names[0]
    glyf, hmtx, gvar = font['glyf'], font['hmtx'], font['gvar']
    name = '_'.join(names)
    glyph = Glyph()
    glyph.numberOfContours = -1
    glyph.components = []
    for part, (x, y) in zip(names, ((0, 0), *places[400])):
        component = GlyphComponent()
        component.glyphName, component.x, component.y, component.flags = part, x, y, 0x4
        glyph.components.append(component)
    glyf[name] = glyph
    glyph.recalcBounds(glyf)
    hmtx[name] = (hmtx[base][0], glyph.xMin)
    if 'vmtx' in font:
        font['vmtx'][name] = font['vmtx'][base]
    # What the glyph of the letter does with its own width goes for the new one too.
    phantoms = {tuple(v.axes['wght']): v.coordinates[-4:] for v in gvar.variations.get(base, [])}
    gvar.variations[name] = []
    for weight, axis in ((100, (-1.0, -1.0, 0.0)), (900, (0.0, 1.0, 1.0))):
        moves = [(0, 0)] + [
            (bx - ax, by - ay) for (ax, ay), (bx, by) in zip(places[400], places[weight])
        ]
        ends = [end or (0, 0) for end in phantoms.get(axis, [(0, 0)] * 4)]
        gvar.variations[name].append(TupleVariation({'wght': axis}, moves + ends))
    font['GDEF'].table.GlyphClassDef.classDefs[name] = 1
    return name


def keep_kerning(font, new):
    """The new glyphs keep the distance to their neighbours that the bare letters had."""
    order = font.getReverseGlyphMap(rebuild=True)

    def cover(coverage):
        coverage.glyphs += [n for n, base in new.items() if base in coverage.glyphs]
        coverage.glyphs.sort(key=order.__getitem__)

    def classify(classes):
        classes.classDefs.update(
            {n: classes.classDefs[base] for n, base in new.items() if base in classes.classDefs}
        )

    for lookup in font['GPOS'].table.LookupList.Lookup:
        for table in lookup.SubTable:
            table = getattr(table, 'ExtSubTable', table)
            if table.LookupType == 2 and table.Format == 2:
                cover(table.Coverage)
                classify(table.ClassDef1)
                classify(table.ClassDef2)
                # Letters with a tail do not move closer to پ and ی, whose dots are in the way.
                for name in new:
                    if new[name].startswith('uni066E.init') and name.endswith(
                        ('_threedotsdownbelowar', '_twodotshorizontalbelowar')
                    ):
                        table.ClassDef2.classDefs.pop(name, None)
            elif table.LookupType == 2:
                pairs = dict(zip(table.Coverage.glyphs, table.PairSet))
                for pair_set in table.PairSet:
                    of = {r.SecondGlyph: r for r in pair_set.PairValueRecord}
                    for name, base in new.items():
                        if base in of:
                            record = type(of[base])()
                            record.__dict__.update(of[base].__dict__)
                            record.SecondGlyph = name
                            pair_set.PairValueRecord.append(record)
                    pair_set.PairValueRecord.sort(key=lambda r: order[r.SecondGlyph])
                    pair_set.PairValueCount = len(pair_set.PairValueRecord)
                pairs.update({n: pairs[base] for n, base in new.items() if base in pairs})
                table.Coverage.glyphs = sorted(pairs, key=order.__getitem__)
                table.PairSet = [pairs[g] for g in table.Coverage.glyphs]
                table.PairSetCount = len(table.PairSet)
            elif table.LookupType == 8 and table.Format == 3:
                for part in ('BacktrackCoverage', 'InputCoverage', 'LookAheadCoverage'):
                    for coverage in getattr(table, part):
                        cover(coverage)
            elif table.LookupType == 1 and table.Format == 1:
                cover(table.Coverage)


def join(font, places):
    # Without these, widths come from the glyphs themselves, the new ones included.
    for table in ('HVAR', 'VVAR'):
        del font[table]
    names = {parts: add_glyph(font, parts, at) for parts, at in places.items()}
    keep_kerning(font, {name: parts[0] for parts, name in names.items()})
    gsub = font['GSUB'].table
    lookup = buildLookup([buildLigatureSubstSubtable(names)])
    gsub.LookupList.Lookup.append(lookup)
    gsub.LookupList.LookupCount += 1
    for record in gsub.FeatureList.FeatureRecord:
        if record.FeatureTag == 'rlig':
            record.Feature.LookupListIndex.append(gsub.LookupList.LookupCount - 1)
            record.Feature.LookupCount += 1


def drawn(shaped, parts):
    """Where every piece lands, whichever way it was put together."""
    pen, result = 0, []
    for glyph, x, y, advance in shaped:
        for part, (dx, dy) in parts.get(glyph, [(glyph, (0, 0))]):
            result.append((part, pen + x + dx, y + dy))
        pen += advance
    return sorted(result), pen


def main():
    font = TTFont(SOURCE)
    marks = {g for g, kind in font['GDEF'].table.GlyphClassDef.classDefs.items() if kind == 3}
    before = shaper(font)
    places = find_places(before, marks)
    join(font, places)
    after = shaper(font)

    parts = {
        weight: {'_'.join(names): list(zip(names, ((0, 0), *at[weight]))) for names, at in places.items()}
        for weight in WEIGHTS
    }
    result, farthest = Counter(), (0,)
    for word, weight in product(words(), WEIGHTS):
        shaped = after(word, weight)
        result['still lifted'] += any(y for _, _, y, _ in shaped)
        (old, old_width), (new, new_width) = drawn(before(word, weight), {}), drawn(shaped, parts[weight])
        if [glyph for glyph, _, _ in old] != [glyph for glyph, _, _ in new]:
            raise SystemExit(f'{word} is made of other pieces: {old} {new}')
        moved = max(
            abs(old_width - new_width),
            *(max(abs(p[1] - q[1]), abs(p[2] - q[2])) for p, q in zip(old, new)),
        )
        result['words'] += 1
        result['moved over 10 thousandths'] += moved > 10
        farthest = max(farthest, (moved, word, weight))
    print(len(places), 'new glyphs', dict(result), 'farthest:', farthest)
    font.flavor = 'woff2'
    font.save(TARGET)


if __name__ == '__main__':
    main()
