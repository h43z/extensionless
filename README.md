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
5. Click the extension icon to grant the permissions in your configuration.

## Configuration

```json
{
    "permissions": ["<all_urls>", "webRequest", "webRequestBlocking"],
    "page": {
        "https://google.com/": [
            "https://example.com/my-userscript.js"
        ],
        "<all_urls>": [
            "data:,console.log('injected into all websites')"
        ]
    },
    "content": {
        "https://example.com/*": [
            "data:,console.log('I can use', browser.storage)"
        ]
    },
    "background": [
        "data:,console.log(browser)",
        "https://example.com/my-background-userscript.js"
    ]
}
```

- `permissions` is everything you grant to extensionless. It is one list for all
  scripts, because Firefox can't grant something to a single script.
- `page`, `content` and `background` say which scripts run, and where. They never
  ask for a permission themselves.

All of them are optional. The last three are the environments a user script can
run in:

| Section | Runs in | Use it to |
|---|---|---|
| `page` | the website itself, like the website's own scripts | access or change the JavaScript of the website |
| `content` | an isolated environment that shares only the document with the website | change the document and use a few extension APIs |
| `background` | the extension, independent of any website | use the extension APIs (tabs, bookmarks, webRequest, etc.) |

### page and content

Each entry is a website and a list of the user scripts that run on it. Websites
are written as
[match patterns](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns).

- `https://google.com/` matches exactly https://google.com/
- `*://*.google.com/*` matches all pages of google.com and its subdomains
- `<all_urls>` matches all websites

This only says **where the scripts run**. extensionless also needs access to these
websites, so they have to be covered by `permissions` too. Otherwise the scripts
don't run and there is an error in the console.

| `permissions` | website in `content` | Result |
|---|---|---|
| `["<all_urls>"]` | `"https://github.com/*"` | access to all websites, runs on GitHub |
| `["https://github.com/*"]` | `"https://github.com/*"` | access to GitHub, runs on GitHub |
| `[]` | `"https://github.com/*"` | does not run |

Scripts run before any script of the website. They are not injected into iframes.

### background

A list of user scripts. They run once, when the extension starts.

### permissions

**Permissions are shared: what you grant for one script, you grant for all of
them.** If you add `"history"` because one background script needs it, every other
background script can read your history too.

A list of

- websites, as match patterns: for `page` and `content` scripts to run there, and
  for `background` scripts to access them, for example with `webRequest`
- [API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions#api_permissions)
  like `"bookmarks"`, if they are part of `optional_permissions` in the
  [manifest.json](manifest.json)

If the icon shows a **!**, something in the list is not granted yet and no script
runs. **Click the icon** to grant it and reload open websites afterwards. Firefox
remembers it, so you only have to do this again when you add something to the
list. Read [what it means](#security) before you click.

### Script URLs

A user script can be hosted anywhere or be part of the configuration itself as a
data URL like `data:,console.log('hello')`. In a data URL, write `#` as `%23` and
`%` as `%25`.

The server has to allow cross-origin requests (`Access-Control-Allow-Origin: *`),
unless you granted access to it. GitHub raw URLs and gists do.

The configuration URL can also be a data URL:

```
data:,{"permissions":["<all_urls>"],"page":{"<all_urls>":["data:,console.log('extensionless script injected into all sites!')"]}}
```

### Pinning with a hash

Optionally, add the SHA-256 hash of the file to the end of a URL. If the file
changes, it is not loaded anymore. This works with any host.

```
https://example.com/my-userscript.js#sha256-<hash>
```

Download the script and read it first, the hash only makes sure that it stays the
same. Then get the hash of the downloaded file:

```sh
curl -fL https://example.com/my-userscript.js -o script.js
sha256sum script.js
```

There are two ways to use it:

| Hash on | Protects against | When something changes |
|---|---|---|
| scripts | a script being replaced, as long as the attacker can't change your configuration too | update the hash in the configuration |
| the configuration URL and **all** scripts | any file being replaced, even if everything is on the same server | update the configuration, then its hash in the preferences |

The second one works because the hash of the configuration is stored in your
browser, and the configuration contains the hashes of the scripts. A script
without a hash can still be replaced.

- If a script doesn't match, it is skipped and there is an error in the console.
  If the configuration doesn't match, nothing starts and the icon shows **ERR**.
- Wanted updates are blocked too, until you update the hash.
- It doesn't help against a script that was already bad when you added it, or that
  loads more code itself. `content` and `background` scripts can also change the
  configuration URL, including its hash.

## Security

**You have to trust every script you add.** To Firefox they are all one
extension. They are not protected from each other, so a single bad script is
enough.

- **Access to a website means full access.** With it, extensionless can read and
  change its pages, including passwords you type, and send requests as you, with
  your login, even if the website isn't open.
- **It covers the whole host.** A path like in `https://example.com/blog/*` limits
  where a script runs, but not what can be accessed.
- **`background` scripts can use everything in `permissions`**, no matter which
  script it is meant for. With `<all_urls>`, all of them have access to every
  website. So keep the list as short as possible.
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
  your browser. [Pin them with a hash](#pinning-with-a-hash), host them yourself
  or use URLs that can't change, like a GitHub raw URL with a commit hash.
- **Permissions stay granted** when you remove them from the configuration.
  Revoke them in `about:addons` under the permissions of extensionless.

Read a script before you add it. If you don't understand what it does, don't use
it.

## Good to know

- **Updates:** The configuration and all user scripts are fetched when the
  browser or the extension starts and are then cached. To load changes, disable
  and enable the extension.
- **Debugging:** *Inspect* the extension at
  `about:debugging#/runtime/this-firefox`. Its console shows which scripts could
  not be loaded or registered. If the icon shows **ERR**, nothing was started, for
  example because of a misspelled permission. The output of `page` and
  `content` scripts is in the console of the website.
- **Why Manifest V2:** Background scripts are fetched from a URL and run with
  `eval`. Manifest V3 forbids that, and its replacement for user scripts, the
  `userScripts` API, gives them no access to the extension APIs. With V3, the
  `background` section would have to go, and scripts could only run on websites.
