// Owl Post Club – odalar, binalar ve dizi takvimi. Site bu listeyi /api/rooms'tan okur, ayrıca bir kopyası yok.
// Saatler UTC. Bölüm odaları yayından 1 saat önce açılır ve sonra açık kalır.

export const HOUSES = {
  G: { name: 'Gryffindor', color: '#C0453A' },
  S: { name: 'Slytherin', color: '#3E8E5E' },
  R: { name: 'Ravenclaw', color: '#4A72C4' },
  H: { name: 'Hufflepuff', color: '#D9B23C' }
};

// Sezon 1: 25 Aralık'ta 1–2. bölüm, sonra pazar 20:00 ET (= pazartesi 01:00 UTC) her hafta bir bölüm, final 7 Şubat.
export const EPISODES = [
  { ep: 1, label: 'Episodes 1–2', airs: '2026-12-25T08:00:00Z', covers: 2 },
  { ep: 3, label: 'Episode 3', airs: '2027-01-04T01:00:00Z' },
  { ep: 4, label: 'Episode 4', airs: '2027-01-11T01:00:00Z' },
  { ep: 5, label: 'Episode 5', airs: '2027-01-18T01:00:00Z' },
  { ep: 6, label: 'Episode 6', airs: '2027-01-25T01:00:00Z' },
  { ep: 7, label: 'Episode 7', airs: '2027-02-01T01:00:00Z' },
  { ep: 8, label: 'Episode 8 · finale', airs: '2027-02-08T01:00:00Z' }
];

// Spoiler seviyesi: 0 = herkese açık, 1..8 = o bölüme kadar izleyenler, 99 = kitapları okuyanlar.
export const BOOKS = 99;

export function roomList() {
  const rooms = [
    { id: 'hall', name: 'Great Hall', desc: 'Everyone, any topic. No spoilers past the latest episode.', kind: 'open', sp: 0 },
    { id: 'theories', name: 'Theories & predictions', desc: 'Casting, changes from the books, what comes next.', kind: 'open', sp: 0 },
    { id: 'books', name: 'Book readers’ corner', desc: 'Book spoilers allowed. Hidden from people who have not read them.', kind: 'open', sp: BOOKS }
  ];
  for (const e of EPISODES) {
    const top = e.ep + (e.covers ? e.covers - 1 : 0);
    rooms.push({
      id: 'ep' + e.ep, name: (e.ep === 1 ? 'Premiere night · ' : 'Episode night · ') + e.label,
      desc: 'Live chat while it airs. Hidden from anyone who has not watched it yet.',
      kind: 'episode', sp: top, opens: Date.parse(e.airs) - 3600 * 1000, airs: Date.parse(e.airs)
    });
  }
  for (const [k, h] of Object.entries(HOUSES)) {
    rooms.push({ id: 'house-' + k, name: h.name + ' common room', desc: 'Only for ' + h.name + ' members.', kind: 'house', house: k, sp: 0 });
  }
  return rooms;
}

export function findRoom(id) { return roomList().find((r) => r.id === id) || null; }
export function roomOpen(room, now) { return !room.opens || now >= room.opens; }
