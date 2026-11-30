#!/usr/bin/env python3
"""Convert the looping slide, exported from Keynote as a .keyx file, into looping-problems.svg.

A .keyx file is a zip archive with main.json: Apple's "content-language" description of every slide, with each object's
position, size, fill, stroke and text. The export holds one slide per build state (looping-build-0 to -3), and each
state only adds objects to the one before it. This script draws the objects of the last state, in their order, and
puts the objects that each later state adds into one <g class="step">, so that the deck (bloggie/lib/slides.js)
reveals them one click at a time. A group is drawn after the objects of the states before it.

The title textbox (above TITLE_BOTTOM) is left out, since the slide's heading in slides.mdx shows the title, and the
view box is cropped to the remaining objects. Colors that have a site token (text, surface, the state role) use it,
and the label colors use the --lp-* tokens of LoopingProblems.astro, so that the figure follows light and dark mode.

Handles only the object kinds this export uses: rectangles, Bezier paths, line strokes and one-line textboxes.
Run it again after a new export:

    python3 src/figures/looping-problems/keyx2svg.py [path/to/slide.keyx]
"""
import html
import json
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parents[1] / 'pages/posts/cram/media/looping-problems-slide (1).keyx'
OUT = HERE / 'looping-problems.svg'
TITLE_BOTTOM = 200  # a textbox that ends above this y (in Keynote pixels) is the slide title
PAD = 12  # margin around the cropped view box, in Keynote pixels

# Keynote color -> CSS value. Colors not listed here keep their hex value (the mid greys of the block and grid lines).
COLORS = {
    '#14181d': 'var(--text-primary)',
    '#6b7480': 'var(--text-secondary)',
    '#ffffff': 'var(--surface-1)',
    '#2563eb': 'var(--role-state)',  # the digits the model fills in: the state
    '#cc2318': 'var(--lp-red)',
    '#6a35d4': 'var(--lp-violet)',
    '#b8167a': 'var(--lp-magenta)',
}


def color(fill):
    if not isinstance(fill, dict):
        return 'none'
    rgba = fill['color']['rgba'] if 'color' in fill else fill['rgba']
    hex_ = '#%02x%02x%02x' % tuple(round(rgba[c] * 255) for c in ('red', 'green', 'blue'))
    value = COLORS.get(hex_, hex_)
    return value if rgba['alpha'] == 1 else f'color-mix(in srgb, {value} {rgba["alpha"] * 100:g}%, transparent)'


def box(geometry):
    p, s = geometry['position'], geometry['size']
    return p['x'], p['y'], s['width'], s['height']


def draw(obj):
    """One canvas object as SVG elements, with its bounding box."""
    if 'shape' in obj:
        shape = obj['shape']
        x, y, w, h = box(shape['geometry'])
        style = f'fill:{color(shape.get("fill"))}'
        stroke = shape.get('stroke')
        if isinstance(stroke, dict) and 'line' in stroke:
            style += f';stroke:{color(stroke["line"])};stroke-width:{stroke["line"]["width"]:g}'
        if 'path' in shape:
            return [f'<path transform="translate({x:g} {y:g})" d="{shape["path"]["bezier"]["path"]}" style="{style}"/>'], (x, y, w, h)
        return [f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" style="{style}"/>'], (x, y, w, h)
    textbox = obj['textbox']
    x, y, w, h = box(textbox['geometry'])
    elements = []
    for paragraph in textbox['text']['paragraphs']:
        anchor = {'center': 'middle', 'right': 'end'}.get(paragraph.get('style', {}).get('alignment'), 'start')
        tx = {'middle': x + w / 2, 'end': x + w}.get(anchor, x)
        for part in paragraph['contents']:
            run = part['run']
            s = run.get('style', {})
            style = f'fill:{color(s.get("character_fill"))};font-size:{s.get("font_size", 24):g}px;font-weight:{700 if s.get("bold") else 400}'
            elements.append(f'<text x="{tx:g}" y="{y + h / 2:g}" text-anchor="{anchor}" dominant-baseline="central" style="{style}">{html.escape(run["string"])}</text>')
    return elements, (x, y, w, h)


def main():
    source = Path(sys.argv[1]) if len(sys.argv) > 1 else SOURCE
    with zipfile.ZipFile(source) as archive:
        deck = json.loads(archive.read('main.json'))
    states = deck['slides']
    key = lambda item: json.dumps(item['object'], sort_keys=True)
    first = {}  # object -> the first build state that shows it
    for i, state in enumerate(states):
        for item in state['contents']:
            first.setdefault(key(item), i)
    steps = [[] for _ in states]
    left, top, right, bottom = float('inf'), float('inf'), float('-inf'), float('-inf')
    for item in states[-1]['contents']:
        obj = item['object']
        if 'textbox' in obj:
            x, y, w, h = box(obj['textbox']['geometry'])
            if y + h < TITLE_BOTTOM:
                continue
        elements, (x, y, w, h) = draw(obj)
        steps[first[key(item)]] += elements
        left, top, right, bottom = min(left, x), min(top, y), max(right, x + w), max(bottom, y + h)
    left, top, right, bottom = left - PAD, top - PAD, right + PAD, bottom + PAD
    lines = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{left:g} {top:g} {right - left:g} {bottom - top:g}" role="img" aria-label="A looped model: a Sudoku puzzle goes through one block of weights, which runs again and again on its own output, to the solved board. Its problems: slow to train, as gradients go back through 16 or more loops; oversized, with millions of weights; and unstable.">',
             f'<!-- Generated by keyx2svg.py from {source.name}; edit the Keynote slide and run the script again. -->']
    lines += steps[0]
    for elements in steps[1:]:
        lines += ['<g class="step">', *elements, '</g>']
    lines.append('</svg>')
    OUT.write_text('\n'.join(lines) + '\n')
    print(f'{OUT}: {sum(map(len, steps))} elements, {len(steps) - 1} build steps, view box {right - left:g}x{bottom - top:g}')


if __name__ == '__main__':
    main()
