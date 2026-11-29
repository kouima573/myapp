import { useState } from "react";
import { Wand2 } from "lucide-react";
import type { GameContent } from "@rpg/schema";
import CharacterMakerPanel from "./CharacterMakerPanel";
import MonsterMakerSection from "./MonsterMakerSection";
import TileMakerSection from "./TileMakerSection";
import BackgroundMakerSection from "./BackgroundMakerSection";
import HeroSamplesSection from "./HeroSamplesSection";
import AiTidySection from "./AiTidySection";
import type { ProjectStore } from "../lib/useProject";
import PanelIntro from "./PanelIntro";

type Tab = "heroes" | "character" | "monster" | "tiles" | "background" | "ai";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "heroes", label: "画風の見本（主人公）" }, { id: "character", label: "キャラクター・顔グラフィック" }, { id: "monster", label: "敵・モンスター" },
  { id: "tiles", label: "タイル" }, { id: "background", label: "戦闘背景" }, { id: "ai", label: "AIで作った絵を取り込む" },
];

/** 素材作り: 内蔵ジェネレーターの部品を選んで、キャラクター・敵・タイルを作る。作ったものは自作扱い（MIT）で、ゲームにも素材パックにも使える。 */
export default function AssetMakerPanel({ store, content }: { store: ProjectStore; content: GameContent }) {
  const [tab, setTab] = useState<Tab>("heroes");
  return <div className="panel-page asset-maker">
    <h2><Wand2 size={18} /> 素材作り</h2>
    <PanelIntro>画風ごとの主人公の見本を入れる・部品や色を選んでキャラクター・敵・タイル・戦闘背景を作る・ChatGPT などで作った絵を整えて取り込む、ができます。部品を選んで作った絵は内蔵ジェネレーター製なので、売るのも素材として配るのも自由です。AIで作った絵は、使ったサービスの規約に従います。</PanelIntro>
    <div className="chips" role="tablist">{TABS.map(t => <button key={t.id} role="tab" aria-selected={tab === t.id} className={`chip ${tab === t.id ? "is-on" : ""}`} onClick={() => setTab(t.id)}>{t.label}</button>)}</div>
    {tab === "heroes" && <HeroSamplesSection store={store} content={content} />}
    {tab === "ai" && <AiTidySection store={store} content={content} />}
    {tab === "character" && <CharacterMakerPanel store={store} content={content} />}
    {tab === "monster" && <MonsterMakerSection store={store} content={content} />}
    {tab === "tiles" && <TileMakerSection store={store} content={content} />}
    {tab === "background" && <BackgroundMakerSection store={store} content={content} />}
  </div>;
}
