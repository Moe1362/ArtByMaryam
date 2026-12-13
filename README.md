# ART By Maryam — gallery website

Vite + React 19 + TypeScript + Tailwind 4 + Lenis (smooth scroll).

## Run
    npm install
    npm run dev      # local preview
    npm run build    # production build in dist/ (upload dist/ to any static host: Netlify, Vercel, cPanel...)

## Edit content
- Artworks: `src/data/artworks.ts` (title, year, medium, size, price, note). Photos in `public/art/full` and `public/art/thumb` with the same id.
- Bio, contact details, commission steps: `src/data/site.ts`.
- Enquiry form: set `formEndpoint` in `src/data/site.ts` (e.g. a Formspree URL) to receive messages by email.
- Colours and fonts: top of `src/styles.css`.
