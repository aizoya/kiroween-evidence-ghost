import React from 'react';

interface Props {
  /**
   * Set when the glyph itself must be read out. Leave it out when the words next to the glyph
   * already say the same thing: then the glyph is decoration and is hidden from screen readers.
   */
  title?: string;
  size?: number;
}

/**
 * An original ghost shape drawn here (a rounded hood, two eyes and a wavy hem). It is not a
 * character from any game, film or brand. It uses the surrounding text colour.
 */
export function GhostGlyph({ title, size = 20 }: Props) {
  const labelled = typeof title === 'string' && title.length > 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      focusable="false"
      data-ghost-glyph
      {...(labelled ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}
    >
      <path d="M12 2.5c-4.14 0-7.5 3.36-7.5 7.5v10.2c0 .72.87 1.08 1.37.57l1.55-1.55a.8.8 0 0 1 1.13 0l1.4 1.4a.8.8 0 0 0 1.13 0l1.4-1.4a.8.8 0 0 1 1.13 0l1.4 1.4a.8.8 0 0 0 1.13 0l1.55-1.55c.5-.5 1.37-.15 1.37.57V10c0-4.14-3.36-7.5-7.5-7.5Z" />
      <circle cx="9.2" cy="10" r="1.25" fill="#0d1226" />
      <circle cx="14.8" cy="10" r="1.25" fill="#0d1226" />
    </svg>
  );
}
