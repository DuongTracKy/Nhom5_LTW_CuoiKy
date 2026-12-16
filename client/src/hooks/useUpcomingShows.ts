import { useMemo } from 'react';
import { useCatalog } from '../context/CatalogContext';

export default function useUpcomingShows(movieId?: string) {
  const { showtimes, cinemas } = useCatalog();
  return useMemo(() => {
    const now = Date.now();
    const sites = new Set(cinemas.map(c => c.id));
    return showtimes.filter(st => (!movieId || st.movieId === movieId) &&
      sites.has(st.room?.cinemaId ?? '') && Date.parse(st.startTime) > now)
      .sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime));
  }, [showtimes, cinemas, movieId]);
}
