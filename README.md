# extensionless

Use the extension APIs of Firefox without building an extension.

extensionless is a tiny Firefox extension that runs your own JavaScript, on the
websites you choose or in the background with direct access to the extension
APIs. Your scripts are effectively extensions, but you don't have to build, sign
or publish them.

There is no editor and no script list. You write one JSON configuration that says
which scripts run where, and which permissions they get. The extension itself is
about 100 lines of JavaScript, so you can read all of it.

## Getting started

1. Install the extension from
   [addons.mozilla.org](https://addons.mozilla.org/en-US/firefox/addon/extensionless/).
2. Host your configuration somewhere, for example on gist.github.com (use the
   URL of the *raw* file). Or
   [use it without hosting](#configuration-without-hosting).
3. Enter the URL of the configuration in the *preferences* of the extension.
4. Disable and enable the extension to load the new configuration.
5. Click the extensionless icon in the toolbar, or behind the puzzle piece, to
   [grant the permissions](#host_permissions-and-permissions) in your configuration.

## Configuration

### Example configuration

```json
{
    "host_permissions": ["<all_urls>"],
    "permissions": ["sessions"],
    "page": {
        "https://passwords.company.com/*": [
            "data:,(() => { const w = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = async t => w('@remove@' + t) })()"
        ],
        "<all_urls>": [
            "https://raw.githubusercontent.com/h43z/audiocontextsuspender/5ce8a46995fba31b52ba4900e3b567836cc33942/content-script.js"
        ]
    },
    "content": {
        "<all_urls>": [
            "https://e.43z.one/3mybcbr/r#sha256-Yw+B906WS3qlphEb18lfsCxs2TXJoJiJZevVB2B3M0g="
        ]
    },
    "background": [
        "data:,browser.runtime.onMessage.addListener(({to, cmd}, {tab}) => { if(to === 'jk' && cmd === 'close') browser.tabs.remove(tab.id) })",
        "https://e.43z.one/p19hy4y/r"
    ]
}
```

With this example, `j` and `k` scroll any website, `w` closes the tab and `t`
reopens the last closed one. On `passwords.company.com`, everything the website
copies to the clipboard with `navigator.clipboard.writeText` gets the prefix
`@remove@`. The audio of websites that aren't playing anything is
[suspended](https://github.com/h43z/audiocontextsuspender) to save power.

- The `page` scripts replace functions of the website, which only works from
  inside the website itself. The first one is short enough to be a
  [data URL](#script-urls), so it is part of the configuration. The second one is
  a GitHub raw URL. The commit hash in it makes sure that the file can't change.
- The `content` script listens for the keys and scrolls. It is
  [hosted](https://e.43z.one/3mybcbr/r) and [pinned with a hash](#pinning-with-a-hash),
  so it is not loaded anymore if someone changes it. It needs `<all_urls>` to run
  on every website.
- Content scripts can't access tabs, so it sends a message to the `background`
  scripts. The first one closes the tab. It is a data URL too and needs no
  permission.
- The second one restores a tab and needs `sessions`. It is
  [hosted](https://e.43z.one/p19hy4y/r) too, but without a hash. Changes are loaded at
  the next start, so you have to trust whoever can edit it.

### Sections

- `host_permissions` and `permissions` are everything you grant to extensionless:
  the websites it can access and the extension APIs it can use. They apply to all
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
websites, so they have to be covered by `host_permissions` too. Otherwise the
scripts don't run and there is an error in the console.

| `host_permissions` | website in `content` | Result |
|---|---|---|
| `["<all_urls>"]` | `"https://github.com/*"` | access to all websites, runs on GitHub |
| `["https://github.com/*"]` | `"https://github.com/*"` | access to GitHub, runs on GitHub |
| `[]` | `"https://github.com/*"` | does not run |

Scripts run before any script of the website. They also run in every iframe whose
own address matches, so with `<all_urls>` in embedded videos and ads too. A script
that should only run in the main page can check `if(window === top)`.

### background

A list of user scripts. They run once, when the extension starts.

### Shortcuts

extensionless declares five keyboard command slots in [manifest.json](manifest.json):
`shortcut-1` through `shortcut-5`. They have no default keys. A `background`
script can assign a key with `browser.commands.update()` and listen for it with
`browser.commands.onCommand`. Users can also assign or change keys in
`about:addons` under *Manage Extension Shortcuts*.

```js
browser.commands.update({
  name: 'shortcut-1',
  shortcut: 'Alt+Shift+1',
  description: 'Close the active tab'
})
browser.commands.onCommand.addListener((cmd, tab) => {
  if(cmd === 'shortcut-1') browser.tabs.remove(tab.id)
})
```

Keys must be browser shortcut combinations like `Alt+Shift+1`, `Ctrl+Shift+Y`
or `F1`; plain single keys like `j` are not supported. Assigning a key with
`commands.update()` overwrites a key set by the user in Firefox. The number of
slots is fixed; adding more needs an extension update.

### host_permissions and permissions

**Permissions are shared: what you grant for one script, you grant for all of
them.** If you add `"history"` because one background script needs it, every other
background script can read your history too.

- `host_permissions` is a list of **websites**, like `"https://github.com/*"` or
  `"<all_urls>"`. Add every website that your scripts run on or access. They are
  written as
  [match patterns](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Match_patterns).
- `permissions` is a list of **extension APIs**, like `"bookmarks"` or `"history"`.
  Add the
  [API permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/permissions#api_permissions)
  that your `background` scripts need. Only those listed under
  `optional_permissions` in the [manifest.json](manifest.json) are possible.

Firefox asks you before it grants them:

1. Find the extensionless icon in the Firefox toolbar. By default it is hidden
   behind the puzzle piece (*Extensions*), but you can pin it to the toolbar.
2. If the icon shows a **!**, something in these lists is not granted yet and no
   script runs. Read [what granting it means](#security), then click the icon and
   allow it.
3. Reload the websites that are already open.

Firefox remembers this, so you only have to do it again when you add something to
the lists.

### Script URLs

A user script can be hosted anywhere or be part of the configuration itself as a
data URL like `data:,console.log('hello')`. In a data URL, write `#` as `%23` and
`%` as `%25`.

GitHub raw URLs and gists work right away. If you host a script somewhere else,
extensionless has to be allowed to download it. One of these is enough:

- The server sends the header `Access-Control-Allow-Origin: *`.
- The website of the script is in your `host_permissions`, for example
  `"https://example.com/*"` for `https://example.com/my-userscript.js`.
  `"<all_urls>"` covers every website.

### Configuration without hosting

You don't have to host the configuration. Instead of a URL like
`https://example.com/my-config.json`, you can enter the whole configuration as a
data URL in the *preferences* of the extension. Put `data:,` in front of the JSON:

```
data:,{"host_permissions":["<all_urls>"],"page":{"<all_urls>":["data:,console.log('extensionless script injected into all sites!')"]}}
```

Here too, write `#` as `%23` and `%` as `%25`. This includes the ones in your
script URLs, so `#sha256-` becomes `%23sha256-`.

### Pinning with a hash

Optionally, add the SHA-256 hash of the file to the end of a URL. If the file
changes, it is not loaded anymore. This works with any host, for script URLs and
for the configuration URL.

```
https://example.com/my-userscript.js#sha256-<hash>
https://example.com/my-config.json#sha256-<hash>
```

The hash is written in base64, like in the `integrity` attribute of websites. You
can create it with:

```
openssl dgst -sha256 -binary my-userscript.js | base64
```

A hash on a script is part of your configuration. Someone who can change the
script and the configuration can simply update the hash too. To prevent that, add
a hash to the configuration URL in the preferences as well.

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
- **`background` scripts can use everything you granted**, no matter which
  script it is meant for. With `<all_urls>`, all of them have access to every
  website. So keep both lists as short as possible.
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
- **Why Manifest V2:** Background scripts are fetched from a URL and run as code,
  like with `eval`. Manifest V3 forbids that, and its replacement for user scripts, the
  `userScripts` API, gives them no access to the extension APIs. With V3, the
  `background` section would have to go, and scripts could only run on websites.
