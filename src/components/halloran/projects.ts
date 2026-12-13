/** ART By Maryam: the nine works on the ring. Each slot is an artwork id from src/data/artworks.ts. */
import {ARTWORKS} from '../../data/artworks';

export interface Project {
  slot: string;
  title: string;
  /** the series it belongs to */
  kind: string;
  /** the medium */
  client: string;
  year: number | null;
  role: string;
  blurb: string;
}

const RING = ['golden-sphere', 'persepolis-bull', 'hich', 'lion-and-bull', 'eshgh-blossoms', 'eiffel', 'violet-dancer', 'achaemenid-profile', 'geometric-veil'];

export const PROJECTS: Project[] = RING.map((id) => {
  const a = ARTWORKS.find((x) => x.id === id)!;
  return {slot: a.id, title: a.title, kind: a.series, client: a.medium, year: a.year ?? null, role: a.size ?? 'Original, signed', blurb: a.note};
});

export const SLOT = (slot: string) => slot;
