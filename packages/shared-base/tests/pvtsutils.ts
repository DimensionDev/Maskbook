import { describe, expect, it } from 'vitest'
import { quantityToHex, toBigInt, toHex } from '../src/helpers/pvtsutils.js'

describe('pvtsutils numeric conversions', () => {
    it('parses valid integers in toBigInt', () => {
        expect(toBigInt(0)).toBe(0n)
        expect(toBigInt(42)).toBe(42n)
        expect(toBigInt(-7)).toBe(-7n)
        expect(toBigInt(123n)).toBe(123n)
        expect(toBigInt(true)).toBe(1n)
        expect(toBigInt(false)).toBe(0n)
        expect(toBigInt('0')).toBe(0n)
        expect(toBigInt('1000000000000000000000')).toBe(1_000_000_000_000_000_000_000n)
        expect(toBigInt('0x0')).toBe(0n)
        expect(toBigInt('0x89')).toBe(137n)
        expect(toBigInt('0XFF')).toBe(255n)
        expect(toBigInt(new Uint8Array([0x01, 0x00]))).toBe(256n)
    })

    it.each(['0.1', '1.5', '0.0000001', '1e+21', '1e-7', '-1', '-0x1', '+1', ' 1 ', '', '0x', 'NaN', 'abc', '123abc'])(
        'rejects non-integer string %j in toBigInt instead of UTF-8 encoding',
        (value) => {
            expect(() => toBigInt(value)).toThrow(RangeError)
        },
    )

    it.each([0.1, 1.5, 1e21, NaN, Infinity, -Infinity])('rejects unsafe/non-integer number %s in toBigInt', (value) => {
        expect(() => toBigInt(value)).toThrow(RangeError)
    })

    it('encodes unsigned integer quantities with quantityToHex and rejects invalid inputs', () => {
        expect(quantityToHex(0)).toBe('0x0')
        expect(quantityToHex(137)).toBe('0x89')
        expect(quantityToHex('1000000000000000000000')).toBe('0x3635c9adc5dea00000')
        expect(quantityToHex('0x00ff')).toBe('0xff')
        expect(quantityToHex(10n)).toBe('0xa')

        expect(() => quantityToHex('0.1')).toThrow(RangeError)
        expect(() => quantityToHex('1.5')).toThrow(RangeError)
        expect(() => quantityToHex('1e+21')).toThrow(RangeError)
        expect(() => quantityToHex('')).toThrow(RangeError)
        expect(() => quantityToHex(-1)).toThrow(RangeError)
        expect(() => quantityToHex(-1n)).toThrow(RangeError)
        expect(() => quantityToHex(1.5)).toThrow(RangeError)
    })

    it('keeps toHex supporting UTF-8 text and hex/decimal strings', () => {
        expect(toHex('hello')).toBe('0x68656c6c6f')
        expect(toHex('0x89')).toBe('0x89')
        expect(toHex('137')).toBe('0x89')
        expect(toHex(137)).toBe('0x89')
    })
})
