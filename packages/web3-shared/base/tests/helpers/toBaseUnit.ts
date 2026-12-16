import { describe, expect, it } from 'vitest'
import { BigNumber } from 'bignumber.js'
import { toBaseUnit } from '../../src/helpers/number.js'

describe('toBaseUnit', () => {
    it('shifts decimal amounts and truncates fractional tails toward zero', () => {
        expect(toBaseUnit('0.0000001', 6)).toBe('0')
        expect(toBaseUnit('0.0000015', 6)).toBe('1')
        expect(toBaseUnit('1.9999999', 6)).toBe('1999999')
        expect(toBaseUnit('1e-7', 6)).toBe('0')
        expect(toBaseUnit('0.001', 2)).toBe('0')
        expect(toBaseUnit('1000', 18)).toBe('1000000000000000000000')
        expect(toBaseUnit(new BigNumber('1000'), 18)).toBe('1000000000000000000000')
        expect(toBaseUnit('12.9', 0)).toBe('12')
    })

    it('returns 0 for empty, negative, or non-finite values', () => {
        expect(toBaseUnit('', 6)).toBe('0')
        expect(toBaseUnit('0.', 6)).toBe('0')
        expect(toBaseUnit('-1', 6)).toBe('0')
        expect(toBaseUnit('NaN', 6)).toBe('0')
        expect(toBaseUnit('Infinity', 6)).toBe('0')
    })
})
