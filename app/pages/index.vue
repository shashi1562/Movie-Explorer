<template>
  <SearchForm @submit="handleSearch" />

  <div class="browse-bar">
    <div class="browse-heading">
      <h2 class="browse-title">{{ heading }}</h2>
      <button v-if="isSearching" class="clear-btn" @click="clearSearch">
        ✕ Clear search
      </button>
    </div>

    <div class="sort-bar">
      <label for="sort" class="sort-label">Sort by:</label>
      <select id="sort" v-model="searchParams.genre" class="sort-select">
        <option value="">All Genres</option>
        <option disabled v-if="loadingGenres">Loading...</option>
        <option v-for="g in genres" :key="g.id" :value="g.id">
          {{ g.name }}
        </option>
      </select>
    </div>
  </div>

  <!-- Skeletons, not a blank page, while the first batch loads. -->
  <div v-if="loading" class="movie-grid" aria-busy="true">
    <div v-for="n in 12" :key="n" class="skeleton-card">
      <div class="skeleton-poster"></div>
      <div class="skeleton-line"></div>
      <div class="skeleton-line short"></div>
    </div>
  </div>

  <p v-else-if="error" class="empty-state error-state">
    {{ error }}
    <button class="page-btn retry-btn" @click="loadMovies">Try again</button>
  </p>

  <transition name="fade-slide">
    <div v-if="!loading && !error && movies.length" class="movie-grid">
      <MovieCard
        v-for="movie in movies"
        :key="movie.id"
        :movie="movie"
        class="fade-in"
      />
    </div>
  </transition>

  <p v-if="!loading && !error && !movies.length" class="empty-state">
    No results found. Try another search 🎬
  </p>

  <div v-if="!loading && !error && totalPages > 1" class="pagination-controls">
    <button @click="changePage(currentPage - 1)" :disabled="currentPage === 1" class="page-btn">
      ◀ Prev
    </button>
    <span class="page-info">Page {{ currentPage }} of {{ totalPages }}</span>
    <button @click="changePage(currentPage + 1)" :disabled="currentPage === totalPages" class="page-btn">
      Next ▶
    </button>
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useTmdbApi } from '~/composables/useTmdb'
import { useMoviesStore } from '@/stores/movies'
import { useSearchStore } from '@/stores/search'

const MovieCard = defineAsyncComponent(() =>
  import('@/components/MovieCard.vue')
)

const { searchMovies, fetchGenres, fetchTrending, discoverByGenre } = useTmdbApi()
const moviesStore = useMoviesStore()
const searchStore = useSearchStore()

const { movies, currentPage, totalPages, searchParams } = storeToRefs(moviesStore)

// Starts true so the prerendered HTML ships skeletons instead of an empty page.
const loading = ref(true)
const error = ref('')
const genres = ref([])
const loadingGenres = ref(false)

const isSearching = computed(() => Boolean(searchParams.value.title))

// Guards against a slow response from an earlier query overwriting a newer one.
let requestId = 0

const heading = computed(() => {
  if (isSearching.value) return `Results for "${searchParams.value.title}"`
  const genre = genres.value.find((g) => String(g.id) === String(searchParams.value.genre))
  return genre ? `Popular in ${genre.name}` : 'Trending this week'
})

async function loadGenres() {
  loadingGenres.value = true
  try {
    const response = await fetchGenres()
    genres.value = response.genres || []
  } catch (err) {
    console.error('Failed to load genres:', err)
  } finally {
    loadingGenres.value = false
  }
}

async function loadMovies() {
  const thisRequest = ++requestId
  loading.value = true
  error.value = ''
  try {
    const { title, year, genre } = searchParams.value

    // No search term: browse trending, or the genre picked from the dropdown.
    const response = title
      ? await searchMovies(title, year, currentPage.value)
      : genre
        ? await discoverByGenre(genre, currentPage.value)
        : await fetchTrending(currentPage.value)

    if (thisRequest !== requestId) return

    let results = response.results || []
    // TMDB caps paging at 500.
    moviesStore.setTotalPages(Math.min(response.total_pages || 1, 500))

    // Genre narrows a page of search results; browsing is already filtered server-side.
    if (title && genre) {
      const genreId = parseInt(genre)
      results = results.filter((movie) => movie.genre_ids?.includes(genreId))
    }

    if (thisRequest !== requestId) return
    moviesStore.setMovies(results)
  } catch (err) {
    if (thisRequest !== requestId) return
    console.error('Failed to load movies:', err)
    error.value = "Couldn't reach TMDB just now. Check your connection and try again."
    moviesStore.setMovies([])
    moviesStore.setTotalPages(1)
  } finally {
    if (thisRequest === requestId) loading.value = false
  }
}

function handleSearch({ title, year, genre }) {
  moviesStore.setSearchParams({ title, year, genre: genre ?? searchParams.value.genre ?? '' })
  moviesStore.setCurrentPage(1)
  loadMovies()
}

function clearSearch() {
  searchStore.title = ''
  searchStore.year = ''
  moviesStore.setSearchParams({ title: '', year: '', genre: '' })
  moviesStore.setCurrentPage(1)
  loadMovies()
}

function changePage(page) {
  if (page < 1 || page > totalPages.value) return
  moviesStore.setCurrentPage(page)
  loadMovies().then(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  })
}

watch(
  () => searchParams.value.genre,
  () => {
    moviesStore.setCurrentPage(1)
    loadMovies()
  }
)

onMounted(() => {
  loadGenres()
  // Always load something — the home page is never blank on a first visit.
  loadMovies()
})
</script>

<style scoped>
.browse-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 0 2rem;
  margin-bottom: 0.5rem;
}

.browse-heading {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.browse-title {
  font-size: 1.35rem;
  font-weight: 700;
  color: #111827;
  margin: 0;
  letter-spacing: -0.01em;
}

.clear-btn {
  border: 1px solid #d1d5db;
  background: #fff;
  color: #374151;
  border-radius: 999px;
  padding: 0.35rem 0.9rem;
  font-size: 0.85rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.2s ease, color 0.2s ease, transform 0.2s ease;
}

.clear-btn:hover {
  border-color: #0077ff;
  color: #0077ff;
  transform: translateY(-1px);
}

/* Skeletons keep the first paint from looking like a broken page. */
.skeleton-card {
  border-radius: 14px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.06);
  padding-bottom: 0.9rem;
}

.skeleton-poster {
  width: 100%;
  aspect-ratio: 2 / 3;
}

.skeleton-line {
  height: 12px;
  border-radius: 6px;
  margin: 0.75rem 0.9rem 0;
}

.skeleton-line.short {
  width: 55%;
}

.skeleton-poster,
.skeleton-line {
  background: linear-gradient(90deg, #eef1f5 25%, #e2e7ee 37%, #eef1f5 63%);
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.4s ease infinite;
}

@keyframes skeleton-shimmer {
  0% { background-position: 100% 50%; }
  100% { background-position: 0 50%; }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-poster,
  .skeleton-line {
    animation: none;
  }
}

.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.retry-btn {
  font-size: 0.95rem;
}

.movie-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1.75rem;
  padding: 2rem;
  animation: fadeInUp 0.6s ease;
}

.loading {
  text-align: center;
  padding: 2rem;
  font-size: 1.1rem;
  color: #666;
}

.empty-state {
  text-align: center;
  margin: 2rem;
  font-size: 1.2rem;
  color: #777;
}

.pagination-controls {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 1rem;
  padding-bottom: 2rem;
}

.page-btn {
  padding: 0.5rem 1.2rem;
  border: none;
  border-radius: 8px;
  background: linear-gradient(135deg, #0077ff, #005fcc);
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.25s ease;
}

.page-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 119, 255, 0.4);
}

.page-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.page-info {
  font-weight: 500;
  color: #444;
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: all 0.35s ease;
}
.fade-slide-enter-from,
.fade-slide-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(15px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.fade-in {
  opacity: 0;
  animation: fadeInUp 0.5s ease forwards;
}

.sort-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-radius: 8px;
}

.sort-label {
  font-size: 14px;
  font-weight: 500;
  color: #374151;
  white-space: nowrap;
}

.sort-select {
  padding: 8px 12px;
  font-size: 14px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background-color: #fff;
  color: #111827;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
  min-width: 180px;
}

.sort-select:focus {
  outline: none;
  border-color: #3b82f6;
  /* blue-500 */
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.3);
}

.sort-select option[disabled] {
  color: #9ca3af;
}
</style>