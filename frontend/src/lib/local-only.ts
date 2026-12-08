// Rebuildbody runs on the phone alone: no server, no account, no data leaves the device.
//
// openGym already has a build like that, openGym Offline (the Android flavour "offline", no
// INTERNET permission, lib/build-caps.js hides everything that needs a network). Rebuildbody
// ships that flavour to Google Play, and this flag turns the same switch on in every other
// build too (a debug APK, the iPhone app, the dev server in a browser), so no screen ever offers
// sync, the Coach, WebDAV, the Hevy API, the update check, YouTube or the community library.
//
// A constant on purpose, not a setting: the store listing and the privacy policy promise that
// nothing is collected, so nobody can switch it off from inside the app. Read once at start by
// lib/channel.js initBuildCaps.
export const LOCAL_ONLY: boolean = true
