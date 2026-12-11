import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MODULES } from './dndData';

const originalCampaigns = CAMPAIGN_MODULES.filter((module) => module.original);

describe('original DM campaign modules', () => {
  it('offers a recommended original campaign for every party level', () => {
    for (let level = 1; level <= 20; level += 1) {
      expect(
        originalCampaigns.some((module) => level >= module.minLevel && level <= module.maxLevel),
      ).toBe(true);
    }
  });

  it('provides a detailed premise, opening text, and playable chapters', () => {
    expect(originalCampaigns.length).toBeGreaterThanOrEqual(5);

    originalCampaigns.forEach((module) => {
      expect(module.synopsis.length).toBeGreaterThan(300);
      expect(module.openingScene.length).toBeGreaterThan(120);
      expect(module.hook).toBeTruthy();
      expect(module.chapters).toHaveLength(3);
      module.chapters.forEach((chapter) => {
        expect(chapter.title).toBeTruthy();
        expect(chapter.text.length).toBeGreaterThan(100);
        expect(chapter.sessionPlan).toEqual(expect.objectContaining({
          hook: expect.any(String),
          startingPlace: expect.any(String),
          obstacle: expect.any(String),
          climax: expect.any(String),
          nextLead: expect.any(String),
        }));
      });
      expect(module.quests.length).toBeGreaterThan(0);
      expect(module.npcs.length).toBeGreaterThan(0);
      expect(module.places.length).toBeGreaterThan(0);
    });
  });
});
