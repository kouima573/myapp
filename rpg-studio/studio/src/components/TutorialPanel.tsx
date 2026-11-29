import { useEffect, useState } from "react";
import { CheckCircle2, Circle, GraduationCap, RotateCcw } from "lucide-react";
import type { GameContent } from "@rpg/schema";
import type { ProjectStore } from "../lib/useProject";
import { ideaIsEmpty, parseIdea } from "../../../packages/cli/src/ideaNote";
import PanelIntro from "./PanelIntro";

/**
 * はじめての5分 (roadmap 004): a short guided quest through the studio, starting from the idea. Each step checks the
 * project itself (compared with how it was when the tutorial started), so it ticks off by doing — no quiz, no extra files.
 */
interface Baseline { at: number; placed: number; sprite: string; music: number }

const count = (content: GameContent): Omit<Baseline, "at"> => ({
  placed: Object.values(content.maps).reduce((n, m) => n + m.npcs.length + m.interactables.length + m.entities.length + m.portals.length, 0),
  sprite: content.project.player.sprite ?? "",
  music: Object.values(content.maps).filter(m => m.bgm).length + content.assets.assets.filter(a => a.kind === "song" || a.kind === "bgm").length,
});
const stamp = (key: string) => { try { return Number(localStorage.getItem(key) ?? 0); } catch { return 0; } };

export default function TutorialPanel({ store, content, onGo }: { store: ProjectStore; content: GameContent; onGo: (section: string) => void }) {
  const key = `rpg-studio:tutorial2:${content.project.id}`;
  const [base, setBase] = useState<Baseline | null>(() => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } });
  const start = () => { const b = { at: Date.now(), ...count(content) }; setBase(b); try { localStorage.setItem(key, JSON.stringify(b)); } catch { /* optional */ } };
  useEffect(() => { if (!base) start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const now = count(content);
  const b = base ?? { at: Date.now(), ...now };
  const steps: Array<{ title: string; how: string; done: boolean; go: string; label: string }> = [
    { title: "発想をひとこと書く", how: "「発想」の「ひとことで言うと」に、作りたいゲームを1行。書いた言葉に合う部品が出てきます。", done: !ideaIsEmpty(parseIdea(store.texts["IDEA.md"] ?? "")), go: "idea", label: "発想へ" },
    { title: "しかけ箱で何か置く", how: "「マップ」の上の道具でプレゼントの形（しかけ箱・J）を選び、置きたい物（話す人・宝箱・鍵の扉・お店…）を選んで地図をクリック。", done: now.placed > b.placed, go: "map", label: "マップへ" },
    { title: "セリフを自分の言葉にする", how: "「マップ」で置いた人をクリックし、右側の「セリフ」を書き換える。", done: stamp(`rpg-studio:lines-edited:${content.project.id}`) > b.at, go: "map", label: "マップへ" },
    { title: "主人公の見た目を選ぶ", how: "「絵と音」の「キャラ・敵・タイルを作る」で、画風の見本を入れるか、部品を選んでキャラクターを作る（「主人公の見た目にする」）。", done: now.sprite !== b.sprite, go: "character", label: "絵と音へ" },
    { title: "音楽を付ける", how: "「絵と音」の「音楽」にある「おまかせ作曲」で場面を選んで曲を作り、このマップで流す。", done: now.music > b.music, go: "song", label: "音楽へ" },
    { title: "試遊で遊んでみる", how: "「試遊」で歩いて、置いた人に Enter（決定）で話しかける。", done: stamp(`rpg-studio:played:${content.project.id}`) > b.at, go: "play", label: "試遊へ" },
  ];
  const done = steps.filter(s => s.done).length;
  return <div className="panel-page tutorial-panel">
    <h2><GraduationCap size={18} /> はじめての5分</h2>
    <PanelIntro>発想から、遊べる1場面までを6つの手順で。やると自動でチェックが付きます。順番どおりでなくても、飛ばしても大丈夫です。</PanelIntro>
    <div className="tutorial-progress"><div style={{ width: `${(done / steps.length) * 100}%` }} /></div>
    <p>{done === steps.length ? "🎉 全部できました！ あとは発想のままに、部品を足していきましょう。" : `${done} / ${steps.length}`}</p>
    <ol className="tutorial-steps">
      {steps.map((s, i) => <li key={i} className={s.done ? "is-done" : ""}>
        {s.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
        <div><b>{s.title}</b><div className="small muted">{s.how}</div></div>
        {!s.done && <button className="button" onClick={() => onGo(s.go)}>{s.label}</button>}
      </li>)}
    </ol>
    <button className="button" onClick={start}><RotateCcw size={13} /> 最初からやり直す</button>
  </div>;
}
