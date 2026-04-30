const cache = {}

async function main(){
  let { configUrl } = await browser.storage.local.get('configUrl')

  if(!configUrl){
    configUrl = `data:,{"page": {".*":["data:,console.log('tiny user script injected into all pages 😀')"]}}`
    await browser.storage.local.set({configUrl})
  }

  console.log(`The config url is ${configUrl}`)

  const config = await (await fetch(configUrl)).json()
  console.log(`The fetched config is`, config)


  // weitermachen tinyuserscript config erstellen und testen im browser
  const urlMatches = []

  for (const type in config){
    cache[type] ??= []

    if(type === 'background'){
      for (const userScriptUrl of config[type]){
        const userScript = await fetch(userScriptUrl)
        cache[type].push(await userScript.text())
      }
    }

    if(type === 'page' || type === 'content'){
      for (const pattern in config[type]){
        // Pre create the regex object to safe a little time later
        const regex = new RegExp(pattern)
        const cached = [regex]

        // Store patterns to pass them later filter to
        // browser.webNavigation.onCommitted,
        // this way the listener only runs if really necessary, though having a
        // config with a userscript that is injected into ALL websites makes the 
        // filter effectively useless
        urlMatches.push({ urlMatches: pattern})

        // Fetch the individual userscripts sequentially
        for (const userScriptUrl of config[type][pattern]){
          const userScript = await fetch(userScriptUrl)
          const userScriptText = await userScript.text()
          cached.push(type === 'page' ? encodeURI(userScriptText) : userScriptText)
        }
        cache[type].push(cached)
      }
    }
  }

  console.log(`The cache (precombiled regex, fetched and encoded user scripts) is`, cache)

  browser.webNavigation.onCommitted.addListener(onCommitListener, {
    url: urlMatches
  })

  for(const userScript of cache['background']){
    console.log(`injecting a cached user script into background`,
      userScript.length > 25 ? userScript.slice(0, 22) + '...' : userScript)

    eval(userScript)
  }

}

async function onCommitListener(details){
  // Ignore iframes
  if (details.frameId !== 0) return

  console.log('One of WebNavigation URL filter matched, need to check which one')

  const scriptTypes = ["page", "content"]

  scriptTypes.forEach(scriptType => {
    cache[scriptType].forEach(cached => {
      if (!cached[0].test(details.url)) return

      console.log(`The URL ${details.url} matched regex ${cached[0]}`)

      for (let i = 1; i < cached.length; i++) {
        const userScript = cached[i]

        // To get a userscript into the page context we have to go through a
        // contentscript. The contentscript can then again inject a script tag 
        // which loads the userscript.
        // Converting the userScript into any kind of URL (here data URL)
        // allows us to bypass all Content Security Policies of a page except
        // if it hs the sandbox directive.
        const pageScriptLoader =  `
          {
            function injectUserScript(){
              const userScript = document.createElement('script');
              userScript.src = "data:text/javascript,${userScript}";
              userScript.async = true; /* don't block parsing of HTML during "download" */
              document.documentElement.prepend(userScript);
            }

            if(document.documentElement){
              // minimal DOM is already there inject right away
              injectUserScript()
            }else{
              // wait for document.documentElement to appear in the DOM
              // to inject userscript as early as possible
              const observer = new MutationObserver(function () {
                if(document.documentElement) {
                  observer.disconnect();
                  injectUserScript();
                }
              });
              observer.observe(document, {
                childList: true,
                subtree: true
              });
            }
          }
         `

        console.log(`injecting a cached user script`,
          userScript.length > 25 ? userScript.slice(0, 22) + '...' : userScript)

        browser.tabs.executeScript(details.tabId, {
          code: scriptType === 'page' ? pageScriptLoader : userScript,
          runAt: 'document_start'
        })
      }
    })
  })
}

main()
