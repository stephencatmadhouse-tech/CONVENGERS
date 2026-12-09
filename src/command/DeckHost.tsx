/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Hosts the full presentation deck. Old addresses of individual slides
 * (e.g. the floor, pour, production and master-timeline slides that used to
 * be tabs of other sections) open the deck scrolled to that slide.
 */

import React, { useEffect, useRef } from 'react';

export const DeckHost: React.FC<{ focus?: string; children: React.ReactNode }> = ({ focus, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus) return;
    let tries = 0;
    let t = 0;
    const find = () => {
      const el = ref.current?.querySelector(`[data-slide="${CSS.escape(focus)}"]`);
      if (el) el.scrollIntoView({ block: 'start' });
      else if (tries++ < 20) t = window.setTimeout(find, 100);
    };
    t = window.setTimeout(find, 0);
    return () => window.clearTimeout(t);
  }, [focus]);
  return (
    <div className="cv-slidehost" ref={ref}>
      {children}
    </div>
  );
};
