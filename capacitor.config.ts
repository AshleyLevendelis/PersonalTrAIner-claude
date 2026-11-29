import type { CapacitorConfig } from '@capacitor/cli'

// The phone app (20 Nov 2026): the same web app, built by `npm run build`, shipped inside a native shell so it can
// read steps from Apple Health and Health Connect. See docs/plans/phone-app.md.
//
// appId is his choice of 23 Nov 2026, the reverse of personaltrainerapp.co.uk, which he owns. PERMANENT after the first
// store upload: Apple and Google tie the listing to it.
const config: CapacitorConfig = {
  appId: 'uk.co.personaltrainerapp',
  appName: 'Personal TrAIner',
  webDir: 'dist',
  plugins: {
    // THE APP SITS BETWEEN THE PHONE'S BARS (his device test, 29 Nov 2026, B5): the shell pads the web view by the
    // status and navigation bars itself (MainActivity.fitBetweenTheSystemBars), so Capacitor's own CSS injection is
    // off (it failed at every start), and the bars' icons are light, for the app's dark background.
    SystemBars: { insetsHandling: 'disable', style: 'DARK' },
  },
}

export default config
