# extensionless

A tiny firefox extension to manage user scripts. Tiny as in less than 150 lines
of code, so you can read all of it.

It runs your JavaScript on the websites you choose, or in the background with
direct access to the extension APIs. This means you can create user scripts that
are effectively extensions, without having to build, sign and publish one.

## Getting started

1. Install the extension from
   [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/extensionless/).
2. Host your configuration somewhere, for example on gist.github.com (use the
   URL of the *raw* file).
3. Enter the URL of the configuration in the *preferences* of the extension.
4. Disable and enable the extension to load the new configuration.
5. Click the extension icon to grant your scripts access to their websites.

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

Each entry is a user script and a list of what it needs. Use `[]` if it needs
nothing. The list can contain

- [API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions#api_permissions)
  like `"bookmarks"`, if they are listed under `optional_permissions` in the
  [manifest.json](manifest.json)
- match patterns of websites it has to access, like `"https://example.com/*"`.
  `webRequest`, for example, only sees requests to these websites.

### Permissions

extensionless has no access to any website until you grant it. `page` and
`content` scripts need access to the websites in their pattern, `background`
scripts need what is in their list.

If something is missing, **click the extension icon** to grant it. The number on
the icon shows how many scripts are waiting. Reload open websites afterwards.
Firefox remembers what you granted, so you only have to do this once.

### Script URLs

A user script can be hosted anywhere or be part of the configuration itself as a
data URL like `data:,console.log('hello')`. In a data URL, write `#` as `%23` and
`%` as `%25`.

The server has to allow cross-origin requests (`Access-Control-Allow-Origin: *`),
unless you granted access to it. GitHub raw URLs and gists do.

The configuration URL can also be a data URL:

```
data:,{"page":{"<all_urls>":["data:,console.log('extensionless script injected into all sites!')"]}}
```

## Security

**You have to trust every script you add.** To Firefox they are all one
extension. They are not protected from each other, so a single bad script is
enough.

- **`background` scripts can do the most.** Each one can use everything you
  ever granted to any script: all permissions, and reading and changing all of
  those websites, even if its own list is `[]`. The list only says what a script
  needs, it is not a limit. A single script for `<all_urls>` gives all
  background scripts access to every website.
- **`content` scripts are not harmless either.** They see everything on the
  websites they run on, including what you type. They can also change the
  configuration URL, and with it load their own background scripts at the next
  start.
- **`page` scripts can do what the website itself can do**, but have no access to
  the extension APIs. The website can see and manipulate them, so don't put
  secrets in them.
- **Messages are not private.** Every background script receives everything sent
  with `runtime.sendMessage`.
  - In content scripts, address your messages so that other scripts can ignore
    them: `browser.runtime.sendMessage({to: 'my-script', cmd: 'close-tab'})`. In
    the background script, start the listener with
    `if(message.to !== 'my-script') return`.
  - This only prevents mix-ups, other scripts can still read along. Don't send
    passwords or other secrets.
- **Scripts can change at any time.** They are fetched again on every start, so
  whoever controls a script URL or the configuration URL controls what runs in
  your browser. Host the scripts yourself or use URLs that can't change, like a
  GitHub raw URL with a commit hash.
- **Permissions stay granted** when you remove a script. Revoke them in
  `about:addons` under the permissions of extensionless.

Read a script before you add it. If you don't understand what it does, don't use
it.

## Good to know

- **Updates:** The configuration and all user scripts are fetched when the
  browser or the extension starts and are then cached. To load changes, disable
  and enable the extension.
- **Debugging:** *Inspect* the extension at
  `about:debugging#/runtime/this-firefox`. Its console shows which scripts could
  not be loaded or have an invalid match pattern. The output of `page` and
  `content` scripts is in the console of the website.
- **Why Manifest V2:** Background scripts are fetched from a URL and run with
  `eval`. Manifest V3 forbids that, and its replacement for user scripts, the
  `userScripts` API, gives them no access to the extension APIs. With V3, the
  `background` section would have to go, and scripts could only run on websites.
