import { expect, it, afterEach, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { moves } from '../src/Dashboard'
import { explain } from '../src/api'
import { Field, Pager } from '../src/ui'
import { language, t } from '../src/i18n'
afterEach(cleanup)
it('never offers self-confirmation to a donor', () => {
  expect(moves('delivered', false)).not.toContain('confirmed')
  expect(moves('delivered', true)).toContain('confirmed')
  expect(moves('confirmed', true)).toEqual([])
  expect(moves('disputed', false)).toEqual([])
})
it('hides unrecognized server details', () => {
  expect(explain(Error('secret SQL detail'))).not.toContain('secret')
  expect(explain(Error('CAPACITY'))).toMatch(/available/)
})
it('bounds the quantity field', () => {
  render(<Field name="qty" type="number" min={1} max={3} label="Quantity" />)
  const input = screen.getByLabelText('Quantity') as HTMLInputElement
  for (const [value, valid] of [
    ['0', false],
    ['1', true],
    ['3', true],
    ['3.1', false],
    ['4', false],
  ]) {
    fireEvent.change(input, { target: { value } })
    expect(input.checkValidity()).toBe(valid)
  }
})
it('paginates using the extra row', () => {
  const set = vi.fn()
  render(<Pager page={0} count={13} set={set} />)
  fireEvent.click(screen.getByText('Next'))
  expect(set).toHaveBeenCalledWith(1)
  fireEvent.click(screen.getByText('Previous'))
  expect(set).toHaveBeenCalledTimes(1)
})
it('localizes discovery', () => {
  language('si')
  expect(t('Search')).toBe('සොයන්න')
  language('ta')
  expect(t('Search')).toBe('தேடுக')
  language('en')
})
