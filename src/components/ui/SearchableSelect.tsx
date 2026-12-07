import { Check, ChevronDown, Plus, Search, X } from 'lucide-react'
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export type SearchableSelectOption = {
  value: string
  label: string
  keywords?: string
}

type SearchableSelectBaseProps = {
  id?: string
  name?: string
  options: readonly SearchableSelectOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  visibleItems?: number
  allowCustomValue?: boolean
  required?: boolean
  disabled?: boolean
  ariaLabel?: string
}

type SingleSearchableSelectProps = SearchableSelectBaseProps & {
  multiple?: false
  value: string
  onChange: (value: string) => void
}

type MultiSearchableSelectProps = SearchableSelectBaseProps & {
  multiple: true
  value: readonly string[]
  onChange: (value: string[]) => void
}

type SearchableSelectProps = SingleSearchableSelectProps | MultiSearchableSelectProps

const ITEM_HEIGHT_REM = 2.5

function normalizeForSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function SearchableSelect(props: SearchableSelectProps) {
  const {
    id,
    name,
    options,
    placeholder = 'Select an option',
    searchPlaceholder = 'Search...',
    emptyMessage = 'No matching options',
    visibleItems = 5,
    allowCustomValue = false,
    required = false,
    disabled = false,
    ariaLabel,
  } = props

  const isMultiple = props.multiple === true
  const listboxId = useId()
  const searchInputId = useId()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)

  const [isOpen, setIsOpen] = useState(false)
  const [openUpward, setOpenUpward] = useState(false)
  const [clampedMaxHeightPx, setClampedMaxHeightPx] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const optionByValue = useMemo(
    () => new Map(options.map((option) => [option.value, option])),
    [options],
  )

  const selectedValues = useMemo<readonly string[]>(() => {
    if (isMultiple) return props.value
    return props.value.trim() ? [props.value] : []
  }, [isMultiple, props.value])

  const selectedNormalizedSet = useMemo(
    () => new Set(selectedValues.map((val) => normalizeForSearch(val))),
    [selectedValues],
  )

  const filteredOptions = useMemo(() => {
    const query = normalizeForSearch(search)
    if (!query) return options

    const prefixMatches: SearchableSelectOption[] = []
    const substringMatches: SearchableSelectOption[] = []

    for (const option of options) {
      const normalizedLabel = normalizeForSearch(option.label)
      const normalizedValue = normalizeForSearch(option.value)
      const normalizedKeywords = option.keywords ? normalizeForSearch(option.keywords) : ''

      if (
        normalizedLabel.startsWith(query) ||
        normalizedValue.startsWith(query) ||
        normalizedKeywords === query
      ) {
        prefixMatches.push(option)
      } else if (
        normalizedLabel.includes(query) ||
        normalizedValue.includes(query) ||
        normalizedKeywords.includes(query)
      ) {
        substringMatches.push(option)
      }
    }

    return [...prefixMatches, ...substringMatches]
  }, [options, search])

  const trimmedSearch = search.trim()
  const normalizedSearch = normalizeForSearch(trimmedSearch)
  const canUseCustomValue =
    allowCustomValue &&
    trimmedSearch.length > 0 &&
    !options.some(
      (option) =>
        normalizeForSearch(option.label) === normalizedSearch ||
        normalizeForSearch(option.value) === normalizedSearch,
    ) &&
    (!isMultiple || !selectedNormalizedSet.has(normalizedSearch))

  const closeDropdown = (restoreFocus = false) => {
    setIsOpen(false)
    setSearch('')
    setHighlightedIndex(0)
    if (restoreFocus) {
      triggerRef.current?.focus()
    }
  }

  const handleSelectOption = (nextValue: string) => {
    if (props.multiple) {
      const normalizedNext = normalizeForSearch(nextValue)
      const alreadySelected = props.value.some((v) => normalizeForSearch(v) === normalizedNext)
      const nextValues = alreadySelected
        ? props.value.filter((v) => normalizeForSearch(v) !== normalizedNext)
        : [...props.value, nextValue]
      props.onChange(nextValues)
      setSearch('')
      setHighlightedIndex(0)
      searchInputRef.current?.focus()
      return
    }

    props.onChange(nextValue)
    closeDropdown(true)
  }

  const handleRemoveTag = (valueToRemove: string) => {
    if (!props.multiple || disabled) return
    props.onChange(props.value.filter((item) => item !== valueToRemove))
  }

  // Compute upward/downward placement and available height synchronously before paint so
  // the dropdown and its search input never clip inside scrollable modals on short viewports.
  useIsomorphicLayoutEffect(() => {
    if (!isOpen) {
      setClampedMaxHeightPx(null)
      return
    }

    const containerEl = containerRef.current
    if (containerEl && typeof window !== 'undefined') {
      const rect = containerEl.getBoundingClientRect()
      if (rect.height > 0) {
        let boundsTop = 0
        let boundsBottom = window.innerHeight

        let parent = containerEl.parentElement
        while (parent) {
          const overflowY = window.getComputedStyle(parent).overflowY
          if (overflowY === 'auto' || overflowY === 'scroll') {
            const parentRect = parent.getBoundingClientRect()
            boundsTop = Math.max(boundsTop, parentRect.top)
            boundsBottom = Math.min(boundsBottom, parentRect.bottom)
            break
          }
          parent = parent.parentElement
        }

        const defaultMaxListPx = Math.max(1, visibleItems) * 40
        const chromeHeightPx = 64
        const spaceBelow = Math.max(0, boundsBottom - rect.bottom - 8)
        const spaceAbove = Math.max(0, rect.top - boundsTop - 8)
        const shouldOpenUpward =
          spaceBelow < defaultMaxListPx + chromeHeightPx && spaceAbove > spaceBelow

        setOpenUpward(shouldOpenUpward)

        const availableSpace = shouldOpenUpward ? spaceAbove : spaceBelow
        const fittingListHeight = Math.floor(availableSpace - chromeHeightPx)
        setClampedMaxHeightPx(
          fittingListHeight < defaultMaxListPx ? Math.max(120, fittingListHeight) : null,
        )
      }
    }

    searchInputRef.current?.focus({ preventScroll: true })
  }, [isOpen, visibleItems])

  // Close on click/tap outside the component
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null
      if (target && containerRef.current?.contains(target)) return
      setIsOpen(false)
      setSearch('')
      setHighlightedIndex(0)
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
    }
  }, [isOpen])

  // Capture Escape while open so closing the dropdown does not also dismiss a parent ModalDialog
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return

    const handleEscapeCapture = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setIsOpen(false)
      setSearch('')
      setHighlightedIndex(0)
      triggerRef.current?.focus()
    }

    window.addEventListener('keydown', handleEscapeCapture, true)
    return () => {
      window.removeEventListener('keydown', handleEscapeCapture, true)
    }
  }, [isOpen])

  const totalSelectableCount = filteredOptions.length + (canUseCustomValue ? 1 : 0)

  const handleSearchKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (totalSelectableCount === 0) return
      setHighlightedIndex((prev) => (prev + 1) % totalSelectableCount)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (totalSelectableCount === 0) return
      setHighlightedIndex((prev) => (prev - 1 + totalSelectableCount) % totalSelectableCount)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const option = filteredOptions[highlightedIndex]
      if (option) {
        handleSelectOption(option.value)
      } else if (canUseCustomValue && highlightedIndex === filteredOptions.length) {
        handleSelectOption(trimmedSearch)
      }
    }
  }

  const toggleOpen = () => {
    if (disabled) return
    setIsOpen((prev) => {
      if (prev) {
        setSearch('')
        setHighlightedIndex(0)
      }
      return !prev
    })
  }

  const singleDisplayLabel =
    !isMultiple && props.value.trim()
      ? (optionByValue.get(props.value)?.label ?? props.value)
      : null
  const hiddenValue = isMultiple ? props.value.join(', ') : props.value
  const listMaxHeight =
    clampedMaxHeightPx !== null
      ? `${clampedMaxHeightPx}px`
      : `${Math.max(1, visibleItems) * ITEM_HEIGHT_REM}rem`

  return (
    <div ref={containerRef} className="relative">
      {name && <input type="hidden" name={name} value={hiddenValue} />}

      {isMultiple ? (
        <div
          className={`flex min-h-[2.375rem] w-full flex-wrap items-center gap-1.5 rounded-md border bg-surface px-3 py-1.5 transition-colors focus-within:border-fg ${
            disabled
              ? 'cursor-not-allowed opacity-50'
              : isOpen
                ? 'border-fg'
                : 'border-border hover:border-fg/50'
          }`}
        >
          {props.value.map((selectedValue) => {
            const label = optionByValue.get(selectedValue)?.label ?? selectedValue
            return (
              <span
                key={selectedValue}
                className="inline-flex max-w-full items-center gap-1 rounded-sm border border-border bg-surface-2 py-0.5 pl-2 pr-1 font-mono text-xs text-fg"
              >
                <span className="truncate">{label}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemoveTag(selectedValue)}
                  aria-label={`Remove ${label}`}
                  className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-xs text-fg-muted transition-colors hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-fg disabled:cursor-not-allowed"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            )
          })}

          <button
            ref={triggerRef}
            id={id}
            type="button"
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            aria-required={required}
            aria-label={ariaLabel}
            disabled={disabled}
            onClick={toggleOpen}
            className="flex min-w-[6rem] flex-1 cursor-pointer items-center justify-between gap-2 py-0.5 text-left text-sm focus:outline-none disabled:cursor-not-allowed"
          >
            <span className="truncate text-fg-muted/70">
              {props.value.length === 0 ? placeholder : 'Add more...'}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-fg-muted transition-transform duration-150 ${
                isOpen ? 'rotate-180 text-fg' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      ) : (
        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-required={required}
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={toggleOpen}
          className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border bg-surface px-3 py-2 text-left text-sm transition-colors focus:border-fg focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
            isOpen ? 'border-fg' : 'border-border hover:border-fg/50'
          }`}
        >
          <span className={`truncate ${singleDisplayLabel ? 'text-fg' : 'text-fg-muted/70'}`}>
            {singleDisplayLabel ?? placeholder}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-fg-muted transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-fg' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      )}

      {isOpen && (
        <div
          ref={dropdownRef}
          className={`absolute left-0 right-0 z-30 overflow-hidden rounded-md border border-border bg-surface shadow-lg ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <div className="border-b border-border p-2">
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-fg-muted"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id={searchInputId}
                name={name ? `${name}-search` : `${searchInputId}-search`}
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setHighlightedIndex(0)
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-sm border border-border bg-surface py-1.5 pl-8 pr-2.5 text-base text-fg placeholder:text-fg-muted/70 focus:border-fg focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-multiselectable={isMultiple || undefined}
            className="overflow-y-auto py-1"
            style={{ maxHeight: listMaxHeight }}
          >
            {filteredOptions.map((option, index) => {
              const isSelected = selectedNormalizedSet.has(normalizeForSearch(option.value))
              const isHighlighted = index === highlightedIndex
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => handleSelectOption(option.value)}
                  className={`flex h-10 w-full cursor-pointer items-center justify-between gap-2 px-3 text-left text-sm transition-colors ${
                    isSelected
                      ? 'bg-surface-2 font-medium text-fg'
                      : isHighlighted
                        ? 'bg-surface-2/80 text-fg'
                        : 'text-fg-muted hover:bg-surface-2/80 hover:text-fg'
                  }`}
                >
                  <span className="truncate">{option.label}</span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-fg" aria-hidden="true" />
                  )}
                </button>
              )
            })}

            {canUseCustomValue && (
              <button
                type="button"
                role="option"
                aria-selected={false}
                onMouseEnter={() => setHighlightedIndex(filteredOptions.length)}
                onClick={() => handleSelectOption(trimmedSearch)}
                className={`flex h-10 w-full cursor-pointer items-center gap-2 px-3 text-left text-sm transition-colors ${
                  highlightedIndex === filteredOptions.length
                    ? 'bg-surface-2 text-fg'
                    : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
                }`}
              >
                <Plus className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                <span className="truncate">
                  {isMultiple ? `Add "${trimmedSearch}"` : `Use "${trimmedSearch}"`}
                </span>
              </button>
            )}

            {filteredOptions.length === 0 && !canUseCustomValue && (
              <p className="px-3 py-2.5 text-center font-mono text-xs text-fg-muted">
                {emptyMessage}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
