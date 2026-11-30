const form = document.querySelector('#command-form');
const input = document.querySelector('#command');
const output = document.querySelector('#output');
const usernameLabel = document.querySelector('#username');
const suggestionBox = document.querySelector('#suggestions');
const history = [];
let historyIndex = 0;
let shortcuts = {};
let aliases = {};
let suggestions = [];
let selectedSuggestion = -1;
let suggestionTimer;
let suggestionRequest = 0;
const sessionStartedAt = performance.now();
let matrixAnimation = null;
const builtinCommands = ['help','man','username','whoami','hostname','history','uname','uptime','which','alias','unalias','printenv','cowsay','fortune','matrix','sl','banner','neofetch','search','open','shortcut','sudo','date','clear','about'];

chrome.storage.local.get({ username: 'startpagecli', shortcuts: {}, aliases: {} }, data => {
  usernameLabel.textContent = cleanUsername(data.username) || 'startpagecli';
  shortcuts = data.shortcuts && typeof data.shortcuts === 'object' ? data.shortcuts : {};
  aliases = data.aliases && typeof data.aliases === 'object' ? data.aliases : {};
});
function cleanUsername(value) { return String(value ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24); }
function print(text, type = '') {
  const row = document.createElement('div'); row.className = `line ${type}`; row.textContent = text; output.append(row); output.scrollTop = output.scrollHeight;
}
function stopMatrixAnimation() {
  if (!matrixAnimation) return;
  cancelAnimationFrame(matrixAnimation.frame);
  window.removeEventListener('resize', matrixAnimation.resize);
  document.removeEventListener('keydown', matrixAnimation.keydown);
  matrixAnimation.canvas.remove();
  matrixAnimation = null;
}
function startMatrixAnimation() {
  stopMatrixAnimation();
  const canvas = document.createElement('canvas');
  canvas.className = 'matrix-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Animated Matrix rain. Enter another command or press Control+C to stop.');
  output.append(canvas);
  output.scrollTop = output.scrollHeight;
  const context = canvas.getContext('2d');
  if (!context) { canvas.remove(); print('Canvas animation is not available.', 'error'); return; }
  const cellWidth = 10;
  const fontSize = 14;
  let width = 0;
  let height = 0;
  let columns = 0;
  let drops = [];
  let lastFrame = 0;
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.font = `${fontSize}px ui-monospace, Consolas, monospace`;
    context.textBaseline = 'top';
    columns = Math.max(1, Math.floor(width / cellWidth));
    drops = Array.from({ length: columns }, () => -Math.random() * 30);
  };
  const keydown = event => {
    if (event.ctrlKey && event.key.toLowerCase() === 'c') {
      event.preventDefault();
      stopMatrixAnimation();
      print('^C', 'muted');
    }
  };
  matrixAnimation = { canvas, frame: 0, resize, keydown };
  document.addEventListener('keydown', keydown);
  window.addEventListener('resize', resize);
  resize();
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ#$%&*+-';
  const draw = now => {
    if (!matrixAnimation || matrixAnimation.canvas !== canvas) return;
    if (now - lastFrame >= 38) {
      context.fillStyle = 'rgba(0, 0, 0, 0.12)';
      context.fillRect(0, 0, width, height);
      for (let column = 0; column < columns; column++) {
        const y = drops[column] * fontSize;
        context.fillStyle = '#00ff41';
        context.fillText(chars[Math.floor(Math.random() * chars.length)], column * cellWidth, y);
        context.fillStyle = '#008f11';
        if (y > height && Math.random() > 0.975) drops[column] = -Math.random() * 20;
        else drops[column] += 1;
      }
      lastFrame = now;
    }
    matrixAnimation.frame = requestAnimationFrame(draw);
  };
  matrixAnimation.frame = requestAnimationFrame(draw);
}
function tokenize(text) {
  const tokens = []; const pattern = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|(\S+)/g; let match;
  while ((match = pattern.exec(text)) !== null) tokens.push((match[1] ?? match[2] ?? match[3]).replace(/\\(["'\\])/g, '$1'));
  return tokens;
}
function normalizeUrl(value) {
  const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : `https://${value}`);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Please enter an http or https URL.');
  return url.href;
}
function isDirectUrl(value) {
  return /^https?:\/\//i.test(value) || /^(?:www\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?:[/:?#].*)?$/i.test(value);
}
function saveShortcuts() { chrome.storage.local.set({ shortcuts }); }
function saveAliases() { chrome.storage.local.set({ aliases }); }
function hideSuggestions() {
  suggestions = []; selectedSuggestion = -1; suggestionBox.replaceChildren(); suggestionBox.hidden = true;
}
function renderSuggestions(items) {
  suggestions = items; selectedSuggestion = -1; suggestionBox.replaceChildren();
  items.forEach((item, index) => {
    const option = document.createElement('button'); option.type = 'button'; option.className = 'suggestion';
    option.setAttribute('role', 'option'); option.textContent = item;
    option.addEventListener('mousedown', event => event.preventDefault());
    option.addEventListener('click', () => runSearch(item));
    suggestionBox.append(option);
  });
  suggestionBox.hidden = items.length === 0;
}
function moveSuggestion(step) {
  if (!suggestions.length) return false;
  selectedSuggestion = (selectedSuggestion + step + suggestions.length) % suggestions.length;
  [...suggestionBox.children].forEach((item, index) => {
    item.setAttribute('aria-selected', String(index === selectedSuggestion));
  });
  return true;
}
function updateSuggestions() {
  clearTimeout(suggestionTimer);
  const match = input.value.match(/^search\s+(.+)$/i);
  if (!match || !match[1].trim()) { suggestionRequest++; hideSuggestions(); return; }
  const query = match[1].trim();
  const inputSnapshot = input.value.trim();
  suggestionTimer = setTimeout(async () => {
    const requestId = ++suggestionRequest;
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=en&q=${encodeURIComponent(query)}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Suggestion request failed');
      const data = await response.json();
      if (requestId !== suggestionRequest || input.value.trim() !== inputSnapshot) return;
      const items = Array.isArray(data?.[1]) ? [...new Set(data[1].filter(value => typeof value === 'string'))].slice(0, 8) : [];
      renderSuggestions(items);
    } catch { if (requestId === suggestionRequest) hideSuggestions(); }
  }, 180);
}
function runSearch(query) {
  hideSuggestions();
  window.location.href = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
function browserPlatform() {
  return navigator.userAgentData?.platform || navigator.platform || 'Unknown';
}
function browserName() {
  return navigator.userAgentData?.brands?.find(item => /Chrome/i.test(item.brand))?.brand ||
    (navigator.userAgent.includes('Chrome') ? 'Google Chrome' : 'Unknown browser');
}
function cowsay(message) {
  const words = message.trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of (words.length ? words : ['Moo!'])) {
    if (line && `${line} ${word}`.length > 48) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  const width = Math.max(...lines.map(item => item.length));
  const border = '-'.repeat(width + 2);
  print(` ${'_'.repeat(width + 2)}`);
  lines.forEach((item, index) => {
    const left = lines.length === 1 ? '<' : index === 0 ? '/' : index === lines.length - 1 ? '\\' : '|';
    const right = lines.length === 1 ? '>' : index === 0 ? '\\' : index === lines.length - 1 ? '/' : '|';
    print(`${left} ${item.padEnd(width)} ${right}`);
  });
  print(` ${border}`);
  print('        \\   ^__^');
  print('         \\  (oo)\\_______');
  print('            (__)\\       )\\/\\');
  print('                ||----w |');
  print('                ||     ||');
}
function bannerArt(text) {
  const glyphs = {
    A:'01110/10001/10001/11111/10001/10001/10001', B:'11110/10001/10001/11110/10001/10001/11110', C:'01111/10000/10000/10000/10000/10000/01111', D:'11110/10001/10001/10001/10001/10001/11110', E:'11111/10000/10000/11110/10000/10000/11111', F:'11111/10000/10000/11110/10000/10000/10000', G:'01111/10000/10000/10111/10001/10001/01111', H:'10001/10001/10001/11111/10001/10001/10001', I:'11111/00100/00100/00100/00100/00100/11111', J:'00111/00010/00010/00010/10010/10010/01100', K:'10001/10010/10100/11000/10100/10010/10001', L:'10000/10000/10000/10000/10000/10000/11111', M:'10001/11011/10101/10101/10001/10001/10001', N:'10001/11001/10101/10011/10001/10001/10001', O:'01110/10001/10001/10001/10001/10001/01110', P:'11110/10001/10001/11110/10000/10000/10000', Q:'01110/10001/10001/10001/10101/10010/01101', R:'11110/10001/10001/11110/10100/10010/10001', S:'01111/10000/10000/01110/00001/00001/11110', T:'11111/00100/00100/00100/00100/00100/00100', U:'10001/10001/10001/10001/10001/10001/01110', V:'10001/10001/10001/10001/10001/01010/00100', W:'10001/10001/10001/10101/10101/10101/01010', X:'10001/10001/01010/00100/01010/10001/10001', Y:'10001/10001/01010/00100/00100/00100/00100', Z:'11111/00001/00010/00100/01000/10000/11111',
    0:'01110/10001/10011/10101/11001/10001/01110', 1:'00100/01100/00100/00100/00100/00100/01110', 2:'01110/10001/00001/00010/00100/01000/11111', 3:'11110/00001/00001/01110/00001/00001/11110', 4:'00010/00110/01010/10010/11111/00010/00010', 5:'11111/10000/10000/11110/00001/00001/11110', 6:'01110/10000/10000/11110/10001/10001/01110', 7:'11111/00001/00010/00100/01000/01000/01000', 8:'01110/10001/10001/01110/10001/10001/01110', 9:'01110/10001/10001/01111/00001/00001/01110',
    '?':'11110/00001/00001/00110/00100/00000/00100', ' ':'00000/00000/00000/00000/00000/00000/00000'
  };
  const chars = [...text.toUpperCase()].slice(0, 14);
  for (let row = 0; row < 7; row++) {
    print(chars.map(char => (glyphs[char] || glyphs['?']).split('/')[row].replaceAll('1', '█').replaceAll('0', ' ')).join(' '));
  }
  if ([...text].length > 14) print('(banner text shortened to 14 characters)', 'muted');
}
function help(topic = '') {
  const command = topic.trim().toLowerCase();
  const details = {
    username: ['username [name]', 'Show the current username, or change it. Use letters, numbers, underscores, or hyphens.'],
    whoami: ['whoami', 'Show the current prompt username.'],
    hostname: ['hostname', 'Show the host label used by this browser start page.'],
    history: ['history', 'Show commands entered during this new-tab session.'],
    uname: ['uname', 'Show browser and operating system platform information available to the page.'],
    uptime: ['uptime', 'Show how long this new-tab page has been open.'],
    man: ['man <command>', 'Display the manual for a command. For example: man uptime.'],
    which: ['which <command>', 'Check whether a built-in command, alias, or saved shortcut exists.'],
    alias: ['alias [name command]', 'List aliases, or create/update one with: alias <name> <command>. Aliases are saved in Chrome storage.'],
    unalias: ['unalias <name>', 'Remove a saved alias.'],
    printenv: ['printenv [name]', 'Show browser-safe environment values such as USER, HOSTNAME, BROWSER, and PLATFORM. The browser does not expose operating-system environment variables.'],
    cowsay: ['cowsay <text>', 'Display text in a speech bubble with a terminal cow.'],
    fortune: ['fortune', 'Display a random built-in quote.'],
    matrix: ['matrix', 'Run animated Matrix-style rain until another command or Ctrl+C.'],
    sl: ['sl', 'Display a small ASCII steam locomotive.'],
    banner: ['banner <text>', 'Display up to 14 characters in large block letters.'],
    neofetch: ['neofetch', 'Display a compact system summary using information available to the browser.'],
    search: ['search <query>', 'Search Google. Suggestions appear while you type; use the arrow keys to select one.'],
    open: ['open <URL>', 'Open an http or https URL. You can also enter a URL by itself; https:// may be omitted.'],
    shortcut: ['shortcut -a <URL> [name] | -r <name> | -l', 'Add, remove, or list saved shortcuts. If name is omitted when adding, the next unused number is assigned. Enter a saved name by itself to open it.'],
    date: ['date', 'Show the current date and time.'],
    clear: ['clear', 'Clear terminal output.'],
    about: ['about', 'Show information about StartPageCLI.'],
    sudo: ['sudo [command]', '    Execute a command with elevated privileges.\n\n    This command is not supported in the browser environment.'],
    help: ['help [command]', 'Show the command list, or detailed help for one command.']
  };
  if (command) {
    const info = details[command];
    if (!info) { print(`No help available for: ${topic}`, 'error'); return; }
    print(`${command}: ${info[0]}`, 'ok');
    info[1].split('\n').forEach(line => print(line));
    return;
  }
  print('Available commands:', 'ok');
  print('  help [command]                 Show help for a command');
  print('  man <command>                   Display a command manual');
  print('  username [name]                Show or change the prompt username');
  print('  whoami                          Show the current username');
  print('  hostname                        Show the hostname');
  print('  history                         Show command history');
  print('  uname                           Show system information');
  print('  uptime                          Show session uptime');
  print('  which <command>                 Check whether a command exists');
  print('  alias [name command]            List or create aliases');
  print('  unalias <name>                  Remove an alias');
  print('  printenv [name]                 Show browser-safe environment values');
  print('  cowsay <text>                   Put text in a cow speech bubble');
  print('  fortune                         Show a random quote');
  print('  matrix                          Run animated Matrix-style rain');
  print('  sl                              Show an ASCII steam locomotive');
  print('  banner <text>                   Show large block letters');
  print('  neofetch                        Show browser-safe system information');
  print('  search <query>                 Search Google (shows suggestions)');
  print('  sudo [command]                 This command is not supported in the browser environment.');
  print('  open <URL>                     Open a URL');
  print('  shortcut -a URL [name]         Add a shortcut');
  print('  shortcut -r name               Remove a shortcut');
  print('  shortcut -l                    List saved shortcuts');
  print('  date                           Show the current date and time');
  print('  clear                          Clear the terminal output');
  print('  about                          Show information about StartPageCLI');
  print('Enter a saved shortcut name or URL by itself to open it.', 'muted');
}
function execute(raw) {
  const text = raw.trim(); if (!text) return;
  stopMatrixAnimation();
  print(`${usernameLabel.textContent}@Chrome ~ $ ${text}`, 'muted');
  let tokens = tokenize(text); let command = (tokens.shift() || '').toLowerCase(); let arg = tokens.join(' ');
  if (command === 'sudo') {
    print('sudo: sudo');
    print('    Execute a command with elevated privileges.');
    print('');
    print('    This command is not supported in the browser environment.');
    return;
  }
  if (Object.hasOwn(shortcuts, text)) { window.location.href = shortcuts[text]; return; }
  let aliasDepth = 0;
  while (Object.hasOwn(aliases, command) && aliasDepth < 10) {
    tokens = [...tokenize(aliases[command]), ...tokens];
    command = (tokens.shift() || '').toLowerCase();
    arg = tokens.join(' ');
    aliasDepth++;
  }
  if (Object.hasOwn(aliases, command)) { print('Alias loop detected.', 'error'); return; }
  switch (command) {
    case 'help': help(arg); break;
    case 'man':
      if (!arg) print('Usage: man <command>', 'error');
      else help(arg);
      break;
    case 'whoami': print(usernameLabel.textContent, 'ok'); break;
    case 'hostname': print('Chrome', 'ok'); break;
    case 'history':
      if (!history.length) print('No commands in history.', 'muted');
      else history.forEach((entry, index) => print(`${String(index + 1).padStart(4)}  ${entry}`));
      break;
    case 'uname': {
      const platform = navigator.userAgentData?.platform || navigator.platform || 'Unknown platform';
      const browser = navigator.userAgentData?.brands?.find(item => /Chrome/i.test(item.brand))?.brand ||
        (navigator.userAgent.includes('Chrome') ? 'Google Chrome' : 'Unknown browser');
      print(`${browser} on ${platform}`, 'ok');
      break;
    }
    case 'uptime': {
      let seconds = Math.floor((performance.now() - sessionStartedAt) / 1000);
      const days = Math.floor(seconds / 86400); seconds %= 86400;
      const hours = Math.floor(seconds / 3600); seconds %= 3600;
      const minutes = Math.floor(seconds / 60); seconds %= 60;
      print(`Up ${days}d ${hours}h ${minutes}m ${seconds}s`, 'ok');
      break;
    }
    case 'which': {
      if (!arg) { print('Usage: which <command>', 'error'); break; }
      for (const name of tokens) {
        if (builtinCommands.includes(name.toLowerCase())) print(`${name}: built-in` , 'ok');
        else if (Object.hasOwn(aliases, name.toLowerCase())) print(`${name}: alias for ${aliases[name.toLowerCase()]}`, 'ok');
        else if (Object.hasOwn(shortcuts, name)) print(`${name}: shortcut to ${shortcuts[name]}`, 'ok');
        else print(`${name}: not found`, 'error');
      }
      break;
    }
    case 'alias': {
      if (!tokens.length) {
        const names = Object.keys(aliases);
        if (!names.length) { print('No aliases defined.', 'muted'); break; }
        names.forEach(name => print(`alias ${name}='${aliases[name]}'`));
        break;
      }
      const name = tokens[0].toLowerCase();
      const value = tokens.slice(1).join(' ').trim();
      if (!value) { print(`Usage: alias <name> <command>  (current: ${aliases[name] || 'not set'})`, 'error'); break; }
      if (!/^[a-z][a-z0-9_-]*$/.test(name) || name === 'constructor') { print('Alias names must use letters, numbers, underscores, or hyphens.', 'error'); break; }
      if (builtinCommands.includes(name.toLowerCase()) || Object.hasOwn(shortcuts, name)) { print('That alias name is already in use.', 'error'); break; }
      const target = tokenize(value)[0]?.toLowerCase();
      if (!target || (!builtinCommands.includes(target) && !Object.hasOwn(aliases, target))) { print('Alias target must be a built-in command or another alias.', 'error'); break; }
      aliases[name] = value; saveAliases(); print(`Alias saved: ${name} -> ${value}`, 'ok'); break;
    }
    case 'unalias': {
      if (!arg) { print('Usage: unalias <name>', 'error'); break; }
      const name = tokens[0].toLowerCase();
      if (!Object.hasOwn(aliases, name)) { print(`Alias not found: ${tokens[0]}`, 'error'); break; }
      delete aliases[name]; saveAliases(); print(`Alias removed: ${name}`, 'ok'); break;
    }
    case 'printenv': {
      const values = {
        USER: usernameLabel.textContent,
        HOSTNAME: 'Chrome',
        BROWSER: browserName(),
        PLATFORM: browserPlatform(),
        LANGUAGE: navigator.language || 'Unknown',
        APP: 'StartPageCLI'
      };
      if (tokens.length) {
        tokens.forEach(name => Object.hasOwn(values, name) ? print(`${name}=${values[name]}`) : print(`printenv: ${name}: not available`, 'error'));
      } else Object.entries(values).forEach(([name, value]) => print(`${name}=${value}`));
      break;
    }
    case 'cowsay': cowsay(arg); break;
    case 'fortune': {
      const fortunes = [
        'Small steps still move you forward.',
        'Curiosity turns problems into discoveries.',
        'A good question is the start of a good answer.',
        'Make it work, make it clear, then make it better.',
        'Today is a fine day to learn something new.'
      ];
      print(fortunes[Math.floor(Math.random() * fortunes.length)], 'ok'); break;
    }
    case 'matrix': startMatrixAnimation(); break;
    case 'sl':
      print('      ====        ________                 ___________');
      print('  _D _|  |_______/        \\__I_I_____===__|_________|');
      print('   |(_)---  |   H\\________/ |   |        =|___ ___|');
      print('   /     |  |   H  |  |     | |   |         ||_| |_||');
      print('  |      |  |   H  |__--------------------| [___] |');
      print('  | ________|___H__/__|_____/`|___________|       |');
      print('  |/ |   |-----------I_____I //|  |       |_______|');
      print(''); print('(static ASCII train)', 'muted'); break;
    case 'banner':
      if (!arg) print('Usage: banner <text>', 'error'); else bannerArt(arg);
      break;
    case 'neofetch': {
      print('      /\\_/\\       StartPageCLI');
      print('     ( o.o )      ----------------');
      print('      > ^ <       ' + `User: ${usernameLabel.textContent}`);
      print(`                  Host: Chrome`);
      print(`                  Browser: ${browserName()}`);
      print(`                  Platform: ${browserPlatform()}`);
      print(`                  Language: ${navigator.language || 'Unknown'}`);
      print(`                  Screen: ${screen.width}x${screen.height}`);
      break;
    }
    case 'username': {
      if (!arg) { print(`Current username: ${usernameLabel.textContent}`, 'ok'); break; }
      const name = cleanUsername(arg);
      if (!name) { print('Use letters, numbers, underscores, or hyphens for the username.', 'error'); break; }
      chrome.storage.local.set({ username: name }); usernameLabel.textContent = name; print(`Username changed to ${name}.`, 'ok'); break;
    }
    case 'search': if (!arg) print('Usage: search <query>', 'error'); else runSearch(arg); break;
    case 'open': {
      if (!arg) { print('Usage: open <URL>', 'error'); break; }
      try { window.location.href = normalizeUrl(arg); } catch (error) { print(error.message || 'Please check the URL.', 'error'); }
      break;
    }
    case 'shortcut': {
      const option = (tokens[0] || '-l').toLowerCase();
      if (option === '-l') {
        if (tokens.length > 1) { print('Usage: shortcut -l', 'error'); break; }
        const names = Object.keys(shortcuts); if (!names.length) { print('No shortcuts saved.', 'muted'); break; }
        print('Saved shortcuts:', 'ok'); names.forEach(name => print(`  ${name}  ${shortcuts[name]}`)); break;
      }
      if (option === '-a') {
        const urlArg = tokens[1]; let name = tokens.slice(2).join(' ').trim();
        if (!urlArg || (tokens[2] === '--' && !tokens[3])) { print('Usage: shortcut -a <URL> [name]', 'error'); break; }
        if (tokens[2] === '--') name = tokens.slice(3).join(' ').trim();
        let url; try { url = normalizeUrl(urlArg); } catch (error) { print(error.message || 'Please check the URL.', 'error'); break; }
        if (!name) { let number = 1; while (Object.hasOwn(shortcuts, String(number))) number++; name = String(number); }
        if (Object.hasOwn(shortcuts, name)) { print(`Shortcut "${name}" already exists.`, 'error'); break; }
        if (builtinCommands.includes(name.toLowerCase()) || Object.hasOwn(aliases, name)) { print('That name is reserved for a command or alias.', 'error'); break; }
        shortcuts[name] = url; saveShortcuts(); print(`Shortcut "${name}" added: ${url}`, 'ok'); break;
      }
      if (option === '-r') {
        let name = tokens.slice(1).join(' ').trim(); if (tokens[1] === '--') name = tokens.slice(2).join(' ').trim();
        if (!name) { print('Usage: shortcut -r <name>', 'error'); break; }
        if (!Object.hasOwn(shortcuts, name)) { print(`Shortcut "${name}" not found.`, 'error'); break; }
        delete shortcuts[name]; saveShortcuts(); print(`Shortcut "${name}" removed.`, 'ok'); break;
      }
      print('Usage: shortcut [-a URL [name] | -r name | -l]', 'error'); break;
    }
    case 'date': print(new Date().toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'medium' }), 'ok'); break;
    case 'clear': output.replaceChildren(); break;
    case 'about': print('StartPageCLI v1.1.1 — A CLI-inspired start page for Chrome.', 'ok'); break;
    default:
      if (isDirectUrl(text)) {
        try { window.location.href = normalizeUrl(text); }
        catch (error) { print(error.message || 'Please check the URL.', 'error'); }
      } else print('No such shortcut or command.', 'error');
  }
}
form.addEventListener('submit', event => {
  event.preventDefault(); const value = input.value.trim(); if (!value) return;
  history.push(value); historyIndex = history.length;
  const queryMatch = value.match(/^search\s+(.+)$/i);
  if (queryMatch && selectedSuggestion >= 0 && suggestions[selectedSuggestion]) runSearch(suggestions[selectedSuggestion]);
  else execute(value);
  hideSuggestions(); input.value = '';
});
input.addEventListener('input', updateSuggestions);
input.addEventListener('keydown', event => {
  if (event.key === 'ArrowDown' && suggestions.length) { event.preventDefault(); moveSuggestion(1); return; }
  if (event.key === 'ArrowUp' && suggestions.length) { event.preventDefault(); moveSuggestion(-1); return; }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (historyIndex > 0) input.value = history[--historyIndex]; updateSuggestions(); }
  if (event.key === 'ArrowDown') { event.preventDefault(); if (historyIndex < history.length - 1) input.value = history[++historyIndex]; else { historyIndex = history.length; input.value = ''; } updateSuggestions(); }
  if (event.key === 'Escape') { input.value = ''; hideSuggestions(); }
});






