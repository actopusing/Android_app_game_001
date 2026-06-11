# 🎒 カバンバトル (Backpack Brawl)

[バックパック・バトル](https://store.steampowered.com/app/2427700/) 風のオートバトラーゲームです。
ショップでアイテムを買い、カバンの中にテトリス風に配置して、自動バトルで勝ち抜きます。

## 遊び方

- 🛒 **準備フェーズ**: ゴールドでアイテムを購入し、カバンのグリッドに配置
  - 👜 **バッグ**を置いたマスにだけ、武器・防具・アクセサリーを置ける
  - ✨ **隣接シナジー**: 砥石(隣の武器の攻撃力+3)、革手袋(隣の武器の攻撃間隔-15%)、毒キノコ、聖印など、配置の工夫で強くなる
  - 🔄 アイテムをタップで選択 → 「回転」ボタン。ドラッグ中は **Rキー** または **2本目の指でタップ** でも回転
  - 💰 不要なアイテムはショップへドラッグで売却
- ⚔️ **バトルフェーズ**: 完全自動。武器ごとのクールダウン、シールド、毒、吸血、回復ポーションなどが絡み合う
- 🏆 **10勝で優勝**、**3敗でゲームオーバー**。ラウンドが進むほど敵が強くなる

## ブラウザで遊ぶ

```bash
cd web
python3 -m http.server 8000
# → http://localhost:8000 を開く
```

(`web/index.html` を直接ブラウザで開いてもOK)

## Androidアプリとしてビルドする

このリポジトリは Android Studio プロジェクトになっています(WebViewラッパー構成)。

1. Android Studio でこのフォルダを開く
2. Gradle Sync を実行(`web/` の中身が自動で assets に取り込まれます)
3. `Run` でエミュレータ/実機にインストール

要件: Android Studio (AGP 8.5+ / JDK 17), minSdk 24 (Android 7.0+)

## 構成

```
web/                 … ゲーム本体 (HTML/CSS/JS、依存ライブラリなし)
  index.html
  style.css
  game.js            … アイテム定義・配置ロジック・バトルシミュレーション・UI
app/                 … Android WebViewラッパー (Kotlin)
```

## バランステスト

`game.js` は Node.js から require できるので、バトルシミュレーションを回して勝率を検証できます:

```bash
node -e "const g=require('./web/game.js'); console.log(g.simulateBattle(...))"
```
