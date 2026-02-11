# sugit

A GitSavvy-style git interface for Cursor/VS Code. Everything is a buffer, git status renders as plain text in a native editor tab, and single-letter keybindings operate on the file at the cursor.

## Usage

`Cmd+Shift+P` → **Sugit: Status** opens the status buffer.

| Key | Action |
|-----|--------|
| `s` | Stage file at cursor |
| `u` | Unstage file at cursor |
| `S` | Stage all |
| `U` | Unstage all |
| `o` | Open file at cursor |
| `tab` / `shift+tab` | Jump between sections |
| `g` | Go to top |
| `r` | Refresh |

## Development

```
npm install
npm run build    # one-shot build
npm run watch    # rebuild on changes
```

Press **F5** in Cursor/VS Code to launch the Extension Development Host.

## Acknowledgments

The "git status as an interactive buffer" idea has a long lineage:

- [**Magit**](https://magit.vc/) (Emacs) the original, started the whole paradigm
- [**GitSavvy**](https://github.com/timbrel/GitSavvy) (Sublime Text) the direct inspiration for sugit
- [**edamagit**](https://github.com/kahole/edamagit) (VS Code) proved the concept works in VS Code, and was a useful reference

sugit wouldn't exist without them.
