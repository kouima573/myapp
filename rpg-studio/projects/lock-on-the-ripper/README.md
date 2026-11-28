# lock-on the ripper

このフォルダはRPGランナー用の技術的な土台です。発想や作業の依頼は自由な形で始められます。[IDEA.md](IDEA.md) は任意のメモです。すでにある設定・台本・試作品・コードがあれば、変換や書き直しをせず指定した所から続けてください。

作り方の方針: [docs/idea-to-game.md](../../docs/idea-to-game.md)

```sh
pnpm rpg test  --project projects/lock-on-the-ripper
pnpm rpg build --project projects/lock-on-the-ripper
```

## 状態（作りかけ）

作り手の6人用マーダーミステリーのシナリオ「lock-on the ripper」（Scenario Studio 形式）を、この工房の1人用ゲームに組み替える試作です。いまは土台だけです（タイル・人物7人の仮の絵と顔グラフィック・曲6つ）。

- 人物の絵は仮のものです。ChatGPT（画像生成）で作り直す予定で、頼む文は [art/chatgpt-prompts.md](art/chatgpt-prompts.md)。届いたら同じID（chr-〈名前〉・face-〈名前〉）で差し替えます
- 予定している形: 主人公は警部アーサー。夜明けまでの持ち時間で、駅舎・地下通路・旧市街の18地点を調べる。推理の対決2回（トーマスを殺したのは誰か／リッパーは一人か）。核心に近づくと犯人に狙われる「ロックオン」。集めた証拠と推理で選べる10の結末
