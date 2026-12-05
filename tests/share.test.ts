import { describe, expect, it } from 'vitest';
import { SHARE_MAX_WISHES, encodeShare, parseShare, shareLink, type SharedList } from '../src/data/share';
import type { FetchFn } from '../src/data/themeparks';
import type { PlanStep } from '../src/domain/types';
import { DEFAULT_PROFILE, STORAGE_KEY, loadState } from '../src/state/storage';
import { AppStore } from '../src/state/store';
import { SHARE_MAX_STEPS, listLink, listText, planText } from '../src/ui/sharePlan';
import { overpassGrid } from './fixtures';
import { MemoryStorage, at } from './helpers';

const LIST: SharedList = {
  dest: 'dlp',
  wishes: [
    ['dlp-peter-pan', 'must'],
    ['dlp-big-thunder', 'must'],
    ['dlp-buzz', 'nice'],
  ],
  repeats: { 'dlp-big-thunder': 2 },
};

describe('list shared by link: format', () => {
  it('round-trips the park, priorities and repeated rides', () => {
    const hash = encodeShare(LIST);
    expect(hash).toBe('#liste=1~dlp~dlp-peter-pan!m,dlp-big-thunder!m*2,dlp-buzz!n');
    expect(parseShare(hash)).toEqual(LIST);
    // Links pasted through messaging apps often come back percent-encoded.
    expect(parseShare(encodeURI(hash).replace(/~/g, '%7E'))).toEqual(LIST);
  });

  it('builds the link on the address the app was opened from, never keeping an old fragment', () => {
    expect(shareLink('https://metazel.github.io/Parcpilote/#liste=old', LIST)).toBe(`https://metazel.github.io/Parcpilote/${encodeShare(LIST)}`);
  });

  it('leaves out places added by hand on one phone (unknown elsewhere)', () => {
    const hash = encodeShare({ ...LIST, wishes: [...LIST.wishes, ['custom-abc1', 'must']] });
    expect(hash).not.toContain('custom-');
  });

  it('rejects anything unexpected, whole', () => {
    for (const bad of [
      '#autre=1~dlp~dlp-buzz!m',
      '#liste=2~dlp~dlp-buzz!m',
      '#liste=1~inconnu~dlp-buzz!m',
      '#liste=1~dlp~',
      '#liste=1~dlp~dlp-buzz!x',
      '#liste=1~dlp~dlp-buzz!m*9',
      '#liste=1~dlp~dlp-buzz!m,dlp-buzz!n',
      '#liste=1~dlp~<script>!m',
      '#liste=1~dlp~javascript:alert(1)!m',
      '#liste=1~dlp~custom-abc!m',
      '#liste=1~dlp~dlp-buzz!m~extra',
      '#liste=1~dlp~%E0%A4%A',
      `#liste=1~dlp~${Array.from({ length: SHARE_MAX_WISHES + 1 }, (_, i) => `a${i}!n`).join(',')}`,
      `#liste=1~dlp~${'a'.repeat(9100)}!m`,
    ]) {
      expect(parseShare(bad), bad).toBeNull();
    }
  });
});

describe('list shared by link: in the app', () => {
  const store = async (wishes: Array<[string, 'must' | 'nice']> = []) => {
    const storage = new MemoryStorage();
    const s = new AppStore({ storage, fetchFn: null, realNow: () => at(10) });
    await s.refresh();
    s.saveProfile(DEFAULT_PROFILE);
    for (const [id, p] of wishes) s.setWish(id, p);
    return { s, storage };
  };

  it('changes nothing until the visitor chooses', async () => {
    const { s } = await store([['dlp-dumbo', 'must']]);
    s.offerShare(LIST);
    expect(s.getState().pendingShare).toEqual(LIST);
    expect(s.getState().persisted.wishes).toEqual([['dlp-dumbo', 'must']]);
    s.dismissShare();
    expect(s.getState().pendingShare).toBeNull();
    expect(s.getState().persisted.wishes).toEqual([['dlp-dumbo', 'must']]);
  });

  it('an unreadable link is reported, nothing else', async () => {
    const { s } = await store([['dlp-dumbo', 'must']]);
    s.offerShare(null);
    expect(s.getState().alerts[0]?.text).toContain('illisible');
    expect(s.getState().pendingShare).toBeNull();
  });

  it('replaces the list, plans with it and keeps it', async () => {
    const { s, storage } = await store([['dlp-dumbo', 'must']]);
    s.offerShare(LIST);
    await s.applyShare('replace');
    expect(s.getState().persisted.wishes).toEqual(LIST.wishes);
    expect(s.getState().persisted.repeats).toEqual({ 'dlp-big-thunder': 2 });
    expect(s.getState().plan?.steps.some((st) => st.targetId === 'dlp-peter-pan')).toBe(true);
    expect(loadState(storage, at(10)).wishes).toEqual(LIST.wishes);
    expect(s.getState().alerts[0]?.text).toContain('3 attractions');
  });

  it('adding keeps the visitor’s own priorities', async () => {
    const { s } = await store([
      ['dlp-dumbo', 'must'],
      ['dlp-buzz', 'must'],
    ]);
    s.offerShare(LIST);
    await s.applyShare('add');
    const wishes = new Map(s.getState().persisted.wishes);
    expect(wishes.get('dlp-dumbo')).toBe('must');
    expect(wishes.get('dlp-buzz')).toBe('must'); // not lowered to the shared « Si possible »
    expect(wishes.get('dlp-peter-pan')).toBe('must');
    expect(wishes.size).toBe(4);
  });

  it('switches park when the list is for another one, keeping the current list for later', async () => {
    const { s } = await store([['dlp-dumbo', 'must']]);
    s.offerShare({ dest: 'puydufou', wishes: [['osm-abc', 'must']], repeats: {} });
    await s.applyShare('replace');
    expect(s.getState().resort.def.id).toBe('puydufou');
    expect(s.getState().persisted.wishes).toEqual([['osm-abc', 'must']]);
    expect(s.getState().persisted.saved.dlp?.wishes).toEqual([['dlp-dumbo', 'must']]);
  });

  it('a link for the current list round-trips through the store', async () => {
    const { s } = await store([
      ['dlp-peter-pan', 'must'],
      ['dlp-buzz', 'nice'],
    ]);
    const link = listLink(s.getState().persisted, 'https://metazel.github.io/Parcpilote/')!;
    const parsed = parseShare(link.slice(link.indexOf('#')));
    expect(parsed?.wishes).toEqual([
      ['dlp-peter-pan', 'must'],
      ['dlp-buzz', 'nice'],
    ]);
    expect(listLink({ ...s.getState().persisted, wishes: [] }, 'https://x.example/')).toBeNull();
  });
});

describe('plan and list as a message', () => {
  const step = (over: Partial<PlanStep>): PlanStep => ({
    kind: 'ride',
    targetId: 'dlp-buzz',
    name: 'Buzz Lightyear',
    position: { lat: 48.87, lon: 2.77, park: 'dlp' },
    departAt: at(10),
    walkMin: 5,
    arriveAt: at(10, 5),
    waitMin: 20,
    queue: 'standby',
    startAt: at(10, 25),
    endAt: at(10, 35),
    latestDepartAt: null,
    rep: 0,
    returnAt: null,
    others: null,
    meal: null,
    ...over,
  });

  it('lists times and steps, then the link', () => {
    const text = planText('Notre visite à Disneyland Paris, jeudi 22 octobre', [
      step({}),
      step({ kind: 'show', targetId: 'dlp-show', name: 'Spectacle', startAt: at(11) , endAt: at(11, 30) }),
      step({ kind: 'meal', targetId: 'table-1', name: 'Bistrot', startAt: at(12, 30), endAt: at(13, 30), meal: { slot: 'lunch', mode: 'table', reservationAt: at(12, 30), reentryMin: 0, url: null } }),
    ], 'https://metazel.github.io/Parcpilote/#liste=1~dlp~dlp-buzz!m');
    expect(text).toContain('10:05 Buzz Lightyear, attente 20 min');
    expect(text).toContain('11:00 Spectacle (début)');
    expect(text).toContain('12:30 Déjeuner : Bistrot');
    expect(text).toContain('(réservé)');
    expect(text).toContain('Fin prévue vers 13:30');
    expect(text.trim().endsWith('#liste=1~dlp~dlp-buzz!m')).toBe(true);
  });

  it('strips invisible and control characters coming from the feeds, and stays short', () => {
    const rlo = String.fromCharCode(0x202e);
    const many = Array.from({ length: SHARE_MAX_STEPS + 5 }, () => step({ name: `Buzz${rlo}${String.fromCharCode(7)}` }));
    const text = planText('Titre', many, null);
    expect(text).not.toContain(rlo);
    expect(text).not.toContain(String.fromCharCode(7));
    expect(text).toContain('… et 5 autres étapes');
  });

  it('writes the list by priority', () => {
    const text = listText('Ma liste pour Disneyland Paris', ['Peter Pan'], ['Buzz'], 'https://x.example/#liste=1');
    expect(text).toMatch(/Incontournables :\n- Peter Pan\n\nSi possible :\n- Buzz/);
  });
});

describe('reminders', () => {
  it('the visitor’s choice is kept, and is off by default', () => {
    const s = new MemoryStorage();
    expect(loadState(s, at(10)).settings.reminders).toBe(false);
    s.setItem(STORAGE_KEY, JSON.stringify({ version: 1, settings: { reminders: 'yes' } }));
    expect(loadState(s, at(10)).settings.reminders).toBe(false);
    s.setItem(STORAGE_KEY, JSON.stringify({ version: 1, settings: { reminders: true } }));
    expect(loadState(s, at(10)).settings.reminders).toBe(true);
  });

  it('reminds to leave for a booked table, as for a show', async () => {
    const fetchFn: FetchFn = async (url) => (url.startsWith('https://overpass-api.de/') ? { ok: true, status: 200, json: async () => overpassGrid() } : { ok: false, status: 404, json: async () => null });
    const s = new AppStore({ storage: new MemoryStorage(), fetchFn, realNow: () => at(12, 10) });
    s.saveProfile({ ...DEFAULT_PROFILE, lunch: { enabled: true, atMin: 12 * 60 + 30, durationMin: 60, mode: 'table' } });
    await s.refresh();
    await s.loadOsm();
    const table = s.getState().pois.find((p) => p.service === 'table')!;
    expect(s.setMealPick('lunch', table.id, at(12, 30))).toBe(true);
    s.tick();
    const alert = s.getState().alerts.find((a) => a.id.startsWith('go:'));
    expect(alert).toMatchObject({ remind: true, level: 'warn' });
    expect(alert?.text).toContain('réservée à 12:30');
    // Other alerts never vibrate.
    expect(s.getState().alerts.filter((a) => !a.id.startsWith('go:')).every((a) => !a.remind)).toBe(true);
  });
});
