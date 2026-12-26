const BASE_URL = 'https://api.themoviedb.org/3'

export const useTmdbApi = () => {
  const config = useRuntimeConfig()
  const TOKEN = config.public.tmdbToken

  const fetchFromTmdb = async (endpoint:string, params = {}) => {
    const url = new URL(BASE_URL + endpoint)

    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, value)
      }
    })

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
      },
    })

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}))
      throw new Error(`TMDB API error (${res.status}): ${errorData.status_message || res.statusText}`)
    }

    return res.json()
  }

  const searchMovies = (query:string, year:number, page=1) => {
    return fetchFromTmdb('/search/movie', {
      'query':query,
      'year':year,
      'page':page,
    })
  }

  const fetchMovieDetails = (movieId:number) => {
    return fetchFromTmdb(`/movie/${movieId}`)
  }

  const fetchGenres = () => {
    return fetchFromTmdb('/genre/movie/list')
  }

  /** What the home page shows before anyone has searched. */
  const fetchTrending = (page = 1) => {
    return fetchFromTmdb('/trending/movie/week', { page })
  }

  /** Browse by genre with no search term — paginated server-side, unlike filtering a page of results. */
  const discoverByGenre = (genreId: string | number, page = 1) => {
    return fetchFromTmdb('/discover/movie', {
      with_genres: genreId,
      sort_by: 'popularity.desc',
      include_adult: false,
      page,
    })
  }

  return {
    searchMovies,
    fetchMovieDetails,
    fetchGenres,
    fetchTrending,
    discoverByGenre
  }
}
