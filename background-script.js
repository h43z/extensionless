async function main(){
  const config = await loadConfig()
  const permissions = toPermissions(config.permissions ?? [])

  // Permissions persist, so after the first grant this is true on every start
  if(await browser.permissions.contains(permissions)) return startScripts(config)

  console.log('Click the extension icon to grant', config.permissions)
  setBadge('!')

  browser.browserAction.onClicked.addListener(async function grant(){
    // Has to be called before any other await, firefox only allows
    // it as a direct response to a user action
    if(!await browser.permissions.request(permissions)) return

    // Clicking twice must not start the scripts twice
    if(!browser.browserAction.onClicked.hasListener(grant)) return
    browser.browserAction.onClicked.removeListener(grant)
    startScripts(config).then(() => setBadge(''), showError)
  })
}

async function loadConfig(){
  let {configUrl} = await browser.storage.local.get('configUrl')

  if(!configUrl){
    // A harmless example, visible as a template in the preferences
    configUrl = `data:,{"permissions":["https://example.com/*"],"page":{"https://example.com/*":["data:,console.log('extensionless works!')"]}}`
    await browser.storage.local.set({configUrl})
  }

  const config = JSON.parse(await fetchText(configUrl))
  console.log(`Config fetched from ${configUrl}`, config)
  return config
}

// Firefox wants websites and API permissions separately
function toPermissions(list){
  const isWebsite = permission => /[:*<]/.test(permission)
  return {
    origins: list.filter(isWebsite),
    permissions: list.filter(permission => !isWebsite(permission))
  }
}

async function startScripts({page = {}, content = {}, background = []}){
  for(const [website, urls] of Object.entries(page)){
    for(const url of urls){
      const code = await fetchScript(url)
      if(code) await registerScript(url, code, website, 'MAIN')
    }
  }

  for(const [website, urls] of Object.entries(content)){
    for(const url of urls){
      const code = await fetchScript(url)
      // All content scripts of a page share one scope, the function keeps their
      // variables apart
      if(code) await registerScript(url, `(() => {\n${code}\n})()`, website, 'ISOLATED')
    }
  }

  for(const url of background){
    const code = await fetchScript(url)
    if(code) runBackgroundScript(code)
  }
}

// Firefox runs registered user scripts itself, before any script of the website.
// Scripts in the MAIN world are not blocked by the Content Security Policy.
async function registerScript(url, code, website, world){
  try{
    await browser.contentScripts.register({
      matches: [website],
      js: [{code}],
      runAt: 'document_start',
      world
    })
  }catch(error){
    // For example a website that is missing in the permissions
    console.error(`Could not register ${url} for ${website}`, error)
  }
}

// A URL can end with the hash of the file, like #sha256-..., then fetch fails if
// the file is a different one
async function fetchText(url){
  const {hash} = new URL(url)
  let integrity = ''

  if(hash){
    // A typo must not turn off the check
    const hex = hash.match(/^#sha256-([0-9a-f]{64})$/i)?.[1]
    if(!hex) throw new Error(`Invalid hash ${hash}, expected #sha256-...`)

    // fetch wants the hash as base64
    const bytes = hex.match(/../g).map(byte => parseInt(byte, 16))
    integrity = `sha256-${btoa(String.fromCharCode(...bytes))}`
  }

  const response = await fetch(url, {integrity})
  if(!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
  return response.text()
}

// A user script that fails to load is skipped and does not stop the others
function fetchScript(url){
  return fetchText(url).catch(error => {
    console.error(`Could not load ${url}`, error)
  })
}

function runBackgroundScript(script){
  try{
    eval(`
      (async () => {
        ${script}
      })().catch(error => console.error('Background user script error', error))
    `)
  }catch(error){
    // A syntax error, thrown before the user script even starts
    console.error('Background user script error', error)
  }
}

function setBadge(text){
  browser.browserAction.setBadgeText({text})
}

// For example a config that can't be loaded or a misspelled permission
function showError(error){
  console.error('Could not start', error)
  setBadge('ERR')
}

main().catch(showError)
