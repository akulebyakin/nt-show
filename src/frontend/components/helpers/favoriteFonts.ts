import type { DropdownOptions } from "../../../types/Input"

/** Move favorite options to the top, both parts keep their existing (alphabetical) order */
export function favoritesFirst(options: DropdownOptions, favorites: string[]): DropdownOptions {
    if (!favorites.length) return options

    const isFavorite = (option: DropdownOptions[number]) => favorites.includes(option.value)
    return [...options.filter(isFavorite), ...options.filter((a) => !isFavorite(a))]
}

export function toggleFavorite(favorites: string[], value: string): string[] {
    return favorites.includes(value) ? favorites.filter((a) => a !== value) : [...favorites, value]
}
