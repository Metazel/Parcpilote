import { afterEach, describe, expect, it } from 'vitest';
import { cleanGroupName, encodeMeeting, encodeStatus, parseMeeting, parseStatus, parseStoredMeeting, parseStoredStatus, type GroupStatus, type MeetingProposal } from '../src/data/groups';
import { MINUTE } from '../src/domain/time';
import { DEFAULT_PROFILE, STORAGE_KEY, loadState } from '../src/state/storage';
import { AppStore, MEET_ID } from '../src/state/store';
import { meetingText, statusText } from '../src/ui/components/Groups';
import { MemoryStorage, at } from './helpers';

const PARK = { lat: 48.8722, lon: 2.7758 };
const status = (p: Partial<GroupStatus> = {}): GroupStatus => ({
  dest: 'dlp',
  name: 'les ados',
  at: at(15),
  place: { id: 'dlp-big-thunder', label: 'Big Thunder Mountain', lat: 48.8738, lon: 2.7713 },
  next: { label: 'Phantom Manor', at: at(15, 40) },
  ...p,
});

describe('« where we are » by message', () => {
  it('round-trips, and keeps names and places to plain text', () => {
    const s = status();
    expect(parseStatus(encodeStatus(s), at(15, 5), PARK)).toEqual(s);
    expect(cleanGroupName('  les <b>filles</b> 🎢 ~ ')).toBe('les bfillesb');
    const odd = status({ name: 'Les « grands »', place: { id: null, label: 'Notre position', lat: 48.87321, lon: 2.77612 } });
    const back = parseStatus(encodeStatus(odd), at(15), PARK)!;
    expect(back.name).toBe('Les grands');
    expect(back.place).toEqual({ id: null, label: 'Notre position', lat: 48.8732, lon: 2.7761 });
  });

  it('rejects tampered, stale, far-away or foreign messages', () => {
    const ok = encodeStatus(status());
    expect(parseStatus(ok, at(15) + 13 * 60 * MINUTE, PARK)).toBeNull(); // too old
    expect(parseStatus(ok, at(14), PARK)).toBeNull(); // from the future
    expect(parseStatus(ok.replace('~dlp~', '~nowhere~'), at(15), PARK)).toBeNull();
    expect(parseStatus(ok.replace('48.8738,2.7713', '43.3,5.4'), at(15), PARK)).toBeNull(); // Marseille: not in the park
    expect(parseStatus(ok.replace('dlp-big-thunder', '..%2Fx'), at(15), PARK)).toBeNull();
    expect(parseStatus(ok.replace('Big%20Thunder', '%3Cscript%3E'), at(15), PARK)).toBeNull();
    expect(parseStatus(`${ok}~extra`, at(15), PARK)).toBeNull();
    expect(parseStatus(`#groupe=1~dlp~${'x'.repeat(2000)}`, at(15), PARK)).toBeNull();
    expect(parseStatus('#groupe=%E0%A4%A', at(15), PARK)).toBeNull();
  });

  it('reads back what was stored, nothing else', () => {
    expect(parseStoredStatus(status())).toEqual(status());
    expect(parseStoredStatus({ ...status(), name: 'a<b' })).toBeNull();
    expect(parseStoredStatus({ ...status(), place: { id: '../x', label: 'X', lat: 1, lon: 1 } })).toBeNull();
    const m = { place: status().place, at: at(16), minutes: 15, with: 'les ados' };
    expect(parseStoredMeeting(m)).toEqual(m);
    expect(parseStoredMeeting({ ...m, minutes: 1000 })).toBeNull();
  });

  it('writes messages people can read, the link last', () => {
    expect(statusText(status(), 'https://x/#groupe=1')).toBe('« les ados » : nous sommes à Big Thunder Mountain (15:00). Ensuite : Phantom Manor vers 15:40.\nPour nous voir sur la carte de ParcPilote : https://x/#groupe=1\nPas encore ParcPilote ? Le lien l’ouvre dans le navigateur, sans compte ni installation.');
    const m: MeetingProposal = { dest: 'dlp', from: 'les parents', place: status().place, at: at(16), minutes: 30 };
    expect(meetingText(m, 'L')).toContain('« les parents » propose un rendez-vous à 16:00 : Big Thunder Mountain (30 min ensemble)');
  });
});

describe('meeting by message', () => {
  const m: MeetingProposal = { dest: 'dlp', from: 'les parents', place: status().place, at: at(16), minutes: 30 };
  it('round-trips; past, too long or tampered proposals are refused', () => {
    expect(parseMeeting(encodeMeeting(m), at(15), PARK)).toEqual(m);
    expect(parseMeeting(encodeMeeting(m), at(16, 1), PARK)).toBeNull();
    expect(parseMeeting(encodeMeeting({ ...m, minutes: 500 }), at(15), PARK)).toBeNull();
    expect(parseMeeting(encodeMeeting(m).replace('~30', '~3'), at(15), PARK)).toBeNull();
  });
});

describe('AppStore with other groups', () => {
  let stores: AppStore[] = [];
  afterEach(() => {
    for (const s of stores) s.stop();
    stores = [];
  });
  async function demo(clock: { t: number }, storage = new MemoryStorage()) {
    const s = new AppStore({ storage, fetchFn: null, realNow: () => clock.t });
    stores.push(s);
    await s.refresh();
    s.saveProfile({ ...DEFAULT_PROFILE, size: 2, smallestHeightCm: 130, lunch: { ...DEFAULT_PROFILE.lunch, enabled: false }, dinner: { ...DEFAULT_PROFILE.dinner, enabled: false } });
    return { s, storage };
  }

  it('keeps the latest news of each group, without touching the plan', async () => {
    const clock = { t: at(15, 5) };
    const { s, storage } = await demo(clock);
    s.setWish('dlp-buzz', 'must');
    const plan = s.getState().plan;
    await s.receiveStatus(status());
    await s.receiveStatus(status({ at: at(14, 30), place: { id: null, label: 'Ailleurs', lat: 48.873, lon: 2.776 } })); // older, opened late
    await s.receiveStatus(status({ name: 'les filles', at: at(15) }));
    await s.receiveStatus(status({ dest: 'asterix', name: 'perdus' }));
    expect(s.getState().persisted.day.groups.map((g) => [g.name, g.place.label])).toEqual([
      ['les filles', 'Big Thunder Mountain'],
      ['les ados', 'Big Thunder Mountain'],
    ]);
    expect(s.getState().plan?.steps.map((x) => x.targetId)).toEqual(plan?.steps.map((x) => x.targetId));
    expect(loadState(storage, clock.t).day.groups).toHaveLength(2);
    s.forgetGroup('les ados');
    expect(s.getState().persisted.day.groups.map((g) => g.name)).toEqual(['les filles']);
    // A group in another park: nothing changes until the visitor agrees to switch.
    expect(s.getState().pendingPark).toMatchObject({ dest: 'asterix', status: { name: 'perdus' } });
    expect(s.getState().resort.def.id).toBe('dlp');
  });

  it('a phone that opens a message first switches to the park of the message and keeps the news', async () => {
    const clock = { t: at(15, 5) };
    const s = new AppStore({ storage: new MemoryStorage(), fetchFn: null, realNow: () => clock.t });
    stores.push(s);
    await s.refresh();
    const futuro = { lat: 46.668, lon: 0.3676 };
    const link = encodeStatus(status({ dest: 'futuroscope', place: { id: null, label: 'La Gyrotour', lat: 46.6695, lon: 0.3681 }, next: null }));
    // Checked against the park of the message, not the park on screen.
    expect(parseStatus(link, clock.t, PARK)).toBeNull();
    const msg = parseStatus(link, clock.t, (d) => (d === 'futuroscope' ? futuro : PARK));
    expect(msg?.place.label).toBe('La Gyrotour');
    await s.receiveStatus(msg);
    expect(s.getState().resort.def.id).toBe('futuroscope');
    expect(s.getState().persisted.day.groups.map((g) => g.name)).toEqual(['les ados']);
    expect(s.getState().pendingPark).toBeNull();
    expect(s.getState().persisted.settings.groupName).toBe('');
    await s.receiveStatus(null);
    expect(s.getState().alerts.some((a) => a.text.startsWith('Message de groupe illisible'))).toBe(true);
  });

  it('a visitor already set up chooses to follow the other group to its park', async () => {
    const clock = { t: at(15, 5) };
    const { s } = await demo(clock);
    s.setWish('dlp-buzz', 'must');
    const meeting = { dest: 'asterix' as const, from: 'les ados', place: { id: null, label: 'Entrée', lat: 49.135, lon: 2.571 }, at: at(16), minutes: 15 };
    await s.offerMeeting(meeting);
    expect(s.getState().pendingMeeting).toBeNull();
    expect(s.getState().pendingPark?.meeting).toEqual(meeting);
    await s.acceptPark();
    expect(s.getState().resort.def.id).toBe('asterix');
    expect(s.getState().pendingMeeting).toEqual(meeting);
    expect(s.getState().persisted.saved.dlp?.wishes).toEqual([['dlp-buzz', 'must']]);
  });

  it('sends where we are only with a name, and the next step with it', async () => {
    const clock = { t: at(15) };
    const { s } = await demo(clock);
    s.setWish('dlp-buzz', 'must');
    s.setWish('dlp-peter-pan', 'must');
    const choices = s.placeChoices();
    expect(choices[0]!.label).toMatch(/\(prochaine étape\)$/);
    expect(s.statusToSend(choices[0]!.key)).toBeNull();
    expect(s.setGroupName('<>')).toBe(false);
    expect(s.setGroupName(' les parents ')).toBe(true);
    const msg = s.statusToSend(choices[0]!.key)!;
    expect(msg).toMatchObject({ dest: 'dlp', name: 'les parents', at: at(15) });
    expect(msg.next?.label).not.toBe(msg.place.label);
    expect(parseStatus(encodeStatus(msg), at(15, 1), PARK)).toEqual({ ...msg, place: { ...msg.place, lat: Math.round(msg.place.lat * 1e4) / 1e4, lon: Math.round(msg.place.lon * 1e4) / 1e4 } });
  });

  it('a meeting goes into the plan like a show, then ends when « on s’est retrouvés »', async () => {
    const clock = { t: at(15) };
    const { s } = await demo(clock);
    s.setWish('dlp-buzz', 'must');
    s.setWish('dlp-peter-pan', 'must');
    expect(s.setMeeting({ place: status().place, at: at(15, 2), minutes: 15, with: 'les ados' })).toBe(false); // too soon
    await s.offerMeeting({ dest: 'dlp', from: 'les ados', place: status().place, at: at(16), minutes: 15 });
    expect(s.getState().persisted.day.meeting).toBeNull();
    s.answerMeeting(true);
    const step = s.getState().plan!.steps.find((x) => x.targetId === MEET_ID)!;
    expect(step.name).toBe('Rendez-vous avec « les ados » : Big Thunder Mountain');
    expect(step.startAt).toBe(at(16));
    expect(step.endAt).toBe(at(16, 15));
    expect(s.getState().catalog.has(MEET_ID)).toBe(false);
    s.setGroupName('les parents');
    expect(s.meetingToSend()).toMatchObject({ from: 'les parents', at: at(16), minutes: 15 });
    clock.t = at(16);
    s.tick();
    s.completeStep(s.getState().plan!.steps.find((x) => x.targetId === MEET_ID) ?? step);
    expect(s.getState().persisted.day.meeting).toBeNull();
    expect(s.getState().persisted.day.done).not.toContain(MEET_ID);
  });

  it('finishing together: what to settle, then one list for the whole group', async () => {
    const clock = { t: at(15) };
    const { s } = await demo(clock);
    s.setWish('dlp-indiana-jones', 'must');
    s.setWish('dlp-buzz', 'nice');
    const theirs = { dest: 'dlp' as const, wishes: [['dlp-buzz', 'must'], ['dlp-dumbo', 'nice'], ['dlp-autopia', 'nice']] as Array<[string, 'must' | 'nice']>, repeats: { 'dlp-dumbo': 2 } };
    const p = s.mergePreview(theirs, 5, 100)!;
    expect(p.both.map((x) => [x.id, x.priority])).toEqual([['dlp-buzz', 'must']]);
    expect(p.onlyTheirs.map((x) => x.id).sort()).toEqual(['dlp-autopia', 'dlp-dumbo']);
    expect(p.onlyMine).toEqual([]);
    expect(p.tooTall.map((x) => x.id)).toEqual(['dlp-indiana-jones']);
    expect(s.mergePreview({ ...theirs, dest: 'asterix' }, 5, 100)).toBeNull();
    // Late in the day, part of it no longer fits.
    clock.t = at(21, 45);
    s.tick();
    expect(s.mergePreview(theirs, 5, 100)!.wontFit.length).toBeGreaterThan(0);
    clock.t = at(15);
    s.tick();
    expect(s.applyMerge(theirs, 5, 100, new Set(['dlp-buzz', 'dlp-dumbo']))).toBe(true);
    const st = s.getState().persisted;
    expect(st.wishes).toEqual([['dlp-buzz', 'must'], ['dlp-dumbo', 'nice']]);
    expect(st.repeats).toEqual({ 'dlp-dumbo': 2 });
    expect(st.profile).toMatchObject({ size: 5, smallestHeightCm: 100 });
    expect(s.applyMerge(theirs, 99, 100, new Set())).toBe(false);
  });

  it('erases our group name and the day’s news with everything else', async () => {
    const clock = { t: at(15) };
    const { s, storage } = await demo(clock);
    s.setGroupName('les parents');
    await s.receiveStatus(status());
    s.forgetAll();
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });
});
