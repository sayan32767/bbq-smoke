import YTMusic from 'ytmusic-api';

let ytmusicClient = null;
let ytmusicReady = null;

async function getYtmusic() {
  if (!ytmusicClient) ytmusicClient = new YTMusic();
  if (!ytmusicReady) {
    ytmusicReady = ytmusicClient.initialize().catch((err) => {
      ytmusicReady = null;
      throw err;
    });
  }
  await ytmusicReady;
  return ytmusicClient;
}

async function fetchWithTimeout(url, options = {}, ms = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------------------- YouTube Music ------------------------------- */

// Find the best matching YouTube Music song for a song name and artist.
async function findYouTubeSong(query) {
  const q = String(query || '').trim();
  if (!q) return null;

  const ytmusic = await getYtmusic();
  const results = await ytmusic.searchSongs(q);
  const hit = (results || []).find((item) => item?.videoId);
  if (!hit) return null;

  const artists = hit.artists || [];
  return {
    videoId: hit.videoId,
    url: `https://www.youtube.com/watch?v=${hit.videoId}`,
    title: hit.name || '',
    artist: hit.artist?.name || artists.map((a) => a.name).filter(Boolean).join(', '),
    thumbnailUrl: `https://i.ytimg.com/vi/${hit.videoId}/hqdefault.jpg`,
  };
}

// Build a Spotify search link when no exact track link is available.
function spotifySearchUrl(title, artist) {
  const cleanTitle = String(title || '')
    .replace(/\((?:official|lyric|lyrics|audio|video|music|hd|4k)[^)]*\)/gi, ' ')
    .replace(/\[(?:official|lyric|lyrics|audio|video|music|hd|4k)[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanArtist = String(artist || '')
    .replace(/vevo$/i, '')
    .trim();
  const parts = [cleanTitle];
  const flatTitle = cleanTitle.toLowerCase().replace(/\s+/g, '');
  const flatArtist = cleanArtist.toLowerCase().replace(/\s+/g, '');
  if (cleanArtist && !flatArtist.includes(flatTitle) && !flatTitle.includes(flatArtist)) parts.push(cleanArtist);
  const query = parts.filter(Boolean).join(' ').trim();
  return query ? `https://open.spotify.com/search/${encodeURIComponent(query)}` : '';
}

/* --------------------------------- Resolve -------------------------------- */

async function fetchOEmbed(parsed) {
  const oembedUrl =
    parsed.platform === 'youtube'
      ? `https://www.youtube.com/oembed?url=${encodeURIComponent(parsed.url)}&format=json`
      : `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.url)}`;
  try {
    const res = await fetchWithTimeout(oembedUrl, {}, 5000);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: data.title || '',
      artist: data.author_name || '',
      thumbnailUrl: data.thumbnail_url || '',
    };
  } catch {
    return null;
  }
}

export async function resolveSongMetadata(parsed) {
  let title = '';
  let artist = '';
  let thumbnailUrl = '';
  let youtubeUrl = parsed.platform === 'youtube' ? parsed.url : '';
  let spotifyUrl = parsed.platform === 'spotify' ? parsed.url : '';

  // Read the title and artist from the link itself first.
  const own = await fetchOEmbed(parsed);
  if (own) {
    title = own.title;
    artist = own.artist;
    thumbnailUrl = own.thumbnailUrl;
  }

  const query = [title, artist].filter(Boolean).join(' ').trim();

  if (parsed.platform === 'spotify') {
    // Spotify link: find the same song on YouTube Music.
    try {
      const hit = await findYouTubeSong(query);
      if (hit) {
        youtubeUrl = hit.url;
        if (!title) title = hit.title;
        if (!artist) artist = hit.artist;
        if (!thumbnailUrl) thumbnailUrl = hit.thumbnailUrl;
      }
    } catch {
      // YouTube Music search failed; keep the Spotify link only.
    }
  } else {
    // YouTube link: always save a Spotify search link, so the
    // Play on Spotify button works. No Spotify API or keys are used.
    spotifyUrl = spotifySearchUrl(title, artist);
  }

  return {
    key: youtubeUrl || spotifyUrl || parsed.url,
    title: title || (parsed.platform === 'youtube' ? 'YouTube Track' : 'Spotify Track'),
    artist,
    thumbnailUrl,
    youtubeUrl,
    spotifyUrl,
  };
}
