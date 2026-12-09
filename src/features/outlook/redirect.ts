import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

broadcastResponseToMainFrame().catch((error: unknown) => {
  console.error('Microsoft sign-in could not finish:', error)
  document.body.textContent = 'Microsoft sign-in could not finish. Close this window and try again.'
})
