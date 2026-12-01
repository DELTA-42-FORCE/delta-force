import { describe, expect, it } from 'vitest'

import { civilDaysBetween, civilLeaf, greetingFor, initialsOf } from './format'

describe('initialsOf', () => {
  it('usa a primeira e a última palavra, sem "de", "da" e "dos"', () => {
    expect(initialsOf('Maria Aparecida Souza')).toBe('MS')
    expect(initialsOf('Carlos Henrique Prado de Albuquerque')).toBe('CA')
    expect(initialsOf('  rosana  ')).toBe('R')
    expect(initialsOf('')).toBe('?')
  })
})

describe('civilLeaf', () => {
  it('separa o dia e o mês curto de uma data civil', () => {
    expect(civilLeaf('2026-12-05')).toEqual({ day: '5', month: 'dez' })
  })
})

describe('civilDaysBetween', () => {
  it('conta dias inteiros entre datas civis', () => {
    expect(civilDaysBetween('2026-11-15', '2026-12-01')).toBe(16)
  })
})

describe('greetingFor', () => {
  it('cumprimenta pela hora do dia', () => {
    expect(greetingFor(new Date(2026, 11, 1, 9))).toBe('Bom dia')
    expect(greetingFor(new Date(2026, 11, 1, 14))).toBe('Boa tarde')
    expect(greetingFor(new Date(2026, 11, 1, 20))).toBe('Boa noite')
  })
})
