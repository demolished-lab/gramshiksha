import { describe, expect, it } from 'vitest';
import { classifyMediaUrl } from '../media';
import { localAiPrompt } from '../localAi';

describe('media source classification', () => {
  it('converts common YouTube URLs to privacy-enhanced embeds', () => {
    const source = classifyMediaUrl('https://www.youtube.com/watch?v=abc1234');
    expect(source.kind).toBe('youtube');
    if (source.kind === 'youtube') expect(source.embedUrl).toContain('youtube-nocookie.com/embed/abc1234');
  });

  it('keeps direct media as direct media', () => {
    expect(classifyMediaUrl('https://cdn.example.org/lesson.mp4').kind).toBe('direct');
  });

  it('does not pretend arbitrary links are embeddable', () => {
    expect(classifyMediaUrl('https://example.org/article').kind).toBe('external');
  });
});

describe('local AI prompt', () => {
  it('grounds the coach in the supplied lesson and goal', () => {
    const prompt = localAiPrompt({ title: 'Cells', body: 'A cell is a unit of life.', language: 'en', goal: 'revise' });
    expect(prompt).toContain('Use only the supplied lesson context');
    expect(prompt).toContain('A cell is a unit of life.');
    expect(prompt).toContain('Goal: revise');
  });
});
