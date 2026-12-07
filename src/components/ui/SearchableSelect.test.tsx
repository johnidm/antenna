// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchableSelect, type SearchableSelectOption } from '@/components/ui/SearchableSelect'

const sampleOptions: SearchableSelectOption[] = [
  { value: 'Argentina', label: 'Argentina', keywords: 'AR' },
  { value: 'Australia', label: 'Australia', keywords: 'AU' },
  { value: 'Belgium', label: 'Belgium', keywords: 'BE' },
  { value: 'Brazil', label: 'Brazil', keywords: 'BR' },
  { value: 'Canada', label: 'Canada', keywords: 'CA' },
  { value: 'France', label: 'France', keywords: 'FR' },
  { value: 'Réunion', label: 'Réunion', keywords: 'RE' },
]

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('SearchableSelect', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  it('caps the visible listbox height to 5 items by default and filters all options via search', () => {
    const onChange = vi.fn()

    act(() => {
      root.render(
        <SearchableSelect
          name="country"
          value=""
          options={sampleOptions}
          onChange={onChange}
          placeholder="Select a country"
          searchPlaceholder="Search countries..."
        />,
      )
    })

    const trigger = container.querySelector('button[role="combobox"]') as HTMLButtonElement
    expect(trigger.textContent).toContain('Select a country')
    expect(trigger.getAttribute('aria-expanded')).toBe('false')

    act(() => {
      trigger.click()
    })

    const listbox = container.querySelector('[role="listbox"]') as HTMLDivElement
    expect(listbox).not.toBeNull()
    expect(listbox.style.maxHeight).toBe('12.5rem')
    expect(listbox.querySelectorAll('[role="option"]')).toHaveLength(sampleOptions.length)

    const searchInput = container.querySelector(
      'input[placeholder="Search countries..."]',
    ) as HTMLInputElement
    expect(searchInput).not.toBeNull()

    // Diacritic-insensitive search across all options (item beyond first 5)
    act(() => {
      setInputValue(searchInput, 'reunion')
    })

    const matchingOptions = listbox.querySelectorAll('[role="option"]')
    expect(matchingOptions).toHaveLength(1)
    expect(matchingOptions[0]?.textContent).toContain('Réunion')

    // Keyword search (country code)
    act(() => {
      setInputValue(searchInput, 'FR')
    })
    expect(listbox.querySelectorAll('[role="option"]')).toHaveLength(1)
    expect(listbox.querySelector('[role="option"]')?.textContent).toContain('France')

    // Click option selects and closes dropdown
    const optionButton = listbox.querySelector('[role="option"]') as HTMLButtonElement
    act(() => {
      optionButton.click()
    })
    expect(onChange).toHaveBeenCalledWith('France')
    expect(container.querySelector('[role="listbox"]')).toBeNull()
  })

  it('supports keyboard navigation, custom values, and captures Escape without bubbling to window', () => {
    const onChange = vi.fn()
    const windowEscapeListener = vi.fn((event: KeyboardEvent) => {
      if (event.key === 'Escape') return
    })
    window.addEventListener('keydown', windowEscapeListener)

    act(() => {
      root.render(
        <SearchableSelect
          value=""
          options={sampleOptions}
          onChange={onChange}
          allowCustomValue
          searchPlaceholder="Search..."
        />,
      )
    })

    const trigger = container.querySelector('button[role="combobox"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })

    // Pressing Escape closes dropdown and stops propagation before bubble listeners
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="listbox"]')).toBeNull()
    expect(windowEscapeListener).not.toHaveBeenCalled()

    // Reopen and select a custom value with Enter
    act(() => {
      trigger.click()
    })
    const searchInput = container.querySelector(
      'input[placeholder="Search..."]',
    ) as HTMLInputElement
    act(() => {
      setInputValue(searchInput, 'Antarctica')
    })
    act(() => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })

    expect(onChange).toHaveBeenCalledWith('Antarctica')
    window.removeEventListener('keydown', windowEscapeListener)
  })

  it('closes when clicking outside and shows emptyMessage when no options match', () => {
    act(() => {
      root.render(
        <SearchableSelect
          value=""
          options={sampleOptions}
          onChange={vi.fn()}
          emptyMessage="No countries found"
          searchPlaceholder="Search..."
        />,
      )
    })

    const trigger = container.querySelector('button[role="combobox"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })

    const searchInput = container.querySelector(
      'input[placeholder="Search..."]',
    ) as HTMLInputElement
    act(() => {
      setInputValue(searchInput, 'zzzzz')
    })

    expect(container.textContent).toContain('No countries found')

    act(() => {
      document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    })
    expect(container.querySelector('[role="listbox"]')).toBeNull()
  })

  it('supports multi-select mode with search, custom tags, toggle selection, and tag removal', () => {
    const genreOptions: SearchableSelectOption[] = [
      { value: 'Jazz', label: 'Jazz', keywords: 'jazz' },
      { value: 'Rock', label: 'Rock', keywords: 'rock' },
      { value: 'Indie', label: 'Indie', keywords: 'indie' },
      { value: 'Electronic', label: 'Electronic', keywords: 'electronic' },
      { value: 'Classical', label: 'Classical', keywords: 'classical' },
      { value: 'Soul', label: 'Soul', keywords: 'soul' },
    ]

    let current: string[] = []
    const renderMulti = () => {
      act(() => {
        root.render(
          <SearchableSelect
            multiple
            name="genre"
            value={current}
            options={genreOptions}
            onChange={(next) => {
              current = next
              renderMulti()
            }}
            placeholder="Select genres"
            searchPlaceholder="Search genres..."
            allowCustomValue
          />,
        )
      })
    }

    renderMulti()

    const trigger = container.querySelector('button[role="combobox"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })

    const listbox = container.querySelector('[role="listbox"]') as HTMLDivElement
    expect(listbox.getAttribute('aria-multiselectable')).toBe('true')
    expect(listbox.style.maxHeight).toBe('12.5rem')

    // Select Jazz -> keeps dropdown open and renders Jazz tag
    const searchInput = container.querySelector(
      'input[placeholder="Search genres..."]',
    ) as HTMLInputElement
    act(() => {
      setInputValue(searchInput, 'jazz')
    })
    act(() => {
      ;(container.querySelector('[role="listbox"] [role="option"]') as HTMLButtonElement).click()
    })

    expect(current).toEqual(['Jazz'])
    expect(container.querySelector('[role="listbox"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Remove Jazz"]')).not.toBeNull()

    // Add a custom tag "MPB" with Enter -> renders as a separate tag
    act(() => {
      setInputValue(searchInput, 'MPB')
    })
    act(() => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    })

    expect(current).toEqual(['Jazz', 'MPB'])
    expect(container.querySelector('button[aria-label="Remove MPB"]')).not.toBeNull()
    expect((container.querySelector('input[name="genre"]') as HTMLInputElement).value).toBe(
      'Jazz, MPB',
    )

    // Remove Jazz via its tag remove button
    act(() => {
      ;(container.querySelector('button[aria-label="Remove Jazz"]') as HTMLButtonElement).click()
    })
    expect(current).toEqual(['MPB'])
    expect(container.querySelector('button[aria-label="Remove Jazz"]')).toBeNull()
  })
})
