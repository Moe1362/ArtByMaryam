/**
 * SITE DETAILS — edit these to make the site Maryam's own.
 * Contact details and biography are sample text until replaced.
 */
export const SITE = {
  name: 'ART By Maryam',
  email: 'hello@artbymaryam.com',
  studio: 'Studio visits by appointment',
  instagram: 'https://instagram.com/',
  instagramHandle: '@artbymaryam',
  // Set to a form endpoint (e.g. Formspree) to receive enquiries; empty = preview mode.
  formEndpoint: '',
};

export const BIO = {
  lead: 'I paint words until they become bodies, and bodies until they read like verse.',
  body: [
    'My work brings together Persian calligraphy, the human figure and the heritage of ancient Persia. A line of poetry turns into a veil; a single word like eshgh (love) or hich (nothing) becomes the structure of a whole painting.',
    'In my ink drawings I travel from the bull capitals of Persepolis to the Parthenon, Paris and Rome, drawing line by line and setting each piece with points of raised gold that catch the light as you move.',
    'Every work is made by hand in my studio and signed. I also paint commissions for homes and collectors who want a piece written for their own walls.',
  ],
  facts: [
    ['Practice', 'Calligraphy, figure and ink'],
    ['Materials', 'Gold leaf, copper, raised relief'],
    ['Series', 'Calligraphy & Figure · Persepolis · Cities in Ink'],
  ] as [string, string][],
};

export const STEPS = [
  {t: 'Conversation', d: 'We talk about the space, the light, the size and the words or story you want the piece to carry.'},
  {t: 'Sketch', d: 'You receive a sketch and colour direction, including any calligraphy or verse, to approve.'},
  {t: 'Creation', d: 'The work is made by hand in the studio, with progress photos along the way.'},
  {t: 'Delivery', d: 'Signed, documented and delivered ready to hang.'},
];
