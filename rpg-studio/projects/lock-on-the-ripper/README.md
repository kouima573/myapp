# lock-on the ripper

このフォルダはRPGランナー用の技術的な土台です。発想や作業の依頼は自由な形で始められます。[IDEA.md](IDEA.md) は任意のメモです。すでにある設定・台本・試作品・コードがあれば、変換や書き直しをせず指定した所から続けてください。

作り方の方針: [docs/idea-to-game.md](../../docs/idea-to-game.md)

```sh
pnpm rpg test  --project projects/lock-on-the-ripper
pnpm rpg build --project projects/lock-on-the-ripper
```

## このゲーム

作り手の6人用マーダーミステリーのシナリオ「lock-on the ripper」（Scenario Studio 形式、`source/`）を、この工房の1人用調査ゲームに組み替えたものです。組み替えの方針は [IDEA.md](IDEA.md)。

- 遊び方: 光っている所を調べ（15分）、人に話を聞き（初めては10分）、辻馬車で旧市街へ（20分）。夜明けまで300分。準備ができたら電信室のサイラスに「皆を集める」
- 仕組み: 証拠手帳（集合 `clues`）、証言メモ（`testimony`）、夜明けまで（変数 `remain`、画面の隅）、ロックオン（`lockon`、3で地下に霧の影、5のまま集まると原本を狙われる）、推理モジュール `deduce` の対決2回、最終選択の10の結末（条件つき）
- 絵: 人物6人の歩く絵と7人の顔グラフィック、タイトルの一枚絵は ChatGPT（画像生成）で作り、工房で整えて取り込み（売る前に規約の確認が必要。頼む文は [art/chatgpt-prompts.md](art/chatgpt-prompts.md)）。霧の影はヴィクターの影絵、証拠札と遺体の布はスクリプトで描いた自作
- 曲: おまかせ作曲（駅舎・地下・旧市街・推理・結末・悲しい結末）
- 自動プレイテスト（`pnpm rpg test --project projects/lock-on-the-ripper`）: 真相ルートで END01／証拠なしで END08／夜明けの時間切れ／ロックオンで原本を奪われる／自分の記録を出す
- `tools/build-from-scenario.py` は初回の組み立て用です。再実行すると、マップ・会話・イベント・データベース・project.json・テストが作り直されます（工房で直した内容は上書きされます）
