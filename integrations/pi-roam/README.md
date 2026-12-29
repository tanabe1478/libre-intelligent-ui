# Libre UI for Pi Roam

Render an interactive answer in a Pi HTML widget beside the conversation. This is a user skill, not a patch to the transcript. It renders a complete answer rather than live Markdown tokens. State stays in the open widget.

From this directory, with Node.js 22+ and Bash, install into a **new** skill directory:

```sh
dest="$HOME/.config/pi/skills/libre-ui"
mkdir -p "$(dirname "$dest")" && mkdir "$dest" &&
  cp libre-ui/{SKILL.md,*.mjs,*.jsx,*.css,package*.json} "$dest/" &&
  (cd "$dest" && npm ci --ignore-scripts && node test.mjs)
```

Enable user skills and HTML widgets in Pi Roam. In a new session ask “オートスケーリングをスライダーで説明して”. The Japanese demo starts at 20 requests/s per server. Reduce capacity below 10 to see throughput drop once all ten servers are in use.

To build a standalone example from the installed skill:

```sh
node "$dest/build.mjs" "$dest/autoscale.jsx" demo.html "$dest/autoscale.css"
```

Use a fresh output path. The builder writes the HTML and numbered transport chunks for Pi's file reader. The printed number is the chunk count. Pass `.md` for document mode or `.jsx` for a guest app. Only pass trusted local CSS as the optional third argument: it goes into the host, not the guest sandbox.

The lockfile pins the published Libre UI release. React and the compressed QuickJS worker are bundled locally. No CDN or host grants are needed at runtime. The widget needs a modern browser with `DecompressionStream`, WebAssembly and blob workers. Pi limits a widget to 2 MiB.
