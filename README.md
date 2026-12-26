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
        "https://example.com/my-userscript.js": ["https://google.com/"],
        "data:,console.log('injected into all websites')": ["<all_urls>"]
    },
    "content": {
        "data:,console.log('I can use', browser.storage)": ["https://example.com/*", "https://example.org/*"]
    },
    "background": {
        "data:,console.log(browser)": [],
        "https://example.com/my-background-userscript.js": ["webRequest", "webRequestBlocking", "https://example.com/*"]
    }
}
```

Every user script is followed by a list of what it needs: websites and
permissions. extensionless asks you for exactly that.

The three sections are the environments a user script can run in. All of them
are optional.

| Section | Runs in | Use it to |
|---|---|---|
| `page` | the website itself, like the website's own scripts | access or change the JavaScript of the website |
| `content` | an isolated environment that shares only the document with the website | change the document and use a few extension APIs |
| `background` | the extension, independent of any website | use the extension APIs (tabs, bookmarks, webRequest, etc.) |

### Websites

Websites are written as
[match patterns](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns).

- `https://google.com/` matches exactly https://google.com/
- `*://*.google.com/*` matches all pages of google.com and its subdomains
- `<all_urls>` matches all websites

For `page` and `content` scripts they decide **where the script runs**. It runs
before any script of the website, but not in iframes.

`background` scripts don't run in websites. For them it only means **access**,
`webRequest`, for example, only sees requests to these websites.

### Permissions

`background` scripts can also list
[API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions#api_permissions)
like `"bookmarks"`, if they are part of `optional_permissions` in the
[manifest.json](manifest.json). Use `[]` if a script needs nothing.

### Granting access

extensionless has no access to any website or permission until you grant it. If
a script needs something that is missing, **click the extension icon**. The
number on the icon shows how many scripts are waiting. Reload open websites
afterwards. Firefox remembers what you granted, so you only have to do this once.

### Script URLs

A user script can be hosted anywhere or be part of the configuration itself as a
data URL like `data:,console.log('hello')`. In a data URL, write `#` as `%23` and
`%` as `%25`.

The server has to allow cross-origin requests (`Access-Control-Allow-Origin: *`),
unless you granted access to it. GitHub raw URLs and gists do.

The configuration URL can also be a data URL:

```
data:,{"page":{"data:,console.log('extensionless script injected into all sites!')":["<all_urls>"]}}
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
