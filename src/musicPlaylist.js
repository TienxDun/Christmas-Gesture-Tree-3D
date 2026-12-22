// Pure music-box playlist data and pitch utilities (zero DOM dependencies)

const SEMITONE_OFFSETS = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d)$/;
const AUDIO_EXT_RE = /\.(mp3|wav|m4a|ogg|flac|aac)$/i;

export function noteToFreq(noteName) {
  if (typeof noteName !== "string") return null;
  const trimmed = noteName.trim();
  if (!trimmed || trimmed.toUpperCase() === "R") return null;

  const match = NOTE_RE.exec(trimmed);
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const octave = Number(match[3]);

  let semitone = SEMITONE_OFFSETS[letter];
  if (accidental === "#") semitone += 1;
  else if (accidental === "b") semitone -= 1;

  const midi = (octave + 1) * 12 + semitone;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  return Number.isFinite(freq) && freq > 0 ? freq : null;
}

export function formatTrackTitle(fileName) {
  if (typeof fileName !== "string") return "Bản nhạc";
  const cleaned = fileName
    .trim()
    .replace(AUDIO_EXT_RE, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Bản nhạc";
}

function s(note, beats, bass = null, chord = null) {
  const step = { note, beats };
  if (bass) step.bass = bass;
  if (chord && chord.length > 0) step.chord = chord;
  return step;
}

export const BUILTIN_TRACKS = [
  {
    id: "we-wish-you",
    title: "We Wish You a Merry Christmas",
    subtitle: "Nhịp nhanh, tưng bừng · 148 BPM",
    bpm: 148,
    loopsBeforeNext: 2,
    steps: [
      s("D4", 1),
      s("G4", 1, "G2", ["B2", "D3"]), s("G4", 0.5), s("A4", 0.5), s("G4", 0.5), s("F#4", 0.5),
      s("E4", 1, "C3", ["E3", "G3"]), s("E4", 1), s("E4", 1),
      s("A4", 1, "A2", ["C3", "E3"]), s("A4", 0.5), s("B4", 0.5), s("A4", 0.5), s("G4", 0.5),
      s("F#4", 1, "D3", ["F#3", "A3"]), s("D4", 1), s("D4", 1),
      s("B4", 1, "G2", ["B2", "D3"]), s("B4", 0.5), s("C5", 0.5), s("B4", 0.5), s("A4", 0.5),
      s("G4", 1, "E3", ["G3", "B3"]), s("E4", 1), s("D4", 0.5), s("D4", 0.5),
      s("E4", 1, "C3", ["E3", "G3"]), s("A4", 1, "D3", ["F#3", "A3"]), s("F#4", 1),
      s("G4", 2, "G2", ["B2", "D3", "G3"]), s("D4", 1),
      s("G4", 1, "G2", ["B2", "D3"]), s("G4", 1), s("G4", 1),
      s("F#4", 2, "D3", ["F#3", "A3"]), s("F#4", 1),
      s("G4", 1, "G2", ["B2", "D3"]), s("F#4", 1), s("E4", 1),
      s("D4", 2, "D3", ["F#3", "A3"]), s("A4", 1),
      s("B4", 1, "G2", ["B2", "D3"]), s("A4", 1), s("G4", 1),
      s("D5", 1, "D3", ["F#3", "A3"]), s("D4", 1), s("D4", 0.5), s("D4", 0.5),
      s("E4", 1, "C3", ["E3", "G3"]), s("A4", 1, "D3", ["F#3", "A3"]), s("F#4", 1),
      s("G4", 3, "G2", ["B2", "D3", "G3"]),
      s(null, 1),
    ],
  },
  {
    id: "jingle-bells",
    title: "Jingle Bells",
    subtitle: "Rộn ràng, vui tươi · 152 BPM",
    bpm: 152,
    loopsBeforeNext: 2,
    steps: [
      // Chorus
      s("E5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 2, "G2", ["E3", "G3"]),
      s("E5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 2, "G2", ["E3", "G3"]),
      s("E5", 1, "C3", ["G3", "C4"]), s("G5", 1), s("C5", 1.5), s("D5", 0.5),
      s("E5", 4, "C3", ["E3", "G3", "C4"]),
      s("F5", 1, "F3", ["A3", "C4"]), s("F5", 1), s("F5", 1.5), s("F5", 0.5),
      s("F5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 1), s("E5", 0.5), s("E5", 0.5),
      s("E5", 1, "D3", ["F#3", "A3"]), s("D5", 1), s("D5", 1), s("E5", 1),
      s("D5", 2, "G2", ["B2", "D3"]), s("G5", 2, "G2", ["B2", "F3"]),
      s("E5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 2, "G2", ["E3", "G3"]),
      s("E5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 2, "G2", ["E3", "G3"]),
      s("E5", 1, "C3", ["G3", "C4"]), s("G5", 1), s("C5", 1.5), s("D5", 0.5),
      s("E5", 4, "C3", ["E3", "G3", "C4"]),
      s("F5", 1, "F3", ["A3", "C4"]), s("F5", 1), s("F5", 1.5), s("F5", 0.5),
      s("F5", 1, "C3", ["E3", "G3"]), s("E5", 1), s("E5", 1), s("E5", 0.5), s("E5", 0.5),
      s("G5", 1, "G2", ["B2", "D3"]), s("G5", 1), s("F5", 1), s("D5", 1),
      s("C5", 4, "C3", ["E3", "G3", "C4"]),
      // Verse (bouncy dash through the snow)
      s("G4", 1, "C3", ["E3", "G3"]), s("E5", 1), s("D5", 1), s("C5", 1),
      s("G4", 3, "C3", ["E3", "G3"]), s("G4", 1),
      s("G4", 1, "C3", ["E3", "G3"]), s("E5", 1), s("D5", 1), s("C5", 1),
      s("A4", 4, "F3", ["A3", "C4"]),
      s("A4", 1, "F3", ["A3", "C4"]), s("F5", 1), s("E5", 1), s("D5", 1),
      s("B4", 3, "G2", ["B2", "F3"]), s("G4", 1),
      s("G5", 1, "G2", ["B2", "D3"]), s("G5", 1), s("F5", 1), s("D5", 1),
      s("E5", 3, "C3", ["E3", "G3"]), s(null, 1),
      s("G4", 1, "C3", ["E3", "G3"]), s("E5", 1), s("D5", 1), s("C5", 1),
      s("G4", 4, "C3", ["E3", "G3"]),
      s("G4", 1, "C3", ["E3", "G3"]), s("E5", 1), s("D5", 1), s("C5", 1),
      s("A4", 3, "F3", ["A3", "C4"]), s("A4", 1),
      s("A4", 1, "F3", ["A3", "C4"]), s("F5", 1), s("E5", 1), s("D5", 1),
      s("G5", 1, "G2", ["B2", "F3"]), s("G5", 1), s("G5", 1), s("G5", 1),
      s("A5", 1, "G2", ["B2", "F3"]), s("G5", 1), s("F5", 1), s("D5", 1),
      s("C5", 3.5, "C3", ["E3", "G3", "C4"]), s(null, 0.5),
    ],
  },
  {
    id: "deck-the-halls",
    title: "Deck the Halls",
    subtitle: "Fa la la · Sôi động, lễ hội · 148 BPM",
    bpm: 148,
    loopsBeforeNext: 2,
    steps: [
      s("G5", 1.5, "C3", ["E3", "G3"]), s("F5", 0.5), s("E5", 1), s("D5", 1),
      s("C5", 1, "C3", ["E3", "G3"]), s("D5", 1), s("E5", 1), s("C5", 1),
      s("D5", 0.5, "G2", ["B2", "F3"]), s("E5", 0.5), s("F5", 0.5), s("D5", 0.5),
      s("E5", 1.5, "C3", ["E3", "G3"]), s("D5", 0.5),
      s("C5", 1, "G2", ["B2", "D3"]), s("B4", 1), s("C5", 2, "C3", ["E3", "G3"]),

      s("G5", 1.5, "C3", ["E3", "G3"]), s("F5", 0.5), s("E5", 1), s("D5", 1),
      s("C5", 1, "C3", ["E3", "G3"]), s("D5", 1), s("E5", 1), s("C5", 1),
      s("D5", 0.5, "G2", ["B2", "F3"]), s("E5", 0.5), s("F5", 0.5), s("D5", 0.5),
      s("E5", 1.5, "C3", ["E3", "G3"]), s("D5", 0.5),
      s("C5", 1, "G2", ["B2", "D3"]), s("B4", 1), s("C5", 2, "C3", ["E3", "G3"]),

      s("D5", 1.5, "G2", ["B2", "D3"]), s("E5", 0.5), s("F5", 1), s("D5", 1),
      s("E5", 1.5, "C3", ["E3", "G3"]), s("F5", 0.5), s("G5", 1), s("D5", 1),
      s("E5", 0.5, "D3", ["F#3", "A3"]), s("F#5", 0.5), s("G5", 1),
      s("A5", 0.5, "G2", ["B2", "D3"]), s("G5", 0.5), s("F#5", 1),
      s("G5", 2, "G2", ["B2", "D3"]), s(null, 0.5), s(null, 1.5),

      s("G5", 1.5, "C3", ["E3", "G3"]), s("F5", 0.5), s("E5", 1), s("D5", 1),
      s("C5", 1, "C3", ["E3", "G3"]), s("D5", 1), s("E5", 1), s("C5", 1),
      s("A5", 0.5, "F3", ["A3", "C4"]), s("A5", 0.5), s("A5", 0.5), s("A5", 0.5),
      s("G5", 1.5, "C3", ["E3", "G3"]), s("F5", 0.5),
      s("E5", 1, "G2", ["B2", "D3"]), s("D5", 1), s("C5", 3, "C3", ["E3", "G3", "C4"]),
      s(null, 1),
    ],
  },
  {
    id: "joy-to-the-world",
    title: "Joy to the World",
    subtitle: "Hân hoan, rực rỡ · 138 BPM",
    bpm: 138,
    loopsBeforeNext: 2,
    steps: [
      s("C5", 2, "C3", ["E3", "G3"]), s("B4", 1.5), s("A4", 0.5),
      s("G4", 3, "C3", ["E3", "G3"]), s("F4", 1),
      s("E4", 2, "F3", ["A3", "C4"]), s("D4", 2, "G2", ["B2", "F3"]),
      s("C4", 3, "C3", ["E3", "G3", "C4"]), s("G4", 1),
      s("A4", 3, "F3", ["A3", "C4"]), s("A4", 1),
      s("B4", 3, "G2", ["B2", "D3"]), s("B4", 1),
      s("C5", 3, "C3", ["E3", "G3", "C4"]), s("C5", 1),
      s("C5", 1, "C3", ["E3", "G3"]), s("B4", 1), s("A4", 1), s("G4", 1),
      s("G4", 1.5, "C3", ["E3", "G3"]), s("F4", 0.5), s("E4", 1), s("C5", 1),
      s("C5", 1, "C3", ["E3", "G3"]), s("B4", 1), s("A4", 1), s("G4", 1),
      s("G4", 1.5, "C3", ["E3", "G3"]), s("F4", 0.5), s("E4", 1), s("E4", 1),
      s("E4", 1, "C3", ["E3", "G3"]), s("E4", 1), s("E4", 1), s("E4", 0.5), s("F4", 0.5),
      s("G4", 3, "C3", ["E3", "G3"]), s("F4", 0.5), s("E4", 0.5),
      s("D4", 1, "G2", ["B2", "D3"]), s("D4", 1), s("D4", 1), s("D4", 0.5), s("E4", 0.5),
      s("F4", 3, "G2", ["B2", "F3"]), s("E4", 0.5), s("D4", 0.5),
      s("C4", 1, "C3", ["E3", "G3"]), s("C5", 2), s("A4", 1),
      s("G4", 1.5, "F3", ["A3", "C4"]), s("F4", 0.5), s("E4", 1), s("F4", 1),
      s("E4", 2, "G2", ["B2", "D3"]), s("D4", 2),
      s("C4", 3.5, "C3", ["E3", "G3", "C4"]), s(null, 0.5),
    ],
  },
  {
    id: "up-on-the-housetop",
    title: "Up on the Housetop",
    subtitle: "Vui nhộn, tinh nghịch · 156 BPM",
    bpm: 156,
    loopsBeforeNext: 2,
    steps: [
      s("G4", 1, "C3", ["E3", "G3"]), s("G4", 0.5), s("A4", 0.5), s("G4", 1), s("E4", 1),
      s("C4", 1, "C3", ["E3", "G3"]), s("E4", 1), s("G4", 2),
      s("A4", 1, "F3", ["A3", "C4"]), s("A4", 1), s("G4", 1), s("E4", 1),
      s("D4", 1, "G2", ["B2", "D3"]), s("G4", 1), s("G4", 2),
      s("G4", 1, "C3", ["E3", "G3"]), s("G4", 0.5), s("A4", 0.5), s("G4", 1), s("E4", 1),
      s("C4", 1, "C3", ["E3", "G3"]), s("E4", 1), s("G4", 2),
      s("A4", 1, "F3", ["A3", "C4"]), s("A4", 1), s("G4", 1), s("E4", 1),
      s("D4", 1, "G2", ["B2", "F3"]), s("G4", 1), s("C4", 2, "C3", ["E3", "G3"]),
      // Ho, ho, ho! Who wouldn't go?
      s("F4", 2, "F3", ["A3", "C4"]), s("F4", 1), s("A4", 1),
      s("G4", 2, "C3", ["E3", "G3"]), s("G4", 1), s("E4", 1),
      s("D4", 2, "G2", ["B2", "D3"]), s("D4", 1), s("F4", 1),
      s("E4", 2, "C3", ["E3", "G3"]), s("G4", 2),
      s("G4", 1, "C3", ["E3", "G3"]), s("G4", 0.5), s("A4", 0.5), s("G4", 1), s("E4", 1),
      s("C4", 1, "C3", ["E3", "G3"]), s("E4", 1), s("G4", 2),
      s("A4", 1, "F3", ["A3", "C4"]), s("A4", 0.5), s("A4", 0.5), s("G4", 1), s("F4", 1),
      s("D4", 1, "G2", ["B2", "F3"]), s("G4", 1), s("C4", 3, "C3", ["E3", "G3", "C4"]),
      s(null, 1),
    ],
  },
  {
    id: "carol-of-the-bells",
    title: "Carol of the Bells",
    subtitle: "Nhanh, cuốn hút · 168 BPM",
    bpm: 168,
    loopsBeforeNext: 2,
    steps: [
      // Iconic 3/4 ostinato
      s("C5", 1, "A2", ["E3", "A3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),
      s("C5", 1, "A2", ["E3", "A3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),
      s("C5", 1, "G2", ["D3", "G3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),
      s("C5", 1, "F2", ["C3", "F3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),

      // Rising melody
      s("E5", 1, "A2", ["E3", "C4"]), s("D5", 0.5), s("E5", 0.5), s("C5", 1),
      s("E5", 1, "G2", ["D3", "B3"]), s("D5", 0.5), s("E5", 0.5), s("C5", 1),
      s("E5", 1, "F2", ["C3", "A3"]), s("D5", 0.5), s("E5", 0.5), s("C5", 1),
      s("E5", 1, "E2", ["B2", "G#3"]), s("D5", 0.5), s("E5", 0.5), s("C5", 1),

      // Climax cascade
      s("A5", 1, "A2", ["E3", "A3"]), s("A5", 0.5), s("A5", 0.5), s("G5", 0.5), s("F5", 0.5),
      s("E5", 1, "G2", ["D3", "G3"]), s("E5", 0.5), s("E5", 0.5), s("D5", 0.5), s("C5", 0.5),
      s("D5", 1, "F2", ["C3", "F3"]), s("D5", 0.5), s("D5", 0.5), s("C5", 0.5), s("B4", 0.5),
      s("C5", 1, "E2", ["B2", "G#3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),

      // Fast upward run
      s("E4", 0.5, "E2", ["B2"]), s("F#4", 0.5), s("G#4", 0.5), s("A4", 0.5), s("B4", 0.5), s("C5", 0.5),
      s("D5", 1, "E2", ["G#3"]), s("E5", 1), s("D5", 0.5), s("C5", 0.5),

      // Ringing return
      s("C5", 1, "A2", ["E3", "A3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),
      s("C5", 1, "A2", ["E3", "A3"]), s("B4", 0.5), s("C5", 0.5), s("A4", 1),
      s("A4", 2.5, "A2", ["E3", "A3", "C4"]), s(null, 0.5),
    ],
  },
];
