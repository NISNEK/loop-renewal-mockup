# 画像クレジット・使用一覧

## 1. Unsplash の写真（雰囲気写真）

- 取得日：2026-12-16
- 取得方法：ユーザーの Chrome で Unsplash（https://unsplash.com/ja）を検索・比較し、各写真ページで「Unsplashライセンスの下、無料で利用可能」の表示を確認してから、写真ページの「無料ダウンロード」ボタンで保存した。
- ライセンス：Unsplash License（https://unsplash.com/license）。商用利用可・クレジット表記は任意だが、このサイトではフッターとこの一覧で撮影者を明記する。
- 有料の「Unsplash+」写真は使っていない。
- 加工：長辺 1600px と 800px に縮小し、WebP（品質 80 前後）に変換。元の JPG は `assets/img/unsplash/_original/`（Git 管理外）に保管。
- **使い方のルール**：Unsplash の写真は「雰囲気」を伝える目的だけで使う。LOOP の商品名・価格・製法と結び付けない（写真の横に商品名や価格を置かない）。商品の写真は、お店から許可を得た looploop.net の写真だけを使う。

| ファイル（`assets/img/unsplash/`） | 写真ページ | 撮影者 | 使っている場所 |
|---|---|---|---|
| `hero/shortcake-window-{800,1600}.webp` | https://unsplash.com/photos/1u37JIVw4js | Jay lee（@cronos449） | トップのファーストビュー、全ページの OGP 画像 |
| `cake/cake-stand-*.webp` | https://unsplash.com/photos/hLOLcUwR0Y4 | Heather Barnes（@heatherbarnes） | ケーキのご予約：ページ見出し |
| `cake/showcase-*.webp` | https://unsplash.com/photos/1WmlAiYgnoI | Ulysse Pointcheval（@ulysse_pcl） | トップ：ショーケースのケーキ |
| `coffee/pourover-kettle-*.webp` | https://unsplash.com/photos/KGR2u2rG6c4 | Beau Carpenter（@btcarpenter） | トップ：珈琲、カフェ：珈琲 |
| `coffee/pour-cup-*.webp` | https://unsplash.com/photos/N3btvQ51dL0 | Nathan Dumlao（@nate_dumlao） | カフェ：珈琲 |
| `coffee/latte-wood-*.webp` | https://unsplash.com/photos/zXr-5288X2o | Ephraim Mayrena（@jexm） | トップ：時間帯から探す（午後） |
| `cafe/window-seat-*.webp` | https://unsplash.com/photos/j6ERcKXdlXw | Dmitrii Filatov（@dmitrii_filatov） | カフェ：ページ見出し |
| `cafe/interior-warm-*.webp` | https://unsplash.com/photos/dICRI11KU1M | Margarita Cherniak（@doc1963） | トップ：珈琲、カフェ：店内 |
| `morning/jam-toast-*.webp` | https://unsplash.com/photos/A7bsEIQw2HI | Brett Jordan（@brett_jordan） | トップ：モーニング、カフェ：モーニング |
| `lunch/croissant-sandwich-*.webp` | https://unsplash.com/photos/ESXMLLiZcWU | Luis Covarrubias（@eledeluis） | トップ：ランチ、カフェ：ランチ |
| `baked/madeleine-teapot-*.webp` | https://unsplash.com/photos/sa9TyJWs34M | Juliane Amimer（@j_amimer_cooking） | トップ：焼き菓子・ギフト |
| `baked/madeleine-basket-*.webp` | https://unsplash.com/photos/TgJHwwTSZ2Y | Luna Hu（@hyue） | トップ：時間帯（おみやげ）、ギフト：焼き菓子 |
| `gift/cookie-box-*.webp` | https://unsplash.com/photos/P_s6gT2QDW8 | Behnam Norouzi（@behy_studio） | ギフト：ページ見出し |
| `gift/winter-box-*.webp` | https://unsplash.com/photos/eBA6us2QOsw | Paulina Kaminska（@paulinaka） | ギフト：季節の焼き菓子 |
| `craft/piping-*.webp` | https://unsplash.com/photos/I-13tOWZMxc | tommao wang（@tommaomaoer） | 未使用（2026-12-16 に店舗情報の見出しをお店の外観写真へ変更） |
| `cake/shortcake-square-*.webp` | https://unsplash.com/photos/bFFg_Ba4WTQ | WKH Studio（@wkhstudio） | 未使用（差し替え候補） |
| `cake/slice-wood-*.webp` | https://unsplash.com/photos/fENvSZUzbzU | Takuya Nagaoka（@takuya_n） | 未使用（差し替え候補） |
| `morning/latte-bread-*.webp` | https://unsplash.com/photos/y1vHhKsAFXc | Sonnie Hiles（@sonniehiles） | 未使用（差し替え候補） |
| `lunch/sandwich-plate-*.webp` | https://unsplash.com/photos/6UjpUPobTUA | Nima Naseri（@nimanaseri） | 未使用（差し替え候補） |

合計 19 枚（使用 14 枚、未使用 5 枚）。WebP 合計 約 3.2MB（800px と 1600px の両方を含む）。

### 本番に向けて
- モーニング・ランチの写真は**実際の LOOP のメニューではない**。メニューが確定したら、お店で撮った写真に差し替える。
- 雰囲気写真も、最終的にはお店・商品の実写に置き換えるほうがブランドの信頼につながる（撮影の目安は README「本番化タスク」）。

## 2. お店の写真（looploop.net）

- 出典：現在の公式サイト https://www.looploop.net/ に掲載の写真。
- 利用許可：お店から「すべて使ってよい」と許可を得ている（ユーザーより、2026-12-16）。
- 加工：WebP に変換（`assets/img/*.webp`、30 ファイル）。元のサイズが小さいもの（450px 前後）があるため、大きく表示する場所には使っていない。
- 商品名・価格は、写真と同じページ（またはWEB予約ページ）に載っている組み合わせだけを使っている。
