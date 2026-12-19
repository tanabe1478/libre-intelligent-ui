# Android renderer (API 26+)

![Android API 36 emulator after changing a streaming answer](https://raw.githubusercontent.com/tanabe1478/libre-intelligent-ui/main/docs/android.png)

`src/org/libreui/LibreView.java` is a dependency-free native Android View, not a WebView. Include `android/src` as a Java source directory in your Android project, or copy the file with its license. The npm tarball includes the source. It does not install a Gradle plugin, JS runtime or network client.

```java
LibreView answer = new LibreView(context, input -> transport.send(input.toString()));
scrollContainer.addView(answer);
// On the main thread, in order, for this answer only:
answer.render(new JSONObject(validatedFrame));
```

Use **one view per answer**. The trusted runtime host calls `applyUpdate(previousFrame, commit.delta)` and forwards **only** the resulting `{revision, view}` as JSON. The host is responsible for authentication, validation and transport limits. Do not send user code, `state`, raw patches or unvalidated remote input to `render`. Each callback supplies a protocol `Input` for the same runtime's `send`. The renderer keeps matching controls by escaped path, updates existing controls without re-firing change events, and rejects regressing revisions. Rows/grids of more than three children stack vertically. Unavailable host actions and resources are inert; this renderer does not implement the React grants API.

## End-to-end test

Requirements: Node 24, JDK 17 or 21, Android SDK platform 36, build-tools 36.0.0, ADB, an unlocked **disposable emulator**. Set `JAVA_HOME`, `ANDROID_HOME`, and `ANDROID_SERIAL` (e.g. `emulator-5584`). From the repository root run `npm ci` and `npm run android:smoke`. Optional: `SCREENSHOT=.local/android.png`. The test creates a temporary signing key in `.local/apk` (delete it after ten days), installs and removes `org.libreui.smoke`, and uses port 23891 inside the test emulator. Do not run against a personal device.

The test app alone uses ADB reverse over loopback to a Node-hosted compiler and QuickJS runtime. It taps an actual Button before completion, appends the remaining controls, taps CheckBox and SeekBar, then checks native accessibility hierarchy, revision, target, and totals (70 → 90 → 225 USD on a Pixel 6 API 36 emulator). Only the renderer runs on Android. There is no Android-hosted Wasm runtime, iOS renderer or production transport in this sample.
