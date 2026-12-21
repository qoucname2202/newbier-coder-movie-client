/**
 * @file RankedPerspectiveCard.tsx
 * @description Reusable ranked poster card with an alternating 3D perspective.
 *
 * The card is a single column of a ranked rail:
 *
 *   ┌────────────┐   the poster, tilted by `rotateY` (alternating per card)
 *   │   poster   │   with an optional top-left badge and bottom-center badges
 *   └────────────┘
 *   1  Title        the rank number on the LEFT of the metadata
 *      Subtitle     (never transformed: always flat and horizontal)
 *      T13 • Phần 1 • Tập 16
 *
 * The 3D projection is applied to the POSTER CONTAINER only (see the
 * `posterStage` / `posterTilt` rules in `RankedPerspective.module.css`): the
 * rank number and the metadata stay in the normal flow, so their text can
 * never be skewed, blurred or clipped by the perspective.
 *
 * The card accepts its content through props and stays presentation-only, so
 * it can be fed by any data source (see `RankedPerspectiveRail` for the list).
 */
import React from 'react';
import Link from 'next/link';

import styles from '@/styles/RankedPerspective.module.css';

/** The visual tone of a badge. */
export type RankedBadgeTone = 'default' | 'green' | 'blue' | 'gold';

/** A badge overlaid on the poster. */
export interface RankedBadge {
  /** The visible label, for example `PĐ. Tập 16`. */
  label: string;
  /** The colour treatment. Defaults to the dark translucent badge. */
  tone?: RankedBadgeTone;
}

export interface RankedPerspectiveCardProps {
  /** The position in the ranking, starting at 1. */
  rank: number;
  /** The main title. */
  title: string;
  /** The secondary title, for example the original title. */
  subtitle?: string;
  /** The poster URL. */
  image: string;
  /** The alt text of the poster. Defaults to `Poster phim {title}`. */
  imageAlt?: string;
  /** An optional badge pinned on the top-left corner of the poster. */
  topBadge?: string;
  /** The badges pinned on the bottom-center of the poster. */
  badges?: readonly RankedBadge[];
  /** The short facts below the title, joined with ` • ` (`T13`, `Phần 1`...). */
  metadata?: readonly (string | number | null | undefined)[];
  /** The URL of the movie detail page. */
  url: string;
  /** Extra class applied to the `<article>`. */
  className?: string;
}

/** The poster used when the image is missing or fails to load. */
const FALLBACK_POSTER = '/img/placeholder-poster.svg';

const TONE_CLASS: Record<RankedBadgeTone, string> = {
  default: '',
  green: styles.badgeGreen,
  blue: styles.badgeBlue,
  gold: styles.badgeGold
};

const RankedPerspectiveCard: React.FC<RankedPerspectiveCardProps> = ({
  rank,
  title,
  subtitle,
  image,
  imageAlt,
  topBadge,
  badges = [],
  metadata = [],
  url,
  className = ''
}) => {
  const [posterSrc, setPosterSrc] = React.useState<string>(image || FALLBACK_POSTER);

  // The poster of a new card: follow the prop again (no `useEffect`, so the
  // card keeps rendering synchronously when the list is replaced).
  const [lastImage, setLastImage] = React.useState<string>(image);
  if (image !== lastImage) {
    setLastImage(image);
    setPosterSrc(image || FALLBACK_POSTER);
  }

  const metaText = metadata
    .filter((value): value is string | number => value !== null && value !== undefined && value !== '')
    .join(' • ');

  return (
    <article className={`${styles.card} ${className}`} aria-label={`Hạng ${rank}: ${title}`}>
      <div className={styles.posterStage}>
        <div className={styles.posterTilt}>
          {/*
            The poster is NOT a link on its own: the stretched title link
            covers the whole card, so clicking the poster already navigates
            and the card keeps a single tab stop (no nested links).
          */}
          <div className={styles.posterFrame}>
            <img
              src={posterSrc}
              alt={imageAlt ?? `Poster phim ${title}`}
              className={styles.poster}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setPosterSrc(FALLBACK_POSTER)}
            />
            {topBadge && <span className={styles.topBadge}>{topBadge}</span>}
            {badges.length > 0 && (
              <span className={styles.badges}>
                {badges.map((badge, index) => (
                  <span
                    key={`${badge.label}-${index}`}
                    className={`${styles.badge} ${TONE_CLASS[badge.tone ?? 'default']}`.trim()}
                  >
                    {badge.label}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={styles.infoRow}>
        <span className={styles.rank} aria-hidden="true">
          {rank}
        </span>

        <div className={styles.info}>
          <h3 className={styles.title}>
            {/*
              The stretched link: it is the single tab stop of the card and its
              `::after` covers the whole card, so the poster is clickable too
              without nesting a second link.
            */}
            <Link href={url} className={styles.titleLink} title={title}>
              {title}
            </Link>
          </h3>

          {subtitle && (
            <p className={styles.cardSubtitle} title={subtitle}>
              {subtitle}
            </p>
          )}

          {metaText && <p className={styles.meta}>{metaText}</p>}
        </div>
      </div>
    </article>
  );
};

export default RankedPerspectiveCard;
