import { useCallback, useSyncExternalStore } from 'react'
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleFavoriteStation,
} from '@/features/favorites/favoritesStore'

export function useFavorites() {
  const snapshot = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    getFavoritesServerSnapshot,
  )

  const isFavorite = useCallback((stationId: string) => snapshot.ids.has(stationId), [snapshot.ids])

  return {
    favorites: snapshot.items,
    isFavorite,
    toggleFavorite: toggleFavoriteStation,
  }
}
