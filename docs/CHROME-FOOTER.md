# Chrome New Tab footer

Chrome owns the bottom bar that names **BetterTab Personal** and offers **Customize Chrome**. BetterTab declares its New Tab override in `manifest.json` using `chrome_url_overrides.newtab`. Chrome 138 introduced the browser footer for extension-provided New Tab pages. Chrome uses it to attribute the override and open its customization panel. [Chrome Extensions DevRel announcement](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/DNj1B3vywr0/m/X5nOP0gPAQAJ) · [Chrome override documentation](https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages)

The extension page's `<footer class="dock-wrap">` contains search, Keep watching and the app dock. Its `bottom: 4.2vh` offset is the gap between the dock and the bottom of the extension viewport. The local preview renders this dock without the Chrome attribution bar. There is no additional footer reserve in the page CSS, so the dock spacing stays in place.

## Supported Chrome controls

- Open **Customize Chrome** and turn off **Footer → Show footer on New Tab page**, or right-click the browser footer and choose **Hide footer on New Tab page**. A managed browser may control footer visibility centrally. [Google Chrome Help](https://support.google.com/chrome/answer/11032183?hl=en#turn-new-tab-page-footer-on-or-off)
- Administrators can use `NTPFooterExtensionAttributionEnabled` to control the extension name and attribution in the footer. This setting governs attribution specifically. [Chrome Enterprise policy](https://chromeenterprise.google/policies/#NTPFooterExtensionAttributionEnabled) · [Chromium policy definition](https://chromium.googlesource.com/chromium/src/+/main/components/policy/resources/templates/policy_definitions/Miscellaneous/NTPFooterExtensionAttributionEnabled.yaml)
