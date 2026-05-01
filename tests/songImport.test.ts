import { describe, expect, it } from 'vitest';
import { createImportedLevel, parseLyrics } from '../src/engine/songImport';

function makePulseBuffer(): AudioBuffer {
  const sampleRate = 1000;
  const duration = 24;
  const samples = new Float32Array(sampleRate * duration);
  for (let second = 1; second < duration - 1; second += 1) {
    for (let sample = second * sampleRate; sample < second * sampleRate + 80; sample += 1) {
      samples[sample] = Math.sin((sample / sampleRate) * Math.PI * 16) * 0.9;
    }
  }

  return {
    duration,
    length: samples.length,
    numberOfChannels: 1,
    sampleRate,
    getChannelData: () => samples
  } as unknown as AudioBuffer;
}

describe('custom song import', () => {
  it('turns audio energy peaks into a playable level timeline', () => {
    const level = createImportedLevel({
      title: 'test-song.mp3',
      audioBuffer: makePulseBuffer(),
      lyricsText: '',
      index: 6,
      parentId: 'radio-juice'
    });

    expect(level.title).toBe('test-song');
    expect(level.source).toBe('imported');
    expect(level.song.spawns.length).toBeGreaterThan(8);
    expect(level.song.spawns[0].time).toBeGreaterThan(0.8);
    expect(level.targetScore).toBeGreaterThan(80);
  });

  it('parses lrc lyrics and derives line durations', () => {
    const lyrics = parseLyrics('[00:01.00]第一句\n[00:04.50]第二句', 10);

    expect(lyrics).toEqual([
      { time: 1, duration: 3.5, text: '第一句' },
      { time: 4.5, duration: 5.2, text: '第二句' }
    ]);
  });
});
