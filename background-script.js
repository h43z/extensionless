const pending = [] // {url, needs, start} user scripts waiting for an icon click

async function main(){
  const {page = {}, content = {}, background = {}} = await loadConfig()

  await registerScripts(page, 'MAIN')
  await registerScripts(content, 'ISOLATED')

  browser.browserAction.onClicked.addListener(requestPermissions)

  await startBackgroundScripts(background)
  updateBadge()
}

async function loadConfig(){
  let {configUrl} = await browser.storage.local.get('configUrl')

  if(!configUrl){
    // A harmless example, visible as a template in the preferences
    configUrl = `data:,{"page":{"https://example.com/*":["data:,console.log('extensionless works!')"]}}`
    await browser.storage.local.set({configUrl})
  }

  const config = JSON.parse(await fetchText(configUrl))
  console.log(`Config fetched from ${configUrl}`, config)
  return config
}

// Firefox runs registered user scripts itself, before any script of the website.
// Scripts in the MAIN world are not blocked by the Content Security Policy.
async function registerScripts(patterns, world){
  for(const [pattern, urls] of Object.entries(patterns)){
    for(const url of urls){
      let code = await fetchScript(url)
      if(!code) continue

      // All content scripts of a page share one scope, the function keeps
      // their variables apart
      if(world === 'ISOLATED') code = `(() => {\n${code}\n})()`

      await startWhenGranted(url, [pattern], () =>
        browser.contentScripts.register({
          matches: [pattern],
          js: [{code}],
          runAt: 'document_start',
          world
        })
      )
    }
  }
}

async function fetchText(url){
  const response = await fetch(url)
  if(!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
  return response.text()
}

// A user script that fails to load is skipped and does not stop the others
function fetchScript(url){
  return fetchText(url).catch(error => {
    console.error(`Could not load ${url}`, error)
  })
}

async function startBackgroundScripts(scripts){
  for(const [url, needs] of Object.entries(scripts)){
    const script = await fetchScript(url)
    if(script) await startWhenGranted(url, needs, () => runBackgroundScript(script))
  }
}

// needs is a list of API permissions and match patterns of websites
async function startWhenGranted(url, needs, start){
  try{
    // Permissions persist, so after the first grant this is true on every start
    if(await browser.permissions.contains(toPermissions(needs))){
      await start()
    }else{
      console.log(`Click the extension icon to grant ${needs} for ${url}`)
      pending.push({url, needs, start})
    }
  }catch(error){
    // For example a misspelled permission or an invalid match pattern
    console.error(`Could not start ${url} with ${needs}`, error)
  }
}

// Firefox wants websites and API permissions separately
function toPermissions(needs){
  const isWebsite = need => /[:*<]/.test(need)
  return {
    origins: needs.filter(isWebsite),
    permissions: needs.filter(need => !isWebsite(need))
  }
}

async function requestPermissions(){
  if(pending.length === 0) return

  const needs = [...new Set(pending.flatMap(({needs}) => needs))]

  try{
    // Has to be called before any other await, firefox only allows
    // it as a direct response to a user action
    if(!await browser.permissions.request(toPermissions(needs))) return
  }catch(error){
    console.error(`Could not request ${needs}`, error)
    return
  }

  // splice empties the list so that no script can run twice
  for(const {url, needs, start} of pending.splice(0)) await startWhenGranted(url, needs, start)
  updateBadge()
}

// Show on the extension icon how many user scripts wait for permissions
function updateBadge(){
  browser.browserAction.setBadgeText({text: pending.length ? String(pending.length) : ''})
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

main()
