/**
 * THE COLLECTION
 * ---------------
 * Each artwork's photo lives in /public/art/full/<id>.jpg (large) and /public/art/thumb/<id>.jpg (grid).
 * `w` and `h` are the photo's pixel size (they only set the proportions).
 * Titles, media and notes are working text: replace them with Maryam's own.
 * Add `size: '90 × 120 cm'` and `price: '$4,800'` when known; they appear automatically.
 */
export type Series = 'Calligraphy & Figure' | 'Persepolis' | 'Cities in Ink';

export interface Artwork {
  id: string;
  title: string;
  persian?: string;
  year?: number;
  series: Series;
  medium: string;
  size?: string;
  price?: string;
  sold?: boolean;
  note: string;
  w: number;
  h: number;
}

export const SERIES: Series[] = ['Calligraphy & Figure', 'Persepolis', 'Cities in Ink'];

export const ARTWORKS: Artwork[] = [
  {id: 'golden-sphere', title: 'Eclipse in Gold', series: 'Calligraphy & Figure', medium: 'Mixed media with gold leaf', w: 1137, h: 1151,
    note: 'A profile in shadow against a sphere of raised gold leaf, with Persian letters drifting through the light.'},
  {id: 'hich', title: 'Hich', persian: 'هیچ', year: 2022, series: 'Calligraphy & Figure', medium: 'Mixed media and gold leaf on canvas', w: 1440, h: 1800,
    note: 'A single line of Persian verse repeats down the canvas: “Having you, I have everything; I need nothing else.”'},
  {id: 'persepolis-bull', title: 'Guardian of Persepolis', year: 2026, series: 'Persepolis', medium: 'Ink, charcoal and gilded relief on paper', w: 1530, h: 1800,
    note: 'The bull capital of Persepolis, its mane written entirely in calligraphy and its harness picked out in raised gold.'},
  {id: 'eshgh-blossoms', title: 'Eshgh', persian: 'عشق', year: 2021, series: 'Calligraphy & Figure', medium: 'Acrylic, gold leaf and textured relief on canvas', w: 1800, h: 1798,
    note: 'The word for love, in gold, wound through blossoms and thorned branches.'},
  {id: 'lion-and-bull', title: 'Lion and Bull', year: 2026, series: 'Persepolis', medium: 'Ink, charcoal and copper relief on paper', w: 1800, h: 1396,
    note: 'The ancient Nowruz motif of the lion and the bull, reimagined in ink washes, turquoise and beaded copper.'},
  {id: 'violet-dancer', title: 'Eshgh in Violet', persian: 'عشق', series: 'Calligraphy & Figure', medium: 'Mixed media and gold leaf on canvas', w: 1146, h: 1800,
    note: 'A dancer turns away beneath a sweep of gilded calligraphy, with a line of Persian love poetry in white.'},
  {id: 'parthenon', title: 'Parthenon', year: 2026, series: 'Cities in Ink', medium: 'Ink, watercolour and gilded relief on paper', w: 1800, h: 1013,
    note: 'Columns drawn line by line in ink over a grey watercolour sky, studded with points of raised gold.'},
  {id: 'geometric-veil', title: 'Veiled in Verse', year: 2021, series: 'Calligraphy & Figure', medium: 'Mixed media on canvas', w: 1322, h: 1800,
    note: 'A face broken into planes of colour, half-hidden by calligraphy, beside a carved capital from Persepolis.'},
  {id: 'achaemenid-profile', title: 'The Immortal', year: 2026, series: 'Persepolis', medium: 'Ink, charcoal and gilded relief on paper', w: 1298, h: 1800,
    note: 'An Achaemenid profile whose beard and hair are made of flowing Persian script.'},
  {id: 'eiffel', title: 'Paris, Grey Morning', year: 2026, series: 'Cities in Ink', medium: 'Ink, watercolour and gilded relief on paper', w: 1497, h: 1800,
    note: 'The tower and the Seine under scribbled clouds, its iron lace traced in gold.'},
  {id: 'bloom', title: 'Bloom', series: 'Calligraphy & Figure', medium: 'Mixed media on canvas', w: 1184, h: 1800,
    note: 'Bold black calligraphy frames a figure in grey, a burst of red and orange at the heart, and white flowers on black.'},
  {id: 'colosseum', title: 'Colosseum', year: 2026, series: 'Cities in Ink', medium: 'Ink, watercolour and gilded relief on paper', w: 1800, h: 1269,
    note: 'Rome’s great arena in fine pen work beneath heavy ink-wash clouds.'},
  {id: 'hich-copper', title: 'Hich in Copper', persian: 'هیچ', series: 'Calligraphy & Figure', medium: 'Mixed media and gold leaf on canvas', w: 559, h: 918,
    note: 'Smoke, lace and copper tones around a figure, with the word “hich” standing tall in gold.'},
  {id: 'two-faces', title: 'Two Halves', series: 'Calligraphy & Figure', medium: 'Acrylic and gold leaf on canvas', w: 1284, h: 1586,
    note: 'One face, two temperaments: warm saffron and a weeping blue, with gold letters rising from the dark.'},
  {id: 'bull-capital', title: 'The Bull Capital', year: 2026, series: 'Persepolis', medium: 'Ink, wash and gilded relief on paper', w: 1304, h: 1800,
    note: 'A Persepolis bull capital rises on its column against a cracked, stone-grey sky, its harness picked out in raised gold.'},
  {id: 'homa', title: 'Homa', series: 'Persepolis', medium: 'Ink, charcoal and copper relief on paper', w: 1316, h: 1800,
    note: 'The winged Homa of Persepolis, its body and the wall around it written in flowing Persian script inside a copper ring, with a small bird on its crest.'},
  {id: 'cupbearers', title: 'The Cupbearers', series: 'Persepolis', medium: 'Ink, charcoal and copper relief on paper', w: 1800, h: 1354,
    note: 'Two servants from the Persepolis reliefs carry lidded vessels, their hair and headdress turned into lines of calligraphy and studded with copper.'},
  {id: 'homeland', title: 'Homeland', series: 'Persepolis', medium: 'Ink, blue watercolour and layered paper relief', w: 1309, h: 1550,
    note: 'Iran as a layered relief map ringed with calligraphy, its seas in blue, surrounded by Ferdowsi, the Azadi and Milad towers, Persepolis, the tomb of Hafez and the Cyrus Cylinder.'},
  {id: 'giza', title: 'Giza', year: 2026, series: 'Cities in Ink', medium: 'Ink and wash on paper', w: 1800, h: 1129,
    note: 'The Great Pyramid and the Sphinx in close ink hatching, with a palm tree and two camel riders at the edge of the desert.'},
  {id: 'hagia-sophia', title: 'Hagia Sophia', series: 'Cities in Ink', medium: 'Ink and gilded relief on paper', w: 1800, h: 1352,
    note: 'Istanbul’s great domes and minarets drawn line by line beneath sweeping arcs, touched with gold at the finials.'},
];

export const HERO_ID = 'golden-sphere';

export const ROOMS = [
  {id: 'room-hich', w: 1440, h: 1440, caption: 'Hich in Copper, shown in a living room'},
  {id: 'room-wind', w: 1284, h: 765, caption: 'An ink and calligraphy portrait, shown in a study'},
];

const base = import.meta.env.BASE_URL;
export const thumb = (id: string) => `${base}art/thumb/${id}.jpg`;
export const full = (id: string) => `${base}art/full/${id}.jpg`;
