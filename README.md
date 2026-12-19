# Create Redstone Link Frequencies

A static GitHub Pages site for listing, adding, editing and deleting Minecraft Create redstone link frequencies. Everything is stored publicly in `data.json` in this repo, and every change is a git commit, so you get history for free.

## Deploy

1. Create a **public** repo on GitHub (for example `create-frequencies`) and upload `index.html`, `data.json` and this README to the `main` branch.
2. Go to **Settings → Pages**, set the source to **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. Open `https://<your-username>.github.io/<repo>/`. The page detects the owner and repo from the URL. For a custom domain or a different branch, edit `CONFIG` at the top of the script in `index.html`.

## Who can edit

- **Everyone** can view the list. No login is needed.
- **Writing** uses the GitHub API from your browser. Click **Edit access** and paste a [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) limited to this repo with **Contents: Read and write**. The token is stored only in that browser's localStorage.
- Add friends as repo collaborators so they can create their own tokens. Never commit a token or put one in the page.

If you want strangers to edit without a GitHub account, a static site cannot do that safely. You would need a small backend such as a Cloudflare Worker, or the Issues/PR route.

## Data format

```json
{ "items": [ { "id": "...", "name": "Iron farm door", "a": "minecraft:iron_ingot", "b": "minecraft:lever",
               "dimension": "Overworld", "owner": "Steve", "notes": "...", "created": "ISO date" } ] }
```

`a` is slot 1 and `b` is slot 2. Order matters in Create, so (A, B) is not the same frequency as (B, A). The form warns when a pair is already used.
