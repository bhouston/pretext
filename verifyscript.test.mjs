// Properties of the public functions, checked with the generated inputs of @verifyscript/core.
// Run with: bun test ./verifyscript.test.mjs
import { afterAll, beforeAll, expect, test } from 'bun:test'
import { findCounterexample } from '@verifyscript/core'
import {
  clearCache, layout, layoutNextLine, layoutWithLines, materializeLineRange, measureLineStats, measureNaturalWidth, prepare, prepareWithSegments, walkLineRanges,
} from './src/layout.ts'
import { layoutNextRichInlineLineRange, materializeRichInlineLineRange, measureRichInlineStats, prepareRichInline, walkRichInlineLineRanges } from './src/rich-inline.ts'

// The size of the fonts below in CSS px. Emoji are 25% wider in this Canvas than on its page, as
// Chrome and Firefox on macOS measure small ones.
const sizeOf = (font) => {
  const [, size, , divisor = 1] = /([\d.]+)(px|PX)(?: \/ (\d+)\))?/.exec(font)
  return size / divisor
}
const charWidth = (ch) =>
  /[\u200b\u00ad]|\p{M}/u.test(ch) ? 0 : ch === '\u{1F600}' ? 1.25 : ' \t\n'.includes(ch) ? 0.25 : ch >= '\u2e80' ? 1 : 'ilj.,'.includes(ch) ? 0.1875 : 'mWM'.includes(ch) ? 0.8125 : 0.5
class Canvas {
  getContext() {
    return {
      font: '10px Test', lang: '', letterSpacing: '0px',
      measureText(text) {
        const width = [...text].reduce((sum, ch) => sum + charWidth(ch), 0) * sizeOf(this.font)
        return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width }
      },
    }
  }
}
const page = {
  body: { appendChild() {}, removeChild() {} }, head: {}, documentElement: { lang: 'en' },
  createElement: () => ({ style: { setProperty(name, value) { this[name] = value } }, getBoundingClientRect() { return { width: sizeOf(this.style.font) } } }),
}
const before = {}
beforeAll(() => {
  for (const [name, value] of Object.entries({ OffscreenCanvas: Canvas, document: page, getComputedStyle: (span) => ({ width: `${sizeOf(span.style.font)}px` }) })) {
    before[name] = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  }
  clearCache()
})
afterAll(() => {
  for (const name in before) {
    if (before[name]) Object.defineProperty(globalThis, name, before[name])
    else delete globalThis[name]
  }
  clearCache()
})

const FONT = '16px Test'
const pick = (integer, values) => values[integer(0, values.length - 1)]
const ORDINARY = ['a', 'b', 'i', 'M', ' ', ' ', '-', '.', ',', '1', '(', ')', "'", '/', '\u4e2d', '\u6587', '\u300c', '\u300d', '\u3002', '\ud55c']
const ANY = [...ORDINARY, '\t', '\n', '\u00ad', '\u200b', '\u00a0', '\u0301', '\u{1F600}']
const text = (integer, chars, max = 14) => Array.from({ length: integer(0, max) }, () => pick(integer, chars)).join('')
const plain = (chars) => (integer) => ({
  text: text(integer, chars), width: integer(0, 90), whiteSpace: pick(integer, ['normal', 'pre-wrap']), wordBreak: pick(integer, ['normal', 'keep-all']), letterSpacing: pick(integer, [0, 0, 1, 2.5]),
})
const rich = (integer) => ({
  items: Array.from({ length: integer(0, 5) }, () => (integer(0, 7) === 0 ? { width: integer(0, 20) } : { text: text(integer, ANY, 6), font: FONT, extraWidth: pick(integer, [0, 0, 4]), break: pick(integer, ['normal', 'normal', 'never']) })),
  width: integer(0, 90), whiteSpace: pick(integer, ['normal', 'pre-wrap']), wordBreak: pick(integer, ['normal', 'keep-all']),
})
const holds = (generate, property) => {
  for (let seed = 1; seed <= 3; seed++) expect(findCounterexample(generate, property, { numRuns: 1500, seed })?.input).toBeUndefined()
}
const prep = (x) => prepareWithSegments(x.text, FONT, x)
const count = (x) => layout(prepare(x.text, FONT, x), x.width, 20).lineCount
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

test('every way to lay out a text gives the same lines', () => {
  holds(plain(ANY), (x) => {
    const p = prep(x)
    const { lines, lineCount, height } = layoutWithLines(p, x.width, 20)
    const ranges = []
    walkLineRanges(p, x.width, (range) => ranges.push(materializeLineRange(p, range)))
    const streamed = []
    for (let line = layoutNextLine(p, x.width); line !== null; line = layoutNextLine(p, x.width, line.end)) streamed.push(line)
    const stats = measureLineStats(p, x.width)
    return lineCount === lines.length && height === lineCount * 20 && count(x) === lineCount && stats.lineCount === lineCount
      && stats.maxLineWidth === Math.max(0, ...lines.map((line) => line.width)) && same(ranges, lines) && same(streamed, lines)
  })
})

test('a wider box never needs more lines', () => {
  holds(plain(ANY), (x) => count({ ...x, width: x.width + 5 }) <= count(x))
})

test('a box as wide as the widest line, rounded up, keeps the line count', () => {
  holds(plain(ORDINARY), (x) => {
    const { lineCount, maxLineWidth } = measureLineStats(prep(x), x.width)
    return count({ ...x, width: Math.min(x.width, Math.ceil(maxLineWidth)) }) === lineCount
  })
})

test('the natural width needs no more lines than the hard breaks', () => {
  holds(plain(ORDINARY), (x) => count({ ...x, width: measureNaturalWidth(prep(x)) }) === count({ ...x, width: Infinity }))
})

test('paragraphs prepared apart have as many lines as the whole pre-wrap text', () => {
  holds(plain([...ORDINARY, '\t', '\n']), (x) => {
    const pre = { ...x, whiteSpace: 'pre-wrap' }
    return x.text.split(/(?<=\n)/).reduce((n, paragraph) => n + count({ ...pre, text: paragraph }), 0) === count(pre)
  })
})

test('every way to lay out rich items gives the same lines, whose fragments add up to their width', () => {
  holds(rich, (x) => {
    const p = prepareRichInline(x.items, x)
    const lines = []
    const walked = walkRichInlineLineRanges(p, x.width, (line) => lines.push(line))
    const streamed = []
    for (let line = layoutNextRichInlineLineRange(p, x.width); line !== null; line = layoutNextRichInlineLineRange(p, x.width, line.end)) streamed.push(line)
    const stats = measureRichInlineStats(p, x.width)
    return walked === lines.length && stats.lineCount === walked && same(streamed, lines)
      && Math.abs(stats.maxLineWidth - Math.max(0, ...lines.map((line) => line.width))) < 1e-6
      && lines.every((line) => Math.abs(line.fragments.reduce((sum, f) => sum + f.gapBefore + f.occupiedWidth, 0) - line.width) < 1e-6)
      && lines.every((line) => materializeRichInlineLineRange(p, line).fragments.length === line.fragments.length)
  })
})

const sized = (integer) => ({ size: integer(8, 40), text: pick(integer, ['a', '\u{1F600}', 'a \u{1F600}']) })
const widthOnPage = (x) => [...x.text].reduce((sum, ch) => sum + (ch === '\u{1F600}' ? 1 : charWidth(ch)), 0) * x.size

test('text in a px font is as wide as on the page, emoji included', () => {
  holds(sized, (x) => measureNaturalWidth(prepare(x.text, `${x.size}px Test`)) === widthOnPage(x))
})

// A finding: the property above fails for a size in px that CSS allows to be written another way.
test('emoji keep their Canvas width where the font size is calc() or its unit is uppercase', () => {
  for (const fontOf of [(size) => `${size}PX Test`, (size) => `calc(${size * 2}px / 2) Test`]) {
    const found = findCounterexample(sized, (x) => measureNaturalWidth(prepare(x.text, fontOf(x.size))) === widthOnPage(x), { numRuns: 1500, seed: 1 })
    expect(found?.input.text).toContain('\u{1F600}')
    if (process.env.SHOW) console.log(fontOf(found.input.size), found.input.text, measureNaturalWidth(prepare(found.input.text, fontOf(found.input.size))), 'expected', widthOnPage(found.input))
  }
})
