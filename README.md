# tiny user script manager

is an extremely small Firefox extension for injecting user scripts (your own
JavaScript code) into websites.

There is no user interface for managing scripts. You give the extension a URL
that returns a configuration in JSON format. The configuration defines which
user scripts run on which websites.

## Getting started

1. Install the extension from
   [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/tinyuserscriptmanager/).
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
        "^https://google\\.com/$": [
            "https://example.com/my-userscript.js"
        ],
        ".*": [
            "data:,console.log('injected into all websites')",
            "https://gist.githubusercontent.com/h43z/198ef7834a326811678b0d55d833cc04/raw/clickonselection.js"
        ]
    },
    "content": {
        "^https://example\\.com/": [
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

Each entry is a regex and a list of user scripts. The scripts get injected if
the regex matches the URL of the website.

- `^https://google\\.com/$` matches exactly https://google.com/
- `.*` matches all websites

Backslashes have to be doubled in JSON, so the regex `\.` is written as `\\.`

Scripts are injected as early as possible, but scripts of the website may still
run before them. They are not injected into iframes.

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
data:,{"page":{".*":["data:,console.log('tiny user script injected into all sites!')"]}}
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
  `about:debugging#/runtime/this-firefox`. Its console shows which scripts are
  injected and which could not be loaded. The output of `page` and `content`
  scripts is in the console of the website.
