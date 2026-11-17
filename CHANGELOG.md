# Changelog

Historical entries summarize the commits reachable between successive Git tags. Version labels and dates follow the tags, including older labels that predate the fork's release convention.

## [0.2.228] - 2026-11-17

### Fixes

- **release:** authenticate before GitLab push discovery ([`f102fc1`](https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic/-/commit/f102fc1c25fe64ec20cbcb9dd89ec9890496c5cf))
- **rpc:** release the shutdown event server fix ([`f382d48`](https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic/-/commit/f382d48b05d73d4fbd2ee0c0dbcc4b52748c2891))

### Other changes

- **release:** version conventional commits and push release tags ([`ed06eb9`](https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic/-/commit/ed06eb9166416a359da20fb0ab2dbeec62fa95dd))
- Fix RPC shutdown event server unregistration ([`8b73669`](https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic/-/commit/8b7366987de22f35bf96669a9eb5f7d34b0235cf))
- Create GitLab releases after npm publish ([`3e46c6c`](https://gitlab.silviaulenberg.de/s.ulenberg/homebridge-homematic/-/commit/3e46c6c3b9cee2a91715d4958ed4207d1aece713))

## [0.2.227] - 2026-11-17

- Added Homebridge 2 compatibility and support for Node.js 22, 24 and 26.
- Added automatic battery reporting for Homematic and Homematic IP devices.
- Fixed thermostat state mapping, Eve motion history and RPC shutdown logging.
- Fixed contact state handling and invalid HomeKit values reported by several services, including the Homematic IP blind slat service.
- Updated npm dependencies and added a GitLab pipeline for testing, auditing and publishing the fork.
- Added a local Homebridge Docker test setup.

## [0.1.220] - 2020-04-19

- Added dynamic Homebridge configuration and localized settings for blinds, garage doors, programs and variables.
- Detected RPC interfaces from mapped devices, added support for external XML-RPC interfaces and preserved accessory UUID compatibility.
- Added support for the HmIP-SLO light sensor and boost mode for thermal control.
- Added optional Eve history for switches and fixed weather station and variable handling.

## [0.0.219] - 2020-02-12

- Fixed naming and normalized state comparisons for special switches.
- Updated dependencies.

## [0.0.218] - 2020-02-12

- Added the Homebridge UI configuration schema, accessory identification and support for HmIP-SAM, HmIP-MOD-HO and HmIP-STHO.
- Fixed initial contact and security system state, alarm event handling and thermostat temperature value types.
- Fixed dimmer flicker and refreshed cached actor state after operations finish.

## [0.0.212] - 2020-02-08

- Reworked channel service loading, cache checks and RPC event handling.
- Fixed stale cache values after HomeKit writes and standardized channel datapoint addressing.
- Expanded tests and improved logging for RPC and service loading.

## [0.0.207] - 2020-01-27

- Updated npm dependencies, including `eslint-utils` and `stringstream`, and prepared automated releases.

## [0.0.206] - 2020-01-27

- Cleaned up the project and updated the npm release metadata.

## [0.0.205] - 2020-01-25

- Added support for more Homematic dimmers, garage door controls and sensors, plus long-press events.
- Expanded Eve history for meters, rotary handles and other sensors and made history optional.
- Fixed RPC and ReGa routing, state caching, and timers for initial queries.
- Added separate RPC bind and advertised addresses and expanded service tests.

## [0.0.98b] - 2018-03-16

- Completed support for the HmIP-SWO weather sensor variants.
- Fixed garage service initialization, cancelled unnecessary polls after sensor events and reconciled HomeKit state with the CCU after writes.
- Reduced startup log output and added Travis CI configuration.

## [0.0.98a] - 2018-03-13

- Added event handling and datapoint validation for issue #206.
- Fixed a timeout in the setter.

## [0.0.98] - 2018-03-11

- Added CO₂ sensing, Eve history, basic HmIP-SWO weather sensor support and low-battery indicators for contacts and thermostats.
- Reworked alarm, blind and WinMatic handling and refreshed channel state when actions finish.
- Added a configurable local IP address and timeout, plus external service support.

## [0.0.66] - 2017-01-23

- Fixed program launches and improved logging.

## [0.0.65] - 2017-01-11

- Fixed program handling and made Homematic IP metering more flexible.
- Fixed optional automatic updates.

## [0.0.63] - 2017-01-01

- Fixed window and door handling, including obstacle detection for windows.

## [0.0.62] - 2016-12-23

- Fixed a crash when processing a single RPC event.

## [0.0.60] - 2016-12-22

- Added support for HmIP-eTRV and HmIP-WTH and an option to ignore the working flag on Homematic IP power meters.
- Added a warning for RPC port conflicts and fixed a crash.

## [0.0.59] - 2016-12-11

- Added support for power meters.
- Fixed CCU programs, variables and RGBW communication with additional interfaces.

## [0.0.55] - 2016-11-20

- Fixed invalid channel configuration introduced in the previous release.

## [0.0.54] - 2016-11-20

- Added support for HM-Sec-WDS water detectors and the HM-Sen-DB-PCB doorbell sensor.

## [0.0.53] - 2016-10-30

- Added HM-Sec-Sir-WM support.
- Fixed weather and dimmer handling and compatibility with older Homebridge versions.

## [0.0.49] - 2016-10-30

- Adjusted command handling to reduce CCU duty-cycle pressure and fixed dimmer behavior.

## [0.0.47] - 2016-10-25

- Fixed a crash caused by a service value and corrected rain and weather reporting.

## [0.0.46] - 2016-10-25

- Fixed dimmer behavior.

## [0.0.45] - 2016-10-16

- Added the CUxD temperature and humidity service and support for custom services configured in Homebridge.
- Fixed dimmers starting at zero percent.

## [0.0.44] - 2016-10-11

- Fixed the door mode for rotary handle sensors, dimmer flicker and HM-LC-RGBW-WM compatibility with Apple Home.

## [0.0.43] - 2016-10-10

- Documented the CCU subsection requirement and connection issues when many devices are exposed.

## [0.0.42] - 2016-10-09

- The earliest tagged snapshot already included switches, dimmers, motion and contact sensors, blinds, smoke detectors and WinMatic.
- Fixed door handling and addressed RPC writes to radio and wired interfaces.
