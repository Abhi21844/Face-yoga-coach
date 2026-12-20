// Where exercise clips come from.
//  'preview'  : MoveKit's watermarked evaluation clips. For development / staging only (MoveKit's terms).
//  'licensed' : clean clips you have bought from MoveKit and host yourself in ./media/{slug}.mp4 + {slug}.webp
// Switch to 'licensed' before any public launch.
export const MEDIA_MODE = 'preview';
const PREVIEW = 'https://previews.movekit.com/exercises';
export const videoUrl = (slug) => (MEDIA_MODE === 'preview' ? `${PREVIEW}/${slug}/video.mp4` : `media/${slug}.mp4`);
export const posterUrl = (slug) => (MEDIA_MODE === 'preview' ? `${PREVIEW}/${slug}/poster-thumb.webp` : `media/${slug}.webp`);
