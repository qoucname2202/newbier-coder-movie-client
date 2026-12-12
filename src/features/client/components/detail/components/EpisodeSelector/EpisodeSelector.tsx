import React, { useState, useMemo } from 'react';
import styles from './EpisodeSelector.module.css';

const GROUP_SIZE = 50;

/**
 * @file EpisodeSelector.tsx
 * @description Smart episode list selector with search and pagination grouping (1-50, 51-100).
 */

export interface EpisodeEntry {
  _id?: string;
  name?: string;
  slug?: string;
  [key: string]: unknown;
}

export interface EpisodeSelectorProps {
  episodes?: EpisodeEntry[];
  currentIndex?: number;
  onSelectEpisode?: (index: number) => void;
}

const EpisodeSelector: React.FC<EpisodeSelectorProps> = ({
  episodes = [],
  currentIndex = 0,
  onSelectEpisode
}) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [activeGroupIndex, setActiveGroupIndex] = useState<number>(0);

  const total = episodes.length;

  // Filter episodes if search term is provided
  const filteredEpisodes = useMemo((): EpisodeEntry[] => {
    if (!searchTerm.trim()) return episodes;
    const clean = searchTerm.trim().toLowerCase();
    return episodes.filter(
      (ep) =>
        ep.name?.toLowerCase().includes(clean) ||
        ep.slug?.toLowerCase().includes(clean)
    );
  }, [episodes, searchTerm]);

  const totalGroups = Math.ceil(filteredEpisodes.length / GROUP_SIZE);

  // Episodes for active group
  const currentGroupEpisodes = useMemo((): EpisodeEntry[] => {
    if (searchTerm.trim()) return filteredEpisodes;
    const start = activeGroupIndex * GROUP_SIZE;
    return filteredEpisodes.slice(start, start + GROUP_SIZE);
  }, [filteredEpisodes, activeGroupIndex, searchTerm]);

  if (!episodes || episodes.length === 0) return null;

  return (
    <div className={styles.episodeSelectorContainer}>
      {/* Header Bar */}
      <div className={styles.selectorHeader}>
        <div className={styles.titleArea}>
          <i className="fas fa-layer-group text-danger" />
          <h3 className={styles.selectorTitle}>Danh Sách Tập Phim</h3>
          <span className={styles.episodeCountBadge}>{total} tập</span>
        </div>

        {total > 15 && (
          <input
            type="text"
            className={styles.searchEpisodeInput}
            placeholder="Tìm số tập..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        )}
      </div>

      {/* Group Range Tabs */}
      {totalGroups > 1 && !searchTerm.trim() && (
        <div className={styles.rangeTabs} role="tablist">
          {Array.from({ length: totalGroups }, (_, i) => {
            const start = i * GROUP_SIZE + 1;
            const end = Math.min((i + 1) * GROUP_SIZE, total);
            const isActive = i === activeGroupIndex;

            return (
              <button
                key={`range-${i}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`${styles.rangeBtn} ${isActive ? styles.rangeBtnActive : ''}`}
                onClick={() => setActiveGroupIndex(i)}
              >
                {start} - {end}
              </button>
            );
          })}
        </div>
      )}

      {/* Grid of Episode Buttons */}
      <div className={styles.episodeGrid}>
        {currentGroupEpisodes.map((ep, localIdx) => {
          // Calculate global index in original episodes array
          const globalIdx: number = searchTerm.trim()
            ? episodes.findIndex((item) => item.slug === ep.slug)
            : activeGroupIndex * GROUP_SIZE + localIdx;

          const isCurrent = globalIdx === currentIndex;

          const rawName = (ep.name || '').trim();
          const isPlaceholder =
            !rawName ||
            /^[?.…\s-]+$/.test(rawName) ||
            rawName.toLowerCase() === 'full' ||
            (total === 1 && !/\d/.test(rawName));
          const displayLabel = isPlaceholder
            ? 'FULL'
            : rawName
              ? (rawName.startsWith('Tập') ? rawName : `Tập ${rawName}`)
              : `Tập ${globalIdx + 1}`;

          return (
            <button
              key={ep.slug || ep._id || globalIdx}
              type="button"
              className={`${styles.epBtn} ${isCurrent ? styles.epBtnActive : ''}`}
              onClick={() => onSelectEpisode && onSelectEpisode(globalIdx)}
              title={`Xem ${displayLabel}`}
            >
              <span className={styles.epLabel}>
                {displayLabel}
              </span>
              {isCurrent && <span className={styles.epSub}>Đang phát</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default EpisodeSelector;
