/**
 * @file GenreMovieGrid.tsx
 * @description Clean, spacious 2:3 cinema poster grid showing only poster,
 * bookmark/favorite actions, and movie title with distortion-free image fitting.
 */

import React from 'react';
import Link from 'next/link';
import { GenreMovieItem } from '../../types/genre.types';
import { cleanMovieTitle } from '@/utils/movieNormalizer';
import { LOCAL_DEFAULT_POSTER } from '@/config/movieFallbackConfig';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { useBookmarksStore } from '@/stores/useBookmarksStore';
import { FaCheckCircle, FaArrowUp, FaPlay, FaStar, FaHeart, FaBookmark } from 'react-icons/fa';
import styles from './GenreMovieGrid.module.css';

export interface GenreMovieGridProps {
  movies: GenreMovieItem[];
  hasMore: boolean;
  totalCount: number;
  genreTitle: string;
  onPlayTrailer: (movie: GenreMovieItem) => void;
}

const GenreMovieGrid: React.FC<GenreMovieGridProps> = ({
  movies,
  hasMore,
  totalCount,
  genreTitle
}) => {
  const favoriteSlugs = useFavoritesStore((s) => s.favoriteSlugs);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const bookmarkedSlugs = useBookmarksStore((s) => s.bookmarkedSlugs);
  const toggleBookmark = useBookmarksStore((s) => s.toggleBookmark);

  const scrollToTop = (): void => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <section className={styles.gridSection} aria-label={`Danh sách phim thuộc chủ đề ${genreTitle}`}>
      <div className={styles.movieGrid}>
        {movies.map((movie) => {
          const slug = String(movie.slug || movie._id || movie.id || '');
          const title = cleanMovieTitle(movie.name || 'Phim Đang Cập Nhật');
          const originName = movie.origin_name ? cleanMovieTitle(movie.origin_name) : '';
          const poster = movie.poster_url || movie.thumb_url || LOCAL_DEFAULT_POSTER;
          const rating = movie.rating ? Number(movie.rating).toFixed(1) : '8.5';
          const isFav = Boolean(slug && favoriteSlugs.includes(slug));
          const isBk = Boolean(slug && bookmarkedSlugs.includes(slug));

          return (
            <Link
              key={slug}
              href={`/movie/${slug}`}
              className={styles.cardItem}
              aria-label={title}
            >
              <div className={styles.posterWrap}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={poster}
                  alt={title}
                  className={styles.posterImg}
                  loading="lazy"
                  onError={(e) => {
                    const img = e.currentTarget;
                    img.onerror = null;
                    img.src = LOCAL_DEFAULT_POSTER;
                  }}
                />
                <div className={styles.posterVignette} aria-hidden="true" />

                <div className={styles.topBar}>
                  <div className={styles.actionGroup}>
                    <button
                      type="button"
                      className={`${styles.iconBtn} ${isBk ? styles.iconBtnBookmarkActive : ''}`}
                      aria-label={isBk ? 'Bỏ bookmark' : 'Đánh dấu bookmark'}
                      title={isBk ? 'Đã đánh dấu' : 'Đánh dấu (Bookmark)'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleBookmark({
                          id: String(movie._id || movie.id || slug),
                          slug,
                          name: title,
                          originName,
                          posterUrl: poster,
                          thumbUrl: poster,
                          quality: movie.quality,
                          year: movie.year
                        }).catch(() => {});
                      }}
                    >
                      <FaBookmark size={12} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className={`${styles.iconBtn} ${isFav ? styles.iconBtnFavActive : ''}`}
                      aria-label={isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                      title={isFav ? 'Đã yêu thích' : 'Yêu thích'}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleFavorite({
                          id: String(movie._id || movie.id || slug),
                          slug,
                          title,
                          name: title,
                          origin_name: originName,
                          poster_url: poster,
                          posterUrl: poster,
                          thumb_url: poster,
                          thumbUrl: poster,
                          quality: movie.quality,
                          year: typeof movie.year === 'number' ? movie.year : Number(movie.year) || undefined
                        }).catch(() => {});
                      }}
                    >
                      <FaHeart size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className={styles.hoverPlayOverlay} aria-hidden="true">
                  <div className={styles.playCircle}>
                    <FaPlay size={16} style={{ transform: 'translateX(1px)', display: 'block' }} />
                  </div>
                </div>
              </div>

              <div className={styles.cardBody}>
                <h3 className={styles.movieTitle} title={title}>{title}</h3>
                <div className={styles.metaRow}>
                  <span>{String(movie.year || '2026')}</span>
                  <span className={styles.yearRating}>
                    <FaStar size={10} className={styles.starIcon} aria-hidden="true" />
                    <span>{rating}</span>
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {!hasMore && movies.length > 0 && (
        <div className={styles.catalogEndNotice}>
          <div>
            <div className={styles.endPill}>
              <FaCheckCircle className={styles.endCheckIcon} />
              <span>
                Đã hiển thị {movies.length} / {totalCount || movies.length} bộ phim thuộc chủ đề {genreTitle}
              </span>
            </div>
          </div>
          <div>
            <button
              type="button"
              className={styles.scrollTopButton}
              onClick={scrollToTop}
              aria-label="Cuộn về đầu trang"
            >
              <FaArrowUp size={11} />
              <span>Về đầu trang</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default GenreMovieGrid;
