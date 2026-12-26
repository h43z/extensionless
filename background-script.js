const injections = [] // {regex, code} for page and content user scripts
const pending = []    // {script, permissions} background user scripts waiting for an icon click

async function main(){
  const {page = {}, content = {}, background = {}} = await loadConfig()

  await loadInjections(page, pageScriptLoader)
  await loadInjections(content, script => script)

  // With the url filter the listener only runs if really necessary, though a
  // user script for ALL websites makes the filter effectively useless
  // Firefox throws on an empty filter, so skip it if there is nothing to inject
  if(injections.length > 0){
    browser.webNavigation.onCommitted.addListener(onCommitted, {
      url: injections.map(({regex}) => ({urlMatches: regex.source}))
    })
  }
  browser.browserAction.onClicked.addListener(requestPermissions)

  await startBackgroundScripts(background)
  updateBadge()
}

async function loadConfig(){
  let {configUrl} = await browser.storage.local.get('configUrl')

  if(!configUrl){
    // A harmless example, visible as a template in the preferences
    configUrl = `data:,{"page":{"^https://example.com/":["data:,console.log('tiny user script manager works!')"]}}`
    await browser.storage.local.set({configUrl})
  }

  const config = JSON.parse(await fetchText(configUrl))
  console.log(`Config fetched from ${configUrl}`, config)
  return config
}

// Fetch the user scripts sequentially and cache them with their regex
async function loadInjections(patterns, toCode){
  for(const [pattern, urls] of Object.entries(patterns)){
    let regex
    try{
      regex = new RegExp(pattern)
    }catch(error){
      console.error(`Ignoring invalid pattern "${pattern}"`, error)
      continue
    }

    for(const url of urls){
      const script = await fetchScript(url)
      if(script) injections.push({regex, code: toCode(script)})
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

function onCommitted({frameId, tabId, url}){
  if(frameId !== 0) return // ignore iframes

  for(const {regex, code} of injections){
    if(!regex.test(url)) continue

    console.log(`Injecting a user script into ${url}, matched by ${regex}`)
    browser.tabs.executeScript(tabId, {code, runAt: 'document_start'})
  }
}

// To get a userscript into the page context we have to go through a
// contentscript. The contentscript can then again inject a script tag
// which loads the userscript.
// Converting the userScript into any kind of URL (here data URL)
// allows us to bypass all Content Security Policies of a page except
// if it has the sandbox directive.
function pageScriptLoader(script){
  // Without a charset the browser would use the encoding of the page
  const src = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(script)
  return `(${injectPageScript})(${JSON.stringify(src)})`
}

// Runs as a contentscript, so it can't use anything defined outside of it
function injectPageScript(src){
  const inject = () => {
    const element = document.createElement('script')
    element.src = src
    // run multiple userscripts in order, does not block parsing of HTML
    element.async = false
    element.onload = () => element.remove()
    document.documentElement.prepend(element)
  }

  // minimal DOM is already there inject right away
  if(document.documentElement) return inject()

  // wait for document.documentElement to appear in the DOM
  // to inject userscript as early as possible
  new MutationObserver((_, observer) => {
    if(!document.documentElement) return
    observer.disconnect()
    inject()
  }).observe(document, {childList: true})
}

async function startBackgroundScripts(scripts){
  for(const [url, permissions] of Object.entries(scripts)){
    const script = await fetchScript(url)
    if(!script) continue

    try{
      // Permissions persist, so after the first grant this is true on every start
      if(await browser.permissions.contains({permissions})){
        runBackgroundScript(script)
      }else{
        console.log('Click the extension icon to grant', permissions)
        pending.push({script, permissions})
      }
    }catch(error){
      // For example a misspelled permission
      console.error(`Could not start ${url}`, error)
    }
  }
}

async function requestPermissions(){
  if(pending.length === 0) return

  const permissions = [...new Set(pending.flatMap(({permissions}) => permissions))]

  try{
    // Has to be called before any other await, firefox only allows
    // it as a direct response to a user action
    if(!await browser.permissions.request({permissions})) return
  }catch(error){
    console.error('Could not request permissions', permissions, error)
    return
  }

  // splice empties the list so that no script can run twice
  for(const {script} of pending.splice(0)) runBackgroundScript(script)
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
