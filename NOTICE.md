This is an independent implementation inspired by [OpenAI's public engineering article](https://openai.com/index/how-we-built-intelligent-ui/), not an OpenAI product or protocol implementation.

The packaged worker embeds QuickJS-NG (see docs/QuickJS-LICENSE) through QuickJS-WASI. The build generates dist/THIRD_PARTY.md for bundled JavaScript dependencies. Preserve these notices when redistributing a worker.
