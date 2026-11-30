# StartPageCLI

A CLI-inspired Chrome new tab page with saved shortcuts.

## Install in Developer Mode
1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder.
5. Open a new tab.

## Commands
- `help` — List commands
- `help <command>` or `man <command>` — Show detailed help for one command
- `whoami` — Show the current prompt username
- `hostname` — Show the host label (`Chrome`)
- `history` — Show commands entered in the current new-tab session
- `uname` — Show browser and operating system platform information available to the page
- `uptime` — Show time since this new-tab page was opened
- `which <command>` — Check whether a built-in command, alias, or shortcut exists
- `alias` — List saved aliases
- `alias <name> <command>` — Create or update a saved command alias
- `unalias <name>` — Remove a saved alias
- `printenv [name]` — Show browser-safe environment values
- `cowsay <text>` — Show text in a cow speech bubble
- `fortune` — Show a random built-in quote
- `matrix` — Show a static Matrix-inspired preview
- `sl` — Show an ASCII steam locomotive
- `banner <text>` — Render up to 14 characters as block letters
- `neofetch` — Show browser-safe system information
- `username [name]` — Show or change the prompt username
- `search <query>` — Search Google
- `open <URL>` — Open a URL
- `shortcut -a <URL> [name]` — Add a shortcut
- `shortcut -r <name>` — Remove a shortcut
- `shortcut -l` — List saved shortcuts
- `date` — Show the current date and time
- `clear` — Clear terminal output
- `about` — Show extension information

Options use the POSIX style of single-character names. Quote URLs or names that contain spaces. If you omit the shortcut name, the next unused number is assigned automatically. Shortcut names must be unique. Enter a saved name or URL by itself to open it. Bare domains such as `example.com` are opened with HTTPS. Use `--` before a shortcut name that starts with `-`, for example `shortcut -r -- -docs`. Unknown input displays `No such shortcut or command.`

## Search suggestions
Typing `search <query>` requests up to eight suggestions from Google Suggest. Use the up/down arrow keys to select a suggestion, then press Enter to search. Press Escape to clear the input and suggestions.

`printenv` and `neofetch` only show information available to a web page. They cannot read Windows environment variables or detailed operating-system data. `matrix` and `sl` are static text previews; they do not animate or use the computer's system resources.

- `help [command]` — Show the command list or detailed help for a command
- `sudo [command]` — This command is not supported in the browser environment.





