// Character map for Arabic glyphs: [Isolated, End, Middle, Beginning]
const ARABIC_GLYPHS: Record<number, [number, number, number, number]> = {
  0x0621: [0xFE80, 0xFE80, 0xFE80, 0xFE80], // Hamza
  0x0622: [0xFE81, 0xFE82, 0xFE82, 0xFE81], // Alif Madda
  0x0623: [0xFE83, 0xFE84, 0xFE84, 0xFE83], // Alif Hamza Above
  0x0624: [0xFE85, 0xFE86, 0xFE86, 0xFE85], // Waw Hamza Above
  0x0625: [0xFE87, 0xFE88, 0xFE88, 0xFE87], // Alif Hamza Below
  0x0626: [0xFE89, 0xFE8A, 0xFE8B, 0xFE8C], // Yeh Hamza Above
  0x0627: [0xFE8D, 0xFE8E, 0xFE8E, 0xFE8D], // Alif
  0x0628: [0xFE8F, 0xFE90, 0xFE92, 0xFE91], // Baa
  0x0629: [0xFE93, 0xFE94, 0xFE94, 0xFE93], // Teh Marbuta
  0x062A: [0xFE95, 0xFE96, 0xFE98, 0xFE97], // Teh
  0x062B: [0xFE99, 0xFE9A, 0xFE9C, 0xFE9B], // Theh
  0x062C: [0xFE9D, 0xFE9E, 0xFEA0, 0xFE9F], // Jeem
  0x062D: [0xFEA1, 0xFEA2, 0xFEA4, 0xFEA3], // Haa
  0x062E: [0xFEA5, 0xFEA6, 0xFEA8, 0xFEA7], // Khaa
  0x062F: [0xFEA9, 0xFEAA, 0xFEAA, 0xFEA9], // Dal
  0x0630: [0xFEAB, 0xFEAC, 0xFEAC, 0xFEAB], // Thal
  0x0631: [0xFEAD, 0xFEAE, 0xFEAE, 0xFEAD], // Ra
  0x0632: [0xFEAF, 0xFEB0, 0xFEB0, 0xFEAF], // Zay
  0x0633: [0xFEB1, 0xFEB2, 0xFEB4, 0xFEB3], // Seen
  0x0634: [0xFEB5, 0xFEB6, 0xFEB8, 0xFEB7], // Sheen
  0x0635: [0xFEB9, 0xFEBA, 0xFEBC, 0xFEBB], // Saad
  0x0636: [0xFEBD, 0xFEBE, 0xFEC0, 0xFEBF], // Daad
  0x0637: [0xFEC1, 0xFEC2, 0xFEC4, 0xFEC3], // Taa
  0x0638: [0xFEC5, 0xFEC6, 0xFEC8, 0xFEC7], // Dhaa
  0x0639: [0xFEC9, 0xFECA, 0xFECC, 0xFECB], // Ain
  0x063A: [0xFECD, 0xFECE, 0xFED0, 0xFECF], // Ghain
  0x0641: [0xFED1, 0xFED2, 0xFED4, 0xFED3], // Faa
  0x0642: [0xFED5, 0xFED6, 0xFED8, 0xFED7], // Qaaf
  0x0643: [0xFED9, 0xFEDA, 0xFEDC, 0xFEDB], // Kaaf
  0x0644: [0xFEDD, 0xFEDE, 0xFEE0, 0xFEDF], // Laam
  0x0645: [0xFEE1, 0xFEE2, 0xFEE4, 0xFEE3], // Meem
  0x0646: [0xFEE5, 0xFEE6, 0xFEE8, 0xFEE7], // Noon
  0x0647: [0xFEE9, 0xFEEA, 0xFEEC, 0xFEEB], // Haa
  0x0648: [0xFEED, 0xFEEE, 0xFEEE, 0xFEED], // Waw
  0x0649: [0xFEEF, 0xFEF0, 0xFEF0, 0xFEEF], // Alef Maksura
  0x064A: [0xFEF1, 0xFEF2, 0xFEF4, 0xFEF3], // Yeh

  // Lam-Alif Ligatures (Pre-computed in context)
  0xFEFB: [0xFEFB, 0xFEFC, 0xFEFC, 0xFEFB], // Laam-Alif Isolated
  0xFEF9: [0xFEF9, 0xFEFA, 0xFEFA, 0xFEF9], // Laam-Alif Madda Isolated
  0xFEF5: [0xFEF5, 0xFEF6, 0xFEF6, 0xFEF5], // Laam-Alif Hamza Above Isolated
  0xFEF7: [0xFEF7, 0xFEF8, 0xFEF8, 0xFEF7], // Laam-Alif Hamza Below Isolated
};

function connectsToNext(code: number): boolean {
  if (!ARABIC_GLYPHS[code]) return false;
  const rightOnly = [
    0x0621, 0x0622, 0x0623, 0x0624, 0x0625, 0x0627, 0x062F, 0x0630, 0x0631, 0x0632, 0x0648, 0x0649, 0x0629,
    0xFEFB, 0xFEF9, 0xFEF5, 0xFEF7
  ];
  return !rightOnly.includes(code);
}

function connectsToPrev(code: number): boolean {
  return !!ARABIC_GLYPHS[code];
}

function applyLamAlifLigatures(text: string): string {
  return text
    .replace(/\u0644\u0627/g, "\uFEFB")
    .replace(/\u0644\u0622/g, "\uFEF9")
    .replace(/\u0644\u0623/g, "\uFEF5")
    .replace(/\u0644\u0625/g, "\uFEF7");
}

export function reshapeArabicText(text: string): string {
  const processedText = applyLamAlifLigatures(text);
  const chars = Array.from(processedText);
  const shapedCodes: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    const code = char.charCodeAt(0);
    const glyph = ARABIC_GLYPHS[code];

    if (!glyph) {
      shapedCodes.push(code);
      continue;
    }

    const prevCode = i > 0 ? chars[i - 1].charCodeAt(0) : 0;
    const nextCode = i < chars.length - 1 ? chars[i + 1].charCodeAt(0) : 0;

    const connectsPrev = i > 0 && connectsToNext(prevCode) && connectsToPrev(code);
    const connectsNext = i < chars.length - 1 && connectsToPrev(nextCode) && connectsToNext(code);

    let formIndex = 0; // Isolated
    if (connectsPrev && connectsNext) {
      formIndex = 2; // Medial
    } else if (connectsPrev) {
      formIndex = 1; // Final
    } else if (connectsNext) {
      formIndex = 3; // Initial
    }

    shapedCodes.push(glyph[formIndex]);
  }

  return String.fromCharCode(...shapedCodes);
}

export function processBidiText(text: string): string {
  if (!text) return "";
  
  // Split on Arabic blocks + spaces to preserve word-level reversing
  const arabicRegex = /([\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\s]+)/g;
  const parts = text.split(arabicRegex);
  
  return parts
    .map((part) => {
      if (/[\u0600-\u06FF]/.test(part)) {
        const shaped = reshapeArabicText(part);
        return Array.from(shaped).reverse().join("");
      }
      return part;
    })
    .join("");
}
