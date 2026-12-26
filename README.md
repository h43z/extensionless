# extensionless

A tiny user script manager. Tiny as in less than 150 lines of code, so you can
read all of it before you trust it.

It runs your JavaScript on the websites you choose, or in the background with
direct access to the extension APIs, for example to search your history,
organize bookmarks or move tabs around.

No UI. One JSON file at a URL says what runs where.

## Getting started

1. Install the extension from
   [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/extensionless/).
2. Host your configuration somewhere, for example on gist.github.com (use the
   URL of the *raw* file).
3. Enter the URL of the configuration in the *preferences* of the extension.
4. Disable and enable the extension to load the new configuration.

Without your own configuration the extension uses a small example that logs a
message to the console of https://example.com.

## Configuration

```json
{
    "page": {
        "https://google.com/": [
            "https://example.com/my-userscript.js"
        ],
        "<all_urls>": [
            "data:,console.log('injected into all websites')",
            "https://gist.githubusercontent.com/h43z/198ef7834a326811678b0d55d833cc04/raw/clickonselection.js"
        ]
    },
    "content": {
        "https://example.com/*": [
            "data:,console.log('I can use', browser.storage)"
        ]
    },
    "background": {
        "data:,console.log(browser)": [],
        "https://example.com/my-background-userscript.js": ["webRequest", "webRequestBlocking"]
    }
}
```

The three sections are the environments a user script can run in. All of them
are optional.

| Section | Runs in | Use it to |
|---|---|---|
| `page` | the website itself, like the website's own scripts | access or change the JavaScript of the website |
| `content` | an isolated environment that shares only the document with the website | change the document and use a few extension APIs |
| `background` | the extension, independent of any website | use the extension APIs (tabs, bookmarks, webRequest, etc.) |

### page and content

Each entry is a
[match pattern](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns)
and a list of user scripts. The scripts run if the pattern matches the URL of
the website.

- `https://google.com/` matches exactly https://google.com/
- `*://*.google.com/*` matches all pages of google.com and its subdomains
- `<all_urls>` matches all websites

Scripts run before any script of the website. They are not injected into iframes.

### background

Each entry is a user script and a list of the
[API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions#api_permissions)
it needs. Use `[]` if it needs none.

If permissions are missing, **click the extension icon** to grant them. The
script starts afterwards. The number on the icon shows how many scripts are
waiting. Firefox remembers granted permissions, so you only
have to do this once.

Only permissions listed under `optional_permissions` in the
[manifest.json](manifest.json) can be granted this way.

### Script URLs

A user script can be hosted anywhere or be part of the configuration itself as a
data URL like `data:,console.log('hello')`. In a data URL, write `#` as `%23` and
`%` as `%25`.

The configuration URL can also be a data URL:

```
data:,{"page":{"<all_urls>":["data:,console.log('extensionless script injected into all sites!')"]}}
```

## Good to know

- **Updates:** The configuration and all user scripts are fetched when the
  browser or the extension starts and are then cached. To load changes, disable
  and enable the extension.
- **Security:** Only use scripts you trust. Whoever controls a script URL or the
  configuration URL can change what runs in your browser. Firefox grants
  permissions to the whole extension, so every background script can use all
  granted permissions, not just the ones it lists.
- **Debugging:** *Inspect* the extension at
  `about:debugging#/runtime/this-firefox`. Its console shows which scripts could
  not be loaded or have an invalid match pattern. The output of `page` and
  `content` scripts is in the console of the website.
- **Why Manifest V2:** Background scripts are fetched from a URL and run with
  `eval`. Manifest V3 forbids that, and its replacement for user scripts, the
  `userScripts` API, gives them no access to the extension APIs. With V3, the
  `background` section would have to go, and scripts could only run on websites.
