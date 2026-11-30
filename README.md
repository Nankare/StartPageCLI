# StartPageCLI

Chrome の新しいタブを CLI 風のスタートページにする拡張機能です。コマンド入力で検索、URL の表示、ショートカット管理などができます。

## インストール方法

1. Chrome で `chrome://extensions` を開きます。
2. 右上の「デベロッパー モード」を有効にします。
3. 「パッケージ化されていない拡張機能を読み込む」をクリックします。
4. このフォルダーを選択します。
5. 新しいタブを開きます。

## コマンド一覧

- `help` — コマンド一覧を表示
- `help <command>`、`man <command>` — 指定したコマンドの説明を表示
- `whoami` — 現在のユーザー名を表示
- `username [name]` — ユーザー名を表示または変更
- `hostname` — ホスト名として `Chrome` を表示
- `history` — このタブで入力したコマンド履歴を表示
- `uname` — ブラウザから取得できるブラウザ名とプラットフォーム情報を表示
- `uptime` — この新しいタブを開いてからの経過時間を表示
- `which <command>` — コマンド、エイリアス、ショートカットの有無を確認
- `alias` — 登録済みエイリアスを一覧表示
- `alias <name> <command>` — エイリアスを登録または変更
- `unalias <name>` — エイリアスを削除
- `printenv [name]` — ブラウザから取得できる環境情報を表示
- `cowsay <text>` — 牛の吹き出しでテキストを表示
- `fortune` — 内蔵の短いメッセージをランダムに表示
- `matrix` — 緑色の Matrix 風アニメーションを全画面表示
- `sl` — ASCII アートの列車を表示
- `banner <text>` — 最大14文字を大きなブロック文字で表示
- `neofetch` — ブラウザから取得できるシステム情報を表示
- `search <query>` — Google で検索。入力中に候補を表示
- `open <URL>` — URL を開く
- `shortcut -a <URL> [name]` — ショートカットを追加
- `shortcut -r <name>` — ショートカットを削除
- `shortcut -l` — ショートカット一覧を表示
- `date` — 現在の日付と時刻を表示
- `clear` — ターミナルの表示を消去
- `about` — StartPageCLI の情報を表示
- `sudo [command]` — ブラウザでは実行できないことを示すメッセージを表示

## ショートカット

`shortcut -a <URL> [name]` で登録します。名前を省略すると、未使用の番号が自動で割り当てられます。ショートカット名は重複できません。登録した名前を単独で入力すると URL を開きます。

URL や名前にスペースがある場合は引用符で囲みます。`example.com` のようにドメインだけを入力すると HTTPS で開きます。ハイフンで始まる名前を削除するには `--` を付けます（例：`shortcut -r -- -docs`）。

## エイリアス

`alias g search` のように、短い名前をコマンドに割り当てられます。`alias` で一覧を表示し、`unalias g` で削除します。エイリアスは Chrome のストレージに保存されます。

## 補足

- `search <query>` の候補は Google Suggest から取得します。上下矢印キーで候補を選び、Enter で検索します。Esc キーで入力と候補を消せます。
- `matrix` は Ctrl+C または別のコマンドで停止します。
- `printenv` と `neofetch` はブラウザがページに公開する情報だけを表示します。Windows の環境変数や詳細な OS 情報にはアクセスしません。
- `matrix` はブラウザ内のアニメーションで、`sl` は静止した ASCII アートです。OS のコマンドは実行しません。
- 単体 HTML 版は `outputs/StartPageCLI-standalone.html` です。Google Suggest の候補取得は、ブラウザのローカルファイル制限により動作しない場合があります。
