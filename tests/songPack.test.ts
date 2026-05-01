import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSongPackLevels } from '../src/engine/songPack';

describe('song pack loader', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads authorized songs as playable vocal levels', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/songs/song-pack.json') {
          return new Response(
            JSON.stringify({
              songs: [
                {
                  id: 'hot-song',
                  title: '授权中文热歌',
                  artist: '歌手',
                  audio: '/songs/hot-song.mp3',
                  lrc: '/songs/hot-song.lrc',
                  bpm: 126,
                  duration: 45
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (url === '/songs/hot-song.lrc') {
          return new Response('[00:01.00]第一句\n[00:04.00]第二句', { status: 200 });
        }
        return new Response('', { status: 404 });
      })
    );

    const levels = await loadSongPackLevels(1);

    expect(levels).toHaveLength(1);
    expect(levels[0]).toMatchObject({
      id: 'pack-hot-song',
      index: 1,
      title: '授权中文热歌',
      audioUrl: '/songs/hot-song.mp3',
      bpm: 126
    });
    expect(levels[0].lyrics[0].text).toBe('第一句');
    expect(levels[0].song.spawns.length).toBeGreaterThan(5);
  });
});
