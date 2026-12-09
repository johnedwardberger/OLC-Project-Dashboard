import { readOutlookConfig } from './logic'

/**
 * The Microsoft Entra app for Outlook features, from the build settings. These ids are public
 * (they identify the app, they are not secrets). Null hides the Outlook buttons.
 */
export const outlookConfig = readOutlookConfig(import.meta.env.VITE_ENTRA_CLIENT_ID, import.meta.env.VITE_ENTRA_TENANT_ID)
export const outlookEnabled = outlookConfig !== null
