import { describe, expect, it } from "vitest";
import { IDEA_TEMPLATE } from "./idea-template";
import { ideaIsEmpty, parseIdea, serializeIdea } from "./ideaNote";

describe("発想ノート（IDEA.md を入力欄で）", () => {
  it("CLI の発想シートのひな形は、何も書いていなければ空として読む（説明文は中身にしない）", () => {
    const note = parseIdea(IDEA_TEMPLATE("テスト"));
    expect(ideaIsEmpty(note)).toBe(true);
    expect(note.others).toEqual([]);
  });

  it("ひな形に書き込んだ内容は、対応する欄に読む（見出しのかっこ書きは無視）", () => {
    const text = IDEA_TEMPLATE("郵便局")
      .replace("（一言だけでも、詳しく書いても構いません。ここだけでも使えます）", "夜だけ開く郵便局で手紙を届ける")
      .replace("## プレイヤーができること（任意）\n\n（プレイヤーや遊ぶ人ができること。操作や役割がない作品なら空欄で構いません）", "## プレイヤーができること（任意）\n\n町を歩いて手紙を渡す")
      .replace("## 世界のルール（任意）\n", "## 世界のルール（任意）\n\n夜だけ死者にも届く\n");
    const note = parseIdea(text);
    expect(note.fields.oneLine).toBe("夜だけ開く郵便局で手紙を届ける");
    expect(note.fields.play).toBe("町を歩いて手紙を渡す");
    expect(note.fields.world).toBe("夜だけ死者にも届く");
  });

  it("対応する欄のない見出し・見出しの前のメモは消さずに残し、書き直しても変わらない", () => {
    const text = "# 発想シート — x\n\n思いついたこと: 霧\n\n## ひとことで言うと\n\n霧の町\n\n## 発想ガチャ案\n\n- 舞台: 離島\n\n## ほかのメモ\n\n音楽は静かに\n";
    const note = parseIdea(text);
    expect(note.fields.oneLine).toBe("霧の町");
    expect(note.others).toEqual([{ heading: "発想ガチャ案", body: "- 舞台: 離島" }]);
    expect(note.memo).toBe("思いついたこと: 霧\n\n音楽は静かに");
    const again = parseIdea(serializeIdea(note, "x"));
    expect(again).toEqual(note);
  });

  it("空のノートは1行の案内だけになり、読み直しても空", () => {
    const text = serializeIdea({ fields: {}, memo: "", others: [] }, "新作");
    expect(text).toContain("# 発想ノート — 新作");
    expect(ideaIsEmpty(parseIdea(text))).toBe(true);
  });
});
