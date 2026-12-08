import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { NotConfigured } from './app/NotConfigured'
import { isConfigured } from './lib/env'
import { handleAuthRedirect } from './lib/auth-redirect'

const root = createRoot(document.getElementById('root')!)

async function start() {
  if (!isConfigured) {
    root.render(<NotConfigured />)
    return
  }
  // Store the session from an emailed link before the router reads the URL hash.
  const authLink = await handleAuthRedirect()
  root.render(
    <StrictMode>
      <App authLink={authLink} />
    </StrictMode>,
  )
}

void start()
