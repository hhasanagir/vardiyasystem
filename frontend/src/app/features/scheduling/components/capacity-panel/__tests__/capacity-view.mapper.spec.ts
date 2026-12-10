import { describe, it, expect } from 'vitest';
import {
  barWidth,
  competencyGap,
  competencyTone,
  coverageTone,
  formatHours,
  personnelStatusLabel,
  tierLabel,
  tierRank,
  utilizationTone,
} from '../capacity-view.mapper';

describe('Faz 3 — capacity panel presentation helpers', () => {
  it('labels and orders the canonical tiers, keeping unknown tiers visible', () => {
    expect(tierLabel('technician')).toBe('Teknisyen');
    expect(tierLabel('assistant_technician')).toBe('Yardımcı Teknisyen');
    expect(tierLabel('supervisor')).toBe('Süpervizör');
    expect(tierLabel('radiologist')).toBe('radiologist');

    expect(tierRank('technician')).toBeLessThan(tierRank('assistant_technician'));
    expect(tierRank('assistant_technician')).toBeLessThan(tierRank('supervisor'));
    expect(tierRank('radiologist')).toBe(99);
  });

  it('classifies coverage without inventing values', () => {
    expect(coverageTone(100)).toBe('high');
    expect(coverageTone(90)).toBe('high');
    expect(coverageTone(60)).toBe('mid');
    expect(coverageTone(8)).toBe('low');
    expect(coverageTone(Number.NaN)).toBe('unknown');
  });

  it('classifies utilisation and treats zero-capacity as unknown', () => {
    expect(utilizationTone(null)).toBe('unknown');
    expect(utilizationTone(0)).toBe('low');
    expect(utilizationTone(60)).toBe('mid');
    expect(utilizationTone(90)).toBe('high');
  });

  it('reports a real competency gap and never a negative one', () => {
    expect(competencyGap(8, 5)).toBe(3);
    expect(competencyGap(8, 8)).toBe(0);
    expect(competencyGap(8, 12)).toBe(0);
    expect(competencyGap(0, 0)).toBe(0);
  });

  it('marks competency tone critical when nobody holds a required skill', () => {
    expect(competencyTone(8, 0)).toBe('critical');
    expect(competencyTone(8, 5)).toBe('warn');
    expect(competencyTone(8, 8)).toBe('ok');
    expect(competencyTone(0, 0)).toBe('ok');
  });

  it('formats hours with a Turkish decimal comma', () => {
    expect(formatHours(400)).toBe('400 sa');
    expect(formatHours(12.5)).toBe('12,5 sa');
    expect(formatHours(Number.NaN)).toBe('—');
  });

  it('clamps bar width to 0–100%', () => {
    expect(barWidth(8)).toBe('8%');
    expect(barWidth(150)).toBe('100%');
    expect(barWidth(-10)).toBe('0%');
    expect(barWidth(null)).toBe('0%');
  });

  it('shows the honest competency-data status', () => {
    expect(personnelStatusLabel(true)).toBe('Yetkinlik var');
    expect(personnelStatusLabel(false)).toBe('Yetkinlik yok');
  });
});
