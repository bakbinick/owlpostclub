// NekoNext sohbet küfür filtresi (TR / EN / RU). Kelimeyi silmez, ilk harfi bırakıp gerisini * yapar: "s*****".
// Sunucuda çalışır; herkes aynı temizlenmiş mesajı görür.

// Kelime bu köklerle BAŞLIYORSA filtrelenir (masum kelimelerin başında geçmeyen kökler)
const ROOTS = [
  'orospu', 'siktir', 'sikerim', 'sikeyim', 'sikim', 'sikik', 'sikiş', 'yarrak', 'yarak', 'amcık', 'amına',
  'pezevenk', 'kahpe', 'gavat', 'götveren', 'yavşak', 'şerefsiz', 'puşt', 'kaltak',
  'fuck', 'motherfuck', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'whore', 'slut', 'asshole', 'dickhead', 'retard',
  'бля', 'хуй', 'хуе', 'пизд', 'ебат', 'ебан', 'ёбан', 'еба', 'сука', 'суки', 'мудак', 'пидор', 'шлюх'
];
// Sadece kelimenin TAMAMI buysa filtrelenir (başka kelimelerin içinde masumca geçenler: "göt"ürmek, "sik"ke…)
const WORDS = new Set([
  'amk', 'aq', 'mk', 'piç', 'sik', 'göt', 'ibne', 'oç', 'oc', 'amq', 'sg', 'siktirgit',
  'dick', 'pussy', 'bastard', 'fag', 'stfu',
  'хер', 'жопа', 'сучка'
]);
const LEET = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', '$': 's', '!': 'i' };

function norm(w) {
  let s = w.toLocaleLowerCase('tr');
  s = s.replace(/[0-9@$!]/g, (c) => LEET[c] || c);
  s = s.replace(/(.)\1{2,}/g, '$1$1');           // "siiiiktir" → "siiktir"
  return s;
}
function bad(w) {
  const s = norm(w);
  if (!s) return false;
  const squeezed = s.replace(/(.)\1+/g, '$1');      // "siiktir" → "siktir"
  // Büyük harfle yazılınca Türkçe küçültme I→ı yapar ("SIKTIR" → "sıktır"): noktasız hâlini de dene
  for (const v of [s, squeezed, s.replace(/ı/g, 'i'), squeezed.replace(/ı/g, 'i')]) {
    if (WORDS.has(v)) return true;
    for (const r of ROOTS) if (v.startsWith(r)) return true;
  }
  return false;
}

export function cleanChat(text) {
  return String(text).replace(/[\p{L}0-9@$!]+/gu, (w) => (bad(w) ? w[0] + '*'.repeat(Math.max(2, [...w].length - 1)) : w));
}
