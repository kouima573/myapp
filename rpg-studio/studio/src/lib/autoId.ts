/**
 * IDを自動で作る: 作り手は名前だけ入れればよい。
 * - 英数字の名前はそのまま小文字に（"Moon Slime" → moon-slime）
 * - ひらがな・カタカナだけの名前はローマ字に（"つきのスライム" → tsukino-suraimu ではなく tsukinosuraimu）
 * - 漢字などを含む名前は「種類-番号」（monster-2）
 * どれも、すでにあるIDと重ならないように -2, -3… を付ける。
 */
const KANA: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o", か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko", さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to", な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no", は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo", や: "ya", ゆ: "yu", よ: "yo", ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro", わ: "wa", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go", ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo", だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo", ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po", ゔ: "vu",
  ぁ: "a", ぃ: "i", ぅ: "u", ぇ: "e", ぉ: "o", ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa",
};
const YOON: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o", ぇ: "e", ぃ: "i" };

/** Hiragana/katakana to romaji (Hepburn-ish, enough for an ID). Returns null if the text has other letters (kanji…). */
export function kanaToRomaji(text: string): string | null {
  const hira = Array.from(text.normalize("NFKC")).map(c => { const code = c.charCodeAt(0); return code >= 0x30a1 && code <= 0x30f6 ? String.fromCharCode(code - 0x60) : c; });
  let out = "";
  for (let i = 0; i < hira.length; i++) {
    const c = hira[i]!, next = hira[i + 1];
    if (c === "っ") { const r = next ? KANA[next] : undefined; if (r) out += r[0] === "c" ? "t" : r[0]; continue; }
    if (c === "ー") continue;
    if (next && YOON[next] && KANA[c] && !"ぁぃぅぇぉゃゅょ".includes(c)) {
      const base = KANA[c]!;
      const stem = base.endsWith("i") && base.length > 1 ? base.slice(0, -1) : base;
      out += /^(sh|ch|j)$/.test(stem) ? stem + YOON[next] : `${stem}y${YOON[next]}`;
      i++; continue;
    }
    if (KANA[c]) { out += KANA[c]; continue; }
    if (/[a-z0-9]/i.test(c)) { out += c.toLowerCase(); continue; }
    if (/[\s・_\-－‐]/.test(c)) { out += "-"; continue; }
    if (/[ぁ-んァ-ヶ]/.test(c)) continue;
    if (/[!-/:-@[-`{-~、。！？「」（）『』…〜]/.test(c)) continue;
    return null; // kanji or other scripts
  }
  return out;
}

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 24).replace(/-$/, "");

/** An ID for a new thing from its name. `taken(id)` says whether an id is already used. */
export function autoId(name: string, fallback: string, taken: (id: string) => boolean): string {
  const base = clean(kanaToRomaji(name.trim()) ?? "") || fallback;
  if (base !== fallback && !taken(base)) return base;
  for (let n = base === fallback ? 1 : 2; n < 10000; n++) { const id = `${base}-${n}`; if (!taken(id)) return id; }
  return `${base}-${Date.now()}`;
}

/** IDs the studio accepts (英小文字・数字・ハイフン). */
export const isIdText = (id: string) => /^[a-z0-9][a-z0-9-]*$/.test(id);
