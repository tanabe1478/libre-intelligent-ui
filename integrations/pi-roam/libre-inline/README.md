# Libre UI Inline

Up to eight top-level libre-ui or libre-md fences per assistant answer. To opt into live progressive rendering put `// libre-ui` as the first line of a libre-ui fence. Pi hides the fence language during generation. Only the explicit marker in an assistant answer starts a preview. Each frame keeps one React root and worker factory for updates. The AnswerFoot component reconciles completed fences. No streaming for unmarked code or libre-md. State belongs to the mounted iframe and can reset on navigation or replacement.

To rebuild frame.ts run node generate.mjs with the absolute path of the installed Libre UI skill from this directory, then apply the plugin. The static frame contains no transcript data.
