import { describe, expect, it } from 'vitest';
import { levels } from '../src/engine/levels';
import { getLyricState } from '../src/engine/lyrics';

describe('lyric display state', () => {
  it('keeps a lyric visible before the first timed line starts', () => {
    const state = getLyricState(levels[0], 0.1);

    expect(state.current?.text).toBe(levels[0].lyrics[0].text);
    expect(state.progress).toBe(0);
  });

  it('keeps the final lyric visible after the last line', () => {
    const level = levels[0];
    const state = getLyricState(level, level.duration - 0.1);

    expect(state.current?.text).toBe(level.lyrics.at(-1)?.text);
    expect(state.progress).toBe(1);
  });
});
